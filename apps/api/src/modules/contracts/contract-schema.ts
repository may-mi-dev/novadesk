import { z } from 'zod'

export const contractIdParam = z.object({
  id: z.string().min(1, 'ต้องระบุรหัสสัญญา')
})

export const listContractsQuery = z.object({
  customerId: z.string().min(1).optional()
})
