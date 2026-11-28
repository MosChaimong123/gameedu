# Civilization Idle: Phase 7 Handoff

อัปเดตล่าสุด: 28 พฤศจิกายน 2026  
สถานะ: พักการพัฒนาหลักชั่วคราวเพื่อไปทำระบบอื่น; Staging Pilot ยังเปิดเฉพาะห้องที่อนุญาต และ Production ต้องปิดต่อไป

## จุดเริ่มต้นเมื่อกลับมาทำต่อ

- Repository: `MosChaimong123/gameedu`
- Branch: `codex/staging-release-readiness`
- Commit ล่าสุด: `c25136c Show Civilization population growth requirements`
- Staging: [teach-play-edu-line-staging](https://teach-play-edu-line-staging.onrender.com)
- Render service: [teach-play-edu-line-staging](https://dashboard.render.com/web/srv-d9kc7iijobas738ftla0)
- ห้อง Pilot: `6b0a9b01e1469bb9b37b7807`
- Production: ห้ามเปิด `CIVILIZATION_IDLE_ENABLED` จนกว่าจะผ่าน Pilot review และ owner sign-off

## สิ่งที่เสร็จแล้ว

- Phase 0-5: เกมครบ 5 ยุค ได้แก่ หิน, สำริด, อุตสาหกรรม, ข้อมูลข่าวสาร และอวกาศ
- Phase 6: Prestige เลือกรางวัลถาวร 1 ชิ้น, ยืนยันสองขั้น, atomic reset, replay protection และ run-history audit
- Phase 7 local balance gate: กลยุทธ์ Industry 288 ชม., Balanced 512 ชม., Science 728 ชม. และ Population 752 ชม.; ค่าเฉลี่ย 570 ชม.
- Staging schema v7: backup, checksum, Prisma indexes และ remote persistence QA ผ่าน
- Restore rehearsal: กู้ `260/260` documents ลง `gamedu_restore_rehearsal` สำเร็จ และ Prestige QA ผ่าน `1/1`
- Staging allowlist smoke: ห้อง Pilot ตอบ `200` และห้อง Control ตอบ `404`
- UI แสดงเงื่อนไขเพิ่มประชากรแล้ว: ผลิตอาหารปัจจุบัน, ค่าที่ต้องใช้, ความคืบหน้า, population cap และรอบเพิ่มคน 8 วินาที
- ฟีเจอร์ประชากรผ่าน focused tests 55 รายการ, TypeScript, scoped ESLint และ visual QA ทั้ง desktop/mobile

## สถานะ Deploy ล่าสุด

Commit `c25136c` ถูก push ไปที่ `origin/codex/staging-release-readiness` แล้ว และ Render เริ่ม Auto-Deploy จาก commit ถูกต้องเมื่อวันที่ 28 พฤศจิกายน 2026 เวลา 21:37 น. โดยเห็นสถานะ `Building` ก่อนหยุดติดตามผ่านเบราว์เซอร์

สิ่งที่ยังไม่ได้ยืนยัน:

- Deploy `c25136c` เปลี่ยนเป็น `Live` สำเร็จหรือไม่
- `/api/ready` ตอบ `200` หลัง deploy หรือไม่
- หน้า Pilot แสดงแถบเงื่อนไขเพิ่มประชากรบน Staging จริงหรือไม่
- Render logs หลังเริ่มระบบไม่มี error ใหม่หรือไม่

## งานถัดไปเมื่อกลับมา

### 1. ปิดงาน Deploy ล่าสุด

1. เปิด Render service แล้วตรวจ deploy ของ commit `c25136c`
2. ถ้า `Live` ให้ตรวจ `https://teach-play-edu-line-staging.onrender.com/api/ready`
3. ตรวจ Render logs ตั้งแต่ build จน server พร้อมรับ traffic
4. ห้ามกด Manual Deploy ซ้ำถ้า Auto-Deploy เดิมยังทำงานอยู่

### 2. Manual Pilot/Control QA

1. เข้า Pilot Student และเปิด Civilization Idle
2. เปิดแท็บคนงาน ตรวจแถบเงื่อนไขเพิ่มประชากร
3. ทำให้อาหารผลิตต่ำกว่าเกณฑ์และตรวจข้อความหยุดเติบโต
4. เพิ่มคนหาอาหารให้ผลผลิตถึงเกณฑ์ แล้วตรวจว่าประชากรเพิ่มหลังรอบ 8 วินาที
5. รีโหลดหน้าและตรวจว่า state/revision ยังคงถูกต้อง
6. เข้า Control Student และยืนยันว่าหน้าเกมกับ state API ยังตอบ `404`
7. ตรวจ Render logs ว่าไม่มี error, command ซ้ำ หรือ revision conflict ผิดปกติ

### 3. เก็บข้อมูล Phase 7 Pilot

- บันทึกเวลาไปถึง milestone แยกแต่ละยุค โดยไม่เก็บชื่อหรือ Student ID ในเอกสาร Pilot
- บันทึก active minutes, wall-clock hours, จำนวนครั้งที่กลับมา และจุดที่ไม่มีทางเลือกใหม่
- แยกปัญหาเป็น `balance`, `UX`, `data integrity` และ `access control`
- ตรวจว่าไม่มี softlock และไม่มีช่วงที่กลับมา 3 ครั้งแล้วยังไม่มีการตัดสินใจหรือปลดล็อกใหม่
- เป้าหมายรอบแรก: ค่ากลาง 400-600 ชั่วโมงตามปฏิทิน และ active time 12-25 ชั่วโมง
- ตรวจว่ารางวัล Prestige ทั้ง 4 แบบมีอัตราเลือกแข่งขันกัน ไม่มีตัวเลือกเดียวเด่นทุกเส้นทาง

### 4. Balance Review

ปรับค่าจากหลักฐาน Pilot เท่านั้น:

- ถ้าช้าเพราะมีแต่การรอ ให้เพิ่ม feedback, ทางเลือก หรือ automation ก่อนเพิ่ม/ลดราคา
- ถ้าเร็วเพราะ exploit ให้แก้สูตร, cap หรือ prerequisite โดยไม่เพิ่ม timer บังคับ
- รัน scripted balance simulation ทั้ง 4 กลยุทธ์ใหม่ทุกครั้งที่แก้สูตร
- รัน focused tests, TypeScript, lint, architecture guard และ production build ก่อน deploy รอบใหม่
- ทำ backup Staging ก่อนเปลี่ยน schema หรือ migration ทุกครั้ง

### 5. Production Sign-off

เปิด Production ได้เมื่อครบทั้งหมด:

- Staging Pilot ไม่มี softlock หรือ data corruption
- Pacing มีข้อมูลเพียงพอและค่ากลางอยู่ในช่วงเป้าหมาย
- Permanent reward balance ผ่าน review
- Regression งานห้องเรียน, คะแนน, เช็กชื่อ, LINE และ Host/Play ผ่าน
- Rollback ด้วย feature flag ผ่านโดยไม่ลบ profile เดิม
- Owner อนุมัติ rollout อย่างชัดเจน

## คำสั่งตรวจที่ใช้บ่อย

```powershell
cd C:\Users\IHCK\GAMEEDU\gamedu
git switch codex/staging-release-readiness
git pull --ff-only origin codex/staging-release-readiness
git status --short

npm run db:print-target
npm run qa:civilization-pilot-smoke
npm run qa:civilization-pilot-readiness
```

ก่อนรัน QA ที่เขียนฐานข้อมูล ต้องตรวจ `DATABASE_URL` ทุกครั้งและใช้ guard ตาม runbook ห้ามชี้ไป Production โดยไม่ตั้งใจ

## เอกสารอ้างอิง

- [แผน 500 ชั่วโมง](./civilization-idle-500-hour-roadmap.md)
- [รายงาน Phase 7 และผล simulation](./civilization-idle-phase-7-pilot-balance-report.md)
- [Pilot runbook และ rollback](./civilization-idle-pilot-runbook.md)
- [แบบบันทึก Pilot ที่ไม่ระบุตัวตน](./civilization-idle-phase-0-pilot-sheet.md)
- [กติกาเกม 5 ยุค](./civilization-idle-five-era-game-design.md)

## ขอบเขตการพักงาน

- เก็บ branch และ Staging profile เดิมไว้ ไม่ cleanup ข้อมูล Civilization
- ไม่เปิด global allowlist `*`
- ไม่เปิด Production flag
- ไม่ restore ฐานข้อมูลเพียงเพราะพักฟีเจอร์
- เมื่อกลับมา ให้เริ่มจากหัวข้อ “สถานะ Deploy ล่าสุด” ก่อนแก้โค้ดใหม่
