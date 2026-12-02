import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
  fetchDevMockMenteeJourneyId,
  isDevMockRequestUser,
  resolveRequestUser,
} from '@/lib/server/dev-auth';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';
import { isSupabaseMissingColumn } from '@/lib/supabase-schema-error';
import type { Appointment, MentorFocus } from '@/lib/data';
import {
  type BookingDomainId,
  defaultBookingStageForDomain,
  inferBookingDomainFromStage,
  isValidBooking,
} from '@/lib/booking-stage';
import {
  GRID_DAY_NAMES,
  GRID_TIME_SLOTS,
  isSlotStartInFuture,
  nextCalendarDateForWeekday,
  nextFourteenDateStringsInTimezone,
} from '@/lib/mentor-availability-slot';
import {
  mergeAvailabilityRowsForRollingWindow,
  type MentorAvailabilitySlotRow,
} from '@/lib/mentor-availability-grid';
import {
  withMentorCancellationInbox,
  withMenteeCancellationInbox,
  withThankYouInbox,
} from '@/lib/mentor-cancel-inbox';
import {
  withMenteePreSessionNoteInbox,
  withMentorPreSessionNoteInbox,
} from '@/lib/pre-session-note-inbox';
import { fetchMenteeAppointmentRawRows } from '@/lib/fetch-mentee-appointment-rows';
import {
  rowCancellationReason,
  rowCancelledByRaw,
} from '@/lib/appointment-row-fields';

const APPOINTMENT_SELECT_WITH_STAGE =
  'id,mentor_profile_id,mentor_display_name,mentor_display_name_zh,date,time_slot,status,type,message,booking_stage,meeting_link,pre_session_note_mentor,pre_session_note_mentor_at,pre_session_note_mentee,pre_session_note_mentee_at';
const APPOINTMENT_SELECT_LEGACY =
  'id,mentor_profile_id,mentor_display_name,mentor_display_name_zh,date,time_slot,status,type,message,meeting_link,pre_session_note_mentor,pre_session_note_mentor_at,pre_session_note_mentee,pre_session_note_mentee_at';
const APPOINTMENT_SELECT_LEGACY_NO_LINK =
  'id,mentor_profile_id,mentor_display_name,mentor_display_name_zh,date,time_slot,status,type,message';

type AppointmentInsertedRow = {
  id: string;
  mentor_profile_id: string;
  mentor_display_name: string;
  mentor_display_name_zh: string | null;
  date: string;
  time_slot: string;
  status: Appointment['status'];
  type: Appointment['type'];
  message: string | null;
  booking_stage?: string | null;
  meeting_link?: string | null;
};

const DAY_NAMES = GRID_DAY_NAMES;
const TIME_SLOT_LABELS = GRID_TIME_SLOTS;

type MentorProfileJoin = {
  id: string;
  profile_id: string;
  mentor_focus: string | null;
  timezone?: string | null;
  preferred_meeting_platform?: string | null;
  profiles: { full_name: string; full_name_zh: string | null } | null;
};

type MentorAvailabilityRequestRow = {
  id: string;
  mentor_profile_id: string;
  message: string;
  created_at: string | null;
  profiles: ProfileJoinRow | ProfileJoinRow[] | null;
  mentor_profiles:
    | { timezone?: string | null }
    | { timezone?: string | null }[]
    | null;
};

function laneFromRow(focus: string | null): BookingDomainId {
  return focus === 'career' ? 'career' : 'study';
}

function parseDevExpiresAt(
  bookingStage: string | null | undefined,
): string | null {
  if (!bookingStage?.startsWith('dev_exp:')) return null;
  return bookingStage.slice('dev_exp:'.length) || null;
}

function parseAppointmentTimezone(
  nested:
    | { timezone?: string | null }
    | { timezone?: string | null }[]
    | null
    | undefined,
): string {
  const raw = Array.isArray(nested) ? nested[0]?.timezone : nested?.timezone;
  return typeof raw === 'string' && raw.trim() ? raw.trim() : '';
}

