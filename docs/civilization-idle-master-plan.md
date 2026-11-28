# Civilization Idle: Unified Master Plan and Handoff

อัปเดตล่าสุด: 28 พฤศจิกายน 2026

สถานะ: รวมแผนงานที่เหลือทั้งหมดไว้ในไฟล์นี้; พักการพัฒนาหลักชั่วคราวเพื่อไปทำระบบอื่น, Staging Pilot ยังเปิดเฉพาะห้องที่อนุญาต และ Production ต้องปิดต่อไป

ไฟล์นี้เป็นจุดเริ่มต้นหลักเมื่อกลับมาทำ Civilization Idle ต่อ เอกสารรายละเอียดอื่นยังใช้เป็น catalog/spec อ้างอิง แต่ลำดับงาน สถานะ และเกณฑ์ผ่านให้ยึดไฟล์นี้เป็นหลัก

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

## แผนรวมทั้งหมด

| ลำดับ | งาน | สถานะ | ผลลัพธ์ที่ต้องได้ |
| --- | --- | --- | --- |
| Phase 7A | ปิดงาน Deploy และ Manual Staging QA | กำลังดำเนินการ | commit ล่าสุด Live, health ผ่าน, Pilot 200, Control 404 และไม่มี error ใหม่ |
| Phase 7B | Pilot จริงและปรับสมดุล 500 ชั่วโมง | ยังไม่เสร็จ | ไม่มี softlock, รอบแรกค่ากลาง 400-600 ชั่วโมง และรางวัล Prestige แข่งขันกันได้ |
| Phase 8A | ออกแบบระบบตัวละครและแต้มเมืองฉบับพร้อม implement | มี catalog แล้ว | schema, ledger, command, migration, ราคา และนโยบายห้องเรียนได้รับการยืนยัน |
| Phase 8B | ตัวละคร Pilot ยุคหิน/สำริด 8 ตัว | ยังไม่ทำ | ซื้อ, อัปเกรด Lv1-5, แต่งตั้ง 1 ตัว และโบนัสทำงานแบบ deterministic |
| Phase 8C | ขยายตัวละครครบ 5 ยุค 20 ตัว | ยังไม่ทำ | ยุคละ 4 ตัว, หลายแนวเล่น, ไม่มีตัวเดียวดีที่สุดทุกสถานการณ์ |
| Phase 9 | Gameplay polish และความสนุกระยะยาว | ต้อง audit ของเดิมก่อน | เป้าหมายชัด, feedback ตรง engine, เมืองมีชีวิต และไม่มีช่วงรอที่ไร้การตัดสินใจ |
| Phase 10 | Production readiness และ rollout | ยังไม่อนุมัติ | regression, rollback, privacy, monitoring และ owner sign-off ครบ |

ห้ามเริ่ม Phase 8 ด้วยการเขียนโค้ดแต้มทันที ต้องปิด Phase 7A และอนุมัติกติกา ledger ก่อน ส่วน Phase 8 สามารถพัฒนาบน branch แยกได้ระหว่างเก็บข้อมูล pacing แต่ห้ามเปิดให้ Pilot จริงจนตรวจผลกระทบต่อ Phase 7 แล้ว

## สถานะ Deploy ล่าสุด

Commit `c25136c` ถูก push ไปที่ `origin/codex/staging-release-readiness` แล้ว และ Render เริ่ม Auto-Deploy จาก commit ถูกต้องเมื่อวันที่ 28 พฤศจิกายน 2026 เวลา 21:37 น. โดยเห็นสถานะ `Building` ก่อนหยุดติดตามผ่านเบราว์เซอร์

สิ่งที่ยังไม่ได้ยืนยัน:

- Deploy `c25136c` เปลี่ยนเป็น `Live` สำเร็จหรือไม่
- `/api/ready` ตอบ `200` หลัง deploy หรือไม่
- หน้า Pilot แสดงแถบเงื่อนไขเพิ่มประชากรบน Staging จริงหรือไม่
- Render logs หลังเริ่มระบบไม่มี error ใหม่หรือไม่

## Phase 7: ปิด Staging Pilot และ Balance Gate

### Phase 7A.1 ปิดงาน Deploy ล่าสุด

