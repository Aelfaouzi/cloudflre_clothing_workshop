import { createMiddleware } from 'hono/factory'
import { HTTPException } from 'hono/http-exception'
import { verifyToken } from '@clerk/backend'
import type { AppContext } from '../types'

/** Shared workspace used by everyone while login is switched off. */
export const PUBLIC_TENANT_ID = 'public'

export const authMiddleware = createMiddleware<AppContext>(async (c, next) => {
  // Login switched off (AUTH_ENABLED = "false" in wrangler.toml): everyone shares one workspace
  if (c.env.AUTH_ENABLED === 'false') {
    c.set('userId', PUBLIC_TENANT_ID)
    c.set('tenantId', PUBLIC_TENANT_ID)
    await next()
    return
  }

  const authHeader = c.req.header('Authorization')
  if (!authHeader?.startsWith('Bearer ')) {
    throw new HTTPException(401, { message: 'Missing or invalid authorization header' })
  }

  const token = authHeader.slice(7)

  try {
    const payload = await verifyToken(token, {
      secretKey: c.env.CLERK_SECRET_KEY,
      jwtKey: c.env.CLERK_JWT_KEY,
    })

    c.set('userId', payload.sub)
    c.set('tenantId', payload.sub)

    await next()
  } catch (err) {
    console.error('[auth] verifyToken failed:', err)
    throw new HTTPException(401, { message: 'Invalid or expired token' })
  }
})
