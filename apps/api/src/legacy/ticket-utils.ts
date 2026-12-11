// ตัวช่วยเรื่อง Ticket แบบเดิม (Legacy)
// โค้ดย้ายไปที่ src/modules/tickets/format-ticket.ts แล้ว ไฟล์นี้เหลือแค่ re-export
// เพื่อให้ผู้เรียกใช้เดิม (รวมถึงสคริปต์ภายนอก) ยังทำงานได้ ค่อยย้าย import ทีละไฟล์ใน PR ถัดไป
// ห้ามเพิ่มโค้ดใหม่ในไฟล์นี้

export {
  formatThaiDate,
  formatThaiTime,
  priorityLabel,
  sortByCodeDesc,
  statusLabel,
  THAI_MONTHS,
  tierLabel,
  toCsv,
  toTicketRow,
  validateTicket
} from '../modules/tickets/format-ticket'
