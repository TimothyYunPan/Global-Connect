'use client';

import { use, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Loader2,
  MessageSquare,
  Globe,
  Clock,
  PenLine,
} from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import { PathwayTimeline } from '@/components/pathway-timeline';
import { AvailabilityGrid } from '@/components/availability-grid';
import { BecomeMentorModal } from '@/components/become-mentor-modal';
import { MentorProfileEditDialog } from '@/components/mentor-public-edit-dialog';
import { useAppContext } from '@/components/app-providers';
import { useI18n } from '@/lib/i18n';
import type { Mentor } from '@/lib/data';
import {
  milestoneListMeta,
  multilineToListItems,
  publicProfileCompanyLines,
  publicProfileSchoolLines,
} from '@/lib/mentor-profile-display';
import {
  availabilityGridsEqual,
  createEmptyRollingDateAvailability,
  normalizeAvailabilityFromApi,
  normalizeRollingDayRow,
} from '@/lib/mentor-availability-grid';
import { MentorTimezoneSetting } from '@/components/mentor-timezone-setting';
import {
  formatIanaTimezoneLabel,
  getViewerIanaTimezone,
} from '@/lib/timezone-display';

/** Study and career listings of one person share a profile id, or a demo id like `1` / `1-career`. */
function mentorPersonKey(mentor: Mentor): string {
  const profileId = mentor.profileId?.trim();
  if (profileId) return profileId;
  return mentor.id.endsWith('-career') ? mentor.id.slice(0, '-career'.length) : mentor.id;
}

function displayMentorHeadline(
  mentor: Mentor,
  t: (en: string, zh: string) => string,
) {
  const co = mentor.company?.trim();
  const titlePart = t(mentor.title, mentor.titleZh).trim();
  return titlePart;
}

