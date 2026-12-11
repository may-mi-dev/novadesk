import type { EngineerStatus } from '../../db/schema'

// เวลาเดินทางถึงหน้างานโดยประมาณ (AC-2) ฟังก์ชันล้วน ไม่แตะฐานข้อมูล

export type LatLng = { lat: number; lng: number }

const EARTH_RADIUS_KM = 6371
const AVERAGE_SPEED_KMH = 30
const PREP_MINUTES_AVAILABLE = 10
const PREP_MINUTES_BUSY = 40

const toRadians = (degrees: number) => (degrees * Math.PI) / 180

/** ระยะทางเส้นตรงบนผิวโลกเป็นกิโลเมตร (สูตร Haversine) */
export const haversineKm = (from: LatLng, to: LatLng): number => {
  const dLat = toRadians(to.lat - from.lat)
  const dLng = toRadians(to.lng - from.lng)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(from.lat)) * Math.cos(toRadians(to.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a))
}

/** ETA เป็นนาที: ปัดขึ้นเฉพาะเวลาเดินทาง แล้วบวกเวลาเตรียมตัว (ว่าง 10 นาที, กำลังทำงานอื่น 40 นาที) */
export const etaMinutes = (distanceKm: number, engineerStatus: EngineerStatus): number => {
  const travelMinutes = Math.ceil((distanceKm / AVERAGE_SPEED_KMH) * 60)
  const prepMinutes = engineerStatus === 'available' ? PREP_MINUTES_AVAILABLE : PREP_MINUTES_BUSY
  return travelMinutes + prepMinutes
}
