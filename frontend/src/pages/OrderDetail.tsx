import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Ban, Pencil, RotateCcw, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import CostTable from '@/components/orders/CostTable'
import CuttingStep from '@/components/orders/CuttingStep'
import DeliveryStep from '@/components/orders/DeliveryStep'
import FabricStep from '@/components/orders/FabricStep'
import OrderForm from '@/components/orders/OrderForm'
import ProgressStep from '@/components/orders/ProgressStep'
import TeamOnOrder from '@/components/orders/TeamOnOrder'
import { CostSummary, PieceLocations, StepTracker } from '@/components/orders/OrderAside'
import { SizeGridView } from '@/components/orders/SizeGrid'
import { SaveError, StepCard } from '@/components/orders/parts'
import { useDeleteOrder, useOrder, useOrderAction } from '@/hooks/useOrders'
import { useTailors } from '@/hooks/useTailors'
import { ordersApi } from '@/lib/api'
import { fmtDay, fmtFullDate, fmtNum, todayISO } from '@/lib/format'
import type { LoggedStep, OrderDetail as Order, StepKey, StepState } from '@/types'

export default function OrderDetail() {
  const { id = '' } = useParams()
  const { t } = useTranslation('common')
  const { data: order, isLoading, error } = useOrder(id)

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24" />
        <Skeleton className="h-14" />
        <Skeleton className="h-64" />
      </div>
    )
  }
  if (error || !order) {
    return (
      <div className="space-y-4">
        <Link to="/orders" className="font-bold text-primary">← {t('nav.orders')}</Link>
        <SaveError error={error ?? t('alerts.failedLoad')} />
      </div>
    )
  }
  return <OrderPage order={order} />
}

