// SQLite (built-in node:sqlite) setup and migrations.
// To grow the schema: append a new { version, sql } to MIGRATIONS. Never edit an old one.
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'

export const MIGRATIONS = [
  {
    version: 1,
    sql: `
      CREATE TABLE users (
        id               INTEGER PRIMARY KEY AUTOINCREMENT,
        username         TEXT NOT NULL UNIQUE COLLATE NOCASE,
        display_name     TEXT NOT NULL,
        bio              TEXT NOT NULL DEFAULT '',
        photo            TEXT,
        role             TEXT NOT NULL DEFAULT 'user'   CHECK (role IN ('user', 'admin')),
        status           TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'blocked')),
        password_hash    TEXT NOT NULL,
        created_at       TEXT NOT NULL,
        last_seen_at     TEXT,
        state_json       TEXT,
        state_updated_at TEXT
      );
      CREATE INDEX idx_users_created ON users (created_at);
      CREATE INDEX idx_users_last_seen ON users (last_seen_at);

      CREATE TABLE sessions (
        token_hash   TEXT PRIMARY KEY,
        user_id      INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        created_at   TEXT NOT NULL,
        expires_at   TEXT NOT NULL,
        last_used_at TEXT NOT NULL
      );
      CREATE INDEX idx_sessions_user ON sessions (user_id);
      CREATE INDEX idx_sessions_expires ON sessions (expires_at);

      CREATE TABLE follows (
        follower_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        followee_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        created_at  TEXT NOT NULL,
        PRIMARY KEY (follower_id, followee_id),
        CHECK (follower_id <> followee_id)
      );
      CREATE INDEX idx_follows_followee ON follows (followee_id);

      CREATE TABLE messages (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        from_id    INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        to_id      INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        body       TEXT NOT NULL,
        created_at TEXT NOT NULL,
        read_at    TEXT,
        deleted_at TEXT,
        CHECK (from_id <> to_id)
      );
      CREATE INDEX idx_messages_pair ON messages (from_id, to_id, id);
      CREATE INDEX idx_messages_to ON messages (to_id, from_id, id);
      CREATE INDEX idx_messages_unread ON messages (to_id) WHERE read_at IS NULL AND deleted_at IS NULL;
      CREATE INDEX idx_messages_created ON messages (created_at);

      -- Snapshot columns (no foreign keys) so the log survives deleting an account.
      CREATE TABLE admin_log (
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        at              TEXT NOT NULL,
        admin_id        INTEGER NOT NULL,
        admin_username  TEXT NOT NULL,
        action          TEXT NOT NULL,
        target_id       INTEGER,
        target_username TEXT,
        details         TEXT
      );
    `,
  },
  {
    // Google sign-in: users.email and users.google_sub, and password_hash may be NULL.
    // SQLite cannot drop NOT NULL, so the table is rebuilt (foreign keys are switched off around it).
    version: 2,
    foreignKeysOff: true,
    sql: `
      CREATE TABLE users_new (
        id               INTEGER PRIMARY KEY AUTOINCREMENT,
        username         TEXT NOT NULL UNIQUE COLLATE NOCASE,
        display_name     TEXT NOT NULL,
        bio              TEXT NOT NULL DEFAULT '',
        photo            TEXT,
        role             TEXT NOT NULL DEFAULT 'user'   CHECK (role IN ('user', 'admin')),
        status           TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'blocked')),
        password_hash    TEXT,
        created_at       TEXT NOT NULL,
        last_seen_at     TEXT,
        state_json       TEXT,
        state_updated_at TEXT,
        email            TEXT,
        google_sub       TEXT UNIQUE
      );
      INSERT INTO users_new (id, username, display_name, bio, photo, role, status, password_hash, created_at, last_seen_at, state_json, state_updated_at)
        SELECT id, username, display_name, bio, photo, role, status, password_hash, created_at, last_seen_at, state_json, state_updated_at FROM users;
      DROP TABLE users;
      ALTER TABLE users_new RENAME TO users;
      CREATE INDEX idx_users_created ON users (created_at);
      CREATE INDEX idx_users_last_seen ON users (last_seen_at);
    `,
  },
  {
    // Activity log: sign-ups, sign-ins, failed attempts, log-outs. Snapshot columns, no foreign keys (survives deleting an account).
    version: 3,
    sql: `
      CREATE TABLE activity_log (
        id        INTEGER PRIMARY KEY AUTOINCREMENT,
        at        TEXT NOT NULL,
        kind      TEXT NOT NULL,
        user_id   INTEGER,
        username  TEXT,
        details   TEXT
      );
      CREATE INDEX idx_activity_at ON activity_log (at);
    `,
  },
]

export function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (err) {
    try {
      db.exec('ROLLBACK')
    } catch {
      /* ignore */
    }
    throw err
  }
}

export function migrate(db) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_version (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)')
  const row = db.prepare('SELECT MAX(version) AS v FROM schema_version').get()
  const current = row?.v ?? 0
  const latest = MIGRATIONS[MIGRATIONS.length - 1].version
  if (current > latest) {
    throw new Error(`Database schema version ${current} is newer than this server (${latest}). Update the server.`)
  }
  for (const m of MIGRATIONS) {
    if (m.version <= current) continue
    if (m.foreignKeysOff) db.exec('PRAGMA foreign_keys = OFF')
    try {
      transaction(db, () => {
        db.exec(m.sql)
        if (m.foreignKeysOff && db.prepare('PRAGMA foreign_key_check').all().length) throw new Error('foreign key check failed')
        db.prepare('INSERT INTO schema_version (version, applied_at) VALUES (?, ?)').run(m.version, new Date().toISOString())
      })
    } finally {
      if (m.foreignKeysOff) db.exec('PRAGMA foreign_keys = ON')
    }
  }
}

export function openDatabase(dbPath) {
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true })
  const db = new DatabaseSync(dbPath)
  db.exec('PRAGMA busy_timeout = 5000')
  db.exec('PRAGMA journal_mode = WAL')
  db.exec('PRAGMA synchronous = NORMAL')
  db.exec('PRAGMA foreign_keys = ON')
  // SQLite's lower() only knows ASCII; display names may contain Ö, Ş, Ğ, Ç and Cyrillic.
  db.function('ulower', { deterministic: true }, (v) => (v == null ? null : String(v).toLowerCase()))
  migrate(db)
  return db
}
