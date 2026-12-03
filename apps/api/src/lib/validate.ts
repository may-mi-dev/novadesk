import type { z } from 'zod'
import { validationError } from './errors'

/** ตรวจข้อมูลด้วย Zod ถ้าไม่ผ่านจะโยน AppError 400 VALIDATION_ERROR */
export const parseOrThrow = <T extends z.ZodType>(schema: T, data: unknown): z.infer<T> => {
  const result = schema.safeParse(data)
  if (!result.success) throw validationError(result.error)
  return result.data
}
