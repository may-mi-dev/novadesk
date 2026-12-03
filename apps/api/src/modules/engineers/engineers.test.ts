import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app'
import { createTestDb, seedBasic } from '../../db/test-utils'

describe('GET /api/engineers/:id', () => {
  let app: ReturnType<typeof createApp>

  beforeEach(async () => {
    const db = createTestDb()
    await seedBasic(db)
    app = createApp({ db })
  })

  it('คืนข้อมูลช่างพร้อมหน้างานที่กำลังไป', async () => {
    const res = await app.request('/api/engineers/eng-wichai')

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.team).toBe('network')
    expect(body.status).toBe('en_route')
    expect(body.currentSite.id).toBe('site-vejthara-opd')
  })

  it('ตอบ 404 เมื่อไม่พบช่าง', async () => {
    const res = await app.request('/api/engineers/eng-unknown')

    expect(res.status).toBe(404)
  })
})
