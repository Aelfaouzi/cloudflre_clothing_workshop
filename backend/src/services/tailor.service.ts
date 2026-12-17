import { eq } from 'drizzle-orm'
import { BusinessError } from '../utils/errors'
import type { AppDb } from '../db'
import { jobOrders, orderTailors, orderProgressWorkers } from '../db/schema'
import type { TailorRepository } from '../repositories/tailor.repository'
import type { Tailor } from '../db/schema'
import type { CreateTailorInput, UpdateTailorInput } from '../validators/tailor.validator'
import { generateId, now } from '../utils/id'

export class TailorService {
  constructor(
    private tailorRepo: TailorRepository,
    private db: AppDb,
  ) {}

  async list(tenantId: string): Promise<Tailor[]> {
    return this.tailorRepo.findAll(tenantId)
  }

  async listActive(tenantId: string): Promise<Tailor[]> {
    return this.tailorRepo.findActive(tenantId)
  }

  async getById(id: string, tenantId: string): Promise<Tailor> {
    return this.tailorRepo.findByIdOrThrow(id, tenantId)
  }

  async create(tenantId: string, input: CreateTailorInput): Promise<Tailor> {
    const ts = now()
    return this.tailorRepo.create({
      id: generateId(),
      tenantId,
      name: input.name,
      phone: input.phone ?? null,
      paymentType: input.paymentType ?? 'per_piece',
      level: input.level ?? 'junior',
      roles: [...new Set(input.roles ?? ['SEWING'])].join(','),
      payRatePerPiece: input.payRatePerPiece ?? 0,
      payRatePerWeek: input.payRatePerWeek ?? 0,
      isActive: input.isActive ?? true,
      assignedJobsCount: 0,
      createdAt: ts,
      updatedAt: ts,
    })
  }

  async update(id: string, tenantId: string, input: UpdateTailorInput): Promise<Tailor> {
    await this.tailorRepo.findByIdOrThrow(id, tenantId)
    return this.tailorRepo.update(id, tenantId, {
      ...(input.name !== undefined && { name: input.name }),
      ...(input.phone !== undefined && { phone: input.phone }),
      ...(input.paymentType !== undefined && { paymentType: input.paymentType }),
      ...(input.level !== undefined && { level: input.level }),
      ...(input.roles !== undefined && { roles: [...new Set(input.roles)].join(',') }),
      ...(input.payRatePerPiece !== undefined && { payRatePerPiece: input.payRatePerPiece }),
      ...(input.payRatePerWeek !== undefined && { payRatePerWeek: input.payRatePerWeek }),
      ...(input.isActive !== undefined && { isActive: input.isActive }),
    })
  }

  async delete(id: string, tenantId: string): Promise<void> {
    await this.tailorRepo.findByIdOrThrow(id, tenantId)
    // Order work keeps the tailor's name on each order's sewing step and its cost, so it can't be erased
    const [onOrder, sewn] = await Promise.all([
      this.db.select({ id: orderTailors.id }).from(orderTailors).where(eq(orderTailors.tailorId, id)).limit(1),
      this.db
        .select({ id: orderProgressWorkers.progressId })
        .from(orderProgressWorkers)
        .where(eq(orderProgressWorkers.employeeId, id))
        .limit(1),
    ])
    if (onOrder.length > 0 || sewn.length > 0) {
      throw new BusinessError('This employee has worked on orders. Set them to inactive instead of deleting them')
    }
    // Null out tailor reference on jobs before deleting (FK constraint)
    await this.db.update(jobOrders).set({ tailorId: null }).where(eq(jobOrders.tailorId, id))
    await this.tailorRepo.delete(id, tenantId)
  }
}
