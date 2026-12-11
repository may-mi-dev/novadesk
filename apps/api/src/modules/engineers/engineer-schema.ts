import { z } from 'zod'
import { ENGINEER_TEAMS } from '../../db/schema'

export const engineerIdParam = z.object({
  id: z.string().min(1, 'ต้องระบุรหัสช่าง')
})

export const listEngineersQuery = z.object({
  team: z.enum(ENGINEER_TEAMS, 'ทีมต้องเป็น network, server หรือ onsite').optional()
})

export type ListEngineersQuery = z.infer<typeof listEngineersQuery>
