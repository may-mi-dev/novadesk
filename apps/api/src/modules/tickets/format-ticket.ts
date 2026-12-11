// ตัวช่วยจัดรูปแบบ Ticket (ย้ายจาก legacy/ticket-utils.ts พฤติกรรมเดิมทุกประการ)
// แยกตามหน้าที่: ป้ายข้อความ, วันที่และเวลาไทย, แถวของรายการ, ตรวจข้อมูลแบบเดิม, CSV, การเรียง
// พฤติกรรมที่ดูเป็นบั๊กถูกคงไว้ตาม Characterization Test และจดไว้ใน HANDOFF.md

import { calcSla } from '../../legacy/sla'

// ---------- ป้ายข้อความ ----------

const STATUS_LABELS: Record<string, string> = {
  new: 'ใหม่',
  acknowledged: 'ตอบรับแล้ว',
  in_progress: 'กำลังแก้ไข',
  en_route: 'ช่างกำลังเดินทาง',
  waiting_customer: 'รอลูกค้า',
  resolved: 'แก้ไขแล้ว'
}

const PRIORITY_LABELS: Record<number, string> = {
  1: 'P1 วิกฤต',
  2: 'P2 สูง',
  3: 'P3 ปานกลาง',
  4: 'P4 คำขอบริการ'
}

const TIER_LABELS: Record<string, string> = {
  premium: 'Premium',
  standard: 'Standard',
  basic: 'Basic'
}

const lookup = (labels: Record<string, string>, key: string) =>
  Object.hasOwn(labels, key) ? labels[key] : undefined

/** สถานะเป็นข้อความไทย สถานะที่ไม่รู้จักคืนค่าเดิม */
export function statusLabel(status: string): string
export function statusLabel(status: string | undefined): string | undefined
export function statusLabel(status: string | undefined) {
  return status === undefined ? status : (lookup(STATUS_LABELS, status) ?? status)
}

/** ระดับความสำคัญเป็นข้อความไทย รับตัวเลขที่เป็นข้อความได้ นอกช่วงได้ "P" ตามด้วยค่า */
export const priorityLabel = (priority: number | string): string =>
  PRIORITY_LABELS[Number(priority)] ?? `P${priority}`

/** ระดับสัญญาเป็นชื่อที่แสดง ระดับที่ไม่รู้จักคืนค่าเดิม */
export const tierLabel = (tier: string): string => lookup(TIER_LABELS, tier) ?? tier

// ---------- วันที่และเวลาไทย (UTC+7) ----------

export const THAI_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.'
]

const THAI_OFFSET_MS = 7 * 60 * 60 * 1000
const BUDDHIST_ERA_OFFSET = 543

const toThaiClock = (date: Date) => new Date(date.getTime() + THAI_OFFSET_MS)

const parseDateValue = (value: string) =>
  value.length === 10 ? new Date(`${value}T00:00:00+07:00`) : new Date(value)

const pad2 = (n: number) => String(n).padStart(2, '0')

/** วันที่แบบไทย เช่น 30 ก.ย. 2569 รับ YYYY-MM-DD หรือเวลา ISO */
export const formatThaiDate = (value: string | null | undefined): string => {
  if (!value) return ''
  const th = toThaiClock(parseDateValue(value))
  return `${th.getUTCDate()} ${THAI_MONTHS[th.getUTCMonth()]} ${th.getUTCFullYear() + BUDDHIST_ERA_OFFSET}`
}

/** เวลาแบบไทย เช่น 12:45 */
export const formatThaiTime = (value: string | null | undefined): string => {
  if (!value) return ''
  const th = toThaiClock(new Date(value))
  return `${pad2(th.getUTCHours())}:${pad2(th.getUTCMinutes())}`
}

// ---------- แถวของรายการ Ticket ----------

export type TicketRowSource = {
  ticket: {
    id: number
    code: string
    title: string
    priority: number
    status: string
    requiresOnsite: boolean | number
    reportedAt: string
  }
  customer: { id: string; name: string }
  contract: { id: string; number: string; tier: string }
  engineer?: { id: string; name: string; initials: string } | { id: null } | null
}

