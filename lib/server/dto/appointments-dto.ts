import { z } from "zod"

export const appointmentStatusSchema = z.enum(["pending", "confirmed", "completed", "cancelled"])
export const appointmentTypeSchema = z.enum(["sent", "received"])

export const appointmentItemSchema = z.object({
  id: z.string(),
  mentorId: z.string(),
  mentorName: z.string(),
  mentorNameZh: z.string(),
  date: z.string(),
  timeSlot: z.string(),
  status: appointmentStatusSchema,
  type: appointmentTypeSchema,
  message: z.string(),
})

export const appointmentMetricsSchema = z.object({
  pending: z.number().int().nonnegative(),
  confirmed: z.number().int().nonnegative(),
  completed: z.number().int().nonnegative(),
  cancelled: z.number().int().nonnegative(),
})

export const appointmentsListResponseSchema = z.object({
  appointments: z.array(appointmentItemSchema),
  metrics: appointmentMetricsSchema,
})

export const createAppointmentRequestSchema = z.object({
  mentorId: z.string().trim().min(1),
  day: z.string().trim().min(1),
  slotIndex: z.number().int().min(0).max(7),
  date: z.string().trim().min(1),
  message: z.string().trim().min(1),
})

export const createAppointmentResponseSchema = z.object({
  success: z.boolean(),
  appointment: appointmentItemSchema,
})

export const updateAppointmentRequestSchema = z.object({
  status: appointmentStatusSchema,
})

export const updateAppointmentResponseSchema = z.object({
  success: z.boolean(),
  appointment: z.object({
    id: z.string(),
    status: appointmentStatusSchema,
  }),
})

export type AppointmentsListResponse = z.infer<typeof appointmentsListResponseSchema>
export type CreateAppointmentRequest = z.infer<typeof createAppointmentRequestSchema>
export type CreateAppointmentResponse = z.infer<typeof createAppointmentResponseSchema>
export type UpdateAppointmentRequest = z.infer<typeof updateAppointmentRequestSchema>
export type UpdateAppointmentResponse = z.infer<typeof updateAppointmentResponseSchema>
