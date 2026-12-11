import { and, eq, ne } from 'drizzle-orm'
import type { Db } from '../../db/client'
import {
  contracts,
  dispatches,
  engineers,
  sites,
  ticketEvents,
  tickets,
  type ContractTier,
  type DispatchStatus,
  type Engineer,
  type Site,
  type Ticket
} from '../../db/schema'
import { AppError, notFound, unprocessable } from '../../lib/errors'
import { calcSla } from '../../legacy/sla'
import type { CreateDispatchInput, UpdateDispatchInput } from './dispatch-schema'
import { etaMinutes, haversineKm } from './eta'

/** ลำดับสถานะที่เดินได้ทางเดียว */
const NEXT_STATUS: Record<DispatchStatus, DispatchStatus | null> = {
  assigned: 'en_route',
  en_route: 'onsite',
  onsite: 'done',
  done: null
}

const conflict = (code: string, message: string) => new AppError(409, code, message)

const findTicket = async (db: Db, code: string) => {
  const [row] = await db
    .select({ ticket: tickets, tier: contracts.tier })
    .from(tickets)
    .innerJoin(contracts, eq(tickets.contractId, contracts.id))
    .where(eq(tickets.code, code))
  if (!row) throw notFound(`ไม่พบ Ticket ${code} ตรวจเลข Ticket อีกครั้ง`)
  return row
}

const assertOnsiteRequired = (ticket: Ticket) => {
  if (!ticket.requiresOnsite) {
    throw unprocessable(
      'ONSITE_NOT_REQUIRED',
      `ส่งช่างไม่ได้ Ticket ${ticket.code} ไม่ได้ระบุว่าต้องไปหน้างาน แก้ไขจากระยะไกล หรือแก้ Ticket ให้ระบุว่าต้องไปหน้างานก่อน`
    )
  }
}

/**
 * เวลาที่เหลือ (นาที) ของขั้น "ถึงหน้างาน" ใช้ Logic SLA เดิมใน legacy/sla.ts ไปก่อน (AC-4)
 * calcSla คืนเวลาของขั้นถัดไป จึงส่ง Ticket ในรูปที่ขั้นถัดไปคือ "ถึงหน้างาน" เสมอ
 * (ตอบรับแล้ว ไม่หยุดนับ และยังไม่ถึงหน้างาน) Day 3 จะแทนด้วย SLA Engine ที่นับเวลาทำการ
 */
const onsiteRemainingMinutes = (ticket: Ticket, tier: ContractTier, now: Date): number =>
  calcSla(
    {
      ...ticket,
      status: 'in_progress',
      priority: Math.min(ticket.priority, 3),
      requiresOnsite: true,
      acknowledgedAt: ticket.acknowledgedAt ?? ticket.reportedAt,
      onsiteAt: null
    },
    tier,
    now
  ).remainingMinutes

/** ช่างที่กำลังเดินทางหรืออยู่ที่หน้างานของลูกค้ารายเดียวกัน ใช้หน้างานนั้นเป็นจุดเริ่ม (AC-3) */
const startingPoint = (engineer: Engineer, currentSite: Site | null, customerId: string) => {
  const sameCustomer =
    (engineer.status === 'en_route' || engineer.status === 'onsite') &&
    currentSite !== null &&
    currentSite.customerId === customerId
  return {
    sameCustomer,
    origin: sameCustomer && currentSite ? currentSite : engineer
  }
}

/**
 * แนะนำช่างสำหรับ Ticket (AC-1 ถึง AC-4)
 *
 * 1. ตรวจว่า Ticket ต้องไปหน้างานและมีหน้างาน
 * 2. คำนวณ ETA ของช่างทุกคนที่ไม่ใช่ off เทียบเวลาที่เหลือของขั้นถึงหน้างาน
 * 3. เรียงช่างลูกค้าเดียวกันที่ทัน SLA ขึ้นก่อน ที่เหลือเรียงตาม ETA แล้วตาม id
 */
