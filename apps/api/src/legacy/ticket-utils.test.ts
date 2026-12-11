// Characterization Test: บันทึกพฤติกรรมปัจจุบันของ legacy/ticket-utils.ts ไว้คุ้มครองการ Refactor
// ค่าที่คาดหวังมาจากการรันโค้ดปัจจุบัน ไม่ใช่ Requirement กรณีที่ดูเป็นบั๊กทำเครื่องหมาย // พฤติกรรมเดิม
import { describe, expect, it } from 'vitest'
import { TEST_NOW } from '../db/test-utils'
import {
  formatThaiDate,
  formatThaiTime,
  priorityLabel,
  sortByCodeDesc,
  statusLabel,
  THAI_MONTHS,
  tierLabel,
  toCsv,
  toTicketRow,
  validateTicket
} from './ticket-utils'

describe('THAI_MONTHS', () => {
  it('มีชื่อเดือนย่อ 12 เดือน เริ่มที่ ม.ค.', () => {
    expect(THAI_MONTHS).toHaveLength(12)
    expect(THAI_MONTHS[0]).toBe('ม.ค.')
    expect(THAI_MONTHS[8]).toBe('ก.ย.')
    expect(THAI_MONTHS[11]).toBe('ธ.ค.')
  })
})

describe('statusLabel', () => {
  it('แปลงทุกสถานะเป็นข้อความไทย', () => {
    expect(statusLabel('new')).toBe('ใหม่')
    expect(statusLabel('acknowledged')).toBe('ตอบรับแล้ว')
    expect(statusLabel('in_progress')).toBe('กำลังแก้ไข')
    expect(statusLabel('en_route')).toBe('ช่างกำลังเดินทาง')
    expect(statusLabel('waiting_customer')).toBe('รอลูกค้า')
    expect(statusLabel('resolved')).toBe('แก้ไขแล้ว')
  })

  it('สถานะที่ไม่รู้จักคืนค่าเดิมกลับไป', () => {
    // พฤติกรรมเดิม: ไม่แจ้ง Error
    expect(statusLabel('closed')).toBe('closed')
    expect(statusLabel(undefined)).toBeUndefined()
  })
})

describe('priorityLabel', () => {
  it('แปลง P1-P4 เป็นข้อความไทย', () => {
    expect(priorityLabel(1)).toBe('P1 วิกฤต')
    expect(priorityLabel(2)).toBe('P2 สูง')
    expect(priorityLabel(3)).toBe('P3 ปานกลาง')
    expect(priorityLabel(4)).toBe('P4 คำขอบริการ')
  })

  it('รับตัวเลขที่เป็นข้อความได้ และระดับนอกช่วงได้แค่ P ตามด้วยค่า', () => {
    // พฤติกรรมเดิม: เทียบแบบ == จึงรับ '2' ได้
    expect(priorityLabel('2')).toBe('P2 สูง')
    // พฤติกรรมเดิม: ไม่ตรวจช่วง
    expect(priorityLabel(5)).toBe('P5')
  })
})

describe('tierLabel', () => {
  it('แปลงระดับสัญญาเป็นชื่อที่แสดง', () => {
    expect(tierLabel('premium')).toBe('Premium')
    expect(tierLabel('standard')).toBe('Standard')
    expect(tierLabel('basic')).toBe('Basic')
  })

  it('ระดับที่ไม่รู้จักคืนค่าเดิม', () => {
    // พฤติกรรมเดิม
    expect(tierLabel('gold')).toBe('gold')
  })
})

describe('formatThaiDate', () => {
  it('วันที่ YYYY-MM-DD เป็นวันที่ไทยแบบพุทธศักราช', () => {
    expect(formatThaiDate('2026-09-30')).toBe('30 ก.ย. 2569')
    expect(formatThaiDate('2027-01-01')).toBe('1 ม.ค. 2570')
  })

  it('เวลา ISO แบบ UTC แปลงเป็นวันที่ตามเวลาประเทศไทย', () => {
    expect(formatThaiDate('2026-12-03T07:00:00.000Z')).toBe('3 ธ.ค. 2569')
    // 17:30 UTC คือ 00:30 ของวันถัดไปในประเทศไทย
    expect(formatThaiDate('2026-12-03T17:30:00.000Z')).toBe('4 ธ.ค. 2569')
  })

  it('ค่าว่างคืนข้อความว่าง', () => {
    expect(formatThaiDate('')).toBe('')
    expect(formatThaiDate(null)).toBe('')
  })
})

