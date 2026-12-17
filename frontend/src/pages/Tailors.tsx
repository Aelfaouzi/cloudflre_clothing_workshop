import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ChevronLeft, ChevronRight, HandCoins, Pencil, Trash2, UserPlus, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import TailorForm from '@/components/tailors/TailorForm'
import { LevelPill, RolePill } from '@/components/tailors/LevelPill'
import { FieldLabel, NumberField, SaveError, TextField, tableCls } from '@/components/orders/parts'
import { useCreateTailor, useDeleteTailor, useTailors, useUpdateTailor } from '@/hooks/useTailors'
import { useDeleteAdvance, useGiveAdvance, usePayWeek, usePayrollWeek } from '@/hooks/usePayroll'
import { addDaysISO, fmtDay, fmtNum, parseNum, todayISO } from '@/lib/format'
import { cn } from '@/lib/utils'
import { rolesOf, type Tailor } from '@/types'

export default function Tailors() {
  const { t } = useTranslation('common')
  const [weekDate, setWeekDate] = useState('') // '' = this week
  const { data: week, isLoading, error } = usePayrollWeek(weekDate)
  const { data: tailors = [] } = useTailors()

  const [dialog, setDialog] = useState<'create' | 'advance' | 'pay' | null>(null)
  const [editing, setEditing] = useState<Tailor | null>(null)
  const [deleting, setDeleting] = useState<Tailor | null>(null)

  const createTailor = useCreateTailor()
  const updateTailor = useUpdateTailor()
  const deleteTailor = useDeleteTailor()
  const payWeek = usePayWeek()
  const deleteAdvance = useDeleteAdvance()

  const tailorById = new Map(tailors.map((tl) => [tl.id, tl]))
  const inactive = tailors.filter((tl) => !tl.isActive)
  const isCurrentWeek = !!week && week.weekStart === week.currentWeekStart
  const canPay = !!week && !week.paid && week.weekStart <= week.currentWeekStart && week.rows.length > 0

  const shiftWeek = (days: number) => week && setWeekDate(addDaysISO(week.weekStart, days))

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <h1 className="text-3xl font-extrabold tracking-tight">{t('payroll.title')}</h1>
          {week && (
            <p className="text-sm text-muted-foreground">
              {t('payroll.subtitle', { start: fmtDay(week.weekStart), end: fmtDay(week.weekEnd) })}
            </p>
          )}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftWeek(-7)}
              aria-label={t('payroll.prevWeek')}
              className="flex h-11 w-11 items-center justify-center rounded-lg border bg-card hover:bg-muted"
            >
              <ChevronLeft className="h-5 w-5 flip-rtl" />
            </button>
            <button
              type="button"
              onClick={() => setWeekDate('')}
              disabled={isCurrentWeek}
              className="min-h-[44px] rounded-lg border bg-card px-3 text-sm font-bold hover:bg-muted disabled:opacity-50"
            >
              {t('payroll.thisWeek')}
            </button>
            <button
              type="button"
              onClick={() => shiftWeek(7)}
              disabled={isCurrentWeek}
              aria-label={t('payroll.nextWeek')}
              className="flex h-11 w-11 items-center justify-center rounded-lg border bg-card hover:bg-muted disabled:opacity-50"
            >
              <ChevronRight className="h-5 w-5 flip-rtl" />
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="min-h-[44px] font-bold" onClick={() => setDialog('create')}>
            <UserPlus className="h-4 w-4" />
            {t('team.addEmployee')}
          </Button>
          <Button variant="outline" className="min-h-[44px] font-bold" onClick={() => setDialog('advance')} disabled={tailors.length === 0}>
            <HandCoins className="h-4 w-4" />
            {t('payroll.giveAdvance')}
          </Button>
          {week?.paid ? (
            <span className="inline-flex min-h-[44px] items-center rounded-lg bg-ok-soft px-4 text-sm font-extrabold text-ok">
              {t('payroll.paidOn', { date: fmtDay(week.paid.paidAt), amount: fmtNum(week.paid.total) })}
            </span>
          ) : (
            <Button className="min-h-[44px] font-bold" onClick={() => setDialog('pay')} disabled={!canPay}>
              <Wallet className="h-4 w-4" />
              {t('payroll.payWeek', { amount: fmtNum(week?.totals.toPay ?? 0) })}
            </Button>
          )}
        </div>
      </div>

      <SaveError error={error} />

      <div className="grid items-start gap-6 2xl:grid-cols-[minmax(0,1fr)_320px]">
        {/* This week */}
        <section aria-labelledby="week-h" className="min-w-0 space-y-3">
          <h2 id="week-h" className="text-lg font-extrabold">
            {isCurrentWeek ? t('payroll.thisWeek') : t('payroll.weekOf', { date: fmtDay(week?.weekStart) })}
          </h2>
          {isLoading ? (
            <Skeleton className="h-64" />
          ) : !week || week.rows.length === 0 ? (
            <p className="rounded-xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">{t('team.noEmployees')}</p>
          ) : (
            <div className={tableCls.wrap}>
              <table className={cn(tableCls.table, 'min-w-[860px]')}>
                <thead>
                  <tr>
                    <th scope="col" className={tableCls.th}>{t('payroll.col.tailor')}</th>
                    <th scope="col" className={tableCls.th}>{t('team.stations')}</th>
                    <th scope="col" className={cn(tableCls.th, 'text-end')}>{t('payroll.col.pay')}</th>
                    <th scope="col" className={tableCls.th}>{t('payroll.col.workingOn')}</th>
                    <th scope="col" className={cn(tableCls.th, 'text-end')}>{t('payroll.col.pieces')}</th>
                    <th scope="col" className={cn(tableCls.th, 'text-end')}>{t('payroll.col.advance')}</th>
                    <th scope="col" className={cn(tableCls.th, 'text-end')}>{t('payroll.col.toPay')}</th>
                    <th scope="col" className={cn(tableCls.th, 'w-24')}><span className="sr-only">{t('common.actions')}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {week.rows.map((r) => {
                    const tailor = tailorById.get(r.tailorId)
                    return (
                      <tr key={r.tailorId}>
                        <th scope="row" className={cn(tableCls.td, 'text-start')}>
                          <div className="font-bold">{r.name}</div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                            <LevelPill level={r.level} />
                            {tailor?.phone && <span className="text-xs font-medium text-muted-foreground">{tailor.phone}</span>}
                          </div>
                        </th>
                        <td className={tableCls.td}>
                          <div className="flex flex-wrap gap-1">
                            {rolesOf(r).map((role) => (
                              <RolePill key={role} role={role} />
                            ))}
                          </div>
                        </td>
                        <td className={cn(tableCls.td, 'text-end tabular')}>
                          {r.paymentType === 'per_week' ? (
                            fmtNum(r.basePay)
                          ) : (
                            <span title={t('payroll.perPieceHint')}>
                              {fmtNum(r.basePay)}
                              <span className="block text-xs text-muted-foreground">
                                {t('sewing.perPiece', { amount: fmtNum(tailor?.payRatePerPiece ?? 0, 2) })}
                              </span>
                            </span>
                          )}
                        </td>
                        <td className={tableCls.td}>
                          {r.orders.length === 0 ? (
                            <span className="text-muted-foreground">—</span>
                          ) : (
                            <div className="flex flex-wrap gap-x-2 gap-y-1">
                              {r.orders.map((o) => (
                                <Link key={o.id} to={`/orders/${o.id}`} className="whitespace-nowrap font-mono text-[13px] font-semibold text-primary">
                                  {o.orderNumber}
                                </Link>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className={cn(tableCls.td, 'text-end tabular')}>{fmtNum(r.piecesThisWeek, 1)}</td>
                        <td className={cn(tableCls.td, 'text-end tabular', r.advances > 0 ? 'text-danger' : 'text-muted-foreground')}>
                          {r.advances > 0 ? `−${fmtNum(r.advances)}` : '—'}
                        </td>
                        <td className={cn(tableCls.td, 'text-end text-base font-extrabold tabular', r.toPay < 0 && 'text-danger')}>
                          {fmtNum(r.toPay)}
                        </td>
                        <td className={tableCls.td}>
                          {tailor && (
                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={() => setEditing(tailor)}
                                aria-label={`${t('team.editEmployee')} · ${r.name}`}
                                className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleting(tailor)}
                                aria-label={`${t('team.deleteEmployee')} · ${r.name}`}
                                className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-danger-soft hover:text-danger"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row" colSpan={2} className={cn(tableCls.tfoot, 'text-start')}>
                      {t('team.count', { n: week.rows.length })}
                    </th>
                    <td className={cn(tableCls.tfoot, 'text-end tabular')}>{fmtNum(week.totals.basePay)}</td>
                    <td className={tableCls.tfoot} />
                    <td className={cn(tableCls.tfoot, 'text-end tabular')}>{fmtNum(week.totals.pieces, 1)}</td>
                    <td className={cn(tableCls.tfoot, 'text-end tabular')}>{week.totals.advances > 0 ? `−${fmtNum(week.totals.advances)}` : '—'}</td>
                    <td className={cn(tableCls.tfoot, 'text-end text-base tabular')}>{fmtNum(week.totals.toPay)}</td>
                    <td className={tableCls.tfoot} />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          <p className="text-xs leading-relaxed text-muted-foreground">{t('payroll.piecesNote')}</p>

          {inactive.length > 0 && (
            <details className="rounded-xl border bg-card">
              <summary className="flex min-h-[44px] cursor-pointer items-center px-4 text-sm font-bold">
                {t('payroll.inactive', { n: inactive.length })}
              </summary>
              <ul className="divide-y border-t">
                {inactive.map((tl) => (
                  <li key={tl.id} className="flex items-center gap-3 px-4 py-1.5 text-sm">
                    <span className="flex-1 font-semibold text-muted-foreground">{tl.name}</span>
                    <LevelPill level={tl.level} />
                    <button
                      type="button"
                      onClick={() => setEditing(tl)}
                      aria-label={`${t('team.editEmployee')} · ${tl.name}`}
                      className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>

        {/* Side panels */}
        <aside className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-1">
          {week && week.advances.length > 0 && (
            <section aria-labelledby="adv-h" className="rounded-xl border bg-card p-5">
              <h2 id="adv-h" className="mb-2 text-base font-extrabold">{t('payroll.advancesTitle')}</h2>
              <ul className="divide-y text-sm">
                {week.advances.map((a) => (
                  <li key={a.id} className="flex items-center gap-2 py-1.5">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold">{a.tailorName}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {fmtDay(a.givenAt)}
                        {a.note && ` · ${a.note}`}
                      </div>
                    </div>
                    <strong className="text-danger tabular">−{fmtNum(a.amount)}</strong>
                    <button
                      type="button"
                      onClick={() => deleteAdvance.mutate(a.id)}
                      aria-label={t('payroll.deleteAdvance')}
                      className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-danger-soft hover:text-danger"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
              <SaveError error={deleteAdvance.error} />
            </section>
          )}

          <section aria-labelledby="lv-h" className="rounded-xl border bg-card p-5">
            <h2 id="lv-h" className="mb-2 text-base font-extrabold">{t('payroll.levelsTitle')}</h2>
            <dl className="divide-y text-sm">
              {(week?.levels ?? []).map((l) => (
                <div key={l.level} className="flex items-center justify-between py-2.5">
                  <dt><LevelPill level={l.level} /></dt>
                  <dd className="font-extrabold tabular">
                    {l.min === null
                      ? '—'
                      : l.min === l.max
                        ? `${fmtNum(l.min)} ${t('common.mad')}`
                        : `${fmtNum(l.min)} – ${fmtNum(l.max ?? l.min)} ${t('common.mad')}`}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-xs text-muted-foreground">{t('payroll.levelsHint')}</p>
          </section>

          <section aria-labelledby="hist-h" className="rounded-xl border bg-card p-5">
            <h2 id="hist-h" className="mb-2 text-base font-extrabold">{t('payroll.historyTitle')}</h2>
            {!week || week.history.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('payroll.noHistory')}</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {week.history.map((h) => (
                  <li key={h.id}>
                    <button
                      type="button"
                      onClick={() => setWeekDate(h.weekStart)}
                      className={cn(
                        'flex min-h-[44px] w-full items-center justify-between rounded-lg px-2 text-start hover:bg-muted',
                        week.weekStart === h.weekStart && 'bg-secondary',
                      )}
                    >
                      <span>{fmtDay(h.weekStart)} – {fmtDay(h.weekEnd)}</span>
                      <strong className="tabular">{fmtNum(h.total)} · {t('payroll.paid')}</strong>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>

      {/* Add tailor */}
      <Dialog open={dialog === 'create'} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-md rounded-xl sm:w-full">
          <DialogHeader>
            <DialogTitle>{t('team.addEmployee')}</DialogTitle>
            <DialogDescription>{t('team.registerDescription')}</DialogDescription>
          </DialogHeader>
          <TailorForm
            onSubmit={async (values) => {
              try {
                await createTailor.mutateAsync(values)
                setDialog(null)
              } catch {
                /* shown below */
              }
            }}
            onCancel={() => setDialog(null)}
            isLoading={createTailor.isPending}
          />
          <SaveError error={createTailor.error} />
        </DialogContent>
      </Dialog>

      {/* Edit tailor */}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-md rounded-xl sm:w-full">
          <DialogHeader>
            <DialogTitle>{t('team.editEmployee')}</DialogTitle>
            <DialogDescription>{editing?.name}</DialogDescription>
          </DialogHeader>
          {editing && (
            <TailorForm
              defaultValues={editing}
              isEdit
              isLoading={updateTailor.isPending}
              onCancel={() => setEditing(null)}
              onSubmit={async (values) => {
                try {
                  await updateTailor.mutateAsync({ id: editing.id, data: values })
                  setEditing(null)
                } catch {
                  /* shown below */
                }
              }}
            />
          )}
          <SaveError error={updateTailor.error} />
        </DialogContent>
      </Dialog>

      {/* Delete tailor */}
      <Dialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-sm rounded-xl sm:w-full">
          <DialogHeader>
            <DialogTitle>{t('team.deleteEmployee')}</DialogTitle>
            <DialogDescription>{t('tailors.deleteConfirm')}</DialogDescription>
          </DialogHeader>
          <SaveError error={deleteTailor.error} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" className="min-h-[44px]" onClick={() => setDeleting(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="destructive"
              className="min-h-[44px]"
              disabled={deleteTailor.isPending}
              onClick={async () => {
                if (!deleting) return
                try {
                  await deleteTailor.mutateAsync(deleting.id)
                  setDeleting(null)
                } catch {
                  /* shown above */
                }
              }}
            >
              {deleteTailor.isPending ? t('common.deleting') : t('common.delete')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Give an advance */}
      <Dialog open={dialog === 'advance'} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-sm rounded-xl sm:w-full">
          <DialogHeader>
            <DialogTitle>{t('payroll.giveAdvance')}</DialogTitle>
            <DialogDescription>{t('payroll.advanceHint')}</DialogDescription>
          </DialogHeader>
          {dialog === 'advance' && (
            <AdvanceForm tailors={tailors.filter((tl) => tl.isActive)} onDone={() => setDialog(null)} />
          )}
        </DialogContent>
      </Dialog>

      {/* Pay the week */}
      <Dialog open={dialog === 'pay'} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-sm rounded-xl sm:w-full">
          <DialogHeader>
            <DialogTitle>{t('payroll.payConfirmTitle')}</DialogTitle>
            <DialogDescription>{t('payroll.payConfirm')}</DialogDescription>
          </DialogHeader>
          {week && (
            <p className="text-sm">
              {t('payroll.subtitle', { start: fmtDay(week.weekStart), end: fmtDay(week.weekEnd) })}
              <strong className="mt-1 block text-2xl font-extrabold tabular">
                {fmtNum(week.totals.toPay)} {t('common.mad')}
              </strong>
            </p>
          )}
          <SaveError error={payWeek.error} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" className="min-h-[44px]" onClick={() => setDialog(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              className="min-h-[44px] font-bold"
              disabled={payWeek.isPending}
              onClick={async () => {
                if (!week) return
                try {
                  await payWeek.mutateAsync(week.weekStart)
                  setDialog(null)
                } catch {
                  /* shown above */
                }
              }}
            >
              {payWeek.isPending ? t('common.saving') : t('payroll.confirmPay', { amount: fmtNum(week?.totals.toPay ?? 0) })}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function AdvanceForm({ tailors, onDone }: { tailors: Tailor[]; onDone: () => void }) {
  const { t } = useTranslation('common')
  const give = useGiveAdvance()
  const [tailorId, setTailorId] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayISO())
  const [note, setNote] = useState('')
  const value = parseNum(amount)

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault()
        try {
          await give.mutateAsync({ tailorId, amount: value, givenAt: date, note: note.trim() || null })
          onDone()
        } catch {
          /* shown below */
        }
      }}
    >
      <div className="space-y-1.5">
        <FieldLabel htmlFor="adv-tailor">{t('team.employee')}</FieldLabel>
        <select
          id="adv-tailor"
          required
          value={tailorId}
          onChange={(e) => setTailorId(e.target.value)}
          className="h-11 w-full rounded-lg border border-input bg-card px-3 text-base"
        >
          <option value="">{t('team.choose')}</option>
          {tailors.map((tl) => (
            <option key={tl.id} value={tl.id}>{tl.name}</option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <FieldLabel htmlFor="adv-amount">{t('payroll.advanceAmount')}</FieldLabel>
          <NumberField id="adv-amount" decimal value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="200" />
        </div>
        <div className="space-y-1.5">
          <FieldLabel htmlFor="adv-date">{t('order.date')}</FieldLabel>
          <TextField id="adv-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </div>
      </div>
      <div className="space-y-1.5">
        <FieldLabel htmlFor="adv-note">{t('order.note')}</FieldLabel>
        <TextField id="adv-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('order.notePlaceholder')} />
      </div>
      <SaveError error={give.error} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" className="min-h-[44px]" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" className="min-h-[44px] font-bold" disabled={!tailorId || value <= 0 || give.isPending}>
          {give.isPending ? t('common.saving') : t('payroll.saveAdvance')}
        </Button>
      </div>
    </form>
  )
}
