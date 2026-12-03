# NovaDesk MA Service Desk (Starter Repository)

Starter Repository สำหรับ Workshop ของหลักสูตร **Claude Code for Real-World Projects** (IT Genius)

NovaDesk เป็นระบบ Service Desk ของผู้ให้บริการไอทีที่ดูแลลูกค้าหลายรายภายใต้สัญญา MA (Maintenance Agreement) รับแจ้งเหตุ ส่งช่างไปหน้างาน และติดตาม SLA ตามระดับสัญญา (Premium, Standard, Basic)

> ข้อมูลทั้งหมดในโปรเจกต์นี้เป็นข้อมูลสมมติ ชื่อลูกค้า ช่าง เลขสัญญา และพิกัดไม่ใช่ของจริง

## สิ่งที่ต้องมีในเครื่อง

| เครื่องมือ    | เวอร์ชัน                                                  | ตรวจด้วย          |
| ---------- | ------------------------------------------------------- | ---------------- |
| Node.js    | 24 ขึ้นไป (ใช้ SQLite ที่มากับ Node.js จึงไม่ต้องติดตั้งฐานข้อมูลแยก) | `node -v`        |
| Git        | ล่าสุด                                                    | `git --version`  |
| GitHub CLI | ล่าสุด และ Login แล้ว                                      | `gh auth status` |

## เริ่มต้นใช้งาน

### 1. สร้าง Repository ของตนเองจาก Template

กดปุ่ม **Use this template** > **Create a new repository** ที่หน้านี้ ตั้งชื่อ `novadesk` ในบัญชีของตนเอง หรือใช้คำสั่ง

```bash
gh repo create novadesk --template iamsamitdev/claude-code-novadesk --public --clone
```

> ใช้ Template แทน Fork เพื่อให้ Pull Request, Issue และ GitHub Actions อยู่ใน Repository ของผู้เรียนเองทั้งหมด

### 2. Clone (ถ้ายังไม่ได้ Clone จากขั้นที่ 1)

```powershell
# Windows (แนะนำ Path ที่ไม่มีภาษาไทยหรือช่องว่าง)
mkdir C:\dev
cd C:\dev
git clone https://github.com/<บัญชีของคุณ>/novadesk.git
cd novadesk
```

```bash
# macOS / Linux
mkdir -p ~/dev && cd ~/dev
git clone https://github.com/<บัญชีของคุณ>/novadesk.git
cd novadesk
```

### 3. ติดตั้งและเตรียมฐานข้อมูล

```bash
npm install
```

```powershell
Copy-Item .env.example .env    # macOS / Linux ใช้ cp .env.example .env
```

```bash
npm run db:reset
npm test
```

### 4. สร้าง Issue #1 ใน Repository ของตนเอง

Template ไม่คัดลอก Issue มาให้ จึงสร้างจากไฟล์ที่เตรียมไว้ (ใช้ใน Lab 6.1)

```bash
gh issue create --title "รับแจ้งเหตุไม่ได้: UNIQUE constraint failed: tickets.code เมื่อมี Ticket เกิน 999 รายการ" --body-file docs/issues/001-duplicate-ticket-code.md
```

### 5. เปิดระบบ

```bash
npm run dev
```

เปิด `http://localhost:5173/tickets` แล้วเทียบกับ `docs/design/mockups/png/01-ticket-list.png`

## คำสั่ง (รันที่รากโปรเจกต์)

| คำสั่ง                       | ทำอะไร                                                      |
| -------------------------- | ----------------------------------------------------------- |
| `npm run dev`              | เปิด API (`:3000`) และ Web (`:5173`) พร้อมกัน                  |
| `npm test`                 | รันเทสต์ทั้งหมด (Vitest) เฉพาะ API ใช้ `npm test -w apps/api`    |
| `npm run typecheck`        | ตรวจ Type ของทุก Workspace                                   |
| `npm run lint`             | ตรวจโค้ดด้วย ESLint                                           |
| `npm run format`           | จัดรูปแบบโค้ดด้วย Prettier (ไม่ใช้ Semicolon)                     |
| `npm run db:reset`         | ลบฐานข้อมูลพัฒนา สร้างใหม่จาก Migration และใส่ข้อมูลตั้งต้น            |
| `npm run db:generate`      | สร้างไฟล์ Migration ใหม่จาก `apps/api/src/db/schema.ts`        |
| `npm run shot -- /tickets` | ถ่ายภาพหน้า `/tickets` ที่รันอยู่ ไปไว้ที่ `.screenshots/tickets.png` |