describe('formatThaiTime', () => {
  it('แสดงชั่วโมงและนาทีตามเวลาไทย เติมศูนย์ด้านหน้า', () => {
    expect(formatThaiTime('2026-12-03T07:05:00.000Z')).toBe('14:05')
    expect(formatThaiTime('2026-12-02T18:00:00.000Z')).toBe('01:00')
  })

  it('ค่าว่างคืนข้อความว่าง', () => {
    expect(formatThaiTime('')).toBe('')
    expect(formatThaiTime(undefined)).toBe('')
  })
})

describe('toTicketRow', () => {
  const ticket = {
    id: 7,
    code: 'ND-2042',
    title: 'Wi-Fi ชั้น 3 อาคารผู้ป่วยนอกใช้งานไม่ได้',
    priority: 2,
    status: 'acknowledged',
    requiresOnsite: 1,
    reportedAt: '2026-12-03T05:25:00.000Z',
    acknowledgedAt: '2026-12-03T05:32:00.000Z',
    onsiteAt: null,
    pausedReason: null
  }
  const customer = { id: 'cus-vejthara', name: 'รพ.เวชธารา', contactName: 'x', contactPhone: 'y' }
  const contract = { id: 'ma-2569-014', number: 'MA-2569-014', tier: 'premium' }
  const engineer = { id: 'eng-wichai', name: 'วิชัย สายทอง', initials: 'วส', team: 'onsite' }

  it('ประกอบแถวของรายการ Ticket ให้หน้าเว็บ', () => {
    const row = toTicketRow({ ticket, customer, contract, engineer }, TEST_NOW)

    expect(row).toEqual({
      id: 7,
      code: 'ND-2042',
      title: 'Wi-Fi ชั้น 3 อาคารผู้ป่วยนอกใช้งานไม่ได้',
      priority: 2,
      priorityLabel: 'P2 สูง',
      status: 'acknowledged',
      statusLabel: 'ตอบรับแล้ว',
      requiresOnsite: true,
      reportedAt: '2026-12-03T05:25:00.000Z',
      reportedAtText: '3 ธ.ค. 2569 12:25',
      customer: { id: 'cus-vejthara', name: 'รพ.เวชธารา' },
      contract: { id: 'ma-2569-014', number: 'MA-2569-014', tier: 'premium', tierLabel: 'Premium' },
      engineer: { id: 'eng-wichai', name: 'วิชัย สายทอง', initials: 'วส' },
      sla: {
        stage: 'onsite',
        stageName: 'ถึงหน้างาน',
        state: 'risk',
        remainingMinutes: 25,
        usedPercent: 79,
        label: 'ถึงหน้างาน เหลือ 25 นาที',
        target: 'SLA 2 ชม.'
      }
    })
  })

  it('ไม่มีช่าง หรือช่างที่ไม่มี id ให้ engineer เป็น null', () => {
    expect(
      toTicketRow({ ticket, customer, contract, engineer: null }, TEST_NOW).engineer
    ).toBeNull()
    // พฤติกรรมเดิม: Left Join ที่ไม่พบช่างอาจได้ Object ที่ id เป็น null
    expect(
      toTicketRow({ ticket, customer, contract, engineer: { id: null } }, TEST_NOW).engineer
    ).toBeNull()
  })

  it('requiresOnsite ที่เป็น 0 แปลงเป็น false', () => {
    const row = toTicketRow(
      { ticket: { ...ticket, requiresOnsite: 0 }, customer, contract },
      TEST_NOW
    )
    expect(row.requiresOnsite).toBe(false)
  })
})

