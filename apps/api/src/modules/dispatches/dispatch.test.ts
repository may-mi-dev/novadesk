import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app'
import type { Db } from '../../db/client'
import { engineers, tickets } from '../../db/schema'
import { createTestDb, seedBasic, TEST_NOW } from '../../db/test-utils'

interface Suggestion {
  engineerId: string
  name: string
  initials: string
  team: string
  status: string
  currentSite: { id: string; name: string } | null
  sameCustomer: boolean
  distanceKm: number
  etaMinutes: number
  fitsSla: boolean
  lateByMinutes: number | null
}

interface SuggestionsBody {
  ticketCode: string
  onsiteRemainingMinutes: number
  items: Suggestion[]
}

interface DispatchBody {
  id: number
  ticketId: number
  engineerId: string
  status: string
  assignedAt: string
  enRouteAt: string | null
  onsiteAt: string | null
  doneAt: string | null
}

interface TicketEventBody {
  kind: string
  author: string
  body: string
  createdAt: string
}

interface TicketDetailBody {
  code: string
  status: string
  onsiteAt: string | null
  engineer: { id: string } | null
  events: TicketEventBody[]
}

interface ErrorBody {
  error: { code: string; message: string }
}

const NOW_ISO = TEST_NOW.toISOString()
const minutesAgo = (minutes: number) =>
  new Date(TEST_NOW.getTime() - minutes * 60_000).toISOString()