function MentorProfileContent({ id }: { id: string }) {
  const { t, locale } = useI18n();
  const { pathwaySavedRevision, userMode } = useAppContext();
  const [allMentors, setAllMentors] = useState<Mentor[]>([]);
  const [mentor, setMentor] = useState<Mentor | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [viewerOwnsProfile, setViewerOwnsProfile] = useState(false);
  const [publicEditOpen, setPublicEditOpen] = useState(false);
  const [bookedOccupancy, setBookedOccupancy] = useState<
    { date: string; time_slot: string }[]
  >([]);
  const [availabilityEdit, setAvailabilityEdit] = useState<
    Record<string, boolean[]>
  >(() => createEmptyRollingDateAvailability('UTC'));
  const [availabilitySaving, setAvailabilitySaving] = useState(false);
  const [availabilityDirty, setAvailabilityDirty] = useState(false);
  const availabilityBaselineRef = useRef<Record<string, boolean[]> | null>(null);
  const [listingTimezone, setListingTimezone] = useState('');

  useEffect(() => {
    if (!mentor) return;
    const tz = mentor.timezone?.trim() || 'UTC';
    const normalized = normalizeAvailabilityFromApi(mentor.availability ?? {}, tz);
    setAvailabilityEdit(normalized);
    availabilityBaselineRef.current = JSON.parse(JSON.stringify(normalized)) as Record<
      string,
      boolean[]
    >;
  }, [mentor]);

  useEffect(() => {
    if (!availabilityBaselineRef.current) return;
    setAvailabilityDirty(
      !availabilityGridsEqual(availabilityEdit, availabilityBaselineRef.current),
    );
  }, [availabilityEdit]);

  useEffect(() => {
    let mounted = true;
    setProfileLoading(true);
    setMentor(null);
    setViewerOwnsProfile(false);
    async function loadProfile() {
      try {
        let mentorRes = await fetch(`/api/mentors/${id}`, { cache: 'no-store' });
        if (!mentorRes.ok) {
          return;
        }
        let mentorData = (await mentorRes.json()) as {
          mentor?: Mentor;
          viewerOwnsProfile?: boolean;
          bookedSlots?: { date: string; time_slot: string }[];
        };

        if (mounted && mentorData.mentor) {
          setMentor(mentorData.mentor);
          setViewerOwnsProfile(Boolean(mentorData.viewerOwnsProfile));
          if (Array.isArray(mentorData.bookedSlots)) {
            setBookedOccupancy(mentorData.bookedSlots);
          }
        }
      } catch {
        /* network / parse — leave mentor null */
      } finally {
        if (mounted) setProfileLoading(false);
      }
    }
    void loadProfile();
    return () => {
      mounted = false;
    };
  }, [id]);

  useEffect(() => {
    if (!mentor) return;
    const tz = mentor.timezone?.trim() || getViewerIanaTimezone();
    setListingTimezone(tz);
  }, [mentor?.id, mentor?.timezone]);

  /** Similar mentors: load in the background so the main profile request is not blocked. */
  useEffect(() => {
    let cancelled = false;
    async function loadSimilar() {
      try {
        const res = await fetch('/api/mentors?limit=48');
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { mentors?: Mentor[] };
        if (
          cancelled ||
          !Array.isArray(data.mentors) ||
          data.mentors.length === 0
        )
          return;
        setAllMentors(data.mentors);
      } catch {
        /* sidebar stays empty */
      }
    }
    void loadSimilar();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const reloadMentor = useCallback(async () => {
    try {
      const mentorRes = await fetch(`/api/mentors/${id}`, { cache: 'no-store' });
      if (!mentorRes.ok) return;
      const mentorData = (await mentorRes.json()) as {
        mentor?: Mentor;
        viewerOwnsProfile?: boolean;
        bookedSlots?: { date: string; time_slot: string }[];
      };
      if (mentorData.mentor) {
        setMentor(mentorData.mentor);
        setViewerOwnsProfile(Boolean(mentorData.viewerOwnsProfile));
      }
      if (Array.isArray(mentorData.bookedSlots)) {
        setBookedOccupancy(mentorData.bookedSlots);
      }
    } catch {
      /* ignore */
    }
  }, [id]);

  const handleToggleAvailabilitySlot = useCallback(
    (calendarDateIso: string, slot: number) => {
      setAvailabilityEdit((prev) => {
        const updated = { ...prev };
        const row = normalizeRollingDayRow(updated[calendarDateIso]);
        row[slot] = !row[slot];
        updated[calendarDateIso] = row;
        return updated;
      });
    },
    [],
  );

  const commitListingTimezone = useCallback(
    async (nextTz: string) => {
      const trimmed = nextTz.trim();
      if (!trimmed || trimmed === listingTimezone) return;
      try {
        const patchRes = await fetch('/api/onboarding/mentor', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ timezone: trimmed }),
        });
        const patchData = (await patchRes.json().catch(() => ({}))) as {
          error?: string;
          timezone?: string;
          availability?: Record<string, boolean[]>;
        };
        if (!patchRes.ok) {
          throw new Error(patchData.error || 'Failed to update timezone.');
        }
        const mergedTz =
          typeof patchData.timezone === 'string' && patchData.timezone.trim() !== ''
            ? patchData.timezone.trim()
            : trimmed;
        setListingTimezone(mergedTz);
        const normalized =
          patchData.availability && typeof patchData.availability === 'object'
            ? normalizeAvailabilityFromApi(patchData.availability, mergedTz)
            : createEmptyRollingDateAvailability(mergedTz);
        setAvailabilityEdit(normalized);
        availabilityBaselineRef.current = JSON.parse(JSON.stringify(normalized)) as Record<
          string,
          boolean[]
        >;
        setAvailabilityDirty(false);
        setMentor((prev) =>
          prev ? { ...prev, timezone: mergedTz } : prev,
        );
        toast.success(
          t(
            'Listing timezone updated. Open hours keep the same real-world times, shown in your new zone.',
            '上架時區已更新；開放時段已換算為同一實際時間，並以新時區顯示。',
          ),
        );
      } catch (e) {
        toast.error(
          e instanceof Error ? e.message : t('Could not update timezone.', '無法更新時區。'),
        );
      }
    },
    [listingTimezone, t],
  );

  const handleSaveAvailability = useCallback(async () => {
    setAvailabilitySaving(true);
    try {
      const tz = listingTimezone.trim() || getViewerIanaTimezone();
      const res = await fetch('/api/onboarding/mentor', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          availability: availabilityEdit,
          timezone: tz,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Save failed.');
      }
      availabilityBaselineRef.current = JSON.parse(JSON.stringify(availabilityEdit)) as Record<
        string,
        boolean[]
      >;
      setAvailabilityDirty(false);
      toast.success(t('Availability saved.', '開放時間已儲存。'));
      await reloadMentor();
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : t('Failed to save.', '儲存失敗。'),
      );
    } finally {
      setAvailabilitySaving(false);
    }
  }, [availabilityEdit, listingTimezone, reloadMentor, t]);

  const pathwayRevisionSeen = useRef<number | null>(null);
  useEffect(() => {
    if (pathwayRevisionSeen.current === null) {
      pathwayRevisionSeen.current = pathwaySavedRevision;
      return;
    }
    if (pathwaySavedRevision === pathwayRevisionSeen.current) return;
    pathwayRevisionSeen.current = pathwaySavedRevision;
    if (!viewerOwnsProfile) return;
    void reloadMentor();
  }, [pathwaySavedRevision, viewerOwnsProfile, reloadMentor]);

  const canEditAsMentor = viewerOwnsProfile && userMode === 'mentor';
  useEffect(() => {
    if (!canEditAsMentor) setPublicEditOpen(false);
  }, [canEditAsMentor]);

  if (profileLoading) {
    return (
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-center px-4 py-24 lg:px-8">
        <Loader2
          className="h-8 w-8 animate-spin text-muted-foreground"
          aria-hidden
        />
        <p className="mt-4 text-sm text-muted-foreground">
          {t('Loading profile…', '載入資料中…')}
        </p>
      </div>
    );
  }

  if (!mentor) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 lg:px-8">
        <Link
          href="/discover"
          className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {t('Back', '返回')}
        </Link>
        <p className="text-sm text-muted-foreground">
          {t('Mentor not found.', '未找到導師。')}
        </p>
      </div>
    );
  }

  if (viewerOwnsProfile && !mentor.active) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 lg:px-8">
        <p
          role="status"
          className="text-center text-sm leading-relaxed text-muted-foreground"
        >
          {t(
            'Verification in progress. Thank you for your patience — your listing will go live after approval.',
            '驗證進行中，請耐心等候；審核通過後你的公開上架將會生效。',
          )}
        </p>
        <BecomeMentorModal />
      </div>
    );
  }

  const initials = mentor.name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2);

  const educationMs = mentor.milestones.filter((m) => m.type === 'education');
  const careerMs = mentor.milestones.filter((m) => m.type === 'career');
  const identityLines = multilineToListItems(mentor.identityStatus);
  const schoolLines = publicProfileSchoolLines(mentor);
  const companyLines = publicProfileCompanyLines(mentor);
  /** URL id is one listing row — Discover Study vs Job use different ids. */
  const listingFocus: 'study' | 'career' =
    mentor.mentorFocus === 'career' ? 'career' : 'study';
  /** Mentees only see the block for the listing they came from; owners see both when filled. */
  const showSchoolCreds =
    schoolLines.length > 0 &&
    (viewerOwnsProfile || listingFocus === 'study');
  const showCompanyCreds =
    companyLines.length > 0 &&
    (viewerOwnsProfile || listingFocus === 'career');
  const showPathwayLists = educationMs.length > 0 || careerMs.length > 0;
  const showMenteeExtras =
    identityLines.length > 0 || showSchoolCreds || showCompanyCreds;
  const currentPersonKey = mentorPersonKey(mentor);
  const similarMentors = (() => {
    const picked: Mentor[] = [];
    const indexByPerson = new Map<string, number>();
    for (const candidate of allMentors) {
      if (candidate.id === mentor.id) continue;
      const personKey = mentorPersonKey(candidate);
      if (personKey === currentPersonKey) continue;
      if (
        candidate.industry !== mentor.industry &&
        candidate.destination !== mentor.destination
      ) {
        continue;
      }
      const existingIndex = indexByPerson.get(personKey);
      if (existingIndex === undefined) {
        indexByPerson.set(personKey, picked.length);
        picked.push(candidate);
        continue;
      }
      const currentPick = picked[existingIndex];
      if (
        currentPick.mentorFocus !== mentor.mentorFocus &&
        candidate.mentorFocus === mentor.mentorFocus
      ) {
        picked[existingIndex] = candidate;
      }
    }
    return picked.slice(0, 3);
  })();

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 lg:px-8">
      {canEditAsMentor && availabilityDirty && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 rounded-full border border-border bg-background px-5 py-2.5 shadow-lg">
          <span className="text-sm text-muted-foreground">
            {t('Unsaved changes', '有未儲存的變更')}
          </span>
          <Button
            type="button"
            size="sm"
            disabled={availabilitySaving}
            onClick={() => void handleSaveAvailability()}
          >
            {availabilitySaving ? t('Saving...', '儲存中…') : t('Save', '儲存')}
          </Button>
        </div>
      )}
      {!viewerOwnsProfile && (
        <Link
          href="/discover"
          className="mb-8 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {t('Back', '返回')}
        </Link>
      )}

      <div className="grid gap-12 lg:grid-cols-[1fr_280px]">
        {/* Main */}
        <div className="min-w-0 space-y-10">
          {/* Profile header */}
          <div className="flex items-start gap-5">
            <Avatar className="h-16 w-16 shrink-0">
              <AvatarFallback className="bg-foreground text-background text-lg font-semibold">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-semibold text-foreground break-words [overflow-wrap:anywhere]">
                    {t(mentor.name, mentor.nameZh)}
                  </h1>
                </div>
                <p className="mt-0.5 text-sm text-muted-foreground break-words [overflow-wrap:anywhere]">
                  {displayMentorHeadline(mentor, t) ||
                    (canEditAsMentor
                      ? t(
                          'Add a headline in Edit profile.',
                          '請在「編輯個人資料」補上一句介紹。',
                        )
                      : '')}
                </p>
                <div className="mt-3 flex items-center gap-4 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <MessageSquare className="h-3.5 w-3.5" />
                    {mentor.sessions} {t('sessions', '次會話')}
                  </span>
                  {canEditAsMentor ? (
                    <span className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {formatIanaTimezoneLabel(
                        listingTimezone || getViewerIanaTimezone(),
                        locale,
                      )}
                    </span>
                  ) : null}
                </div>
              </div>
              {canEditAsMentor ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 shrink-0 gap-1.5 border-border text-xs font-normal"
                  onClick={() => setPublicEditOpen(true)}
                >
                  <PenLine className="h-3.5 w-3.5" />
                  {t('Edit profile', '編輯個人資料')}
                </Button>
              ) : (
                <Button
                  type="button"
                  className="h-11 shrink-0 rounded-full px-6 text-sm font-medium"
                  onClick={() => {
                    const target = document.getElementById('schedule')
                    if (!target) return
                    const top = target.getBoundingClientRect().top + window.scrollY - 80
                    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
                    if (reduceMotion) {
                      window.scrollTo(0, top)
                      return
                    }
                    const before = window.scrollY
                    window.scrollTo({ top, behavior: 'smooth' })
                    window.setTimeout(() => {
                      if (Math.abs(window.scrollY - before) < 2) window.scrollTo(0, top)
                    }, 60)
                  }}
                >
                  {t('Book a time', '預約時段')}
                </Button>
              )}
            </div>
          </div>

          {/* Pathway -- horizontal with flags */}
          <div className="min-w-0">
            <h2 className="mb-5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t('Pathway', '路徑')}
            </h2>
            <PathwayTimeline
              milestones={mentor.milestones}
              variant="horizontal"
            />
          </div>

          {showPathwayLists && (
            <div className="min-w-0 space-y-5">
              <h2 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {t('Education & experience', '學歷與經歷')}
              </h2>
              {educationMs.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-medium text-foreground">
                    {t('Education', '學歷')}
                  </p>
                  <ul className="ml-4 list-disc space-y-2 pl-1 text-sm leading-relaxed text-foreground marker:text-muted-foreground">
                    {educationMs.map((m, i) => {
                      const meta = milestoneListMeta(m);
                      return (
                        <li
                          key={`edu-${i}-${m.label}`}
                          className="min-w-0 break-words [overflow-wrap:anywhere]"
                        >
                          <span className="font-medium text-foreground">
                            {m.label}
                          </span>
                          {meta ? (
                            <span className="text-muted-foreground">
                              {' '}
                              — {meta}
                            </span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              {careerMs.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-medium text-foreground">
                    {t('Experience', '工作與經歷')}
                  </p>
                  <ul className="ml-4 list-disc space-y-2 pl-1 text-sm leading-relaxed text-foreground marker:text-muted-foreground">
                    {careerMs.map((m, i) => {
                      const meta = milestoneListMeta(m);
                      return (
                        <li
                          key={`car-${i}-${m.label}`}
                          className="min-w-0 break-words [overflow-wrap:anywhere]"
                        >
                          <span className="font-medium text-foreground">
                            {m.label}
                          </span>
                          {meta ? (
                            <span className="text-muted-foreground">
                              {' '}
                              — {meta}
                            </span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          )}

          <Separator />

          {/* About */}
          <div>
            <h2 className="mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t('About', '關於')}
            </h2>
            <p
              className={`min-w-0 break-words text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere] ${
                !t(mentor.bio, mentor.bioZh).trim() && canEditAsMentor
                  ? 'text-muted-foreground'
                  : 'text-foreground'
              }`}
            >
              {(() => {
                const body = t(mentor.bio, mentor.bioZh).trim();
                if (body) return body;
                if (canEditAsMentor) {
                  return t(
                    'No bio yet. Use Edit profile to add one.',
                    '尚未填寫介紹，請用「編輯個人資料」新增。',
                  );
                }
                return '';
              })()}
            </p>
          </div>

          {showMenteeExtras && (
            <>
              <Separator />
              <div>
                <h2 className="mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {t('Background mentees often ask about', '學員常問的背景')}
                </h2>
                <div className="space-y-5 text-sm leading-relaxed">
                  {identityLines.length > 0 && (
                    <div>
                      <p className="mb-2 text-xs font-medium text-foreground">
                        {t('Citizenship & visa context', '身分／公民與簽證')}
                      </p>
                      <ul className="ml-4 list-disc space-y-1.5 pl-1 text-foreground marker:text-muted-foreground">
                        {identityLines.map((line, i) => (
                          <li
                            key={`id-${i}`}
                            className="min-w-0 break-words [overflow-wrap:anywhere]"
                          >
                            {line}
                          </li>
                        ))}
                      </ul>
                      {canEditAsMentor && (
                        <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                          {t(
                            'Included on the booking form for this listing (study or career).',
                            '預約本公開檔時，學員在預約視窗會一併看到此區（升學或求職皆同）。',
                          )}
                        </p>
                      )}
                    </div>
                  )}
                  {showSchoolCreds && (
                    <div>
                      <p className="mb-2 text-xs font-medium text-foreground">
                        {t(
                          'School admits & programs (study)',
                          '學校錄取與選項（升學）',
                        )}
                      </p>
                      <ul className="ml-4 list-disc space-y-1.5 pl-1 text-foreground marker:text-muted-foreground">
                        {schoolLines.map((line, i) => (
                          <li
                            key={`sch-${i}`}
                            className="min-w-0 break-words [overflow-wrap:anywhere]"
                          >
                            {line}
                          </li>
                        ))}
                      </ul>
                      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                        {viewerOwnsProfile
                          ? t(
                              'Only applies to your Study listing: mentees see this on Discover → Study and when booking from that profile.',
                              '僅會顯示在「升學」公開檔：學員從 Explore／Discover「升學」或該檔預約時才會看到此區。',
                            )
                          : t(
                              'Shown because you opened this mentor from their Study listing.',
                              '你目前從「升學」管道開啟此頁，故顯示與升學相關的補充資訊。',
                            )}
                      </p>
                    </div>
                  )}
                  {showCompanyCreds && (
                    <div>
                      <p className="mb-2 text-xs font-medium text-foreground">
                        {t(
                          'Company offers & roles (career)',
                          '公司錄取與職缺（求職）',
                        )}
                      </p>
                      <ul className="ml-4 list-disc space-y-1.5 pl-1 text-foreground marker:text-muted-foreground">
                        {companyLines.map((line, i) => (
                          <li
                            key={`co-${i}`}
                            className="min-w-0 break-words [overflow-wrap:anywhere]"
                          >
                            {line}
                          </li>
                        ))}
                      </ul>
                      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                        {viewerOwnsProfile
                          ? t(
                              'Only applies to your Career listing: mentees see this on Discover → Job and when booking from that profile.',
                              '僅會顯示在「求職」公開檔：學員從 Explore／Discover「求職／Job」或該檔預約時才會看到此區。',
                            )
                          : t(
                              'Shown because you opened this mentor from their Career listing.',
                              '你目前從「求職」管道開啟此頁，故顯示與求職相關的補充資訊。',
                            )}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          <Separator />

          {/* Tags */}
          <div>
            <h2 className="mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t('Expertise', '專長')}
            </h2>
            <div className="flex flex-wrap gap-2">
              {Array.from(
                new Set(
                  (locale === "zh" ? mentor.tagsZh : mentor.tags).filter(Boolean),
                ),
              ).length > 0 ? (
                Array.from(
                  new Set(
                    (locale === "zh" ? mentor.tagsZh : mentor.tags).filter(Boolean),
                  ),
                ).map((tag) => (
                  <span
                    key={tag}
                    className="max-w-full break-words rounded-full border border-border px-3 py-1 text-xs text-muted-foreground [overflow-wrap:anywhere]"
                  >
                    {tag}
                  </span>
                ))
              ) : canEditAsMentor ? (
                <p className="text-sm text-muted-foreground">
                  {t(
                    'No expertise tags yet. Use Edit profile to add.',
                    '尚未設定專長標籤，請用「編輯個人資料」新增。',
                  )}
                </p>
              ) : null}
            </div>
          </div>

          <Separator />

          {/* Availability — matrix UI lives in AvailabilityGrid */}
          <div id="schedule" className="scroll-mt-20">
            <h2 className="mb-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t('Schedule a Session', '預約會話')}
            </h2>
            <p className="mb-4 max-w-2xl text-[11px] leading-relaxed text-muted-foreground sm:text-xs">
              {canEditAsMentor
                ? t(
                    'Each square is one hour in your listing timezone. Darker squares are open; tap to toggle. Booked squares stay locked.',
                    '每格一小時（以上架時區為準）。較深色為開放可預約，點擊切換；已預約格鎖定。',
                  )
                : t(
                    'Each square is one hour in this listing’s timezone. Tap a darker square to book.',
                    '每格為「上架時區」的一小時；點較深色格即可預約。',
                  )}
            </p>
            {canEditAsMentor ? (
              <div className="space-y-4">
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {t(
                    'Booked slots stay locked. Toggle other slots when you’re open, then save.',
                    '已被預約的時段會鎖定顯示。調整其餘可預約時段後按儲存。',
                  )}
                </p>
                <div className="max-w-xl">
                  <MentorTimezoneSetting
                    value={listingTimezone || getViewerIanaTimezone()}
                    onPick={commitListingTimezone}
                    disabled={availabilitySaving}
                  />
                </div>
                <AvailabilityGrid
                  availability={availabilityEdit}
                  mentorTimezone={listingTimezone || getViewerIanaTimezone()}
                  mentorName={t(mentor.name, mentor.nameZh)}
                  mentorProfileId={mentor.id}
                  mentorFocus={mentor.mentorFocus}
                  identityStatus={mentor.identityStatus}
                  credentialSchools={mentor.credentialSchools}
                  credentialCompanies={mentor.credentialCompanies}
                  mentorPreferredMeetingPlatform={
                    mentor.preferredMeetingPlatform ?? 'google_meet'
                  }
                  bookedOccupancy={bookedOccupancy}
                  mode="edit"
                  onToggle={handleToggleAvailabilitySlot}
                />
              </div>
            ) : (
              <div className="space-y-3">
                <AvailabilityGrid
                  availability={mentor.availability}
                  mentorTimezone={mentor.timezone}
                  mentorName={t(mentor.name, mentor.nameZh)}
                  mentorProfileId={mentor.id}
                  mentorFocus={mentor.mentorFocus}
                  identityStatus={mentor.identityStatus}
                  credentialSchools={mentor.credentialSchools}
                  credentialCompanies={mentor.credentialCompanies}
                  mentorPreferredMeetingPlatform={
                    mentor.preferredMeetingPlatform ?? 'google_meet'
                  }
                  sessionPriceCents={mentor.sessionPriceCents}
                  blockSelfBooking={viewerOwnsProfile}
                  hideSelfBookingBanner={viewerOwnsProfile}
                  listingAcceptsBookings={mentor.servicesOffered !== false}
                  bookedOccupancy={bookedOccupancy}
                  onBookingConfirmed={() => void reloadMentor()}
                  availabilityRequestEligible={
                    !viewerOwnsProfile &&
                    userMode === 'mentee' &&
                    mentor.servicesOffered !== false
                  }
                  onAvailabilityRequestSent={() => void reloadMentor()}
                  mode="book"
                />
              </div>
            )}
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-8">
          {/* Quick Info */}
          <div>
            <h3 className="mb-4 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t('Details', '詳情')}
            </h3>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  {t('Origin', '來源')}
                </span>
                <span className="font-medium text-foreground">
                  {mentor.originFlag} {mentor.origin}
                </span>
              </div>
              <Separator />
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  {t('Destination', '目的地')}
                </span>
                <span className="font-medium text-foreground">
                  {mentor.destinationFlag} {mentor.destination}
                </span>
              </div>
              <Separator />
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  {t('Industry', '行業')}
                </span>
                <span className="font-medium text-foreground">
                  {mentor.industry}
                </span>
              </div>
              {canEditAsMentor ? (
                <>
                  <Separator />
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      {t('Timezone', '時區')}
                    </span>
                    <span className="font-medium text-foreground">
                      {formatIanaTimezoneLabel(
                        listingTimezone || getViewerIanaTimezone(),
                        locale,
                      )}
                    </span>
                  </div>
                </>
              ) : null}
            </div>
          </div>

          {/* Languages */}
          <div>
            <h3 className="mb-4 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5" />
                {t('Languages', '語言')}
              </span>
            </h3>
            <div className="flex flex-wrap gap-2">
              {mentor.languages.map((lang) => (
                <span
                  key={lang}
                  className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground"
                >
                  {lang}
                </span>
              ))}
            </div>
          </div>

          {!viewerOwnsProfile && (
            <div>
              <h3 className="mb-4 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {t('Similar Mentors', '相似導師')}
              </h3>
              <div className="space-y-3">
                {similarMentors.map((m) => {
                    const mInitials = m.name
                      .split(' ')
                      .map((n) => n[0])
                      .join('')
                      .slice(0, 2);
                    return (
                      <Link
                        key={m.id}
                        href={`/mentor/${m.id}`}
                        className="flex items-center gap-3 rounded-sm py-1.5 transition-colors hover:bg-secondary -mx-2 px-2"
                      >
                        <Avatar className="h-8 w-8 shrink-0">
                          <AvatarFallback className="bg-foreground text-background text-[10px] font-semibold">
                            {mInitials}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">
                            {t(m.name, m.nameZh)}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {m.originFlag} {m.destinationFlag} {m.industry}
                          </p>
                        </div>
                      </Link>
                    );
                  })}
              </div>
            </div>
          )}
        </div>
      </div>

      <BecomeMentorModal />
      {canEditAsMentor ? (
        <MentorProfileEditDialog
          open={publicEditOpen}
          onOpenChange={setPublicEditOpen}
          mentorProfileId={id}
          mentor={mentor}
          onSaved={reloadMentor}
        />
      ) : null}
    </div>
  );
}

export default function MentorProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return <MentorProfileContent id={id} />;
}
