// สรุปการเปลี่ยนแปลงของ Branch ปัจจุบันเทียบกับ main ด้วย Claude Code แบบ Headless
import { execFileSync } from 'node:child_process'

const prompt = 'สรุปการเปลี่ยนแปลงของ Branch นี้เทียบกับ main เป็นภาษาไทยไม่เกิน 5 บรรทัด สำหรับใส่ในคำอธิบาย PR'

const raw = execFileSync(
  'claude',
  ['-p', prompt, '--allowedTools', 'Bash(git diff *)', 'Bash(git log *)', '--max-turns', '5', '--output-format', 'json'],
  { encoding: 'utf8', shell: process.platform === 'win32' }
)

const data = JSON.parse(raw)
console.log(data.result)
console.error(`session: ${data.session_id} | cost: ~$${Number(data.total_cost_usd ?? 0).toFixed(4)}`)
