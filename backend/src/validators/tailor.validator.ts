import { z } from 'zod'

export const EMPLOYEE_ROLES = ['CUTTING', 'EMBROIDERY', 'SEWING', 'IRONING', 'QC', 'PACKAGING'] as const
const rolesSchema = z.array(z.enum(EMPLOYEE_ROLES)).min(1, 'Choose at least one role').max(EMPLOYEE_ROLES.length)

export const createTailorSchema = z.object({
  name: z.string().min(1).max(100),
  phone: z.string().max(20).optional(),
  paymentType: z.enum(['per_piece', 'per_week']).optional().default('per_piece'),
  level: z.enum(['junior', 'experienced', 'senior']).optional().default('junior'),
  roles: rolesSchema.optional().default(['SEWING']),
  payRatePerPiece: z.number().min(0).optional().default(0),
  payRatePerWeek: z.number().min(0).optional().default(0),
  isActive: z.boolean().optional().default(true),
})

export const updateTailorSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  phone: z.string().max(20).optional(),
  paymentType: z.enum(['per_piece', 'per_week']).optional(),
  level: z.enum(['junior', 'experienced', 'senior']).optional(),
  roles: rolesSchema.optional(),
  payRatePerPiece: z.number().min(0).optional(),
  payRatePerWeek: z.number().min(0).optional(),
  isActive: z.boolean().optional(),
})

export type CreateTailorInput = z.infer<typeof createTailorSchema>
export type UpdateTailorInput = z.infer<typeof updateTailorSchema>