1. เปิด Render service แล้วตรวจ deploy ของ commit `c25136c`
2. ถ้า `Live` ให้ตรวจ `https://teach-play-edu-line-staging.onrender.com/api/ready`
3. ตรวจ Render logs ตั้งแต่ build จน server พร้อมรับ traffic
4. ห้ามกด Manual Deploy ซ้ำถ้า Auto-Deploy เดิมยังทำงานอยู่

### Phase 7A.2 Manual Pilot/Control QA

1. เข้า Pilot Student และเปิด Civilization Idle
2. เปิดแท็บคนงาน ตรวจแถบเงื่อนไขเพิ่มประชากร
3. ทำให้อาหารผลิตต่ำกว่าเกณฑ์และตรวจข้อความหยุดเติบโต
4. เพิ่มคนหาอาหารให้ผลผลิตถึงเกณฑ์ แล้วตรวจว่าประชากรเพิ่มหลังรอบ 8 วินาที
5. รีโหลดหน้าและตรวจว่า state/revision ยังคงถูกต้อง
6. เข้า Control Student และยืนยันว่าหน้าเกมกับ state API ยังตอบ `404`
7. ตรวจ Render logs ว่าไม่มี error, command ซ้ำ หรือ revision conflict ผิดปกติ

### Phase 7B.1 เก็บข้อมูล Pilot

- บันทึกเวลาไปถึง milestone แยกแต่ละยุค โดยไม่เก็บชื่อหรือ Student ID ในเอกสาร Pilot
- บันทึก active minutes, wall-clock hours, จำนวนครั้งที่กลับมา และจุดที่ไม่มีทางเลือกใหม่
- แยกปัญหาเป็น `balance`, `UX`, `data integrity` และ `access control`
- ตรวจว่าไม่มี softlock และไม่มีช่วงที่กลับมา 3 ครั้งแล้วยังไม่มีการตัดสินใจหรือปลดล็อกใหม่
- เป้าหมายรอบแรก: ค่ากลาง 400-600 ชั่วโมงตามปฏิทิน และ active time 12-25 ชั่วโมง
- ตรวจว่ารางวัล Prestige ทั้ง 4 แบบมีอัตราเลือกแข่งขันกัน ไม่มีตัวเลือกเดียวเด่นทุกเส้นทาง

### Phase 7B.2 Balance Review

ปรับค่าจากหลักฐาน Pilot เท่านั้น:

- ถ้าช้าเพราะมีแต่การรอ ให้เพิ่ม feedback, ทางเลือก หรือ automation ก่อนเพิ่ม/ลดราคา
- ถ้าเร็วเพราะ exploit ให้แก้สูตร, cap หรือ prerequisite โดยไม่เพิ่ม timer บังคับ
- รัน scripted balance simulation ทั้ง 4 กลยุทธ์ใหม่ทุกครั้งที่แก้สูตร
- รัน focused tests, TypeScript, lint, architecture guard และ production build ก่อน deploy รอบใหม่
- ทำ backup Staging ก่อนเปลี่ยน schema หรือ migration ทุกครั้ง

### เกณฑ์ผ่าน Phase 7

- Deploy และ health ผ่าน
- Pilot/Control access isolation ผ่าน
- ไม่มี command replay, revision conflict หรือ save corruption ผิดปกติ
- ไม่มี softlock และผู้เล่นอธิบายคอขวดหลักได้
- มีข้อมูล pacing เพียงพอสำหรับตัดสิน ไม่ใช้ผล simulation อย่างเดียว
- รางวัล Prestige ทั้ง 4 แบบไม่มีตัวเลือกหนึ่งครองทุกกลยุทธ์

## Phase 8: City Leaders และแต้มพิเศษเมือง

### เป้าหมายระบบ

- ตัวละครหลักประจำเมืองทั้งหมด 20 ตัว แบ่งยุคละ 4 ตัว
- ซื้อครั้งแรกเป็น Lv1 และอัปเกรดได้ถึง Lv5
- แต่งตั้งทำงานได้ครั้งละ 1 ตัว สลับแล้วไม่คำนวณผลย้อนหลัง
- ownership, level และแต้มคงอยู่หลัง Prestige
- ตัวละครเป็น sidegrade เพื่อสร้างรูปแบบการเล่น ไม่เป็นเงื่อนไขผ่านยุค
- ผู้เล่นที่ไม่มีตัวละครต้องเล่นจบทุกยุคได้

