import { defineConfig } from 'drizzle-kit'

// ใช้สร้าง Migration ใหม่จาก src/db/schema.ts ด้วย npm run db:generate
// ห้ามแก้ไฟล์ Migration ที่มีอยู่แล้วในโฟลเดอร์ drizzle/
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/db/schema.ts',
  out: './drizzle'
})
