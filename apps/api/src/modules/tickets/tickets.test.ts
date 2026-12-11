import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app'
import type { Db } from '../../db/client'
import { createTestDb, seedBasic, TEST_NOW } from '../../db/test-utils'
import { nextTicketCode } from './ticket-code'
import { createTicket } from './ticket-service'

describe('Tickets API', () => {
  let db: Db
  let app: ReturnType<typeof createApp>

  beforeEach(async () => {
    db = createTestDb()
    await seedBasic(db)
    app = createApp({ db, now: () => TEST_NOW })
  })

  describe('GET /api/tickets', () => {
    it('คืนเฉพาะ Ticket ที่ยังไม่ปิด เรียงจากเลขใหม่ไปเก่า', async () => {
      const res = await app.request('/api/tickets')

      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.items.map((t: { code: string }) => t.code)).toEqual([
        'ND-2044',
        'ND-2042',
        'ND-2040',
        'ND-2038',
        'ND-2027'
      ])
      expect(body.total).toBe(5)
    })

    it('แต่ละรายการมีลูกค้า สัญญา และ SLA ขั้นถัดไป', async () => {
      const res = await app.request('/api/tickets')
      const body = await res.json()
      const nd2042 = body.items.find((t: { code: string }) => t.code === 'ND-2042')

      expect(nd2042.customer.name).toBe('รพ.เวชธารา')
      expect(nd2042.contract.tier).toBe('premium')
      expect(nd2042.statusLabel).toBe('ตอบรับแล้ว')
      expect(nd2042.sla.label).toBe('ถึงหน้างาน เหลือ 25 นาที')
      expect(nd2042.sla.state).toBe('risk')
    })
  })

  describe('GET /api/tickets/:code', () => {
    it('คืนรายละเอียด Ticket พร้อมหน้างานและประวัติ', async () => {
      const res = await app.request('/api/tickets/ND-2038')

      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.site.name).toBe('อาคารอำนวยการ')
      expect(body.engineer.name).toBe('วิชัย สายทอง')
      expect(body.events[0].body).toBe('รับแจ้งเหตุ ND-2038')
    })

    it('คืนป้ายข้อความและขั้น SLA สำหรับหน้ารายละเอียด', async () => {
      const res = await app.request('/api/tickets/ND-2042')
      const body = await res.json()

      expect(body.priorityLabel).toBe('P2 สูง')
      expect(body.statusLabel).toBe('ตอบรับแล้ว')
      expect(body.contract.tierLabel).toBe('Premium')
      expect(body.slaSteps.map((s: { key: string; status: string }) => [s.key, s.status])).toEqual([
        ['reported', 'done'],
        ['ack', 'done'],
        ['onsite', 'current'],
        ['resolve', 'upcoming']
      ])
    })

    it('activeDispatch เป็น null เมื่อยังไม่ส่งช่าง และเป็นการส่งช่างที่ยังไม่จบหลังส่งช่าง', async () => {
      const before = await (await app.request('/api/tickets/ND-2042')).json()
      expect(before.activeDispatch).toBeNull()

      await app.request('/api/tickets/ND-2042/dispatches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ engineerId: 'eng-sukanya' })
      })

      const after = await (await app.request('/api/tickets/ND-2042')).json()
      expect(after.activeDispatch).toMatchObject({ engineerId: 'eng-sukanya', status: 'assigned' })
    })

    it('ตอบ 404 เมื่อไม่พบ Ticket', async () => {
      const res = await app.request('/api/tickets/ND-9999')

      expect(res.status).toBe(404)
      const body = await res.json()
      expect(body.error.message).toBe('ไม่พบ Ticket ND-9999 ตรวจเลข Ticket อีกครั้ง')
    })

    it('ตอบ 400 เมื่อเลข Ticket ผิดรูปแบบ', async () => {
      const res = await app.request('/api/tickets/2042')

      expect(res.status).toBe(400)
      const body = await res.json()
      expect(body.error.code).toBe('VALIDATION_ERROR')
    })
  })
})

