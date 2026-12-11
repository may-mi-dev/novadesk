import { sql } from 'drizzle-orm'
import type { Db } from '../../db/client'
import { tickets } from '../../db/schema'

const PREFIX = 'ND-'

/**
 * หาเลข Ticket ถัดไปจากเลขที่มากที่สุดในระบบ เช่น ND-2044 → ND-2045
 * เทียบเป็นตัวเลข ไม่ใช่ข้อความ เพราะ "ND-999" มากกว่า "ND-1000" เมื่อเรียงแบบข้อความ (Issue #1)
 */
export const nextTicketCode = async (db: Db) => {
  const [row] = await db
    .select({
      maxNumber: sql<
        number | null
      >`max(cast(substr(${tickets.code}, ${PREFIX.length + 1}) as integer))`
    })
    .from(tickets)
  return `${PREFIX}${(row?.maxNumber ?? 0) + 1}`
}
