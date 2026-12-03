import { desc } from 'drizzle-orm'
import type { Db } from '../../db/client'
import { tickets } from '../../db/schema'

const PREFIX = 'ND-'

/** หาเลข Ticket ถัดไปจากเลขล่าสุดในระบบ เช่น ND-2044 → ND-2045 */
export const nextTicketCode = async (db: Db) => {
  const [last] = await db.select().from(tickets).orderBy(desc(tickets.code)).limit(1)
  if (!last) return `${PREFIX}1`
  const lastNumber = Number(last.code.slice(PREFIX.length))
  return `${PREFIX}${lastNumber + 1}`
}