function parseAppointmentMentorFocus(
  nested:
    | { mentor_focus: string | null }
    | { mentor_focus: string | null }[]
    | null,
  stage: string | null,
): MentorFocus | null {
  const raw = Array.isArray(nested)
    ? nested[0]?.mentor_focus
    : nested?.mentor_focus;
  if (raw === 'career' || raw === 'study') return raw;
  return stage ? inferBookingDomainFromStage(stage) : null;
}

export async function POST(request: Request) {
  const supabase = await createServerSupabaseClient();
  const user = await resolveRequestUser(supabase);

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const devMockUser = isDevMockRequestUser(user);
  const dbClient = devMockUser ? getSupabaseAdminClient() ?? supabase : supabase;

  const body = (await request.json().catch(() => ({}))) as {
    mentorProfileId?: string;
    /** YYYY-MM-DD — required for new 14-day schedule UI */
    calendarDate?: string;
    /** Legacy: weekday Mon…Sun when `calendarDate` omitted */
    day?: string;
    slotIndex?: number;
    message?: string;
    meetingLink?: string;
    bookingStage?: string;
    devExpiresAt?: string;
    devMode?: boolean;
  };

  const mentorProfileId =
    typeof body.mentorProfileId === 'string' ? body.mentorProfileId.trim() : '';
  const calendarDateRaw =
    typeof body.calendarDate === 'string' ? body.calendarDate.trim() : '';
  const day = typeof body.day === 'string' ? body.day.trim() : '';
  const slotIndex = typeof body.slotIndex === 'number' ? body.slotIndex : NaN;
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  const meetingLink =
    typeof body.meetingLink === 'string' ? body.meetingLink.trim() : '';
  const rawStage =
    typeof body.bookingStage === 'string' ? body.bookingStage.trim() : '';
  const devExpiresAt =
    process.env.NODE_ENV === 'development' &&
    typeof body.devExpiresAt === 'string'
      ? body.devExpiresAt.trim()
      : null;
  const devMode =
    process.env.NODE_ENV === 'development' && body.devMode === true;

  const hasCalendar = /^\d{4}-\d{2}-\d{2}$/.test(calendarDateRaw);
  if (
    !mentorProfileId ||
    (!devMode &&
      !hasCalendar &&
      !DAY_NAMES.includes(day as (typeof DAY_NAMES)[number]))
  ) {
    return NextResponse.json(
      { error: 'Invalid mentor or time selection.' },
      { status: 400 },
    );
  }
  if (
    !devMode &&
    (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex > 23)
  ) {
    return NextResponse.json({ error: 'Invalid time slot.' }, { status: 400 });
  }
  if (!message && !devMode) {
    return NextResponse.json(
      { error: 'Message is required.' },
      { status: 400 },
    );
  }
  let menteeJourneyId: string | null = null;
  if (devMockUser) {
    menteeJourneyId = await fetchDevMockMenteeJourneyId();
  } else {
    const { data: menteeProfile, error: menteeError } = await supabase
      .from('mentee_profiles')
      .select('id')
      .eq('profile_id', user.id)
      .maybeSingle();

    if (menteeError) {
      return NextResponse.json({ error: menteeError.message }, { status: 500 });
    }
    menteeJourneyId = menteeProfile?.id ?? null;
  }

  if (!menteeJourneyId) {
    return NextResponse.json(
      {
        error: devMockUser
          ? 'Dev mentee profile could not sync to database. Check Supabase URL / SERVICE_ROLE_KEY.'
          : 'Mentee profile not found. Try signing out and back in.',
      },
      { status: 404 },
    );
  }

  const mentorSelectWithServices =
    'id, profile_id, mentor_focus, services_offered, timezone, preferred_meeting_platform, profiles!inner(full_name, full_name_zh)';
  const mentorSelectLegacy =
    'id, profile_id, mentor_focus, timezone, preferred_meeting_platform, profiles!inner(full_name, full_name_zh)';

  let { data: mentorRow, error: mentorError } = await dbClient
    .from('mentor_profiles')
    .select(mentorSelectWithServices)
    .eq('id', mentorProfileId)
    .maybeSingle();

  if (mentorError && isSupabaseMissingColumn(mentorError, 'services_offered')) {
    ;({ data: mentorRow, error: mentorError } = await dbClient
      .from('mentor_profiles')
      .select(mentorSelectLegacy)
      .eq('id', mentorProfileId)
      .maybeSingle());
  }

  if (mentorError) {
    return NextResponse.json({ error: mentorError.message }, { status: 500 });
  }
  if (!mentorRow) {
    return NextResponse.json({ error: 'Mentor not found.' }, { status: 404 });
  }

  const m = mentorRow as unknown as MentorProfileJoin & {
    services_offered?: boolean | null;
  };
  if (!devMode && m.services_offered === false) {
    return NextResponse.json(
      {
        error:
          'This mentor is not accepting new bookings for this listing right now.',
      },
      { status: 403 },
    );
  }

  if (!devMode && m.profile_id === user.id) {
    return NextResponse.json(
      { error: 'You cannot book a session with yourself.' },
      { status: 403 },
    );
  }
  const displayName = m.profiles?.full_name?.trim();
  const displayNameZh = m.profiles?.full_name_zh?.trim();
  if (!displayName) {
    return NextResponse.json(
      { error: 'Mentor profile is incomplete.' },
      { status: 422 },
    );
  }

  const lane = laneFromRow(m.mentor_focus);
  const bookingStage = devMode
    ? 'dev_test'
    : rawStage && isValidBooking(lane, rawStage)
      ? rawStage
      : defaultBookingStageForDomain(lane);

  const mentorTz =
    typeof m.timezone === 'string' && m.timezone.trim() !== ''
      ? m.timezone.trim()
      : 'UTC';
  const preferredPlatform =
    m.preferred_meeting_platform === 'zoom'
      ? 'zoom'
      : m.preferred_meeting_platform === 'both'
        ? 'both'
        : 'google_meet';
  const isZoomLink = /^https?:\/\/([a-z0-9-]+\.)?zoom\.us\/.+/i.test(
    meetingLink,
  );
  const isMeetLink = /^https?:\/\/meet\.google\.com\/.+/i.test(meetingLink);
  if (!devMode) {
    const validLink =
      preferredPlatform === 'zoom'
        ? isZoomLink
        : preferredPlatform === 'google_meet'
          ? isMeetLink
          : isZoomLink || isMeetLink;
    if (!validLink) {
      return NextResponse.json(
        {
          error:
            preferredPlatform === 'zoom'
              ? 'Please provide a valid Zoom link.'
              : preferredPlatform === 'google_meet'
                ? 'Please provide a valid Google Meet link.'
                : 'Please provide a valid Google Meet or Zoom link.',
        },
        { status: 400 },
      );
    }
  }

  // Dev mode: use a special DEV time_slot encoding the start time (now), expires in 1 min
  if (devMode) {
    const now = new Date();
    const devTimeSlot = `DEV:${now.toISOString()}`;
    const dateStr = now.toISOString().slice(0, 10);
    const { data: inserted, error: insertError } = await dbClient
      .from('appointments')
      .insert({
        mentor_profile_id: mentorProfileId,
        mentee_journey_id: menteeJourneyId,
        mentee_profile_id: user.id,
        mentor_display_name: displayName,
        mentor_display_name_zh: displayNameZh ?? null,
        date: dateStr,
        time_slot: devTimeSlot,
        status: 'confirmed',
        type: 'sent',
        message: message || '[Dev test — 1-min session]',
      })
      .select('id,date,time_slot')
      .single();
    if (insertError)
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    return NextResponse.json({ ok: true, appointment: inserted });
  }

  let dateStr: string;
  if (hasCalendar) {
    dateStr = calendarDateRaw;
    const allowed = new Set(nextFourteenDateStringsInTimezone(mentorTz));
    if (!allowed.has(dateStr)) {
      return NextResponse.json(
        { error: 'Choose a date within the next two weeks.' },
        { status: 400 },
      );
    }
  } else {
    try {
      dateStr = nextCalendarDateForWeekday(day);
    } catch {
      return NextResponse.json({ error: 'Invalid day.' }, { status: 400 });
    }
  }

  const timeSlot = TIME_SLOT_LABELS[slotIndex];

  if (!isSlotStartInFuture(dateStr, slotIndex, mentorTz, new Date())) {
    return NextResponse.json(
      { error: 'That time has already passed.' },
      { status: 400 },
    );
  }

  const { data: availRows, error: availErr } = await dbClient
    .from('mentor_availability_slots')
    .select('day,calendar_date,slot_index,is_available')
    .eq('mentor_profile_id', mentorProfileId);

  if (availErr) {
    return NextResponse.json({ error: availErr.message }, { status: 500 });
  }

  const availGrid = mergeAvailabilityRowsForRollingWindow(
    (availRows ?? []) as MentorAvailabilitySlotRow[],
    mentorTz,
  );
  if (!availGrid[dateStr]?.[slotIndex]) {
    return NextResponse.json(
      { error: 'That time is not available for booking.' },
      { status: 400 },
    );
  }

  const { count: existingCount, error: occErr } = await dbClient
    .from('appointments')
    .select('id', { count: 'exact', head: true })
    .eq('mentor_profile_id', mentorProfileId)
    .eq('date', dateStr)
    .eq('time_slot', timeSlot)
    .in('status', ['pending', 'confirmed']);

  if (occErr) {
    return NextResponse.json({ error: occErr.message }, { status: 500 });
  }
  if ((existingCount ?? 0) > 0) {
    return NextResponse.json(
      { error: 'This time slot is already booked.' },
      { status: 409 },
    );
  }

  const insertPayload = {
    mentor_profile_id: mentorProfileId,
    mentee_journey_id: menteeJourneyId,
    mentee_profile_id: user.id,
    mentor_display_name: displayName,
    mentor_display_name_zh: displayNameZh ?? null,
    date: dateStr,
    time_slot: timeSlot,
    status: 'confirmed' as const,
    type: 'sent' as const,
    message:
      `${message}\n\nMeeting link (${isZoomLink ? 'Zoom' : isMeetLink ? 'Google Meet' : preferredPlatform === 'zoom' ? 'Zoom' : preferredPlatform === 'google_meet' ? 'Google Meet' : 'Meeting'}): ${meetingLink}`.trim(),
    meeting_link: meetingLink || null,
    booking_stage: bookingStage,
  };

  let inserted: AppointmentInsertedRow | null = null;
  let insertError: { message?: string } | null = null;

  let attempt = await dbClient
    .from('appointments')
    .insert(insertPayload)
    .select(APPOINTMENT_SELECT_WITH_STAGE)
    .maybeSingle();

  inserted = attempt.data as AppointmentInsertedRow | null;
  insertError = attempt.error;

  if (insertError && isSupabaseMissingColumn(insertError, 'booking_stage')) {
    const { booking_stage: _omit, ...withoutStage } = insertPayload;
    attempt = await dbClient
      .from('appointments')
      .insert(withoutStage)
      .select(APPOINTMENT_SELECT_LEGACY)
      .maybeSingle();
    inserted = attempt.data as AppointmentInsertedRow | null;
    insertError = attempt.error;
  }
  if (insertError && isSupabaseMissingColumn(insertError, 'meeting_link')) {
    const { meeting_link: _omitMeeting, ...withoutMeeting } = insertPayload;
    attempt = await dbClient
      .from('appointments')
      .insert(withoutMeeting)
      .select(APPOINTMENT_SELECT_LEGACY_NO_LINK)
      .maybeSingle();
    inserted = attempt.data as AppointmentInsertedRow | null;
    insertError = attempt.error;
  }

  if (insertError) {
    return NextResponse.json({ error: insertError.message }, { status: 500 });
  }
  if (!inserted) {
    return NextResponse.json(
      { error: 'Failed to create appointment.' },
      { status: 500 },
    );
  }

  const row = inserted;

  const mentorFocus: MentorFocus = lane === 'career' ? 'career' : 'study';
  const stageOut =
    typeof row.booking_stage === 'string' && row.booking_stage.length > 0
      ? row.booking_stage
      : defaultBookingStageForDomain(lane);

  return NextResponse.json({
    appointment: {
      id: row.id,
      mentorId: row.mentor_profile_id,
      mentorName: row.mentor_display_name,
      mentorNameZh: row.mentor_display_name_zh ?? row.mentor_display_name,
      date: row.date,
      timeSlot: row.time_slot,
      status: row.status,
      type: row.type,
      message: row.message ?? '',
      meetingLink: row.meeting_link ?? null,
      bookingStage: stageOut,
      mentorFocus,
    },
  });
}

