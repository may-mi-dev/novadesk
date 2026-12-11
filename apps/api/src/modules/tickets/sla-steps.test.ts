import { describe, expect, it } from 'vitest'
import { buildSlaSteps } from './sla-steps'

const REPORTED = '2026-12-03T05:45:00.000Z'
const base = {
  priority: 2,
  requiresOnsite: true,
  status: 'acknowledged' as const,
  reportedAt: REPORTED,
  acknowledgedAt: '2026-12-03T05:52:00.000Z',
  onsiteAt: null,
  resolvedAt: null
}

describe('buildSlaSteps', () => {
  it('Premium ต้องไปหน้างาน มี 4 ขั้น ขั้นปัจจุบันคือถึงหน้างาน พร้อมเวลาครบกำหนด', () => {
    const steps = buildSlaSteps(base, 'premium')

    expect(steps.map((s) => [s.key, s.status])).toEqual([
      ['reported', 'done'],
      ['ack', 'done'],
      ['onsite', 'current'],
      ['resolve', 'upcoming']
    ])
    expect(steps[1]).toMatchObject({ doneAt: base.acknowledgedAt, targetLabel: '15 นาที' })
    expect(steps[2]).toMatchObject({ dueAt: '2026-12-03T07:45:00.000Z', targetLabel: '2 ชม.' })
    expect(steps[3]).toMatchObject({ dueAt: '2026-12-03T11:45:00.000Z', targetLabel: '6 ชม.' })
  })

  it('Ticket ที่ไม่ต้องไปหน้างานแสดง 3 ขั้น', () => {
    const steps = buildSlaSteps({ ...base, requiresOnsite: false }, 'standard')

    expect(steps.map((s) => s.key)).toEqual(['reported', 'ack', 'resolve'])
    expect(steps[2]).toMatchObject({ status: 'current', targetLabel: '1 วัน' })
  })

  it('ยังไม่ตอบรับ ขั้นปัจจุบันคือตอบรับ ตามเป้าหมายของ Basic', () => {
    const steps = buildSlaSteps({ ...base, status: 'new', acknowledgedAt: null }, 'basic')

    expect(steps[1]).toMatchObject({
      status: 'current',
      dueAt: '2026-12-03T07:45:00.000Z',
      targetLabel: '2 ชม.'
    })
    expect(steps[2]?.status).toBe('upcoming')
  })

  it('คำขอบริการ (P4) ไม่มีขั้นถึงหน้างาน และแก้ไขเสร็จภายใน 3 วัน', () => {
    const steps = buildSlaSteps({ ...base, priority: 4 }, 'premium')

    expect(steps.map((s) => s.key)).toEqual(['reported', 'ack', 'resolve'])
    expect(steps[2]).toMatchObject({ dueAt: '2026-12-06T05:45:00.000Z', targetLabel: '3 วัน' })
  })

  it('Ticket ที่แก้ไขแล้วทุกขั้นเป็น done ไม่มีขั้นปัจจุบัน', () => {
    const steps = buildSlaSteps(
      {
        ...base,
        status: 'resolved',
        onsiteAt: '2026-12-03T06:30:00.000Z',
        resolvedAt: '2026-12-03T08:00:00.000Z'
      },
      'premium'
    )

    expect(steps.every((s) => s.status === 'done')).toBe(true)
    expect(steps[3]?.doneAt).toBe('2026-12-03T08:00:00.000Z')
  })

  it('ขั้นที่ทำทัน SLA มี lateByMinutes เป็น null', () => {
    const steps = buildSlaSteps(base, 'premium')

    expect(steps[1]?.lateByMinutes).toBeNull()
  })

  it('ขั้นที่ทำเกินเวลาครบกำหนดบอกว่าเกินกี่นาที (ตอบรับช้า 40 นาที)', () => {
    const steps = buildSlaSteps({ ...base, acknowledgedAt: '2026-12-03T06:40:00.000Z' }, 'premium')

    expect(steps[1]).toMatchObject({ status: 'done', lateByMinutes: 40 })
  })
})