> `npm run shot` ใช้ Playwright ถ้ายังไม่มี Chromium ของ Playwright จะลองใช้ Chrome หรือ Edge ในเครื่องแทน ถ้าเปิดไม่ได้ให้รัน `npx playwright install chromium` ผู้ใช้ Git Bash บน Windows ให้รันคำสั่งนี้ใน PowerShell เพราะ Git Bash จะแปลง `/tickets` เป็น Path ของ Windows

## โครงสร้างโปรเจกต์

```text
novadesk/
├── apps/
│   ├── api/                      ← Hono + Drizzle ORM + SQLite (node:sqlite) + Zod + Vitest
│   │   ├── src/
│   │   │   ├── app.ts            ← createApp({ db }) รวม Route ทั้งหมด
│   │   │   ├── server.ts         ← เปิด Server พอร์ต 3000
│   │   │   ├── db/               ← schema.ts, client.ts, seed.ts, test-utils.ts, reset.ts
│   │   │   ├── lib/              ← Error มาตรฐานและตัวช่วยตรวจข้อมูล
│   │   │   ├── modules/          ← customers, contracts, tickets, engineers
│   │   │   │   └── <ชื่อ>/        ← <ชื่อ>-routes.ts, -service.ts, -schema.ts, <ชื่อ>.test.ts
│   │   │   └── legacy/           ← โค้ดเดิมที่ยังถูกเรียกใช้ (มีหนี้ทางเทคนิค)
│   │   ├── drizzle/              ← Migration ที่มีอยู่แล้ว (ห้ามแก้)
│   │   └── data/novadesk.db      ← สร้างจาก npm run db:reset (ไม่ Commit)
│   └── web/                      ← React 19 + Vite + Tailwind CSS 4 + lucide-react
│       ├── src/styles/novadesk.css  ← Design Tokens
│       ├── src/pages/TicketListPage.tsx
│       └── scripts/screenshot.mjs
└── docs/
    ├── design/                   ← design.md และ Mockup (HTML, PNG)
    └── issues/                   ← เนื้อหา Issue ตั้งต้น
```

## มาตรฐานของทีม

- TypeScript strict ไม่ใช้ `any` และไม่ใช้ Semicolon (โค้ดใน `legacy/` เป็นข้อยกเว้นที่รอปรับปรุง)
- ตรวจข้อมูลขาเข้าทุก Endpoint ด้วย Zod และตอบ Error เป็น `{ error: { code, message } }` ข้อความเป็นภาษาไทย
- เทสต์ API ใช้ `app.request()` ของ Hono กับฐานข้อมูล SQLite แบบ in-memory (`createTestDb()` และ `seedBasic()` ใน `apps/api/src/db/test-utils.ts`)
- เวลาเก็บเป็น ISO 8601 แบบ UTC และแสดงผลเป็นเวลาประเทศไทย
- ห้ามแก้ไฟล์ Migration ที่มีอยู่แล้ว ให้แก้ `schema.ts` แล้วรัน `npm run db:generate`
- งาน UI ทำตาม `docs/design/design.md` และเทียบกับภาพใน `docs/design/mockups/png/`

## ลิขสิทธิ์และข้อมูลอ้างอิง

- ใช้เพื่อการเรียนการสอนในหลักสูตรของ IT Genius (Template Repository: `iamsamitdev/claude-code-novadesk`)
- ฟอนต์ใน Mockup: Inter และ Anuphan ภายใต้ SIL Open Font License (ดู `docs/design/mockups/fonts/`)
- เอกสารเครื่องมือ: [Hono](https://hono.dev/docs/), [Drizzle ORM](https://orm.drizzle.team/docs/overview), [Node.js SQLite](https://nodejs.org/api/sqlite.html), [Vitest](https://vitest.dev/guide/), [Tailwind CSS](https://tailwindcss.com/docs), [Lucide](https://lucide.dev/guide/packages/lucide-react), [Claude Code](https://code.claude.com/docs/en/overview)
