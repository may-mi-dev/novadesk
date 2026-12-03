import { asc, eq } from 'drizzle-orm'
import type { Db } from '../../db/client'
import { contracts, customers, sites } from '../../db/schema'
import { notFound } from '../../lib/errors'

// Service รับ db ผ่านพารามิเตอร์ (Dependency Injection) เพื่อให้เทสต์ใช้ฐานข้อมูล in-memory ได้

export const listCustomers = (db: Db) => db.select().from(customers).orderBy(asc(customers.name))

export const getCustomer = async (db: Db, id: string) => {
  const [customer] = await db.select().from(customers).where(eq(customers.id, id))
  if (!customer) throw notFound(`ไม่พบลูกค้ารหัส ${id} ตรวจรหัสลูกค้าอีกครั้ง`)

  const [customerContracts, customerSites] = await Promise.all([
    db.select().from(contracts).where(eq(contracts.customerId, id)).orderBy(asc(contracts.number)),
    db.select().from(sites).where(eq(sites.customerId, id)).orderBy(asc(sites.name))
  ])

  return { ...customer, contracts: customerContracts, sites: customerSites }
}
