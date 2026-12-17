import { UserButton } from '@clerk/clerk-react'
import { AUTH_ENABLED } from '@/lib/auth-config'
import BrandMark from './BrandMark'

export default function TopBar() {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between bg-sidebar px-4 text-white">
      <BrandMark small />
      {AUTH_ENABLED && <UserButton />}
    </header>
  )
}
