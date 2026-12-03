#!/usr/bin/env node
// ถ่ายภาพหน้าจอของ NovaDesk ที่รันอยู่ (npm run dev) แล้วบันทึกที่ .screenshots/
// ใช้: npm run shot -- /tickets       → .screenshots/tickets.png
//      npm run shot -- /tickets/ND-2042 → .screenshots/tickets-ND-2042.png
// ขนาดภาพ 1440 x 1000 เท่ากับภาพ Mockup ใน docs/design/mockups/png/

import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright'

const BASE_URL = process.env.SHOT_BASE_URL ?? 'http://localhost:5173'
const path = process.argv[2] ?? '/tickets'
const route = path.startsWith('/') ? path : `/${path}`
const name = route.replace(/^\/+|\/+$/g, '').replaceAll('/', '-') || 'home'
const outDir = resolve(process.cwd(), '.screenshots')
const outFile = join(outDir, `${name}.png`)

// ใช้ Chromium ของ Playwright ก่อน ถ้ายังไม่ได้ติดตั้งให้ลองใช้ Chrome หรือ Edge ที่มีในเครื่อง
const launch = async () => {
  const attempts = [{}, { channel: 'chrome' }, { channel: 'msedge' }]
  for (const options of attempts) {
    try {
      return await chromium.launch(options)
    } catch {
      // ลองตัวถัดไป
    }
  }
  console.error(
    'เปิดเบราว์เซอร์ไม่ได้ ติดตั้ง Chromium ของ Playwright ด้วย npx playwright install chromium แล้วลองอีกครั้ง'
  )
  process.exit(1)
}

try {
  await fetch(BASE_URL)
} catch {
  console.error(`เชื่อมต่อ ${BASE_URL} ไม่ได้ เปิด npm run dev ในอีก Terminal ก่อน แล้วลองอีกครั้ง`)
  process.exit(1)
}

const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, locale: 'th-TH' })
  await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle' })
  await page.evaluate('document.fonts.ready')
  mkdirSync(outDir, { recursive: true })
  await page.screenshot({ path: outFile, fullPage: true })
  console.log(`บันทึกภาพ ${route} ที่ ${outFile}`)
} finally {
  await browser.close()
}
