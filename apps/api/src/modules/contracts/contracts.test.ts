import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app'
import { createTestDb, seedBasic } from '../../db/test-utils'
import { isContractActive } from './contract-service'

describe('GET /api/contracts', () => {
  let app: ReturnType<typeof createApp>

  beforeEach(async () => {
    const db = createTestDb()
    await seedBasic(db)
    app = createApp({ db })
  })

  it('กรองสัญญาตามลูกค้าได้', async () => {
    const res = await app.request('/api/contracts?customerId=cus-pruksa-foods')

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.items.map((c: { number: string }) => c.number)).toEqual([
      'MA-2568-031',
      'MA-2569-008'
    ])
  })

  it('คืนสัญญาพร้อมชื่อลูกค้า', async () => {
    const res = await app.request('/api/contracts/ma-2569-014')

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.tier).toBe('premium')
    expect(body.customer.name).toBe('รพ.เวชธารา')
  })
})

describe('isContractActive', () => {
  const contract = { startDate: '2025-10-01', endDate: '2026-09-30' }

  it('นับวันสุดท้ายของสัญญาว่ายังใช้งานอยู่', () => {
    expect(isContractActive(contract, '2026-09-30')).toBe(true)
  })

  it('สัญญาที่สิ้นสุดแล้วไม่ใช้งาน', () => {
    expect(isContractActive(contract, '2026-10-01')).toBe(false)
  })
})
