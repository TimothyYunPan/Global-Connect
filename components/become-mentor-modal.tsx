'use client';

import { useState, useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Linkedin,
  ArrowRight,
  ArrowLeft,
  Check,
  Loader2,
  PenLine,
  Plus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { PathwayTimeline } from '@/components/pathway-timeline';
import { AvailabilityGrid } from '@/components/availability-grid';
import { useAppContext } from '@/components/app-providers';
import {
  createEmptyRollingDateAvailability,
  normalizeAvailabilityFromApi,
} from '@/lib/mentor-availability-grid';
import { useI18n } from '@/lib/i18n';
import {
  PATHWAY_REGIONS,
  pathwayRegionByFlag,
  pathwayRegionByLabel,
} from '@/lib/data';
import type { Milestone } from '@/lib/data';
import {
  legacyYearToStartMonth,
  milestoneEndSortKey,
  milestoneTimelineSortKey,
  monthRangeValid,
  isValidMonthField,
} from '@/lib/milestone-time';
import type {
  EducationEntry,
  ExperienceRow,
} from '@/components/mentor-onboarding-fields';
import {
  ListingModeCheckboxes,
  FormSection,
  EducationHistoryFields,
  ExperienceRowsFields,
  OptionalProfileExtras,
  RequiredStar,
  StepIndicator,
} from '@/components/mentor-onboarding-fields';
import { MentorPathwayEditPanel } from '@/components/mentor-pathway-edit-panel';

// -------------------------------------------------------------------
// Simulated LinkedIn profile data
// -------------------------------------------------------------------
const SIMULATED_PROFILE = {
  name: 'Alex Liu',
  role: 'Product Manager',
  company: 'Stripe',
  education: 'MBA, UC Berkeley (2020)',
};

function joinEducationLines(entries: EducationEntry[]): string {
  return entries
    .map((e) => e.text.trim())
    .filter(Boolean)
    .join('\n');
}

function splitEducationToLines(raw: string): EducationEntry[] {
  const parts = raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  return parts.length > 0
    ? parts.map((text) => ({ text, startMonth: '', endMonth: '', country: '' }))
    : [{ text: '', startMonth: '', endMonth: '', country: '' }];
}

/** Parse milestone label formatted as `Role @ Company`. */
function parseCareerFromLabel(label: string): {
  role: string;
  company: string;
} {
  const idx = label.indexOf(' @ ');
  if (idx === -1) return { role: '', company: label.trim() };
  return {
    role: label.slice(0, idx).trim(),
    company: label.slice(idx + 3).trim(),
  };
}

/** Build form rows from stored milestones (education + career); returns null if none. */
function milestonesToProfileEntries(ms: Milestone[]): {
  educationLines: EducationEntry[];
  experienceRows: ExperienceRow[];
} | null {
  const edu = ms.filter((m) => m.type === 'education');
  const car = ms.filter((m) => m.type === 'career');
  if (edu.length === 0 && car.length === 0) return null;
  return {
    educationLines:
      edu.length > 0
        ? edu.map((m) => ({
            text: m.label,
            startMonth: (m.startMonth ?? legacyYearToStartMonth(m.year)).trim(),
            endMonth: (m.endMonth ?? '').trim(),
            country: pathwayRegionByFlag(m.flag)?.label ?? '',
          }))
        : [{ text: '', startMonth: '', endMonth: '', country: '' }],
    experienceRows:
      car.length > 0
        ? car.map((m) => ({
            ...parseCareerFromLabel(m.label),
            startMonth: (m.startMonth ?? legacyYearToStartMonth(m.year)).trim(),
            endMonth: (m.endMonth ?? '').trim(),
            country: pathwayRegionByFlag(m.flag)?.label ?? '',
          }))
        : [
            {
              company: '',
              role: '',
              startMonth: '',
              endMonth: '',
              country: '',
            },
          ],
  };
}

/** Origin = country at earliest start month; destination = country at latest end month (per row). */
function deriveOriginDestination(profile: {
  educationLines: EducationEntry[];
  experienceRows: ExperienceRow[];
}): { origin: string; destination: string } {
  type Row = { start: number; end: number; ord: number; country: string };
  const rows: Row[] = [];
  let ord = 0;
  for (const e of profile.educationLines) {
    if (!e.text.trim() || !e.country.trim()) continue;
    const sm = e.startMonth.trim();
    rows.push({
      start: milestoneTimelineSortKey(sm),
      end: milestoneEndSortKey(sm, e.endMonth),
      ord: ord++,
      country: e.country.trim(),
    });
  }
  for (const r of profile.experienceRows) {
    if ((!r.role.trim() && !r.company.trim()) || !r.country.trim()) continue;
    const sm = r.startMonth.trim();
    rows.push({
      start: milestoneTimelineSortKey(sm),
      end: milestoneEndSortKey(sm, r.endMonth),
      ord: ord++,
      country: r.country.trim(),
    });
  }
  if (rows.length === 0) return { origin: '', destination: '' };
  const byStart = [...rows].sort((a, b) =>
    a.start !== b.start ? a.start - b.start : a.ord - b.ord,
  );
  const byEnd = [...rows].sort((a, b) =>
    a.end !== b.end ? a.end - b.end : a.ord - b.ord,
  );
  return {
    origin: byStart[0].country,
    destination: byEnd[byEnd.length - 1].country,
  };
}

/** Prefer first row with both fields; else first partial row; else empty (form requires at least one partial row). */
function primaryExperienceForApi(rows: ExperienceRow[]): {
  role: string;
  company: string;
} {
  const both = rows.find((r) => r.role.trim() && r.company.trim());
  if (both) {
    return { role: both.role.trim(), company: both.company.trim() };
  }
  const partial = rows.find((r) => r.role.trim() || r.company.trim());
  if (partial) {
    return { role: partial.role.trim(), company: partial.company.trim() };
  }
  return { role: '', company: '' };
}

function hasExperienceEntry(rows: ExperienceRow[]): boolean {
  return rows.some((r) => r.role.trim() || r.company.trim());
}

function milestonesFromProfile(profile: {
  educationLines: EducationEntry[];
  experienceRows: ExperienceRow[];
}): Milestone[] {
  const raw: Milestone[] = [];
  for (const e of profile.educationLines) {
    if (!e.text.trim()) continue;
    const region = pathwayRegionByLabel(e.country);
    const sm = e.startMonth.trim();
    raw.push({
      type: 'education',
      label: e.text.trim(),
      startMonth: sm || undefined,
      endMonth: e.endMonth.trim() || undefined,
      year: sm || undefined,
      flag: region?.flag,
    });
  }
  for (const r of profile.experienceRows) {
    if (!r.role.trim() && !r.company.trim()) continue;
    const line = [r.role.trim(), r.company.trim()].filter(Boolean).join(' @ ');
    const region = pathwayRegionByLabel(r.country);
    const sm = r.startMonth.trim();
    raw.push({
      type: 'career',
      label: line || 'Experience',
      startMonth: sm || undefined,
      endMonth: r.endMonth.trim() || undefined,
      year: sm || undefined,
      flag: region?.flag,
    });
  }
  return raw
    .map((m, i) => ({ m, i }))
    .sort((a, b) => {
      const ka = milestoneTimelineSortKey(a.m.startMonth ?? a.m.year);
      const kb = milestoneTimelineSortKey(b.m.startMonth ?? b.m.year);
      return ka !== kb ? ka - kb : a.i - b.i;
    })
    .map(({ m }) => m);
}

/** Persist checkbox + notes in one DB field; leading token must stay `Citizen` for parse. */
function parseStoredIdentity(raw: string): {
  citizen: boolean;
  details: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { citizen: false, details: '' };
  const parts = trimmed.split(/\s*·\s*/);
  if (parts[0] === 'Citizen') {
    return { citizen: true, details: parts.slice(1).join(' · ').trim() };
  }
  return { citizen: false, details: trimmed };
}

function composeIdentityStatus(citizen: boolean, details: string): string {
  const d = details.trim();
  const segments: string[] = [];
  if (citizen) segments.push('Citizen');
  if (d) segments.push(d);
  return segments.join(' · ');
}

/** IANA timezone from the browser (e.g. Asia/Taipei). */
function getBrowserIanaTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

// -------------------------------------------------------------------
// Step labels (shared between both paths)
// -------------------------------------------------------------------
type OnboardingPath = 'choose' | 'linkedin' | 'manual';

export function BecomeMentorModal() {
  const {
    mentorModalOpen,
    mentorModalIntent,
    mentorModalEditProfileId,
    mentorProfile,
    closeMentorModal,
    completeMentorSetup,
    refreshMentorProfile,
    bumpPathwaySavedRevision,
  } = useAppContext();
  const { t } = useI18n();
  const router = useRouter();

  // The overall step: 0=choose path, 1=profile entry, 2=confirm pathway, 3=availability
  const [step, setStep] = useState(0);
  const [path, setPath] = useState<OnboardingPath>('choose');

  // LinkedIn import state
  const [importing, setImporting] = useState(false);
  const [imported, setImported] = useState(false);

  // Profile state (shared between linkedin + manual)
  const [profile, setProfile] = useState({
    name: '',
    experienceRows: [
      { company: '', role: '', startMonth: '', endMonth: '', country: '' },
    ] as ExperienceRow[],
    educationLines: [
      { text: '', startMonth: '', endMonth: '', country: '' },
    ] as EducationEntry[],
    timezone: '',
    identityCitizen: false,
    identityDetails: '',
    credentialSchools: '',
    credentialCompanies: '',
    preferredMeetingPlatform: 'google_meet' as 'google_meet' | 'zoom',
  });

  const [milestones, setMilestones] = useState<Milestone[]>([]);

  // Availability state
  const [availability, setAvailability] = useState<Record<string, boolean[]>>(
    () => createEmptyRollingDateAvailability(getBrowserIanaTimezone()),
  );

  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdMentorId, setCreatedMentorId] = useState<string | null>(null);
  /** Create flow: which public listings to create (both allowed — one form, two profiles). */
  const [wantStudy, setWantStudy] = useState(true);
  const [wantCareer, setWantCareer] = useState(false);

  const showSchoolOfferFields = wantStudy;
  const showCompanyOfferFields = wantCareer;

  useEffect(() => {
    if (!mentorModalOpen || mentorModalIntent === 'edit') return;
    const tz = getBrowserIanaTimezone();
    setProfile((prev) => ({ ...prev, timezone: tz }));
  }, [mentorModalOpen, mentorModalIntent]);

  // -------------------------------------------------------------------
  // LinkedIn import handler
  // -------------------------------------------------------------------
  const handleImportLinkedIn = useCallback(() => {
    setImporting(true);
    setTimeout(() => {
      const importedProfile = {
        name: SIMULATED_PROFILE.name,
        experienceRows: [
          {
            company: SIMULATED_PROFILE.company,
            role: SIMULATED_PROFILE.role,
            startMonth: '2021-01',
            endMonth: '',
            country: 'USA',
          },
        ] as ExperienceRow[],
        educationLines: [
          {
            text: SIMULATED_PROFILE.education,
            startMonth: '2020-06',
            endMonth: '',
            country: 'USA',
          },
        ],
        timezone: getBrowserIanaTimezone(),
        identityCitizen: false,
        identityDetails: '',
        credentialSchools: '',
        credentialCompanies: '',
        preferredMeetingPlatform: 'google_meet' as 'google_meet' | 'zoom',
      };
      setProfile(importedProfile);
      setMilestones(milestonesFromProfile(importedProfile));
      setImported(true);
      setImporting(false);
    }, 1800);
  }, []);

  // -------------------------------------------------------------------
  // Availability toggle
  // -------------------------------------------------------------------
  const handleToggleAvailability = useCallback(
    (calendarDateIso: string, slot: number) => {
      setAvailability((prev) => {
        const updated = { ...prev };
        const row = [
          ...(updated[calendarDateIso] ??
            Array.from({ length: 8 }, () => false)),
        ];
        row[slot] = !row[slot];
        updated[calendarDateIso] = row;
        return updated;
      });
    },
    [],
  );

  // -------------------------------------------------------------------
  // Submit
  // -------------------------------------------------------------------
  const handleSubmit = async () => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const timezone = profile.timezone.trim() || getBrowserIanaTimezone();

      if (!profile.educationLines.some((e) => e.text.trim())) {
        toast.error(
          t('Add at least one education entry.', '請至少填寫一筆學歷。'),
        );
        setSubmitting(false);
        return;
      }

      if (!hasExperienceEntry(profile.experienceRows)) {
        toast.error(
          t('Add at least one experience entry.', '請至少填寫一筆經歷。'),
        );
        setSubmitting(false);
        return;
      }

      for (const e of profile.educationLines) {
        if (e.text.trim() && !isValidMonthField(e.startMonth)) {
          toast.error(
            t(
              'Choose a start month (YYYY-MM) for each education line.',
              '每筆學歷請選擇開始月份（YYYY-MM）。',
            ),
          );
          setSubmitting(false);
          return;
        }
        if (e.text.trim() && !monthRangeValid(e.startMonth, e.endMonth)) {
          toast.error(
            t(
              'Education end month must be the same or after the start month.',
              '學歷的結束月份須晚於或等於開始月份。',
            ),
          );
          setSubmitting(false);
          return;
        }
      }
      for (const r of profile.experienceRows) {
        if (
          (r.role.trim() || r.company.trim()) &&
          !isValidMonthField(r.startMonth)
        ) {
          toast.error(
            t(
              'Choose a start month (YYYY-MM) for each experience row.',
              '每筆經歷請選擇開始月份（YYYY-MM）。',
            ),
          );
          setSubmitting(false);
          return;
        }
        if (
          (r.role.trim() || r.company.trim()) &&
          !monthRangeValid(r.startMonth, r.endMonth)
        ) {
          toast.error(
            t(
              'Experience end month must be the same or after the start month.',
              '經歷的結束月份須晚於或等於開始月份。',
            ),
          );
          setSubmitting(false);
          return;
        }
      }

      for (const e of profile.educationLines) {
        if (e.text.trim() && !e.country.trim()) {
          toast.error(
            t(
              'Select a country for each education entry.',
              '每筆學歷請選擇國家／地區。',
            ),
          );
          setSubmitting(false);
          return;
        }
      }
      for (const r of profile.experienceRows) {
        if ((r.role.trim() || r.company.trim()) && !r.country.trim()) {
          toast.error(
            t(
              'Select a country for each experience entry.',
              '每筆經歷請選擇國家／地區。',
            ),
          );
          setSubmitting(false);
          return;
        }
      }

      const { origin, destination } = deriveOriginDestination(profile);
      if (!origin || !destination) {
        toast.error(
          t(
            'Could not determine pathway start/end from your entries. Add country and start month on each line.',
            '無法從你的填寫推算路徑起迄；請確認每筆學歷／經歷都有國家與開始月份。',
          ),
        );
        setSubmitting(false);
        return;
      }

      const { role: roleOut, company: companyOut } = primaryExperienceForApi(
        profile.experienceRows,
      );
      const milestonesPayload = milestonesFromProfile(profile);
      const educationJoined = joinEducationLines(profile.educationLines);

      const mentorFociForCreate: ('study' | 'career')[] = [
        ...(wantStudy ? (['study'] as const) : []),
        ...(wantCareer ? (['career'] as const) : []),
      ];

      if (mentorFociForCreate.length === 0) {
        toast.error(
          t(
            'Choose at least one: Study or Career mentoring.',
            '請至少勾選「升學諮詢」或「求職諮詢」其一。',
          ),
        );
        setSubmitting(false);
        return;
      }

      const response = await fetch('/api/onboarding/mentor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: profile.name,
          role: roleOut,
          company: companyOut,
          education: educationJoined,
          origin,
          destination,
          timezone,
          milestones: milestonesPayload,
          availability,
          identityStatus: composeIdentityStatus(
            profile.identityCitizen,
            profile.identityDetails,
          ),
          credentialSchools: profile.credentialSchools,
          credentialCompanies: profile.credentialCompanies,
          preferredMeetingPlatform: profile.preferredMeetingPlatform,
          mentorFoci: mentorFociForCreate,
        }),
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        throw new Error(errorData?.error || 'Failed to save mentor profile.');
      }
      const created = await response.json();
      const mentorId = created?.mentorId as string | undefined;
      const missingAfterSave = Array.isArray(created?.missingRequestedFoci)
        ? (created.missingRequestedFoci as string[])
        : [];
      if (missingAfterSave.includes('career')) {
        toast.warning(
          t(
            'Career mentoring was not saved on the server (no career listing row). Check DB migration for mentor_focus.',
            '求職諮詢未能寫入伺服器（缺少 career 公開檔列）。請確認資料庫已套用 mentor_focus 相關 migration。',
          ),
        );
      } else if (missingAfterSave.includes('study')) {
        toast.warning(
          t(
            'Study mentoring was not saved on the server (no study listing row). Check DB migration for mentor_focus.',
            '升學諮詢未能寫入伺服器（缺少 study 公開檔列）。請確認資料庫已套用 mentor_focus 相關 migration。',
          ),
        );
      }
      const persistWarnings = Array.isArray(created?.warnings)
        ? (created.warnings as string[])
        : [];
      if (persistWarnings.length > 0 && missingAfterSave.length === 0) {
        toast.warning(persistWarnings[0]!);
      }
      if (!mentorId) {
        throw new Error('Mentor ID missing from onboarding response.');
      }

      completeMentorSetup({
        mentorId,
        name: profile.name,
        role: roleOut,
        company: companyOut,
        education: educationJoined,
        originCountry: origin,
        destinationCountry: destination,
        mentorFocus: 'study',
      });
      setCreatedMentorId(mentorId);
      const createdFoci = created?.mentorFoci as string[] | undefined;
      if (Array.isArray(createdFoci) && createdFoci.length > 1) {
        toast.success(
          t(
            'Your study and career listings are now live (one form, two profiles).',
            '已同時建立升學與求職兩筆公開檔（只填寫一次表單）。',
          ),
        );
      } else {
        toast.success(t('Profile created successfully.', '资料创建成功。'));
      }
      setSubmitted(true);
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : 'Failed to create mentor profile.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  // -------------------------------------------------------------------
  // Close & reset
  // -------------------------------------------------------------------
  const handleClose = (open: boolean) => {
    if (!open) {
      closeMentorModal();
      setTimeout(() => {
        setStep(0);
        setPath('choose');
        setImporting(false);
        setImported(false);
        setProfile({
          name: '',
          experienceRows: [
            {
              company: '',
              role: '',
              startMonth: '',
              endMonth: '',
              country: '',
            },
          ],
          educationLines: [
            { text: '', startMonth: '', endMonth: '', country: '' },
          ],
          timezone: '',
          identityCitizen: false,
          identityDetails: '',
          credentialSchools: '',
          credentialCompanies: '',
          preferredMeetingPlatform: 'google_meet' as 'google_meet' | 'zoom',
        });
        setMilestones([]);
        setSubmitted(false);
        setSubmitting(false);
        setSubmitError(null);
        setCreatedMentorId(null);
        setAvailability(() =>
          createEmptyRollingDateAvailability(getBrowserIanaTimezone()),
        );
        setWantStudy(true);
        setWantCareer(false);
      }, 300);
    }
  };

  // -------------------------------------------------------------------
  // Helpers for step labels
  // -------------------------------------------------------------------
  const stepTitle = () => {
    if (step === 0) return t('Choose your path', '选择你的方式');
    if (step === 1) {
      return path === 'linkedin'
        ? t('Import from LinkedIn', '从 LinkedIn 导入')
        : t('Tell us about yourself', '介绍你自己');
    }
    if (step === 2) return t('Confirm your Pathway', '确认你的路径');
    return t('Set Availability', '设置可用时间');
  };

  const stepSubtitle = () => {
    if (step === 0)
      return t(
        'Start with LinkedIn for a faster setup, or fill out your profile manually.',
        '使用 LinkedIn 快速创建，或手动填写你的资料。',
      );
    if (step === 1 && path === 'linkedin')
      return t(
        'Import your profile to get started quickly.',
        '导入你的资料以快速开始。',
      );
    if (step === 1 && path === 'manual')
      return t(
        'Fill in the fields below. You can always edit later.',
        '填写以下信息，之后可以随时编辑。',
      );
    if (step === 2)
      return t(
        'Review the pathway built from your education and experience.',
        '請確認由學歷與經歷組成的路徑。',
      );
    return t(
      "Mark the times you're free for coffee chats.",
      '标记你有空进行交流的时间。',
    );
  };

  const totalSteps = 4;

  // -------------------------------------------------------------------
  // Can proceed to next step?
  // -------------------------------------------------------------------
  const canProceed = () => {
    if (step === 0) return false; // handled by path buttons
    if (step === 1) {
      const modesOk = wantStudy || wantCareer;
      const hasEducation = profile.educationLines.some((e) => e.text.trim());
      const hasExperience = hasExperienceEntry(profile.experienceRows);
      const monthsOk =
        profile.educationLines.every(
          (e) =>
            !e.text.trim() ||
            (isValidMonthField(e.startMonth) &&
              monthRangeValid(e.startMonth, e.endMonth)),
        ) &&
        profile.experienceRows.every(
          (r) =>
            (!r.role.trim() && !r.company.trim()) ||
            (isValidMonthField(r.startMonth) &&
              monthRangeValid(r.startMonth, r.endMonth)),
        );
      const rowCountriesOk =
        profile.educationLines.every(
          (e) => !e.text.trim() || e.country.trim(),
        ) &&
        profile.experienceRows.every(
          (r) => (!r.role.trim() && !r.company.trim()) || r.country.trim(),
        );
      const profileBasicsOk =
        hasEducation && hasExperience && monthsOk && rowCountriesOk;
      if (path === 'linkedin') return imported && modesOk && profileBasicsOk;
      return !!(profile.name && modesOk && profileBasicsOk);
    }
    return true;
  };

  // -------------------------------------------------------------------
  // Going to step 2 from manual: build milestones
  // -------------------------------------------------------------------
  const goNext = () => {
    if (step === 1) {
      setMilestones(milestonesFromProfile(profile));
    }
    if (step === 2) {
      const tz = profile.timezone.trim() || getBrowserIanaTimezone();
      setAvailability((prev) => normalizeAvailabilityFromApi(prev, tz));
    }
    setStep(step + 1);
  };

  // -------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------
  const targetEditId =
    mentorModalEditProfileId ?? mentorProfile?.mentorId ?? '';

  if (mentorModalIntent === 'edit' && mentorModalOpen) {
    if (!targetEditId.trim()) return null;
    return (
      <Dialog
        open={mentorModalOpen}
        onOpenChange={(o) => !o && closeMentorModal()}
      >
        <DialogContent className="flex max-h-[90vh] flex-col border-border p-0 gap-0 overflow-hidden sm:max-w-lg">
          <MentorPathwayEditPanel
            variant="modal"
            mentorProfileId={targetEditId}
            onBackToPublic={() => closeMentorModal()}
            onSaved={() => {
              bumpPathwaySavedRevision();
              closeMentorModal();
              void refreshMentorProfile().catch(() => {});
            }}
          />
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={mentorModalOpen} onOpenChange={handleClose}>
      <DialogContent className="flex max-h-[90vh] flex-col border-border p-0 gap-0 overflow-hidden sm:max-w-lg">
        <DialogTitle className="sr-only">
          {t('Become a Mentor', '成为导师')}
        </DialogTitle>

        {submitted ? (
          <div className="px-8 py-16 text-center animate-in fade-in duration-300">
            <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-full border border-border">
              <Check className="h-5 w-5 text-foreground" />
            </div>
            <p className="text-lg font-medium text-foreground">
              {t("You're all set", '一切就绪')}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              {t(
                "Your mentor profile is live. You've been switched to Mentor Mode.",
                '你的导师资料已上线。已切换到导师模式。',
              )}
            </p>
            <Button
              className="mt-6"
              onClick={() => {
                const nextMentorId = createdMentorId;
                handleClose(false);
                if (nextMentorId) {
                  router.push(`/mentor/${nextMentorId}`);
                } else {
                  router.push('/dashboard');
                }
              }}
            >
              {t('View Public Profile', '查看公开资料')}
            </Button>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 animate-in fade-in flex-col duration-200">
            {/* Header (fixed) */}
            <div className="shrink-0 border-b border-border/60 px-8 pt-6 pb-4">
              <StepIndicator current={step} total={totalSteps} />
              <p className="mt-4 text-lg font-medium text-foreground">
                {stepTitle()}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {stepSubtitle()}
              </p>
            </div>

            {/* Content (scrolls) */}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-8 py-5">
              {/* ------- Step 0: Choose path ------- */}
              {step === 0 && (
                <div className="space-y-3">
                  <button
                    onClick={() => {
                      setPath('linkedin');
                      setStep(1);
                    }}
                    className="flex w-full items-center gap-4 rounded-lg border border-border p-5 text-left transition-colors hover:bg-secondary"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border">
                      <Linkedin className="h-5 w-5 text-foreground" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground">
                        {t('Import from LinkedIn', '从 LinkedIn 导入')}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {t(
                          "Fast, verified path. We'll pre-fill your profile.",
                          '快速验证路径。我们会预填你的资料。',
                        )}
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </button>

                  <button
                    onClick={() => {
                      setPath('manual');
                      setStep(1);
                    }}
                    className="flex w-full items-center gap-4 rounded-lg border border-border p-5 text-left transition-colors hover:bg-secondary"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border">
                      <PenLine className="h-5 w-5 text-foreground" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground">
                        {t('Fill out Manually', '手动填写')}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {t(
                          "For those who prefer privacy or don't have LinkedIn.",
                          '适合注重隐私或没有 LinkedIn 的用户。',
                        )}
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </button>
                </div>
              )}

              {/* ------- Step 1: LinkedIn path ------- */}
              {step === 1 && path === 'linkedin' && (
                <div className="space-y-6">
                  <button
                    onClick={handleImportLinkedIn}
                    disabled={importing || imported}
                    className="flex w-full items-center justify-center gap-3 rounded-lg border border-border py-4 text-sm font-medium text-foreground transition-colors hover:bg-secondary disabled:opacity-50"
                  >
                    {importing ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <Linkedin className="h-5 w-5" />
                    )}
                    {importing
                      ? t('Importing...', '正在导入...')
                      : imported
                        ? t('Imported', '已导入')
                        : t('Import LinkedIn Profile', '导入 LinkedIn 资料')}
                    {imported && <Check className="h-4 w-4" />}
                  </button>

                  {imported && (
                    <div className="space-y-5 pt-2 animate-in fade-in slide-in-from-bottom-2 duration-300">
                      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                        {t('Review & Edit', '查看并编辑')}
                      </p>
                      <div className="space-y-5">
                        <FormSection
                          stepNumber={1}
                          titleEn="Basic Information"
                          titleZh="基本資訊"
                          t={t}
                        >
                          <div>
                            <Label className="text-sm text-muted-foreground">
                              {t('Preferred name', '慣用名稱')}
                              <RequiredStar />
                            </Label>
                            <Input
                              value={profile.name}
                              onChange={(e) =>
                                setProfile({ ...profile, name: e.target.value })
                              }
                              className="mt-1 border-border"
                            />
                          </div>
                        </FormSection>

                        <FormSection
                          stepNumber={2}
                          titleEn="Education"
                          titleZh="學歷"
                          star
                          t={t}
                        >
                          <EducationHistoryFields
                            lines={profile.educationLines}
                            onChange={(educationLines) =>
                              setProfile({ ...profile, educationLines })
                            }
                            omitDuplicateLabel
                            t={t}
                          />
                        </FormSection>

                        <FormSection
                          stepNumber={3}
                          titleEn="Experience"
                          titleZh="工作與就讀／實習經歷"
                          star
                          t={t}
                        >
                          <ExperienceRowsFields
                            rows={profile.experienceRows}
                            onChange={(experienceRows) =>
                              setProfile({ ...profile, experienceRows })
                            }
                            omitDuplicateLabel
                            t={t}
                          />
                        </FormSection>

                        <FormSection
                          stepNumber={4}
                          titleEn="Mentoring"
                          titleZh="導師服務"
                          t={t}
                        >
                          <ListingModeCheckboxes
                            wantStudy={wantStudy}
                            wantCareer={wantCareer}
                            onStudyChange={setWantStudy}
                            onCareerChange={setWantCareer}
                            selectionRequired
                            t={t}
                          />
                          <OptionalProfileExtras
                            showSchoolOffers={showSchoolOfferFields}
                            showCompanyOffers={showCompanyOfferFields}
                            identityCitizen={profile.identityCitizen}
                            identityDetails={profile.identityDetails}
                            credentialSchools={profile.credentialSchools}
                            credentialCompanies={profile.credentialCompanies}
                            preferredMeetingPlatform={
                              profile.preferredMeetingPlatform
                            }
                            onPatch={(patch) =>
                              setProfile((prev) => ({
                                ...prev,
                                ...patch,
                              }))
                            }
                            t={t}
                          />
                        </FormSection>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ------- Step 1: Manual path ------- */}
              {step === 1 && path === 'manual' && (
                <div className="space-y-5">
                  <FormSection
                    stepNumber={1}
                    titleEn="Basic Information"
                    titleZh="基本資訊"
                    t={t}
                  >
                    <div>
                      <Label className="text-sm text-muted-foreground">
                        {t('Preferred name', '慣用名稱')}
                        <RequiredStar />
                      </Label>
                      <Input
                        value={profile.name}
                        onChange={(e) =>
                          setProfile({ ...profile, name: e.target.value })
                        }
                        placeholder={t('e.g. Alex', '例：Alex')}
                        className="mt-1 border-border"
                      />
                    </div>
                  </FormSection>

                  <FormSection
                    stepNumber={2}
                    titleEn="Education"
                    titleZh="學歷"
                    star
                    t={t}
                  >
                    <EducationHistoryFields
                      lines={profile.educationLines}
                      onChange={(educationLines) =>
                        setProfile({ ...profile, educationLines })
                      }
                      omitDuplicateLabel
                      t={t}
                    />
                  </FormSection>

                  <FormSection
                    stepNumber={3}
                    titleEn="Experience"
                    titleZh="工作與就讀／實習經歷"
                    star
                    t={t}
                  >
                    <ExperienceRowsFields
                      rows={profile.experienceRows}
                      onChange={(experienceRows) =>
                        setProfile({ ...profile, experienceRows })
                      }
                      omitDuplicateLabel
                      t={t}
                    />
                  </FormSection>

                  <FormSection
                    stepNumber={4}
                    titleEn="Mentoring"
                    titleZh="導師服務"
                    t={t}
                  >
                    <ListingModeCheckboxes
                      wantStudy={wantStudy}
                      wantCareer={wantCareer}
                      onStudyChange={setWantStudy}
                      onCareerChange={setWantCareer}
                      selectionRequired
                      t={t}
                    />
                    <OptionalProfileExtras
                      showSchoolOffers={showSchoolOfferFields}
                      showCompanyOffers={showCompanyOfferFields}
                      identityCitizen={profile.identityCitizen}
                      identityDetails={profile.identityDetails}
                      credentialSchools={profile.credentialSchools}
                      credentialCompanies={profile.credentialCompanies}
                      preferredMeetingPlatform={profile.preferredMeetingPlatform}
                      onPatch={(patch) =>
                        setProfile((prev) => ({
                          ...prev,
                          ...patch,
                        }))
                      }
                      t={t}
                    />
                  </FormSection>
                </div>
              )}

              {/* ------- Step 2: Confirm Pathway ------- */}
              {step === 2 && (
                <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                  <div className="min-w-0 rounded-lg border border-border p-4 sm:p-5">
                    <PathwayTimeline
                      milestones={milestones}
                      variant="horizontal"
                    />
                  </div>
                </div>
              )}

              {/* ------- Step 3: Availability ------- */}
              {step === 3 && (
                <div className="animate-in fade-in slide-in-from-right-4 duration-300">
                  <AvailabilityGrid
                    availability={availability}
                    mentorTimezone={
                      profile.timezone.trim() || getBrowserIanaTimezone()
                    }
                    mentorName={profile.name}
                    mode="edit"
                    onToggle={handleToggleAvailability}
                  />
                </div>
              )}
            </div>

            {/* Footer */}
            {step > 0 && (
              <div className="flex shrink-0 items-center justify-between border-t border-border bg-background px-8 py-4">
                <button
                  onClick={() => setStep(step === 1 ? 0 : step - 1)}
                  className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  {t('Back', '返回')}
                </button>
                {step < 3 ? (
                  <Button
                    onClick={goNext}
                    disabled={!canProceed() || submitting}
                    className="gap-1.5"
                  >
                    {t('Continue', '继续')}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                ) : (
                  <div className="flex items-center gap-3">
                    {submitError && (
                      <p className="max-w-[260px] text-right text-xs text-destructive">
                        {submitError}
                      </p>
                    )}
                    <Button
                      onClick={handleSubmit}
                      disabled={submitting}
                      className="gap-1.5"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          {t('Creating...', '创建中...')}
                        </>
                      ) : (
                        <>
                          {t('Create Profile', '创建资料')}
                          <Check className="h-3.5 w-3.5" />
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
