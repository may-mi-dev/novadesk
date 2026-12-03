import { asc, eq } from 'drizzle-orm'
import type { Db } from '../../db/client'
import { contracts, customers, engineers, sites, ticketEvents, tickets } from '../../db/schema'
import { notFound } from '../../lib/errors'
import { calcSla } from '../../legacy/sla'
import { sortByCodeDesc, toTicketRow } from '../../legacy/ticket-utils'
import { nextTicketCode } from './ticket-code'
import type { CreateTicketInput } from './ticket-schema'

const ticketRows = (db: Db) =>
  db
    .select({ ticket: tickets, customer: customers, contract: contracts, engineer: engineers })
    .from(tickets)
    .innerJoin(customers, eq(tickets.customerId, customers.id))
    .innerJoin(contracts, eq(tickets.contractId, contracts.id))
    .leftJoin(engineers, eq(tickets.engineerId, engineers.id))

/** รายการ Ticket ที่ยังไม่ปิด (ยังใช้ legacy/ticket-utils ประกอบแถว) */
export const listTickets = async (db: Db, now: Date) => {
  const rows = await ticketRows(db)
  const open = rows.filter((row) => row.ticket.status !== 'resolved')
  return sortByCodeDesc(open.map((row) => toTicketRow(row, now)))
}

/**
 * สร้าง Ticket ใหม่พร้อมบันทึกเหตุการณ์ "รับแจ้งเหตุ"
 *
 * ขั้นตอน
 * 1. ออกเลข Ticket ถัดไปด้วย nextTicketCode
 * 2. ตรวจว่ามีสัญญาที่ระบุ
 * 3. บันทึก Ticket สถานะ new พร้อมเวลารับแจ้ง
 * 4. บันทึกเหตุการณ์ของระบบใน ticket_events
 */
export const createTicket = async (db: Db, input: CreateTicketInput, now: Date) => {
  const reportedAt = now.toISOString()
  const code = await nextTicketCode(db)

  const [contract] = await db.select().from(contracts).where(eq(contracts.id, input.contractId))
  if (!contract) throw notFound(`ไม่พบสัญญารหัส ${input.contractId} ตรวจรหัสสัญญาอีกครั้ง`)

  const [ticket] = await db
    .insert(tickets)
    .values({
      code,
      customerId: input.customerId,
      contractId: input.contractId,
      siteId: input.siteId ?? null,
      title: input.title,
      description: input.description ?? '',
      priority: input.priority,
      requiresOnsite: input.requiresOnsite,
      status: 'new',
      reportedAt
    })
    .returning()
  if (!ticket) throw new Error('บันทึก Ticket ไม่สำเร็จ')

  await db.insert(ticketEvents).values({
    ticketId: ticket.id,
    kind: 'system',
    author: 'ระบบ',
    body: `รับแจ้งเหตุ ${ticket.code}`,
    createdAt: reportedAt
  })

  return { ...ticket, contract }
}

/** รายละเอียด Ticket พร้อมลูกค้า สัญญา หน้างาน ช่าง SLA และประวัติ */
export const getTicketByCode = async (db: Db, code: string, now: Date) => {
  const [row] = await ticketRows(db).where(eq(tickets.code, code))
  if (!row) throw notFound(`ไม่พบ Ticket ${code} ตรวจเลข Ticket อีกครั้ง`)

  const [site] = row.ticket.siteId
    ? await db.select().from(sites).where(eq(sites.id, row.ticket.siteId))
    : []
  const events = await db
    .select()
    .from(ticketEvents)
    .where(eq(ticketEvents.ticketId, row.ticket.id))
    .orderBy(asc(ticketEvents.createdAt), asc(ticketEvents.id))

  return {
    ...row.ticket,
    customer: row.customer,
    contract: row.contract,
    site: site ?? null,
    engineer: row.engineer,
    sla: calcSla(row.ticket, row.contract.tier, now),
    events
  }
}
