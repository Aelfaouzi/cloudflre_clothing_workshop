/**
 * Pure rules for the 8-step store-order flow. No database access here, so every
 * route computes step status, the piece chain and costs the same way.
 *
 *   1 Fabric · 2 Order · 3 Cutting · 4 Broderie · 5 Sfifa & Aâkad · 6 Sewing · 7 Finishing · 8 Ready & delivery
 *
 * Steps 3–8 count pieces. A step can never hold more pieces than the step before it
 * (you can't sew what wasn't cut), skipping the optional steps a model doesn't need.
 */
import type { Order, OrderCost, OrderDelivery, OrderFabric, OrderProgress, OrderTailor, Tailor } from '../db/schema'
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
  'FINISHING',
  'DELIVERY',
] as const
export type StepKey = (typeof STEP_KEYS)[number]

/** Steps that count pieces, in flow order. */
export const PIECE_STEPS = ['CUTTING', 'BRODERIE', 'SFIFA', 'SEWING', 'FINISHING', 'DELIVERY'] as const
export type PieceStep = (typeof PIECE_STEPS)[number]

/** Steps logged as batches in order_progress. */
export const LOGGED_STEPS = ['BRODERIE', 'SFIFA', 'SEWING', 'FINISHING'] as const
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
  const counts: PieceCounts = { CUTTING: 0, BRODERIE: 0, SFIFA: 0, SEWING: 0, FINISHING: 0, DELIVERY: 0 }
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
    case 'FINISHING': return 'Finishing'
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

/** Cost of one tailor's work on an order. Weekly-paid: a share of the week per day spent. */
export function tailorOrderCost(
  tailor: Pick<Tailor, 'paymentType' | 'payRatePerWeek' | 'payRatePerPiece'>,
  daysWorked: number,
  piecesSewn: number,
): number {
  if (tailor.paymentType === 'per_week') {
    return round2(((tailor.payRatePerWeek ?? 0) / WORKING_DAYS_PER_WEEK) * daysWorked)
  }
  return round2((tailor.payRatePerPiece ?? 0) * piecesSewn)
}

export interface OrderDetailInput {
  order: Order
  fabrics: OrderFabric[]
  progress: OrderProgress[]
  costs: OrderCost[]
  orderTailors: (OrderTailor & { tailor: Tailor })[]
  deliveries: OrderDelivery[]
}

export function summarize(input: OrderDetailInput) {
  const { order, fabrics, progress, costs, orderTailors, deliveries } = input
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
  pieceLocations.push({ key: 'READY', pieces: counts.FINISHING - counts.DELIVERY })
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
  const sewnByTailor = new Map<string, number>()
  for (const p of progress) {
    if (p.step === 'SEWING' && p.tailorId) sewnByTailor.set(p.tailorId, (sewnByTailor.get(p.tailorId) ?? 0) + p.pieces)
  }
  const tailorCosts = orderTailors.map((ot) => ({
    tailorId: ot.tailorId,
    pieces: sewnByTailor.get(ot.tailorId) ?? 0,
    cost: tailorOrderCost(ot.tailor, ot.daysWorked, sewnByTailor.get(ot.tailorId) ?? 0),
  }))
  const sewingCost = round2(tailorCosts.reduce((s, t) => s + t.cost, 0))
  const soFar = round2(fabricCost + costLines.reduce((s, c) => s + c.soFar, 0) + sewingCost)

  // Sewing still to come is estimated at the average cost per piece sewn so far
  const sewingPerPiece = counts.SEWING > 0 ? sewingCost / counts.SEWING : 0
  const expected = round2(
    fabricCost +
      costLines.reduce((s, c) => s + c.expected, 0) +
      sewingCost +
      sewingPerPiece * Math.max(0, totalPieces - counts.SEWING),
  )

  return {
    totalPieces,
    counts,
    skippedSteps: skipped,
    steps,
    currentStep,
    readyNow: counts.FINISHING - counts.DELIVERY,
    stillToMake: totalPieces - counts.FINISHING,
    pieceLocations,
    fabricNeeded: metersNeeded(totalPieces, order.metersPerPiece),
    costs: {
      fabric: fabricCost,
      lines: costLines,
      sewing: sewingCost,
      tailors: tailorCosts,
      soFar,
      expected,
      perPiece: totalPieces > 0 ? round2(expected / totalPieces) : 0,
    },
  }
}

export type OrderSummary = ReturnType<typeof summarize>
