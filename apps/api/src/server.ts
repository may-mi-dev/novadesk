import { existsSync } from 'node:fs'
import { serve } from '@hono/node-server'
import { createApp } from './app'
import { createDb, openSqlite, resolveDbFile } from './db/client'
import { loadEnv } from './lib/env'

const env = loadEnv()
const dbFile = resolveDbFile(env.dbFileName)

if (!existsSync(dbFile)) {
  console.error(
    `ไม่พบฐานข้อมูล ${dbFile}\nรัน npm run db:reset ที่รากโปรเจกต์ก่อน แล้วเปิด npm run dev อีกครั้ง`
  )
  process.exit(1)
}

const db = createDb(openSqlite(env.dbFileName))
const app = createApp({ db })

serve({ fetch: app.fetch, port: env.port }, (info) => {
  console.log(`NovaDesk API พร้อมใช้งานที่ http://localhost:${info.port}/api`)
})
