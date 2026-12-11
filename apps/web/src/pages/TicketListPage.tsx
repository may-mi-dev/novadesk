import { Plus, Search } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { EngineerCell } from '../components/EngineerCell'
import { IntakeDialog } from '../components/IntakeDialog'
import { SLA_ROW_SHADOW, SlaFuse } from '../components/SlaFuse'
import { PriorityBars, StatusLabel, TierBadge } from '../components/TicketBadges'
import { getJson, type Contract, type Customer, type TicketListItem } from '../lib/api'

type State =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; items: TicketListItem[] }

type TabKey = 'all' | 'risk' | 'breach' | 'onsite' | 'waiting'

const TABS: { key: TabKey; label: string; match: (t: TicketListItem) => boolean }[] = [
  { key: 'all', label: 'ทั้งหมด', match: () => true },
  { key: 'risk', label: 'ใกล้เกิน SLA', match: (t) => t.sla.state === 'risk' },
  { key: 'breach', label: 'เกิน SLA', match: (t) => t.sla.state === 'breach' },
  { key: 'onsite', label: 'ต้องไปหน้างาน', match: (t) => t.requiresOnsite },
  { key: 'waiting', label: 'รอลูกค้า', match: (t) => t.status === 'waiting_customer' }
]

// เรียงตามเวลาที่เหลือของ SLA ขั้นถัดไป น้อยไปมาก Ticket ที่หยุดนับอยู่ท้ายสุด
const bySlaRemaining = (a: TicketListItem, b: TicketListItem) => {
  const pausedA = a.sla.state === 'paused' ? 1 : 0
  const pausedB = b.sla.state === 'paused' ? 1 : 0
  return pausedA - pausedB || a.sla.remainingMinutes - b.sla.remainingMinutes
}

const filterClass =
  'rounded-sm border border-line-strong bg-surface px-2.5 py-1 text-sm hover:bg-paper'

const isTypingTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)

