import { Check } from 'lucide-react'
import type { SlaState, SlaStep } from '../lib/api'
import { formatTime } from '../lib/thai-time'

type Props = {
  steps: SlaStep[]
  /** สถานะ SLA ของขั้นปัจจุบัน ใช้กำหนดสีเส้นบนและข้อความเวลา */
  state: SlaState
  /** ข้อความเวลาที่เหลือของขั้นปัจจุบัน เช่น "เหลือ 25 นาที" */
  remainingLabel: string
}

const CURRENT_TOP_LINE: Record<SlaState, string> = {
  ok: 'shadow-[inset_0_3px_0_var(--color-sla-ok)]',
  risk: 'shadow-[inset_0_3px_0_var(--color-sla-risk)]',
  breach: 'shadow-[inset_0_3px_0_var(--color-sla-breach)]',
  paused: 'shadow-[inset_0_3px_0_var(--color-sla-paused)]'
}

const CURRENT_TEXT: Record<SlaState, string> = {
  ok: 'text-sla-ok',
  risk: 'text-sla-risk',
  breach: 'text-sla-breach',
  paused: 'text-ink-2'
}

const GRID_COLUMNS: Record<number, string> = { 3: 'grid-cols-3', 4: 'grid-cols-4' }

const stepDetail = (step: SlaStep) => {
  if (step.key === 'reported' && step.doneAt) return formatTime(step.doneAt)
  if (step.status === 'done' && step.doneAt) {
    return step.lateByMinutes !== null
      ? `${formatTime(step.doneAt)} เกิน ${step.lateByMinutes} นาที`
      : `${formatTime(step.doneAt)} ภายใน ${step.targetLabel ?? ''}`.trim()
  }
  return step.dueAt ? `ภายใน ${formatTime(step.dueAt)}` : ''
}

// ขั้น SLA: ขั้นที่ทำทัน SLA มีไอคอน check ขั้นที่ทำเกินแสดง "เกิน X นาที" สีเกิน SLA ขั้นปัจจุบันมีเส้นบนสีตาม SLA (design.md หัวข้อ 4)
export const SlaSteps = ({ steps, state, remainingLabel }: Props) => (
  <ol
    aria-label="ขั้น SLA"
    className={`mb-6 grid rounded-md border border-line bg-surface ${GRID_COLUMNS[steps.length] ?? 'grid-cols-4'}`}
  >
    {steps.map((step) => {
      const current = step.status === 'current'
      return (
        <li
          key={step.key}
          aria-current={current ? 'step' : undefined}
          className={`border-r border-line px-4 py-3 last:border-r-0 ${current ? CURRENT_TOP_LINE[state] : ''}`}
        >
          <b className="flex items-center gap-1 font-semibold">
            {step.label}
            {step.status === 'done' && step.lateByMinutes === null && (
              <Check aria-label="ผ่านแล้ว" className="size-4 shrink-0 text-sla-ok" />
            )}
          </b>
          <span
            className={`block text-sm tabular-nums ${
              current
                ? `font-semibold ${CURRENT_TEXT[state]}`
                : step.lateByMinutes !== null
                  ? 'font-semibold text-sla-breach'
                  : 'text-ink-2'
            }`}
          >
            {stepDetail(step)}
            {current && ` ${remainingLabel}`}
          </span>
        </li>
      )
    })}
  </ol>
)
