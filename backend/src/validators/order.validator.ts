import { z } from 'zod'
import { SIZES } from '../services/order-flow'

const qty = z.number().int().min(0).max(100000)
const money = z.number().min(0).max(100_000_000)
const meters = z.number().min(0).max(1_000_000)
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'Use a YYYY-MM-DD date')

const sizesSchema = z.object(Object.fromEntries(SIZES.map((s) => [s, qty.optional()])) as Record<(typeof SIZES)[number], z.ZodOptional<typeof qty>>)

const linesSchema = z
  .array(z.object({ color: z.string().trim().min(1).max(60), sizes: sizesSchema }))
  .min(1, 'Add at least one color')
  .max(30)
  .refine((lines) => new Set(lines.map((l) => l.color.toLowerCase())).size === lines.length, 'Each color can only appear once')

export const MODEL_TYPES = ['JELABA', 'GANDOURA', 'KAFTAN', 'TAKCHITA', 'OTHER'] as const

export const createOrderSchema = z.object({
  storeName: z.string().trim().min(1).max(120),
  modelType: z.enum(MODEL_TYPES),
  designName: z.string().trim().min(1).max(120),
  dueDate: isoDate.optional().nullable(),
  metersPerPiece: meters.optional().default(0),
  lines: linesSchema,
  notes: z.string().max(1000).optional().nullable(),
})

export const updateOrderSchema = z.object({
  storeName: z.string().trim().min(1).max(120).optional(),
  modelType: z.enum(MODEL_TYPES).optional(),
  designName: z.string().trim().min(1).max(120).optional(),
  dueDate: isoDate.optional().nullable(),
  metersPerPiece: meters.optional(),
  lines: linesSchema.optional(),
  notes: z.string().max(1000).optional().nullable(),
  skippedSteps: z.array(z.enum(['BRODERIE', 'SFIFA'])).optional(),
  status: z.enum(['ACTIVE', 'CANCELED']).optional(),
})

export const saveFabricsSchema = z.object({
  fabrics: z
    .array(
      z.object({
        color: z.string().trim().min(1).max(60),
        fabricId: z.string().optional().nullable(),
        fabricType: z.string().max(80).optional().nullable(),
        supplier: z.string().max(120).optional().nullable(),
        metersBought: meters,
        costPerMeter: money,
      }),
    )
    .max(30),
})

export const saveCuttingSchema = z.object({
  /** Who cut the order — picked from the team like every other station */
  cutterIds: z.array(z.string().min(1)).max(40).optional(),
  colors: z
    .array(
      z.object({
        color: z.string().trim().min(1).max(60),
        piecesCut: qty,
        metersUsed: meters,
        metersWasted: meters,
      }),
    )
    .min(1)
    .max(30),
})

export const logProgressSchema = z.object({
  step: z.enum(['BRODERIE', 'SFIFA', 'SEWING', 'IRONING', 'QC', 'PACKAGING']),
  pieces: z.number().int().min(1).max(100000),
  /** Who worked on the batch — any number of people, no quantity per person */
  workerIds: z.array(z.string().min(1)).max(40).optional().default([]),
  note: z.string().max(300).optional().nullable(),
  loggedAt: isoDate.optional(),
})

export const costSchema = z.object({
  step: z.enum(['CUTTING', 'BRODERIE', 'SFIFA', 'SEWING', 'IRONING', 'QC', 'PACKAGING', 'OTHER']),
  label: z.string().trim().min(1).max(80),
  worker: z.string().max(80).optional().nullable(),
  pricePerPiece: money.optional().default(0),
  fixedAmount: money.optional().default(0),
})

export const updateCostSchema = costSchema.partial()

export const addOrderTailorSchema = z.object({
  tailorId: z.string().min(1),
  daysWorked: z.number().min(0).max(366).optional().default(0),
})

export const deliverySchema = z.object({
  pieces: z.number().int().min(1).max(100000),
  deliveredAt: isoDate.optional(),
  note: z.string().max(300).optional().nullable(),
})

export type CreateOrderInput = z.infer<typeof createOrderSchema>
export type UpdateOrderInput = z.infer<typeof updateOrderSchema>
export type SaveFabricsInput = z.infer<typeof saveFabricsSchema>
export type SaveCuttingInput = z.infer<typeof saveCuttingSchema>
export type LogProgressInput = z.infer<typeof logProgressSchema>
export type CostInput = z.infer<typeof costSchema>
export type UpdateCostInput = z.infer<typeof updateCostSchema>
export type AddOrderTailorInput = z.infer<typeof addOrderTailorSchema>
export type DeliveryInput = z.infer<typeof deliverySchema>
