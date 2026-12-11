# แผน Day 1: รับแจ้งเหตุและค้นหา Ticket

Branch: `feature/ticket-intake` (แตกจาก `chore/claude-context`)
ลำดับงาน: API ก่อน (Lab 5.2) แล้วค่อย UI (Lab 5.3)

## สิ่งที่โค้ดปัจจุบันมีแล้ว

- `createTicket()` ใน `modules/tickets/ticket-service.ts` ออกเลขด้วย `nextTicketCode()` บันทึกสถานะ `new`, `reportedAt` และเหตุการณ์ "รับแจ้งเหตุ" ใน `ticket_events` แต่ยังไม่มี Route `POST` และยังไม่ตรวจว่าสัญญาเป็นของลูกค้าและยังไม่สิ้นสุด
- `createTicketInput` (Zod) มีฟิลด์ครบยกเว้น `channel`
- `isContractActive()` ใน `modules/contracts/contract-service.ts` ใช้ตรวจวันสิ้นสุดสัญญาได้เลย
- `GET /api/tickets` คืน Ticket ที่ยังไม่ปิดผ่าน `legacy/ticket-utils.ts` (`toTicketRow`, SLA จาก `legacy/sla.ts`) แต่ยังไม่รับ `q` และตัวกรอง
- `GET /api/contracts?customerId=` ใช้เติมตัวเลือกสัญญาในฟอร์มได้
- หน้า `TicketListPage.tsx` มีตาราง 7 คอลัมน์แบบเรียบ ยังไม่มีช่องค้นหา แท็บ ตัวกรอง SLA Fuse และปุ่ม "รับแจ้งเหตุ"

## สิ่งที่ยังขาดเทียบกับ AC

| AC | ขาด |
| --- | --- |
| AC-1 | Route `POST /api/tickets` และฟิลด์ `channel` (ตาราง `tickets` ยังไม่มีคอลัมน์นี้ ต้องมี Migration ใหม่) |
| AC-2 | ตรวจว่าสัญญาเป็นของลูกค้า และยังไม่สิ้นสุด ณ วันนี้ (เวลาไทย) ตอบ 422 พร้อมข้อความตาม design.md |
| AC-3 | มีแล้วใน `createTicket()` ใช้ `nextTicketCode()` เดิม ไม่เขียนใหม่ |
| AC-4 | Query `q`, `status`, `tier`, `customerId` ใน `GET /api/tickets` |
| AC-5 | ช่องค้นหา (กด `/`), ตัวกรองลูกค้าและสัญญา, ฟอร์มรับแจ้งเหตุ |
| AC-6 | SLA Fuse, เส้นสีซ้ายของแถว, Avatar ช่าง, แท็บพร้อมจำนวน, เรียงตามเวลาที่เหลือ |

## ไฟล์ที่จะแก้

- `apps/api/src/db/schema.ts`: เพิ่ม `TICKET_CHANNELS = ['phone', 'email', 'line', 'portal']` และคอลัมน์ `channel` (NOT NULL, ค่าเริ่มต้น `phone` เพื่อให้แถวเดิมไม่พัง)
- `apps/api/src/modules/tickets/ticket-schema.ts`: เพิ่ม `channel` ใน `createTicketInput` และ `listTicketsQuery` (`q`, `status`, `tier`, `customerId`)
- `apps/api/src/modules/tickets/ticket-service.ts`: ตรวจลูกค้าเจ้าของสัญญาและวันสิ้นสุดสัญญาใน `createTicket()` (ก่อนออกเลข Ticket) และกรองใน `listTickets()` ด้วย `like` / `eq` ของ Drizzle
- `apps/api/src/modules/tickets/ticket-routes.ts`: เพิ่ม `POST /` ตอบ 201 และส่ง Query ไปที่ `listTickets()`
- `apps/api/src/lib/errors.ts`: เพิ่ม helper `unprocessable()` (422)
- `apps/api/src/modules/tickets/tickets.test.ts`: เพิ่มเทสต์ (ดูด้านล่าง)
- `apps/web/src/lib/api.ts`: เพิ่ม `postJson()` และชนิดข้อมูลลูกค้า สัญญา
- `apps/web/src/components/AppLayout.tsx`: เปิดให้หน้าเป็นเจ้าของแถบด้านบน (ช่องค้นหา + ปุ่มหลัก)
- `apps/web/src/pages/TicketListPage.tsx`: ช่องค้นหา แท็บ ตัวกรอง ตารางตาม Mockup

## ไฟล์ที่จะสร้าง

