import { Truck, User } from 'lucide-react'
import { useId, useState, type KeyboardEvent } from 'react'
import type { EngineerSuggestion } from '../lib/api'

type Props = {
  suggestions: EngineerSuggestion[]
  /** ช่างที่รับผิดชอบ Ticket อยู่แล้ว (ถ้ามี) */
  currentEngineer: { name: string; initials: string } | null
  submitting: boolean
  error: string | null
  onDispatch: (engineer: EngineerSuggestion) => void
}

/** ชื่อต้นของช่างสำหรับปุ่มและ Toast เช่น "วิชัย สายทอง" → "วิชัย" */
export const firstName = (name: string) => name.split(' ')[0] ?? name

const whereabouts = (engineer: EngineerSuggestion) => {
  const site = engineer.currentSite?.name
  if (engineer.status === 'en_route' && site) return `กำลังไป ${site}`
  if (engineer.status === 'onsite' && site) return `อยู่ที่ ${site}`
  if (engineer.status === 'available') return 'ว่าง'
  return 'กำลังทำงานอื่น'
}

const Avatar = ({ initials }: { initials: string }) => (
  <span className="inline-grid size-[26px] shrink-0 place-items-center rounded-full bg-avatar text-2xs font-semibold text-ink">
    {initials}
  </span>
)

/**
 * ตัวเลือกช่าง: Listbox ตาม WAI-ARIA (design.md หัวข้อ 8)
 * Tab เข้า Listbox, ลูกศรขึ้นลงเลื่อนรายการ, Enter เลือก, Esc ยกเลิกการเลือก
 * เรียงตามที่ API แนะนำ (ช่างลูกค้าเดียวกันที่ทัน SLA ก่อน แล้วตาม ETA)
 */
export const EngineerPicker = ({
  suggestions,
  currentEngineer,
  submitting,
  error,
  onDispatch
}: Props) => {
  const listId = useId()
  const [activeIndex, setActiveIndex] = useState(-1)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = suggestions.find((s) => s.engineerId === selectedId) ?? null
  const optionId = (index: number) => `${listId}-option-${index}`

  const handleKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    if (suggestions.length === 0) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((index) => Math.min(index + 1, suggestions.length - 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((index) => Math.max(index - 1, 0))
    } else if (event.key === 'Home') {
      event.preventDefault()
      setActiveIndex(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      setActiveIndex(suggestions.length - 1)
    } else if (event.key === 'Enter' || event.key === ' ') {
      const engineer = suggestions[activeIndex]
      if (!engineer) return
      event.preventDefault()
      setSelectedId(engineer.engineerId)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setSelectedId(null)
      setActiveIndex(-1)
    }
  }

  const cancel = () => {
    setSelectedId(null)
    setActiveIndex(-1)
  }

  // ช่องนี้แสดงเฉพาะช่างที่รับผิดชอบจริง ช่างที่เลือกไว้ยังไม่ถือว่าส่งแล้ว
  const shown = currentEngineer

  return (
    <div className="p-4">
      <div className="mb-1 text-sm text-ink-2">ช่างผู้รับผิดชอบ</div>
      <div className="flex items-center gap-2 rounded-sm border border-line-strong bg-surface px-2.5 py-1">
        {shown ? (
          <>
            <Avatar initials={shown.initials} />
            {shown.name}
          </>
        ) : (
          <>
            <span className="inline-grid size-[26px] shrink-0 place-items-center rounded-full border-[1.5px] border-dashed border-line-strong text-ink-3">
              <User aria-hidden="true" className="size-3.5" />
            </span>
            ยังไม่มีช่าง
          </>
        )}
      </div>

      <div className="mt-2 rounded-md border border-line-strong bg-surface">
        <div id={`${listId}-hint`} className="px-3 pt-2 text-xs text-ink-2">
          เรียงตามเวลาเดินทางถึงหน้างานโดยประมาณ
        </div>
        {suggestions.length === 0 ? (
          <p className="px-3 py-3 text-sm text-ink-2">
            ไม่มีช่างที่เข้างานอยู่ตอนนี้ ติดต่อหัวหน้าทีมเพื่อหาช่างสำรอง
          </p>
        ) : (
          <ul
            role="listbox"
            aria-label="เลือกช่าง"
            aria-describedby={`${listId}-hint`}
            aria-activedescendant={activeIndex >= 0 ? optionId(activeIndex) : undefined}
            tabIndex={0}
            onKeyDown={handleKeyDown}
            className="m-0 list-none p-1"
          >
            {suggestions.map((engineer, index) => {
              const isSelected = engineer.engineerId === selectedId
              const isActive = index === activeIndex
              return (
                <li
                  key={engineer.engineerId}
                  id={optionId(index)}
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    setActiveIndex(index)
                    setSelectedId(engineer.engineerId)
                  }}
                  className={`grid cursor-pointer grid-cols-[26px_1fr_auto] items-center gap-2 rounded-sm px-2 py-1.5 ${
                    isSelected ? 'bg-brand-soft' : isActive ? 'bg-row-hover' : 'hover:bg-row-hover'
                  } ${isActive ? 'outline-2 outline-brand' : ''}`}
                >
                  <Avatar initials={engineer.initials} />
                  <span>
                    {engineer.name}
                    <small className="block text-xs leading-snug text-ink-2">
                      {whereabouts(engineer)}
                      {engineer.sameCustomer && ' · ลูกค้าเดียวกัน'}
                    </small>
                  </span>
                  <span
                    className={`text-right text-sm leading-tight font-semibold tabular-nums ${
                      engineer.fitsSla ? 'text-ink' : 'text-sla-breach'
                    }`}
                  >
                    {engineer.etaMinutes} นาที
                    <small
                      className={`block text-xs font-medium ${engineer.fitsSla ? 'text-ink-2' : 'text-sla-breach'}`}
                    >
                      {engineer.fitsSla ? 'ทัน SLA' : `ไม่ทัน ${engineer.lateByMinutes ?? 0} นาที`}
                    </small>
                  </span>
                </li>
              )
            })}
          </ul>
        )}
        <div className="border-t border-line px-3 py-2 text-xs text-ink-2">
          กด Enter เพื่อเลือก, Esc เพื่อปิด
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm text-ink">
          {error}
        </p>
      )}

      <div className="mt-3 flex justify-end gap-2">
        <button
          type="button"
          onClick={cancel}
          disabled={!selected || submitting}
          className="inline-flex items-center gap-1.5 rounded-sm border border-line-strong bg-surface px-3.5 py-1.5 font-medium text-ink hover:bg-paper disabled:cursor-not-allowed disabled:text-ink-2"
        >
          ยกเลิก
        </button>
        <button
          type="button"
          onClick={() => selected && onDispatch(selected)}
          disabled={!selected || submitting}
          className="inline-flex items-center gap-1.5 rounded-sm border border-brand bg-brand px-3.5 py-1.5 font-medium text-surface hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Truck aria-hidden="true" className="size-4" />
          {selected ? `ส่ง${firstName(selected.name)}ไปหน้างาน` : 'เลือกช่างก่อนส่ง'}
        </button>
      </div>
    </div>
  )
}
