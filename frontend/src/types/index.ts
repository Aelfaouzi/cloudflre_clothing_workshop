export interface Fabric {
  id: string
  tenantId: string
  fabricCode: string
  type: string
  color: string | null
  supplier: string | null
  initialQty: number
  currentQty: number
  reservedQty: number
  availableQty?: number
  costPerMeter: number
  isClientOwned: boolean
  clientId: string | null
  lowStockThreshold: number
  createdAt: string
  updatedAt: string
}

export type PaymentType = 'per_piece' | 'per_week'
export type TailorLevel = 'junior' | 'experienced' | 'senior'

/** Stations an employee works at (stored as a comma list in `roles`) */
export const EMPLOYEE_ROLES = ['CUTTING', 'EMBROIDERY', 'SEWING', 'IRONING', 'QC', 'PACKAGING'] as const
export type EmployeeRole = (typeof EMPLOYEE_ROLES)[number]

export function rolesOf(e: { roles?: string | null }): EmployeeRole[] {
  return (e.roles ?? '').split(',').filter((r): r is EmployeeRole => (EMPLOYEE_ROLES as readonly string[]).includes(r))
}

export interface Tailor {
  id: string
  tenantId: string
  name: string
  phone: string | null
  paymentType: PaymentType
  level: TailorLevel
  roles: string
  payRatePerPiece: number
  payRatePerWeek: number
  isActive: boolean
  assignedJobsCount: number
  createdAt: string
  updatedAt: string
}

export interface Design {
  id: string
  tenantId: string
  name: string
  targetAudience: string | null
  sizeConfigJson: string
  createdAt: string
  updatedAt: string
}

export interface ApiResponse<T> {
  success: boolean
  data: T
}

export interface ApiError {
  success: false
  error: {
    message: string
    code: string
    issues?: Record<string, string[]>
  }
}

// Form input types
export interface CreateFabricInput {
  fabricCode: string
  type: string
  color?: string
  supplier?: string
  initialQty: number
  costPerMeter?: number
  isClientOwned?: boolean
  lowStockThreshold?: number
}

export interface UpdateFabricInput {
  fabricCode?: string
  type?: string
  color?: string
  supplier?: string
  costPerMeter?: number
  lowStockThreshold?: number
}

export interface CreateTailorInput {
  name: string
  phone?: string
  paymentType?: PaymentType
  level?: TailorLevel
  roles?: EmployeeRole[]
  payRatePerPiece?: number
  payRatePerWeek?: number
  isActive?: boolean
}

export interface UpdateTailorInput {
  name?: string
  phone?: string
  paymentType?: PaymentType
  level?: TailorLevel
  roles?: EmployeeRole[]
  payRatePerPiece?: number
  payRatePerWeek?: number
  isActive?: boolean
}

// ── Store orders: 8-step production flow ───────────────────────────────────────

export const SIZES = ['SM', 'MD', 'LG', 'XL', '2XL', '3XL', '4XL'] as const
export type Size = (typeof SIZES)[number]

export const MODEL_TYPES = ['JELABA', 'GANDOURA', 'KAFTAN', 'TAKCHITA', 'OTHER'] as const
export type ModelType = (typeof MODEL_TYPES)[number]

export const STEP_KEYS = ['FABRIC', 'ORDER', 'CUTTING', 'BRODERIE', 'SFIFA', 'SEWING', 'IRONING', 'QC', 'PACKAGING', 'DELIVERY'] as const
export type StepKey = (typeof STEP_KEYS)[number]
export const PIECE_STEPS = ['CUTTING', 'BRODERIE', 'SFIFA', 'SEWING', 'IRONING', 'QC', 'PACKAGING', 'DELIVERY'] as const
export type PieceStep = (typeof PIECE_STEPS)[number]
export type LoggedStep = 'BRODERIE' | 'SFIFA' | 'SEWING' | 'IRONING' | 'QC' | 'PACKAGING'
export type OptionalStep = 'BRODERIE' | 'SFIFA'
export type CostStep = 'CUTTING' | 'BRODERIE' | 'SFIFA' | 'SEWING' | 'IRONING' | 'QC' | 'PACKAGING' | 'OTHER'
export type WorkStep = Exclude<PieceStep, 'DELIVERY'>

export interface StepCost {
  labour: number
  extra: number
  total: number
  workers: { employeeId: string; share: number; cost: number }[]
}
export type StepStatus = 'DONE' | 'IN_PROGRESS' | 'NOT_STARTED' | 'SKIPPED'
export type OrderStatus = 'ACTIVE' | 'COMPLETED' | 'CANCELED'

export interface OrderLine {
  color: string
  sizes: Partial<Record<Size, number>>
}

export interface StepState {
  key: StepKey
  number: number
  status: StepStatus
  done: number
  total: number
}

export type PieceCounts = Record<PieceStep, number>