- `apps/api/drizzle/0002_*.sql` + snapshot: สร้างด้วย `npm run db:generate` เท่านั้น
- `apps/api/src/lib/thai-date.ts`: วันที่แบบไทย (เช่น 30 ก.ย. 2569) และวันที่วันนี้ตามเวลาไทย ด้วย `Intl` (ไม่ลอกรูปแบบจาก legacy)
- `apps/web/src/components/SlaFuse.tsx`, `EngineerCell.tsx`: Component ตาม design.md หัวข้อ 4
- `apps/web/src/components/IntakeDialog.tsx`: ฟอร์มรับแจ้งเหตุ (เลือกลูกค้า แล้วจึงเลือกสัญญาของลูกค้ารายนั้น)
- `HANDOFF.md`: สถานะสำหรับวันถัดไป

## เทสต์

กรณีปกติ
1. สร้าง Ticket สำเร็จ ตอบ 201 เลข `ND-<ตัวเลข>` สถานะ `new` มี `reportedAt` และ `channel`
2. Ticket ที่สร้างแล้วค้นเจอใน `GET /api/tickets`
3. ค้นด้วยเลข Ticket (`q=ND-2042`)
4. ค้นด้วยเรื่อง (`q=RAID`)
5. ค้นด้วยชื่อลูกค้า (`q=เวชธารา`)
6. ค้นด้วยเลขสัญญา (`q=MA-2569-021`)
7. กรองด้วย `status`, `tier`, `customerId`

กรณีขอบ
8. สัญญาสิ้นสุดแล้ว (`ma-2568-031` สิ้นสุด 30 ก.ย. 2569) ตอบ 422 พร้อมข้อความ "บันทึกไม่ได้ สัญญา MA-2568-031 สิ้นสุดแล้วเมื่อ 30 ก.ย. 2569 เลือกสัญญาที่ยังใช้งานอยู่ หรือแจ้งผู้ดูแลลูกค้า"
9. สัญญาไม่ใช่ของลูกค้า ตอบ 422 และไม่สร้าง Ticket
10. ข้อมูลไม่ครบ (ไม่มี `contractId`) ตอบ 400 `VALIDATION_ERROR`
11. `priority` นอกช่วง 1-4 และ `channel` ไม่รู้จัก ตอบ 400
12. ค้นหาไม่พบ คืนรายการว่าง และ `status` ที่ไม่รู้จักตอบ 400
13. สัญญาไม่พบ ตอบ 404 (มีอยู่แล้ว)

## วิธีตรวจผล

- `npm test` และ `npm run typecheck` ที่รากโปรเจกต์ผ่านทั้งหมด (เห็นเทสต์ใหม่ไม่ผ่านก่อนเขียนโค้ด)
- `curl "http://localhost:3000/api/tickets?q=MA-2569"` ได้เฉพาะ Ticket ของสัญญาที่ตรง
- `npm run shot -- /tickets` แล้วเทียบ `.screenshots/tickets.png` กับ `docs/design/mockups/png/01-ticket-list.png` เป็นตาราง (โครงสร้าง สี ไอคอน ข้อความ)
- ทดสอบด้วยมือ: กด `/`, ค้นเลขสัญญา, บันทึกโดยไม่เลือกสัญญา, เลือกสัญญาที่สิ้นสุดแล้ว, ใช้คีย์บอร์ดอย่างเดียว

## ข้อห้ามที่ตรวจแล้ว

- ไม่แก้ไฟล์ใน `apps/api/src/legacy/` (เรียกใช้ `toTicketRow` และ `calcSla` ได้ตามเดิม)
- ไม่แก้ Migration เดิม `0000_init.sql`, `0001_ticket_events_holidays.sql`
- ไม่ติดตั้ง Package ใหม่ ไม่แตะ `.env`

## นอกขอบเขต

- SLA ตามเวลาทำการและการหยุดนับ (วันที่ 3) คอลัมน์ SLA ใช้ `legacy/sla.ts` ไปก่อน
- การส่งช่างและหน้ารายละเอียด Ticket (วันที่ 2) ลิงก์ "ส่งช่าง" ยังเป็นข้อความเท่านั้น
- ตัวกรองทีมและช่าง, การแบ่งหน้า, ตัวเลขในเมนูซ้าย
- บั๊กเลข Ticket ซ้ำเมื่อเลขข้ามหลัก (`nextTicketCode` เรียงเลขแบบข้อความ) เป็นโจทย์ Lab 6.1 วันที่ 2
