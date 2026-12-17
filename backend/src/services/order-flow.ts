/**
 * Pure rules for the 8-step store-order flow. No database access here, so every
 * route computes step status, the piece chain and costs the same way.
 *
 *   1 Fabric · 2 Order · 3 Cutting · 4 Broderie · 5 Sfifa & Aâkad · 6 Sewing ·
 *   7 Ironing · 8 Quality control · 9 Packaging · 10 Ready & delivery
 *
 * Steps 3–10 count pieces. Steps 4–9 are logged as team batches: a batch lists who worked
 * on it but never splits the quantity per person. A step can never hold more pieces than the step before it
 * (you can't sew what wasn't cut), skipping the optional steps a model doesn't need.
 */
import type { Order, OrderCost, OrderDelivery, OrderFabric, OrderProgress, OrderTailor, Tailor } from '../db/schema'

export interface BatchWorker {
  progressId: string
  employeeId: string
}
import { BusinessError } from '../utils/errors'

export const SIZES = ['SM', 'MD', 'LG', 'XL', '2XL', '3XL', '4XL'] as const
export type Size = (typeof SIZES)[number]

export const STEP_KEYS = [
  'FABRIC',
  'ORDER',
  'CUTTING',
  'BRODERIE',
  'SFIFA',
  'SEWING',
  'IRONING',
  'QC',
  'PACKAGING',
  'DELIVERY',
] as const
export type StepKey = (typeof STEP_KEYS)[number]

/** Steps that count pieces, in flow order. */
export const PIECE_STEPS = ['CUTTING', 'BRODERIE', 'SFIFA', 'SEWING', 'IRONING', 'QC', 'PACKAGING', 'DELIVERY'] as const
export type PieceStep = (typeof PIECE_STEPS)[number]

/** Steps logged as batches in order_progress. */
export const LOGGED_STEPS = ['BRODERIE', 'SFIFA', 'SEWING', 'IRONING', 'QC', 'PACKAGING'] as const
export type LoggedStep = (typeof LOGGED_STEPS)[number]

/** Steps a model may not need. */
export const OPTIONAL_STEPS = ['BRODERIE', 'SFIFA'] as const
export type OptionalStep = (typeof OPTIONAL_STEPS)[number]

export const WORKING_DAYS_PER_WEEK = 6

export interface OrderLine {
  color: string
  sizes: Partial<Record<Size, number>>
}

export type PieceCounts = Record<PieceStep, number>

export type StepStatus = 'DONE' | 'IN_PROGRESS' | 'NOT_STARTED' | 'SKIPPED'

export interface StepState {
  key: StepKey
  number: number
  status: StepStatus
  done: number
  total: number
}

export function parseLines(json: string): OrderLine[] {
  try {
    const value = JSON.parse(json) as unknown
    return Array.isArray(value) ? (value as OrderLine[]) : []
  } catch {
    return []
  }
}

export function lineTotal(line: OrderLine): number {
  return SIZES.reduce((sum, s) => sum + (line.sizes[s] ?? 0), 0)
}

export function linesTotal(lines: OrderLine[]): number {
  return lines.reduce((sum, l) => sum + lineTotal(l), 0)
}

export function parseSkipped(value: string): OptionalStep[] {
  return value
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is OptionalStep => (OPTIONAL_STEPS as readonly string[]).includes(s))
}

export function activePieceSteps(skipped: OptionalStep[]): PieceStep[] {
  return PIECE_STEPS.filter((s) => !(skipped as string[]).includes(s))
}

export function countPieces(
  fabrics: Pick<OrderFabric, 'piecesCut'>[],
  progress: Pick<OrderProgress, 'step' | 'pieces'>[],
  deliveries: Pick<OrderDelivery, 'pieces'>[],
): PieceCounts {
  const counts: PieceCounts = { CUTTING: 0, BRODERIE: 0, SFIFA: 0, SEWING: 0, IRONING: 0, QC: 0, PACKAGING: 0, DELIVERY: 0 }
  counts.CUTTING = fabrics.reduce((s, f) => s + f.piecesCut, 0)
  for (const p of progress) counts[p.step] += p.pieces
  counts.DELIVERY = deliveries.reduce((s, d) => s + d.pieces, 0)
  return counts
}

