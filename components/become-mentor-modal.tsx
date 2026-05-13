'use client';

import { useState, useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
  PreferredMeetingPlatformFields,
  RequiredStar,
  StepIndicator,
} from '@/components/mentor-onboarding-fields';
import { MentorPathwayEditPanel } from '@/components/mentor-pathway-edit-panel';
import { MentorTimezoneSetting } from '@/components/mentor-timezone-setting';
import { normalizeLinkedInProfileUrl } from '@/lib/linkedin-url';
import { getViewerIanaTimezone } from '@/lib/timezone-display';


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

// -------------------------------------------------------------------
// Step labels (shared between both paths)
// -------------------------------------------------------------------
type OnboardingPath = 'manual';

export function BecomeMentorModal() {
  const {
    mentorModalOpen,
    mentorModalIntent,
    mentorModalEditProfileId,
    mentorProfile,
    isMentorSetup,
    closeMentorModal,
    completeMentorSetup,
    refreshMentorProfile,
    bumpPathwaySavedRevision,
  } = useAppContext();
  const { t } = useI18n();
  const router = useRouter();

  // step 1=profile entry, 2=confirm pathway, 3=availability
  const [step, setStep] = useState(1);
  const [path] = useState<OnboardingPath>('manual');

  // Profile state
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
    preferredMeetingPlatform: 'google_meet' as 'google_meet' | 'zoom' | 'both',
  });

  const [milestones, setMilestones] = useState<Milestone[]>([]);

  // Availability state
  const [availability, setAvailability] = useState<Record<string, boolean[]>>(
    () => createEmptyRollingDateAvailability(getViewerIanaTimezone()),
  );

  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdMentorId, setCreatedMentorId] = useState<string | null>(null);
  const [verificationOpen, setVerificationOpen] = useState(false);
  const [linkedinDraft, setLinkedinDraft] = useState('');
  /** After submit: Discover listing waits for manual LinkedIn review. */
  const [pendingListingReview, setPendingListingReview] = useState(false);
  /** Create flow: which public listings to create (both allowed — one form, two profiles). */
  const [wantStudy, setWantStudy] = useState(true);
  const [wantCareer, setWantCareer] = useState(false);

  const showSchoolOfferFields = wantStudy;
  const showCompanyOfferFields = wantCareer;

  useEffect(() => {
    if (!mentorModalOpen || mentorModalIntent === 'edit') return;
    const tz = getViewerIanaTimezone();
    setProfile((prev) => ({ ...prev, timezone: tz }));
  }, [mentorModalOpen, mentorModalIntent]);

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
  // Submit (linkedinUrl must be normalized — from verification dialog)
  // -------------------------------------------------------------------
  const handleSubmit = async (linkedinUrl: string) => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const timezone = profile.timezone.trim() || getViewerIanaTimezone();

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
          linkedinUrl,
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
      const awaitingReview = created?.pendingListingReview === true;

      if (!mentorId) {
        throw new Error('Mentor ID missing from onboarding response.');
      }

      setPendingListingReview(awaitingReview);
      completeMentorSetup({
        mentorId,
        name: profile.name,
        role: roleOut,
        company: companyOut,
        education: educationJoined,
        originCountry: origin,
        destinationCountry: destination,
        mentorFocus: 'study',
        listingActive: !awaitingReview,
      });
      setCreatedMentorId(mentorId);
      const createdFoci = created?.mentorFoci as string[] | undefined;
      if (awaitingReview) {
        if (Array.isArray(createdFoci) && createdFoci.length > 1) {
          toast.success(
            t(
              'Both listings saved. Discover goes live after LinkedIn verification (typically 2–3 business days).',
              '已建立升學與求職兩筆資料；通過 LinkedIn 審核後將開放 Discover（通常 2–3 個工作天）。',
            ),
          );
        } else {
          toast.success(
            t(
              'Application received. Discover listing activates after verification.',
              '申請已收到；通過審核後將開放 Discover 公開上架。',
            ),
          );
        }
      } else if (Array.isArray(createdFoci) && createdFoci.length > 1) {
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
      setVerificationOpen(false);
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

  const submitLinkedInVerification = async () => {
    const normalized = normalizeLinkedInProfileUrl(linkedinDraft);
    if (!normalized) {
      toast.error(
        t(
          'Enter a valid LinkedIn profile URL (e.g. linkedin.com/in/your-name).',
          '請輸入有效的 LinkedIn 個人檔案網址（例如 linkedin.com/in/你的名字）。',
        ),
      );
      return;
    }
    await handleSubmit(normalized);
  };

  // -------------------------------------------------------------------
  // Close & reset
  // -------------------------------------------------------------------
  const handleClose = (open: boolean) => {
    if (!open) {
      closeMentorModal();
      setTimeout(() => {
        setStep(1);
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
          preferredMeetingPlatform: 'google_meet' as 'google_meet' | 'zoom' | 'both',
        });
        setMilestones([]);
        setSubmitted(false);
        setSubmitting(false);
        setSubmitError(null);
        setCreatedMentorId(null);
        setVerificationOpen(false);
        setLinkedinDraft('');
        setPendingListingReview(false);
        setAvailability(() =>
          createEmptyRollingDateAvailability(getViewerIanaTimezone()),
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
    if (step === 1) return t('Tell us about yourself', '介绍你自己');
    if (step === 2) return t('Confirm your Pathway', '确认你的路径');
    return t('Set Availability', '设置可用时间');
  };

  const stepSubtitle = () => {
    if (step === 1)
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

  const totalSteps = 3;

  // -------------------------------------------------------------------
  // Can proceed to next step?
  // -------------------------------------------------------------------
  const canProceed = () => {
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
      const tz = profile.timezone.trim() || getViewerIanaTimezone();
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
    <>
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
              {pendingListingReview
                ? t('Application submitted', '申請已送出')
                : t("You're all set", '一切就绪')}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              {pendingListingReview
                ? t(
                    'We use your LinkedIn link for manual verification. Review usually completes within 2–3 business days. You can use Mentor Mode in the dashboard; your public listing goes live after approval.',
                    '我們會以你提供的 LinkedIn 連結進行人工審核，通常於 2–3 個工作天內完成。你可先在控制台使用導師模式；公開上架將於通過審核後開放。',
                  )
                : t(
                    "Your mentor profile is live. You've been switched to Mentor Mode.",
                    '你的导师资料已上线。已切换到导师模式。',
                  )}
            </p>
            <Button
              className="mt-6"
              onClick={() => {
                const nextMentorId = createdMentorId;
                handleClose(false);
                if (pendingListingReview) {
                  router.push('/dashboard');
                } else if (nextMentorId) {
                  router.push(`/mentor/${nextMentorId}`);
                } else {
                  router.push('/dashboard');
                }
              }}
            >
              {pendingListingReview
                ? t('Go to Dashboard', '前往控制台')
                : t('View Public Profile', '查看公开资料')}
            </Button>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 animate-in fade-in flex-col duration-200">
            {/* Header (fixed) */}
            <div className="shrink-0 border-b border-border/60 pl-8 pr-14 pt-6 pb-4">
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
                    <div className="mt-4 space-y-4">
                      <PreferredMeetingPlatformFields
                        value={profile.preferredMeetingPlatform}
                        onChange={(preferredMeetingPlatform) =>
                          setProfile((prev) => ({
                            ...prev,
                            preferredMeetingPlatform,
                          }))
                        }
                        t={t}
                      />
                      <OptionalProfileExtras
                        showSchoolOffers={showSchoolOfferFields}
                        showCompanyOffers={showCompanyOfferFields}
                        identityCitizen={profile.identityCitizen}
                        identityDetails={profile.identityDetails}
                        credentialSchools={profile.credentialSchools}
                        credentialCompanies={profile.credentialCompanies}
                        onPatch={(patch) =>
                          setProfile((prev) => ({
                            ...prev,
                            ...patch,
                          }))
                        }
                        t={t}
                      />
                    </div>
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
                <div className="animate-in fade-in slide-in-from-right-4 duration-300 space-y-4">
                  <MentorTimezoneSetting
                    value={profile.timezone.trim() || getViewerIanaTimezone()}
                    onPick={(tz) => {
                      const next = tz.trim();
                      if (!next) return;
                      setProfile((p) => ({ ...p, timezone: next }));
                      setAvailability(createEmptyRollingDateAvailability(next));
                      toast.message(
                        t(
                          'Timezone changed — pick open slots again for this zone.',
                          '已切換時區，請重新標記此時區下的開放時段。',
                        ),
                      );
                    }}
                  />
                  <AvailabilityGrid
                    availability={availability}
                    mentorTimezone={profile.timezone.trim() || getViewerIanaTimezone()}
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
                  onClick={() => setStep(step - 1)}
                  disabled={step === 1}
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
                      onClick={() => {
                        if (isMentorSetup) {
                          void handleSubmit('');
                          return;
                        }
                        setLinkedinDraft('');
                        setVerificationOpen(true);
                      }}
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

    <Dialog
      open={verificationOpen}
      onOpenChange={(open) => {
        if (!submitting) setVerificationOpen(open);
      }}
    >
      <DialogContent className="border-border sm:max-w-md" showCloseButton={!submitting}>
        <DialogHeader>
          <DialogTitle>
            {t('LinkedIn verification', 'LinkedIn 身份驗證')}
          </DialogTitle>
          <DialogDescription className="text-left text-sm leading-relaxed">
            {t(
              'Please provide your LinkedIn profile URL. Our team will verify your profile manually — this usually takes 2–3 business days. You will be able to use mentor tools in your dashboard before your public listing goes live.',
              '請提供你的 LinkedIn 個人檔案連結，以便我們人工核對身份；審核通常需 2–3 個工作天。在公開上架前，你仍可在控制台使用導師相關功能。',
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2 py-1">
          <Label htmlFor="mentor-linkedin-url" className="text-sm">
            {t('LinkedIn profile URL', 'LinkedIn 個人檔案網址')}
            <span className="text-destructive"> *</span>
          </Label>
          <Input
            id="mentor-linkedin-url"
            value={linkedinDraft}
            onChange={(e) => setLinkedinDraft(e.target.value)}
            placeholder="https://www.linkedin.com/in/…"
            className="border-border"
            disabled={submitting}
            autoComplete="url"
          />
        </div>
        <DialogFooter className="gap-2 sm:justify-end">
          <Button
            type="button"
            variant="outline"
            disabled={submitting}
            onClick={() => setVerificationOpen(false)}
          >
            {t('Back', '返回')}
          </Button>
          <Button
            type="button"
            disabled={submitting}
            onClick={() => void submitLinkedInVerification()}
          >
            {submitting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {t('Submitting...', '送出中…')}
              </>
            ) : (
              t('Submit application', '送出申請')
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
}
