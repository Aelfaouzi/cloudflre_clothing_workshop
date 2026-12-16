import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useOrderAction } from '@/hooks/useOrders'
import { ordersApi } from '@/lib/api'
import { fmtNum, parseNum } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { CostStep, OrderCost, OrderDetail } from '@/types'
import { NumberField, SaveError, TextField, tableCls } from './parts'

interface Draft {
  label: string
  worker: string
  pricePerPiece: string
  fixedAmount: string
}

const blank: Draft = { label: '', worker: '', pricePerPiece: '', fixedAmount: '' }
const draftOf = (c: OrderCost): Draft => ({
  label: c.label,
  worker: c.worker ?? '',
  pricePerPiece: c.pricePerPiece ? String(c.pricePerPiece) : '',
  fixedAmount: c.fixedAmount ? String(c.fixedAmount) : '',
})

/** Outside work and supplies paid for one step (or "OTHER" for thread, zips, labels…). */
export default function CostTable({ order, step, readOnly }: { order: OrderDetail; step: CostStep; readOnly: boolean }) {
  const { t } = useTranslation('common')
  const action = useOrderAction(order.id)
  const [adding, setAdding] = useState<Draft | null>(null)
  const [editing, setEditing] = useState<{ id: string; draft: Draft } | null>(null)

  const costs = order.costs.filter((c) => c.step === step)
  const soFar = new Map(order.summary.costs.lines.map((l) => [l.id, l.soFar]))
  const total = costs.reduce((s, c) => s + (soFar.get(c.id) ?? 0), 0)

  const toInput = (d: Draft) => ({
    step,
    label: d.label.trim(),
    worker: d.worker.trim() || null,
    pricePerPiece: parseNum(d.pricePerPiece),
    fixedAmount: parseNum(d.fixedAmount),
  })

  const run = async (save: () => Promise<OrderDetail>, after: () => void) => {
    try {
      await action.mutateAsync(save)
      after()
    } catch {
      /* shown below */
    }
  }

  const renderInputs = (d: Draft, set: (d: Draft) => void, onSave: () => void, onCancel: () => void) => (
    <tr>
      <td className={tableCls.td}>
        <TextField
          value={d.label}
          onChange={(e) => set({ ...d, label: e.target.value })}
          placeholder={t(`costs.placeholder.${step}`)}
          aria-label={t('costs.work')}
          className="text-sm"
          autoFocus
        />
      </td>
      <td className={tableCls.td}>
        <TextField value={d.worker} onChange={(e) => set({ ...d, worker: e.target.value })} aria-label={t('costs.worker')} className="text-sm" />
      </td>
      <td className={tableCls.td}>
        <NumberField decimal value={d.pricePerPiece} onChange={(e) => set({ ...d, pricePerPiece: e.target.value })} aria-label={t('costs.pricePerPiece')} />
      </td>
      <td className={tableCls.td}>
        <NumberField decimal value={d.fixedAmount} onChange={(e) => set({ ...d, fixedAmount: e.target.value })} aria-label={t('costs.fixed')} />
      </td>
      <td className={tableCls.td} colSpan={2}>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" className="min-h-[44px]" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
          <Button type="button" className="min-h-[44px]" onClick={onSave} disabled={!d.label.trim() || action.isPending}>
            {action.isPending ? t('common.saving') : t('common.save')}
          </Button>
        </div>
      </td>
    </tr>
  )

  if (readOnly && costs.length === 0) return null

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-extrabold">{t(step === 'OTHER' ? 'costs.otherTitle' : 'costs.title')}</h3>
      <div className={tableCls.wrap}>
        <table className={cn(tableCls.table, 'min-w-[680px]')}>
          <thead>
            <tr>
              <th scope="col" className={tableCls.th}>{t('costs.work')}</th>
              <th scope="col" className={tableCls.th}>{t('costs.worker')}</th>
              <th scope="col" className={cn(tableCls.th, 'w-28 text-end')}>{t('costs.pricePerPiece')}</th>
              <th scope="col" className={cn(tableCls.th, 'w-28 text-end')}>{t('costs.fixed')}</th>
              <th scope="col" className={cn(tableCls.th, 'text-end')}>{t('costs.soFar')}</th>
              <th scope="col" className={cn(tableCls.th, 'w-24')}><span className="sr-only">{t('common.actions')}</span></th>
            </tr>
          </thead>
          <tbody>
            {costs.map((c) =>
              editing?.id === c.id ? (
                <Fragment key={c.id}>
                  {renderInputs(
                    editing.draft,
                    (draft) => setEditing({ id: c.id, draft }),
                    () => void run(() => ordersApi.updateCost(order.id, c.id, toInput(editing.draft)), () => setEditing(null)),
                    () => setEditing(null),
                  )}
                </Fragment>
              ) : (
                <tr key={c.id}>
                  <th scope="row" className={cn(tableCls.td, 'text-start font-bold')}>{c.label}</th>
                  <td className={tableCls.td}>{c.worker ?? '—'}</td>
                  <td className={cn(tableCls.td, 'text-end tabular')}>{c.pricePerPiece ? fmtNum(c.pricePerPiece, 2) : '—'}</td>
                  <td className={cn(tableCls.td, 'text-end tabular')}>{c.fixedAmount ? fmtNum(c.fixedAmount, 2) : '—'}</td>
                  <td className={cn(tableCls.td, 'text-end font-bold tabular')}>{fmtNum(soFar.get(c.id) ?? 0)}</td>
                  <td className={tableCls.td}>
                    {!readOnly && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setEditing({ id: c.id, draft: draftOf(c) })}
                          aria-label={`${t('common.edit')} · ${c.label}`}
                          className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void run(() => ordersApi.deleteCost(order.id, c.id), () => undefined)}
                          aria-label={`${t('common.delete')} · ${c.label}`}
                          className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-danger-soft hover:text-danger"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ),
            )}
            {adding &&
              renderInputs(
                adding,
                setAdding,
                () => void run(() => ordersApi.addCost(order.id, toInput(adding)), () => setAdding(null)),
                () => setAdding(null),
              )}
            {costs.length === 0 && !adding && (
              <tr>
                <td colSpan={6} className={cn(tableCls.td, 'text-muted-foreground')}>{t('costs.none')}</td>
              </tr>
            )}
          </tbody>
          {costs.length > 0 && (
            <tfoot>
              <tr>
                <th scope="row" colSpan={4} className={cn(tableCls.tfoot, 'text-start')}>{t('fabric.total')}</th>
                <td className={cn(tableCls.tfoot, 'text-end tabular')}>{fmtNum(total)} {t('common.mad')}</td>
                <td className={tableCls.tfoot} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {!readOnly && !adding && (
        <button
          type="button"
          onClick={() => {
            setEditing(null)
            setAdding({ ...blank })
          }}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-input bg-card px-4 text-sm font-bold hover:bg-muted"
        >
          <Plus className="h-4 w-4" />
          {t('costs.add')}
        </button>
      )}
      <SaveError error={action.error} />
    </div>
  )
}
