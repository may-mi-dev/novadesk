import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app'
import { createTestDb, seedBasic } from '../../db/test-utils'

describe('GET /api/customers', () => {
  let app: ReturnType<typeof createApp>

  beforeEach(async () => {
    const db = createTestDb()
    await seedBasic(db)
    app = createApp({ db })
  })

  it('คืนรายชื่อลูกค้าทั้งหมด', async () => {
    const res = await app.request('/api/customers')

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.items.map((c: { id: string }) => c.id)).toContain('cus-vejthara')
  })

  it('คืนลูกค้าพร้อมสัญญาและหน้างาน', async () => {
    const res = await app.request('/api/customers/cus-vejthara')

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.name).toBe('รพ.เวชธารา')
    expect(body.contracts[0].number).toBe('MA-2569-014')
    expect(body.sites.length).toBeGreaterThan(0)
  })

  it('ตอบ 404 พร้อมข้อความภาษาไทยเมื่อไม่พบลูกค้า', async () => {
    const res = await app.request('/api/customers/cus-unknown')

    expect(res.status).toBe(404)
    const body = await res.json()
    expect(body.error.code).toBe('NOT_FOUND')
    expect(body.error.message).toContain('ไม่พบลูกค้า')
  })
})
