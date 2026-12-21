import { and, eq, inArray, sql } from 'drizzle-orm'
import type { BatchItem } from 'drizzle-orm/batch'
import type { AppDb } from '../db'
import {
  orders,
  orderFabrics,
  orderProgress,
  orderProgressWorkers,
  orderCosts,
  orderTailors,
  orderDeliveries,
  fabrics,
  tailors,
  type Order,
} from '../db/schema'
import type { OrderRepository } from '../repositories/order.repository'
import type { TailorRepository } from '../repositories/tailor.repository'
import type { FabricRepository } from '../repositories/fabric.repository'
import { BusinessError, ConflictError, NotFoundError } from '../utils/errors'
import { generateId, now } from '../utils/id'
import {
  assertPieceChain,
  countPieces,
  lineTotal,
  linesTotal,
  parseLines,
  parseSkipped,
  round2,
  stepLabel,
  summarize,
  type OrderDetailInput,
  type OrderLine,
  type PieceCounts,
} from './order-flow'
import type {
  AddOrderTailorInput,
  CostInput,
  CreateOrderInput,
  DeliveryInput,
  LogProgressInput,
  SaveCuttingInput,
  SaveFabricsInput,
  UpdateCostInput,
  UpdateOrderInput,
} from '../validators/order.validator'

type Batch = [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]

const today = () => new Date().toISOString().slice(0, 10)

export class OrderService {
  constructor(
    private db: AppDb,
    private orderRepo: OrderRepository,
    private tailorRepo: TailorRepository,
    private fabricRepo: FabricRepository,
  ) {}

  // ── Reads ────────────────────────────────────────────────────────────────────

  async list(tenantId: string) {
    const all = await this.orderRepo.loadAllForList(tenantId)
    return all.map((input) => {
      const s = summarize(input)
      const { order } = input
      return {
        id: order.id,
        orderNumber: order.orderNumber,
        storeName: order.storeName,
        modelType: order.modelType,
        designName: order.designName,
        dueDate: order.dueDate,
        status: order.status,
        colors: parseLines(order.linesJson).map((l) => l.color),
        totalPieces: s.totalPieces,
        counts: s.counts,
        steps: s.steps,
        currentStep: s.currentStep,
        createdAt: order.createdAt,
      }
    })
  }

  async getDetail(id: string, tenantId: string) {
    return this.present(await this.orderRepo.loadDetail(id, tenantId))
  }

  private present(input: OrderDetailInput) {
    const { order, ...rest } = input
    const { linesJson: _lines, skippedSteps: _skipped, cutterIds, ...orderFields } = order
    const teamOf = new Map<string, string[]>()
    for (const w of rest.workers) teamOf.set(w.progressId, [...(teamOf.get(w.progressId) ?? []), w.employeeId])
    return {
      ...orderFields,
      lines: parseLines(order.linesJson),
      cutterIds: cutterIds ? cutterIds.split(',') : [],
      fabrics: rest.fabrics,
      progress: rest.progress.map((p) => ({ ...p, workerIds: teamOf.get(p.id) ?? [] })),
      costs: rest.costs,
      // Everyone who has worked on the order, at any station
      team: rest.orderTailors.map((ot) => ({
        id: ot.id,
        employeeId: ot.tailorId,
        name: ot.tailor.name,
        level: ot.tailor.level,
        roles: ot.tailor.roles,
        paymentType: ot.tailor.paymentType,
        payRatePerWeek: ot.tailor.payRatePerWeek,
        payRatePerPiece: ot.tailor.payRatePerPiece,
      })),
      deliveries: rest.deliveries,
      summary: summarize(input),
    }
  }

  // ── Order header & store order (steps 1–2) ───────────────────────────────────

