import { and, asc, eq, ne, or, sql, type SQL } from 'drizzle-orm'
import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core'
import type { Db } from '../../db/client'
import {
  contracts,
  customers,
  dispatches,
  engineers,
  sites,
  ticketEvents,
  tickets
} from '../../db/schema'
import { notFound, unprocessable } from '../../lib/errors'
import { formatThaiDate, toThaiIsoDate } from '../../lib/thai-date'
import { calcSla } from '../../legacy/sla'
import { sortByCodeDesc, toTicketRow } from '../../legacy/ticket-utils'
import { isContractActive } from '../contracts/contract-service'
import { priorityLabel, statusLabel, tierLabel } from './format-ticket'
import { buildSlaSteps } from './sla-steps'
import { nextTicketCode } from './ticket-code'
import type { CreateTicketInput, ListTicketsQuery } from './ticket-schema'

const ticketRows = (db: Db) =>
  db
    .select({ ticket: tickets, customer: customers, contract: contracts, engineer: engineers })
    .from(tickets)
    .innerJoin(customers, eq(tickets.customerId, customers.id))
    .innerJoin(contracts, eq(tickets.contractId, contracts.id))
    .leftJoin(engineers, eq(tickets.engineerId, engineers.id))

// อักขระพิเศษของ LIKE ต้อง Escape เพื่อให้ค้นตามตัวอักษรจริง
const escapeLike = (value: string) => value.replace(/[\\%_]/g, (char) => `\\${char}`)

const searchCondition = (q: string): SQL | undefined => {
  const pattern = `%${escapeLike(q)}%`
  const contains = (column: AnySQLiteColumn) => sql`${column} LIKE ${pattern} ESCAPE '\\'`
  return or(
    contains(tickets.code),
    contains(tickets.title),
    contains(customers.name),
    contains(contracts.number)
  )
}

/**
 * รายการ Ticket (ยังใช้ legacy/ticket-utils ประกอบแถว)
 * ค่าเริ่มต้นคืนเฉพาะ Ticket ที่ยังไม่ปิด ถ้าระบุ status จะกรองตามสถานะนั้นแทน
 * q ค้นจากเลข Ticket, เรื่อง, ชื่อลูกค้า และเลขสัญญา
 */
export const listTickets = async (db: Db, now: Date, query: ListTicketsQuery = {}) => {
  const rows = await ticketRows(db).where(
    and(
      query.status ? eq(tickets.status, query.status) : ne(tickets.status, 'resolved'),
      query.tier ? eq(contracts.tier, query.tier) : undefined,
      query.customerId ? eq(tickets.customerId, query.customerId) : undefined,
      query.q ? searchCondition(query.q) : undefined
    )
  )
  return sortByCodeDesc(rows.map((row) => toTicketRow(row, now)))
}

/** ตรวจว่าสัญญาเป็นของลูกค้ารายนี้และยังใช้งานอยู่ ณ วันที่รับแจ้ง */
const findUsableContract = async (db: Db, input: CreateTicketInput, now: Date) => {
  const [contract] = await db.select().from(contracts).where(eq(contracts.id, input.contractId))
  if (!contract) throw notFound(`ไม่พบสัญญารหัส ${input.contractId} ตรวจรหัสสัญญาอีกครั้ง`)

  if (contract.customerId !== input.customerId) {
    throw unprocessable(
      'CONTRACT_CUSTOMER_MISMATCH',
      `บันทึกไม่ได้ สัญญา ${contract.number} ไม่ใช่สัญญาของลูกค้ารายนี้ เลือกสัญญาของลูกค้าที่แจ้งเหตุ`
    )
  }
  if (!isContractActive(contract, toThaiIsoDate(now))) {
    throw unprocessable(
      'CONTRACT_EXPIRED',
      `บันทึกไม่ได้ สัญญา ${contract.number} สิ้นสุดแล้วเมื่อ ${formatThaiDate(contract.endDate)} เลือกสัญญาที่ยังใช้งานอยู่ หรือแจ้งผู้ดูแลลูกค้า`
    )
  }
  return contract
}

/**
 * สร้าง Ticket ใหม่พร้อมบันทึกเหตุการณ์ "รับแจ้งเหตุ"
 *
 * ขั้นตอน
 * 1. ตรวจว่าสัญญาเป็นของลูกค้าและยังไม่สิ้นสุด
 * 2. ออกเลข Ticket ถัดไปด้วย nextTicketCode
 * 3. บันทึก Ticket สถานะ new พร้อมเวลารับแจ้งและช่องทางแจ้ง
 * 4. บันทึกเหตุการณ์ของระบบใน ticket_events
 */
export const createTicket = async (db: Db, input: CreateTicketInput, now: Date) => {
  const contract = await findUsableContract(db, input, now)
  const reportedAt = now.toISOString()
  const code = await nextTicketCode(db)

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
      channel: input.channel,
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
  // การส่งช่างที่ยังไม่จบ (มีได้ครั้งละ 1 รายการ) สำหรับแผงส่งช่างไปหน้างาน
  const [activeDispatch] = await db
    .select()
    .from(dispatches)
    .where(and(eq(dispatches.ticketId, row.ticket.id), ne(dispatches.status, 'done')))

  return {
    ...row.ticket,
    statusLabel: statusLabel(row.ticket.status),
    priorityLabel: priorityLabel(row.ticket.priority),
    customer: row.customer,
    contract: { ...row.contract, tierLabel: tierLabel(row.contract.tier) },
    site: site ?? null,
    engineer: row.engineer,
    sla: calcSla(row.ticket, row.contract.tier, now),
    slaSteps: buildSlaSteps(row.ticket, row.contract.tier),
    activeDispatch: activeDispatch ?? null,
    events
  }
}
