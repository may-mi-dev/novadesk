import { z } from 'zod'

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
  requiresOnsite: z.boolean().default(false)
})

export type CreateTicketInput = z.infer<typeof createTicketInput>
