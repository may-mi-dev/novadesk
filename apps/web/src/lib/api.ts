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

export const patchJson = async <T>(path: string, body: unknown): Promise<T> =>
  readJson<T>(
    await fetch(path, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }),
    path
  )

// ---------- รายละเอียด Ticket และการส่งช่าง (Day 2) ----------

export type EngineerStatus = 'available' | 'busy' | 'en_route' | 'onsite' | 'off'
export type TicketEventKind = 'customer_message' | 'reply' | 'internal_note' | 'system'

export type SlaStep = {
  key: 'reported' | 'ack' | 'onsite' | 'resolve'
  label: string
  status: 'done' | 'current' | 'upcoming'
  doneAt: string | null
  dueAt: string | null
  targetLabel: string | null
  lateByMinutes: number | null
}

export type TicketEvent = {
  id: number
  kind: TicketEventKind
  author: string
  body: string
  createdAt: string
}

export type TicketDetail = {
  id: number
  code: string
  title: string
  priority: 1 | 2 | 3 | 4
  priorityLabel: string
  status: TicketStatus
  statusLabel: string
  requiresOnsite: boolean
  channel: TicketChannel
  pausedReason: string | null
  reportedAt: string
  customer: { id: string; name: string; contactName: string; contactPhone: string }
  contract: Contract & { tierLabel: string }
  site: { id: string; name: string; address: string } | null
  engineer: { id: string; name: string; initials: string } | null
  sla: {
    stage: 'ack' | 'onsite' | 'resolve' | null
    stageName: string
    state: SlaState
    label: string
    target: string
    usedPercent: number
    remainingMinutes: number
  }
  slaSteps: SlaStep[]
  activeDispatch: Dispatch | null
  events: TicketEvent[]
}

export type EngineerSuggestion = {
  engineerId: string
  name: string
  initials: string
  team: string
  status: EngineerStatus
  currentSite: { id: string; name: string } | null
  sameCustomer: boolean
  distanceKm: number
  etaMinutes: number
  fitsSla: boolean
  lateByMinutes: number | null
}

export type EngineerSuggestions = {
  ticketCode: string
  onsiteRemainingMinutes: number
  items: EngineerSuggestion[]
}

export type Dispatch = {
  id: number
  ticketId: number
  engineerId: string
  status: 'assigned' | 'en_route' | 'onsite' | 'done'
}
