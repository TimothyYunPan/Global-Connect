import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import { isSupabaseMissingColumn } from '@/lib/supabase-schema-error';

/**
 * Loads mentee-scoped appointment rows with the same fallbacks as GET /api/appointments.
 * If the embed `mentor_profiles(mentor_focus)` fails (schema/cache/RLS), retries without it so
 * list queries cannot silently return empty while status counts still succeed (dashboard mismatch).
 */
export async function fetchMenteeAppointmentRawRows(
  supabase: SupabaseClient,
  menteeJourneyId: string,
): Promise<{ data: unknown[]; error: PostgrestError | null }> {
  let listFirst = await supabase
    .from('appointments')
    .select(
      'id,mentor_profile_id,mentor_display_name,mentor_display_name_zh,date,time_slot,status,type,message,meeting_link,booking_stage,cancellation_reason,cancelled_by,completed_by,thank_you_note,created_at,pre_session_note_mentor,pre_session_note_mentor_at,pre_session_note_mentee,pre_session_note_mentee_at,mentor_profiles(mentor_focus,timezone)',
    )
    .eq('mentee_journey_id', menteeJourneyId)
    .order('date', { ascending: true });
  console.log(JSON.stringify(listFirst));
  let rawRows: unknown = listFirst.data;
  let error = listFirst.error;

  if (
    error &&
    (isSupabaseMissingColumn(error, 'pre_session_note_mentor') ||
      isSupabaseMissingColumn(error, 'pre_session_note_mentee'))
  ) {
    const noPreSession = await supabase
      .from('appointments')
      .select(
        'id,mentor_profile_id,mentor_display_name,mentor_display_name_zh,date,time_slot,status,type,message,meeting_link,booking_stage,cancellation_reason,cancelled_by,completed_by,thank_you_note,created_at,mentor_profiles(mentor_focus,timezone)',
      )
      .eq('mentee_journey_id', menteeJourneyId)
      .order('date', { ascending: true });
    rawRows = noPreSession.data;
    error = noPreSession.error;
  }

  if (
    error &&
    (isSupabaseMissingColumn(error, 'completed_by') ||
      isSupabaseMissingColumn(error, 'thank_you_note'))
  ) {
    const listFallback = await supabase
      .from('appointments')
      .select(
        'id,mentor_profile_id,mentor_display_name,mentor_display_name_zh,date,time_slot,completed_by,thank_you_note,status,type,message,meeting_link,booking_stage,cancellation_reason,cancelled_by,created_at,mentor_profiles(mentor_focus,timezone)',
      )
      .eq('mentee_journey_id', menteeJourneyId)
      .order('date', { ascending: true });
    rawRows = listFallback.data;
    error = listFallback.error;
  }

  if (error && isSupabaseMissingColumn(error, 'booking_stage')) {
    const listFallback = await supabase
      .from('appointments')
      .select(
        'id,mentor_profile_id,mentor_display_name,mentor_display_name_zh,date,time_slot,status,type,message,meeting_link,cancellation_reason,cancelled_by,created_at,mentor_profiles(mentor_focus)',
      )
      .eq('mentee_journey_id', menteeJourneyId)
      .order('date', { ascending: true });
    rawRows = listFallback.data;
    error = listFallback.error;
  }

  if (error && isSupabaseMissingColumn(error, 'cancelled_by')) {
    const listFallback = await supabase
      .from('appointments')
      .select(
        'id,mentor_profile_id,mentor_display_name,mentor_display_name_zh,date,time_slot,status,type,message,meeting_link,booking_stage,cancellation_reason,created_at,mentor_profiles(mentor_focus)',
      )
      .eq('mentee_journey_id', menteeJourneyId)
      .order('date', { ascending: true });
    rawRows = listFallback.data;
    error = listFallback.error;
  }

  if (error && isSupabaseMissingColumn(error, 'cancellation_reason')) {
    const listFallback = await supabase
      .from('appointments')
      .select(
        'id,mentor_profile_id,mentor_display_name,mentor_display_name_zh,date,time_slot,status,type,message,meeting_link,booking_stage,cancelled_by,created_at,mentor_profiles(mentor_focus)',
      )
      .eq('mentee_journey_id', menteeJourneyId)
      .order('date', { ascending: true });
    rawRows = listFallback.data;
    error = listFallback.error;
  }

  if (error) {
    const withoutEmbed = await supabase
      .from('appointments')
      .select(
        'id,mentor_profile_id,mentor_display_name,mentor_display_name_zh,date,time_slot,status,type,message,meeting_link,booking_stage,cancellation_reason,cancelled_by,created_at',
      )
      .eq('mentee_journey_id', menteeJourneyId)
      .order('date', { ascending: true });
    rawRows = withoutEmbed.data;
    error = withoutEmbed.error;
  }

  if (error) {
    const minimal = await supabase
      .from('appointments')
      .select(
        'id,mentor_profile_id,mentor_display_name,mentor_display_name_zh,date,time_slot,status,type,message,meeting_link,cancellation_reason,cancelled_by,created_at',
      )
      .eq('mentee_journey_id', menteeJourneyId)
      .order('date', { ascending: true });
    rawRows = minimal.data;
    error = minimal.error;
  }

  if (error) {
    const bare = await supabase
      .from('appointments')
      .select(
        'id,mentor_profile_id,mentor_display_name,mentor_display_name_zh,date,time_slot,status,type,message',
      )
      .eq('mentee_journey_id', menteeJourneyId)
      .order('date', { ascending: true });
    rawRows = bare.data;
    error = bare.error;
  }

  if (error) {
    return { data: [], error };
  }

  if (rawRows) {
    console.log(JSON.stringify(rawRows));
  }
  return { data: Array.isArray(rawRows) ? rawRows : [], error: null };
}
