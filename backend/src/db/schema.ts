import { sqliteTable, text, real, integer, uniqueIndex, index } from 'drizzle-orm/sqlite-core'
import { relations } from 'drizzle-orm'

export const designs = sqliteTable(
  'designs',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    name: text('name').notNull(),
    targetAudience: text('target_audience'),
    sizeConfigJson: text('size_config_json').default('{}'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => ({
    tenantIdx: index('idx_designs_tenant').on(t.tenantId),
  }),
)

export const tailors = sqliteTable(
  'tailors',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    name: text('name').notNull(),
    phone: text('phone'),
    paymentType: text('payment_type', { enum: ['per_piece', 'per_week'] }).default('per_piece'),
    level: text('level', { enum: ['junior', 'experienced', 'senior'] }).notNull().default('junior'),
    /** Comma list of stations the employee works at: CUTTING, EMBROIDERY, SEWING, IRONING, QC, PACKAGING */
    roles: text('roles').notNull().default('SEWING'),
    payRatePerPiece: real('pay_rate_per_piece').default(0),
    payRatePerWeek: real('pay_rate_per_week').default(0),
    isActive: integer('is_active', { mode: 'boolean' }).default(true),
    assignedJobsCount: integer('assigned_jobs_count').default(0),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => ({
    tenantIdx: index('idx_tailors_tenant').on(t.tenantId),
  }),
)

export const fabrics = sqliteTable(
  'fabrics',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    fabricCode: text('fabric_code').notNull(),
    type: text('type').notNull(),
    color: text('color'),
    supplier: text('supplier'),
    initialQty: real('initial_qty').notNull().default(0),
    currentQty: real('current_qty').notNull().default(0),
    reservedQty: real('reserved_qty').notNull().default(0),
    costPerMeter: real('cost_per_meter').default(0),
    isClientOwned: integer('is_client_owned', { mode: 'boolean' }).default(false),
    clientId: text('client_id'),
    lowStockThreshold: real('low_stock_threshold').default(5),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => ({
    tenantIdx: index('idx_fabrics_tenant').on(t.tenantId),
    codeUniqueIdx: uniqueIndex('idx_fabrics_code_tenant').on(t.tenantId, t.fabricCode),
  }),
)

export const jobOrders = sqliteTable(
  'job_orders',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    jobNumber: text('job_number').notNull(),
    designId: text('design_id').references(() => designs.id),
    status: text('status', {
      enum: ['DRAFT', 'CUTTING', 'SEWING', 'READY', 'DISPATCHED', 'CANCELED'],
    })
      .notNull()
      .default('DRAFT'),
    tailorId: text('tailor_id').references(() => tailors.id),
    priority: text('priority', { enum: ['LOW', 'NORMAL', 'HIGH', 'URGENT'] }).default('NORMAL'),
    piecesExpected: integer('pieces_expected').default(0),
    piecesCompleted: integer('pieces_completed').default(0),
    dueDate: text('due_date'),
    assignedAt: text('assigned_at'),
    completedAt: text('completed_at'),
    notes: text('notes'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => ({
    tenantIdx: index('idx_job_orders_tenant').on(t.tenantId),
    statusIdx: index('idx_job_orders_status').on(t.status),
    tailorIdx: index('idx_job_orders_tailor').on(t.tailorId),
  }),
)

export const jobFabricLinks = sqliteTable(
  'job_fabric_links',
  {
    id: text('id').primaryKey(),
    jobId: text('job_id')
      .notNull()
      .references(() => jobOrders.id, { onDelete: 'cascade' }),
    fabricId: text('fabric_id')
      .notNull()
      .references(() => fabrics.id),
    metersReserved: real('meters_reserved').default(0),
    metersUsed: real('meters_used').default(0),
    metersWasted: real('meters_wasted').default(0),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => ({
    jobIdx: index('idx_job_fabric_links_job').on(t.jobId),
    fabricIdx: index('idx_job_fabric_links_fabric').on(t.fabricId),
  }),
)

// ── Store orders: 8-step production flow ───────────────────────────────────────

export const orders = sqliteTable('orders', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  orderNumber: text('order_number').notNull(),
  storeName: text('store_name').notNull(),
  modelType: text('model_type').notNull(),
  designName: text('design_name').notNull(),
  dueDate: text('due_date'),
  metersPerPiece: real('meters_per_piece').notNull().default(0),
  linesJson: text('lines_json').notNull().default('[]'),
  skippedSteps: text('skipped_steps').notNull().default(''),
  cutterName: text('cutter_name'),
  /** Comma list of employee ids who cut the order */
  cutterIds: text('cutter_ids').notNull().default(''),
  status: text('status', { enum: ['ACTIVE', 'COMPLETED', 'CANCELED'] }).notNull().default('ACTIVE'),
  notes: text('notes'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const orderFabrics = sqliteTable('order_fabrics', {
  id: text('id').primaryKey(),
  orderId: text('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  color: text('color').notNull(),
  fabricId: text('fabric_id').references(() => fabrics.id, { onDelete: 'set null' }),
  fabricType: text('fabric_type'),
  supplier: text('supplier'),
  metersBought: real('meters_bought').notNull().default(0),
  costPerMeter: real('cost_per_meter').notNull().default(0),
  piecesCut: integer('pieces_cut').notNull().default(0),
  metersUsed: real('meters_used').notNull().default(0),
  metersWasted: real('meters_wasted').notNull().default(0),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const orderProgress = sqliteTable('order_progress', {
  id: text('id').primaryKey(),
  orderId: text('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  step: text('step', { enum: ['BRODERIE', 'SFIFA', 'SEWING', 'IRONING', 'QC', 'PACKAGING'] }).notNull(),
  pieces: integer('pieces').notNull(),
  note: text('note'),
  loggedAt: text('logged_at').notNull(),
  createdAt: text('created_at').notNull(),
})

/** Who worked on a batch. The team shares the batch: there is no quantity per person. */
export const orderProgressWorkers = sqliteTable('order_progress_workers', {
  progressId: text('progress_id').notNull().references(() => orderProgress.id, { onDelete: 'cascade' }),
  employeeId: text('employee_id').notNull().references(() => tailors.id),
})

export const orderCosts = sqliteTable('order_costs', {
  id: text('id').primaryKey(),
  orderId: text('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  step: text('step', { enum: ['CUTTING', 'BRODERIE', 'SFIFA', 'SEWING', 'IRONING', 'QC', 'PACKAGING', 'OTHER'] }).notNull(),
  label: text('label').notNull(),
  worker: text('worker'),
  pricePerPiece: real('price_per_piece').notNull().default(0),
  fixedAmount: real('fixed_amount').notNull().default(0),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const orderTailors = sqliteTable('order_tailors', {
  id: text('id').primaryKey(),
  orderId: text('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  tailorId: text('tailor_id').notNull().references(() => tailors.id),
  daysWorked: real('days_worked').notNull().default(0),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const orderDeliveries = sqliteTable('order_deliveries', {
  id: text('id').primaryKey(),
  orderId: text('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  deliveryNumber: text('delivery_number').notNull(),
  pieces: integer('pieces').notNull(),
  deliveredAt: text('delivered_at').notNull(),
  note: text('note'),
  createdAt: text('created_at').notNull(),
})

export const tailorAdvances = sqliteTable('tailor_advances', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  tailorId: text('tailor_id').notNull().references(() => tailors.id, { onDelete: 'cascade' }),
  amount: real('amount').notNull(),
  givenAt: text('given_at').notNull(),
  note: text('note'),
  payrollRunId: text('payroll_run_id'),
  createdAt: text('created_at').notNull(),
})

export const payrollRuns = sqliteTable('payroll_runs', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  weekStart: text('week_start').notNull(),
  weekEnd: text('week_end').notNull(),
  total: real('total').notNull(),
  paidAt: text('paid_at').notNull(),
  createdAt: text('created_at').notNull(),
})

export const payrollItems = sqliteTable('payroll_items', {
  id: text('id').primaryKey(),
  runId: text('run_id').notNull().references(() => payrollRuns.id, { onDelete: 'cascade' }),
  tailorId: text('tailor_id').notNull(),
  tailorName: text('tailor_name').notNull(),
  level: text('level').notNull(),
  basePay: real('base_pay').notNull(),
  advances: real('advances').notNull().default(0),
  paid: real('paid').notNull(),
})

// Relations
export const fabricsRelations = relations(fabrics, ({ many }) => ({
  jobLinks: many(jobFabricLinks),
}))

export const tailorsRelations = relations(tailors, ({ many }) => ({
  jobs: many(jobOrders),
}))

export const designsRelations = relations(designs, ({ many }) => ({
  jobs: many(jobOrders),
}))

export const jobOrdersRelations = relations(jobOrders, ({ one, many }) => ({
  tailor: one(tailors, { fields: [jobOrders.tailorId], references: [tailors.id] }),
  design: one(designs, { fields: [jobOrders.designId], references: [designs.id] }),
  fabricLinks: many(jobFabricLinks),
}))

export const jobFabricLinksRelations = relations(jobFabricLinks, ({ one }) => ({
  job: one(jobOrders, { fields: [jobFabricLinks.jobId], references: [jobOrders.id] }),
  fabric: one(fabrics, { fields: [jobFabricLinks.fabricId], references: [fabrics.id] }),
}))

export type Fabric = typeof fabrics.$inferSelect
export type NewFabric = typeof fabrics.$inferInsert
export type Tailor = typeof tailors.$inferSelect
export type NewTailor = typeof tailors.$inferInsert
export type Design = typeof designs.$inferSelect
export type NewDesign = typeof designs.$inferInsert
export type JobOrder = typeof jobOrders.$inferSelect
export type NewJobOrder = typeof jobOrders.$inferInsert
export type JobFabricLink = typeof jobFabricLinks.$inferSelect
export type NewJobFabricLink = typeof jobFabricLinks.$inferInsert
export type Order = typeof orders.$inferSelect
export type OrderFabric = typeof orderFabrics.$inferSelect
export type OrderProgress = typeof orderProgress.$inferSelect
export type OrderCost = typeof orderCosts.$inferSelect
export type OrderTailor = typeof orderTailors.$inferSelect
export type OrderDelivery = typeof orderDeliveries.$inferSelect
export type TailorAdvance = typeof tailorAdvances.$inferSelect
export type PayrollRun = typeof payrollRuns.$inferSelect
export type PayrollItem = typeof payrollItems.$inferSelect
