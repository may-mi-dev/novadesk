import { describe, expect, it } from 'vitest'
import { calcSla, formatMinutes } from './sla'

// เทสต์ของโค้ดเดิม ยืนยันพฤติกรรมปัจจุบันไว้ก่อนแทนที่ด้วย SLA Engine ในวันที่ 3
const now = '2026-12-03T07:00:00.000Z'
const minutesAgo = (m: number) => new Date(Date.parse(now) - m * 60_000).toISOString()

describe('legacy calcSla', () => {
  it('Premium ที่ยังไม่ตอบรับ ขั้นถัดไปคือตอบรับ 15 นาที', () => {
    const sla = calcSla({ status: 'new', priority: 2, reportedAt: minutesAgo(5) }, 'premium', now)

    expect(sla.label).toBe('ตอบรับ เหลือ 10 นาที')
    expect(sla.target).toBe('SLA 15 นาที')
    expect(sla.state).toBe('ok')
  })

  it('เกินเวลาแล้วแสดงคำว่าเกิน', () => {
    const sla = calcSla(
      {
        status: 'en_route',
        priority: 2,
        requiresOnsite: true,
        acknowledgedAt: minutesAgo(120),
        reportedAt: minutesAgo(130)
      },
      'premium',
      now
    )

    expect(sla.label).toBe('ถึงหน้างาน เกิน 10 นาที')
    expect(sla.state).toBe('breach')
  })

  it('สถานะรอลูกค้าหยุดนับ', () => {
    const sla = calcSla(
      {
        status: 'waiting_customer',
        priority: 3,
        acknowledgedAt: minutesAgo(50),
        reportedAt: minutesAgo(60),
        pausedReason: 'รออนุมัติ Downtime'
      },
      'standard',
      now
    )

    expect(sla.state).toBe('paused')
    expect(sla.target).toBe('รออนุมัติ Downtime')
  })

  it('จัดรูปแบบนาทีเป็นชั่วโมงและวัน', () => {
    expect(formatMinutes(75)).toBe('1 ชม. 15 นาที')
    expect(formatMinutes(1440)).toBe('1 วัน')
  })
})