  async create(tenantId: string, input: CreateOrderInput) {
    const lines = cleanLines(input.lines)
    if (linesTotal(lines) === 0) throw new BusinessError('The order needs at least one piece')

    // Two people creating an order at the same moment can pick the same number: retry once.
    for (let attempt = 0; attempt < 2; attempt++) {
      const ts = now()
      const id = generateId()
      try {
        await this.db.insert(orders).values({
          id,
          tenantId,
          orderNumber: await this.orderRepo.nextOrderNumber(tenantId),
          storeName: input.storeName,
          modelType: input.modelType,
          designName: input.designName,
          dueDate: input.dueDate ?? null,
          metersPerPiece: input.metersPerPiece ?? 0,
          linesJson: JSON.stringify(lines),
          skippedSteps: '',
          status: 'ACTIVE',
          notes: input.notes ?? null,
          createdAt: ts,
          updatedAt: ts,
        })
        return this.getDetail(id, tenantId)
      } catch (err) {
        if (attempt === 0 && String(err).includes('UNIQUE')) continue
        throw err
      }
    }
    throw new ConflictError('Could not number the order, please try again')
  }

  async update(id: string, tenantId: string, input: UpdateOrderInput) {
    const detail = await this.orderRepo.loadDetail(id, tenantId)
    const { order } = detail
    const reactivating = input.status === 'ACTIVE' && order.status === 'CANCELED'
    if (order.status === 'CANCELED' && !reactivating) {
      throw new BusinessError('This order is canceled. Reopen it before changing it')
    }

    const lines = input.lines ? cleanLines(input.lines) : parseLines(order.linesJson)
    const skipped = input.skippedSteps ?? parseSkipped(order.skippedSteps)
    const total = linesTotal(lines)
    if (total === 0) throw new BusinessError('The order needs at least one piece')

    const stmts: BatchItem<'sqlite'>[] = []
    if (input.lines) {
      const colors = new Map(lines.map((l) => [l.color, l]))
      for (const f of detail.fabrics) {
        const line = colors.get(f.color)
        if (!line) {
          if (f.piecesCut > 0 || f.metersUsed > 0 || f.metersWasted > 0) {
            throw new BusinessError(`${f.color} has already been cut and can't be removed from the order`)
          }
          stmts.push(this.db.delete(orderFabrics).where(eq(orderFabrics.id, f.id)))
        } else if (f.piecesCut > lineTotal(line)) {
          throw new BusinessError(`${f.color}: ${f.piecesCut} pieces are already cut, the order can't be smaller`)
        }
      }
    }

    const counts = countPieces(detail.fabrics, detail.progress, detail.deliveries)
    assertPieceChain(counts, skipped, total)

    let status: Order['status'] = order.status
    if (input.status === 'CANCELED') status = 'CANCELED'
    else if (input.status === 'ACTIVE' || order.status !== 'CANCELED') status = completionStatus(counts, total)

    stmts.push(
      this.db
        .update(orders)
        .set({
          ...(input.storeName !== undefined && { storeName: input.storeName }),
          ...(input.modelType !== undefined && { modelType: input.modelType }),
          ...(input.designName !== undefined && { designName: input.designName }),
          ...(input.dueDate !== undefined && { dueDate: input.dueDate }),
          ...(input.metersPerPiece !== undefined && { metersPerPiece: input.metersPerPiece }),
          ...(input.notes !== undefined && { notes: input.notes }),
          linesJson: JSON.stringify(lines),
          skippedSteps: skipped.join(','),
          status,
          updatedAt: now(),
        })
        .where(and(eq(orders.id, id), eq(orders.tenantId, tenantId))),
    )
    await this.db.batch(stmts as Batch)
    return this.getDetail(id, tenantId)
  }

  async delete(id: string, tenantId: string) {
    const detail = await this.orderRepo.loadDetail(id, tenantId)
    const started =
      detail.fabrics.some((f) => f.piecesCut > 0 || f.metersUsed > 0 || f.metersWasted > 0) ||
      detail.progress.length > 0 ||
      detail.deliveries.length > 0
    if (started) {
      throw new BusinessError('Work has already been saved on this order. Cancel it instead of deleting it')
    }
    await this.db.delete(orders).where(and(eq(orders.id, id), eq(orders.tenantId, tenantId)))
  }

