# HANDOFF

อัปเดตล่าสุด: Workshop Day 1 (Branch `feature/ticket-intake`)

## เสร็จแล้ว
- แผนที่อนุมัติ: `docs/plans/day1-ticket-intake.md`
- API: `POST /api/tickets` ตรวจสัญญาเป็นของลูกค้าและยังไม่สิ้นสุด (422 ข้อความไทย), ฟิลด์ `channel`
- API: `GET /api/tickets?q=&status=&tier=&customerId=` ค้นเลข Ticket, เรื่อง, ลูกค้า, เลขสัญญา
- Migration ใหม่ `0002_ticket_channel.sql` (สร้างด้วย `npm run db:generate`)
- หน้า `/tickets`: ช่องค้นหา (กด `/`), แท็บพร้อมจำนวน, ตัวกรองลูกค้าและสัญญา, SLA Fuse, ฟอร์มรับแจ้งเหตุ
- `npm test` 36 ผ่าน, `npm run typecheck` ผ่าน

## ไฟล์สำคัญ
- `apps/api/src/modules/tickets/` (service, schema, routes, tests)
- `apps/api/src/lib/thai-date.ts`, `apps/api/src/lib/errors.ts` (`unprocessable`)
- `apps/web/src/pages/TicketListPage.tsx`, `apps/web/src/components/IntakeDialog.tsx`, `SlaFuse.tsx`, `EngineerCell.tsx`

## ยังค้าง
- ตัวกรองทีมและช่าง, การแบ่งหน้า (Mockup แสดง 8 แถว), ตัวเลขและเมนูอื่นในแถบซ้าย
- ลิงก์ "ส่งช่าง" ยังเป็นข้อความ รอหน้ารายละเอียด Ticket (Day 2)

## ข้อควรระวังสำหรับวันถัดไป
- หลังดึงโค้ดใหม่ให้รัน `npm run db:reset` เพราะมี Migration ใหม่ ถ้า API เปิดค้างอยู่ให้รีสตาร์ต
- `nextTicketCode` แก้แล้วใน `fix/duplicate-ticket-code` (Issue #1)

## Issue ใหม่ที่พบจาก Characterization Test (ยังไม่แก้ ตั้งใจคงพฤติกรรมเดิม)
- `sortByCodeDesc` เทียบเลข Ticket เป็นข้อความ ND-999 มาก่อน ND-1000 (บั๊กแบบเดียวกับ Issue #1) และแก้ Array ที่ส่งเข้ามา
- `toCsv` ไม่ Escape ชื่อลูกค้าและข้อความ SLA ชื่อที่มีจุลภาคทำให้คอลัมน์เลื่อน
- `validateTicket` ยอมรับ priority ทศนิยม (2.5) และ `priorityLabel` ไม่ตรวจช่วง (ได้ "P5")
- SLA ยังใช้ `legacy/sla.ts` (นับนาฬิกาธรรมดา) จะแทนด้วย SLA Engine ใน Day 3
