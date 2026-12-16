import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar'
import TopBar from './TopBar'
import BottomTabBar from './BottomTabBar'

export default function Layout() {
  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Desktop sidebar — visible only on lg+ */}
      <div className="hidden lg:flex lg:shrink-0">
        <Sidebar />
      </div>

      {/* Right side: top bar + scrollable content */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Mobile top bar — hidden on lg+ */}
        <div className="lg:hidden">
          <TopBar />
        </div>

        <main className="flex-1 overflow-y-auto">
          {/* pb-20 on mobile so content clears the bottom tab bar; lg overrides it */}
          <div className="mx-auto max-w-[1440px] p-4 pb-24 md:p-6 md:pb-24 lg:px-10 lg:py-8">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Mobile bottom tab bar — hidden on lg+ */}
      <BottomTabBar />
    </div>
  )
}
