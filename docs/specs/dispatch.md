# สเปก: ส่งช่างไปหน้างานและติดตามสถานะ (Workshop Day 2)

ฟีเจอร์นี้ให้เจ้าหน้าที่เลือกช่างที่ไปถึงหน้างานได้ทัน SLA ส่งช่างไปหน้างาน และติดตามสถานะการเดินทางจนจบงานที่หน้างาน
ข้อมูลทั้งหมดเป็นข้อมูลสมมติ

## Acceptance Criteria

| รหัส | เกณฑ์ |
| --- | --- |
| AC-1 | `GET /api/tickets/:code/engineer-suggestions` คืนรายชื่อช่างที่สถานะไม่ใช่ `off` เรียงตามเวลาเดินทางถึงหน้างานโดยประมาณ (ETA) น้อยไปมาก |
| AC-2 | ETA (นาที) = ปัดขึ้นของ (ระยะทางเป็นกิโลเมตร ÷ 30 × 60) + เวลาเตรียมตัว 10 นาทีถ้าช่างว่าง หรือ 40 นาทีถ้าช่างกำลังทำงานอื่น ระยะทางคำนวณแบบ Haversine จากตำแหน่งล่าสุดของช่างถึงหน้างาน |
| AC-3 | ช่างที่กำลังเดินทางหรืออยู่ที่หน้างานของลูกค้ารายเดียวกัน ใช้ตำแหน่งหน้างานนั้นเป็นจุดเริ่ม ติดป้าย `sameCustomer: true` และถูกเรียงขึ้นก่อนถ้าไปถึงทัน SLA |
| AC-4 | แต่ละรายการบอก `fitsSla: true` หรือ `lateByMinutes` เทียบกับเวลาที่เหลือของขั้น "ถึงหน้างาน" (ใช้ Logic SLA เดิมไปก่อน) |
| AC-5 | `POST /api/tickets/:code/dispatches` ส่งช่างได้เฉพาะ Ticket ที่ "ต้องไปหน้างาน" (ไม่ใช่ตอบ 422 `ONSITE_NOT_REQUIRED`) และมีการส่งช่างที่ยังไม่จบได้ครั้งละ 1 รายการ (ไม่ใช่ตอบ 409 `DISPATCH_ALREADY_ACTIVE`) |
| AC-6 | `PATCH /api/dispatches/:id` เปลี่ยนสถานะตามลำดับ `assigned → en_route → onsite → done` เท่านั้น (ข้ามขั้นตอบ 409 `INVALID_TRANSITION`) เมื่อเป็น `onsite` บันทึก `onsiteAt` ของ Ticket และทุกการเปลี่ยนสถานะสร้างเหตุการณ์ใน `ticket_events` |

AC-7 (หน้าจอ) อยู่นอกขอบเขตของสเปกนี้ ทำใน Lab ถัดไป

## ข้อมูลที่มีอยู่ (สำรวจจากฐานข้อมูลจริงด้วย dbhub)

| ตาราง | ฟิลด์ที่ใช้ |
| --- | --- |
| `engineers` | `id`, `name`, `initials`, `team`, `status` (`available`, `busy`, `en_route`, `onsite`, `off`), `lat`, `lng` (ตำแหน่งล่าสุด), `current_site_id` (หน้างานที่กำลังไปหรืออยู่) |
| `sites` | `id`, `customer_id`, `name`, `lat`, `lng` |
| `tickets` | `code`, `customer_id`, `site_id` (อาจเป็น null), `priority`, `status`, `requires_onsite`, `engineer_id`, `reported_at`, `acknowledged_at`, `onsite_at` |

ข้อมูล seed มีช่าง 10 คน: `available` 4 คน, `busy` 2 คน, `en_route` 2 คน, `onsite` 1 คน, `off` 2 คน

## Schema ใหม่: ตาราง `dispatches`

ต้องเพิ่มตารางใน `apps/api/src/db/schema.ts` แล้วสร้าง Migration ใหม่ด้วย `npm run db:generate` (ห้ามแก้ Migration เดิม)

