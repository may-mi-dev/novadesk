import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { drizzle, type SqliteRemoteDatabase } from 'drizzle-orm/sqlite-proxy'
import * as schema from './schema'

// NovaDesk ใช้ SQLite ที่มากับ Node.js 24 (node:sqlite) จึงไม่ต้องติดตั้ง Native Module
// และใช้ Drizzle ORM ผ่าน sqlite-proxy เพื่อเขียน Query แบบมี Type

export type Db = SqliteRemoteDatabase<typeof schema>

const API_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
export const MIGRATIONS_DIR = join(API_ROOT, 'drizzle')

/** แปลง Path ของฐานข้อมูลให้เป็น Path เต็ม (Path สัมพัทธ์นับจากโฟลเดอร์ apps/api) */
export const resolveDbFile = (fileName: string) =>
  fileName === ':memory:' ? fileName : resolve(API_ROOT, fileName)

type QueryMethod = 'run' | 'all' | 'values' | 'get'

const runQuery = (sqlite: DatabaseSync, query: string, params: unknown[], method: QueryMethod) => {
  const statement = sqlite.prepare(query)
  const values = params as SQLInputValue[]
  if (method === 'run') {
    statement.run(...values)
    return { rows: [] }
  }
  statement.setReturnArrays(true)
  if (method === 'get') {
    // Drizzle ต้องการ rows เป็นแถวเดียว (Array ของค่า) หรือ undefined เมื่อไม่พบข้อมูล
    const row = statement.get(...values) as unknown[] | undefined
    return { rows: row as unknown[] }
  }
  return { rows: statement.all(...values) }
}

/**
 * db.batch([...]) รันทุกคำสั่งใน Transaction เดียว ถ้าคำสั่งใดล้มเหลวจะ Rollback ทั้งชุด
 * node:sqlite ทำงานแบบ Synchronous จึงไม่มีคำขออื่นแทรกระหว่าง BEGIN ถึง COMMIT
 */
export const createDb = (sqlite: DatabaseSync): Db =>
  drizzle(
    async (query, params, method) => runQuery(sqlite, query, params, method),
    async (queries) => {
      sqlite.exec('BEGIN IMMEDIATE')
      try {
        const results = queries.map(({ sql, params, method }) =>
          runQuery(sqlite, sql, params, method)
        )
        sqlite.exec('COMMIT')
        return results
      } catch (error) {
        sqlite.exec('ROLLBACK')
        throw error
      }
    },
    { schema }
  )

export const openSqlite = (fileName: string) => {
  const sqlite = new DatabaseSync(resolveDbFile(fileName))
  sqlite.exec('PRAGMA foreign_keys = ON')
  sqlite.exec('PRAGMA journal_mode = WAL')
  return sqlite
}

type JournalEntry = { idx: number; tag: string; when: number }

/**
 * รัน Migration ทุกไฟล์ใน drizzle/ ที่ยังไม่เคยรัน ตามลำดับใน meta/_journal.json
 * บันทึกประวัติในตาราง __drizzle_migrations แบบเดียวกับ Migrator ของ Drizzle
 */
export const applyMigrations = (sqlite: DatabaseSync, migrationsDir = MIGRATIONS_DIR) => {
  sqlite.exec(`CREATE TABLE IF NOT EXISTS __drizzle_migrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    hash TEXT NOT NULL,
    created_at NUMERIC
  )`)
  const journal = JSON.parse(
    readFileSync(join(migrationsDir, 'meta', '_journal.json'), 'utf8')
  ) as {
    entries: JournalEntry[]
  }
  const applied = new Set(
    sqlite
      .prepare('SELECT created_at FROM __drizzle_migrations')
      .all()
      .map((row) => Number(row.created_at))
  )
  const done: string[] = []
  for (const entry of journal.entries) {
    if (applied.has(entry.when)) continue
    const content = readFileSync(join(migrationsDir, `${entry.tag}.sql`), 'utf8')
    const hash = createHash('sha256').update(content).digest('hex')
    sqlite.exec('BEGIN')
    try {
      for (const statement of content.split('--> statement-breakpoint')) {
        if (statement.trim()) sqlite.exec(statement)
      }
      sqlite
        .prepare('INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)')
        .run(hash, entry.when)
      sqlite.exec('COMMIT')
    } catch (error) {
      sqlite.exec('ROLLBACK')
      throw error
    }
    done.push(entry.tag)
  }
  return done
}