const toEngineer = (engineer: TicketRowSource['engineer']) =>
  engineer && engineer.id
    ? { id: engineer.id, name: engineer.name, initials: engineer.initials }
    : null

/** ประกอบแถวของรายการ Ticket ให้หน้าเว็บ (row มาจาก Query แบบ Join) */
export const toTicketRow = (
  { ticket, customer, contract, engineer }: TicketRowSource,
  now?: Date
) => ({
  id: ticket.id,
  code: ticket.code,
  title: ticket.title,
  priority: ticket.priority,
  priorityLabel: priorityLabel(ticket.priority),
  status: ticket.status,
  statusLabel: statusLabel(ticket.status),
  requiresOnsite: Boolean(ticket.requiresOnsite),
  reportedAt: ticket.reportedAt,
  reportedAtText: `${formatThaiDate(ticket.reportedAt)} ${formatThaiTime(ticket.reportedAt)}`,
  customer: { id: customer.id, name: customer.name },
  contract: {
    id: contract.id,
    number: contract.number,
    tier: contract.tier,
    tierLabel: tierLabel(contract.tier)
  },
  engineer: toEngineer(engineer),
  sla: calcSla(ticket, contract.tier, now)
})

// ---------- ตรวจข้อมูลแบบเดิม (ก่อนใช้ Zod) ----------

export type TicketDraft = {
  title?: string
  customerId?: string
  contractId?: string
  priority?: number | null
}

const TITLE_MAX_LENGTH = 200

/** คืนรายการข้อความ Error ภาษาไทย ว่างเมื่อข้อมูลครบ */
export const validateTicket = (data: TicketDraft | null | undefined): string[] => {
  if (!data) return ['ไม่มีข้อมูล']
  const errors: string[] = []
  if (!data.title || data.title.trim() === '') errors.push('ต้องระบุเรื่อง')
  if (data.title && data.title.length > TITLE_MAX_LENGTH) errors.push('เรื่องยาวเกิน 200 ตัวอักษร')
  if (!data.customerId) errors.push('ต้องระบุลูกค้า')
  if (!data.contractId) errors.push('ต้องระบุสัญญา')
  if (data.priority === undefined || data.priority === null) errors.push('ต้องระบุระดับความสำคัญ')
  else if (data.priority < 1 || data.priority > 4) errors.push('ระดับความสำคัญต้องเป็น 1-4')
  return errors
}

// ---------- CSV (ใช้โดยสคริปต์รายงานภายนอก) ----------

export type CsvRow = {
  code: string
  title: string
  customer: { name: string }
  contract: { number: string; tier: string }
  priority: number
  status: string
  sla: { label: string }
}

const CSV_HEADER = 'code,title,customer,contract,tier,priority,status,sla\n'

const quote = (value: string) => `"${value.replace(/"/g, '""')}"`

// พฤติกรรมเดิม: ครอบเฉพาะคอลัมน์ title ชื่อลูกค้าที่มีจุลภาคทำให้คอลัมน์เลื่อน
const toCsvLine = (r: CsvRow) =>
  [
    r.code,
    quote(String(r.title)),
    r.customer.name,
    r.contract.number,
    r.contract.tier,
    r.priority,
    r.status,
    r.sla.label
  ].join(',')

export const toCsv = (rows: CsvRow[]): string =>
  CSV_HEADER + rows.map((r) => `${toCsvLine(r)}\n`).join('')

// ---------- การเรียง ----------

/** เรียงตามเลข Ticket จากใหม่ไปเก่า (พฤติกรรมเดิม: เทียบเป็นข้อความ และเรียงใน Array เดิม) */
export const sortByCodeDesc = <T extends { code: string }>(rows: T[]): T[] =>
  rows.sort((a, b) => (a.code < b.code ? 1 : a.code > b.code ? -1 : 0))
