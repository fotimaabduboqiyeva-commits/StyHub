// Settings: explicit options win, then environment variables, then defaults.
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))

export const SESSION_MS = 30 * 24 * 60 * 60 * 1000

export function resolveConfig(options = {}, env = process.env) {
  const port = options.port ?? Number(env.PORT ?? 5191)
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error(`Invalid PORT: ${env.PORT}`)
  return {
    port,
    host: options.host ?? env.HOST ?? '0.0.0.0',
    dbPath: options.dbPath ?? env.DB_PATH ?? path.join(here, 'data', 'stylehub.db'),
    distDir: options.distDir ?? path.resolve(here, '..', 'dist'),
    cookieSecure: options.cookieSecure ?? env.COOKIE_SECURE === '1',
    trustProxy: options.trustProxy ?? env.TRUST_PROXY === '1',
    adminUsername: options.adminUsername ?? env.ADMIN_USERNAME ?? '',
    adminPassword: options.adminPassword ?? env.ADMIN_PASSWORD ?? '',
    googleClientId: (options.googleClientId ?? env.GOOGLE_CLIENT_ID ?? '').trim() || null,
    googleKeyFetcher: options.googleKeyFetcher ?? null,
    wsSessionCheckMs: options.wsSessionCheckMs ?? 60_000, // how often open WebSockets re-check their session
    limits: {
      loginIp: 30, // failed logins per IP per window
      loginUser: 8, // failed logins per username per window
      loginWindowMs: 15 * 60 * 1000,
      registerIp: 20, // register attempts per IP per window
      registerUser: 10, // register attempts per username per window
      registerWindowMs: 60 * 60 * 1000,
      password: 5, // wrong current passwords per user per window (password change, account deletion)
      passwordWindowMs: 15 * 60 * 1000,
      messages: 30, // messages per user per minute
      messagesWindowMs: 60 * 1000,
      ...options.limits,
    },
  }
}
