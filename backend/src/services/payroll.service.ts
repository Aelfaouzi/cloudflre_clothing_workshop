import { and, desc, eq, gte, inArray, isNull, lte } from 'drizzle-orm'
import type { BatchItem } from 'drizzle-orm/batch'
import type { AppDb } from '../db'
import {
  orders,
  orderProgress,
  orderProgressWorkers,
  orderTailors,
  payrollItems,
  payrollRuns,
  tailorAdvances,
  type Tailor,
} from '../db/schema'
import type { TailorRepository } from '../repositories/tailor.repository'
import { BusinessError, ConflictError, NotFoundError } from '../utils/errors'
import { generateId, now } from '../utils/id'
import { pieceShares, round2 } from './order-flow'

type Batch = [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]

/** Work week: Monday to Saturday, paid on Saturday. Dates are YYYY-MM-DD (UTC). */
export function weekBounds(dateStr?: string): { weekStart: string; weekEnd: string } {
  const base = dateStr ? new Date(`${dateStr.slice(0, 10)}T00:00:00Z`) : new Date()
  if (Number.isNaN(base.getTime())) throw new BusinessError('Invalid week date')
  const monday = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate()))
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7))
  const saturday = new Date(monday)
  saturday.setUTCDate(monday.getUTCDate() + 5)
  return { weekStart: monday.toISOString().slice(0, 10), weekEnd: saturday.toISOString().slice(0, 10) }
}

function basePay(t: Tailor, piecesThisWeek: number): number {
  return t.paymentType === 'per_week'
    ? round2(t.payRatePerWeek ?? 0)
    : round2((t.payRatePerPiece ?? 0) * piecesThisWeek)
}

export class PayrollService {
  constructor(
    private db: AppDb,
    private tailorRepo: TailorRepository,
  ) {}

  async getWeek(tenantId: string, date?: string) {
    const { weekStart, weekEnd } = weekBounds(date)
    const [allTailors, run, pieces, unsettled, working, history] = await Promise.all([
      this.tailorRepo.findAll(tenantId),
      this.findRun(tenantId, weekStart),
      // Every team batch logged this week, at any station, with who was on it
      this.db
        .select({ id: orderProgress.id, pieces: orderProgress.pieces, employeeId: orderProgressWorkers.employeeId })
        .from(orderProgressWorkers)
        .innerJoin(orderProgress, eq(orderProgressWorkers.progressId, orderProgress.id))
        .innerJoin(orders, eq(orderProgress.orderId, orders.id))
        .where(
          and(
            eq(orders.tenantId, tenantId),
            gte(orderProgress.loggedAt, weekStart),
            lte(orderProgress.loggedAt, weekEnd),
          ),
        ),
      this.unsettledAdvances(tenantId, weekEnd),
      this.db
        .select({ tailorId: orderTailors.tailorId, orderId: orders.id, orderNumber: orders.orderNumber })
        .from(orderTailors)
        .innerJoin(orders, eq(orderTailors.orderId, orders.id))
        .where(and(eq(orders.tenantId, tenantId), eq(orders.status, 'ACTIVE'))),
      this.db
        .select()
        .from(payrollRuns)
        .where(eq(payrollRuns.tenantId, tenantId))
        .orderBy(desc(payrollRuns.weekStart))
        .limit(8),
    ])

    // Each person's share of the batches they were on (a batch of 40 by 4 people = 10 each)
    const batches = new Map(pieces.map((p) => [p.id, { id: p.id, pieces: p.pieces }]))
    const shares = pieceShares([...batches.values()], pieces.map((p) => ({ progressId: p.id, employeeId: p.employeeId })))
    const piecesBy = new Map([...shares].map(([id, n]) => [id, round2(n)]))
    const advancesBy = new Map<string, number>()
    for (const a of unsettled) advancesBy.set(a.tailorId, round2((advancesBy.get(a.tailorId) ?? 0) + a.amount))
    const ordersBy = new Map<string, { id: string; orderNumber: string }[]>()
    for (const w of working) {
      const list = ordersBy.get(w.tailorId) ?? []
      list.push({ id: w.orderId, orderNumber: w.orderNumber })
      ordersBy.set(w.tailorId, list)
    }

    const tailorById = new Map(allTailors.map((t) => [t.id, t]))
    const rows = run
      ? run.items.map((item) => ({
          tailorId: item.tailorId,
          name: item.tailorName,
          level: item.level,
          roles: tailorById.get(item.tailorId)?.roles ?? '',
          paymentType: tailorById.get(item.tailorId)?.paymentType ?? 'per_week',
          basePay: item.basePay,
          piecesThisWeek: piecesBy.get(item.tailorId) ?? 0,
          advances: item.advances,
          toPay: item.paid,
          orders: ordersBy.get(item.tailorId) ?? [],
        }))
      : allTailors
          .filter((t) => t.isActive)
          .map((t) => {
            const p = piecesBy.get(t.id) ?? 0
            const base = basePay(t, p)
            const adv = advancesBy.get(t.id) ?? 0
            return {
              tailorId: t.id,
              name: t.name,
              level: t.level,
              roles: t.roles,
              paymentType: t.paymentType,
              basePay: base,
              piecesThisWeek: p,
              advances: adv,
              toPay: round2(base - adv),
              orders: ordersBy.get(t.id) ?? [],
            }
          })

    // Weekly pay range per level, from active weekly-paid tailors
    const levels = (['junior', 'experienced', 'senior'] as const).map((level) => {
      const rates = allTailors
        .filter((t) => t.isActive && t.level === level && t.paymentType === 'per_week')
        .map((t) => t.payRatePerWeek ?? 0)
      return { level, min: rates.length ? Math.min(...rates) : null, max: rates.length ? Math.max(...rates) : null, count: rates.length }
    })

    return {
      weekStart,
      weekEnd,
      currentWeekStart: weekBounds().weekStart,
      paid: run ? { id: run.id, paidAt: run.paidAt, total: run.total } : null,
      rows,
      totals: {
        basePay: round2(rows.reduce((s, r) => s + r.basePay, 0)),
        pieces: round2(rows.reduce((s, r) => s + r.piecesThisWeek, 0)),
        advances: round2(rows.reduce((s, r) => s + r.advances, 0)),
        toPay: round2(rows.reduce((s, r) => s + r.toPay, 0)),
      },
      advances: run
        ? []
        : unsettled.map((a) => ({ ...a, tailorName: tailorById.get(a.tailorId)?.name ?? '' })),
      levels,
      history: history.map((h) => ({ id: h.id, weekStart: h.weekStart, weekEnd: h.weekEnd, total: h.total, paidAt: h.paidAt })),
    }
  }