describe('validateTicket', () => {
  const valid = { title: 'VPN หลุด', customerId: 'c', contractId: 'k', priority: 2 }

  it('ข้อมูลครบคืนรายการว่าง', () => {
    expect(validateTicket(valid)).toEqual([])
  })

  it('ไม่มีข้อมูลเลย', () => {
    expect(validateTicket(null)).toEqual(['ไม่มีข้อมูล'])
  })

  it('ขาดทุกฟิลด์', () => {
    expect(validateTicket({})).toEqual([
      'ต้องระบุเรื่อง',
      'ต้องระบุลูกค้า',
      'ต้องระบุสัญญา',
      'ต้องระบุระดับความสำคัญ'
    ])
  })

  it('เรื่องเป็นช่องว่างล้วน และเรื่องยาวเกิน 200 ตัวอักษร', () => {
    expect(validateTicket({ ...valid, title: '   ' })).toEqual(['ต้องระบุเรื่อง'])
    expect(validateTicket({ ...valid, title: 'ก'.repeat(201) })).toEqual(['เรื่องยาวเกิน 200 ตัวอักษร'])
    // พฤติกรรมเดิม: ช่องว่าง 201 ตัวได้ Error ทั้งสองข้อพร้อมกัน
    expect(validateTicket({ ...valid, title: ' '.repeat(201) })).toEqual([
      'ต้องระบุเรื่อง',
      'เรื่องยาวเกิน 200 ตัวอักษร'
    ])
  })

  it('ระดับความสำคัญนอกช่วง 1-4', () => {
    expect(validateTicket({ ...valid, priority: 0 })).toEqual(['ระดับความสำคัญต้องเป็น 1-4'])
    expect(validateTicket({ ...valid, priority: 5 })).toEqual(['ระดับความสำคัญต้องเป็น 1-4'])
    // พฤติกรรมเดิม: null ถือว่าไม่ได้ระบุ และทศนิยมในช่วงผ่าน
    expect(validateTicket({ ...valid, priority: null })).toEqual(['ต้องระบุระดับความสำคัญ'])
    expect(validateTicket({ ...valid, priority: 2.5 })).toEqual([])
  })
})

describe('toCsv', () => {
  const row = {
    code: 'ND-2042',
    title: 'Wi-Fi "ชั้น 3" ใช้ไม่ได้',
    customer: { name: 'รพ.เวชธารา' },
    contract: { number: 'MA-2569-014', tier: 'premium' },
    priority: 2,
    status: 'acknowledged',
    sla: { label: 'ถึงหน้างาน เหลือ 25 นาที' }
  }

  it('มีหัวคอลัมน์และครอบเรื่องด้วยเครื่องหมายคำพูด', () => {
    expect(toCsv([row])).toBe(
      'code,title,customer,contract,tier,priority,status,sla\n' +
        'ND-2042,"Wi-Fi ""ชั้น 3"" ใช้ไม่ได้",รพ.เวชธารา,MA-2569-014,premium,2,acknowledged,ถึงหน้างาน เหลือ 25 นาที\n'
    )
  })

  it('รายการว่างคืนเฉพาะหัวคอลัมน์', () => {
    expect(toCsv([])).toBe('code,title,customer,contract,tier,priority,status,sla\n')
  })

  it('ชื่อลูกค้าที่มีจุลภาคไม่ถูกครอบ ทำให้คอลัมน์เลื่อน', () => {
    // พฤติกรรมเดิม (น่าจะเป็นบั๊ก): customer และ sla ไม่ได้ Escape
    const csv = toCsv([{ ...row, customer: { name: 'บจ. เอ, บี' } }])
    expect(csv.split('\n')[1]!.split(',')).toHaveLength(9)
  })
})

describe('sortByCodeDesc', () => {
  it('เรียงเลข Ticket จากใหม่ไปเก่า', () => {
    const rows = [{ code: 'ND-2038' }, { code: 'ND-2044' }, { code: 'ND-2040' }]
    expect(sortByCodeDesc(rows).map((r) => r.code)).toEqual(['ND-2044', 'ND-2040', 'ND-2038'])
  })

  it('เทียบเป็นข้อความ ND-999 จึงมาก่อน ND-1000', () => {
    // พฤติกรรมเดิม (บั๊กแบบเดียวกับ Issue #1)
    const rows = [{ code: 'ND-1000' }, { code: 'ND-999' }]
    expect(sortByCodeDesc(rows).map((r) => r.code)).toEqual(['ND-999', 'ND-1000'])
  })

  it('เรียงใน Array เดิมและคืน Array เดิม', () => {
    // พฤติกรรมเดิม: แก้ Array ที่ส่งเข้ามา
    const rows = [{ code: 'ND-1' }, { code: 'ND-2' }]
    const result = sortByCodeDesc(rows)
    expect(result).toBe(rows)
    expect(rows[0]!.code).toBe('ND-2')
  })
})
