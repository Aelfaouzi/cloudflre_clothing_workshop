import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Trash2, UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useOrderAction } from '@/hooks/useOrders'
import { ordersApi } from '@/lib/api'
import { fmtNum, parseNum } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { OrderDetail, OrderTailor, Tailor } from '@/types'
import { NumberField, SaveError, tableCls } from './parts'
import { LevelPill } from '@/components/tailors/LevelPill'

/** Step 6: who sews the order, how many days they spent on it, and what that costs the order. */
export default function SewingTailors({ order, tailors, readOnly }: { order: OrderDetail; tailors: Tailor[]; readOnly: boolean }) {
  const { t } = useTranslation('common')
  const action = useOrderAction(order.id)
  const [pick, setPick] = useState('')

  const costBy = new Map(order.summary.costs.tailors.map((c) => [c.tailorId, c]))
  const onOrder = new Set(order.tailors.map((ot) => ot.tailorId))
  const available = tailors.filter((tl) => !onOrder.has(tl.id))
  const totalDays = order.tailors.reduce((s, ot) => s + ot.daysWorked, 0)
  const totalPieces = order.tailors.reduce((s, ot) => s + (costBy.get(ot.tailorId)?.pieces ?? 0), 0)

  const add = async () => {
    try {
      await action.mutateAsync(() => ordersApi.addTailor(order.id, pick))
      setPick('')
    } catch {
      /* shown below */
    }
  }

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-extrabold">{t('sewing.tailors')}</h3>
      <div className={tableCls.wrap}>
        <table className={cn(tableCls.table, 'min-w-[720px]')}>
          <thead>
            <tr>
              <th scope="col" className={tableCls.th}>{t('sewing.tailor')}</th>
              <th scope="col" className={tableCls.th}>{t('sewing.level')}</th>
              <th scope="col" className={cn(tableCls.th, 'text-end')}>{t('sewing.rate')}</th>
              <th scope="col" className={cn(tableCls.th, 'w-28 text-end')}>{t('sewing.days')}</th>
              <th scope="col" className={cn(tableCls.th, 'text-end')}>{t('sewing.pieces')}</th>
              <th scope="col" className={cn(tableCls.th, 'text-end')}>{t('sewing.cost')}</th>
              <th scope="col" className={cn(tableCls.th, 'w-14')}><span className="sr-only">{t('common.actions')}</span></th>
            </tr>
          </thead>
          <tbody>
            {order.tailors.map((ot) => (
              <TailorRow
                key={ot.id}
                ot={ot}
                pieces={costBy.get(ot.tailorId)?.pieces ?? 0}
                cost={costBy.get(ot.tailorId)?.cost ?? 0}
                readOnly={readOnly}
                onDays={(days) => action.mutateAsync(() => ordersApi.updateTailorDays(order.id, ot.id, days))}
                onRemove={() => void action.mutateAsync(() => ordersApi.removeTailor(order.id, ot.id)).catch(() => undefined)}
              />
            ))}
            {order.tailors.length === 0 && (
              <tr>
                <td colSpan={7} className={cn(tableCls.td, 'text-muted-foreground')}>{t('sewing.noTailors')}</td>
              </tr>
            )}
          </tbody>
          {order.tailors.length > 0 && (
            <tfoot>
              <tr>
                <th scope="row" colSpan={3} className={cn(tableCls.tfoot, 'text-start')}>
                  {t('sewing.tailorsCount', { n: order.tailors.length })}
                </th>
                <td className={cn(tableCls.tfoot, 'text-end tabular')}>{fmtNum(totalDays, 1)}</td>
                <td className={cn(tableCls.tfoot, 'text-end tabular')}>{fmtNum(totalPieces)}</td>
                <td className={cn(tableCls.tfoot, 'text-end tabular')}>{fmtNum(order.summary.costs.sewing)} {t('common.mad')}</td>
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
            aria-label={t('sewing.chooseTailor')}
            className="h-11 min-w-[200px] rounded-lg border border-input bg-card px-3 text-base"
          >
            <option value="">{t('sewing.chooseTailor')}</option>
            {available.map((tl) => (
              <option key={tl.id} value={tl.id}>{tl.name}</option>
            ))}
          </select>
          <Button type="button" variant="outline" className="min-h-[44px] font-bold" onClick={() => void add()} disabled={!pick || action.isPending}>
            <UserPlus className="h-4 w-4" />
            {t('sewing.addTailor')}
          </Button>
        </div>
      )}
      <SaveError error={action.error} />
      <p className="text-xs leading-relaxed text-muted-foreground">{t('sewing.costRule')}</p>
    </div>
  )
}

function TailorRow({
  ot,
  pieces,
  cost,
  readOnly,
  onDays,
  onRemove,
}: {
  ot: OrderTailor
  pieces: number
  cost: number
  readOnly: boolean
  onDays: (days: number) => Promise<unknown>
  onRemove: () => void
}) {
  const { t } = useTranslation('common')
  const [days, setDays] = useState(ot.daysWorked ? String(ot.daysWorked) : '')
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle')

  // Save the days as soon as the box is left, so nothing typed is lost
  const commit = async () => {
    const value = parseNum(days)
    if (value === ot.daysWorked) return
    setState('saving')
    try {
      await onDays(value)
      setState('saved')
    } catch {
      setDays(ot.daysWorked ? String(ot.daysWorked) : '')
      setState('idle')
    }
  }

  return (
    <tr>
      <th scope="row" className={cn(tableCls.td, 'text-start font-bold')}>{ot.name}</th>
      <td className={tableCls.td}><LevelPill level={ot.level} /></td>
      <td className={cn(tableCls.td, 'text-end tabular')}>
        {ot.paymentType === 'per_week'
          ? t('sewing.perWeek', { amount: fmtNum(ot.payRatePerWeek) })
          : t('sewing.perPiece', { amount: fmtNum(ot.payRatePerPiece, 2) })}
      </td>
      <td className={tableCls.td}>
        <NumberField
          decimal
          value={days}
          disabled={readOnly || ot.paymentType !== 'per_week'}
          onChange={(e) => {
            setDays(e.target.value)
            setState('idle')
          }}
          onBlur={() => void commit()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          }}
          aria-label={`${t('sewing.days')} · ${ot.name}`}
          className={cn(state === 'saved' && 'border-ok')}
        />
      </td>
      <td className={cn(tableCls.td, 'text-end tabular')}>{fmtNum(pieces)}</td>
      <td className={cn(tableCls.td, 'text-end font-bold tabular')}>
        {state === 'saving' ? '…' : fmtNum(cost)}
      </td>
      <td className={tableCls.td}>
        {!readOnly && (
          <button
            type="button"
            onClick={onRemove}
            aria-label={`${t('sewing.remove')} · ${ot.name}`}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-danger-soft hover:text-danger"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </td>
    </tr>
  )
}