export const TicketListPage = () => {
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [query, setQuery] = useState('')
  const [customerId, setCustomerId] = useState('')
  const [contractId, setContractId] = useState('')
  const [tab, setTab] = useState<TabKey>('all')
  const [customers, setCustomers] = useState<Customer[]>([])
  const [contracts, setContracts] = useState<Contract[]>([])
  const [intakeOpen, setIntakeOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const searchRef = useRef<HTMLInputElement>(null)

  // ข้อมูลตัวกรอง
  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      getJson<{ items: Customer[] }>('/api/customers', controller.signal),
      getJson<{ items: Contract[] }>('/api/contracts', controller.signal)
    ])
      .then(([c, k]) => {
        setCustomers(c.items)
        setContracts(k.items)
      })
      .catch(() => {
        // ตัวกรองว่างได้ รายการ Ticket ยังแสดง Error ของตัวเอง
      })
    return () => controller.abort()
  }, [])

  // รายการ Ticket: ค้นหาและกรองลูกค้าที่ API (หน่วงการพิมพ์ 250 ms)
  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams()
    if (query.trim()) params.set('q', query.trim())
    if (customerId) params.set('customerId', customerId)
    const timer = setTimeout(() => {
      getJson<{ items: TicketListItem[] }>(`/api/tickets?${params}`, controller.signal)
        .then((data) => setState({ kind: 'ready', items: data.items }))
        .catch((error: unknown) => {
          if (controller.signal.aborted) return
          const message = error instanceof Error ? error.message : 'โหลดรายการ Ticket ไม่สำเร็จ'
          setState({ kind: 'error', message })
        })
    }, 250)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query, customerId, reloadKey])

  // กด / เพื่อเริ่มค้นหา
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || isTypingTarget(event.target) || intakeOpen) return
      event.preventDefault()
      searchRef.current?.focus()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [intakeOpen])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(timer)
  }, [toast])

  const items = useMemo(() => {
    if (state.kind !== 'ready') return []
    const filtered = contractId
      ? state.items.filter((t) => t.contract.id === contractId)
      : state.items
    return [...filtered].sort(bySlaRemaining)
  }, [state, contractId])

  const visible = items.filter(TABS.find((t) => t.key === tab)!.match)
  const contractCount = new Set(items.map((t) => t.contract.id)).size
  const contractOptions = customerId
    ? contracts.filter((c) => c.customerId === customerId)
    : contracts

  const onCreated = useCallback((code: string) => {
    setIntakeOpen(false)
    setToast(`รับแจ้งเหตุ ${code} แล้ว`)
    setReloadKey((key) => key + 1)
  }, [])

  return (
    <>
      <header className="flex items-center gap-4 border-b border-line bg-surface px-8 py-3">
        <label
          role="search"
          className="flex max-w-[480px] flex-1 items-center gap-2 rounded-sm border border-line-strong bg-paper px-3 py-1.5 focus-within:ring-3 focus-within:ring-brand/35"
        >
          <Search aria-hidden="true" className="size-4 shrink-0 text-ink-2" />
          <span className="sr-only">ค้นหา Ticket</span>
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="ค้นหาเลข Ticket, เรื่อง, ลูกค้า หรือเลขสัญญา"
            className="min-w-0 flex-1 bg-transparent placeholder:text-ink-3 focus-visible:ring-0"
          />
          <kbd className="rounded-sm border border-line-strong bg-surface px-1.5 font-sans text-xs text-ink-2">
            /
          </kbd>
        </label>
        <button
          type="button"
          onClick={() => setIntakeOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-sm border border-brand bg-brand px-3.5 py-1.5 font-medium text-surface hover:bg-brand-hover"
        >
          <Plus aria-hidden="true" className="size-4" />
          รับแจ้งเหตุ
        </button>
      </header>

      <main className="px-8 pt-6 pb-8">
        <div className="mb-4">
          <h1 className="text-xl font-semibold">คิวงาน</h1>
          <p className="mt-0.5 text-sm text-ink-2">
            {state.kind === 'ready'
              ? `Ticket ที่ยังไม่ปิด ${items.length} รายการ จากลูกค้า ${contractCount} สัญญา เรียงตามเวลาที่เหลือของ SLA ขั้นถัดไป`
              : 'Ticket ที่ยังไม่ปิด เรียงตามเวลาที่เหลือของ SLA ขั้นถัดไป'}
          </p>
        </div>

        <nav className="mb-3 flex gap-1 border-b border-line" aria-label="ตัวกรอง">
          {TABS.map(({ key, label, match }) => (
            <button
              key={key}
              type="button"
              aria-current={tab === key ? 'true' : undefined}
              onClick={() => setTab(key)}
              className={`-mb-px border-b-2 px-3 py-2 ${
                tab === key
                  ? 'border-brand font-semibold text-ink'
                  : 'border-transparent text-ink-2 hover:text-ink'
              }`}
            >
              {label}
              <span className="ml-1 font-normal text-ink-2 tabular-nums">
                {items.filter(match).length}
              </span>
            </button>
          ))}
        </nav>

        <div className="mb-3 flex items-center gap-2">
          <select
            aria-label="กรองตามลูกค้า"
            className={filterClass}
            value={customerId}
            onChange={(event) => {
              setCustomerId(event.target.value)
              setContractId('')
            }}
          >
            <option value="">ลูกค้า: ทั้งหมด</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                ลูกค้า: {c.name}
              </option>
            ))}
          </select>
          <select
            aria-label="กรองตามสัญญา"
            className={filterClass}
            value={contractId}
            onChange={(event) => setContractId(event.target.value)}
          >
            <option value="">สัญญา: ทั้งหมด</option>
            {contractOptions.map((c) => (
              <option key={c.id} value={c.id}>
                สัญญา: {c.number}
              </option>
            ))}
          </select>
          <span className="ml-auto text-sm text-ink-2">เรียงตาม: เวลาที่เหลือของ SLA (น้อยไปมาก)</span>
        </div>

        {state.kind === 'loading' && <p className="text-ink-2">กำลังโหลดรายการ Ticket...</p>}

        {state.kind === 'error' && (
          <p role="alert" className="rounded-md border border-line bg-surface px-4 py-3">
            {state.message} ตรวจว่า API ทำงานอยู่ (npm run dev) แล้วโหลดหน้านี้อีกครั้ง
          </p>
        )}

        {state.kind === 'ready' && (
          <div className="overflow-hidden rounded-md border border-line bg-surface">
            <table className="w-full border-collapse text-left">
              <thead className="text-sm text-ink-2">
                <tr>
                  <th className="w-[84px] border-b border-line px-3 py-2 font-medium">Ticket</th>
                  <th className="border-b border-line px-3 py-2 font-medium">เรื่องและลูกค้า</th>
                  <th className="w-[86px] border-b border-line px-3 py-2 font-medium">สัญญา</th>
                  <th className="w-[76px] border-b border-line px-3 py-2 font-medium">ระดับ</th>
                  <th className="w-[150px] border-b border-line px-3 py-2 font-medium">สถานะ</th>
                  <th className="w-[150px] border-b border-line px-3 py-2 font-medium">ช่าง</th>
                  <th className="w-[226px] border-b border-line px-3 py-2 font-medium">
                    SLA ขั้นถัดไป
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((ticket) => (
                  <tr
                    key={ticket.id}
                    className={`border-b border-line last:border-b-0 hover:bg-row-hover ${SLA_ROW_SHADOW[ticket.sla.state]}`}
                  >
                    <td className="px-3 py-3 text-sm whitespace-nowrap">
                      <Link to={`/tickets/${ticket.code}`} className="text-brand hover:underline">
                        {ticket.code}
                      </Link>
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-medium">{ticket.title}</div>
                      <div className="text-sm text-ink-2">{ticket.customer.name}</div>
                    </td>
                    <td className="px-3 py-3">
                      <TierBadge tier={ticket.contract.tier} label={ticket.contract.tierLabel} />
                    </td>
                    <td className="px-3 py-3">
                      <PriorityBars level={ticket.priority} />
                    </td>
                    <td className="px-3 py-3">
                      <StatusLabel status={ticket.status} label={ticket.statusLabel} />
                    </td>
                    <td className="px-3 py-3">
                      <EngineerCell engineer={ticket.engineer} />
                    </td>
                    <td className="px-3 py-3">
                      <SlaFuse {...ticket.sla} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {visible.length === 0 ? (
              <p className="px-3 py-6 text-center text-ink-2">
                {query.trim()
                  ? `ไม่พบ Ticket ที่ตรงกับ "${query.trim()}" ลองค้นด้วยเลขสัญญา`
                  : 'ไม่มี Ticket ในแท็บนี้ ดูแท็บทั้งหมดเพื่อเลือกงานถัดไป'}
              </p>
            ) : (
              <div className="border-t border-line px-3 py-2 text-sm text-ink-2">
                แสดง {visible.length} จาก {items.length} รายการ
              </div>
            )}
          </div>
        )}
      </main>

      <IntakeDialog
        open={intakeOpen}
        customers={customers}
        onClose={() => setIntakeOpen(false)}
        onCreated={onCreated}
      />

      {toast && (
        <div
          role="status"
          className="fixed right-8 bottom-8 rounded-md bg-ink px-4 py-3 text-surface shadow-lg"
        >
          {toast}
        </div>
      )}
    </>
  )
}
