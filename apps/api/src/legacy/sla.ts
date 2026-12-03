/* eslint-disable @typescript-eslint/no-explicit-any */
// SLA แบบเดิม (Legacy) ที่ยังถูกเรียกใช้จากรายการ Ticket
// TODO(2568): ยังไม่รองรับเวลาทำการ 08:30-17:30 และวันหยุด สัญญา Standard และ Basic จึงนับเวลาแบบนาฬิกาธรรมดา
// TODO: ค่าเป้าหมายซ้ำกับเอกสารสัญญา ถ้าสัญญาเปลี่ยนต้องตามแก้หลายที่
// ห้ามลอกรูปแบบไฟล์นี้ไปใช้กับโค้ดใหม่ วันที่ 3 ของ Workshop จะแทนที่ด้วย SLA Engine

const MIN = 1
const HOUR = 60
const DAY = 24 * 60

// เป้าหมายเป็นนาที (นับแบบนาฬิกาธรรมดา ซึ่งไม่ถูกต้องสำหรับ Standard และ Basic)
const TARGETS: any = {
  premium: { ack: 15 * MIN, onsite: 2 * HOUR, resolve: 6 * HOUR },
  standard: { ack: 30 * MIN, onsite: 4 * HOUR, resolve: 1 * DAY },
  basic: { ack: 2 * HOUR, onsite: 1 * DAY, resolve: 3 * DAY }
}

const STAGE_NAMES: any = {
  ack: 'ตอบรับ',
  onsite: 'ถึงหน้างาน',
  resolve: 'แก้ไขเสร็จ'
}

export function formatMinutes(mins: any) {
  let m = Math.abs(Math.round(mins))
  if (m >= DAY) {
    const d = Math.floor(m / DAY)
    m = m - d * DAY
    const h = Math.floor(m / HOUR)
    if (h > 0) return d + ' วัน ' + h + ' ชม.'
    return d + ' วัน'
  }
  if (m >= HOUR) {
    const h = Math.floor(m / HOUR)
    const r = m - h * HOUR
    if (r > 0) return h + ' ชม. ' + r + ' นาที'
    return h + ' ชม.'
  }
  return m + ' นาที'
}

export function nextStage(ticket: any) {
  if (ticket.status == 'resolved') return null
  if (!ticket.acknowledgedAt) return 'ack'
  if (ticket.priority == 4) return 'resolve'
  if (ticket.requiresOnsite && !ticket.onsiteAt) return 'onsite'
  return 'resolve'
}

// คืนค่า { stage, stageName, state, remainingMinutes, usedPercent, label, target }
export function calcSla(ticket: any, tier: any, now?: any) {
  const current = now ? new Date(now) : new Date()
  const stage = nextStage(ticket)
  if (!stage) {
    return {
      stage: null,
      stageName: '',
      state: 'ok',
      remainingMinutes: 0,
      usedPercent: 100,
      label: 'แก้ไขแล้ว',
      target: ''
    }
  }
  let target = TARGETS[tier][stage]
  // คำขอบริการ (P4) ทุกสัญญา: แก้ไขเสร็จภายใน 3 วัน
  if (ticket.priority == 4 && stage == 'resolve') target = 3 * DAY
  const reported = new Date(ticket.reportedAt)
  const used = (current.getTime() - reported.getTime()) / 60000
  const remaining = Math.round(target - used)
  let usedPercent = Math.round((used / target) * 100)
  if (usedPercent > 100) usedPercent = 100
  if (usedPercent < 0) usedPercent = 0

  if (ticket.status == 'waiting_customer') {
    return {
      stage: stage,
      stageName: STAGE_NAMES[stage],
      state: 'paused',
      remainingMinutes: remaining,
      usedPercent: usedPercent,
      label: 'หยุดนับ',
      target: ticket.pausedReason || 'รอลูกค้า'
    }
  }

  let state = 'ok'
  if (remaining <= 0) state = 'breach'
  else if (remaining <= target * 0.25) state = 'risk'

  let label
  if (remaining <= 0) label = STAGE_NAMES[stage] + ' เกิน ' + formatMinutes(remaining)
  else label = STAGE_NAMES[stage] + ' เหลือ ' + formatMinutes(remaining)

  return {
    stage: stage,
    stageName: STAGE_NAMES[stage],
    state: state,
    remainingMinutes: remaining,
    usedPercent: usedPercent,
    label: label,
    target: 'SLA ' + formatMinutes(target)
  }
}
