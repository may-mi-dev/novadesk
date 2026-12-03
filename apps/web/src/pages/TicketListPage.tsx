import { useEffect, useState } from 'react'
import { getJson, type TicketListItem } from '../lib/api'
import { PriorityBars, StatusLabel, TierBadge } from '../components/TicketBadges'

type State =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; items: TicketListItem[] }

// หน้าคิวงานแบบเรียบง่ายของ Starter Repository
// ยังไม่มีช่องค้นหา ตัวกรอง แท็บ และปุ่ม "รับแจ้งเหตุ" (เป็นงานของ Workshop วันที่ 1)
export const TicketListPage = () => {
  const [state, setState] = useState<State>({ kind: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    getJson<{ items: TicketListItem[] }>('/api/tickets', controller.signal)
      .then((data) => setState({ kind: 'ready', items: data.items }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        const message = error instanceof Error ? error.message : 'โหลดรายการ Ticket ไม่สำเร็จ'
        setState({ kind: 'error', message })
      })
    return () => controller.abort()
  }, [])

  return (
    <section className="grid gap-5">
      <header>
        <h1 className="text-xl font-semibold">คิวงาน</h1>
        <p className="text-ink-2">
          {state.kind === 'ready'
            ? `Ticket ที่ยังไม่ปิด ${state.items.length} รายการ`
            : 'Ticket ที่ยังไม่ปิด'}
        </p>
      </header>

      {state.kind === 'loading' && <p className="text-ink-2">กำลังโหลดรายการ Ticket...</p>}

      {state.kind === 'error' && (
        <p role="alert" className="rounded-md border border-line bg-surface px-4 py-3">
          {state.message} ตรวจว่า API ทำงานอยู่ (npm run dev) แล้วโหลดหน้านี้อีกครั้ง
        </p>
      )}

      {state.kind === 'ready' && (
        <div className="overflow-hidden rounded-md border border-line bg-surface">
          <table className="w-full border-collapse text-left">
            <thead className="border-b border-line text-sm text-ink-2">
              <tr>
                <th className="px-4 py-3 font-normal">Ticket</th>
                <th className="px-4 py-3 font-normal">เรื่องและลูกค้า</th>
                <th className="px-4 py-3 font-normal">สัญญา</th>
                <th className="px-4 py-3 font-normal">ระดับ</th>
                <th className="px-4 py-3 font-normal">สถานะ</th>
                <th className="px-4 py-3 font-normal">ช่าง</th>
                <th className="px-4 py-3 font-normal">SLA ขั้นถัดไป</th>
              </tr>
            </thead>
            <tbody>
              {state.items.map((ticket) => (
                <tr key={ticket.id} className="border-b border-line last:border-b-0">
                  <td className="px-4 py-3 whitespace-nowrap text-ink-2">{ticket.code}</td>
                  <td className="px-4 py-3">
                    <div>{ticket.title}</div>
                    <div className="text-sm text-ink-2">{ticket.customer.name}</div>
                  </td>
                  <td className="px-4 py-3">
                    <TierBadge tier={ticket.contract.tier} label={ticket.contract.tierLabel} />
                  </td>
                  <td className="px-4 py-3">
                    <PriorityBars level={ticket.priority} />
                  </td>
                  <td className="px-4 py-3">
                    <StatusLabel status={ticket.status} label={ticket.statusLabel} />
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">{ticket.engineer?.name ?? '-'}</td>
                  <td className="px-4 py-3 text-sm whitespace-nowrap">
                    <div>{ticket.sla.label}</div>
                    <div className="text-ink-2">{ticket.sla.target}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
