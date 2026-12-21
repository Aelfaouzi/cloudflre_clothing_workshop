import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useOrderAction } from '@/hooks/useOrders'
import { ordersApi } from '@/lib/api'
import { fmtDay, fmtNum, parseNum, todayISO } from '@/lib/format'
import { cn } from '@/lib/utils'
import { PIECE_STEPS, type EmployeeRole, type LoggedStep, type OrderDetail, type OrderSummary, type PieceStep, type StepState, type Tailor } from '@/types'
import { FieldLabel, NumberField, PieceBar, SaveError, StepCard, TextField } from './parts'
import TeamPicker from './TeamPicker'
import StepCost from './StepCost'

const PIECE_ORDER: readonly PieceStep[] = PIECE_STEPS

/** The role whose people are offered first when picking a station's team (null: everyone). */
const STATION_ROLE: Record<LoggedStep, EmployeeRole | null> = {
  BRODERIE: 'EMBROIDERY',
  SFIFA: null,
  SEWING: 'SEWING',
  IRONING: 'IRONING',
  QC: 'QC',
  PACKAGING: 'PACKAGING',
}

/** Pieces that have passed the step before this one (skipping steps this model doesn't need). */
export function upstreamCount(summary: OrderSummary, step: PieceStep): number {
  const active = PIECE_ORDER.filter((s) => !(summary.skippedSteps as string[]).includes(s))
  const i = active.indexOf(step)
  return i <= 0 ? summary.totalPieces : summary.counts[active[i - 1]!]
}

interface Props {
  order: OrderDetail
  step: StepState & { key: LoggedStep }
  readOnly: boolean
  /** Active employees, to pick the team that did a batch */
  employees: Tailor[]
  optional?: boolean
  children?: React.ReactNode
}

export default function ProgressStep({ order, step, readOnly, employees, optional, children }: Props) {
  const { t } = useTranslation('common')
  const action = useOrderAction(order.id)
  const skipAction = useOrderAction(order.id)
  const [pieces, setPieces] = useState('')
  const [date, setDate] = useState(todayISO())
  const [note, setNote] = useState('')
  // Start from the team of the last batch at this station: teams usually stay together
  const [team, setTeam] = useState<string[]>(() => order.progress.find((p) => p.step === step.key)?.workerIds ?? [])
  const [showHistory, setShowHistory] = useState(() => order.progress.some((p) => p.step === step.key))

  const key = step.key
  const skipped = step.status === 'SKIPPED'
  const upstream = upstreamCount(order.summary, key)
  const room = Math.max(0, upstream - step.done)
  const n = Math.round(parseNum(pieces))
  const entries = order.progress.filter((p) => p.step === key)
  const nameOf = new Map([...employees.map((e) => [e.id, e.name] as const), ...order.team.map((m) => [m.employeeId, m.name] as const)])

  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await action.mutateAsync(() =>
        ordersApi.logProgress(order.id, {
          step: key,
          pieces: n,
          loggedAt: date,
          note: note.trim() || null,
          workerIds: team,
        }),
      )
      setPieces('')
      setNote('')
    } catch {
      /* shown below */
    }
  }

  const toggleSkip = async () => {
    const current = order.summary.skippedSteps
    const next = skipped ? current.filter((s) => s !== key) : [...current, key as 'BRODERIE' | 'SFIFA']
    try {
      await skipAction.mutateAsync(() => ordersApi.update(order.id, { skippedSteps: next }))
    } catch {
      /* shown below */
    }
  }

  return (
    <StepCard
      step={key}
      number={step.number}
      status={step.status}
      cost={order.summary.costs.byStep[step.key].total}
      actions={
        optional && !readOnly ? (
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-semibold text-muted-foreground">
            <input
              type="checkbox"
              checked={skipped}
              onChange={() => void toggleSkip()}
              disabled={skipAction.isPending}
              className="h-5 w-5 accent-[hsl(var(--primary))]"
            />
            {t('order.skip')}
          </label>
        ) : undefined
      }
    >
      <SaveError error={skipAction.error} />
      {skipped ? (
        <p className="text-sm text-muted-foreground">{t('order.skippedHint')}</p>
      ) : (
        <>
          <PieceBar done={step.done} total={step.total} label={t(`stepDone.${key}`)} />
          {upstream - step.done > 0 && (
            <p className="text-sm font-semibold text-info">
              {t('order.waitingFor', { n: fmtNum(upstream - step.done) })}
            </p>
          )}

          {!readOnly && (
            <form onSubmit={add} className="space-y-3 rounded-xl bg-muted p-3">
              <TeamPicker employees={employees} role={STATION_ROLE[key]} value={team} onChange={setTeam} idPrefix={`tm-${key}`} />
              <div className="flex flex-wrap items-end gap-3">
              <div className="w-28 space-y-1.5">
                <FieldLabel htmlFor={`pc-${key}`}>{t('order.pieces')}</FieldLabel>
                <NumberField
                  id={`pc-${key}`}
                  value={pieces}
                  onChange={(e) => setPieces(e.target.value)}
                  invalid={n > room}
                  placeholder={room > 0 ? String(room) : '0'}
                />
              </div>
              <div className="w-40 space-y-1.5">
                <FieldLabel htmlFor={`dt-${key}`}>{t('order.date')}</FieldLabel>
                <TextField id={`dt-${key}`} type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
              </div>
              <div className="min-w-[160px] flex-1 space-y-1.5">
                <FieldLabel htmlFor={`nt-${key}`}>{t('order.note')}</FieldLabel>
                <TextField id={`nt-${key}`} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('order.notePlaceholder')} />
              </div>
              <Button
                type="submit"
                className="min-h-[44px] px-5 font-bold"
                disabled={action.isPending || n <= 0 || n > room}
              >
                {action.isPending ? t('common.saving') : t('order.logPieces')}
              </Button>
              </div>
              <p className="text-xs text-muted-foreground">{t('order.maxHere', { n: fmtNum(room) })}</p>
            </form>
          )}
          <SaveError error={action.error} />

          {children}

          <StepCost order={order} step={key} readOnly={readOnly} />

          <details
            className="rounded-xl border"
            open={showHistory}
            onToggle={(e) => setShowHistory((e.currentTarget as HTMLDetailsElement).open)}
          >
            <summary className="flex min-h-[44px] cursor-pointer items-center px-3 text-sm font-bold">
              {t('order.history')} ({entries.length})
            </summary>
            {entries.length === 0 ? (
              <p className="border-t px-3 py-3 text-sm text-muted-foreground">{t('order.noEntries')}</p>
            ) : (
              <ul className="divide-y border-t">
                {entries.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 px-3 py-1.5 text-sm">
                    <span className="w-16 shrink-0 text-muted-foreground">{fmtDay(p.loggedAt)}</span>
                    <strong className="w-16 shrink-0 tabular">+{fmtNum(p.pieces)}</strong>
                    <span className={cn('min-w-0 flex-1', !p.note && p.workerIds.length === 0 && 'text-muted-foreground')}>
                      {p.workerIds.length > 0 && (
                        <span className="font-semibold">{p.workerIds.map((id) => nameOf.get(id) ?? '?').join(', ')}</span>
                      )}
                      {p.workerIds.length > 0 && p.note && ' · '}
                      {p.note}
                      {p.workerIds.length === 0 && !p.note && '—'}
                    </span>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => void action.mutateAsync(() => ordersApi.deleteProgress(order.id, p.id)).catch(() => undefined)}
                        aria-label={t('order.deleteEntry')}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-danger-soft hover:text-danger"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </details>
        </>
      )}
    </StepCard>
  )
}
