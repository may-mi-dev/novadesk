import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { dirname } from 'node:path'
import { loadEnv } from '../lib/env'
import { applyMigrations, createDb, openSqlite, resolveDbFile } from './client'
import { seedDev } from './seed'

// npm run db:reset: ลบฐานข้อมูลเดิม สร้างใหม่จาก Migration ทั้งหมด แล้วใส่ข้อมูลตั้งต้น
// ใช้กับฐานข้อมูลพัฒนาเท่านั้น ข้อมูลที่แก้ไว้ในเครื่องจะหายทั้งหมด

const env = loadEnv()
const file = resolveDbFile(env.dbFileName)

mkdirSync(dirname(file), { recursive: true })
for (const suffix of ['', '-wal', '-shm']) {
  if (existsSync(file + suffix)) rmSync(file + suffix)
}

const sqlite = openSqlite(env.dbFileName)
const migrations = applyMigrations(sqlite)
const result = await seedDev(createDb(sqlite))
sqlite.close()

console.log(`สร้างฐานข้อมูลใหม่ที่ ${file}`)
console.log(`รัน Migration ${migrations.length} ไฟล์: ${migrations.join(', ')}`)
console.log(`ใส่ข้อมูลตั้งต้นแล้ว: Ticket ${result.tickets} รายการ`)
