// ชนิดข้อมูลและตัวช่วยเรียก NovaDesk API (Vite ส่งต่อ /api ไปที่พอร์ต 3000)

export type ContractTier = 'premium' | 'standard' | 'basic'
export type TicketStatus =
  'new' | 'acknowledged' | 'in_progress' | 'en_route' | 'waiting_customer' | 'resolved'
export type SlaState = 'ok' | 'risk' | 'breach' | 'paused'
export type TicketChannel = 'phone' | 'email' | 'line' | 'portal'

export type TicketListItem = {
  id: number
  code: string
  title: string
  priority: 1 | 2 | 3 | 4
  status: TicketStatus
  statusLabel: string
  requiresOnsite: boolean
  customer: { id: string; name: string }
  contract: { id: string; number: string; tier: ContractTier; tierLabel: string }
  engineer: { id: string; name: string; initials: string } | null
  sla: {
    state: SlaState
    label: string
    target: string
    usedPercent: number
    remainingMinutes: number
  }
}

export type Customer = { id: string; name: string }

export type Contract = {
  id: string
  number: string
  customerId: string
  tier: ContractTier
  startDate: string
  endDate: string
}

export type CreateTicketBody = {
  customerId: string
  contractId: string
  title: string
  priority: 1 | 2 | 3 | 4
  channel: TicketChannel
  requiresOnsite: boolean
}

type ApiError = { error: { code: string; message: string } }

const readJson = async <T>(res: Response, path: string): Promise<T> => {
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ApiError | null
    throw new Error(body?.error.message ?? `เรียก ${path} ไม่สำเร็จ (${res.status})`)
  }
  return (await res.json()) as T
}

export const getJson = async <T>(path: string, signal?: AbortSignal): Promise<T> =>
  readJson<T>(await fetch(path, { signal }), path)

export const postJson = async <T>(path: string, body: unknown): Promise<T> =>
  readJson<T>(
    await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }),
    path
  )