function OrderPage({ order }: { order: Order }) {
  const { t } = useTranslation('common')
  const { data: allEmployees = [] } = useTailors()
  const employees = allEmployees.filter((e) => e.isActive)
  const [editing, setEditing] = useState(false)
  const [confirm, setConfirm] = useState<'cancel' | 'delete' | null>(null)
  const edit = useOrderAction(order.id)
  const status = useOrderAction(order.id)
  const del = useDeleteOrder()
  const navigate = useNavigate()

  const { summary } = order
  const readOnly = order.status === 'CANCELED'
  const step = (key: StepKey) => summary.steps.find((s) => s.key === key)!
  const logged = (key: LoggedStep) => step(key) as StepState & { key: LoggedStep }
  const late = order.status === 'ACTIVE' && !!order.dueDate && order.dueDate < todayISO()
  const nothingSaved =
    order.progress.length === 0 && order.deliveries.length === 0 && order.fabrics.every((f) => f.piecesCut === 0 && f.metersUsed === 0 && f.metersWasted === 0)

  const setStatus = async (next: 'ACTIVE' | 'CANCELED') => {
    try {
      await status.mutateAsync(() => ordersApi.update(order.id, { status: next }))
      setConfirm(null)
    } catch {
      /* shown in dialog / banner */
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 space-y-1">
          <p className="text-sm text-muted-foreground">
            <Link to="/orders" className="font-bold text-primary">{t('nav.orders')}</Link> /{' '}
            <span className="font-mono">{order.orderNumber}</span>
          </p>
          <h1 className="text-3xl font-extrabold tracking-tight">
            {order.designName} · {t('order.piecesTotal', { n: fmtNum(summary.totalPieces) })}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t(`models.${order.modelType}`)} · {t('order.forStore', { store: order.storeName })} ·{' '}
            {t('order.ordered', { date: fmtDay(order.createdAt) })}
            {order.dueDate && (
              <>
                {' · '}
                <span className={late ? 'font-bold text-danger' : undefined}>
                  {t('order.due', { date: fmtFullDate(order.dueDate) })}
                  {late && ` · ${t('orders.late')}`}
                </span>
              </>
            )}
          </p>
          {order.status === 'COMPLETED' && (
            <p className="inline-flex rounded-full bg-ok-soft px-3 py-1 text-sm font-extrabold text-ok">{t('order.completed')}</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {!readOnly && (
            <Button variant="outline" className="min-h-[44px] font-bold" onClick={() => setEditing(true)}>
              <Pencil className="h-4 w-4" />
              {t('order.editOrder')}
            </Button>
          )}
          {readOnly ? (
            <Button className="min-h-[44px] font-bold" onClick={() => void setStatus('ACTIVE')} disabled={status.isPending}>
              <RotateCcw className="h-4 w-4" />
              {t('order.reopen')}
            </Button>
          ) : (
            <Button variant="outline" className="min-h-[44px] font-bold" onClick={() => setConfirm('cancel')}>
              <Ban className="h-4 w-4" />
              {t('order.cancel')}
            </Button>
          )}
          {nothingSaved && (
            <Button
              variant="outline"
              className="min-h-[44px] font-bold text-danger hover:bg-danger-soft hover:text-danger"
              onClick={() => setConfirm('delete')}
            >
              <Trash2 className="h-4 w-4" />
              {t('order.delete')}
            </Button>
          )}
        </div>
      </div>

      {readOnly && (
        <p role="status" className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-semibold text-danger">
          {t('order.canceledBanner')}
        </p>
      )}
      <SaveError error={status.error} />

      <StepTracker steps={summary.steps} current={order.status === 'ACTIVE' ? summary.currentStep : null} />

      <div className="grid items-start gap-6 2xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          <FabricStep order={order} step={step('FABRIC')} readOnly={readOnly} />

          <StepCard
            step="ORDER"
            number={2}
            status={step('ORDER').status}
            actions={
              !readOnly && (
                <Button variant="outline" size="sm" className="min-h-[44px]" onClick={() => setEditing(true)}>
                  <Pencil className="h-4 w-4" />
                  {t('common.edit')}
                </Button>
              )
            }
          >
            <SizeGridView lines={order.lines} />
            {order.notes && <p className="text-sm text-muted-foreground">{order.notes}</p>}
          </StepCard>

          <CuttingStep order={order} step={step('CUTTING')} readOnly={readOnly} />

          <ProgressStep order={order} step={logged('BRODERIE')} readOnly={readOnly} employees={employees} optional>
            <CostTable order={order} step="BRODERIE" readOnly={readOnly} />
          </ProgressStep>

          <ProgressStep order={order} step={logged('SFIFA')} readOnly={readOnly} employees={employees} optional>
            <CostTable order={order} step="SFIFA" readOnly={readOnly} />
          </ProgressStep>

          <ProgressStep order={order} step={logged('SEWING')} readOnly={readOnly} employees={employees} />
          <ProgressStep order={order} step={logged('IRONING')} readOnly={readOnly} employees={employees} />
          <ProgressStep order={order} step={logged('QC')} readOnly={readOnly} employees={employees} />
          <ProgressStep order={order} step={logged('PACKAGING')} readOnly={readOnly} employees={employees}>
            <CostTable order={order} step="PACKAGING" readOnly={readOnly} />
          </ProgressStep>

          <DeliveryStep order={order} step={step('DELIVERY')} readOnly={readOnly} />

          <TeamOnOrder order={order} employees={employees} readOnly={readOnly} />

          <section className="rounded-xl border bg-card p-4 md:p-5">
            <CostTable order={order} step="OTHER" readOnly={readOnly} />
          </section>
        </div>

        <aside className="order-first grid gap-4 md:grid-cols-2 2xl:sticky 2xl:top-4 2xl:order-none 2xl:grid-cols-1">
          <CostSummary summary={summary} />
          <PieceLocations summary={summary} />
        </aside>
      </div>

      {/* Edit order (header + colors and sizes) */}
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="max-h-[92vh] w-[calc(100vw-1rem)] max-w-5xl overflow-y-auto rounded-xl">
          <DialogHeader>
            <DialogTitle>{t('order.editOrder')}</DialogTitle>
            <DialogDescription>{order.orderNumber}</DialogDescription>
          </DialogHeader>
          {editing && (
            <OrderForm
              order={order}
              submitLabel={() => t('common.save')}
              pending={edit.isPending}
              error={edit.error}
              onCancel={() => setEditing(false)}
              onSubmit={async (input) => {
                await edit.mutateAsync(() => ordersApi.update(order.id, input))
                setEditing(false)
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Cancel / delete confirmation */}
      <Dialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-sm rounded-xl">
          <DialogHeader>
            <DialogTitle>{confirm === 'delete' ? t('order.delete') : t('order.cancel')}</DialogTitle>
            <DialogDescription>{confirm === 'delete' ? t('order.deleteConfirm') : t('order.cancelConfirm')}</DialogDescription>
          </DialogHeader>
          <SaveError error={confirm === 'delete' ? del.error : status.error} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" className="min-h-[44px]" onClick={() => setConfirm(null)}>
              {t('common.back')}
            </Button>
            <Button
              variant="destructive"
              className="min-h-[44px]"
              disabled={del.isPending || status.isPending}
              onClick={async () => {
                if (confirm === 'delete') {
                  try {
                    await del.mutateAsync(order.id)
                    navigate('/orders')
                  } catch {
                    /* shown above */
                  }
                } else {
                  await setStatus('CANCELED')
                }
              }}
            >
              {confirm === 'delete' ? t('common.delete') : t('order.cancel')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
