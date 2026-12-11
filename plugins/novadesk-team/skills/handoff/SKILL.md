---
name: handoff
description: อัปเดต HANDOFF.md สรุปสถานะงานก่อนจบวันหรือก่อนส่งต่อ
argument-hint: "[หมายเหตุเพิ่มเติม]"
disable-model-invocation: true
allowed-tools: Read Edit Write Bash(git status) Bash(git log *) Bash(git diff *)
---

อัปเดตไฟล์ HANDOFF.md ที่รากโปรเจกต์ ให้คนที่มาทำต่อ (รวมถึง Claude Session ใหม่) เริ่มงานได้ภายใน 2 นาที

ข้อมูลที่ต้องดูก่อนเขียน:
- ผลของ git status และ git log --oneline -10
- Branch ปัจจุบัน
- งานที่ทำใน Session นี้

รูปแบบไฟล์ (ภาษาไทย ไม่เกิน 40 บรรทัด เขียนทับของเดิมทั้งไฟล์):

# HANDOFF
อัปเดตล่าสุด: <วันที่และเวลา> | Branch: <ชื่อ Branch>

## เสร็จแล้ว
## กำลังทำ / ค้างอยู่
## ปัญหาที่พบและสิ่งที่ลองแล้ว
## ขั้นต่อไป (เรียงตามลำดับ)

หมายเหตุเพิ่มเติมจากผู้ใช้: $ARGUMENTS

ห้ามใส่ค่าในไฟล์ .env, Token หรือข้อมูลลับลงใน HANDOFF.md
