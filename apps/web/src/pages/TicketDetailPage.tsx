import {
  Building2,
  Calendar,
  Clock,
  FileText,
  Mail,
  MapPin,
  MessageCircle,
  Monitor,
  Phone,
  type LucideIcon
} from 'lucide-react'
import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { EngineerPicker, firstName } from '../components/EngineerPicker'
import { SlaSteps } from '../components/SlaSteps'
import { PriorityBars, TierBadge } from '../components/TicketBadges'
import {
  getJson,
  postJson,
  type ContractTier,
  type Dispatch,
  type EngineerSuggestion,
  type EngineerSuggestions,
  type SlaState,
  type TicketChannel,
  type TicketDetail,
  type TicketEvent
} from '../lib/api'
import { formatDayTime, formatThaiDate, formatTime } from '../lib/thai-time'

type State =
  { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; ticket: TicketDetail }

type Suggestions =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; items: EngineerSuggestion[] }

const CHANNELS: Record<TicketChannel, { icon: LucideIcon; label: string }> = {
  phone: { icon: Phone, label: 'แจ้งทางโทรศัพท์' },
  email: { icon: Mail, label: 'แจ้งทางอีเมล' },
  line: { icon: MessageCircle, label: 'แจ้งทาง LINE' },
  portal: { icon: Monitor, label: 'แจ้งทาง Portal' }
}

// เวลาให้บริการตามระดับสัญญา (design.md หัวข้อ 5)
const SERVICE_HOURS: Record<ContractTier, string> = {
  premium: '24 ชม. ทุกวัน',
  standard: 'จ.-ศ. 08:30-17:30',
  basic: 'จ.-ศ. 08:30-17:30'
}

const DISPATCH_STATUS_LABELS: Record<Dispatch['status'], string> = {
  assigned: 'รอออกเดินทาง',
  en_route: 'กำลังเดินทางไปหน้างาน',
  onsite: 'อยู่ที่หน้างาน',
  done: 'จบงานที่หน้างานแล้ว'
}

const SLA_TEXT: Record<SlaState, string> = {
  ok: 'text-sla-ok',
  risk: 'text-sla-risk',
  breach: 'text-sla-breach',
  paused: 'text-ink-2'
}

/** อักษรย่อ 2 ตัวจากชื่อและนามสกุล เช่น "อรทัย พูลผล (หัวหน้าไอที)" → "อพ" */
const LEADING_VOWELS = /^[เแโใไ]/

/** ตัวอักษรแรกของคำ ข้ามสระหน้า (เ แ โ ใ ไ) เช่น "เกศินี" → "ก" */
const firstLetter = (word: string) => word.replace(LEADING_VOWELS, '').charAt(0)

const initialsOf = (author: string) => {
  const [first = '', last = ''] = author
    .replace(/\(.*\)/, '')
    .trim()
    .split(/\s+/)
  return `${firstLetter(first)}${firstLetter(last)}`
}

/** ข้อความหลัง "ชื่อขั้น" ของ label SLA เช่น "ถึงหน้างาน เหลือ 25 นาที" → "เหลือ 25 นาที" */
const remainingText = (ticket: TicketDetail) =>
  ticket.sla.label.startsWith(ticket.sla.stageName)
    ? ticket.sla.label.slice(ticket.sla.stageName.length).trim()
    : ticket.sla.label

/** ส่งช่างได้เมื่อ Ticket ต้องไปหน้างาน ยังไม่ปิด และยังไม่ถึงหน้างาน */
const canDispatchTo = (ticket: TicketDetail) =>
  ticket.requiresOnsite &&
  ticket.status !== 'resolved' &&
  ticket.slaSteps.some((step) => step.key === 'onsite' && step.status !== 'done')

const Paragraphs = ({ text }: { text: string }) =>
  text.split('\n').map((line, index) => (
    <p key={index} className="mb-2 max-w-[68ch] last:mb-0">
      {line}
    </p>
  ))

const EventItem = ({ event }: { event: TicketEvent }) => {
  if (event.kind === 'system') {
    return (
      <div className="pl-[38px] text-sm text-ink-2">
        {event.body} <span className="tabular-nums">({formatTime(event.createdAt)})</span>
      </div>
    )
  }
  const internal = event.kind === 'internal_note'
  return (
    <article className="grid grid-cols-[26px_1fr] gap-3">
      <span className="inline-grid size-[26px] shrink-0 place-items-center rounded-full bg-avatar text-2xs font-semibold text-ink">
        {initialsOf(event.author)}
      </span>
      <div
        className={`rounded-md border px-4 py-3 ${internal ? 'border-note-line bg-note' : 'border-line bg-surface'}`}
      >
        <div className="mb-1 flex justify-between gap-3 text-sm text-ink-2">
          <b className="font-semibold text-ink">
            {event.author}
            {internal && ' (บันทึกภายใน)'}
          </b>
          <span className="tabular-nums">{formatTime(event.createdAt)}</span>
        </div>
        <Paragraphs text={event.body} />
      </div>
    </article>
  )
}