### เศรษฐกิจแต้มพิเศษเมือง

- ใช้กระเป๋า `City Points` แยกจากคะแนนวิชาการ, `behaviorPoints` และ Gold
- งานที่ครูเปิดสิทธิ์และผ่านเกณฑ์ที่ประกาศให้ `+3` แต้มต่อผู้เรียนต่อแหล่งรางวัลหนึ่งครั้ง ค่า `+3` ยังเป็นสมมติฐานสำหรับ Pilot
- งานส่งซ้ำหรือแก้ไขต้องไม่จ่ายซ้ำ ใช้ unique source key และ idempotency
- ครูควบคุมเปิด/ปิดและเพดานแต้มต่อช่วงเรียน โดยต้องแสดงกติกาก่อนนักเรียนทำงาน
- การซื้อไม่หักคะแนนวิชาการและไม่เปลี่ยนผลการเรียน
- การเพิกถอนต้องสร้าง reversal ledger ห้ามลบประวัติหรือทำยอดติดลบเงียบ ๆ
- การย้ายห้องต้องไม่คูณรางวัลจากงานเดิม

ราคาเริ่มต้นตาม catalog:

| รายการ | ราคา City Points |
| --- | ---: |
| ซื้อ Lv1 ยุคหิน | 4 |
| ซื้อ Lv1 ยุคสำริด | 6 |
| ซื้อ Lv1 ยุคอุตสาหกรรม | 8 |
| ซื้อ Lv1 ยุคข้อมูลข่าวสาร | 10 |
| ซื้อ Lv1 ยุคอวกาศ | 12 |
| อัปเกรด Lv1 -> Lv2 | 2 |
| อัปเกรด Lv2 -> Lv3 | 3 |
| อัปเกรด Lv3 -> Lv4 | 4 |
| อัปเกรด Lv4 -> Lv5 | 5 |

ราคาทั้งหมดต้องผ่าน affordability test จากจำนวนงานจริงของห้องก่อนเปิดใช้

### Phase 8A: Contract, Schema และ Ledger

1. Audit flow งาน/คะแนนจริง ห้ามอ่าน `submission.score` ดิบ โดยเฉพาะงาน checklist/bitmask
2. นิยาม event ที่ถือว่าได้รับรางวัล, การแก้งาน, การลบงาน, reversal, ย้ายห้อง และเพดานรายช่วง
3. ออกแบบกระเป๋า ownership/level/appointed leader และ append-only ledger ที่อ้าง source ได้
4. เพิ่ม unique indexes, transaction boundary, command receipt และ idempotency key
5. เพิ่ม snapshot/content version และ migration ที่รักษาเมืองและ Prestige เดิม
6. เขียน permission matrix สำหรับครู, นักเรียน และผู้ดูแล
7. ทำ threat/fairness review ไม่ให้ปลอมคำสั่ง, รับซ้ำ, ยอดติดลบ หรือห้องงานน้อยเสียเปรียบจนเล่นไม่ได้

เกณฑ์ผ่าน:

- สเปกข้อมูลและกติกาห้องเรียนได้รับการอนุมัติก่อนแก้ Prisma
- replay, retry, สองแท็บ, reversal และย้ายห้องมีผลลัพธ์แน่นอน
- แต้มและระดับเปลี่ยน atomically และ audit ย้อนกลับได้
- ไม่มีการเปลี่ยนคะแนนวิชาการ, Gold หรือผลการเรียน

### Phase 8B: Pilot 8 ตัวแรก

เริ่มเฉพาะตัวละครยุคหิน 4 ตัวและยุคสำริด 4 ตัวจาก [catalog ตัวละคร](./civilization-idle-city-leaders-catalog.md)

