// Usage: npm run admin:create -- <username> <password>
// (the password may also come from the ADMIN_PASSWORD environment variable, which keeps it out of shell history)
import { resolveConfig } from './config.js'
import { openDatabase } from './db.js'
import { ensureAdmin } from './admin-tools.js'

const [username, argPassword] = process.argv.slice(2)
const password = argPassword ?? process.env.ADMIN_PASSWORD

if (!username || !password) {
  console.error('Usage: npm run admin:create -- <username> <password>')
  console.error('       (or set ADMIN_PASSWORD and pass only the username)')
  process.exit(1)
}

let db
try {
  db = openDatabase(resolveConfig().dbPath)
  const result = await ensureAdmin(db, username, password)
  console.log(`Administrator "${username.toLowerCase()}" ${result}. Old sessions of this account were ended.`)
} catch (err) {
  console.error(`Could not create the administrator: ${err.message}`)
  process.exitCode = 1
} finally {
  db?.close()
}
