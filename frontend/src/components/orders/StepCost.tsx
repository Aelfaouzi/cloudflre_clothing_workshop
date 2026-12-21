import { useTranslation } from 'react-i18next'
import { fmtNum } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { OrderDetail, WorkStep } from '@/types'
import CostTable from './CostTable'
import { Num, tableCls } from './parts'

/**
 * What a step costs so far: the workers on it and any extra costs added to it (supplies, outside work).
 * A weekly-paid worker costs their weekly amount; a per-piece worker costs pieces worked × price per piece.
 */
export default function StepCost({ order, step, readOnly }: { order: OrderDetail; step: WorkStep; readOnly: boolean }) {
  const { t } = useTranslation('common')
  const cost = order.summary.costs.byStep[step]
  const member = new Map(order.team.map((m) => [m.employeeId, m]))

  return (
    <section id={`cost-${step}`} aria-labelledby={`cost-${step}-h`} className="scroll-mt-4 space-y-3 rounded-xl border p-3 md:p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={`cost-${step}-h`} className="text-base font-extrabold">{t('stepCost.title')}</h3>
        <p className="text-xl font-extrabold">
          <Num>{fmtNum(cost.total)}</Num> <span className="text-sm font-bold text-muted-foreground">{t('common.mad')}</span>
        </p>
      </div>

      <div className="space-y-2">
        <h4 className="text-sm font-bold">
          {t('stepCost.labour')} · <Num>{fmtNum(cost.labour)}</Num>
        </h4>
        {cost.workers.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('stepCost.noWorkers')}</p>
        ) : (
          <div className={tableCls.wrap}>
            <table className={cn(tableCls.table, 'min-w-[480px]')}>
              <thead>
                <tr>
                  <th scope="col" className={tableCls.th}>{t('team.employee')}</th>
                  <th scope="col" className={cn(tableCls.th, 'text-end')}>{t('sewing.rate')}</th>
                  <th scope="col" className={cn(tableCls.th, 'text-end')} title={t('team.shareHint')}>{t('stepCost.pieces')}</th>
                  <th scope="col" className={cn(tableCls.th, 'text-end')}>{t('sewing.cost')}</th>
                </tr>
              </thead>
              <tbody>
                {cost.workers.map((w) => {
                  const m = member.get(w.employeeId)
                  const weekly = m?.paymentType === 'per_week'
                  return (
                    <tr key={w.employeeId}>
                      <th scope="row" className={cn(tableCls.td, 'text-start font-bold')}>{m?.name ?? '?'}</th>
                      <td className={cn(tableCls.td, 'text-end tabular text-muted-foreground')}>
                        {m
                          ? m.paymentType === 'per_week'
                            ? t('sewing.perWeek', { amount: fmtNum(m.payRatePerWeek) })
                            : t('sewing.perPiece', { amount: fmtNum(m.payRatePerPiece, 2) })
                          : '—'}
                      </td>
                      <td className={cn(tableCls.td, 'text-end tabular')}>{fmtNum(w.share, 1)}</td>
                      <td className={cn(tableCls.td, 'text-end')}>
                        <div className="font-bold tabular">{fmtNum(w.cost)}</div>
                        <div className="text-xs text-muted-foreground">
                          {weekly ? (
                            t('stepCost.weekly')
                          ) : (
                            <Num>
                              {fmtNum(w.share, 1)} × {fmtNum(m?.payRatePerPiece ?? 0, 2)}
                            </Num>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <CostTable order={order} step={step} readOnly={readOnly} />
    </section>
  )
}
