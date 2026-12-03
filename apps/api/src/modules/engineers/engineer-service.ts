import { eq } from 'drizzle-orm'
import type { Db } from '../../db/client'
import { engineers, sites } from '../../db/schema'
import { notFound } from '../../lib/errors'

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