  /** Step 1: fabric bought or taken from stock, per color. */
  async saveFabrics(id: string, tenantId: string, input: SaveFabricsInput) {
    const detail = await this.loadOpen(id, tenantId)
    const colors = new Set(parseLines(detail.order.linesJson).map((l) => l.color))
    const existing = new Map(detail.fabrics.map((f) => [f.color, f]))
    const ts = now()
    const stmts: BatchItem<'sqlite'>[] = []

    for (const f of input.fabrics) {
      if (!colors.has(f.color)) throw new BusinessError(`${f.color} is not a color of this order`)
      const fabricId = f.fabricId || null
      if (fabricId) await this.fabricRepo.findByIdOrThrow(fabricId, tenantId)
      const row = existing.get(f.color)
      if (row) {
        const cutFromStock = row.metersUsed + row.metersWasted > 0
        if (cutFromStock && row.fabricId !== fabricId) {
          throw new BusinessError(`${f.color} is already being cut from a stock fabric, it can't be changed now`)
        }
        stmts.push(
          this.db
            .update(orderFabrics)
            .set({
              fabricId,
              fabricType: f.fabricType ?? null,
              supplier: f.supplier ?? null,
              metersBought: f.metersBought,
              costPerMeter: f.costPerMeter,
              updatedAt: ts,
            })
            .where(eq(orderFabrics.id, row.id)),
        )
      } else {
        stmts.push(
          this.db.insert(orderFabrics).values({
            id: generateId(),
            orderId: id,
            color: f.color,
            fabricId,
            fabricType: f.fabricType ?? null,
            supplier: f.supplier ?? null,
            metersBought: f.metersBought,
            costPerMeter: f.costPerMeter,
            createdAt: ts,
            updatedAt: ts,
          }),
        )
      }
    }
    stmts.push(this.touch(id))
    await this.db.batch(stmts as Batch)
    return this.getDetail(id, tenantId)
  }

  // ── Step 3: cutting ──────────────────────────────────────────────────────────

