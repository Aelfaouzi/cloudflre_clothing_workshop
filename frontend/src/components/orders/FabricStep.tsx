import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { useFabrics } from '@/hooks/useFabrics'
import { useOrderAction } from '@/hooks/useOrders'
import { ordersApi } from '@/lib/api'
import { fmtMeters, fmtNum, parseNum } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { OrderDetail, StepState } from '@/types'
import { Num, NumberField, SaveError, StepCard, TextField, tableCls } from './parts'
import { lineSum } from './SizeGrid'

interface Row {
  color: string
  pieces: number
  fabricId: string
  fabricType: string
  supplier: string
  metersBought: string
  costPerMeter: string
  /** cutting already took meters from this stock fabric, so it can't be swapped */
  locked: boolean
}

function rowsFrom(order: OrderDetail): Row[] {
  const byColor = new Map(order.fabrics.map((f) => [f.color, f]))
  return order.lines.map((l) => {
    const f = byColor.get(l.color)
    return {
      color: l.color,
      pieces: lineSum(l.sizes),
      fabricId: f?.fabricId ?? '',
      fabricType: f?.fabricType ?? '',
      supplier: f?.supplier ?? '',
      metersBought: f?.metersBought ? String(f.metersBought) : '',
      costPerMeter: f?.costPerMeter ? String(f.costPerMeter) : '',
      locked: !!f && f.metersUsed + f.metersWasted > 0,
    }
  })
}