type ProfileJoinRow = { full_name: string | null; full_name_zh: string | null };

function profilesJoinOne(
  nested: ProfileJoinRow | ProfileJoinRow[] | null | undefined,
): ProfileJoinRow | null {
  if (!nested) return null;
  const row = Array.isArray(nested) ? nested[0] : nested;
  return row ?? null;
}

export async function GET(request: Request) {
  const supabase = await createServerSupabaseClient();
  const user = await resolveRequestUser(supabase);

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const devMockUser = isDevMockRequestUser(user);
  const dbClient = devMockUser ? getSupabaseAdminClient() ?? supabase : supabase;

  const scope =
    new URL(request.url).searchParams.get('scope') === 'mentor'
      ? 'mentor'
      : 'mentee';

  if (scope === 'mentor') {
    const { data: mentorRows, error: mentorListErr } = await supabase
      .from('mentor_profiles')
      .select('id')
      .eq('profile_id', user.id);

    if (mentorListErr) {
      return NextResponse.json(
        { error: mentorListErr.message },
        { status: 500 },
      );
    }

    const mentorIds = (mentorRows ?? []).map((r) => r.id).filter(Boolean);
    if (mentorIds.length === 0) {
      return NextResponse.json({
        appointments: [],
        metrics: { pending: 0, confirmed: 0, completed: 0, cancelled: 0 },
      });
    }

    let listFirst = await supabase
      .from('appointments')
      .select(
        'id,mentor_profile_id,mentor_display_name,mentor_display_name_zh,date,time_slot,status,type,message,meeting_link,booking_stage,cancellation_reason,cancelled_by,completed_by,thank_you_note,created_at,pre_session_note_mentor,pre_session_note_mentor_at,pre_session_note_mentee,pre_session_note_mentee_at,profiles(full_name,full_name_zh),mentor_profiles(mentor_focus,timezone)',
      )
      .in('mentor_profile_id', mentorIds)
      .order('date', { ascending: true });

    let rawRowsMentor: unknown = listFirst.data;
    let mentorListError = listFirst.error;

    if (
      mentorListError &&
      (isSupabaseMissingColumn(mentorListError, 'booking_stage') ||
        isSupabaseMissingColumn(mentorListError, 'completed_by') ||
        isSupabaseMissingColumn(mentorListError, 'thank_you_note'))
    ) {
      const listFallback = await supabase
        .from('appointments')
        .select(
          'id,mentor_profile_id,mentor_display_name,mentor_display_name_zh,date,time_slot,status,type,message,meeting_link,cancellation_reason,cancelled_by,created_at,profiles(full_name,full_name_zh),mentor_profiles(mentor_focus,timezone)',
        )
        .in('mentor_profile_id', mentorIds)
        .order('date', { ascending: true });
      rawRowsMentor = listFallback.data;
      mentorListError = listFallback.error;
    }

    if (mentorListError) {
      return NextResponse.json(
        { error: mentorListError.message },
        { status: 500 },
      );
    }

    const mentorAppointmentRows = (
      Array.isArray(rawRowsMentor) ? rawRowsMentor : []
    ) as Array<{
      id: string;
      mentor_profile_id: string;
      mentor_display_name: string;
      mentor_display_name_zh: string | null;
      date: string;
      time_slot: string;
      status: Appointment['status'];
      type: Appointment['type'];
      message: string | null;
      meeting_link?: string | null;
      pre_session_note_mentor?: string | null;
      pre_session_note_mentor_at?: string | null;
      pre_session_note_mentee?: string | null;
      pre_session_note_mentee_at?: string | null;
      booking_stage?: string | null;
      cancellation_reason?: string | null;
      cancelled_by?: string | null;
      completed_by?: string | null;
      thank_you_note?: string | null;
      created_at?: string | null;
      profiles: ProfileJoinRow | ProfileJoinRow[] | null;
      mentor_profiles:
        | { mentor_focus: string | null; timezone?: string | null }
        | { mentor_focus: string | null; timezone?: string | null }[]
        | null;
    }>;

    const appointmentsMapped = mentorAppointmentRows.map((row) => {
      const mp = profilesJoinOne(row.profiles);
      const menteeNameRaw =
        mp?.full_name?.trim() || mp?.full_name_zh?.trim() || '';
      const cb = typeof row.cancelled_by === 'string' ? row.cancelled_by : null;
      const cancelledBy: Appointment['cancelledBy'] =
        cb === 'mentor' ? 'mentor' : cb === 'mentee' ? 'mentee' : null;
      return {
        id: row.id,
        mentorId: row.mentor_profile_id,
        mentorName: row.mentor_display_name,
        mentorNameZh: row.mentor_display_name_zh ?? row.mentor_display_name,
        menteeName: menteeNameRaw || 'Mentee',
        menteeNameZh: mp?.full_name_zh?.trim() || menteeNameRaw || '學員',
        date: row.date,
        timeSlot: row.time_slot,
        status: row.status,
        type: 'received' as const,
        message: row.message ?? '',
        meetingLink: row.meeting_link ?? null,
        preSessionNoteMentor: row.pre_session_note_mentor ?? null,
        preSessionNoteMentorAt: row.pre_session_note_mentor_at ?? null,
        preSessionNoteMentee: row.pre_session_note_mentee ?? null,
        preSessionNoteMenteeAt: row.pre_session_note_mentee_at ?? null,
        bookingStage: row.booking_stage ?? null,
        mentorFocus: parseAppointmentMentorFocus(
          row.mentor_profiles,
          row.booking_stage ?? null,
        ),
        cancellationReason: rowCancellationReason(row),
        cancelledBy,
        completedBy: (row.completed_by === 'mentee'
          ? 'mentee'
          : row.completed_by === 'mentor'
            ? 'mentor'
            : row.completed_by === 'both'
              ? 'both'
              : row.completed_by === 'no_show'
                ? 'no_show'
                : null) as 'mentee' | 'mentor' | 'both' | 'no_show' | null,
        thankYouNote: row.thank_you_note ?? null,
        mentorTimezone: parseAppointmentTimezone(row.mentor_profiles),
        createdAt: row.created_at ?? null,
        devExpiresAt: parseDevExpiresAt(row.booking_stage),
      };
    });

    const appointments = withThankYouInbox(
      withMenteePreSessionNoteInbox(
        withMenteeCancellationInbox(appointmentsMapped),
      ),
    );

    const { data: availabilityRequestsRaw, error: availabilityReqErr } =
      await supabase
        .from('mentor_availability_requests')
        .select(
          'id,mentor_profile_id,message,created_at,profiles!mentor_availability_requests_mentee_profile_id_fkey(full_name,full_name_zh),mentor_profiles!inner(timezone)',
        )
        .in('mentor_profile_id', mentorIds)
        .order('created_at', { ascending: false })
        .limit(100);

    if (availabilityReqErr) {
      return NextResponse.json(
        { error: availabilityReqErr.message },
        { status: 500 },
      );
    }

    const availabilityNotifications = (
      Array.isArray(availabilityRequestsRaw) ? availabilityRequestsRaw : []
    ).map((row) => {
      const req = row as MentorAvailabilityRequestRow;
      const profile = profilesJoinOne(req.profiles);
      const createdDate =
        typeof req.created_at === 'string' && req.created_at.length >= 10
          ? req.created_at.slice(0, 10)
          : new Date().toISOString().slice(0, 10);
      const timezone = parseAppointmentTimezone(req.mentor_profiles) || 'UTC';
      const menteeNameRaw =
        profile?.full_name?.trim() || profile?.full_name_zh?.trim() || 'Mentee';
      return {
        id: req.id,
        mentorId: req.mentor_profile_id,
        mentorName: 'Mentor',
        mentorNameZh: '導師',
        menteeName: menteeNameRaw,
        menteeNameZh: profile?.full_name_zh?.trim() || menteeNameRaw || '學員',
        date: createdDate,
        timeSlot: '00:00',
        status: 'confirmed' as const,
        type: 'received' as const,
        message: req.message,
        bookingStage: null,
        mentorFocus: null,
        mentorTimezone: timezone,
        createdAt: req.created_at,
        inboxKind: 'availability_request' as const,
      } satisfies Appointment;
    });

    const appointmentsWithAvailabilityRequests = [
      ...appointments,
      ...availabilityNotifications,
    ];

    const countByStatusMentor = async (status: Appointment['status']) => {
      const { count } = await supabase
        .from('appointments')
        .select('id', { count: 'exact', head: true })
        .in('mentor_profile_id', mentorIds)
        .eq('status', status);
      return count ?? 0;
    };

    const countActuallyCompletedMentor = async () => {
      const { count } = await supabase
        .from('appointments')
        .select('id', { count: 'exact', head: true })
        .in('mentor_profile_id', mentorIds)
        .in('status', ['finished', 'completed'])
        .or('completed_by.is.null,completed_by.eq.mentor,completed_by.eq.mentee,completed_by.eq.both');
      return count ?? 0;
    };

    const [pendingM, confirmedM, completedM, cancelledM] = await Promise.all([
      countByStatusMentor('pending'),
      countByStatusMentor('confirmed'),
      countActuallyCompletedMentor(),
      countByStatusMentor('cancelled'),
    ]);

    return NextResponse.json(
      {
        appointments: appointmentsWithAvailabilityRequests,
        metrics: {
          pending: pendingM,
          confirmed: confirmedM,
          completed: completedM,
          cancelled: cancelledM,
        },
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      },
    );
  }

  let menteeJourneyId: string | null = null;
  if (devMockUser) {
    menteeJourneyId = await fetchDevMockMenteeJourneyId();
  } else {
    const { data: menteeProfile, error: menteeError } = await supabase
      .from('mentee_profiles')
      .select('id')
      .eq('profile_id', user.id)
      .maybeSingle();

    if (menteeError) {
      return NextResponse.json({ error: menteeError.message }, { status: 500 });
    }
    menteeJourneyId = menteeProfile?.id ?? null;
  }

  if (!menteeJourneyId) {
    return NextResponse.json(
      {
        appointments: [],
        metrics: { pending: 0, confirmed: 0, completed: 0, cancelled: 0 },
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      },
    );
  }

  const { data: rawRows, error: listErr } = await fetchMenteeAppointmentRawRows(
    dbClient,
    menteeJourneyId,
  );

  if (listErr) {
    return NextResponse.json({ error: listErr.message }, { status: 500 });
  }

  const appointmentRows = (Array.isArray(rawRows) ? rawRows : []) as Array<{
    id: string;
    mentor_profile_id: string;
    mentor_display_name: string;
    mentor_display_name_zh: string | null;
    date: string;
    time_slot: string;
    status: Appointment['status'];
    type: Appointment['type'];
      message: string | null;
      meeting_link?: string | null;
      pre_session_note_mentor?: string | null;
      pre_session_note_mentor_at?: string | null;
      pre_session_note_mentee?: string | null;
      pre_session_note_mentee_at?: string | null;
    booking_stage?: string | null;
    cancellation_reason?: string | null;
    cancelled_by?: string | null;
    completed_by?: string | null;
    thank_you_note?: string | null;
    created_at?: string | null;
    mentor_profiles:
      | { mentor_focus: string | null; timezone?: string | null }
      | { mentor_focus: string | null; timezone?: string | null }[]
      | null;
  }>;

  const mapped = appointmentRows.map((row) => {
    const cb = rowCancelledByRaw(row);
    const cancelledBy: Appointment['cancelledBy'] =
      cb === 'mentor' ? 'mentor' : cb === 'mentee' ? 'mentee' : null;
    return {
      id: row.id,
      mentorId: row.mentor_profile_id,
      mentorName: row.mentor_display_name,
      mentorNameZh: row.mentor_display_name_zh ?? row.mentor_display_name,
      date: row.date,
      timeSlot: row.time_slot,
      status: row.status,
      /** Mentee-scope rows are always outbound bookings; DB may legacy-store `received`. */
      type: 'sent' as const,
      message: row.message ?? '',
      meetingLink: row.meeting_link ?? null,
      preSessionNoteMentor: row.pre_session_note_mentor ?? null,
      preSessionNoteMentorAt: row.pre_session_note_mentor_at ?? null,
      preSessionNoteMentee: row.pre_session_note_mentee ?? null,
      preSessionNoteMenteeAt: row.pre_session_note_mentee_at ?? null,
      bookingStage: row.booking_stage ?? null,
      mentorFocus: parseAppointmentMentorFocus(
        row.mentor_profiles,
        row.booking_stage ?? null,
      ),
      cancellationReason: rowCancellationReason(row),
      cancelledBy,
      completedBy: (row.completed_by === 'mentee'
        ? 'mentee'
        : row.completed_by === 'mentor'
          ? 'mentor'
          : row.completed_by === 'both'
            ? 'both'
            : row.completed_by === 'no_show'
              ? 'no_show'
              : null) as 'mentee' | 'mentor' | 'both' | 'no_show' | null,
      thankYouNote: row.thank_you_note ?? null,
      mentorTimezone: parseAppointmentTimezone(row.mentor_profiles),
      createdAt: row.created_at ?? null,
      devExpiresAt: parseDevExpiresAt(row.booking_stage),
    };
  });

  const appointments = withMentorPreSessionNoteInbox(
    withMentorCancellationInbox(mapped),
  );

  const countByStatus = async (status: Appointment['status']) => {
    const { count } = await dbClient
      .from('appointments')
      .select('id', { count: 'exact', head: true })
      .eq('mentee_journey_id', menteeJourneyId)
      .eq('status', status);
    return count ?? 0;
  };

  const countActuallyCompletedMentee = async () => {
    const { count } = await dbClient
      .from('appointments')
      .select('id', { count: 'exact', head: true })
      .eq('mentee_journey_id', menteeJourneyId)
      .in('status', ['finished', 'completed'])
      .or('completed_by.is.null,completed_by.eq.mentor,completed_by.eq.mentee,completed_by.eq.both');
    return count ?? 0;
  };

  const [pending, confirmed, completed, cancelled] = await Promise.all([
    countByStatus('pending'),
    countByStatus('confirmed'),
    countActuallyCompletedMentee(),
    countByStatus('cancelled'),
  ]);

  return NextResponse.json(
    {
      appointments,
      metrics: { pending, confirmed, completed, cancelled },
    },
    {
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    },
  );
}
