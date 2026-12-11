import { z } from 'zod'

export const createDispatchInput = z.object({
  engineerId: z.string().trim().min(1, 'ต้องเลือกช่างที่จะส่งไปหน้างาน')
})

export type CreateDispatchInput = z.infer<typeof createDispatchInput>

export const dispatchIdParam = z.object({
  id: z.coerce
    .number('รหัสการส่งช่างต้องเป็นตัวเลข')
    .int('รหัสการส่งช่างต้องเป็นจำนวนเต็ม')
    .positive('รหัสการส่งช่างต้องมากกว่า 0')
})

// สถานะเริ่มต้น assigned ตั้งตอนส่งช่าง จึงไม่รับผ่าน PATCH
export const updateDispatchInput = z.object({
  status: z.enum(['en_route', 'onsite', 'done'], 'สถานะต้องเป็น en_route, onsite หรือ done')
})

export type UpdateDispatchInput = z.infer<typeof updateDispatchInput>
