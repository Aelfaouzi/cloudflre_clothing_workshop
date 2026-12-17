import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Trash2, UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useOrderAction } from '@/hooks/useOrders'
import { ordersApi } from '@/lib/api'
import { fmtNum, parseNum } from '@/lib/format'
import { cn } from '@/lib/utils'
import { rolesOf, type OrderDetail, type TeamMember, type Tailor } from '@/types'
import { NumberField, SaveError, tableCls } from './parts'
import { LevelPill, RolePill } from '@/components/tailors/LevelPill'

/**
 * Everyone who has worked on the order, at any station: days spent on it, their share of the
 * team batches, and what that costs the order. People join automatically when they're on a batch.
 */
export default function TeamOnOrder({ order, employees, readOnly }: { order: OrderDetail; employees: Tailor[]; readOnly: boolean }) {
  const { t } = useTranslation('common')
  const action = useOrderAction(order.id)
  const [pick, setPick] = useState('')

  const costBy = new Map(order.summary.costs.team.map((c) => [c.employeeId, c]))
  const onOrder = new Set(order.team.map((m) => m.employeeId))
  const available = employees.filter((e) => !onOrder.has(e.id))
  const totalDays = order.team.reduce((s, m) => s + m.daysWorked, 0)

  const add = async () => {
    try {
      await action.mutateAsync(() => ordersApi.addTeamMember(order.id, pick))
      setPick('')
    } catch {
      /* shown below */
    }
  }

  return (
    <section aria-labelledby="team-h" className="space-y-3 rounded-xl border bg-card p-4 md:p-5">
      <div>
        <h2 id="team-h" className="text-lg font-extrabold">{t('team.onOrder')}</h2>
        <p className="text-sm text-muted-foreground">{t('team.onOrderHint')}</p>
      </div>
      <div className={tableCls.wrap}>
        <table className={cn(tableCls.table, 'min-w-[820px]')}>
          <thead>
            <tr>
              <th scope="col" className={tableCls.th}>{t('team.employee')}</th>
              <th scope="col" className={tableCls.th}>{t('team.stations')}</th>
              <th scope="col" className={cn(tableCls.th, 'text-end')}>{t('sewing.rate')}</th>
              <th scope="col" className={cn(tableCls.th, 'w-28 text-end')}>{t('sewing.days')}</th>
              <th scope="col" className={cn(tableCls.th, 'text-end')}>{t('team.batches')}</th>
              <th scope="col" className={cn(tableCls.th, 'text-end')} title={t('team.shareHint')}>{t('team.share')}</th>
              <th scope="col" className={cn(tableCls.th, 'text-end')}>{t('sewing.cost')}</th>
              <th scope="col" className={cn(tableCls.th, 'w-14')}><span className="sr-only">{t('common.actions')}</span></th>
            </tr>
          </thead>
          <tbody>
            {order.team.map((m) => (
              <MemberRow
                key={m.id}
                m={m}
                batches={costBy.get(m.employeeId)?.batches ?? 0}
                share={costBy.get(m.employeeId)?.pieces ?? 0}
                cost={costBy.get(m.employeeId)?.cost ?? 0}
                readOnly={readOnly}
                onDays={(days) => action.mutateAsync(() => ordersApi.updateTeamDays(order.id, m.id, days))}
                onRemove={() => void action.mutateAsync(() => ordersApi.removeTeamMember(order.id, m.id)).catch(() => undefined)}
              />
            ))}
            {order.team.length === 0 && (
              <tr>
                <td colSpan={8} className={cn(tableCls.td, 'text-muted-foreground')}>{t('team.none')}</td>
              </tr>
            )}
          </tbody>
          {order.team.length > 0 && (
            <tfoot>
              <tr>
                <th scope="row" colSpan={3} className={cn(tableCls.tfoot, 'text-start')}>
                  {t('team.count', { n: order.team.length })}
                </th>
                <td className={cn(tableCls.tfoot, 'text-end tabular')}>{fmtNum(totalDays, 1)}</td>
                <td className={tableCls.tfoot} colSpan={2} />
                <td className={cn(tableCls.tfoot, 'text-end tabular')}>{fmtNum(order.summary.costs.labour)} {t('common.mad')}</td>
                <td className={tableCls.tfoot} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {!readOnly && available.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={pick}
            onChange={(e) => setPick(e.target.value)}
            aria-label={t('team.choose')}
            className="h-11 min-w-[200px] rounded-lg border border-input bg-card px-3 text-base"
          >
            <option value="">{t('team.choose')}</option>
            {available.map((e) => (
              <option key={e.id} value={e.id}>{e.name}</option>
            ))}
          </select>
          <Button type="button" variant="outline" className="min-h-[44px] font-bold" onClick={() => void add()} disabled={!pick || action.isPending}>
            <UserPlus className="h-4 w-4" />
            {t('team.add')}
          </Button>
        </div>
      )}
      <SaveError error={action.error} />
      <p className="text-xs leading-relaxed text-muted-foreground">{t('team.costRule')}</p>
    </section>
  )
}

function MemberRow({
  m,
  batches,
  share,
  cost,
  readOnly,
  onDays,
  onRemove,
}: {
  m: TeamMember
  batches: number
  share: number
  cost: number
  readOnly: boolean
  onDays: (days: number) => Promise<unknown>
  onRemove: () => void
}) {
  const { t } = useTranslation('common')
  const [days, setDays] = useState(m.daysWorked ? String(m.daysWorked) : '')
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle')

  // Save the days as soon as the box is left, so nothing typed is lost
  const commit = async () => {
    const value = parseNum(days)
    if (value === m.daysWorked) return
    setState('saving')
    try {
      await onDays(value)
      setState('saved')
    } catch {
      setDays(m.daysWorked ? String(m.daysWorked) : '')
      setState('idle')
    }
  }

  return (
    <tr>
      <th scope="row" className={cn(tableCls.td, 'text-start')}>
        <div className="font-bold">{m.name}</div>
        <LevelPill level={m.level} />
      </th>
      <td className={tableCls.td}>
        <div className="flex flex-wrap gap-1">
          {rolesOf(m).map((r) => (
            <RolePill key={r} role={r} />
          ))}
        </div>
      </td>
      <td className={cn(tableCls.td, 'text-end tabular')}>
        {m.paymentType === 'per_week'
          ? t('sewing.perWeek', { amount: fmtNum(m.payRatePerWeek) })
          : t('sewing.perPiece', { amount: fmtNum(m.payRatePerPiece, 2) })}
      </td>
      <td className={tableCls.td}>
        <NumberField
          decimal
          value={days}
          disabled={readOnly || m.paymentType !== 'per_week'}
          onChange={(e) => {
            setDays(e.target.value)
            setState('idle')
          }}
          onBlur={() => void commit()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          }}
          aria-label={`${t('sewing.days')} · ${m.name}`}
          className={cn(state === 'saved' && 'border-ok')}
        />
      </td>
      <td className={cn(tableCls.td, 'text-end tabular')}>{fmtNum(batches)}</td>
      <td className={cn(tableCls.td, 'text-end tabular')}>{fmtNum(share, 1)}</td>
      <td className={cn(tableCls.td, 'text-end font-bold tabular')}>
        {state === 'saving' ? '…' : fmtNum(cost)}
      </td>
      <td className={tableCls.td}>
        {!readOnly && (
          <button
            type="button"
            onClick={onRemove}
            aria-label={`${t('sewing.remove')} · ${m.name}`}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-danger-soft hover:text-danger"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </td>
    </tr>
  )
}
