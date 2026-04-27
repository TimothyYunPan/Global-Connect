'use client';

import { use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Loader2,
  MessageSquare,
  Globe,
  Clock,
  Check,
  PenLine,
  BellRing,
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
  createEmptyRollingDateAvailability,
  normalizeAvailabilityFromApi,
} from '@/lib/mentor-availability-grid';

function displayMentorHeadline(
  mentor: Mentor,
  t: (en: string, zh: string) => string,
) {
  const co = mentor.company?.trim();
  const titlePart = t(mentor.title, mentor.titleZh).trim();
  return titlePart;
}

function MentorProfileContent({ id }: { id: string }) {
  const { t } = useI18n();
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
  const [requestingAvailability, setRequestingAvailability] = useState(false);
  const [availabilityRequestSent, setAvailabilityRequestSent] = useState(false);

  useEffect(() => {
    if (!mentor) return;
    const tz = mentor.timezone?.trim() || 'UTC';
    setAvailabilityEdit(
      normalizeAvailabilityFromApi(mentor.availability ?? {}, tz),
    );
  }, [mentor]);

  useEffect(() => {
    let mounted = true;
    setProfileLoading(true);
    setMentor(null);
    setViewerOwnsProfile(false);
    async function loadProfile() {
      try {
        const mentorRes = await fetch(`/api/mentors/${id}`);
        if (!mentorRes.ok) {
          return;
        }
        const mentorData = (await mentorRes.json()) as {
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
      const mentorRes = await fetch(`/api/mentors/${id}`);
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
        const row = [
          ...(updated[calendarDateIso] ??
            Array.from({ length: 8 }, () => false)),
        ];
        row[slot] = !row[slot];
        updated[calendarDateIso] = row;
        return updated;
      });
      setAvailabilityDirty(true);
    },
    [],
  );

  const handleSaveAvailability = useCallback(async () => {
    setAvailabilitySaving(true);
    try {
      const res = await fetch('/api/onboarding/mentor', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ availability: availabilityEdit }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Save failed.');
      }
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
  }, [availabilityEdit, reloadMentor, t]);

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
  const normalizedMentorAvailability = useMemo(
    () =>
      normalizeAvailabilityFromApi(
        mentor?.availability ?? {},
        mentor?.timezone?.trim() || 'UTC',
      ),
    [mentor],
  );
  const hasOpenAvailability = useMemo(
    () =>
      Object.values(normalizedMentorAvailability).some((row) =>
        row.some((slot) => slot),
      ),
    [normalizedMentorAvailability],
  );
  const showAvailabilityRequestCta =
    !canEditAsMentor &&
    !viewerOwnsProfile &&
    userMode === 'mentee' &&
    !hasOpenAvailability;

  const handleRequestNextWeekAvailability = useCallback(async () => {
    if (!mentor || requestingAvailability) return;
    setRequestingAvailability(true);
    try {
      const message = t(
        `Hi ${t(mentor.name, mentor.nameZh)}, when you have a chance, would you be open to sharing any available times for next week? Thank you so much!`,
        `嗨 ${t(mentor.name, mentor.nameZh)}，若您方便的話，想禮貌詢問是否可以開放下週可預約時段？非常感謝您！`,
      );
      const res = await fetch('/api/mentor-availability-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mentorProfileId: mentor.id,
          message,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        if (res.status === 401) {
          toast.error(t('Please sign in first.', '請先登入後再操作。'));
          return;
        }
        if (res.status === 429) {
          toast.error(
            t(
              'You already sent a recent reminder to this mentor.',
              '你最近已經提醒過這位 mentor 了，先等等對方回覆喔。',
            ),
          );
          return;
        }
        if (res.status === 409) {
          toast.error(
            t(
              'This mentor already has open slots now.',
              '這位 mentor 目前已經開放可預約時段囉。',
            ),
          );
          await reloadMentor();
          return;
        }
        toast.error(
          data.error || t('Failed to send request.', '送出提醒失敗，請稍後再試。'),
        );
        return;
      }
      setAvailabilityRequestSent(true);
      toast.success(
        t(
          'Request sent. Your mentor will receive a polite reminder.',
          '已送出提醒，mentor 會收到你禮貌的開時段請求。',
        ),
      );
    } catch {
      toast.error(t('Failed to send request.', '送出提醒失敗，請稍後再試。'));
    } finally {
      setRequestingAvailability(false);
    }
  }, [mentor, reloadMentor, requestingAvailability, t]);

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
  /** URL `id` is one listing row — Discover Study vs Job links use study vs career row ids. */
  const listingForView: 'study' | 'career' =
    mentor.mentorFocus === 'career' ? 'career' : 'study';
  const showSchoolCreds = listingForView === 'study' && schoolLines.length > 0;
  const showCompanyCreds =
    listingForView === 'career' && companyLines.length > 0;
  const showPathwayLists = educationMs.length > 0 || careerMs.length > 0;
  const showMenteeExtras =
    identityLines.length > 0 || showSchoolCreds || showCompanyCreds;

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
        <div className="space-y-10">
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
                  <h1 className="text-xl font-semibold text-foreground">
                    {t(mentor.name, mentor.nameZh)}
                  </h1>
                  {mentor.verified && (
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-foreground">
                      <Check
                        className="h-2.5 w-2.5 text-background"
                        strokeWidth={3}
                      />
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-sm text-muted-foreground">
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
                  <span className="flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {mentor.timezone}
                  </span>
                </div>
              </div>
              {canEditAsMentor && (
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
              )}
            </div>
          </div>

          {/* Pathway -- horizontal with flags */}
          <div>
            <h2 className="mb-5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t('Pathway', '路徑')}
            </h2>
            <PathwayTimeline
              milestones={mentor.milestones}
              variant="horizontal"
            />
          </div>

          {showPathwayLists && (
            <div className="space-y-5">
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
                        <li key={`edu-${i}-${m.label}`}>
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
                        <li key={`car-${i}-${m.label}`}>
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
              className={`text-sm leading-relaxed whitespace-pre-wrap ${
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
                          <li key={`id-${i}`}>{line}</li>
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
                          <li key={`sch-${i}`}>{line}</li>
                        ))}
                      </ul>
                      {canEditAsMentor && (
                        <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                          {t(
                            'Discover → Study: mentees see this with your study listing; booking uses the same context.',
                            'Explore／Discover「升學」分頁：學員由此連結看到你的升學補充；預約時亦沿用此脈絡。',
                          )}
                        </p>
                      )}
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
                          <li key={`co-${i}`}>{line}</li>
                        ))}
                      </ul>
                      {canEditAsMentor && (
                        <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                          {t(
                            'Discover → Job: mentees see this with your career listing; booking uses the same context.',
                            'Explore／Discover「求職／Job」分頁：學員由此連結看到你的求職補充；預約時亦沿用此脈絡。',
                          )}
                        </p>
                      )}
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
                new Set([...mentor.tags, ...mentor.tagsZh].filter(Boolean)),
              ).length > 0 ? (
                Array.from(
                  new Set([...mentor.tags, ...mentor.tagsZh].filter(Boolean)),
                ).map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground"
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

          {/* Availability */}
          <div>
            <h2 className="mb-5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t('Schedule a Session', '預約會話')}
            </h2>
            {canEditAsMentor ? (
              <div className="space-y-4">
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {t(
                    'Booked slots stay locked. Toggle other slots when you’re open, then save.',
                    '已被預約的時段會鎖定顯示。調整其餘可預約時段後按儲存。',
                  )}
                </p>
                <AvailabilityGrid
                  availability={availabilityEdit}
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
                  bookedOccupancy={bookedOccupancy}
                  mode="edit"
                  onToggle={handleToggleAvailabilitySlot}
                />
              </div>
            ) : (
              <div className="space-y-4">
                {showAvailabilityRequestCta && (
                  <div className="rounded-md border border-border bg-secondary/40 p-4">
                    <p className="text-sm text-foreground">
                      {t(
                        'This mentor currently has no open slots.',
                        '這位 mentor 目前沒有開放時段。',
                      )}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {t(
                        'You can send a polite reminder and ask whether they might open times next week.',
                        '你可以禮貌提醒對方，詢問是否方便開放下週可預約時段。',
                      )}
                    </p>
                    <Button
                      type="button"
                      className="mt-3 gap-1.5"
                      variant="outline"
                      disabled={requestingAvailability || availabilityRequestSent}
                      onClick={() => void handleRequestNextWeekAvailability()}
                    >
                      <BellRing className="h-3.5 w-3.5" />
                      {availabilityRequestSent
                        ? t('Reminder sent', '已送出提醒')
                        : requestingAvailability
                          ? t('Sending...', '送出中…')
                          : t(
                              'Kindly ask for next-week availability',
                              '禮貌詢問下週可預約時段',
                            )}
                    </Button>
                  </div>
                )}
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
                  blockSelfBooking={viewerOwnsProfile}
                  hideSelfBookingBanner={viewerOwnsProfile}
                  bookedOccupancy={bookedOccupancy}
                  onBookingConfirmed={() => void reloadMentor()}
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
              <Separator />
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  {t('Timezone', '時區')}
                </span>
                <span className="font-medium text-foreground">
                  {mentor.timezone.split('/').pop()}
                </span>
              </div>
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

          {/* Similar Mentors */}
          <div>
            <h3 className="mb-4 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t('Similar Mentors', '相似導師')}
            </h3>
            <div className="space-y-3">
              {allMentors
                .filter(
                  (m) =>
                    m.id !== mentor.id &&
                    (m.industry === mentor.industry ||
                      m.destination === mentor.destination),
                )
                .slice(0, 3)
                .map((m) => {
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
