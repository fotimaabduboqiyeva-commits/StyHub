// Entry point: npm run server
import { startServer } from './app.js'

try {
  const running = await startServer()
  console.log(`STYLEHUB server listening on port ${running.port} (database: ${running.cfg.dbPath})`)

  let stopping = false
  const stop = async (signal) => {
    if (stopping) return
    stopping = true
    console.log(`${signal} received, shutting down...`)
    try {
      await running.close()
      process.exit(0)
    } catch (err) {
      console.error('Shutdown failed:', err.message)
      process.exit(1)
    }
  }
  process.on('SIGINT', () => stop('SIGINT'))
  process.on('SIGTERM', () => stop('SIGTERM'))
} catch (err) {
  console.error(`Could not start the server: ${err.message}`)
  process.exit(1)
}
