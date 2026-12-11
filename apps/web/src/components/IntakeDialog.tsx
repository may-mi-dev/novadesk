import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import {
  getJson,
  postJson,
  type Contract,
  type CreateTicketBody,
  type Customer,
  type TicketChannel
} from '../lib/api'

type Props = {
  open: boolean
  customers: Customer[]
  onClose: () => void
  onCreated: (code: string) => void
}

const CHANNELS: { value: TicketChannel; label: string }[] = [
  { value: 'phone', label: 'โทรศัพท์' },
  { value: 'email', label: 'อีเมล' },
  { value: 'line', label: 'LINE' },
  { value: 'portal', label: 'Portal' }
]

const PRIORITIES = [
  { value: 1, label: 'P1 วิกฤต' },
  { value: 2, label: 'P2 สูง' },
  { value: 3, label: 'P3 ปานกลาง' },
  { value: 4, label: 'P4 คำขอบริการ' }
] as const

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })

const fieldClass =
  'w-full rounded-sm border border-line-strong bg-surface px-2.5 py-1.5 disabled:bg-paper disabled:text-ink-2'

// ฟอร์มรับแจ้งเหตุ: ต้องเลือกลูกค้าก่อน แล้วจึงเลือกสัญญาของลูกค้ารายนั้นได้
export const IntakeDialog = ({ open, customers, onClose, onCreated }: Props) => {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const id = useId()
  const [customerId, setCustomerId] = useState('')
  const [contractId, setContractId] = useState('')
  const [contracts, setContracts] = useState<Contract[]>([])
  const [title, setTitle] = useState('')
  const [priority, setPriority] = useState<1 | 2 | 3 | 4>(3)
  const [channel, setChannel] = useState<TicketChannel>('phone')
  const [requiresOnsite, setRequiresOnsite] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  useEffect(() => {
    setContractId('')
    setContracts([])
    if (!customerId) return
    const controller = new AbortController()
    getJson<{ items: Contract[] }>(`/api/contracts?customerId=${customerId}`, controller.signal)
      .then((data) => setContracts(data.items))
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : 'โหลดสัญญาของลูกค้าไม่สำเร็จ')
        }
      })
    return () => controller.abort()
  }, [customerId])

  const reset = () => {
    setCustomerId('')
    setTitle('')
    setPriority(3)
    setChannel('phone')
    setRequiresOnsite(false)
    setError(null)
  }

  const close = () => {
    reset()
    onClose()
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!customerId) return setError('บันทึกไม่ได้ เลือกลูกค้าที่แจ้งเหตุก่อน')
    if (!contractId) {
      return setError('บันทึกไม่ได้ เลือกสัญญา MA ของลูกค้าก่อน เพื่อให้ระบบคำนวณ SLA ได้')
    }
    if (!title.trim()) return setError('บันทึกไม่ได้ ระบุเรื่องที่ลูกค้าแจ้ง')

    const body: CreateTicketBody = {
      customerId,
      contractId,
      title,
      priority,
      channel,
      requiresOnsite
    }
    setSaving(true)
    setError(null)
    try {
      const ticket = await postJson<{ code: string }>('/api/tickets', body)
      reset()
      onCreated(ticket.code)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึก Ticket ไม่สำเร็จ ลองใหม่อีกครั้ง')
    } finally {
      setSaving(false)
    }
  }

  const isoToday = today()

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${id}-title`}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      className="m-auto w-[520px] rounded-md border border-line bg-surface p-0 text-ink backdrop:bg-ink/40"
    >
      <form onSubmit={submit} noValidate className="grid gap-4 p-6">
        <h2 id={`${id}-title`} className="text-lg font-semibold">
          รับแจ้งเหตุ
        </h2>

        <label className="grid gap-1">
          <span className="text-sm text-ink-2">ลูกค้า</span>
          <select
            className={fieldClass}
            value={customerId}
            onChange={(event) => {
              setError(null)
              setCustomerId(event.target.value)
            }}
          >
            <option value="">เลือกลูกค้า</option>
            {customers.map((customer) => (
              <option key={customer.id} value={customer.id}>
                {customer.name}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-1">
          <span className="text-sm text-ink-2">สัญญา MA</span>
          <select
            className={fieldClass}
            value={contractId}
            disabled={!customerId}
            onChange={(event) => {
              setError(null)
              setContractId(event.target.value)
            }}
          >
            <option value="">{customerId ? 'เลือกสัญญา' : 'เลือกลูกค้าก่อน'}</option>
            {contracts.map((contract) => (
              <option key={contract.id} value={contract.id}>
                {contract.number} · {contract.tier}
                {contract.endDate < isoToday ? ' (สิ้นสุดแล้ว)' : ''}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-1">
          <span className="text-sm text-ink-2">เรื่อง</span>
          <input
            className={fieldClass}
            value={title}
            maxLength={200}
            placeholder="เช่น Wi-Fi ชั้น 3 ใช้งานไม่ได้"
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>

        <div className="grid grid-cols-2 gap-4">
          <label className="grid gap-1">
            <span className="text-sm text-ink-2">ระดับความสำคัญ</span>
            <select
              className={fieldClass}
              value={priority}
              onChange={(event) => setPriority(Number(event.target.value) as 1 | 2 | 3 | 4)}
            >
              {PRIORITIES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            <span className="text-sm text-ink-2">ช่องทางแจ้ง</span>
            <select
              className={fieldClass}
              value={channel}
              onChange={(event) => setChannel(event.target.value as TicketChannel)}
            >
              {CHANNELS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="inline-flex items-center gap-2">
          <input
            type="checkbox"
            className="size-4 accent-brand"
            checked={requiresOnsite}
            onChange={(event) => setRequiresOnsite(event.target.checked)}
          />
          ต้องไปหน้างาน
        </label>

        {error && (
          <p role="alert" className="rounded-sm border border-line-strong bg-paper px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={close}
            className="rounded-sm border border-line-strong bg-surface px-3.5 py-1.5 hover:bg-paper"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-sm border border-brand bg-brand px-3.5 py-1.5 font-medium text-surface hover:bg-brand-hover disabled:opacity-60"
          >
            {saving ? 'กำลังบันทึก...' : 'บันทึก Ticket'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
