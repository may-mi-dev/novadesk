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

describe('GET /api/engineers', () => {
  let app: ReturnType<typeof createApp>

  beforeEach(async () => {
    const db = createTestDb()
    await seedBasic(db)
    app = createApp({ db })
  })

  it('คืนรายชื่อช่างทุกทีมที่สถานะไม่ใช่ off', async () => {
    const res = await app.request('/api/engineers')

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.total).toBe(8)
    expect(body.items.map((e: { status: string }) => e.status)).not.toContain('off')
    expect(body.items.map((e: { id: string }) => e.id)).not.toContain('eng-kittipong')
  })

  it('กรองตามทีม', async () => {
    const res = await app.request('/api/engineers?team=server')

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.items.map((e: { id: string }) => e.id).sort()).toEqual(['eng-anan', 'eng-piyanuch'])
  })

  it('ตอบ 400 เมื่อชื่อทีมไม่ถูกต้อง', async () => {
    const res = await app.request('/api/engineers?team=security')

    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error.code).toBe('VALIDATION_ERROR')
    expect(body.error.message).toContain('network, server หรือ onsite')
  })
})
