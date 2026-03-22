import { z } from "zod"

const mentorMilestoneTypeSchema = z.enum(["origin", "education", "destination", "career"])

export const mentorOnboardingMilestoneSchema = z.object({
  type: mentorMilestoneTypeSchema,
  label: z.string().trim().min(1),
  flag: z.string().optional(),
  year: z.string().optional(),
})

export const mentorOnboardingRequestSchema = z.object({
  name: z.string().trim().min(1),
  role: z.string().trim().min(1),
  company: z.string().trim().min(1),
  education: z.string().trim().optional(),
  origin: z.string().trim().min(1),
  destination: z.string().trim().min(1),
  timezone: z.string().trim().min(1),
  milestones: z.array(mentorOnboardingMilestoneSchema),
  availability: z.record(z.array(z.boolean())),
})

export const mentorOnboardingResponseSchema = z.object({
  success: z.boolean(),
  mentorId: z.string(),
  profileId: z.string(),
})

export type MentorOnboardingRequest = z.infer<typeof mentorOnboardingRequestSchema>
export type MentorOnboardingResponse = z.infer<typeof mentorOnboardingResponseSchema>
