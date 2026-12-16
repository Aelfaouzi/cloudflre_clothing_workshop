import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { SaveError } from '@/components/orders/parts'
import { useOrders } from '@/hooks/useOrders'
import { fmtDay, fmtFullDate, fmtNum, todayISO } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { OrderListItem, OrderStatus, StepState } from '@/types'

type Tab = OrderStatus | 'ALL'
const TABS: Tab[] = ['ACTIVE', 'COMPLETED', 'CANCELED', 'ALL']

export default function Orders() {
  const { t } = useTranslation('common')
  const navigate = useNavigate()
  const [tab, setTab] = useState<Tab>('ACTIVE')
  const { data: orders = [], isLoading, error } = useOrders()

  const shown = tab === 'ALL' ? orders : orders.filter((o) => o.status === tab)
  const count = (s: Tab) => (s === 'ALL' ? orders.length : orders.filter((o) => o.status === s).length)

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">{t('orders.title')}</h1>
          <p className="text-sm text-muted-foreground">
            {t('orders.subtitle')} · {fmtFullDate(todayISO())}
          </p>
        </div>
        <Button asChild className="min-h-[48px] px-5 text-base font-bold">
          <Link to="/orders/new">
            <Plus className="h-5 w-5" />
            {t('orders.new')}
          </Link>
        </Button>
      </div>

      <div role="tablist" aria-label={t('orders.title')} className="flex flex-wrap gap-2">
        {TABS.map((s) => (
          <button
            key={s}
            role="tab"
            type="button"
            aria-selected={tab === s}
            onClick={() => setTab(s)}
            className={cn(
              'min-h-[44px] rounded-full border px-4 text-sm font-bold transition-colors',
              tab === s ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-muted',
            )}
          >
            {t(`orders.tabs.${s}`)} <span className="opacity-70 tabular">{fmtNum(count(s))}</span>
          </button>
        ))}
      </div>

      <SaveError error={error} />

      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-card p-10 text-center">
          <p className="text-muted-foreground">{orders.length === 0 ? t('orders.empty') : t('orders.emptyFiltered')}</p>
          {orders.length === 0 && (
            <Button asChild className="mt-4 min-h-[48px]">
              <Link to="/orders/new">{t('orders.new')}</Link>
            </Button>
          )}
        </div>
      ) : (
        <>
          {/* Phones: one card per order */}
          <ul className="space-y-3 md:hidden">
            {shown.map((o) => (
              <li key={o.id}>
                <Link to={`/orders/${o.id}`} className="block rounded-xl border bg-card p-4 no-underline active:bg-muted">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-semibold text-primary">{o.orderNumber}</p>
                      <p className="truncate text-base font-extrabold">{o.designName}</p>
                      <p className="truncate text-sm text-muted-foreground">{o.storeName}</p>
                    </div>
                    <div className="text-end">
                      <p className="text-lg font-extrabold tabular">{fmtNum(o.totalPieces)}</p>
                      <DueDate order={o} />
                    </div>
                  </div>
                  <div className="mt-3">
                    <StepLine order={o} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>

          {/* Tablets and up: table */}
          <div className="hidden overflow-x-auto rounded-xl border md:block">
            <table className="w-full border-separate border-spacing-0 bg-card text-sm">
              <thead>
                <tr>
                  {(['order', 'model', 'store', 'pieces', 'step', 'due'] as const).map((c) => (
                    <th
                      key={c}
                      scope="col"
                      className={cn(
                        'border-b bg-muted px-4 py-3 text-start text-xs font-bold uppercase tracking-wide text-muted-foreground',
                        c === 'pieces' && 'text-end',
                        c === 'step' && 'w-[34%]',
                      )}
                    >
                      {t(`orders.col.${c}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((o) => (
                  <tr
                    key={o.id}
                    onClick={() => navigate(`/orders/${o.id}`)}
                    className="cursor-pointer hover:bg-muted/60"
                  >
                    <th scope="row" className="border-b px-4 py-3 text-start">
                      <Link to={`/orders/${o.id}`} className="font-mono text-[13px] font-semibold text-primary" onClick={(e) => e.stopPropagation()}>
                        {o.orderNumber}
                      </Link>
                    </th>
                    <td className="border-b px-4 py-3">
                      <div className="font-bold">{o.designName}</div>
                      <div className="text-xs text-muted-foreground">
                        {t(`models.${o.modelType}`)} · {o.colors.join(', ')}
                      </div>
                    </td>
                    <td className="border-b px-4 py-3">{o.storeName}</td>
                    <td className="border-b px-4 py-3 text-end text-base font-extrabold tabular">{fmtNum(o.totalPieces)}</td>
                    <td className="border-b px-4 py-3"><StepLine order={o} /></td>
                    <td className="border-b px-4 py-3"><DueDate order={o} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <StepLegend />
    </div>
  )
}

/** "3. Cutting · 68 of 300 cut" and an 8-part bar. */
function StepLine({ order }: { order: OrderListItem }) {
  const { t } = useTranslation('common')
  const current = order.steps.find((s) => s.key === order.currentStep)
  return (
    <div className="space-y-1.5">
      <p className="text-sm">
        {order.status === 'CANCELED' ? (
          <span className="font-bold text-danger">{t('orders.canceled')}</span>
        ) : order.status === 'COMPLETED' || !current ? (
          <span className="font-bold text-ok">{t('orders.allDone')}</span>
        ) : (
          <>
            <strong>
              {current.number}. {t(`steps.${current.key}`)}
            </strong>
            <span className="text-muted-foreground"> · {stepText(t, current)}</span>
          </>
        )}
      </p>
      <div className="flex gap-1" aria-hidden="true">
        {order.steps.map((s) => (
          <span
            key={s.key}
            className={cn(
              'h-1.5 flex-1 rounded-full',
              s.status === 'DONE' && 'bg-ok',
              s.status === 'IN_PROGRESS' && 'bg-info',
              s.status === 'NOT_STARTED' && 'bg-border',
              s.status === 'SKIPPED' && 'bg-border/50',
            )}
          />
        ))}
      </div>
    </div>
  )
}

function stepText(t: (k: string, o?: Record<string, unknown>) => string, s: StepState) {
  return t(`stepProgress.${s.key}`, { done: fmtNum(s.done), total: fmtNum(s.total) })
}

function DueDate({ order }: { order: OrderListItem }) {
  const { t } = useTranslation('common')
  if (!order.dueDate) return <span className="text-muted-foreground">—</span>
  const late = order.status === 'ACTIVE' && order.dueDate < todayISO()
  return (
    <span className={cn('whitespace-nowrap text-sm', late ? 'font-bold text-danger' : 'text-foreground')}>
      {fmtDay(order.dueDate)}
      {late && ` · ${t('orders.late')}`}
    </span>
  )
}

function StepLegend() {
  const { t } = useTranslation('common')
  const keys = ['FABRIC', 'ORDER', 'CUTTING', 'BRODERIE', 'SFIFA', 'SEWING', 'FINISHING', 'DELIVERY'] as const
  return (
    <ol className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {keys.map((k, i) => (
        <li key={k}>
          <strong className="text-foreground">{i + 1}</strong> {t(`steps.${k}`)}
        </li>
      ))}
    </ol>
  )
}