export const suggestEngineers = async (db: Db, code: string, now: Date) => {
  const { ticket, tier } = await findTicket(db, code)
  assertOnsiteRequired(ticket)

  const [site] = ticket.siteId
    ? await db.select().from(sites).where(eq(sites.id, ticket.siteId))
    : []
  if (!site) {
    throw unprocessable(
      'SITE_REQUIRED',
      `แนะนำช่างไม่ได้ Ticket ${ticket.code} ยังไม่ระบุหน้างาน ระบุหน้างานก่อนเพื่อคำนวณระยะทาง`
    )
  }

  const remaining = onsiteRemainingMinutes(ticket, tier, now)
  const rows = await db
    .select({ engineer: engineers, currentSite: sites })
    .from(engineers)
    .leftJoin(sites, eq(engineers.currentSiteId, sites.id))
    .where(ne(engineers.status, 'off'))

  const items = rows.map(({ engineer, currentSite }) => {
    const { sameCustomer, origin } = startingPoint(engineer, currentSite, ticket.customerId)
    const distanceKm = haversineKm(origin, site)
    const eta = etaMinutes(distanceKm, engineer.status)
    const fitsSla = eta <= remaining
    return {
      engineerId: engineer.id,
      name: engineer.name,
      initials: engineer.initials,
      team: engineer.team,
      status: engineer.status,
      currentSite: currentSite ? { id: currentSite.id, name: currentSite.name } : null,
      sameCustomer,
      distanceKm: Math.round(distanceKm * 10) / 10,
      etaMinutes: eta,
      fitsSla,
      lateByMinutes: fitsSla ? null : eta - remaining
    }
  })

  const priorityGroup = (item: (typeof items)[number]) =>
    item.sameCustomer && item.fitsSla ? 0 : 1
  items.sort(
    (a, b) =>
      priorityGroup(a) - priorityGroup(b) ||
      a.etaMinutes - b.etaMinutes ||
      a.engineerId.localeCompare(b.engineerId)
  )

  return { ticketCode: ticket.code, onsiteRemainingMinutes: remaining, items }
}

const addSystemEvent = (db: Db, ticketId: number, body: string, now: Date) =>
  db.insert(ticketEvents).values({
    ticketId,
    kind: 'system',
    author: 'ระบบ',
    body,
    createdAt: now.toISOString()
  })

/**
 * ส่งช่างไปหน้างาน (AC-5)
 *
 * ตรวจตามลำดับ: Ticket → ต้องไปหน้างาน → ยังไม่ปิด → ช่าง → ไม่มีการส่งช่างที่ยังไม่จบ
 * แล้วบันทึก Dispatch สถานะ assigned, ผูกช่างกับ Ticket และเพิ่มเหตุการณ์
 */
export const createDispatch = async (
  db: Db,
  code: string,
  input: CreateDispatchInput,
  now: Date
) => {
  const { ticket } = await findTicket(db, code)
  assertOnsiteRequired(ticket)
  if (ticket.status === 'resolved') {
    throw unprocessable(
      'TICKET_RESOLVED',
      `ส่งช่างไม่ได้ Ticket ${ticket.code} แก้ไขเสร็จแล้ว ถ้าปัญหากลับมาให้รับแจ้งเหตุเป็น Ticket ใหม่`
    )
  }

  const [engineer] = await db.select().from(engineers).where(eq(engineers.id, input.engineerId))
  if (!engineer) throw notFound(`ไม่พบช่างรหัส ${input.engineerId} เลือกช่างจากรายการที่ระบบแนะนำ`)
  if (engineer.status === 'off') {
    throw unprocessable(
      'ENGINEER_OFF',
      `ส่ง${engineer.name}ไม่ได้ เพราะไม่ได้เข้างานวันนี้ เลือกช่างคนอื่นจากรายการที่ระบบแนะนำ`
    )
  }

  const [active] = await db
    .select()
    .from(dispatches)
    .where(and(eq(dispatches.ticketId, ticket.id), ne(dispatches.status, 'done')))
  if (active) {
    throw conflict(
      'DISPATCH_ALREADY_ACTIVE',
      `ส่งช่างไม่ได้ Ticket ${ticket.code} มีการส่งช่างที่ยังไม่จบอยู่แล้ว (สถานะ ${active.status}) ติดตามการส่งช่างเดิมให้จบก่อน`
    )
  }

  // บันทึก Dispatch ผูกช่างกับ Ticket และเพิ่มเหตุการณ์ใน Transaction เดียว (db.batch)
  const [[dispatch]] = await db.batch([
    db
      .insert(dispatches)
      .values({
        ticketId: ticket.id,
        engineerId: engineer.id,
        status: 'assigned',
        assignedAt: now.toISOString()
      })
      .returning(),
    db.update(tickets).set({ engineerId: engineer.id }).where(eq(tickets.id, ticket.id)),
    addSystemEvent(db, ticket.id, `ส่ง${engineer.name}ไปหน้างาน`, now)
  ])
  if (!dispatch) throw new Error('บันทึกการส่งช่างไม่สำเร็จ')

  return dispatch
}

