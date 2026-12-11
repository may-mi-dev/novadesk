import { describe, expect, it } from 'vitest'
import { etaMinutes, haversineKm } from './eta'

const SUKANYA = { lat: 13.721, lng: 100.529 }
const OFFICE = { lat: 13.7466, lng: 100.5393 }
const VEJTHARA_OPD = { lat: 13.7645, lng: 100.5312 }

describe('haversineKm (AC-2)', () => {
  it('จุดเดียวกันได้ระยะทาง 0 กม.', () => {
    expect(haversineKm(VEJTHARA_OPD, VEJTHARA_OPD)).toBe(0)
  })

  it('สุกัญญาถึงอาคารผู้ป่วยนอกได้ประมาณ 4.843 กม.', () => {
    expect(haversineKm(SUKANYA, VEJTHARA_OPD)).toBeCloseTo(4.843, 2)
  })

  it('สำนักงานถึงอาคารผู้ป่วยนอกได้ประมาณ 2.174 กม.', () => {
    expect(haversineKm(OFFICE, VEJTHARA_OPD)).toBeCloseTo(2.174, 2)
  })

  it('ระยะทางเท่ากันไม่ว่าจะสลับจุดเริ่มและจุดหมาย', () => {
    expect(haversineKm(SUKANYA, VEJTHARA_OPD)).toBeCloseTo(haversineKm(VEJTHARA_OPD, SUKANYA), 10)
  })

  it('ละติจูดต่างกัน 1 องศาที่ลองจิจูดเดียวกันได้ประมาณ 111.19 กม. (R = 6371)', () => {
    expect(haversineKm({ lat: 13, lng: 100 }, { lat: 14, lng: 100 })).toBeCloseTo(111.19, 1)
  })
})

describe('etaMinutes (AC-2)', () => {
  it('ช่างว่างห่าง 4.843 กม. ได้ 20 นาที (เดินทาง 10 ปัดขึ้นจาก 9.686 + เตรียมตัว 10)', () => {
    expect(etaMinutes(4.843, 'available')).toBe(20)
  })

  it('ช่างกำลังทำงานอื่นห่าง 2.174 กม. ได้ 45 นาที (เดินทาง 5 + เตรียมตัว 40)', () => {
    expect(etaMinutes(2.174, 'busy')).toBe(45)
  })

  it('ห่าง 12 กม. ช่างว่างได้ 34 นาที', () => {
    expect(etaMinutes(12, 'available')).toBe(34)
  })

  it('ห่าง 12 กม. ช่างกำลังทำงานอื่นได้ 64 นาที', () => {
    expect(etaMinutes(12, 'busy')).toBe(64)
  })

  it('ระยะทาง 0 กม. ช่างว่างได้เฉพาะเวลาเตรียมตัว 10 นาที', () => {
    expect(etaMinutes(0, 'available')).toBe(10)
  })

  it('ระยะทาง 0 กม. ช่างกำลังทำงานอื่นได้ 40 นาที', () => {
    expect(etaMinutes(0, 'en_route')).toBe(40)
  })

  it('สถานะ busy, en_route และ onsite ใช้เวลาเตรียมตัว 40 นาทีเท่ากัน', () => {
    expect(etaMinutes(6, 'busy')).toBe(52)
    expect(etaMinutes(6, 'en_route')).toBe(52)
    expect(etaMinutes(6, 'onsite')).toBe(52)
  })

  it('ปัดขึ้นเฉพาะเวลาเดินทางแล้วจึงบวกเวลาเตรียมตัว (0.01 กม. ปัดเป็น 1 นาที)', () => {
    expect(etaMinutes(0.01, 'available')).toBe(11)
  })

  it('ระยะทางที่ได้เวลาเดินทางเป็นจำนวนเต็มพอดีไม่ถูกปัดเกิน (15 กม. = 30 นาที)', () => {
    expect(etaMinutes(15, 'available')).toBe(40)
  })

  it('ระยะทางไกลขึ้นได้ ETA ไม่น้อยลง', () => {
    expect(etaMinutes(5.1, 'available')).toBeGreaterThanOrEqual(etaMinutes(5, 'available'))
  })
})