| คอลัมน์ | ชนิด | หมายเหตุ |
| --- | --- | --- |
| `id` | integer PK autoincrement | |
| `ticket_id` | integer NOT NULL → `tickets.id` | index `dispatches_ticket_idx` |
| `engineer_id` | text NOT NULL → `engineers.id` | |
| `status` | text NOT NULL enum `DISPATCH_STATUSES = ['assigned', 'en_route', 'onsite', 'done']` | ค่าเริ่มต้น `assigned` |
| `assigned_at` | text NOT NULL | ISO 8601 UTC |
| `en_route_at` | text | เวลาที่เปลี่ยนเป็น `en_route` |
| `onsite_at` | text | เวลาที่เปลี่ยนเป็น `onsite` |
| `done_at` | text | เวลาที่เปลี่ยนเป็น `done` |

การส่งช่าง "ยังไม่จบ" (active) คือ `status` ไม่ใช่ `done`

## การคำนวณ

### ระยะทาง (Haversine)

```
a = sin²(Δφ/2) + cos φ1 · cos φ2 · sin²(Δλ/2)
d = 2 · R · asin(√a)        R = 6371 กม., φ = ละติจูด, λ = ลองจิจูด (เรเดียน)
```

### ETA (AC-2)

```
travelMinutes = ceil(distanceKm / 30 * 60)      ความเร็วเฉลี่ย 30 กม./ชม.
prepMinutes   = 10 ถ้า status = available
                40 ถ้า status เป็น busy, en_route หรือ onsite (กำลังทำงานอื่น)
etaMinutes    = travelMinutes + prepMinutes
```

- ปัดขึ้นเฉพาะเวลาเดินทาง แล้วจึงบวกเวลาเตรียมตัว ระยะทาง 0 กม. ได้เวลาเดินทาง 0 นาที
- ฟังก์ชันคำนวณอยู่ใน `apps/api/src/modules/dispatches/eta.ts` เป็นฟังก์ชันล้วน ไม่แตะฐานข้อมูล
  - `haversineKm(from: { lat, lng }, to: { lat, lng }): number`
  - `etaMinutes(distanceKm: number, engineerStatus: EngineerStatus): number`

### จุดเริ่มต้นและช่างลูกค้าเดียวกัน (AC-3)

- ปกติใช้ `engineers.lat`, `engineers.lng`
- ถ้าช่างมีสถานะ `en_route` หรือ `onsite` และ `current_site_id` เป็นหน้างานของลูกค้าเดียวกับ Ticket ใช้พิกัดของหน้างานนั้นเป็นจุดเริ่ม และ `sameCustomer: true` (ช่างยังนับว่ากำลังทำงานอื่น จึงใช้เวลาเตรียมตัว 40 นาที)
- กรณีอื่น `sameCustomer: false`

### เวลาที่เหลือของขั้นถึงหน้างาน (AC-4)

ใช้เป้าหมายแบบนาฬิกาธรรมดาตาม `legacy/sla.ts` ไปก่อน (Day 3 จะเปลี่ยนเป็น SLA Engine ที่นับเวลาทำการ)

| สัญญา | เป้าหมายถึงหน้างาน |
| --- | --- |
| Premium | 120 นาที |
| Standard | 240 นาที |
| Basic | 1440 นาที |

```
onsiteRemainingMinutes = เป้าหมาย − (now − reportedAt) เป็นนาที (ปัดเศษแบบเดียวกับ legacy)
fitsSla       = etaMinutes <= onsiteRemainingMinutes
lateByMinutes = fitsSla ? null : etaMinutes − onsiteRemainingMinutes
```

ถ้าเวลาเหลือติดลบแล้ว ทุกคนเป็น `fitsSla: false`

### การเรียงลำดับ (AC-1, AC-3)

1. ช่าง `sameCustomer: true` ที่ `fitsSla: true` ขึ้นก่อน
2. ที่เหลือเรียงตาม `etaMinutes` น้อยไปมาก
3. ETA เท่ากันเรียงตาม `id` ของช่าง

