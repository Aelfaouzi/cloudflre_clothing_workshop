import { NavLink, useLocation } from 'react-router-dom'
import { UserButton } from '@clerk/clerk-react'
import { useTranslation } from 'react-i18next'
import { AUTH_ENABLED } from '@/lib/auth-config'
import { cn } from '@/lib/utils'
import LanguageSwitcher from '@/components/LanguageSwitcher'
import BrandMark from './BrandMark'
import { NAV_ITEMS } from './nav'

export default function Sidebar() {
  const { t } = useTranslation('common')
  const { pathname } = useLocation()
  // An order page (/orders/:id) belongs under "Orders"
  const onOrderPage = /^\/orders\/(?!new$)[^/]+$/.test(pathname)

  return (
    <aside className="flex h-screen w-64 flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-20 shrink-0 items-center px-5 text-white">
        <BrandMark />
      </div>

      <nav className="flex-1 overflow-y-auto px-3 scrollbar-thin" aria-label={t('nav.main')}>
        <ul className="space-y-1">
          {NAV_ITEMS.map(({ to, end, labelKey, icon: Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                className={({ isActive }) => {
                  const active = isActive || (to === '/orders' && onOrderPage)
                  return cn(
                    'flex min-h-[48px] items-center gap-3 rounded-lg px-3 text-[15px] transition-colors',
                    active ? 'bg-sidebar-active font-bold text-white' : 'font-medium hover:bg-sidebar-brand/15 hover:text-sidebar-accent',
                  )
                }}
              >
                <Icon className="h-5 w-5 shrink-0" strokeWidth={1.75} />
                {t(labelKey)}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="shrink-0 space-y-1 border-t border-white/10 p-3 [&_button]:text-sidebar-foreground [&_button:hover]:bg-sidebar-brand/15 [&_button:hover]:text-sidebar-accent">
        <LanguageSwitcher />
        {AUTH_ENABLED && (
          <div className="flex min-h-[44px] items-center gap-3 rounded-lg px-3 py-2">
            <UserButton />
            <span className="text-sm">{t('nav.account')}</span>
          </div>
        )}
      </div>
    </aside>
  )
}