/**
 * Throws if any step holds more pieces than the step before it, or cutting exceeds the order.
 * Error messages name both steps so the person knows what to fix.
 */
export function assertPieceChain(counts: PieceCounts, skipped: OptionalStep[], totalPieces: number): void {
  if (counts.CUTTING > totalPieces) {
    throw new BusinessError(`Cutting (${counts.CUTTING}) is more than the order (${totalPieces} pieces)`)
  }
  const steps = activePieceSteps(skipped)
  for (let i = 1; i < steps.length; i++) {
    const prev = steps[i - 1]!
    const cur = steps[i]!
    if (counts[cur] > counts[prev]) {
      throw new BusinessError(
        `${stepLabel(cur)} would have ${counts[cur]} pieces but only ${counts[prev]} passed ${stepLabel(prev)}`,
      )
    }
  }
  for (const s of skipped) {
    if (counts[s] > 0) throw new BusinessError(`${stepLabel(s)} is skipped for this order but has pieces logged`)
  }
}

export function stepLabel(step: StepKey): string {
  switch (step) {
    case 'FABRIC': return 'Fabric'
    case 'ORDER': return 'Order'
    case 'CUTTING': return 'Cutting'
    case 'BRODERIE': return 'Broderie'
    case 'SFIFA': return 'Sfifa & Aâkad'
    case 'SEWING': return 'Sewing'
    case 'IRONING': return 'Ironing'
    case 'QC': return 'Quality control'
    case 'PACKAGING': return 'Packaging'
    case 'DELIVERY': return 'Delivery'
  }
}

function pieceStatus(done: number, total: number): StepStatus {
  if (total > 0 && done >= total) return 'DONE'
  return done > 0 ? 'IN_PROGRESS' : 'NOT_STARTED'
}

export function metersNeeded(pieces: number, metersPerPiece: number): number {
  return round2(pieces * metersPerPiece)
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100
}

/**
 * Each worker's share of the pieces in the batches they were on: a batch of 40 done by 4 people
 * gives each of them 10. Only used to pay per-piece employees; nobody types a quantity per person.
 */
export function pieceShares(
  progress: Pick<OrderProgress, 'id' | 'pieces'>[],
  workers: BatchWorker[],
): Map<string, number> {
  const team = new Map<string, string[]>()
  for (const w of workers) team.set(w.progressId, [...(team.get(w.progressId) ?? []), w.employeeId])
  const shares = new Map<string, number>()
  for (const p of progress) {
    const ids = team.get(p.id) ?? []
    for (const id of ids) shares.set(id, (shares.get(id) ?? 0) + p.pieces / ids.length)
  }
  return shares
}

/** Cost of one employee's work on an order. Weekly-paid: a share of the week per day spent. */
export function employeeOrderCost(
  employee: Pick<Tailor, 'paymentType' | 'payRatePerWeek' | 'payRatePerPiece'>,
  daysWorked: number,
  pieceShare: number,
): number {
  if (employee.paymentType === 'per_week') {
    return round2(((employee.payRatePerWeek ?? 0) / WORKING_DAYS_PER_WEEK) * daysWorked)
  }
  return round2((employee.payRatePerPiece ?? 0) * pieceShare)
}

export interface OrderDetailInput {
  order: Order
  fabrics: OrderFabric[]
  progress: OrderProgress[]
  costs: OrderCost[]
  orderTailors: (OrderTailor & { tailor: Tailor })[]
  workers: BatchWorker[]
  deliveries: OrderDelivery[]
}

