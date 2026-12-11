import { User } from 'lucide-react'

type Props = { engineer: { name: string; initials: string } | null }

// Avatar ช่าง ถ้ายังไม่มีช่างใช้วงเส้นประกับไอคอน user คู่กับ "ส่งช่าง"
// (หน้ารายละเอียดและการส่งช่างเป็นงานวันที่ 2 จึงยังเป็นข้อความ)
export const EngineerCell = ({ engineer }: Props) =>
  engineer ? (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span className="inline-grid size-[26px] shrink-0 place-items-center rounded-full bg-avatar text-2xs font-semibold text-ink">
        {engineer.initials}
      </span>
      {engineer.name}
    </span>
  ) : (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span className="inline-grid size-[26px] shrink-0 place-items-center rounded-full border-[1.5px] border-dashed border-line-strong text-ink-3">
        <User aria-hidden="true" className="size-3.5" />
      </span>
      <span className="text-brand">ส่งช่าง</span>
    </span>
  )
