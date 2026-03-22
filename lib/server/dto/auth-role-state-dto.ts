import { z } from "zod"
import { userModeSchema } from "./auth-mode-dto"

export const mentorHydrationProfileSchema = z.object({
  mentorId: z.string(),
  name: z.string(),
  role: z.string(),
  company: z.string(),
  education: z.string(),
  originCountry: z.string(),
  destinationCountry: z.string(),
})

export const authRoleStateResponseSchema = z.object({
  hasMentorStatus: z.boolean(),
  isMentorSetup: z.boolean(),
  userMode: userModeSchema,
  mentorProfile: mentorHydrationProfileSchema.nullable(),
})

export type AuthRoleStateResponse = z.infer<typeof authRoleStateResponseSchema>
