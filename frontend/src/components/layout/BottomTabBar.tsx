import { NavLink, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { NAV_ITEMS } from './nav'

export default function BottomTabBar() {
  const { t } = useTranslation('common')
  const { pathname } = useLocation()
  const onOrderPage = /^\/orders\/(?!new$)[^/]+$/.test(pathname)

  return (
    <nav
      className="safe-bottom fixed inset-x-0 bottom-0 z-50 flex border-t bg-card lg:hidden"
      aria-label={t('nav.main')}
    >
      {NAV_ITEMS.map(({ to, end, labelKey, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            cn(
              'flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 transition-colors',
              isActive || (to === '/orders' && onOrderPage) ? 'text-primary' : 'text-muted-foreground',
            )
          }
        >
          {({ isActive }) => (
            <>
              <Icon className="h-5 w-5" strokeWidth={isActive ? 2.5 : 1.75} />
              <span className="w-full truncate text-center text-[11px] font-semibold">{t(labelKey)}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}