const Panel = ({
  title,
  aside,
  children
}: {
  title: string
  aside?: string
  children: ReactNode
}) => (
  <section className="rounded-md border border-line bg-surface" aria-label={title}>
    <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
      <h2 className="text-base font-semibold">{title}</h2>
      {aside && <span className="text-sm text-ink-2">{aside}</span>}
    </div>
    {children}
  </section>
)

const SlaPanel = ({ ticket }: { ticket: TicketDetail }) => {
  const current = ticket.slaSteps.find((step) => step.status === 'current')
  if (!current) {
    return (
      <Panel title="SLA ขั้นถัดไป">
        <p className="p-4 text-ink-2">แก้ไขแล้ว ไม่มีขั้น SLA ที่ต้องติดตาม</p>
      </Panel>
    )
  }
  const paused = ticket.sla.state === 'paused'
  return (
    <Panel title="SLA ขั้นถัดไป" aside={`${current.label}ภายใน ${current.targetLabel ?? ''}`}>
      <div className="p-4">
        <p className={`mb-2 text-lg font-semibold ${SLA_TEXT[ticket.sla.state]}`}>
          {paused
            ? `${current.label} หยุดนับ (${ticket.pausedReason ?? 'รอลูกค้า'})`
            : ticket.sla.label}
        </p>
        <div
          className="fuse"
          data-state={ticket.sla.state}
          style={{ '--used': ticket.sla.usedPercent } as CSSProperties}
        >
          <div className="fuse-track">
            <div className="fuse-fill" />
          </div>
          <div className="fuse-label">
            <span>รับแจ้ง {formatTime(ticket.reportedAt)}</span>
            {current.dueAt && <span>ครบกำหนด {formatTime(current.dueAt)}</span>}
          </div>
        </div>
      </div>
    </Panel>
  )
}

