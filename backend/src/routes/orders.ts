import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { createDb } from '../db'
import { OrderRepository } from '../repositories/order.repository'
import { TailorRepository } from '../repositories/tailor.repository'
import { FabricRepository } from '../repositories/fabric.repository'
import { OrderService } from '../services/order.service'
import {
  addOrderTailorSchema,
  costSchema,
  createOrderSchema,
  deliverySchema,
  logProgressSchema,
  saveCuttingSchema,
  saveFabricsSchema,
  updateCostSchema,
  updateOrderSchema,
  updateOrderTailorSchema,
} from '../validators/order.validator'
import { created, noContent, ok } from '../utils/response'
import type { AppContext } from '../types'

const ordersRoute = new Hono<AppContext>()

function service(c: { env: AppContext['Bindings'] }) {
  const db = createDb(c.env.DB)
  return new OrderService(db, new OrderRepository(db), new TailorRepository(db), new FabricRepository(db))
}

ordersRoute.get('/', async (c) => ok(c, await service(c).list(c.get('tenantId'))))

ordersRoute.post('/', zValidator('json', createOrderSchema), async (c) =>
  created(c, await service(c).create(c.get('tenantId'), c.req.valid('json'))),
)

ordersRoute.get('/:id', async (c) => ok(c, await service(c).getDetail(c.req.param('id'), c.get('tenantId'))))

ordersRoute.patch('/:id', zValidator('json', updateOrderSchema), async (c) =>
  ok(c, await service(c).update(c.req.param('id'), c.get('tenantId'), c.req.valid('json'))),
)

ordersRoute.delete('/:id', async (c) => {
  await service(c).delete(c.req.param('id'), c.get('tenantId'))
  return noContent(c)
})

// Step 1 — fabric per color
ordersRoute.put('/:id/fabrics', zValidator('json', saveFabricsSchema), async (c) =>
  ok(c, await service(c).saveFabrics(c.req.param('id'), c.get('tenantId'), c.req.valid('json'))),
)

// Step 3 — cutting per color
ordersRoute.put('/:id/cutting', zValidator('json', saveCuttingSchema), async (c) =>
  ok(c, await service(c).saveCutting(c.req.param('id'), c.get('tenantId'), c.req.valid('json'))),
)

// Steps 4–7 — pieces logged in batches
ordersRoute.post('/:id/progress', zValidator('json', logProgressSchema), async (c) =>
  ok(c, await service(c).logProgress(c.req.param('id'), c.get('tenantId'), c.req.valid('json'))),
)
ordersRoute.delete('/:id/progress/:logId', async (c) =>
  ok(c, await service(c).deleteProgress(c.req.param('id'), c.get('tenantId'), c.req.param('logId'))),
)

// Outside work & supplies
ordersRoute.post('/:id/costs', zValidator('json', costSchema), async (c) =>
  ok(c, await service(c).addCost(c.req.param('id'), c.get('tenantId'), c.req.valid('json'))),
)
ordersRoute.patch('/:id/costs/:costId', zValidator('json', updateCostSchema), async (c) =>
  ok(c, await service(c).updateCost(c.req.param('id'), c.get('tenantId'), c.req.param('costId'), c.req.valid('json'))),
)
ordersRoute.delete('/:id/costs/:costId', async (c) =>
  ok(c, await service(c).deleteCost(c.req.param('id'), c.get('tenantId'), c.req.param('costId'))),
)

// Step 6 — tailors on the order
ordersRoute.post('/:id/tailors', zValidator('json', addOrderTailorSchema), async (c) =>
  ok(c, await service(c).addTailor(c.req.param('id'), c.get('tenantId'), c.req.valid('json'))),
)
ordersRoute.patch('/:id/tailors/:otId', zValidator('json', updateOrderTailorSchema), async (c) =>
  ok(
    c,
    await service(c).updateTailorDays(c.req.param('id'), c.get('tenantId'), c.req.param('otId'), c.req.valid('json').daysWorked),
  ),
)
ordersRoute.delete('/:id/tailors/:otId', async (c) =>
  ok(c, await service(c).removeTailor(c.req.param('id'), c.get('tenantId'), c.req.param('otId'))),
)

// Step 8 — deliveries
ordersRoute.post('/:id/deliveries', zValidator('json', deliverySchema), async (c) =>
  ok(c, await service(c).addDelivery(c.req.param('id'), c.get('tenantId'), c.req.valid('json'))),
)
ordersRoute.delete('/:id/deliveries/:deliveryId', async (c) =>
  ok(c, await service(c).deleteDelivery(c.req.param('id'), c.get('tenantId'), c.req.param('deliveryId'))),
)

export default ordersRoute
