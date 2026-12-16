import { ClipboardList, Layers, PlusCircle, Settings, Users } from 'lucide-react'

/** One list of destinations for the sidebar (desktop) and the tab bar (phones). */
export const NAV_ITEMS = [
  { to: '/orders', end: true, labelKey: 'nav.orders', icon: ClipboardList },
  { to: '/orders/new', end: true, labelKey: 'nav.newOrder', icon: PlusCircle },
  { to: '/fabrics', end: false, labelKey: 'nav.fabrics', icon: Layers },
  { to: '/tailors', end: false, labelKey: 'nav.tailorsPay', icon: Users },
  { to: '/settings', end: false, labelKey: 'nav.settings', icon: Settings },
] as const
