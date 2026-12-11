// เวลาและวันที่สำหรับแสดงผลตามเวลาประเทศไทย (Asia/Bangkok)

const TIME_ZONE = 'Asia/Bangkok'

const timeFormat = new Intl.DateTimeFormat('th-TH', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: TIME_ZONE
})

const dayMonthFormat = new Intl.DateTimeFormat('th-TH', {
  day: 'numeric',
  month: 'short',
  timeZone: TIME_ZONE
})

const dateFormat = new Intl.DateTimeFormat('th-TH-u-ca-buddhist', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: TIME_ZONE
})

const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE })

/** เวลา HH:MM ถ้าไม่ใช่วันนี้จะนำหน้าด้วยวันที่ เช่น "10 ธ.ค. 14:30" */
export const formatTime = (iso: string, now = new Date()) => {
  const date = new Date(iso)
  const time = timeFormat.format(date)
  return dayKey.format(date) === dayKey.format(now)
    ? time
    : `${dayMonthFormat.format(date)} ${time}`
}

/** วันที่ YYYY-MM-DD เป็นวันที่ไทยแบบพุทธศักราช เช่น 31 มี.ค. 2570 */
export const formatThaiDate = (isoDate: string) =>
  dateFormat.format(new Date(`${isoDate}T12:00:00+07:00`))

/** "วันนี้ 12:45" หรือ "10 ธ.ค. 12:45" */
export const formatDayTime = (iso: string, now = new Date()) => {
  const text = formatTime(iso, now)
  return text.includes(' ') ? text : `วันนี้ ${text}`
}
