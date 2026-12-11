# HANDOFF

อัปเดตล่าสุด: Workshop Day 2 (Branch `feature/dispatch-engineer`, 11 ธ.ค. 2569)

## Day 2: ส่งช่างไปหน้างานและติดตามสถานะ

### เสร็จแล้ว
- สเปก `docs/specs/dispatch.md` (AC-1 ถึง AC-6) เทสต์เขียนก่อนโดย test-writer (commit `test: ... (red)`)
- API: `GET /api/tickets/:code/engineer-suggestions` (ETA Haversine, sameCustomer, fitsSla/lateByMinutes)
- API: `POST /api/tickets/:code/dispatches`, `PATCH /api/dispatches/:id` (assigned → en_route → onsite → done)
- ตาราง `dispatches` (Migration `0003_dispatches.sql`) และ `db.batch` ใน `db/client.ts` เขียนหลายตารางใน Transaction เดียว
- รายละเอียด Ticket (`GET /api/tickets/:code`) เพิ่ม `slaSteps` (ทั้ง 4 ขั้น พร้อม `lateByMinutes`), `activeDispatch`, ป้ายข้อความ
- หน้า `/tickets/:code` (AC-7): ขั้น SLA `<ol>` + `aria-current="step"`, ประวัติ, แผง SLA, ตัวเลือกช่าง `role="listbox"` (Tab, ↑/↓, Enter, Esc), ปุ่ม "ส่ง[ชื่อ]ไปหน้างาน", Toast
- ภาพ `docs/screenshots/day2-ticket-detail.png`, `day2-dispatch-toast.png`
- `npm test` 145 ผ่าน, `npm run typecheck` ผ่าน

### ไฟล์สำคัญ
- `apps/api/src/modules/dispatches/` (eta, service, routes, schema, tests)
- `apps/api/src/modules/tickets/sla-steps.ts` (+ test)
- `apps/web/src/pages/TicketDetailPage.tsx`, `components/EngineerPicker.tsx`, `components/SlaSteps.tsx`, `lib/thai-time.ts`

### ยังค้าง (จากรีวิว code-reviewer และ Mockup)
- POST ส่งช่างสองคำขอพร้อมกันยังซ้อนได้ (ควรเพิ่ม partial unique index บน `dispatches.ticket_id` ที่ยังไม่ done)
- PATCH Dispatch ไม่ตรวจว่า Ticket ปิดแล้ว, `tickets.onsite_at` ถูกเขียนทับเมื่อส่งช่างครั้งที่สอง
- หน้า `/tickets/:code` ยังไม่มีแถบค้นหาด้านบน, ปุ่ม "รวมกับ Ticket อื่น" และ "ปิด Ticket", ช่องตอบลูกค้าและบันทึกภายใน, ชื่อทีมที่หัวแผงส่งช่าง, ปุ่มเปลี่ยนสถานะ Dispatch (en_route/onsite/done)
- หลังส่งช่างสำเร็จ Focus ไปอยู่ที่ body ควรย้ายไปที่หัวแผงส่งช่าง
- `apps/web` ยังไม่มีชุดเทสต์ ไอคอนช่องทาง Mail/MessageCircle/Monitor และ Clock ยังไม่อยู่ในตาราง design.md
- `npm run db:to-postgres` ยังไม่คัดลอกตาราง `dispatches`
- ESLint: error เดิมใน `IntakeDialog.tsx` (set-state-in-effect) ยังไม่แก้

### ข้อควรระวัง
- มี Migration ใหม่ ต้อง `npm run db:reset` และรีสตาร์ต `npm run dev` (API เปิดไฟล์ฐานข้อมูลค้าง)
- เวลาใน seed นับจากตอน reset ถ้าทิ้งไว้นาน ND-2042 จะเกิน SLA

# Day 1 (`feature/ticket-intake`)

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
