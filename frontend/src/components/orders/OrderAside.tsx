import { useTranslation } from 'react-i18next'
import { Check } from 'lucide-react'
import { fmtNum } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { OrderSummary, StepState, WorkStep } from '@/types'
import { Num } from './parts'

/** The 8 steps in a row; each one jumps to its section. */
export function StepTracker({ steps, current }: { steps: StepState[]; current: string | null }) {
  const { t } = useTranslation('common')
  return (
    <nav aria-label={t('order.stepsNav')} className="-mx-4 overflow-x-auto px-4 scrollbar-none md:mx-0 md:px-0">
      <ol className="flex min-w-max gap-2">
        {steps.map((s) => {
          const isCurrent = s.key === current
          const showCount = s.number >= 3 && s.status !== 'SKIPPED'
          return (
            <li key={s.key}>
              <a
                href={`#step-${s.key}`}
                aria-current={isCurrent ? 'step' : undefined}
                className={cn(
                  'flex min-h-[52px] items-center gap-2 rounded-xl border px-3 text-sm font-bold no-underline transition-colors',
                  s.status === 'DONE' && 'border-transparent bg-ok-soft text-ok',
                  s.status === 'IN_PROGRESS' && 'border-transparent bg-info-soft text-info',
                  s.status === 'NOT_STARTED' && 'bg-card text-muted-foreground',
                  s.status === 'SKIPPED' && 'border-dashed bg-muted text-muted-foreground line-through',
                  isCurrent && 'ring-2 ring-primary ring-offset-2 ring-offset-background',
                )}
              >
                <span
                  className={cn(
                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs',
                    s.status === 'DONE' ? 'bg-ok text-white' : 'bg-background',
                  )}
                  aria-hidden="true"
                >
                  {s.status === 'DONE' ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : s.number}
                </span>
                <span className="flex flex-col leading-tight">
                  <span>{t(`steps.${s.key}`)}</span>
                  {showCount && (
                    <Num className="text-xs font-semibold opacity-80">
                      {fmtNum(s.done)} / {fmtNum(s.total)}
                    </Num>
                  )}
                </span>
              </a>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

export function CostSummary({ summary }: { summary: OrderSummary }) {
  const { t } = useTranslation('common')
  const { costs } = summary
  // One line per step that has cost something so far, in flow order
  const workSteps: WorkStep[] = ['CUTTING', 'BRODERIE', 'SFIFA', 'SEWING', 'IRONING', 'QC', 'PACKAGING']
  const rows: { label: string; amount: number; href?: string }[] = [
    { label: t('steps.FABRIC'), amount: costs.fabric, href: '#step-FABRIC' },
    ...workSteps
      .filter((s) => costs.byStep[s].total > 0)
      .map((s) => ({ label: t(`steps.${s}`), amount: costs.byStep[s].total, href: `#cost-${s}` })),
    ...(costs.labourUnassigned > 0 ? [{ label: t('summary.unassigned'), amount: costs.labourUnassigned, href: '#team-h' }] : []),
    ...(costs.other > 0 ? [{ label: t('costs.otherTitle'), amount: costs.other }] : []),
  ]
  return (
    <section aria-labelledby="cost-h" className="rounded-xl border bg-card p-5">
      <h2 id="cost-h" className="text-sm font-bold text-muted-foreground">{t('summary.costTitle')}</h2>
      <p className="mt-1 text-4xl font-extrabold tracking-tight tabular">{fmtNum(costs.soFar)}</p>
      <dl className="mt-4 space-y-2 text-sm">
        {rows.map((r, i) => (
          <div key={i} className="flex items-baseline justify-between gap-3">
            <dt className="min-w-0 truncate text-muted-foreground">
              {r.href ? (
                <a href={r.href} className="text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
                  {r.label}
                </a>
              ) : (
                r.label
              )}
            </dt>
            <dd className="font-bold tabular">{fmtNum(r.amount)}</dd>
          </div>
        ))}
      </dl>
      {summary.totalPieces > 0 && (
        <div className="mt-4 rounded-lg bg-secondary p-3 text-sm text-secondary-foreground">
          <p>{t('summary.expected', { n: fmtNum(summary.totalPieces), total: fmtNum(costs.expected) })}</p>
          <p className="mt-1 text-base font-extrabold">{t('summary.perPiece', { amount: fmtNum(costs.perPiece) })}</p>
        </div>
      )}
    </section>
  )
}

export function PieceLocations({ summary }: { summary: OrderSummary }) {
  const { t } = useTranslation('common')
  return (
    <section aria-labelledby="where-h" className="rounded-xl border bg-card p-5">
      <h2 id="where-h" className="text-base font-extrabold">{t('summary.whereTitle', { n: fmtNum(summary.totalPieces) })}</h2>
      <dl className="mt-3 space-y-1 text-sm">
        {summary.pieceLocations.map((l) => (
          <div
            key={l.key}
            className={cn(
              'flex items-center justify-between rounded-lg px-2 py-1.5',
              l.key === 'READY' && l.pieces > 0 && 'bg-ok-soft font-bold text-ok',
              l.pieces === 0 && 'text-muted-foreground',
            )}
          >
            <dt>{t(`summary.where.${l.key}`)}</dt>
            <dd className="font-bold tabular">{fmtNum(l.pieces)}</dd>
          </div>
        ))}
        <div className="flex items-center justify-between border-t px-2 pt-2 font-extrabold">
          <dt>{t('fabric.total')}</dt>
          <dd className="tabular">{fmtNum(summary.totalPieces)}</dd>
        </div>
      </dl>
    </section>
  )
}
