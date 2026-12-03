import { z } from 'zod'

export const engineerIdParam = z.object({
  id: z.string().min(1, 'ต้องระบุรหัสช่าง')
})