const CustomerPanel = ({ ticket }: { ticket: TicketDetail }) => {
  const rows: { icon: LucideIcon; label: string; value: ReactNode }[] = [
    { icon: Building2, label: 'ลูกค้า', value: ticket.customer.name },
    {
      icon: FileText,
      label: 'สัญญา',
      value: (
        <span className="inline-flex items-center gap-1.5">
          {ticket.contract.number}
          <TierBadge tier={ticket.contract.tier} label={ticket.contract.tierLabel} />
        </span>
      )
    },
    { icon: Clock, label: 'เวลาบริการ', value: SERVICE_HOURS[ticket.contract.tier] },
    { icon: MapPin, label: 'หน้างาน', value: ticket.site?.name ?? 'ยังไม่ระบุหน้างาน' },
    { icon: Calendar, label: 'สิ้นสุดสัญญา', value: formatThaiDate(ticket.contract.endDate) }
  ]
  return (
    <Panel title="ลูกค้าและสัญญา">
      <dl className="m-0 grid grid-cols-[112px_1fr] gap-x-3 gap-y-2 p-4 text-sm">
        {rows.map(({ icon: Icon, label, value }) => (
          <div key={label} className="contents">
            <dt className="flex items-center gap-1.5 text-ink-2">
              <Icon aria-hidden="true" className="size-4" />
              {label}
            </dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  )
}

export const TicketDetailPage = () => {
  const { code = '' } = useParams()
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [suggestions, setSuggestions] = useState<Suggestions>({ kind: 'loading' })
  const [reloadKey, setReloadKey] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [dispatchError, setDispatchError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  // เปลี่ยนเลข Ticket ในหน้าเดิม: ล้างข้อมูลของ Ticket ก่อนหน้า ไม่ให้ส่งช่างจากข้อมูลเก่า
  const [loadedCode, setLoadedCode] = useState(code)
  if (loadedCode !== code) {
    setLoadedCode(code)
    setState({ kind: 'loading' })
    setSuggestions({ kind: 'loading' })
  }

  useEffect(() => {
    const controller = new AbortController()
    getJson<TicketDetail>(`/api/tickets/${encodeURIComponent(code)}`, controller.signal)
      .then((ticket) => {
        setState({ kind: 'ready', ticket })
        if (!canDispatchTo(ticket) || ticket.activeDispatch) return
        return getJson<EngineerSuggestions>(
          `/api/tickets/${encodeURIComponent(code)}/engineer-suggestions`,
          controller.signal
        )
          .then((body) => setSuggestions({ kind: 'ready', items: body.items }))
          .catch((error: unknown) => {
            if (controller.signal.aborted) return
            setSuggestions({
              kind: 'error',
              message: error instanceof Error ? error.message : 'โหลดรายชื่อช่างไม่สำเร็จ'
            })
          })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setState({
          kind: 'error',
          message: error instanceof Error ? error.message : 'โหลด Ticket ไม่สำเร็จ ลองใหม่อีกครั้ง'
        })
      })
    return () => controller.abort()
  }, [code, reloadKey])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(timer)
  }, [toast])

  const dispatchEngineer = useCallback(
    async (engineer: EngineerSuggestion) => {
      setSubmitting(true)
      setDispatchError(null)
      try {
        await postJson<Dispatch>(`/api/tickets/${encodeURIComponent(code)}/dispatches`, {
          engineerId: engineer.engineerId
        })
        setToast(`ส่ง${firstName(engineer.name)}ไปหน้างานแล้ว`)
        setReloadKey((key) => key + 1)
      } catch (error: unknown) {
        setDispatchError(error instanceof Error ? error.message : 'ส่งช่างไม่สำเร็จ ลองใหม่อีกครั้ง')
      } finally {
        setSubmitting(false)
      }
    },
    [code]
  )

  if (state.kind === 'loading') {
    return <main className="px-8 pt-6 pb-8 text-ink-2">กำลังโหลด Ticket {code}...</main>
  }
  if (state.kind === 'error') {
    return (
      <main className="px-8 pt-6 pb-8">
        <p role="alert" className="mb-2">
          {state.message}
        </p>
        <Link to="/tickets" className="text-brand hover:underline">
          กลับไปคิวงาน
        </Link>
      </main>
    )
  }

  const { ticket } = state
  const channel = CHANNELS[ticket.channel]
  const ChannelIcon = channel.icon
  const canDispatch = canDispatchTo(ticket)

  return (
    <main className="px-8 pt-6 pb-8">
      <nav aria-label="ตำแหน่งหน้า" className="mb-2 text-sm text-ink-2">
        <Link to="/tickets" className="text-brand hover:underline">
          คิวงาน
        </Link>{' '}
        / <span>{ticket.code}</span>
      </nav>
      <div className="mb-4">
        <h1 className="text-xl font-semibold">{ticket.title}</h1>
        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-ink-2">
          {ticket.customer.name}
          <TierBadge tier={ticket.contract.tier} label={ticket.contract.tierLabel} />
          <PriorityBars level={ticket.priority} label={ticket.priorityLabel} />
          <span className="inline-flex items-center gap-1">
            <ChannelIcon aria-hidden="true" className="size-4" />
            {channel.label} {formatDayTime(ticket.reportedAt)}
          </span>
        </div>
      </div>

      <SlaSteps
        steps={ticket.slaSteps}
        state={ticket.sla.state}
        remainingLabel={ticket.sla.state === 'paused' ? 'หยุดนับ' : remainingText(ticket)}
      />

      <div className="grid grid-cols-[minmax(0,1fr)_348px] items-start gap-6">
        <section className="grid gap-4" aria-label="ประวัติการสนทนา">
          {ticket.events.map((event) => (
            <EventItem key={event.id} event={event} />
          ))}
        </section>

        <aside className="grid gap-4" aria-label="รายละเอียด Ticket">
          <SlaPanel ticket={ticket} />

          {canDispatch && (
            <Panel title="ส่งช่างไปหน้างาน">
              {ticket.activeDispatch ? (
                <div className="flex items-center gap-2 p-4">
                  <span className="inline-grid size-[26px] shrink-0 place-items-center rounded-full bg-avatar text-2xs font-semibold text-ink">
                    {ticket.engineer?.initials}
                  </span>
                  <span>
                    {ticket.engineer?.name}
                    <small className="block text-sm text-ink-2">
                      {DISPATCH_STATUS_LABELS[ticket.activeDispatch.status]}
                    </small>
                  </span>
                </div>
              ) : (
                <>
                  {suggestions.kind === 'loading' && (
                    <p className="p-4 text-sm text-ink-2">กำลังคำนวณเวลาเดินทางของช่าง...</p>
                  )}
                  {suggestions.kind === 'error' && (
                    <p role="alert" className="p-4 text-sm">
                      {suggestions.message}
                    </p>
                  )}
                  {suggestions.kind === 'ready' && (
                    <EngineerPicker
                      key={reloadKey}
                      suggestions={suggestions.items}
                      currentEngineer={ticket.engineer}
                      submitting={submitting}
                      error={dispatchError}
                      onDispatch={dispatchEngineer}
                    />
                  )}
                </>
              )}
            </Panel>
          )}

          <CustomerPanel ticket={ticket} />
        </aside>
      </div>

      {/* Live region อยู่ตลอดเพื่อให้ Screen reader ประกาศข้อความ Toast ที่เปลี่ยน */}
      <div role="status" className="fixed right-8 bottom-8">
        {toast && <div className="rounded-md bg-ink px-4 py-3 text-surface shadow-lg">{toast}</div>}
      </div>
    </main>
  )
}
