// Creating the first administrator (used by `npm run admin:create` and the ADMIN_USERNAME bootstrap).
import { hashPassword } from './security.js'
import { transaction } from './db.js'
import { normalizeUsername, usernameError, passwordError } from './validate.js'

// Creates an admin, or promotes (and unblocks) an existing user, and sets the password.
// Returns 'created' or 'promoted'. Throws Error with a readable message when the input is not valid.
export async function ensureAdmin(db, rawUsername, password) {
  const username = normalizeUsername(rawUsername)
  const problem = usernameError(username) ?? passwordError(password)
  if (problem) throw new Error(problem)
  const hash = await hashPassword(password)
  const now = new Date().toISOString()
  return transaction(db, () => {
    const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username)
    if (existing) {
      db.prepare("UPDATE users SET role = 'admin', status = 'active', password_hash = ? WHERE id = ?").run(hash, existing.id)
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(existing.id)
      return 'promoted'
    }
    db.prepare(
      "INSERT INTO users (username, display_name, role, status, password_hash, created_at) VALUES (?, ?, 'admin', 'active', ?, ?)",
    ).run(username, username, hash, now)
    return 'created'
  })
}

export function hasAdmin(db) {
  return db.prepare("SELECT 1 AS x FROM users WHERE role = 'admin' AND status = 'active' LIMIT 1").get() !== undefined
}