export interface OrderListItem {
  id: string
  orderNumber: string
  storeName: string
  modelType: ModelType
  designName: string
  dueDate: string | null
  status: OrderStatus
  colors: string[]
  totalPieces: number
  counts: PieceCounts
  steps: StepState[]
  currentStep: StepKey | null
  createdAt: string
}

export interface OrderFabric {
  id: string
  color: string
  fabricId: string | null
  fabricType: string | null
  supplier: string | null
  metersBought: number
  costPerMeter: number
  piecesCut: number
  metersUsed: number
  metersWasted: number
}

export interface OrderProgressEntry {
  id: string
  step: LoggedStep
  pieces: number
  /** Who worked on the batch; the quantity is shared, never split per person */
  workerIds: string[]
  note: string | null
  loggedAt: string
  createdAt: string
}

export interface OrderCost {
  id: string
  step: CostStep
  label: string
  worker: string | null
  pricePerPiece: number
  fixedAmount: number
}

/** Someone who has worked on the order, at any station */
export interface TeamMember {
  id: string
  employeeId: string
  name: string
  level: TailorLevel
  roles: string
  paymentType: PaymentType
  payRatePerWeek: number
  payRatePerPiece: number
}

export interface OrderDelivery {
  id: string
  deliveryNumber: string
  pieces: number
  deliveredAt: string
  note: string | null
}

export interface OrderSummary {
  totalPieces: number
  counts: PieceCounts
  skippedSteps: OptionalStep[]
  steps: StepState[]
  currentStep: StepKey | null
  readyNow: number
  stillToMake: number
  pieceLocations: { key: string; pieces: number }[]
  fabricNeeded: number
  costs: {
    fabric: number
    lines: { id: string; step: CostStep; label: string; soFar: number; expected: number }[]
    labour: number
    /** cost: weekly pay for each step a weekly-paid person worked on; pieces × price for per-piece */
    team: { employeeId: string; pieces: number; batches: number; steps: number; cost: number }[]
    /** Each work step's labour (its workers) + extra costs added to it */
    byStep: Record<WorkStep, StepCost>
    /** Team members with days on the order but not on any batch yet */
    labourUnassigned: number
    other: number
    soFar: number
    expected: number
    perPiece: number
  }
}

export interface OrderDetail {
  id: string
  orderNumber: string
  storeName: string
  modelType: ModelType
  designName: string
  dueDate: string | null
  metersPerPiece: number
  /** Typed cutter name on orders saved before cutters were picked from the team */
  cutterName: string | null
  cutterIds: string[]
  status: OrderStatus
  notes: string | null
  createdAt: string
  updatedAt: string
  lines: OrderLine[]
  fabrics: OrderFabric[]
  progress: OrderProgressEntry[]
  costs: OrderCost[]
  team: TeamMember[]
  deliveries: OrderDelivery[]
  summary: OrderSummary
}

export interface CreateOrderInput {
  storeName: string
  modelType: ModelType
  designName: string
  dueDate?: string | null
  metersPerPiece?: number
  lines: OrderLine[]
  notes?: string | null
}

export interface UpdateOrderInput extends Partial<CreateOrderInput> {
  skippedSteps?: OptionalStep[]
  status?: 'ACTIVE' | 'CANCELED'
}

export interface SaveFabricInput {
  color: string
  fabricId?: string | null
  fabricType?: string | null
  supplier?: string | null
  metersBought: number
  costPerMeter: number
}

export interface SaveCuttingInput {
  cutterIds?: string[]
  colors: { color: string; piecesCut: number; metersUsed: number; metersWasted: number }[]
}

export interface LogProgressInput {
  step: LoggedStep
  pieces: number
  workerIds?: string[]
  note?: string | null
  loggedAt?: string
}

export interface CostInput {
  step: CostStep
  label: string
  worker?: string | null
  pricePerPiece?: number
  fixedAmount?: number
}

export interface DeliveryInput {
  pieces: number
  deliveredAt?: string
  note?: string | null
}

// ── Weekly pay ─────────────────────────────────────────────────────────────────

export interface PayrollRow {
  tailorId: string
  name: string
  level: TailorLevel
  roles: string
  paymentType: PaymentType
  basePay: number
  piecesThisWeek: number
  advances: number
  toPay: number
  orders: { id: string; orderNumber: string }[]
}

export interface PayrollWeek {
  weekStart: string
  weekEnd: string
  currentWeekStart: string
  paid: { id: string; paidAt: string; total: number } | null
  rows: PayrollRow[]
  totals: { basePay: number; pieces: number; advances: number; toPay: number }
  advances: { id: string; tailorId: string; tailorName: string; amount: number; givenAt: string; note: string | null }[]
  levels: { level: TailorLevel; min: number | null; max: number | null; count: number }[]
  history: { id: string; weekStart: string; weekEnd: string; total: number; paidAt: string }[]
}
