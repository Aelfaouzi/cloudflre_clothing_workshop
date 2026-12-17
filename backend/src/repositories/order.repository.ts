import { and, asc, desc, eq, sql } from 'drizzle-orm'
import type { AppDb } from '../db'
import {
  orders,
  orderFabrics,
  orderProgress,
  orderProgressWorkers,
  orderCosts,
  orderTailors,
  orderDeliveries,
  tailors,
  type Order,
} from '../db/schema'
import { NotFoundError } from '../utils/errors'
import type { OrderDetailInput } from '../services/order-flow'

export class OrderRepository {
  constructor(private db: AppDb) {}

  async findByIdOrThrow(id: string, tenantId: string): Promise<Order> {
    const rows = await this.db
      .select()
      .from(orders)
      .where(and(eq(orders.id, id), eq(orders.tenantId, tenantId)))
      .limit(1)
    if (!rows[0]) throw new NotFoundError('Order')
    return rows[0]
  }

  /** Everything saved for one order, across all 8 steps. */
  async loadDetail(id: string, tenantId: string): Promise<OrderDetailInput> {
    const order = await this.findByIdOrThrow(id, tenantId)
    const [fabrics, progress, costs, tailorRows, deliveries, workers] = await Promise.all([
      this.db.select().from(orderFabrics).where(eq(orderFabrics.orderId, id)).orderBy(asc(orderFabrics.createdAt)),
      this.db.select().from(orderProgress).where(eq(orderProgress.orderId, id)).orderBy(desc(orderProgress.loggedAt), desc(orderProgress.createdAt)),
      this.db.select().from(orderCosts).where(eq(orderCosts.orderId, id)).orderBy(asc(orderCosts.createdAt)),
      this.db
        .select({ ot: orderTailors, tailor: tailors })
        .from(orderTailors)
        .innerJoin(tailors, eq(orderTailors.tailorId, tailors.id))
        .where(eq(orderTailors.orderId, id))
        .orderBy(asc(orderTailors.createdAt)),
      this.db.select().from(orderDeliveries).where(eq(orderDeliveries.orderId, id)).orderBy(desc(orderDeliveries.deliveredAt), desc(orderDeliveries.createdAt)),
      this.db
        .select({ progressId: orderProgressWorkers.progressId, employeeId: orderProgressWorkers.employeeId })
        .from(orderProgressWorkers)
        .innerJoin(orderProgress, eq(orderProgressWorkers.progressId, orderProgress.id))
        .where(eq(orderProgress.orderId, id)),
    ])
    return {
      order,
      fabrics,
      progress,
      costs,
      orderTailors: tailorRows.map((r) => ({ ...r.ot, tailor: r.tailor })),
      workers,
      deliveries,
    }
  }

  /**
   * Every order of the tenant with the rows needed to count pieces.
   * Child rows are fetched by joining on the tenant (not by a list of ids) to stay within D1's bound-parameter limit.
   */
  async loadAllForList(tenantId: string): Promise<OrderDetailInput[]> {
    const [orderRows, fabricRows, progressRows, deliveryRows] = await Promise.all([
      this.db.select().from(orders).where(eq(orders.tenantId, tenantId)).orderBy(desc(orders.createdAt)),
      this.db
        .select({ row: orderFabrics })
        .from(orderFabrics)
        .innerJoin(orders, eq(orderFabrics.orderId, orders.id))
        .where(eq(orders.tenantId, tenantId)),
      this.db
        .select({ row: orderProgress })
        .from(orderProgress)
        .innerJoin(orders, eq(orderProgress.orderId, orders.id))
        .where(eq(orders.tenantId, tenantId)),
      this.db
        .select({ row: orderDeliveries })
        .from(orderDeliveries)
        .innerJoin(orders, eq(orderDeliveries.orderId, orders.id))
        .where(eq(orders.tenantId, tenantId)),
    ])

    const group = <T extends { orderId: string }>(rows: { row: T }[]) => {
      const map = new Map<string, T[]>()
      for (const { row } of rows) {
        const list = map.get(row.orderId) ?? []
        list.push(row)
        map.set(row.orderId, list)
      }
      return map
    }
    const fabricsBy = group(fabricRows)
    const progressBy = group(progressRows)
    const deliveriesBy = group(deliveryRows)

    return orderRows.map((order) => ({
      order,
      fabrics: fabricsBy.get(order.id) ?? [],
      progress: progressBy.get(order.id) ?? [],
      costs: [],
      orderTailors: [],
      workers: [],
      deliveries: deliveriesBy.get(order.id) ?? [],
    }))
  }

  /** Next ORD-YYYY-NNN for the tenant. */
  async nextOrderNumber(tenantId: string): Promise<string> {
    const year = new Date().getUTCFullYear()
    const prefix = `ORD-${year}-`
    const rows = await this.db
      .select({ max: sql<number | null>`MAX(CAST(substr(${orders.orderNumber}, ${prefix.length + 1}) AS INTEGER))` })
      .from(orders)
      .where(and(eq(orders.tenantId, tenantId), sql`${orders.orderNumber} LIKE ${prefix + '%'}`))
    const next = (rows[0]?.max ?? 0) + 1
    return `${prefix}${String(next).padStart(3, '0')}`
  }
}
