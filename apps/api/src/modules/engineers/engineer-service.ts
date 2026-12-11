import { and, asc, eq, ne } from 'drizzle-orm'
import type { Db } from '../../db/client'
import { engineers, sites } from '../../db/schema'
import { notFound } from '../../lib/errors'
import type { ListEngineersQuery } from './engineer-schema'

export const getEngineer = async (db: Db, id: string) => {
  const [row] = await db
    .select({ engineer: engineers, site: sites })
    .from(engineers)
    .leftJoin(sites, eq(engineers.currentSiteId, sites.id))
    .where(eq(engineers.id, id))
  if (!row) throw notFound(`ไม่พบช่างรหัส ${id} ตรวจรหัสช่างอีกครั้ง`)
  return {
    ...row.engineer,
    currentSite: row.site ? { id: row.site.id, name: row.site.name } : null
  }
}

/** รายชื่อช่างที่พร้อมรับงาน (สถานะไม่ใช่ off) กรองตามทีมได้ เรียงตามทีมแล้วตามชื่อ */
export const listEngineers = async (db: Db, query: ListEngineersQuery = {}) =>
  db
    .select({
      id: engineers.id,
      name: engineers.name,
      initials: engineers.initials,
      team: engineers.team,
      status: engineers.status
    })
    .from(engineers)
    .where(
      and(ne(engineers.status, 'off'), query.team ? eq(engineers.team, query.team) : undefined)
    )
    .orderBy(asc(engineers.team), asc(engineers.name))
