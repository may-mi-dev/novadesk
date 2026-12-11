import type { ContractTier, Ticket } from '../../db/schema'
import { formatMinutes } from '../../legacy/sla'

// ขั้น SLA ทั้งหมดของ Ticket สำหรับหน้ารายละเอียด (design.md หัวข้อ 4 "ขั้น SLA")
// เป้าหมายนับแบบนาฬิกาธรรมดาเหมือน legacy/sla.ts ไปก่อน Day 3 จะแทนด้วย SLA Engine ที่นับเวลาทำการ

const HOUR = 60
const DAY = 24 * HOUR

const TARGET_MINUTES: Record<ContractTier, { ack: number; onsite: number; resolve: number }> = {
  premium: { ack: 15, onsite: 2 * HOUR, resolve: 6 * HOUR },
  standard: { ack: 30, onsite: 4 * HOUR, resolve: 1 * DAY },
  basic: { ack: 2 * HOUR, onsite: 1 * DAY, resolve: 3 * DAY }
}

// คำขอบริการ (P4) ทุกสัญญา: แก้ไขเสร็จภายใน 3 วัน ไม่มีขั้นถึงหน้างาน
const SERVICE_REQUEST_RESOLVE_MINUTES = 3 * DAY

export type SlaStepKey = 'reported' | 'ack' | 'onsite' | 'resolve'
export type SlaStepStatus = 'done' | 'current' | 'upcoming'

export type SlaStep = {
  key: SlaStepKey
  label: string
  status: SlaStepStatus
  /** เวลาที่ทำขั้นนี้จริง (ISO 8601 UTC) */
  doneAt: string | null
  /** เวลาครบกำหนดของขั้น (ไม่มีสำหรับขั้นรับแจ้ง) */
  dueAt: string | null
  /** ระยะ SLA ของขั้น เช่น "15 นาที" */
  targetLabel: string | null
  /** ขั้นที่ทำแล้วเกินเวลาครบกำหนดกี่นาที (null ถ้าทำทันหรือยังไม่ได้ทำ) */
  lateByMinutes: number | null
}

type StepTicket = Pick<
  Ticket,
  | 'priority'
  | 'requiresOnsite'
  | 'status'
  | 'reportedAt'
  | 'acknowledgedAt'
  | 'onsiteAt'
  | 'resolvedAt'
>

const addMinutes = (iso: string, minutes: number) =>
  new Date(new Date(iso).getTime() + minutes * 60_000).toISOString()

/**
 * ขั้น SLA ตามลำดับ: รับแจ้ง, ตอบรับ, ถึงหน้างาน (เฉพาะ Ticket ที่ต้องไปหน้างานและไม่ใช่ P4), แก้ไขเสร็จ
 * ขั้นแรกที่ยังไม่ทำเป็นขั้นปัจจุบัน (ตรงกับ nextStage ของ legacy/sla.ts) Ticket ที่แก้ไขแล้วไม่มีขั้นปัจจุบัน
 */
export const buildSlaSteps = (ticket: StepTicket, tier: ContractTier): SlaStep[] => {
  const targets = TARGET_MINUTES[tier]
  const isServiceRequest = ticket.priority === 4
  const timed = [
    { key: 'ack' as const, label: 'ตอบรับ', doneAt: ticket.acknowledgedAt, minutes: targets.ack },
    ...(ticket.requiresOnsite && !isServiceRequest
      ? [
          {
            key: 'onsite' as const,
            label: 'ถึงหน้างาน',
            doneAt: ticket.onsiteAt,
            minutes: targets.onsite
          }
        ]
      : []),
    {
      key: 'resolve' as const,
      label: 'แก้ไขเสร็จ',
      doneAt: ticket.status === 'resolved' ? (ticket.resolvedAt ?? ticket.reportedAt) : null,
      minutes: isServiceRequest ? SERVICE_REQUEST_RESOLVE_MINUTES : targets.resolve
    }
  ]

  const currentIndex = timed.findIndex((step) => step.doneAt === null)
  return [
    {
      key: 'reported',
      label: 'รับแจ้ง',
      status: 'done',
      doneAt: ticket.reportedAt,
      dueAt: null,
      targetLabel: null,
      lateByMinutes: null
    },
    ...timed.map((step, index): SlaStep => {
      const dueAt = addMinutes(ticket.reportedAt, step.minutes)
      const late =
        step.doneAt === null
          ? 0
          : Math.ceil((new Date(step.doneAt).getTime() - new Date(dueAt).getTime()) / 60_000)
      return {
        key: step.key,
        label: step.label,
        status: step.doneAt !== null ? 'done' : index === currentIndex ? 'current' : 'upcoming',
        doneAt: step.doneAt,
        dueAt,
        targetLabel: formatMinutes(step.minutes),
        lateByMinutes: late > 0 ? late : null
      }
    })
  ]
}
