import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuth, SignIn, SignUp } from '@clerk/clerk-react'
import { setAuthTokenGetter } from '@/lib/api'
import Layout from '@/components/layout/Layout'
import Orders from '@/pages/Orders'
import NewOrder from '@/pages/NewOrder'
import OrderDetail from '@/pages/OrderDetail'
import Fabrics from '@/pages/Fabrics'
import Tailors from '@/pages/Tailors'
import Settings from '@/pages/Settings'
import { AUTH_ENABLED } from '@/lib/auth-config'

function AuthBridge() {
  const { getToken } = useAuth()

  useEffect(() => {
    setAuthTokenGetter(() => getToken())
  }, [getToken])

  return null
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  if (!AUTH_ENABLED) return <>{children}</>
  return <SignedInOnly>{children}</SignedInOnly>
}

function SignedInOnly({ children }: { children: React.ReactNode }) {
  const { isSignedIn, isLoaded } = useAuth()

  if (!isLoaded) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    )
  }

  if (!isSignedIn) {
    return <Navigate to="/sign-in" replace />
  }

  return <>{children}</>
}

function PublicRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route index element={<Navigate to="/orders" replace />} />
        <Route path="orders" element={<Orders />} />
        <Route path="orders/new" element={<NewOrder />} />
        <Route path="orders/:id" element={<OrderDetail />} />
        {/* Old links: the job board and dashboard were replaced by orders */}
        <Route path="dashboard" element={<Navigate to="/orders" replace />} />
        <Route path="jobs" element={<Navigate to="/orders" replace />} />
        <Route path="fabrics" element={<Fabrics />} />
        <Route path="tailors" element={<Tailors />} />
        <Route path="settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/orders" replace />} />
    </Routes>
  )
}

export default function App() {
  if (!AUTH_ENABLED) {
    return (
      <BrowserRouter>
        <PublicRoutes />
      </BrowserRouter>
    )
  }

  return (
    <BrowserRouter>
      <AuthBridge />
      <Routes>
        <Route
          path="/sign-in"
          element={
            <div className="flex min-h-screen items-center justify-center bg-muted/30">
              <SignIn routing="hash" signUpUrl="/sign-up" fallbackRedirectUrl="/orders" />
            </div>
          }
        />
        <Route
          path="/sign-up"
          element={
            <div className="flex min-h-screen items-center justify-center bg-muted/30">
              <SignUp routing="hash" signInUrl="/sign-in" fallbackRedirectUrl="/orders" />
            </div>
          }
        />
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/orders" replace />} />
          <Route path="orders" element={<Orders />} />
          <Route path="orders/new" element={<NewOrder />} />
          <Route path="orders/:id" element={<OrderDetail />} />
          {/* Old links: the job board and dashboard were replaced by orders */}
          <Route path="dashboard" element={<Navigate to="/orders" replace />} />
          <Route path="jobs" element={<Navigate to="/orders" replace />} />
          <Route path="fabrics" element={<Fabrics />} />
          <Route path="tailors" element={<Tailors />} />
          <Route path="settings" element={<Settings />} />
        </Route>
        <Route path="*" element={<Navigate to="/sign-in" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
