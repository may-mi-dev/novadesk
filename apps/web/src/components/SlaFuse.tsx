import type { CSSProperties } from 'react'
import type { SlaState } from '../lib/api'

type Props = { state: SlaState; usedPercent: number; label: string; target: string }

// SLA Fuse: แถบเวลาที่ใช้ไปของขั้นถัดไป พร้อมข้อความเสมอ (design.md หัวข้อ 4)
export const SlaFuse = ({ state, usedPercent, label, target }: Props) => (
  <div className="fuse" data-state={state} style={{ '--used': usedPercent } as CSSProperties}>
    <div className="fuse-track">
      <div className="fuse-fill" />
    </div>
    <div className="fuse-label">
      <strong>{label}</strong>
      <span>{target}</span>
    </div>
  </div>
)

// เส้นสีซ้ายของแถวตามสถานะ SLA (หยุดนับไม่มีเส้น)
export const SLA_ROW_SHADOW: Record<SlaState, string> = {
  ok: '',
  risk: 'shadow-[inset_3px_0_0_var(--color-sla-risk)]',
  breach: 'shadow-[inset_3px_0_0_var(--color-sla-breach)]',
  paused: ''
}
