import { DatabaseSync } from 'node:sqlite'
import { applyMigrations, createDb, type Db } from './client'
import { seedReference, seedTickets } from './seed'

/** เวลาคงที่ที่ใช้ในเทสต์: พฤหัสบดี 3 ธ.ค. 2569 เวลา 14:00 น. (เวลาประเทศไทย) */
export const TEST_NOW = new Date('2026-12-03T07:00:00.000Z')

/** ฐานข้อมูล SQLite แบบ in-memory ที่รัน Migration ทั้งหมดแล้ว (สร้างใหม่ทุกเทสต์) */
export const createTestDb = (): Db => {
  const sqlite = new DatabaseSync(':memory:')
  sqlite.exec('PRAGMA foreign_keys = ON')
  applyMigrations(sqlite)
  return createDb(sqlite)
}

/**
 * ข้อมูลพื้นฐานสำหรับเทสต์: ลูกค้า สัญญา หน้างาน ช่าง วันหยุด และ Ticket 6 รายการ
 * เวลาของ Ticket นับถอยหลังจาก TEST_NOW จึงได้ผลเหมือนเดิมทุกครั้ง
 */
export const seedBasic = async (db: Db) => {
  await seedReference(db)
  await seedTickets(
    db,
    [
      {
        code: 'ND-2001',
        customerId: 'cus-napalai-logis',
        contractId: 'ma-2569-003',
        siteId: 'site-napalai-bangna',
        title: 'เครื่องคอมพิวเตอร์ฝ่ายบัญชีเปิดไม่ติด',
        priority: 3,
        status: 'resolved',
        engineerId: 'eng-somchai',
        reportedAgo: 2 * 1440,
        ackAfter: 10,
        resolvedAfter: 180
      },
      {
        code: 'ND-2027',
        customerId: 'cus-pruksa-foods',
        contractId: 'ma-2569-008',
        siteId: 'site-pruksa-hq',
        title: 'อัปเดต Firmware Firewall สำนักงานใหญ่',
        priority: 3,
        status: 'waiting_customer',
        engineerId: 'eng-wichai',
        pausedReason: 'รออนุมัติ Downtime',
        reportedAgo: 1500,
        ackAfter: 20
      },
      {
        code: 'ND-2038',
        customerId: 'cus-vejthara',
        contractId: 'ma-2569-014',
        siteId: 'site-vejthara-admin',
        title: 'Storage แจ้งเตือน RAID Degraded ดิสก์ลูกที่ 3 เสีย',
        priority: 2,
        status: 'en_route',
        requiresOnsite: true,
        engineerId: 'eng-wichai',
        reportedAgo: 130,
        ackAfter: 8
      },
      {
        code: 'ND-2040',
        customerId: 'cus-sriaksorn',
        contractId: 'ma-2569-021',
        siteId: 'site-sriaksorn-chonburi',
        title: 'VPN Site-to-Site ไปสาขาชลบุรีหลุด',
        priority: 1,
        status: 'new',
        requiresOnsite: true,
        reportedAgo: 24
      },
      {
        code: 'ND-2042',
        customerId: 'cus-vejthara',
        contractId: 'ma-2569-014',
        siteId: 'site-vejthara-opd',
        title: 'Wi-Fi ชั้น 3 อาคารผู้ป่วยนอกใช้งานไม่ได้',
        priority: 2,
        status: 'acknowledged',
        requiresOnsite: true,
        reportedAgo: 95,
        ackAfter: 7
      },
      {
        code: 'ND-2044',
        customerId: 'cus-napalai-logis',
        contractId: 'ma-2569-003',
        siteId: 'site-napalai-bangna',
        title: 'ขอเพิ่มบัญชี VPN ให้พนักงานใหม่ 5 คน',
        priority: 4,
        status: 'in_progress',
        engineerId: 'eng-piyanuch',
        reportedAgo: 1440,
        ackAfter: 10
      }
    ],
    TEST_NOW
  )
}
