import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import OrderForm from '@/components/orders/OrderForm'
import { useCreateOrder } from '@/hooks/useOrders'
import { fmtNum } from '@/lib/format'

export default function NewOrder() {
  const { t } = useTranslation('common')
  const navigate = useNavigate()
  const create = useCreateOrder()

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <p className="text-sm text-muted-foreground">
          <Link to="/orders" className="font-bold text-primary">{t('nav.orders')}</Link> / {t('newOrder.crumb')}
        </p>
        <h1 className="text-3xl font-extrabold tracking-tight">{t('newOrder.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('newOrder.subtitle')}</p>
      </div>
      <div className="rounded-xl border bg-card p-4 md:p-6">
        <OrderForm
          draftKey="workshop_new_order_draft"
          submitLabel={(pieces) => t('newOrder.create', { n: fmtNum(pieces) })}
          pending={create.isPending}
          error={create.error}
          onSubmit={async (input) => {
            const order = await create.mutateAsync(input)
            navigate(`/orders/${order.id}`)
          }}
        />
      </div>
    </div>
  )
}
