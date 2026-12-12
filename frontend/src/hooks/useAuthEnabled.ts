import { useAuth } from '@clerk/clerk-react'
import { AUTH_ENABLED } from '@/lib/auth-config'

export function useAuthEnabled() {
  // AUTH_ENABLED is a build-time constant, so this early return never changes hook order
  if (!AUTH_ENABLED) return true
  const { isLoaded, isSignedIn } = useAuth()
  return isLoaded && !!isSignedIn
}
