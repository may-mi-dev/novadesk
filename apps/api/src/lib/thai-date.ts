// วันที่สำหรับแสดงผลและตรวจสัญญา ตามเวลาประเทศไทย (Asia/Bangkok)

const TIME_ZONE = 'Asia/Bangkok'

const thaiDateFormat = new Intl.DateTimeFormat('th-TH-u-ca-buddhist', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: TIME_ZONE
})

const isoDateFormat = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: TIME_ZONE
})

/** วันที่ YYYY-MM-DD เป็นข้อความไทยแบบพุทธศักราช เช่น 2026-09-30 → 30 ก.ย. 2569 */
export const formatThaiDate = (isoDate: string) =>
  thaiDateFormat.format(new Date(`${isoDate}T12:00:00+07:00`))

/** วันที่ตามเวลาประเทศไทยในรูปแบบ YYYY-MM-DD */
export const toThaiIsoDate = (date: Date) => isoDateFormat.format(date)
