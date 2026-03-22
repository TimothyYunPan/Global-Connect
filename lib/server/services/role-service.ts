import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js"
import { fetchMentorRoleSignalsByProfileId } from "../models/mentor-model"
import { fetchProfileRoleSignalsByUserId, type ProfileRoleType } from "../models/profile-model"

type DbClient = SupabaseClient
type UserMode = "mentee" | "mentor"

export interface MentorHydrationProfile {
  mentorId: string
  name: string
  role: string
  company: string
  education: string
  originCountry: string
  destinationCountry: string
}

export interface RoleHydrationState {
  hasMentorStatus: boolean
  isMentorSetup: boolean
  userMode: UserMode
  mentorProfile: MentorHydrationProfile | null
}

export interface RoleSignalsInput {
  profileRoleType?: string | null
  mentorProfileId?: string | null
  mentorIsActive?: boolean | null
}

export interface ResolvedRoleState {
  hasMentorStatus: boolean
  hasMentorProfile: boolean
  resolvedRoleType: ProfileRoleType
  preferredUserMode: UserMode
}

export interface RoleStateSnapshot {
  profile: {
    fullName: string | null
    roleType: ProfileRoleType | null
    preferredLanguage: string | null
  } | null
  mentor: {
    id: string
    isActive: boolean
    title: string
    company: string
    origin: string
    destination: string
  } | null
  roleState: ResolvedRoleState
  errors: {
    profileError: PostgrestError | null
    mentorError: PostgrestError | null
  }
}

export function resolveRoleState(input: RoleSignalsInput): ResolvedRoleState {
  const hasMentorProfile = Boolean(input.mentorProfileId)
  const hasMentorRole = input.profileRoleType === "mentor"
  const hasMentorStatus = hasMentorProfile || hasMentorRole
  const preferredUserMode: UserMode =
    hasMentorProfile && input.mentorIsActive !== false ? "mentor" : "mentee"

  return {
    hasMentorStatus,
    hasMentorProfile,
    resolvedRoleType: hasMentorStatus ? "mentor" : "mentee",
    preferredUserMode,
  }
}

export function buildAuthCallbackProfilePatch(params: {
  currentProfileRoleType?: string | null
  roleState: ResolvedRoleState
}): { role_type?: ProfileRoleType } {
  if (params.roleState.hasMentorStatus && params.currentProfileRoleType !== "mentor") {
    return { role_type: "mentor" }
  }

  return {}
}

export function buildMentorOnboardingProfilePatch(): {
  role_type: "mentor"
  preferred_language: "en"
} {
  return {
    role_type: "mentor",
    preferred_language: "en",
  }
}

export async function fetchRoleStateSnapshot(
  supabase: DbClient,
  userId: string
): Promise<RoleStateSnapshot> {
  const [{ data: profile, error: profileError }, { data: mentor, error: mentorError }] = await Promise.all([
    fetchProfileRoleSignalsByUserId(supabase, userId),
    fetchMentorRoleSignalsByProfileId(supabase, userId),
  ])

  const roleState = resolveRoleState({
    profileRoleType: profile?.role_type,
    mentorProfileId: mentor?.id,
    mentorIsActive: mentor?.is_active,
  })

  return {
    profile: profile
      ? {
          fullName: profile.full_name,
          roleType: profile.role_type,
          preferredLanguage: profile.preferred_language,
        }
      : null,
    mentor: mentor
      ? {
          id: mentor.id,
          isActive: mentor.is_active,
          title: mentor.title,
          company: mentor.company,
          origin: mentor.origin,
          destination: mentor.destination,
        }
      : null,
    roleState,
    errors: {
      profileError,
      mentorError,
    },
  }
}

export function buildRoleHydrationState(params: {
  roleSnapshot: RoleStateSnapshot
  fallbackDisplayName: string
}): RoleHydrationState {
  const { roleSnapshot, fallbackDisplayName } = params
  const hasMentorStatus = roleSnapshot.roleState.hasMentorStatus
  const isMentorSetup = roleSnapshot.roleState.hasMentorProfile && Boolean(roleSnapshot.mentor?.id)

  if (!isMentorSetup || !roleSnapshot.mentor) {
    return {
      hasMentorStatus,
      isMentorSetup: false,
      userMode: "mentee",
      mentorProfile: null,
    }
  }

  return {
    hasMentorStatus,
    isMentorSetup: true,
    userMode: roleSnapshot.roleState.preferredUserMode,
    mentorProfile: {
      mentorId: roleSnapshot.mentor.id,
      name: roleSnapshot.profile?.fullName || fallbackDisplayName || "Mentor",
      role: roleSnapshot.mentor.title || "",
      company: roleSnapshot.mentor.company || "",
      education: "",
      originCountry: roleSnapshot.mentor.origin || "",
      destinationCountry: roleSnapshot.mentor.destination || "",
    },
  }
}
