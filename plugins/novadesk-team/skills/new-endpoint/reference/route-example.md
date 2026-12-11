# ตัวอย่าง Endpoint ต้นแบบ: POST /api/tickets

คัดจากโมดูล `apps/api/src/modules/tickets/` (โค้ดจริงตัดให้สั้น) ใช้เป็นแบบเมื่อสร้าง Endpoint ใหม่

## 1. Schema (`ticket-schema.ts`)

ตรวจ Input ด้วย Zod ข้อความ Error เป็นภาษาไทย แล้ว export Type จาก Schema เดียวกัน

```ts
import { z } from 'zod'
import { TICKET_CHANNELS } from '../../db/schema'

export const createTicketInput = z.object({
  customerId: z.string().min(1, 'ต้องเลือกลูกค้า'),
  contractId: z.string().min(1, 'ต้องเลือกสัญญา'),
  title: z.string().trim().min(1, 'ต้องระบุเรื่อง').max(200, 'เรื่องยาวเกิน 200 ตัวอักษร'),
  priority: z.number().int().min(1).max(4),
  channel: z.enum(TICKET_CHANNELS, 'ช่องทางแจ้งต้องเป็น phone, email, line หรือ portal'),
  requiresOnsite: z.boolean().default(false)
})

export type CreateTicketInput = z.infer<typeof createTicketInput>
```

## 2. Route (`ticket-routes.ts`)

Route บาง: ตรวจ Input ด้วย `parseOrThrow` (ตอบ 400 ให้เอง) แล้วเรียก Service รับ `db` และ `now` จากภายนอก

```ts
export const ticketRoutes = (db: Db, now: () => Date) =>
  new Hono().post('/', async (c) => {
    const input = parseOrThrow(createTicketInput, await c.req.json())
    return c.json(await createTicket(db, input, now()), 201)
  })
```

ผูกใน `app.ts`: `app.route('/api/tickets', ticketRoutes(db, now))`

## 3. Service (`ticket-service.ts`)

Logic และกฎธุรกิจอยู่ที่นี่ โยน Error ด้วย helper ใน `lib/errors.ts` (`notFound`, `unprocessable`)

```ts
const findUsableContract = async (db: Db, input: CreateTicketInput, now: Date) => {
  const [contract] = await db.select().from(contracts).where(eq(contracts.id, input.contractId))
  if (!contract) throw notFound(`ไม่พบสัญญารหัส ${input.contractId} ตรวจรหัสสัญญาอีกครั้ง`)

  if (!isContractActive(contract, toThaiIsoDate(now))) {
    throw unprocessable(
      'CONTRACT_EXPIRED',
      `บันทึกไม่ได้ สัญญา ${contract.number} สิ้นสุดแล้วเมื่อ ${formatThaiDate(contract.endDate)} เลือกสัญญาที่ยังใช้งานอยู่ หรือแจ้งผู้ดูแลลูกค้า`
    )
  }
  return contract
}

export const createTicket = async (db: Db, input: CreateTicketInput, now: Date) => {
  await findUsableContract(db, input, now)
  const code = await nextTicketCode(db)
  const [ticket] = await db
    .insert(tickets)
    .values({ ...input, code, status: 'new', reportedAt: now.toISOString() })
    .returning()
  return ticket
}
```

## 4. เทสต์ (`tickets.test.ts`)

ใช้ `app.request()` กับฐานข้อมูล in-memory และเวลาคงที่ `TEST_NOW` ตรวจทั้งสถานะ HTTP และ Error code

```ts
describe('POST /api/tickets', () => {
  let app: ReturnType<typeof createApp>
  const validInput = {
    customerId: 'cus-vejthara',
    contractId: 'ma-2569-014',
    title: 'Wi-Fi ห้องฉุกเฉินใช้งานไม่ได้',
    priority: 1,
    channel: 'phone',
    requiresOnsite: true
  }
  const post = (body: unknown) =>
    app.request('/api/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })

  beforeEach(async () => {
    const db = createTestDb()
    await seedBasic(db)
    app = createApp({ db, now: () => TEST_NOW })
  })

  it('สร้าง Ticket ที่ผูกกับลูกค้าและสัญญาที่ยังใช้งานอยู่', async () => {
    const res = await post(validInput)
    expect(res.status).toBe(201)
    expect((await res.json()).status).toBe('new')
  })

  it('ตอบ 422 เมื่อสัญญาสิ้นสุดแล้ว', async () => {
    const res = await post({
      ...validInput,
      customerId: 'cus-pruksa-foods',
      contractId: 'ma-2568-031'
    })
    expect(res.status).toBe(422)
    expect((await res.json()).error.code).toBe('CONTRACT_EXPIRED')
  })
})
```