1. เพิ่ม deterministic leader modifiers ใน engine โดยใช้ helper สูตรเดียวกับ UI
2. รองรับซื้อ Lv1, อัปเกรดทีละระดับ, แต่งตั้ง, สลับ และยกเลิกแต่งตั้ง
3. ทำ roster เปรียบเทียบต้นทุนและค่าก่อน/หลัง พร้อมบอกโบนัสที่ยังไม่ทำงานเพราะยังไม่ถึงยุค
4. แสดง balance, ledger ล่าสุด, ราคาอัปเกรดถัดไป และเหตุผลเมื่อซื้อไม่ได้
5. เพิ่มภาษาไทย/อังกฤษ, keyboard access และ responsive QA ที่ 390px
6. ทดสอบสลับตัวเมื่อคลังลด cap โดยเก็บทรัพยากรส่วนเกินไว้แต่หยุดผลิตเพิ่ม ห้ามลบทรัพยากรเงียบ ๆ
7. จำลอง 4 กลยุทธ์ในสถานะไม่มีตัวละคร, Lv1 และ Lv5 ทั้งรอบแรกและหลัง Prestige

เกณฑ์ผ่าน:

- โบนัส engine และตัวเลข UI ตรงกันทุกระดับ
- ไม่มี input/output ฟรี, negative resource หรือ cap exploit
- เกมจบได้โดยไม่มีตัวละคร
- ไม่มีตัวใดดีที่สุดทุกสถานการณ์
- Staging Pilot เข้าใจเหตุผลที่เลือกตัวละครและหาแต้มได้ในเวลาที่เป็นธรรม

### Phase 8C: ขยายครบ 20 ตัว

1. เพิ่มยุคอุตสาหกรรม 4 ตัวหลังระบบพลังงาน/โรงงานผ่าน regression
2. เพิ่มยุคข้อมูลข่าวสาร 4 ตัวหลัง automation/data modifiers มีสูตรกลาง
3. เพิ่มยุคอวกาศ 4 ตัวหลังตรวจ project speed/cost และ critical path
4. ทดสอบการซ้อนกับนโยบายเมือง, mastery, repeatable upgrade และ Prestige rewards
5. เพิ่ม simulation matrix ครบ 20 ตัว x Lv1/Lv5 x 4 กลยุทธ์ โดยใช้ sampling ที่ยังจับ outlier ได้
6. ปรับราคาและโบนัสจาก Pilot โดยไม่ทำให้ผู้เรียนถูกบังคับทำงานเพื่อผ่านเกม

เกณฑ์ผ่าน:

- ตัวละครครบยุคละ 4 ตัวและมีบทบาทต่างกันจริง
- ทุก modifier มี cap และ migration รองรับ
- รอบแรกยังอยู่ในช่วงเป้าหมาย และรอบหลัง Prestige เร็วขึ้นอย่างควบคุมได้
- classroom fairness และ privacy review ผ่าน

## Phase 9: Gameplay Polish และความสนุก

ก่อน implement ให้ audit ของที่มีอยู่ก่อน เพราะบางส่วน เช่น net rate, milestone, นโยบายเมือง, hero art และเหตุผลหยุดเติบโต มีในเกมแล้ว ห้ามสร้างระบบซ้ำ

### Phase 9A: ความชัดเจน

- ตรวจ gross, consumption, net, ETA เต็ม/หมด และเหตุผลหยุดของทุก resource/converter
- แสดงต้นทุนและผลก่อน/หลังของอาคาร, โรงงาน, วิจัย และตัวละคร
- เพิ่มทางลัดไปแท็บที่แก้คอขวดได้ โดยไม่เล่นเกมแทนผู้เล่น
- ทำ offline summary ให้บอกว่าได้อะไร, หยุดเพราะอะไร และควรตัดสินใจอะไรต่อ

### Phase 9B: เป้าหมายและเส้นทางเล่น

- Audit guided goals/milestones ครบทั้ง 5 ยุคและเติมเฉพาะช่องว่าง
- แต่ละเป้าหมายต้องมี prerequisite, progress และประโยชน์ที่ตรวจจาก state ได้
- เป้าหมายไม่แจกทรัพยากรจนเปลี่ยน balance และไม่ใช้ภาษาตัดสินความเก่งของนักเรียน
- ตรวจว่าทุกยุคมีการตัดสินใจที่มีความหมายภายใน 1-3 นาทีเมื่อกลับเข้าเกม

