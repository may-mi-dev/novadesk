import { z } from 'zod'
import { CONTRACT_TIERS, TICKET_CHANNELS, TICKET_STATUSES } from '../../db/schema'

export const ticketCodeParam = z.object({
  code: z.string().regex(/^ND-\d+$/, 'เลข Ticket ต้องอยู่ในรูปแบบ ND-1234')
})

export const createTicketInput = z.object({
  customerId: z.string().min(1, 'ต้องเลือกลูกค้า'),
  contractId: z.string().min(1, 'ต้องเลือกสัญญา'),
  siteId: z.string().min(1).optional(),
  title: z.string().trim().min(1, 'ต้องระบุเรื่อง').max(200, 'เรื่องยาวเกิน 200 ตัวอักษร'),
  description: z.string().max(5000).optional(),
  priority: z.number().int().min(1).max(4),
  channel: z.enum(TICKET_CHANNELS, 'ช่องทางแจ้งต้องเป็น phone, email, line หรือ portal'),
  requiresOnsite: z.boolean().default(false)
})

export type CreateTicketInput = z.infer<typeof createTicketInput>

export const listTicketsQuery = z.object({
  q: z.string().trim().max(100, 'คำค้นยาวเกิน 100 ตัวอักษร').optional(),
  status: z.enum(TICKET_STATUSES, 'สถานะไม่ถูกต้อง').optional(),
  tier: z.enum(CONTRACT_TIERS, 'ระดับสัญญาต้องเป็น premium, standard หรือ basic').optional(),
  customerId: z.string().min(1).optional()
})

export type ListTicketsQuery = z.infer<typeof listTicketsQuery>
