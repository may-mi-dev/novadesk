import { z } from 'zod'

export const customerIdParam = z.object({
  id: z.string().min(1, 'ต้องระบุรหัสลูกค้า')
})