/**
 * เปลี่ยนสถานะการส่งช่างไปขั้นถัดไป 1 ขั้นเท่านั้น (AC-6)
 *
 * - en_route: Ticket และช่างเป็น en_route ช่างมีหน้างานปัจจุบันเป็นหน้างานของ Ticket
 * - onsite: บันทึก onsiteAt ของ Ticket, Ticket เป็น in_progress, ช่างเป็น onsite
 * - done: ช่างกลับเป็น available และไม่มีหน้างานปัจจุบัน
 * ทุกการเปลี่ยนสถานะเพิ่มเหตุการณ์ใน ticket_events
 */
export const updateDispatchStatus = async (
  db: Db,
  id: number,
  input: UpdateDispatchInput,
  now: Date
) => {
  const [row] = await db
    .select({ dispatch: dispatches, ticket: tickets, engineer: engineers })
    .from(dispatches)
    .innerJoin(tickets, eq(dispatches.ticketId, tickets.id))
    .innerJoin(engineers, eq(dispatches.engineerId, engineers.id))
    .where(eq(dispatches.id, id))
  if (!row) throw notFound(`ไม่พบการส่งช่างรหัส ${id} ตรวจรหัสอีกครั้ง`)
  const { dispatch, ticket, engineer } = row

  const expected = NEXT_STATUS[dispatch.status]
  if (input.status !== expected) {
    throw conflict(
      'INVALID_TRANSITION',
      expected
        ? `เปลี่ยนสถานะไม่ได้ การส่งช่างนี้อยู่ในสถานะ ${dispatch.status} ขั้นถัดไปคือ ${expected}`
        : `เปลี่ยนสถานะไม่ได้ การส่งช่างนี้จบงานแล้ว (done) ถ้าต้องไปหน้างานอีกครั้งให้ส่งช่างใหม่`
    )
  }

  const at = now.toISOString()
  const timestamp =
    input.status === 'en_route'
      ? { enRouteAt: at }
      : input.status === 'onsite'
        ? { onsiteAt: at }
        : { doneAt: at }

  // เงื่อนไข status เดิมกันการเปลี่ยน Dispatch ซ้อนกันจากสองคำขอพร้อมกัน
  const updateDispatch = db
    .update(dispatches)
    .set({ status: input.status, ...timestamp })
    .where(and(eq(dispatches.id, id), eq(dispatches.status, dispatch.status)))
    .returning()

  // ทุกการเขียนของการเปลี่ยนสถานะอยู่ใน Transaction เดียว (db.batch) สำเร็จหรือล้มเหลวพร้อมกัน
  const [[updated]] =
    input.status === 'en_route'
      ? await db.batch([
          updateDispatch,
          db.update(tickets).set({ status: 'en_route' }).where(eq(tickets.id, ticket.id)),
          db
            .update(engineers)
            .set({ status: 'en_route', currentSiteId: ticket.siteId })
            .where(eq(engineers.id, engineer.id)),
          addSystemEvent(db, ticket.id, `${engineer.name}กำลังเดินทางไปหน้างาน`, now)
        ])
      : input.status === 'onsite'
        ? await db.batch([
            updateDispatch,
            db
              .update(tickets)
              .set({ status: 'in_progress', onsiteAt: at })
              .where(eq(tickets.id, ticket.id)),
            db.update(engineers).set({ status: 'onsite' }).where(eq(engineers.id, engineer.id)),
            addSystemEvent(db, ticket.id, `${engineer.name}ถึงหน้างานแล้ว`, now)
          ])
        : await db.batch([
            updateDispatch,
            db
              .update(engineers)
              .set({ status: 'available', currentSiteId: null })
              .where(eq(engineers.id, engineer.id)),
            addSystemEvent(db, ticket.id, `${engineer.name}จบงานที่หน้างานแล้ว`, now)
          ])
  if (!updated) {
    throw conflict(
      'INVALID_TRANSITION',
      'เปลี่ยนสถานะไม่ได้ การส่งช่างนี้ถูกเปลี่ยนสถานะไปแล้ว โหลดข้อมูลใหม่แล้วลองอีกครั้ง'
    )
  }

  return updated
}
