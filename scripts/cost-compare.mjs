// เทียบค่าใช้จ่าย เวลา และจำนวนรอบของงานเดียวกันเมื่อใช้โมเดลต่างกัน ด้วย Claude Code แบบ Headless
// ใช้: node scripts/cost-compare.mjs            (ค่าเริ่มต้น haiku กับ opus)
//      node scripts/cost-compare.mjs haiku sonnet opus
import { execFileSync } from 'node:child_process'

const prompt = 'อ่านไฟล์ใน apps/api/src/legacy/ แล้วสรุปหนี้ทางเทคนิคที่สำคัญที่สุด 3 ข้อ ข้อละ 1 บรรทัด'
const models = process.argv.length > 2 ? process.argv.slice(2) : ['haiku', 'opus']

const rows = models.map((model) => {
  const raw = execFileSync(
    'claude',
    ['-p', prompt, '--model', model, '--allowedTools', 'Read', 'Glob', 'Grep', '--max-turns', '8', '--output-format', 'json'],
    { encoding: 'utf8' }
  )
  const data = JSON.parse(raw)
  const usage = data.usage ?? {}
  const inputTokens =
    (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0)
  return {
    model,
    turns: data.num_turns,
    seconds: Math.round((data.duration_ms ?? 0) / 1000),
    inputTokens,
    outputTokens: usage.output_tokens ?? 0,
    costUsd: Number(data.total_cost_usd ?? 0).toFixed(4)
  }
})

console.table(rows)