## ตัวอย่างการคำนวณ ETA

ตัวอย่างที่ 1 จากเอกสาร: ช่างว่างอยู่ห่างหน้างาน 12 กม. → 12 ÷ 30 × 60 = 24 นาที + 10 = **34 นาที** ถ้าช่างกำลังทำงานอื่น = 24 + 40 = **64 นาที**

ตัวอย่างที่ 2 จากข้อมูลจริง: Ticket ND-2042 หน้างาน `site-vejthara-opd` (13.7645, 100.5312) สัญญา Premium รับแจ้งเมื่อ 95 นาทีก่อน → เหลือเวลาถึงหน้างาน 120 − 95 = **25 นาที**

| ช่าง | สถานะ | จุดเริ่ม | ระยะทาง | เดินทาง | เตรียมตัว | ETA | ผล |
| --- | --- | --- | --- | --- | --- | --- | --- |
| สุกัญญา (`eng-sukanya`) | available | (13.721, 100.529) | 4.843 กม. | ceil(9.686) = 10 | 10 | **20** | `fitsSla: true` |
| ปิยะนุช (`eng-piyanuch`) | busy | สำนักงาน (13.7466, 100.5393) | 2.174 กม. | ceil(4.348) = 5 | 40 | **45** | `lateByMinutes: 20` |
| วิชัย (`eng-wichai`) | en_route ไป `site-vejthara-opd` | หน้างาน vejthara-opd (ลูกค้าเดียวกัน) | 0 กม. | 0 | 40 | **40** | `sameCustomer: true`, `lateByMinutes: 15` |

ผลเรียงของ ND-2042 ทั้งหมด: พิมพ์ชนก 15, สมชาย 15, สุกัญญา 20, วิชัย 40, อนันต์ 45, ปิยะนุช 45, มาลี 77, ธนกร 100 (ไม่มีกิตติพงษ์และณรงค์เพราะ `off`)

## API

### 1. `GET /api/tickets/:code/engineer-suggestions`

Response 200

```json
{
  "ticketCode": "ND-2042",
  "onsiteRemainingMinutes": 25,
  "items": [
    {
      "engineerId": "eng-pimchanok",
      "name": "พิมพ์ชนก วงศ์ใหญ่",
      "initials": "พว",
      "team": "network",
      "status": "available",
      "currentSite": null,
      "sameCustomer": false,
      "distanceKm": 2.2,
      "etaMinutes": 15,
      "fitsSla": true,
      "lateByMinutes": null
    }
  ]
}
```

- `distanceKm` ปัดทศนิยม 1 ตำแหน่ง `currentSite` เป็น `{ id, name }` หรือ `null`

| สถานะ | code | เมื่อ |
| --- | --- | --- |
| 404 | `NOT_FOUND` | ไม่พบ Ticket |
| 422 | `ONSITE_NOT_REQUIRED` | Ticket ไม่ได้ระบุว่าต้องไปหน้างาน |
| 422 | `SITE_REQUIRED` | Ticket ยังไม่ระบุหน้างาน จึงคำนวณระยะทางไม่ได้ |

### 2. `POST /api/tickets/:code/dispatches`

Request

```json
{ "engineerId": "eng-sukanya" }
```

ตรวจด้วย Zod: `engineerId` เป็นข้อความไม่ว่าง (ไม่ผ่านตอบ 400 `VALIDATION_ERROR`)

ลำดับการตรวจ: Ticket → ต้องไปหน้างาน → Ticket ยังไม่ปิด → ช่าง → การส่งช่างที่ยังไม่จบ

Response 201

```json
{
  "id": 1,
  "ticketId": 5,
  "engineerId": "eng-sukanya",
  "status": "assigned",
  "assignedAt": "2026-12-03T07:00:00.000Z",
  "enRouteAt": null,
  "onsiteAt": null,
  "doneAt": null
}
```

