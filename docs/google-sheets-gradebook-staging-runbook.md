# Google Sheets Gradebook — Staging Deployment Runbook

เอกสารนี้ใช้สำหรับนำ schema และฟีเจอร์สมุดคะแนน Google Sheets ขึ้น staging อย่างควบคุม ห้ามใช้ฐาน production เป็นรอบทดลองแรก

## 1. Dark-deploy preflight

ตั้งค่า flag ให้ปิดก่อน:

```text
GOOGLE_SHEETS_GRADEBOOK_ENABLED=false
GOOGLE_SHEETS_PILOT_CLASSROOM_IDS=
```

จาก environment ที่จะ deploy ให้รัน:

```bash
npm run db:print-target
npm run check:google-sheets-dark-deploy
npx prisma validate
npx prisma generate
```

บันทึก host และชื่อฐานข้อมูลที่แสดง โดยต้องยืนยันด้วยคนอีกหนึ่งคนว่าเป็น staging ไม่ใช่ production

## 2. Backup และ schema deployment

1. บันทึก commit SHA และสถานะ `/api/health` กับ `/api/ready`
2. สร้าง MongoDB Atlas snapshot/backup ของ staging
3. ตรวจว่า restore policy ใช้งานได้ตาม `docs/backup-restore-runbook.md`
4. รัน `npm run db:print-target` ซ้ำใน shell เดียวกับที่จะ push
5. หลังได้รับอนุญาตจึงรัน `npm run db:push`
6. ตรวจ `/api/ready`, login, หน้าชั้นเรียน และระบบคะแนนเดิมขณะที่ flag ยังปิด

## 3. ตั้งค่า Google

- เปิด Google Sheets API และ Google Drive API
- เพิ่ม redirect URI ของ staging: `https://<staging-host>/api/integrations/google-sheets/callback`
- ตั้ง `GOOGLE_SHEETS_CLIENT_ID`, `GOOGLE_SHEETS_CLIENT_SECRET`, `AUTH_SECRET` และ `GOOGLE_SHEETS_MAINTENANCE_SECRET`; ชุด `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` เก็บไว้สำหรับ Google sign-in
- ตั้ง maintenance secret ค่าเดียวกันใน Web Service และ Cron Service

## 4. เปิดห้อง pilot เดียว

ใช้ Classroom ObjectId ของห้องข้อมูลจำลองเท่านั้น:

```text
GOOGLE_SHEETS_GRADEBOOK_ENABLED=true
GOOGLE_SHEETS_PILOT_CLASSROOM_IDS=<24-character-classroom-object-id>
```

ก่อน restart/deploy ให้รัน:

```bash
npm run check:google-sheets-pilot
```

คำสั่งต้องหยุดหาก target เป็น localhost, allowlist ว่าง, ใช้ `*`, ID ไม่ใช่ ObjectId หรือ secrets ไม่ครบ

## 5. Manual QA และหลักฐาน

ทำตาม `docs/google-sheets-gradebook-manual-qa-checklist.md` และเก็บ:

- commit SHA และเวลา deploy
- staging host/database โดยไม่เก็บ credential
- Classroom ID และบัญชี Google ทดสอบ
- ภาพผล Connect, Export, Preview, Draft, Apply, History และ rollback
- error/request ID ที่พบ โดยไม่คัดลอก access token หรือ refresh token

## 6. Rollback

1. ตั้ง `GOOGLE_SHEETS_GRADEBOOK_ENABLED=false`
2. Restart/redeploy Web Service
3. ตรวจว่า UI หายและ Classroom Google Sheets APIs ตอบ 404
4. ตรวจว่า flow คะแนนเดิมยังใช้งานได้
5. ไม่ลบ connection, workbook mapping, Draft หรือ `GradebookScoreChange` ระหว่าง rollback

การ rollback schema ให้ทำเฉพาะเมื่อมี incompatibility ที่ยืนยันแล้วและมี snapshot พร้อม restore; การปิด flag เป็นวิธีแรกเสมอ