export function summarize(input: OrderDetailInput) {
  const { order, fabrics, progress, costs, orderTailors, workers, deliveries } = input
  const lines = parseLines(order.linesJson)
  const skipped = parseSkipped(order.skippedSteps)
  const totalPieces = linesTotal(lines)
  const counts = countPieces(fabrics, progress, deliveries)

  // Step 1: every color needs fabric covering what the pieces need
  const fabricByColor = new Map(fabrics.map((f) => [f.color, f]))
  const colorsCovered = lines.filter((l) => {
    const f = fabricByColor.get(l.color)
    if (!f || f.metersBought <= 0) return false
    return f.metersBought >= metersNeeded(lineTotal(l), order.metersPerPiece)
  }).length
  const fabricStatus: StepStatus =
    lines.length > 0 && colorsCovered === lines.length
      ? 'DONE'
      : fabrics.some((f) => f.metersBought > 0)
        ? 'IN_PROGRESS'
        : 'NOT_STARTED'

  const steps: StepState[] = [
    { key: 'FABRIC', number: 1, status: fabricStatus, done: colorsCovered, total: lines.length },
    { key: 'ORDER', number: 2, status: totalPieces > 0 ? 'DONE' : 'NOT_STARTED', done: totalPieces, total: totalPieces },
    ...PIECE_STEPS.map((key, i) => ({
      key,
      number: i + 3,
      status: (skipped as string[]).includes(key) ? ('SKIPPED' as const) : pieceStatus(counts[key], totalPieces),
      done: counts[key],
      total: totalPieces,
    })),
  ]

  const currentStep = steps.find((s) => s.status !== 'DONE' && s.status !== 'SKIPPED')?.key ?? null

  // Where every piece of the order is right now
  const active = activePieceSteps(skipped).filter((s) => s !== 'DELIVERY')
  const pieceLocations: { key: string; pieces: number }[] = [{ key: 'NOT_CUT', pieces: totalPieces - counts.CUTTING }]
  for (let i = 1; i < active.length; i++) {
    const prev = active[i - 1]!
    const cur = active[i]!
    pieceLocations.push({ key: `WAITING_${cur}`, pieces: counts[prev] - counts[cur] })
  }
  pieceLocations.push({ key: 'READY', pieces: counts.PACKAGING - counts.DELIVERY })
  pieceLocations.push({ key: 'DELIVERED', pieces: counts.DELIVERY })

  // Costs
  const fabricCost = round2(fabrics.reduce((s, f) => s + f.metersBought * f.costPerMeter, 0))
  const costLines = costs.map((c) => {
    const doneAtStep = c.step === 'OTHER' ? totalPieces : counts[c.step]
    return {
      id: c.id,
      step: c.step,
      label: c.label,
      soFar: round2(c.pricePerPiece * doneAtStep + c.fixedAmount),
      expected: round2(c.pricePerPiece * totalPieces + c.fixedAmount),
    }
  })
  // Team labour: who worked on the order, days spent, and their share of the batches
  const shares = pieceShares(progress, workers)
  const teamCosts = orderTailors.map((ot) => ({
    employeeId: ot.tailorId,
    pieces: round2(shares.get(ot.tailorId) ?? 0),
    batches: new Set(workers.filter((w) => w.employeeId === ot.tailorId).map((w) => w.progressId)).size,
    cost: employeeOrderCost(ot.tailor, ot.daysWorked, shares.get(ot.tailorId) ?? 0),
  }))
  const labourCost = round2(teamCosts.reduce((s, t) => s + t.cost, 0))
  const soFar = round2(fabricCost + costLines.reduce((s, c) => s + c.soFar, 0) + labourCost)

  // Labour still to come: assume the station work left costs the same as the work done so far
  const stations = activePieceSteps(skipped).filter((s): s is LoggedStep => (LOGGED_STEPS as readonly string[]).includes(s))
  const workDone = stations.reduce((s, st) => s + counts[st], 0)
  const workTotal = stations.length * totalPieces
  const labourExpected = workDone > 0 && workTotal > 0 ? (labourCost * workTotal) / workDone : labourCost
  const expected = round2(fabricCost + costLines.reduce((s, c) => s + c.expected, 0) + labourExpected)

  return {
    totalPieces,
    counts,
    skippedSteps: skipped,
    steps,
    currentStep,
    readyNow: counts.PACKAGING - counts.DELIVERY,
    stillToMake: totalPieces - counts.PACKAGING,
    pieceLocations,
    fabricNeeded: metersNeeded(totalPieces, order.metersPerPiece),
    costs: {
      fabric: fabricCost,
      lines: costLines,
      labour: labourCost,
      team: teamCosts,
      soFar,
      expected,
      perPiece: totalPieces > 0 ? round2(expected / totalPieces) : 0,
    },
  }
}

export type OrderSummary = ReturnType<typeof summarize>