describe('POST /api/tickets', () => {
  let app: ReturnType<typeof createApp>

  const validInput = {
    customerId: 'cus-vejthara',
    contractId: 'ma-2569-014',
    title: 'Wi-Fi ห้องฉุกเฉินใช้งานไม่ได้',
    priority: 1,
    channel: 'phone',
    requiresOnsite: true
  }

  const post = (body: unknown) =>
    app.request('/api/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })

  beforeEach(async () => {
    const db = createTestDb()
    await seedBasic(db)
    app = createApp({ db, now: () => TEST_NOW })
  })

  it('สร้าง Ticket ที่ผูกกับลูกค้าและสัญญาที่ยังใช้งานอยู่', async () => {
    const res = await post(validInput)

    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.code).toMatch(/^ND-\d+$/)
    expect(body.status).toBe('new')
    expect(body.channel).toBe('phone')
    expect(body.requiresOnsite).toBe(true)
    expect(body.reportedAt).toBe(TEST_NOW.toISOString())
    expect(body.contract.tier).toBe('premium')
  })

  it('Ticket ที่สร้างแล้วแสดงในคิวงาน', async () => {
    const created = await (await post(validInput)).json()

    const res = await app.request(`/api/tickets?q=${created.code}`)
    const body = await res.json()
    expect(body.items.map((t: { code: string }) => t.code)).toEqual([created.code])
  })

  it('ตอบ 422 เมื่อสัญญาสิ้นสุดแล้ว พร้อมบอกวันสิ้นสุดและสิ่งที่ต้องทำ', async () => {
    const res = await post({
      ...validInput,
      customerId: 'cus-pruksa-foods',
      contractId: 'ma-2568-031'
    })

    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.error.code).toBe('CONTRACT_EXPIRED')
    expect(body.error.message).toBe(
      'บันทึกไม่ได้ สัญญา MA-2568-031 สิ้นสุดแล้วเมื่อ 30 ก.ย. 2569 เลือกสัญญาที่ยังใช้งานอยู่ หรือแจ้งผู้ดูแลลูกค้า'
    )
  })

  it('ตอบ 422 เมื่อสัญญาไม่ใช่ของลูกค้ารายนั้น และไม่สร้าง Ticket', async () => {
    const res = await post({ ...validInput, customerId: 'cus-pruksa-foods' })

    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.error.code).toBe('CONTRACT_CUSTOMER_MISMATCH')
    expect(body.error.message).toContain('MA-2569-014')

    const list = await (await app.request('/api/tickets')).json()
    expect(list.total).toBe(5)
  })

  it('ตอบ 400 เมื่อไม่ได้เลือกสัญญา', async () => {
    const { contractId: _omit, ...withoutContract } = validInput
    const res = await post(withoutContract)

    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error.code).toBe('VALIDATION_ERROR')
    expect(body.error.message).toContain('contractId')
  })

  it('ตอบ 400 เมื่อระดับความสำคัญหรือช่องทางแจ้งไม่ถูกต้อง', async () => {
    expect((await post({ ...validInput, priority: 5 })).status).toBe(400)
    expect((await post({ ...validInput, channel: 'fax' })).status).toBe(400)
  })

  it('ตอบ 404 เมื่อไม่พบสัญญา', async () => {
    const res = await post({ ...validInput, contractId: 'ma-0000-000' })

    expect(res.status).toBe(404)
  })
})

describe('GET /api/tickets ค้นหาและกรอง', () => {
  let app: ReturnType<typeof createApp>

  const codes = async (query: string) => {
    const res = await app.request(`/api/tickets?${query}`)
    expect(res.status).toBe(200)
    const body = await res.json()
    return body.items.map((t: { code: string }) => t.code)
  }

  beforeEach(async () => {
    const db = createTestDb()
    await seedBasic(db)
    app = createApp({ db, now: () => TEST_NOW })
  })

  it('ค้นด้วยเลข Ticket', async () => {
    expect(await codes('q=ND-2042')).toEqual(['ND-2042'])
  })

  it('ค้นด้วยเรื่อง โดยไม่สนตัวพิมพ์เล็กใหญ่', async () => {
    expect(await codes('q=raid')).toEqual(['ND-2038'])
  })

  it('ค้นด้วยชื่อลูกค้า', async () => {
    expect(await codes(`q=${encodeURIComponent('เวชธารา')}`)).toEqual(['ND-2042', 'ND-2038'])
  })

  it('ค้นด้วยเลขสัญญา', async () => {
    expect(await codes('q=MA-2569-021')).toEqual(['ND-2040'])
  })

  it('กรองด้วยสถานะ ระดับสัญญา และลูกค้า', async () => {
    expect(await codes('status=waiting_customer')).toEqual(['ND-2027'])
    expect(await codes('tier=premium')).toEqual(['ND-2044', 'ND-2042', 'ND-2038'])
    expect(await codes('customerId=cus-napalai-logis')).toEqual(['ND-2044'])
  })

  it('ใช้คำค้นร่วมกับตัวกรองได้', async () => {
    expect(await codes('q=MA-2569&tier=standard')).toEqual(['ND-2040', 'ND-2027'])
  })

  it('คืนรายการว่างเมื่อค้นไม่พบ', async () => {
    expect(await codes('q=ไม่มีเรื่องนี้')).toEqual([])
  })

  it('ตอบ 400 เมื่อสถานะไม่ถูกต้อง', async () => {
    const res = await app.request('/api/tickets?status=closed')

    expect(res.status).toBe(400)
  })
})

describe('createTicket', () => {
  it('สร้าง Ticket ใหม่ต่อจากเลขล่าสุด สถานะเริ่มต้นเป็น new', async () => {
    const db = createTestDb()
    await seedBasic(db)

    const ticket = await createTicket(
      db,
      {
        customerId: 'cus-vejthara',
        contractId: 'ma-2569-014',
        title: 'เครื่องพิมพ์ห้องจ่ายยาไม่พิมพ์',
        priority: 3,
        channel: 'phone',
        requiresOnsite: false
      },
      TEST_NOW
    )

    expect(ticket.code).toBe('ND-2045')
    expect(ticket.status).toBe('new')
    expect(ticket.reportedAt).toBe(TEST_NOW.toISOString())
    expect(ticket.contract.tier).toBe('premium')
  })
})

describe('nextTicketCode', () => {
  it('ใช้เลข ND-1 เมื่อยังไม่มี Ticket', async () => {
    expect(await nextTicketCode(createTestDb())).toBe('ND-1')
  })

  it('ต่อจากเลขล่าสุด', async () => {
    const db = createTestDb()
    await seedBasic(db)

    expect(await nextTicketCode(db)).toBe('ND-2045')
  })
})