export default function FabricStep({ order, step, readOnly }: { order: OrderDetail; step: StepState; readOnly: boolean }) {
  const { t } = useTranslation('common')
  const { data: stock = [] } = useFabrics()
  const action = useOrderAction(order.id)
  const [rows, setRows] = useState<Row[]>(() => rowsFrom(order))
  const [dirty, setDirty] = useState(false)
  const [savedAt, setSavedAt] = useState<number | null>(null)

  // Show the saved values again when the order changes elsewhere and nothing is being typed here
  const [seen, setSeen] = useState(order.updatedAt)
  if (seen !== order.updatedAt && !dirty) {
    setSeen(order.updatedAt)
    setRows(rowsFrom(order))
  }

  const update = (color: string, patch: Partial<Row>) => {
    setDirty(true)
    setSavedAt(null)
    setRows((rs) => rs.map((r) => (r.color === color ? { ...r, ...patch } : r)))
  }

  const pickStock = (color: string, fabricId: string) => {
    const f = stock.find((s) => s.id === fabricId)
    update(color, {
      fabricId,
      ...(f && { fabricType: f.type, supplier: f.supplier ?? '', costPerMeter: f.costPerMeter ? String(f.costPerMeter) : '' }),
    })
  }

  const save = async () => {
    try {
      await action.mutateAsync(() =>
        ordersApi.saveFabrics(
          order.id,
          rows.map((r) => ({
            color: r.color,
            fabricId: r.fabricId || null,
            fabricType: r.fabricType.trim() || null,
            supplier: r.supplier.trim() || null,
            metersBought: parseNum(r.metersBought),
            costPerMeter: parseNum(r.costPerMeter),
          })),
        ),
      )
      setDirty(false)
      setSavedAt(Date.now())
    } catch {
      /* shown below */
    }
  }

  const totalMeters = rows.reduce((s, r) => s + parseNum(r.metersBought), 0)
  const totalCost = rows.reduce((s, r) => s + parseNum(r.metersBought) * parseNum(r.costPerMeter), 0)

  return (
    <StepCard step="FABRIC" number={1} status={step.status} cost={order.summary.costs.fabric}>
      {order.metersPerPiece > 0 && (
        <p className="text-sm text-muted-foreground">
          {t('fabric.hint', {
            pieces: fmtNum(order.summary.totalPieces),
            mpp: fmtNum(order.metersPerPiece, 2),
            need: fmtMeters(order.summary.fabricNeeded),
          })}
        </p>
      )}
      <div className={tableCls.wrap}>
        <table className={cn(tableCls.table, 'min-w-[760px]')}>
          <thead>
            <tr>
              <th scope="col" className={tableCls.th}>{t('fabric.color')}</th>
              <th scope="col" className={tableCls.th}>{t('fabric.stockFabric')}</th>
              <th scope="col" className={tableCls.th}>{t('fabric.supplier')}</th>
              <th scope="col" className={cn(tableCls.th, 'w-28 text-end')}>{t('fabric.bought')}</th>
              <th scope="col" className={cn(tableCls.th, 'w-28 text-end')}>{t('fabric.pricePerMeter')}</th>
              <th scope="col" className={cn(tableCls.th, 'text-end')}>{t('fabric.cost')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const need = r.pieces * order.metersPerPiece
              const bought = parseNum(r.metersBought)
              const short = order.metersPerPiece > 0 && bought < need ? need - bought : 0
              return (
                <tr key={r.color}>
                  <th scope="row" className={cn(tableCls.td, 'text-start')}>
                    <div className="font-bold">{r.color}</div>
                    <div className="text-xs font-medium text-muted-foreground">
                      {t('fabric.forPieces', { pieces: fmtNum(r.pieces) })}
                      {order.metersPerPiece > 0 && ` · ${t('fabric.needed', { meters: fmtMeters(need) })}`}
                    </div>
                  </th>
                  <td className={tableCls.td}>
                    <select
                      value={r.fabricId}
                      onChange={(e) => pickStock(r.color, e.target.value)}
                      disabled={readOnly || r.locked}
                      aria-label={`${t('fabric.stockFabric')} · ${r.color}`}
                      className="h-11 w-full min-w-[160px] rounded-lg border border-input bg-card px-2 text-sm disabled:bg-muted"
                    >
                      <option value="">{t('fabric.boughtForOrder')}</option>
                      {stock.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.fabricCode} · {f.type}{f.color ? ` · ${f.color}` : ''} ({fmtMeters(f.currentQty)} m)
                        </option>
                      ))}
                    </select>
                    {!r.fabricId && (
                      <TextField
                        value={r.fabricType}
                        onChange={(e) => update(r.color, { fabricType: e.target.value })}
                        disabled={readOnly}
                        placeholder={t('fabric.typePlaceholder')}
                        aria-label={`${t('fabric.type')} · ${r.color}`}
                        className="mt-1.5 text-sm"
                      />
                    )}
                  </td>
                  <td className={tableCls.td}>
                    <TextField
                      value={r.supplier}
                      onChange={(e) => update(r.color, { supplier: e.target.value })}
                      disabled={readOnly}
                      aria-label={`${t('fabric.supplier')} · ${r.color}`}
                      className="text-sm"
                    />
                  </td>
                  <td className={tableCls.td}>
                    <NumberField
                      decimal
                      value={r.metersBought}
                      onChange={(e) => update(r.color, { metersBought: e.target.value })}
                      disabled={readOnly}
                      aria-label={`${t('fabric.bought')} · ${r.color}`}
                    />
                    {short > 0 && (
                      <div className="mt-1 text-end text-xs font-bold text-danger">{t('fabric.short', { meters: fmtMeters(short) })}</div>
                    )}
                  </td>
                  <td className={tableCls.td}>
                    <NumberField
                      decimal
                      value={r.costPerMeter}
                      onChange={(e) => update(r.color, { costPerMeter: e.target.value })}
                      disabled={readOnly}
                      aria-label={`${t('fabric.pricePerMeter')} · ${r.color}`}
                    />
                  </td>
                  <td className={cn(tableCls.td, 'text-end font-bold tabular')}>
                    {fmtNum(bought * parseNum(r.costPerMeter))}
                  </td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={3} className={cn(tableCls.tfoot, 'text-start')}>{t('fabric.total')}</th>
              <td className={cn(tableCls.tfoot, 'text-end')}><Num>{fmtMeters(totalMeters)} m</Num></td>
              <td className={tableCls.tfoot} />
              <td className={cn(tableCls.tfoot, 'text-end tabular')}>{fmtNum(totalCost)} {t('common.mad')}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {!readOnly && (
        <div className="flex flex-wrap items-center justify-end gap-3">
          {savedAt && !dirty && <span className="text-sm font-bold text-ok">{t('order.saved')} ✓</span>}
          <Button className="min-h-[48px] px-6 font-bold" onClick={save} disabled={action.isPending || !dirty}>
            {action.isPending ? t('common.saving') : t('fabric.save')}
          </Button>
        </div>
      )}
      <SaveError error={action.error} />
    </StepCard>
  )
}
