import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { useOrderAction } from '@/hooks/useOrders'
import { ordersApi } from '@/lib/api'
import { fmtMeters, fmtNum, parseNum } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { OrderDetail, StepState, Tailor } from '@/types'
import { Num, NumberField, SaveError, StepCard, tableCls } from './parts'
import TeamPicker from './TeamPicker'
import StepCost from './StepCost'
import { lineSum } from './SizeGrid'

interface Row {
  color: string
  ordered: number
  given: number
  fromStock: boolean
  piecesCut: string
  metersUsed: string
  metersWasted: string
}

function rowsFrom(order: OrderDetail): Row[] {
  const byColor = new Map(order.fabrics.map((f) => [f.color, f]))
  return order.lines.map((l) => {
    const f = byColor.get(l.color)
    return {
      color: l.color,
      ordered: lineSum(l.sizes),
      given: f?.metersBought ?? 0,
      fromStock: !!f?.fabricId,
      piecesCut: f?.piecesCut ? String(f.piecesCut) : '',
      metersUsed: f?.metersUsed ? String(f.metersUsed) : '',
      metersWasted: f?.metersWasted ? String(f.metersWasted) : '',
    }
  })
}

export default function CuttingStep({
  order,
  step,
  readOnly,
  employees,
}: {
  order: OrderDetail
  step: StepState
  readOnly: boolean
  /** Active employees, to pick who cut the order */
  employees: Tailor[]
}) {
  const { t } = useTranslation('common')
  const action = useOrderAction(order.id)
  const [rows, setRows] = useState<Row[]>(() => rowsFrom(order))
  const [cutters, setCutters] = useState<string[]>(order.cutterIds)
  const [dirty, setDirty] = useState(false)
  const [savedAt, setSavedAt] = useState<number | null>(null)

  const [seen, setSeen] = useState(order.updatedAt)
  if (seen !== order.updatedAt && !dirty) {
    setSeen(order.updatedAt)
    setRows(rowsFrom(order))
    setCutters(order.cutterIds)
  }

  const update = (color: string, patch: Partial<Row>) => {
    setDirty(true)
    setSavedAt(null)
    setRows((rs) => rs.map((r) => (r.color === color ? { ...r, ...patch } : r)))
  }

  const save = async () => {
    try {
      await action.mutateAsync(() =>
        ordersApi.saveCutting(order.id, {
          cutterIds: cutters,
          colors: rows.map((r) => ({
            color: r.color,
            piecesCut: Math.round(parseNum(r.piecesCut)),
            metersUsed: parseNum(r.metersUsed),
            metersWasted: parseNum(r.metersWasted),
          })),
        }),
      )
      setDirty(false)
      setSavedAt(Date.now())
    } catch {
      /* shown below */
    }
  }

  const cut = rows.reduce((s, r) => s + Math.round(parseNum(r.piecesCut)), 0)
  const used = rows.reduce((s, r) => s + parseNum(r.metersUsed), 0)
  const wasted = rows.reduce((s, r) => s + parseNum(r.metersWasted), 0)
  const given = rows.reduce((s, r) => s + r.given, 0)
  const wastePct = used + wasted > 0 ? (wasted / (used + wasted)) * 100 : 0

  return (
    <StepCard step="CUTTING" number={3} status={step.status} cost={order.summary.costs.byStep.CUTTING.total}>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={t('cutting.piecesCut')} value={`${fmtNum(cut)} / ${fmtNum(order.summary.totalPieces)}`} />
        <Stat
          label={t('cutting.fabricUsed')}
          value={`${fmtMeters(used)} m`}
          hint={cut > 0 ? t('cutting.perPiece', { m: fmtNum(used / cut, 2) }) : undefined}
        />
        <Stat
          label={t('cutting.waste')}
          value={`${fmtMeters(wasted)} m`}
          hint={t('cutting.wastePct', { pct: fmtNum(wastePct, 1) })}
          danger={wastePct > 5}
        />
        <Stat label={t('cutting.leftOver')} value={`${fmtMeters(Math.max(0, given - used - wasted))} m`} />
      </dl>

      {readOnly ? (
        cutters.length > 0 && (
          <p className="text-sm">
            <strong>{t('cutting.cutBy')}</strong>{' '}
            {cutters.map((id) => order.team.find((m) => m.employeeId === id)?.name ?? '?').join(', ')}
          </p>
        )
      ) : (
        <div className="rounded-xl bg-muted p-3">
          <TeamPicker
            employees={employees}
            role="CUTTING"
            value={cutters}
            onChange={(ids) => {
              setCutters(ids)
              setDirty(true)
              setSavedAt(null)
            }}
            idPrefix={`cut-${order.id}`}
            legend={t('cutting.whoCut')}
          />
        </div>
      )}
      {/* Orders cut before cutters were picked from the team kept a typed name */}
      {order.cutterName && cutters.length === 0 && (
        <p className="text-xs text-muted-foreground">{t('cutting.typedCutter', { name: order.cutterName })}</p>
      )}

      <div className={tableCls.wrap}>
        <table className={cn(tableCls.table, 'min-w-[720px]')}>
          <thead>
            <tr>
              <th scope="col" className={tableCls.th}>{t('cutting.color')}</th>
              <th scope="col" className={cn(tableCls.th, 'text-end')}>{t('cutting.ordered')}</th>
              <th scope="col" className={cn(tableCls.th, 'w-32 text-end')}>{t('cutting.cutSoFar')}</th>
              <th scope="col" className={cn(tableCls.th, 'text-end')}>{t('cutting.given')}</th>
              <th scope="col" className={cn(tableCls.th, 'w-32 text-end')}>{t('cutting.metersUsed')}</th>
              <th scope="col" className={cn(tableCls.th, 'w-32 text-end')}>{t('cutting.metersWasted')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const n = Math.round(parseNum(r.piecesCut))
              const over = n > r.ordered
              return (
                <tr key={r.color}>
                  <th scope="row" className={cn(tableCls.td, 'text-start font-bold')}>
                    {r.color}
                    <div className={cn('text-xs font-bold', n >= r.ordered ? 'text-ok' : n > 0 ? 'text-info' : 'text-muted-foreground')}>
                      {n >= r.ordered ? t('stepStatus.DONE') : n > 0 ? t('cutting.toGo', { n: fmtNum(r.ordered - n) }) : t('stepStatus.NOT_STARTED')}
                    </div>
                  </th>
                  <td className={cn(tableCls.td, 'text-end text-base tabular')}>{fmtNum(r.ordered)}</td>
                  <td className={tableCls.td}>
                    <NumberField
                      value={r.piecesCut}
                      invalid={over}
                      disabled={readOnly}
                      onChange={(e) => update(r.color, { piecesCut: e.target.value })}
                      aria-label={`${t('cutting.cutSoFar')} · ${r.color}`}
                    />
                  </td>
                  <td className={cn(tableCls.td, 'text-end tabular text-muted-foreground')}>
                    {r.given > 0 ? <Num>{fmtMeters(r.given)} m</Num> : '—'}
                  </td>
                  <td className={tableCls.td}>
                    <NumberField
                      decimal
                      value={r.metersUsed}
                      disabled={readOnly}
                      onChange={(e) => update(r.color, { metersUsed: e.target.value })}
                      aria-label={`${t('cutting.metersUsed')} · ${r.color}`}
                    />
                  </td>
                  <td className={tableCls.td}>
                    <NumberField
                      decimal
                      value={r.metersWasted}
                      disabled={readOnly}
                      onChange={(e) => update(r.color, { metersWasted: e.target.value })}
                      aria-label={`${t('cutting.metersWasted')} · ${r.color}`}
                      className="text-danger"
                    />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {rows.some((r) => r.fromStock) && <p className="text-sm text-muted-foreground">{t('cutting.stockNote')}</p>}

      {!readOnly && (
        <div className="flex flex-wrap items-center justify-end gap-3">
          {savedAt && !dirty && <span className="text-sm font-bold text-ok">{t('order.saved')} ✓</span>}
          <Button className="min-h-[48px] px-6 font-bold" onClick={save} disabled={action.isPending || !dirty}>
            {action.isPending ? t('common.saving') : t('cutting.save')}
          </Button>
        </div>
      )}
      <SaveError error={action.error} />

      <StepCost order={order} step="CUTTING" readOnly={readOnly} />
    </StepCard>
  )
}

function Stat({ label, value, hint, danger }: { label: string; value: string; hint?: string; danger?: boolean }) {
  return (
    <div className="rounded-lg border bg-muted px-3 py-2.5">
      <dt className="text-xs font-bold text-muted-foreground">{label}</dt>
      <dd className={cn('text-xl font-extrabold', danger && 'text-danger')}>
        <Num>{value}</Num>
      </dd>
      {hint && <dd className="text-xs text-muted-foreground">{hint}</dd>}
    </div>
  )
}