describe('Dispatch API', () => {
  let db: Db
  let app: ReturnType<typeof createApp>

  beforeEach(async () => {
    db = createTestDb()
    await seedBasic(db)
    app = createApp({ db, now: () => TEST_NOW })
  })

  const getSuggestions = (code: string) => app.request(`/api/tickets/${code}/engineer-suggestions`)

  const postDispatch = (code: string, payload: unknown) =>
    app.request(`/api/tickets/${code}/dispatches`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })

  const patchDispatch = (id: string | number, payload: unknown) =>
    app.request(`/api/dispatches/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })

  const getTicket = async (code: string) => {
    const res = await app.request(`/api/tickets/${code}`)
    return (await res.json()) as TicketDetailBody
  }

  const createDispatch = async (code = 'ND-2042', engineerId = 'eng-sukanya') => {
    const res = await postDispatch(code, { engineerId })
    expect(res.status).toBe(201)
    return (await res.json()) as DispatchBody
  }

  const getEngineer = async (id: string) => {
    const rows = await db.select().from(engineers).where(eq(engineers.id, id))
    return rows[0]
  }

  describe('GET /api/tickets/:code/engineer-suggestions', () => {
    it('AC-1: เรียงช่างตาม ETA น้อยไปมากและตัดช่างที่ off ออก (ND-2042)', async () => {
      const res = await getSuggestions('ND-2042')

      expect(res.status).toBe(200)
      const body = (await res.json()) as SuggestionsBody
      expect(body.ticketCode).toBe('ND-2042')
      expect(body.items.map((i) => [i.engineerId, i.etaMinutes])).toEqual([
        ['eng-pimchanok', 15],
        ['eng-somchai', 15],
        ['eng-sukanya', 20],
        ['eng-wichai', 40],
        ['eng-anan', 45],
        ['eng-piyanuch', 45],
        ['eng-malee', 77],
        ['eng-thanakorn', 100]
      ])
    })

    it('AC-1: ไม่มีช่างสถานะ off ในรายการ', async () => {
      const body = (await (await getSuggestions('ND-2042')).json()) as SuggestionsBody
      const ids = body.items.map((i) => i.engineerId)

      expect(ids).not.toContain('eng-kittipong')
      expect(ids).not.toContain('eng-narong')
      expect(body.items.every((i) => i.status !== 'off')).toBe(true)
    })

    it('AC-1: ETA เท่ากันเรียงตาม id ของช่าง (พิมพ์ชนกก่อนสมชาย, อนันต์ก่อนปิยะนุช)', async () => {
      const body = (await (await getSuggestions('ND-2042')).json()) as SuggestionsBody
      const ids = body.items.map((i) => i.engineerId)

      expect(ids.indexOf('eng-pimchanok')).toBeLessThan(ids.indexOf('eng-somchai'))
      expect(ids.indexOf('eng-anan')).toBeLessThan(ids.indexOf('eng-piyanuch'))
    })

    it('AC-1: ช่างที่กลับมาไม่ off แล้วจะปรากฏในรายการ', async () => {
      await db
        .update(engineers)
        .set({ status: 'available' })
        .where(eq(engineers.id, 'eng-kittipong'))

      const body = (await (await getSuggestions('ND-2042')).json()) as SuggestionsBody

      expect(body.items.map((i) => i.engineerId)).toContain('eng-kittipong')
      expect(body.items).toHaveLength(9)
    })

    it('AC-2: ช่างว่างที่ห่าง 4.8 กม. ได้ ETA 20 นาที', async () => {
      const body = (await (await getSuggestions('ND-2042')).json()) as SuggestionsBody
      const sukanya = body.items.find((i) => i.engineerId === 'eng-sukanya')

      expect(sukanya).toMatchObject({
        name: 'สุกัญญา กล้าหาญ',
        initials: 'สก',
        team: 'network',
        status: 'available',
        currentSite: null,
        sameCustomer: false,
        distanceKm: 4.8,
        etaMinutes: 20
      })
    })

    it('AC-2: ช่าง busy ที่ห่าง 2.2 กม. ได้ ETA 45 นาที (เตรียมตัว 40)', async () => {
      const body = (await (await getSuggestions('ND-2042')).json()) as SuggestionsBody
      const piyanuch = body.items.find((i) => i.engineerId === 'eng-piyanuch')

      expect(piyanuch).toMatchObject({ status: 'busy', distanceKm: 2.2, etaMinutes: 45 })
    })

    it('AC-2: distanceKm ปัดทศนิยม 1 ตำแหน่ง', async () => {
      const body = (await (await getSuggestions('ND-2042')).json()) as SuggestionsBody

      for (const item of body.items) {
        expect(Math.round(item.distanceKm * 10) / 10).toBe(item.distanceKm)
      }
    })

    it('AC-3: วิชัยที่กำลังไปหน้างานลูกค้าเดียวกันใช้ตำแหน่งหน้างาน ระยะ 0 กม. และติด sameCustomer', async () => {
      const body = (await (await getSuggestions('ND-2042')).json()) as SuggestionsBody
      const wichai = body.items.find((i) => i.engineerId === 'eng-wichai')

      expect(wichai).toMatchObject({
        status: 'en_route',
        sameCustomer: true,
        distanceKm: 0,
        etaMinutes: 40,
        currentSite: { id: 'site-vejthara-opd', name: 'อาคารผู้ป่วยนอก' }
      })
    })

    it('AC-3: ช่างที่กำลังไปลูกค้าอื่นเป็น sameCustomer false และใช้ตำแหน่งล่าสุดของช่าง', async () => {
      const body = (await (await getSuggestions('ND-2042')).json()) as SuggestionsBody
      const malee = body.items.find((i) => i.engineerId === 'eng-malee')
      const thanakorn = body.items.find((i) => i.engineerId === 'eng-thanakorn')

      expect(malee).toMatchObject({
        sameCustomer: false,
        currentSite: { id: 'site-pruksa-factory', name: 'โรงงานสมุทรสาคร' }
      })
      expect(malee?.distanceKm).toBeGreaterThan(10)
      expect(thanakorn?.sameCustomer).toBe(false)
    })

    it('AC-3: ช่างอื่นนอกจากวิชัยไม่ติด sameCustomer', async () => {
      const body = (await (await getSuggestions('ND-2042')).json()) as SuggestionsBody

      expect(body.items.filter((i) => i.sameCustomer).map((i) => i.engineerId)).toEqual([
        'eng-wichai'
      ])
    })

    it('AC-3: ช่างลูกค้าเดียวกันที่ไปถึงทัน SLA ขึ้นก่อน แม้ ETA มากกว่าช่างคนอื่น', async () => {
      // รับแจ้งเมื่อ 50 นาทีก่อน เหลือ 70 นาที วิชัย ETA 40 ทัน ส่วนพิมพ์ชนก ETA 15 ก็ทันแต่ไม่ใช่ลูกค้าเดียวกัน
      await db
        .update(tickets)
        .set({ reportedAt: minutesAgo(50) })
        .where(eq(tickets.code, 'ND-2042'))

      const body = (await (await getSuggestions('ND-2042')).json()) as SuggestionsBody

      expect(body.onsiteRemainingMinutes).toBe(70)
      expect(body.items[0]).toMatchObject({
        engineerId: 'eng-wichai',
        sameCustomer: true,
        etaMinutes: 40,
        fitsSla: true,
        lateByMinutes: null
      })
      expect(body.items[1]?.engineerId).toBe('eng-pimchanok')
      expect(body.items[1]?.etaMinutes).toBeLessThan(40)
      expect(body.items.slice(1).map((i) => i.etaMinutes)).toEqual(
        body.items
          .slice(1)
          .map((i) => i.etaMinutes)
          .sort((a, b) => a - b)
      )
    })

    it('AC-3: ช่างลูกค้าเดียวกันที่ไปไม่ทัน SLA ไม่ถูกดันขึ้นก่อน เรียงตาม ETA ปกติ', async () => {
      const body = (await (await getSuggestions('ND-2042')).json()) as SuggestionsBody
      const wichaiIndex = body.items.findIndex((i) => i.engineerId === 'eng-wichai')

      expect(body.items.find((i) => i.engineerId === 'eng-wichai')?.fitsSla).toBe(false)
      expect(wichaiIndex).toBe(3)
    })

    it('AC-4: onsiteRemainingMinutes ของ ND-2042 (Premium รับแจ้ง 95 นาทีก่อน) เท่ากับ 25', async () => {
      const body = (await (await getSuggestions('ND-2042')).json()) as SuggestionsBody

      expect(body.onsiteRemainingMinutes).toBe(25)
    })

    it('AC-4: ช่างที่ ETA ไม่เกินเวลาที่เหลือได้ fitsSla true และ lateByMinutes null', async () => {
      const body = (await (await getSuggestions('ND-2042')).json()) as SuggestionsBody

      for (const id of ['eng-pimchanok', 'eng-somchai', 'eng-sukanya']) {
        const item = body.items.find((i) => i.engineerId === id)
        expect(item?.fitsSla).toBe(true)
        expect(item?.lateByMinutes).toBeNull()
      }
    })

    it('AC-4: ช่างที่ไปไม่ทันได้ lateByMinutes เท่ากับ ETA ลบเวลาที่เหลือ', async () => {
      const body = (await (await getSuggestions('ND-2042')).json()) as SuggestionsBody
      const late = Object.fromEntries(
        body.items.map((i) => [i.engineerId, [i.fitsSla, i.lateByMinutes]])
      )

      expect(late['eng-wichai']).toEqual([false, 15])
      expect(late['eng-piyanuch']).toEqual([false, 20])
      expect(late['eng-anan']).toEqual([false, 20])
      expect(late['eng-malee']).toEqual([false, 52])
      expect(late['eng-thanakorn']).toEqual([false, 75])
    })

    it('AC-4: ETA เท่ากับเวลาที่เหลือพอดีถือว่าทัน SLA', async () => {
      // เหลือ 20 นาที สุกัญญา ETA 20 พอดี
      await db
        .update(tickets)
        .set({ reportedAt: minutesAgo(100) })
        .where(eq(tickets.code, 'ND-2042'))

      const body = (await (await getSuggestions('ND-2042')).json()) as SuggestionsBody
      const sukanya = body.items.find((i) => i.engineerId === 'eng-sukanya')

      expect(body.onsiteRemainingMinutes).toBe(20)
      expect(sukanya).toMatchObject({ fitsSla: true, lateByMinutes: null })
    })

    it('AC-4: เวลาที่เหลือติดลบแล้วทุกคนเป็น fitsSla false', async () => {
      await db
        .update(tickets)
        .set({ reportedAt: minutesAgo(200) })
        .where(eq(tickets.code, 'ND-2042'))

      const body = (await (await getSuggestions('ND-2042')).json()) as SuggestionsBody

      expect(body.onsiteRemainingMinutes).toBe(-80)
      expect(body.items.every((i) => !i.fitsSla)).toBe(true)
      const pimchanok = body.items.find((i) => i.engineerId === 'eng-pimchanok')
      expect(pimchanok?.lateByMinutes).toBe(95)
    })

    it('AC-1: ตอบ 404 NOT_FOUND เมื่อไม่พบ Ticket', async () => {
      const res = await getSuggestions('ND-9999')

      expect(res.status).toBe(404)
      const body = (await res.json()) as ErrorBody
      expect(body.error.code).toBe('NOT_FOUND')
    })

    it('AC-5: ตอบ 422 ONSITE_NOT_REQUIRED เมื่อ Ticket ไม่ต้องไปหน้างาน (ND-2044)', async () => {
      const res = await getSuggestions('ND-2044')

      expect(res.status).toBe(422)
      const body = (await res.json()) as ErrorBody
      expect(body.error.code).toBe('ONSITE_NOT_REQUIRED')
      expect(body.error.message.length).toBeGreaterThan(0)
    })

    it('ตอบ 422 SITE_REQUIRED เมื่อ Ticket ยังไม่ระบุหน้างาน', async () => {
      await db.update(tickets).set({ siteId: null }).where(eq(tickets.code, 'ND-2042'))

      const res = await getSuggestions('ND-2042')

      expect(res.status).toBe(422)
      const body = (await res.json()) as ErrorBody
      expect(body.error.code).toBe('SITE_REQUIRED')
    })
  })

  describe('POST /api/tickets/:code/dispatches', () => {
    it('AC-5: ส่งช่างสำเร็จตอบ 201 พร้อม Dispatch สถานะ assigned', async () => {
      const res = await postDispatch('ND-2042', { engineerId: 'eng-sukanya' })

      expect(res.status).toBe(201)
      const body = (await res.json()) as DispatchBody
      expect(body).toMatchObject({
        engineerId: 'eng-sukanya',
        status: 'assigned',
        assignedAt: NOW_ISO,
        enRouteAt: null,
        onsiteAt: null,
        doneAt: null
      })
      expect(body.id).toBeGreaterThan(0)
      expect(body.ticketId).toBeGreaterThan(0)
    })

    it('AC-5: ตั้ง engineer_id ของ Ticket เป็นช่างที่ส่ง', async () => {
      await createDispatch('ND-2042', 'eng-sukanya')

      const ticket = await getTicket('ND-2042')

      expect(ticket.engineer?.id).toBe('eng-sukanya')
    })

    it('AC-5: เพิ่มเหตุการณ์ system ผู้เขียน ระบบ ข้อความ ส่งช่างไปหน้างาน', async () => {
      const before = await getTicket('ND-2042')

      await createDispatch('ND-2042', 'eng-sukanya')

      const after = await getTicket('ND-2042')
      expect(after.events).toHaveLength(before.events.length + 1)
      expect(after.events.at(-1)).toMatchObject({
        kind: 'system',
        author: 'ระบบ',
        body: 'ส่งสุกัญญา กล้าหาญไปหน้างาน',
        createdAt: NOW_ISO
      })
    })

    it('AC-5: ตอบ 400 VALIDATION_ERROR เมื่อไม่มี engineerId', async () => {
      const res = await postDispatch('ND-2042', {})

      expect(res.status).toBe(400)
      const body = (await res.json()) as ErrorBody
      expect(body.error.code).toBe('VALIDATION_ERROR')
    })

    it('AC-5: ตอบ 400 VALIDATION_ERROR เมื่อ engineerId เป็นข้อความว่าง', async () => {
      const res = await postDispatch('ND-2042', { engineerId: '' })

      expect(res.status).toBe(400)
      const body = (await res.json()) as ErrorBody
      expect(body.error.code).toBe('VALIDATION_ERROR')
    })

    it('AC-5: ตอบ 404 NOT_FOUND เมื่อไม่พบ Ticket', async () => {
      const res = await postDispatch('ND-9999', { engineerId: 'eng-sukanya' })

      expect(res.status).toBe(404)
      const body = (await res.json()) as ErrorBody
      expect(body.error.code).toBe('NOT_FOUND')
    })

    it('AC-5: ตอบ 404 NOT_FOUND เมื่อไม่พบช่าง', async () => {
      const res = await postDispatch('ND-2042', { engineerId: 'eng-ghost' })

      expect(res.status).toBe(404)
      const body = (await res.json()) as ErrorBody
      expect(body.error.code).toBe('NOT_FOUND')
    })

    it('AC-5: ตอบ 422 ONSITE_NOT_REQUIRED เมื่อ Ticket ไม่ต้องไปหน้างาน (ND-2044)', async () => {
      const res = await postDispatch('ND-2044', { engineerId: 'eng-sukanya' })

      expect(res.status).toBe(422)
      const body = (await res.json()) as ErrorBody
      expect(body.error.code).toBe('ONSITE_NOT_REQUIRED')
    })

    it('AC-5: ตอบ 422 TICKET_RESOLVED เมื่อ Ticket แก้ไขเสร็จแล้ว', async () => {
      await db.update(tickets).set({ requiresOnsite: true }).where(eq(tickets.code, 'ND-2001'))

      const res = await postDispatch('ND-2001', { engineerId: 'eng-sukanya' })

      expect(res.status).toBe(422)
      const body = (await res.json()) as ErrorBody
      expect(body.error.code).toBe('TICKET_RESOLVED')
    })

    it('AC-5: ตอบ 422 ENGINEER_OFF เมื่อช่างสถานะ off', async () => {
      const res = await postDispatch('ND-2042', { engineerId: 'eng-kittipong' })

      expect(res.status).toBe(422)
      const body = (await res.json()) as ErrorBody
      expect(body.error.code).toBe('ENGINEER_OFF')
    })

    it('AC-5: ส่งช่างที่ถูกปฏิเสธแล้วไม่เปลี่ยน engineer_id และไม่เพิ่มเหตุการณ์', async () => {
      const before = await getTicket('ND-2042')

      await postDispatch('ND-2042', { engineerId: 'eng-kittipong' })

      const after = await getTicket('ND-2042')
      expect(after.engineer?.id ?? null).toBe(before.engineer?.id ?? null)
      expect(after.events).toHaveLength(before.events.length)
    })

    it('AC-5: ตอบ 409 DISPATCH_ALREADY_ACTIVE เมื่อ Ticket มีการส่งช่างที่ยังไม่จบ', async () => {
      await createDispatch('ND-2042', 'eng-sukanya')

      const res = await postDispatch('ND-2042', { engineerId: 'eng-pimchanok' })

      expect(res.status).toBe(409)
      const body = (await res.json()) as ErrorBody
      expect(body.error.code).toBe('DISPATCH_ALREADY_ACTIVE')
    })

    it('AC-5: ยังตอบ 409 เมื่อ Dispatch เดิมอยู่สถานะ en_route หรือ onsite', async () => {
      const first = await createDispatch('ND-2042', 'eng-sukanya')
      await patchDispatch(first.id, { status: 'en_route' })
      await patchDispatch(first.id, { status: 'onsite' })

      const res = await postDispatch('ND-2042', { engineerId: 'eng-pimchanok' })

      expect(res.status).toBe(409)
      const body = (await res.json()) as ErrorBody
      expect(body.error.code).toBe('DISPATCH_ALREADY_ACTIVE')
    })

    it('AC-5: ส่งช่างซ้ำถูกปฏิเสธแล้ว engineer_id ของ Ticket ยังเป็นช่างคนแรก', async () => {
      await createDispatch('ND-2042', 'eng-sukanya')

      await postDispatch('ND-2042', { engineerId: 'eng-pimchanok' })

      const ticket = await getTicket('ND-2042')
      expect(ticket.engineer?.id).toBe('eng-sukanya')
    })

    it('AC-5: ส่งช่างรอบสองได้หลังรอบแรกจบงาน (done)', async () => {
      const first = await createDispatch('ND-2042', 'eng-sukanya')
      for (const status of ['en_route', 'onsite', 'done']) {
        const res = await patchDispatch(first.id, { status })
        expect(res.status).toBe(200)
      }

      const res = await postDispatch('ND-2042', { engineerId: 'eng-pimchanok' })

      expect(res.status).toBe(201)
      const second = (await res.json()) as DispatchBody
      expect(second.id).not.toBe(first.id)
      expect(second.engineerId).toBe('eng-pimchanok')
      expect((await getTicket('ND-2042')).engineer?.id).toBe('eng-pimchanok')
    })
  })

  describe('PATCH /api/dispatches/:id', () => {
    it('AC-6: assigned เป็น en_route ตอบ 200 พร้อม enRouteAt', async () => {
      const dispatch = await createDispatch()

      const res = await patchDispatch(dispatch.id, { status: 'en_route' })

      expect(res.status).toBe(200)
      const body = (await res.json()) as DispatchBody
      expect(body).toMatchObject({
        id: dispatch.id,
        status: 'en_route',
        enRouteAt: NOW_ISO,
        onsiteAt: null,
        doneAt: null
      })
    })

    it('AC-6: en_route ตั้งสถานะ Ticket เป็น en_route ช่างเป็น en_route และ current_site เป็นหน้างานของ Ticket', async () => {
      const dispatch = await createDispatch()

      await patchDispatch(dispatch.id, { status: 'en_route' })

      expect((await getTicket('ND-2042')).status).toBe('en_route')
      const engineer = await getEngineer('eng-sukanya')
      expect(engineer?.status).toBe('en_route')
      expect(engineer?.currentSiteId).toBe('site-vejthara-opd')
    })

    it('AC-6: en_route เพิ่มเหตุการณ์ system ข้อความ กำลังเดินทางไปหน้างาน', async () => {
      const dispatch = await createDispatch()
      const before = await getTicket('ND-2042')

      await patchDispatch(dispatch.id, { status: 'en_route' })

      const after = await getTicket('ND-2042')
      expect(after.events).toHaveLength(before.events.length + 1)
      expect(after.events.at(-1)).toMatchObject({
        kind: 'system',
        author: 'ระบบ',
        body: 'สุกัญญา กล้าหาญกำลังเดินทางไปหน้างาน',
        createdAt: NOW_ISO
      })
    })

    it('AC-6: en_route เป็น onsite บันทึก onsiteAt ของ Dispatch', async () => {
      const dispatch = await createDispatch()
      await patchDispatch(dispatch.id, { status: 'en_route' })

      const res = await patchDispatch(dispatch.id, { status: 'onsite' })

      expect(res.status).toBe(200)
      const body = (await res.json()) as DispatchBody
      expect(body).toMatchObject({ status: 'onsite', onsiteAt: NOW_ISO })
    })

    it('AC-6: onsite บันทึก onsiteAt ของ Ticket เป็นเวลาปัจจุบัน และสถานะ Ticket เป็น in_progress', async () => {
      const dispatch = await createDispatch()
      await patchDispatch(dispatch.id, { status: 'en_route' })
      expect((await getTicket('ND-2042')).onsiteAt).toBeNull()

      await patchDispatch(dispatch.id, { status: 'onsite' })

      const ticket = await getTicket('ND-2042')
      expect(ticket.onsiteAt).toBe(NOW_ISO)
      expect(ticket.status).toBe('in_progress')
    })

    it('AC-6: onsite ตั้งสถานะช่างเป็น onsite และเพิ่มเหตุการณ์ ถึงหน้างานแล้ว', async () => {
      const dispatch = await createDispatch()
      await patchDispatch(dispatch.id, { status: 'en_route' })
      const before = await getTicket('ND-2042')

      await patchDispatch(dispatch.id, { status: 'onsite' })

      expect((await getEngineer('eng-sukanya'))?.status).toBe('onsite')
      const after = await getTicket('ND-2042')
      expect(after.events).toHaveLength(before.events.length + 1)
      expect(after.events.at(-1)).toMatchObject({
        kind: 'system',
        author: 'ระบบ',
        body: 'สุกัญญา กล้าหาญถึงหน้างานแล้ว',
        createdAt: NOW_ISO
      })
    })

    it('AC-6: onsite เป็น done บันทึก doneAt คืนช่างเป็น available และล้าง current_site', async () => {
      const dispatch = await createDispatch()
      await patchDispatch(dispatch.id, { status: 'en_route' })
      await patchDispatch(dispatch.id, { status: 'onsite' })
      const before = await getTicket('ND-2042')

      const res = await patchDispatch(dispatch.id, { status: 'done' })

      expect(res.status).toBe(200)
      const body = (await res.json()) as DispatchBody
      expect(body).toMatchObject({ status: 'done', doneAt: NOW_ISO })
      const engineer = await getEngineer('eng-sukanya')
      expect(engineer?.status).toBe('available')
      expect(engineer?.currentSiteId).toBeNull()
      const after = await getTicket('ND-2042')
      expect(after.events).toHaveLength(before.events.length + 1)
      expect(after.events.at(-1)).toMatchObject({
        kind: 'system',
        author: 'ระบบ',
        body: 'สุกัญญา กล้าหาญจบงานที่หน้างานแล้ว',
        createdAt: NOW_ISO
      })
    })

    it('AC-6: ทั้งลำดับ assigned ถึง done เพิ่มเหตุการณ์ทีละ 1 รายการต่อการเปลี่ยนสถานะ รวม 4 รายการ', async () => {
      const before = await getTicket('ND-2042')
      const dispatch = await createDispatch()
      const counts: number[] = []

      for (const status of ['en_route', 'onsite', 'done']) {
        await patchDispatch(dispatch.id, { status })
        counts.push((await getTicket('ND-2042')).events.length - before.events.length)
      }

      expect(counts).toEqual([2, 3, 4])
    })

    it('AC-6: ข้ามขั้น assigned เป็น onsite ตอบ 409 INVALID_TRANSITION', async () => {
      const dispatch = await createDispatch()

      const res = await patchDispatch(dispatch.id, { status: 'onsite' })

      expect(res.status).toBe(409)
      const body = (await res.json()) as ErrorBody
      expect(body.error.code).toBe('INVALID_TRANSITION')
      expect(body.error.message).toContain('assigned')
      expect(body.error.message).toContain('en_route')
    })

    it('AC-6: ข้ามขั้น assigned เป็น done ตอบ 409 INVALID_TRANSITION', async () => {
      const dispatch = await createDispatch()

      const res = await patchDispatch(dispatch.id, { status: 'done' })

      expect(res.status).toBe(409)
      expect(((await res.json()) as ErrorBody).error.code).toBe('INVALID_TRANSITION')
    })

    it('AC-6: ข้ามขั้น en_route เป็น done ตอบ 409 INVALID_TRANSITION', async () => {
      const dispatch = await createDispatch()
      await patchDispatch(dispatch.id, { status: 'en_route' })

      const res = await patchDispatch(dispatch.id, { status: 'done' })

      expect(res.status).toBe(409)
      expect(((await res.json()) as ErrorBody).error.code).toBe('INVALID_TRANSITION')
    })

    it('AC-6: ถอยหลัง onsite เป็น en_route ตอบ 409 INVALID_TRANSITION', async () => {
      const dispatch = await createDispatch()
      await patchDispatch(dispatch.id, { status: 'en_route' })
      await patchDispatch(dispatch.id, { status: 'onsite' })

      const res = await patchDispatch(dispatch.id, { status: 'en_route' })

      expect(res.status).toBe(409)
      expect(((await res.json()) as ErrorBody).error.code).toBe('INVALID_TRANSITION')
    })

    it('AC-6: เปลี่ยนเป็นสถานะเดิม en_route เป็น en_route ตอบ 409 INVALID_TRANSITION', async () => {
      const dispatch = await createDispatch()
      await patchDispatch(dispatch.id, { status: 'en_route' })

      const res = await patchDispatch(dispatch.id, { status: 'en_route' })

      expect(res.status).toBe(409)
      expect(((await res.json()) as ErrorBody).error.code).toBe('INVALID_TRANSITION')
    })

    it('AC-6: เปลี่ยนสถานะหลัง done ตอบ 409 INVALID_TRANSITION ทุกสถานะ', async () => {
      const dispatch = await createDispatch()
      for (const status of ['en_route', 'onsite', 'done']) {
        await patchDispatch(dispatch.id, { status })
      }

      for (const status of ['en_route', 'onsite', 'done']) {
        const res = await patchDispatch(dispatch.id, { status })
        expect(res.status).toBe(409)
        expect(((await res.json()) as ErrorBody).error.code).toBe('INVALID_TRANSITION')
      }
    })

    it('AC-6: การเปลี่ยนที่ถูกปฏิเสธไม่สร้างเหตุการณ์และไม่เปลี่ยน onsiteAt ของ Ticket', async () => {
      const dispatch = await createDispatch()
      const before = await getTicket('ND-2042')

      await patchDispatch(dispatch.id, { status: 'onsite' })

      const after = await getTicket('ND-2042')
      expect(after.events).toHaveLength(before.events.length)
      expect(after.onsiteAt).toBeNull()
    })

    it('AC-6: ตอบ 404 NOT_FOUND เมื่อไม่พบ Dispatch', async () => {
      const res = await patchDispatch(9999, { status: 'en_route' })

      expect(res.status).toBe(404)
      expect(((await res.json()) as ErrorBody).error.code).toBe('NOT_FOUND')
    })

    it('AC-6: ตอบ 400 VALIDATION_ERROR เมื่อ id ไม่ใช่จำนวนเต็มบวก', async () => {
      for (const id of ['abc', '0', '-1', '1.5']) {
        const res = await patchDispatch(id, { status: 'en_route' })
        expect(res.status).toBe(400)
        expect(((await res.json()) as ErrorBody).error.code).toBe('VALIDATION_ERROR')
      }
    })

    it('AC-6: ตอบ 400 VALIDATION_ERROR เมื่อ status ไม่อยู่ในรายการ (รวม assigned และไม่ส่งมา)', async () => {
      const dispatch = await createDispatch()

      for (const payload of [{ status: 'flying' }, { status: 'assigned' }, {}]) {
        const res = await patchDispatch(dispatch.id, payload)
        expect(res.status).toBe(400)
        expect(((await res.json()) as ErrorBody).error.code).toBe('VALIDATION_ERROR')
      }
    })
  })
})
