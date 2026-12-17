import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Trash2, Truck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useOrderAction } from '@/hooks/useOrders'
import { ordersApi } from '@/lib/api'
import { fmtDay, fmtNum, parseNum, todayISO } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { OrderDetail, StepState } from '@/types'
import { FieldLabel, NumberField, SaveError, StepCard, TextField, tableCls } from './parts'

export default function DeliveryStep({ order, step, readOnly }: { order: OrderDetail; step: StepState; readOnly: boolean }) {
  const { t } = useTranslation('common')
  const action = useOrderAction(order.id)
  const [pieces, setPieces] = useState('')
  const [date, setDate] = useState(todayISO())
  const [note, setNote] = useState('')

  const { readyNow, stillToMake, counts } = order.summary
  const n = Math.round(parseNum(pieces))

  const deliver = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await action.mutateAsync(() => ordersApi.addDelivery(order.id, { pieces: n, deliveredAt: date, note: note.trim() || null }))
      setPieces('')
      setNote('')
    } catch {
      /* shown below */
    }
  }

  return (
    <StepCard step="DELIVERY" number={step.number} status={step.status}>
      <dl className="grid grid-cols-3 gap-3">
        <div className="rounded-lg bg-ok-soft px-3 py-2.5 text-ok">
          <dt className="text-xs font-bold">{t('delivery.readyNow')}</dt>
          <dd className="text-2xl font-extrabold tabular">{fmtNum(readyNow)}</dd>
        </div>
        <div className="rounded-lg border bg-muted px-3 py-2.5">
          <dt className="text-xs font-bold text-muted-foreground">{t('delivery.delivered')}</dt>
          <dd className="text-2xl font-extrabold tabular">{fmtNum(counts.DELIVERY)}</dd>
        </div>
        <div className="rounded-lg border bg-muted px-3 py-2.5">
          <dt className="text-xs font-bold text-muted-foreground">{t('delivery.stillToMake')}</dt>
          <dd className="text-2xl font-extrabold tabular">{fmtNum(stillToMake)}</dd>
        </div>
      </dl>

      {!readOnly && readyNow > 0 && (
        <form onSubmit={deliver} className="flex flex-wrap items-end gap-3 rounded-xl bg-muted p-3">
          <div className="w-28 space-y-1.5">
            <FieldLabel htmlFor="dlv-pieces">{t('order.pieces')}</FieldLabel>
            <NumberField id="dlv-pieces" value={pieces} onChange={(e) => setPieces(e.target.value)} invalid={n > readyNow} placeholder={String(readyNow)} />
          </div>
          <div className="w-40 space-y-1.5">
            <FieldLabel htmlFor="dlv-date">{t('order.date')}</FieldLabel>
            <TextField id="dlv-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <div className="min-w-[200px] flex-1 space-y-1.5">
            <FieldLabel htmlFor="dlv-note">{t('delivery.what')}</FieldLabel>
            <TextField id="dlv-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('delivery.whatPlaceholder')} />
          </div>
          <Button type="submit" className="min-h-[44px] px-5 font-bold" disabled={action.isPending || n <= 0 || n > readyNow}>
            <Truck className="h-4 w-4" />
            {action.isPending ? t('common.saving') : t('delivery.deliver')}
          </Button>
        </form>
      )}
      <SaveError error={action.error} />

      <div className={tableCls.wrap}>
        <table className={cn(tableCls.table, 'min-w-[520px]')}>
          <thead>
            <tr>
              <th scope="col" className={tableCls.th}>{t('delivery.number')}</th>
              <th scope="col" className={tableCls.th}>{t('order.date')}</th>
              <th scope="col" className={tableCls.th}>{t('delivery.what')}</th>
              <th scope="col" className={cn(tableCls.th, 'text-end')}>{t('order.pieces')}</th>
              <th scope="col" className={cn(tableCls.th, 'w-14')}><span className="sr-only">{t('common.actions')}</span></th>
            </tr>
          </thead>
          <tbody>
            {order.deliveries.map((d) => (
              <tr key={d.id}>
                <th scope="row" className={cn(tableCls.td, 'text-start font-mono text-xs font-semibold')}>{d.deliveryNumber}</th>
                <td className={tableCls.td}>{fmtDay(d.deliveredAt)}</td>
                <td className={cn(tableCls.td, !d.note && 'text-muted-foreground')}>{d.note || '—'}</td>
                <td className={cn(tableCls.td, 'text-end font-bold tabular')}>{fmtNum(d.pieces)}</td>
                <td className={tableCls.td}>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => void action.mutateAsync(() => ordersApi.deleteDelivery(order.id, d.id)).catch(() => undefined)}
                      aria-label={`${t('common.delete')} · ${d.deliveryNumber}`}
                      className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-danger-soft hover:text-danger"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {order.deliveries.length === 0 && (
              <tr>
                <td colSpan={5} className={cn(tableCls.td, 'text-muted-foreground')}>{t('delivery.none')}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </StepCard>
  )
}