  /**
   * Saves the running totals per color (pieces cut so far, meters used and wasted so far).
   * The change in meters is taken from the linked stock fabric in the same batch.
   */
  async saveCutting(id: string, tenantId: string, input: SaveCuttingInput) {
    const detail = await this.loadOpen(id, tenantId)
    const lines = parseLines(detail.order.linesJson)
    const lineByColor = new Map(lines.map((l) => [l.color, l]))
    const existing = new Map(detail.fabrics.map((f) => [f.color, f]))
    const ts = now()
    const stmts: BatchItem<'sqlite'>[] = []
    const newCut = new Map(detail.fabrics.map((f) => [f.color, f.piecesCut]))
    const stockDelta = new Map<string, number>()

    for (const c of input.colors) {
      const line = lineByColor.get(c.color)
      if (!line) throw new BusinessError(`${c.color} is not a color of this order`)
      if (c.piecesCut > lineTotal(line)) {
        throw new BusinessError(`${c.color}: ${c.piecesCut} cut but only ${lineTotal(line)} ordered`)
      }
      newCut.set(c.color, c.piecesCut)
      const row = existing.get(c.color)
      if (row) {
        if (row.fabricId) {
          const delta = round2(c.metersUsed + c.metersWasted - (row.metersUsed + row.metersWasted))
          stockDelta.set(row.fabricId, round2((stockDelta.get(row.fabricId) ?? 0) + delta))
        }
        stmts.push(
          this.db
            .update(orderFabrics)
            .set({ piecesCut: c.piecesCut, metersUsed: c.metersUsed, metersWasted: c.metersWasted, updatedAt: ts })
            .where(eq(orderFabrics.id, row.id)),
        )
      } else {
        stmts.push(
          this.db.insert(orderFabrics).values({
            id: generateId(),
            orderId: id,
            color: c.color,
            piecesCut: c.piecesCut,
            metersUsed: c.metersUsed,
            metersWasted: c.metersWasted,
            createdAt: ts,
            updatedAt: ts,
          }),
        )
      }
    }

    const counts = countPieces(detail.fabrics, detail.progress, detail.deliveries)
    counts.CUTTING = [...newCut.values()].reduce((s, n) => s + n, 0)
    assertPieceChain(counts, parseSkipped(detail.order.skippedSteps), linesTotal(lines))

    for (const [fabricId, delta] of stockDelta) {
      if (delta === 0) continue
      const fabric = await this.fabricRepo.findByIdOrThrow(fabricId, tenantId)
      if (delta > 0 && fabric.currentQty < delta) {
        throw new BusinessError(
          `Not enough ${fabric.fabricCode} in stock: ${round2(delta)} m needed, ${round2(fabric.currentQty)} m left`,
        )
      }
      stmts.push(
        this.db
          .update(fabrics)
          .set({ currentQty: sql`ROUND(${fabrics.currentQty} - ${delta}, 2)`, updatedAt: ts })
          .where(and(eq(fabrics.id, fabricId), eq(fabrics.tenantId, tenantId))),
      )
    }

    // The cutters, picked from the team; anyone new joins the order's team so their days count
    if (input.cutterIds !== undefined) {
      const cutterIds = [...new Set(input.cutterIds)]
      await this.assertEmployees(tenantId, cutterIds)
      const onOrder = new Set(detail.orderTailors.map((ot) => ot.tailorId))
      for (const employeeId of cutterIds.filter((c) => !onOrder.has(c))) {
        stmts.push(
          this.db.insert(orderTailors).values({ id: generateId(), orderId: id, tailorId: employeeId, daysWorked: 0, createdAt: ts, updatedAt: ts }),
        )
      }
      stmts.push(this.db.update(orders).set({ cutterIds: cutterIds.join(','), updatedAt: ts }).where(eq(orders.id, id)))
    } else {
      stmts.push(this.touch(id))
    }
    await this.db.batch(stmts as Batch)
    return this.getDetail(id, tenantId)
  }

  // ── Steps 4–7: pieces logged in batches ──────────────────────────────────────

  async logProgress(id: string, tenantId: string, input: LogProgressInput) {
    const detail = await this.loadOpen(id, tenantId)
    const skipped = parseSkipped(detail.order.skippedSteps)
    if ((skipped as string[]).includes(input.step)) {
      throw new BusinessError(`${stepLabel(input.step)} is skipped for this order`)
    }

    const counts = countPieces(detail.fabrics, detail.progress, detail.deliveries)
    counts[input.step] += input.pieces
    assertPieceChain(counts, skipped, linesTotal(parseLines(detail.order.linesJson)))

    // The team that did the batch: any number of people, the quantity is never split per person
    const workerIds = [...new Set(input.workerIds ?? [])]
    await this.assertEmployees(tenantId, workerIds)

    const ts = now()
    const progressId = generateId()
    const stmts: BatchItem<'sqlite'>[] = [
      this.db.insert(orderProgress).values({
        id: progressId,
        orderId: id,
        step: input.step,
        pieces: input.pieces,
        note: input.note ?? null,
        loggedAt: input.loggedAt ?? today(),
        createdAt: ts,
      }),
    ]
    if (workerIds.length > 0) {
      stmts.push(this.db.insert(orderProgressWorkers).values(workerIds.map((employeeId) => ({ progressId, employeeId }))))
    }
    // Anyone working on the order for the first time joins the order's team
    const onOrder = new Set(detail.orderTailors.map((ot) => ot.tailorId))
    for (const employeeId of workerIds.filter((w) => !onOrder.has(w))) {
      stmts.push(
        this.db.insert(orderTailors).values({
          id: generateId(),
          orderId: id,
          tailorId: employeeId,
          daysWorked: 0,
          createdAt: ts,
          updatedAt: ts,
        }),
      )
    }
    stmts.push(this.touch(id))
    await this.db.batch(stmts as Batch)
    return this.getDetail(id, tenantId)
  }