  /** Pays every active tailor for the week and settles their advances, all in one batch. */
  async payWeek(tenantId: string, date?: string) {
    const week = await this.getWeek(tenantId, date)
    if (week.paid) throw new ConflictError('This week is already paid')
    if (week.weekStart > week.currentWeekStart) throw new BusinessError("You can't pay a week that hasn't started")
    if (week.rows.length === 0) throw new BusinessError('There are no active tailors to pay')

    const runId = generateId()
    const ts = now()
    const tailorIds = week.rows.map((r) => r.tailorId)
    const stmts: BatchItem<'sqlite'>[] = [
      this.db.insert(payrollRuns).values({
        id: runId,
        tenantId,
        weekStart: week.weekStart,
        weekEnd: week.weekEnd,
        total: week.totals.toPay,
        paidAt: ts,
        createdAt: ts,
      }),
      ...week.rows.map((r) =>
        this.db.insert(payrollItems).values({
          id: generateId(),
          runId,
          tailorId: r.tailorId,
          tailorName: r.name,
          level: r.level,
          basePay: r.basePay,
          advances: r.advances,
          paid: r.toPay,
        }),
      ),
    ]
    // Settle the advances that were taken off, in chunks to stay under D1's bound-parameter limit
    for (let i = 0; i < tailorIds.length; i += 50) {
      stmts.push(
        this.db
          .update(tailorAdvances)
          .set({ payrollRunId: runId })
          .where(
            and(
              eq(tailorAdvances.tenantId, tenantId),
              isNull(tailorAdvances.payrollRunId),
              lte(tailorAdvances.givenAt, week.weekEnd),
              inArray(tailorAdvances.tailorId, tailorIds.slice(i, i + 50)),
            ),
          ),
      )
    }
    try {
      await this.db.batch(stmts as Batch)
    } catch (err) {
      if (String(err).includes('UNIQUE')) throw new ConflictError('This week is already paid')
      throw err
    }
    return this.getWeek(tenantId, week.weekStart)
  }

  async giveAdvance(tenantId: string, input: { tailorId: string; amount: number; note?: string | null; givenAt?: string }) {
    await this.tailorRepo.findByIdOrThrow(input.tailorId, tenantId)
    const ts = now()
    await this.db.insert(tailorAdvances).values({
      id: generateId(),
      tenantId,
      tailorId: input.tailorId,
      amount: input.amount,
      givenAt: input.givenAt ?? ts.slice(0, 10),
      note: input.note ?? null,
      createdAt: ts,
    })
    return this.getWeek(tenantId, input.givenAt)
  }

  async deleteAdvance(tenantId: string, advanceId: string) {
    const rows = await this.db
      .select()
      .from(tailorAdvances)
      .where(and(eq(tailorAdvances.id, advanceId), eq(tailorAdvances.tenantId, tenantId)))
      .limit(1)
    const advance = rows[0]
    if (!advance) throw new NotFoundError('Advance')
    if (advance.payrollRunId) throw new BusinessError('This advance was already taken off a paid week')
    await this.db.delete(tailorAdvances).where(eq(tailorAdvances.id, advanceId))
  }

  private async findRun(tenantId: string, weekStart: string) {
    const runs = await this.db
      .select()
      .from(payrollRuns)
      .where(and(eq(payrollRuns.tenantId, tenantId), eq(payrollRuns.weekStart, weekStart)))
      .limit(1)
    const run = runs[0]
    if (!run) return null
    const items = await this.db.select().from(payrollItems).where(eq(payrollItems.runId, run.id))
    return { ...run, items }
  }

  private unsettledAdvances(tenantId: string, until: string) {
    return this.db
      .select()
      .from(tailorAdvances)
      .where(
        and(
          eq(tailorAdvances.tenantId, tenantId),
          isNull(tailorAdvances.payrollRunId),
          lte(tailorAdvances.givenAt, until),
        ),
      )
      .orderBy(desc(tailorAdvances.givenAt))
  }
}
