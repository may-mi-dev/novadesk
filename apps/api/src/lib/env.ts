import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// โหลดค่าจากไฟล์ .env ที่รากโปรเจกต์ (ถ้ามี) ด้วยความสามารถของ Node.js เอง
const ROOT_ENV = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', '.env')

export const loadEnv = () => {
  if (existsSync(ROOT_ENV)) process.loadEnvFile(ROOT_ENV)
  return {
    dbFileName: process.env.DB_FILE_NAME ?? 'data/novadesk.db',
    port: Number(process.env.PORT ?? 3000)
  }
}
