import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { createDb } from '../db'
import { TailorRepository } from '../repositories/tailor.repository'
import { PayrollService } from '../services/payroll.service'
import { noContent, ok } from '../utils/response'
import type { AppContext } from '../types'

const payroll = new Hono<AppContext>()

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a YYYY-MM-DD date')

function service(c: { env: AppContext['Bindings'] }) {
  const db = createDb(c.env.DB)
  return new PayrollService(db, new TailorRepository(db))
}

// GET /payroll/week?date=YYYY-MM-DD — the Monday–Saturday week containing that date (default: this week)
payroll.get('/week', zValidator('query', z.object({ date: isoDate.optional() })), async (c) =>
  ok(c, await service(c).getWeek(c.get('tenantId'), c.req.valid('query').date)),
)

payroll.post('/week/pay', zValidator('json', z.object({ date: isoDate.optional() })), async (c) =>
  ok(c, await service(c).payWeek(c.get('tenantId'), c.req.valid('json').date)),
)

payroll.post(
  '/advances',
  zValidator(
    'json',
    z.object({
      tailorId: z.string().min(1),
      amount: z.number().positive().max(1_000_000),
      note: z.string().max(300).optional().nullable(),
      givenAt: isoDate.optional(),
    }),
  ),
  async (c) => ok(c, await service(c).giveAdvance(c.get('tenantId'), c.req.valid('json'))),
)

payroll.delete('/advances/:id', async (c) => {
  await service(c).deleteAdvance(c.get('tenantId'), c.req.param('id'))
  return noContent(c)
})

export default payroll