  async deleteProgress(id: string, tenantId: string, logId: string) {
    const detail = await this.loadOpen(id, tenantId)
    const log = detail.progress.find((p) => p.id === logId)
    if (!log) throw new NotFoundError('Progress entry')

    const counts = countPieces(detail.fabrics, detail.progress, detail.deliveries)
    counts[log.step] -= log.pieces
    assertPieceChain(counts, parseSkipped(detail.order.skippedSteps), linesTotal(parseLines(detail.order.linesJson)))

    await this.db.batch([this.db.delete(orderProgress).where(eq(orderProgress.id, logId)), this.touch(id)])
    return this.getDetail(id, tenantId)
  }

  // ── Outside work & supplies ──────────────────────────────────────────────────

  async addCost(id: string, tenantId: string, input: CostInput) {
    await this.loadOpen(id, tenantId)
    const ts = now()
    await this.db.batch([
      this.db.insert(orderCosts).values({
        id: generateId(),
        orderId: id,
        step: input.step,
        label: input.label,
        worker: input.worker ?? null,
        pricePerPiece: input.pricePerPiece ?? 0,
        fixedAmount: input.fixedAmount ?? 0,
        createdAt: ts,
        updatedAt: ts,
      }),
      this.touch(id),
    ])
    return this.getDetail(id, tenantId)
  }

  async updateCost(id: string, tenantId: string, costId: string, input: UpdateCostInput) {
    const detail = await this.loadOpen(id, tenantId)
    if (!detail.costs.some((c) => c.id === costId)) throw new NotFoundError('Cost')
    await this.db.batch([
      this.db
        .update(orderCosts)
        .set({
          ...(input.step !== undefined && { step: input.step }),
          ...(input.label !== undefined && { label: input.label }),
          ...(input.worker !== undefined && { worker: input.worker }),
          ...(input.pricePerPiece !== undefined && { pricePerPiece: input.pricePerPiece }),
          ...(input.fixedAmount !== undefined && { fixedAmount: input.fixedAmount }),
          updatedAt: now(),
        })
        .where(eq(orderCosts.id, costId)),
      this.touch(id),
    ])
    return this.getDetail(id, tenantId)
  }

  async deleteCost(id: string, tenantId: string, costId: string) {
    const detail = await this.loadOpen(id, tenantId)
    if (!detail.costs.some((c) => c.id === costId)) throw new NotFoundError('Cost')
    await this.db.batch([this.db.delete(orderCosts).where(eq(orderCosts.id, costId)), this.touch(id)])
    return this.getDetail(id, tenantId)
  }

  // ── Step 6: tailors on the order ─────────────────────────────────────────────

  async addTailor(id: string, tenantId: string, input: AddOrderTailorInput) {
    const detail = await this.loadOpen(id, tenantId)
    await this.tailorRepo.findByIdOrThrow(input.tailorId, tenantId)
    if (detail.orderTailors.some((ot) => ot.tailorId === input.tailorId)) {
      throw new ConflictError('This employee is already on the order')
    }
    const ts = now()
    await this.db.batch([
      this.db.insert(orderTailors).values({
        id: generateId(),
        orderId: id,
        tailorId: input.tailorId,
        daysWorked: input.daysWorked ?? 0,
        createdAt: ts,
        updatedAt: ts,
      }),
      this.touch(id),
    ])
    return this.getDetail(id, tenantId)
  }