### Phase 9C: ทางเลือกและบรรยากาศ

- ตรวจนโยบายเมืองว่ามีอย่างน้อยสองทางเลือกที่แข่งขันกันได้และแสดงผลสุทธิก่อนยืนยัน
- เพิ่มเหตุการณ์เมืองสั้นที่ผูกกับ milestone จริง ไม่มี RNG ลงโทษหนัก
- เพิ่มภาพเมืองเปลี่ยนตามความก้าวหน้าที่สำคัญ โดยมี asset fallback และไม่ทำให้มือถือช้า
- หลีกเลี่ยง daily streak, FOMO, PvP, leaderboard, loot box, โฆษณา และการซื้อความเร็ว

เกณฑ์ผ่าน Phase 9:

- ผู้ทดสอบอย่างน้อย 80% บอกเป้าหมายถัดไปและเหตุผลที่ระบบหยุดได้
- ไม่มีช่วงกลับมา 3 session ติดกันโดยไม่มีทางเลือกหรือการปลดล็อกใหม่
- มือถือไม่มี overflow, asset มี fallback และ event ไม่ทำลายความคืบหน้า
- telemetry เก็บเฉพาะข้อมูลกลุ่มที่อนุมัติ ไม่เก็บชื่อหรือ Student ID ในรายงาน

## Phase 10: Production Readiness และ Rollout

เปิด Production ได้เมื่อครบทั้งหมด:

เปิด Production ได้เมื่อครบทั้งหมด:

- Staging Pilot ไม่มี softlock หรือ data corruption
- Pacing มีข้อมูลเพียงพอและค่ากลางอยู่ในช่วงเป้าหมาย
- Permanent reward balance ผ่าน review
- Regression งานห้องเรียน, คะแนน, เช็กชื่อ, LINE และ Host/Play ผ่าน
- Rollback ด้วย feature flag ผ่านโดยไม่ลบ profile เดิม
- Owner อนุมัติ rollout อย่างชัดเจน

ลำดับ rollout:

1. อัปเดต backup และ restore rehearsal จาก schema/content ล่าสุด
2. Dark deploy โดยปิด feature flag
3. รัน health, architecture, database, security และ regression suite
4. เปิดเฉพาะห้องภายในหรือ cohort ขนาดเล็ก
5. ติดตาม error rate, latency, command rejection, save migration และ support feedback
6. ขยายห้องแบบเป็นขั้นเมื่อ exit criteria ผ่าน
7. Rollback ด้วยการปิด flag โดยเก็บ profile/ledger/run history ไว้ ห้าม cleanup เพื่อแก้ incident

## ลำดับเริ่มงานเมื่อกลับมา

1. ตรวจ deploy `c25136c` และปิด Phase 7A
2. เริ่มเก็บ Phase 7B Pilot ต่อโดยไม่เปิด Production
3. ระหว่างรอข้อมูล Pilot ให้ทำเฉพาะ Phase 8A design/contract บน branch ใหม่
4. หลังอนุมัติ ledger จึงเริ่ม Phase 8B ตัวละคร 8 ตัวแรก
5. ใช้ผล Pilot ตัดสินว่าจะปรับ balance ก่อน หรือขยาย Phase 8C
6. Audit ช่องว่าง Phase 9 หลังตัวละครนิ่ง
7. ทำ Phase 10 เมื่อ Phase 7-9 ผ่านเกณฑ์ทั้งหมด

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
- [ตัวละคร 20 ตัว ราคา ระดับ และโบนัส](./civilization-idle-city-leaders-catalog.md)
- [แผนปรับความสนุกและ UX](./civilization-idle-fun-development-plan.md)

## ขอบเขตการพักงาน

- เก็บ branch และ Staging profile เดิมไว้ ไม่ cleanup ข้อมูล Civilization
- ไม่เปิด global allowlist `*`
- ไม่เปิด Production flag
- ไม่ restore ฐานข้อมูลเพียงเพราะพักฟีเจอร์
- เมื่อกลับมา ให้เริ่มจากหัวข้อ “สถานะ Deploy ล่าสุด” ก่อนแก้โค้ดใหม่
