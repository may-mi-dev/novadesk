import { describe, expect, it } from 'vitest'
import type { Db } from '../../db/client'
import { tickets } from '../../db/schema'
import { seedReference } from '../../db/seed'
import { createTestDb, seedBasic, TEST_NOW } from '../../db/test-utils'
import { nextTicketCode } from './ticket-code'
import { createTicket } from './ticket-service'

/** ใส่ Ticket เลข ND-<from> ถึง ND-<to> ของลูกค้าและสัญญาเดียวกัน (Issue #1: นำเข้าข้อมูลเก่า) */
const importLegacyTickets = async (db: Db, from: number, to: number) => {
  const rows = []
  for (let n = from; n <= to; n++) {
    rows.push({
      code: `ND-${n}`,
      customerId: 'cus-vejthara',
      contractId: 'ma-2569-014',
      title: `Ticket นำเข้า ${n}`,
      priority: 3,
      status: 'resolved' as const,
      reportedAt: TEST_NOW.toISOString()
    })
  }
  // SQLite จำกัดจำนวนตัวแปรต่อคำสั่ง จึงแบ่งใส่ทีละ 100 แถว
  for (let i = 0; i < rows.length; i += 100) {
    await db.insert(tickets).values(rows.slice(i, i + 100))
  }
}

describe('nextTicketCode เมื่อเลข Ticket ข้ามหลัก (Issue #1)', () => {
  it('หลังมี ND-1 ถึง ND-1000 เลขถัดไปต้องเป็น ND-1001', async () => {
    const db = createTestDb()
    await seedReference(db)
    await importLegacyTickets(db, 1, 1000)

    expect(await nextTicketCode(db)).toBe('ND-1001')
  })

  it('หลังมี ND-1 ถึง ND-1000 สร้าง Ticket ใหม่ได้โดยไม่ชนเลขเดิม', async () => {
    const db = createTestDb()
    await seedBasic(db)
    await importLegacyTickets(db, 1, 1000)

    const ticket = await createTicket(
      db,
      {
        customerId: 'cus-vejthara',
        contractId: 'ma-2569-014',
        title: 'Wi-Fi ห้องฉุกเฉินใช้งานไม่ได้',
        priority: 1,
        channel: 'phone',
        requiresOnsite: true
      },
      TEST_NOW
    )

    expect(ticket.code).toBe('ND-2045')
  })

  it('เลขหลักต่างกันเรียงตามค่าตัวเลข ไม่ใช่ตามตัวอักษร', async () => {
    const db = createTestDb()
    await seedReference(db)
    await importLegacyTickets(db, 998, 1002)

    expect(await nextTicketCode(db)).toBe('ND-1003')
  })
})
