import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { fmtNum } from '@/lib/format'
import type { StepKey, StepStatus } from '@/types'

const PILL: Record<StepStatus, string> = {
  DONE: 'bg-ok-soft text-ok',
  IN_PROGRESS: 'bg-info-soft text-info',
  NOT_STARTED: 'bg-muted text-muted-foreground border',
  SKIPPED: 'bg-warn-soft text-warn',
}

export function StatusPill({ status, className }: { status: StepStatus; className?: string }) {
  const { t } = useTranslation('common')
  return (
    <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-extrabold', PILL[status], className)}>
      {t(`stepStatus.${status}`)}
    </span>
  )
}

/** One numbered step of the order page. */
export function StepCard({
  step,
  number,
  status,
  cost,
  actions,
  children,
}: {
  step: StepKey
  number: number
  status: StepStatus
  /** Cost of the step so far (MAD), shown next to its title */
  cost?: number
  actions?: React.ReactNode
  children: React.ReactNode
}) {
  const { t } = useTranslation('common')
  return (
    <section
      id={`step-${step}`}
      aria-labelledby={`step-${step}-title`}
      className={cn('scroll-mt-4 rounded-xl border bg-card', status === 'SKIPPED' && 'bg-muted')}
    >
      <header className="flex flex-wrap items-center gap-3 border-b px-4 py-3 md:px-5">
        <span
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold',
            status === 'DONE' ? 'bg-ok text-white' : 'bg-secondary text-secondary-foreground',
          )}
          aria-hidden="true"
        >
          {status === 'DONE' ? <Check className="h-4 w-4" strokeWidth={3} /> : number}
        </span>
        <h2 id={`step-${step}-title`} className="text-lg font-extrabold">
          {t(`steps.${step}`)}
        </h2>
        <StatusPill status={status} />
        {cost !== undefined && cost > 0 && (
          <a
            href={`#cost-${step}`}
            className="inline-flex items-center rounded-full border bg-card px-2.5 py-0.5 text-xs font-extrabold text-foreground no-underline hover:bg-muted"
          >
            <Num>{fmtNum(cost)}</Num>&nbsp;{t('common.mad')}
          </a>
        )}
        {actions && <div className="ms-auto flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      <div className="space-y-4 p-4 md:p-5">{children}</div>
    </section>
  )
}

/** Numbers, fractions and units always read left to right, also inside Arabic text. */
export function Num({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <bdi dir="ltr" className={cn('tabular', className)}>
      {children}
    </bdi>
  )
}

/** A big "x of y" bar for a piece step. */
export function PieceBar({ done, total, label }: { done: number; total: number; label: string }) {
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0
  return (
    <div className="space-y-1.5">
      <p className="text-sm">
        <Num>
          <strong className="text-2xl font-extrabold">{fmtNum(done)}</strong>
          <span className="text-muted-foreground"> / {fmtNum(total)}</span>
        </Num>
        <span className="text-muted-foreground"> · {label}</span>
      </p>
      <div className="h-2 overflow-hidden rounded-full bg-muted" role="presentation">
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

/**
 * Text input for numbers: keeps what the person typed (so "2," or an empty box don't jump),
 * accepts a comma decimal mark, and has a 44px touch target.
 */
export const NumberField = React.forwardRef<
  HTMLInputElement,
  Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> & { decimal?: boolean; invalid?: boolean }
>(({ className, decimal, invalid, ...props }, ref) => (
  <input
    ref={ref}
    type="text"
    inputMode={decimal ? 'decimal' : 'numeric'}
    autoComplete="off"
    className={cn(
      'h-11 w-full min-w-0 rounded-lg border border-input bg-card px-3 text-end text-base font-bold tabular',
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
      'disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground',
      invalid && 'border-destructive text-destructive',
      className,
    )}
    {...props}
  />
))
NumberField.displayName = 'NumberField'

export const TextField = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'h-11 w-full min-w-0 rounded-lg border border-input bg-card px-3 text-base',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        'disabled:cursor-not-allowed disabled:bg-muted',
        className,
      )}
      {...props}
    />
  ),
)
TextField.displayName = 'TextField'

export function FieldLabel({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="text-sm font-bold">
      {children}
    </label>
  )
}

/** Error from a save, shown next to the button that caused it. */
export function SaveError({ error }: { error: unknown }) {
  if (!error) return null
  return (
    <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm font-semibold text-danger">
      {error instanceof Error ? error.message : String(error)}
    </p>
  )
}

/** Plain table styling shared by every step. */
export const tableCls = {
  // relative: keeps screen-reader-only header labels inside the scroller (otherwise they widen the page in RTL)
  wrap: 'relative overflow-x-auto rounded-xl border',
  table: 'w-full border-separate border-spacing-0 bg-card text-sm',
  th: 'border-b bg-muted px-3 py-2.5 text-start text-xs font-bold uppercase tracking-wide text-muted-foreground',
  td: 'border-b border-border/70 px-3 py-2.5 align-middle',
  tfoot: 'bg-muted px-3 py-2.5 font-extrabold',
}