ผลข้างเคียง
- `tickets.engineer_id` = ช่างที่ส่ง
- เพิ่ม `ticket_events` ชนิด `system` ผู้เขียน `ระบบ` ข้อความ `ส่ง<ชื่อช่าง>ไปหน้างาน`

| สถานะ | code | เมื่อ |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | ไม่มี `engineerId` หรือว่าง |
| 404 | `NOT_FOUND` | ไม่พบ Ticket หรือไม่พบช่าง |
| 422 | `ONSITE_NOT_REQUIRED` | Ticket ไม่ได้ระบุว่าต้องไปหน้างาน |
| 422 | `TICKET_RESOLVED` | Ticket แก้ไขเสร็จแล้ว |
| 422 | `ENGINEER_OFF` | ช่างสถานะ `off` |
| 409 | `DISPATCH_ALREADY_ACTIVE` | Ticket มีการส่งช่างที่ยังไม่จบอยู่แล้ว |

### 3. `PATCH /api/dispatches/:id`

Request

```json
{ "status": "en_route" }
```

ตรวจด้วย Zod: `id` เป็นจำนวนเต็มบวก, `status` เป็น `en_route`, `onsite` หรือ `done` (ไม่ผ่านตอบ 400)

เปลี่ยนได้เฉพาะขั้นถัดไป 1 ขั้น

```
assigned ──▶ en_route ──▶ onsite ──▶ done
```

| จาก → ไป | ผลข้างเคียง | ข้อความใน ticket_events |
| --- | --- | --- |
| assigned → en_route | `dispatches.en_route_at` = now, Ticket `status` = `en_route`, ช่าง `status` = `en_route` และ `current_site_id` = หน้างานของ Ticket | `<ชื่อช่าง>กำลังเดินทางไปหน้างาน` |
| en_route → onsite | `dispatches.onsite_at` = now, **Ticket `onsite_at` = now**, Ticket `status` = `in_progress`, ช่าง `status` = `onsite` | `<ชื่อช่าง>ถึงหน้างานแล้ว` |
| onsite → done | `dispatches.done_at` = now, ช่าง `status` = `available` และ `current_site_id` = null | `<ชื่อช่าง>จบงานที่หน้างานแล้ว` |

ทุกเหตุการณ์เป็นชนิด `system` ผู้เขียน `ระบบ` และ `created_at` = now ทุกการเปลี่ยนสถานะทำงานพร้อมกันทั้งหมด

Response 200: Dispatch หลังเปลี่ยนสถานะ (รูปแบบเดียวกับ POST)

| สถานะ | code | เมื่อ |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | `id` ไม่ใช่จำนวนเต็มบวก หรือ `status` ไม่อยู่ในรายการ |
| 404 | `NOT_FOUND` | ไม่พบ Dispatch |
| 409 | `INVALID_TRANSITION` | ข้ามขั้น ถอยหลัง เปลี่ยนเป็นสถานะเดิม หรือเปลี่ยนหลัง `done` เช่น `assigned → onsite` |

ข้อความ Error ทุกรายการเป็นภาษาไทย บอกว่าเกิดอะไรขึ้นและต้องทำอะไรต่อ เช่น
`เปลี่ยนสถานะไม่ได้ การส่งช่างนี้อยู่ในสถานะ assigned ขั้นถัดไปคือ en_route`

## โครงสร้างไฟล์

```
apps/api/src/modules/dispatches/
  eta.ts                 ฟังก์ชันล้วน haversineKm, etaMinutes
  eta.test.ts            เทสต์ฟังก์ชันล้วน
  dispatch-schema.ts     Zod schema ของ Request
  dispatch-service.ts    suggestEngineers, createDispatch, updateDispatchStatus
  dispatch-routes.ts     ticketDispatchRoutes (ผูกใต้ /api/tickets), dispatchRoutes (ผูกที่ /api/dispatches)
  dispatch.test.ts       เทสต์ API ด้วย app.request() และ seedBasic, TEST_NOW
```