  async removeTailor(id: string, tenantId: string, orderTailorId: string) {
    const detail = await this.loadOpen(id, tenantId)
    const ot = detail.orderTailors.find((t) => t.id === orderTailorId)
    if (!ot) throw new NotFoundError('Employee on order')
    if (detail.order.cutterIds.split(',').includes(ot.tailorId)) {
      throw new BusinessError(`${ot.tailor.name} is a cutter on this order. Remove them from the cutting step first`)
    }
    if (detail.workers.some((w) => w.employeeId === ot.tailorId)) {
      throw new BusinessError(`${ot.tailor.name} is on batches of this order. Delete those entries first`)
    }
    await this.db.batch([this.db.delete(orderTailors).where(eq(orderTailors.id, orderTailorId)), this.touch(id)])
    return this.getDetail(id, tenantId)
  }

  // ── Step 8: deliveries ───────────────────────────────────────────────────────

  async addDelivery(id: string, tenantId: string, input: DeliveryInput) {
    const detail = await this.loadOpen(id, tenantId)
    const total = linesTotal(parseLines(detail.order.linesJson))
    const counts = countPieces(detail.fabrics, detail.progress, detail.deliveries)
    counts.DELIVERY += input.pieces
    assertPieceChain(counts, parseSkipped(detail.order.skippedSteps), total)

    const number = `DLV-${String(detail.deliveries.length + 1).padStart(3, '0')}`
    await this.db.batch([
      this.db.insert(orderDeliveries).values({
        id: generateId(),
        orderId: id,
        deliveryNumber: number,
        pieces: input.pieces,
        deliveredAt: input.deliveredAt ?? today(),
        note: input.note ?? null,
        createdAt: now(),
      }),
      this.db.update(orders).set({ status: completionStatus(counts, total), updatedAt: now() }).where(eq(orders.id, id)),
    ])
    return this.getDetail(id, tenantId)
  }

  async deleteDelivery(id: string, tenantId: string, deliveryId: string) {
    const detail = await this.loadOpen(id, tenantId)
    const delivery = detail.deliveries.find((d) => d.id === deliveryId)
    if (!delivery) throw new NotFoundError('Delivery')
    const total = linesTotal(parseLines(detail.order.linesJson))
    const counts = countPieces(detail.fabrics, detail.progress, detail.deliveries)
    counts.DELIVERY -= delivery.pieces
    await this.db.batch([
      this.db.delete(orderDeliveries).where(eq(orderDeliveries.id, deliveryId)),
      this.db.update(orders).set({ status: completionStatus(counts, total), updatedAt: now() }).where(eq(orders.id, id)),
    ])
    return this.getDetail(id, tenantId)
  }

  // ── helpers ──────────────────────────────────────────────────────────────────

  /** Loads an order that can still be worked on. */
  private async loadOpen(id: string, tenantId: string) {
    const detail = await this.orderRepo.loadDetail(id, tenantId)
    if (detail.order.status === 'CANCELED') {
      throw new BusinessError('This order is canceled. Reopen it before saving work on it')
    }
    return detail
  }

  /** Every id must be an employee of this workshop. */
  private async assertEmployees(tenantId: string, ids: string[]) {
    if (ids.length === 0) return
    const found = await this.db
      .select({ id: tailors.id })
      .from(tailors)
      .where(and(eq(tailors.tenantId, tenantId), inArray(tailors.id, ids)))
    if (found.length !== ids.length) throw new NotFoundError('Employee')
  }

  private touch(id: string) {
    return this.db.update(orders).set({ updatedAt: now() }).where(eq(orders.id, id))
  }
}

function completionStatus(counts: PieceCounts, total: number): Order['status'] {
  return total > 0 && counts.DELIVERY >= total ? 'COMPLETED' : 'ACTIVE'
}

/** Trims color names and drops empty sizes so totals stay clean. */
function cleanLines(lines: OrderLine[]): OrderLine[] {
  return lines.map((l) => ({
    color: l.color.trim(),
    sizes: Object.fromEntries(Object.entries(l.sizes).filter(([, n]) => (n ?? 0) > 0)),
  }))
}
