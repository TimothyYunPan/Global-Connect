import { z } from "zod"

export const userModeSchema = z.enum(["mentee", "mentor"])

export const authModeSwitchRequestSchema = z.object({
  mode: userModeSchema,
})

export const authModeSwitchResponseSchema = z.object({
  success: z.boolean(),
  userMode: userModeSchema,
  isMentorSetup: z.boolean(),
})

export type AuthModeSwitchRequest = z.infer<typeof authModeSwitchRequestSchema>
export type AuthModeSwitchResponse = z.infer<typeof authModeSwitchResponseSchema>
