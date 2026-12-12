/**
 * Login switch.
 *
 * false → the app is publicly accessible: no sign-in page, no Clerk, everyone
 *         shares one workspace. Must match AUTH_ENABLED in backend/wrangler.toml.
 * true  → Clerk sign-in is required and each user gets their own workspace.
 */
export const AUTH_ENABLED = false
