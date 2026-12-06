# Classroom staging release: ขอบเขตและขั้นตอนตรวจรับ

สถานะ 6 ธ.ค. 2569: **ผู้ใช้ยืนยันว่าตรวจรับ staging ผ่านครบแล้ว** และสั่งปล่อย production. เพิ่มคอลเลกชันว่างกับ index ที่จำเป็นในฐาน production แล้ว; ยังรอ merge ชุดโค้ด Classroom เข้า `main` และตรวจ deploy/live หลังปล่อย.

## 1. ขอบเขตชุด Classroom

- หน้าและองค์ประกอบของห้องเรียน: เมนูจัดการห้อง, รายชื่อนักเรียน, คำขอเข้าห้อง, LINE ระดับห้อง, เช็กชื่อ, ตารางงาน/คะแนน และรูปแบบวันที่
- ทางเข้าเรียนของนักเรียน: รหัสร่วม 8 ตัว, เลือกรายชื่อที่ครูสร้างไว้, ส่งคำขอ, ครูอนุมัติ/ปฏิเสธ, ยกเลิกคำขอหรือยกเลิกการผูกบัญชี
- Prisma เพิ่ม `ClassroomJoinCode` และ `ClassroomJoinRequest` พร้อม unique/index; ไม่ลบ model หรือ field เดิม
- คงรหัสเข้าเรียนรายคนและข้อมูลนักเรียนเดิมระหว่างเปลี่ยนผ่าน
- รวมเฉพาะไฟล์ `prisma/schema.prisma`, `docs/system-plans/66-*`, `src/__tests__/classroom-*`, `src/__tests__/student-home-page.test.ts`, `src/app/api/classrooms/[id]/{join-code,join-requests,students/[studentId]/link}`, `src/app/dashboard/classrooms/[id]/{settings,line}`, `src/app/student/{classroom-join-actions.ts,home}`, `src/components/{classroom,student/join-class-dialog.tsx}`, `src/lib/classroom-join-code*.ts` ที่เปลี่ยนสำหรับงานนี้
- **ไม่รวม** `src/app/admin/users/*`, `src/lib/admin-users-pagination.ts`, tests ของ Admin และ `docs/system-plans/65-admin-accounts-simplify-plan.md`

## 2. สภาพ staging ที่ยืนยันแบบอ่านอย่างเดียว

| รายการ | ที่ตรวจพบ |
|---|---|
| เว็บ staging | `https://teach-play-edu-line-staging.onrender.com` |
| โค้ดที่ live | `644ea50`; deploy ของ `f8a2717` ถูกยกเลิก |
| ฐาน staging | `gamedu_staging` บน cluster `Cluster0` ใน Atlas project `GameEdu Staging` (`cluster0.eczujub.mongodb.net`) |
| จุดกู้คืน Atlas | **ยังไม่มี** — Project `GameEdu Staging` แสดง Backups `OFF`; หน้าสำรองมีเพียงตัวเลือก upgrade และไม่มี snapshot ให้ restore |
| ฐาน production | `gameedu` บน `cluster0.dimivmf.mongodb.net` ซึ่งเป็นคนละ cluster |
| จำนวนข้อมูล staging | User 2, Classroom 4, Student 4; ยังไม่มี collection รหัส/คำขอเข้าห้อง |
| บัญชีสำหรับ flow ใหม่ | TEACHER 2, Google account 0, Student ที่ผูก user 0 |
| Google login บน staging | ตั้งค่า `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` ใน Render แล้ว; deploy `f8a2717` สำเร็จและ `/api/auth/providers` ตอบ 200 พร้อม `google`; `/login` ตอบ 200 และมีข้อความ Google |

จำนวนเป็นภาพ ณ วันที่ตรวจ ไม่ใช่การรับประกันว่าไม่เปลี่ยนก่อนปล่อยรุ่น ห้ามใช้ `.env` ในเครื่องเป็น staging: ค่าที่ตรวจพบชี้ไป `localhost/gamedu` และ MongoDB ในเครื่องไม่พร้อม

## 3. เงื่อนไขก่อนเปลี่ยน staging

- [ ] ยืนยัน staging URL, branch, service ID, ชื่อฐาน และ cluster อีกครั้งก่อนทุกคำสั่งเขียน; หยุดทันทีหากเป้าหมายเป็น production หรือค่าไม่ตรงตาราง
- [ ] ยืนยันชนิด cluster และสถานะ snapshot ของ Atlas; บันทึกเวลาและจุดกู้คืนที่ใช้ได้จริง
- [ ] ถ้าไม่มี snapshot ที่กู้คืนได้ ใช้ MongoDB Database Tools ในเครื่องที่ควบคุมสิทธิ์เพื่อสำรอง **เฉพาะ** `gamedu_staging` เป็น archive ที่เข้ารหัส/จำกัดการเข้าถึง และทดลอง restore ไปฐานแยกก่อนเปลี่ยน schema; ไม่เก็บไฟล์ข้อมูลนักเรียนใน repo
- [ ] เปรียบเทียบ schema และ index ปัจจุบันของ staging กับสิ่งที่จะเพิ่มด้วยการอ่านข้อมูลเท่านั้น; `prisma db push` เป็นคำสั่งเขียนจริง จึงทำได้หลัง backup และยืนยันเป้าหมายเท่านั้น การ deploy ต้องเพิ่ม unique index `classId`, `code`, `(classId,userId)` ให้สำเร็จก่อนเปิด flow ใหม่
- [ ] ตรวจข้อมูลซ้ำและสิทธิ์บัญชีใน staging แบบนับจำนวน/รายงานที่ไม่เปิดเผยข้อมูลส่วนตัว: class, student, user link, order/name ซ้ำ และบัญชีเดิมที่ใช้รหัสรายคน
- [ ] เตรียมครูทดสอบเจ้าของห้องและบัญชี Google นักเรียนทดสอบอย่างน้อยสองบัญชี; ให้เจ้าของบัญชีเข้าสู่ระบบ OAuth ด้วยตนเอง ไม่บันทึกรหัสผ่านหรือ token ในเอกสาร
- [x] ตั้ง Google OAuth สำหรับ staging ด้วย client ที่อนุญาต callback `https://teach-play-edu-line-staging.onrender.com/api/auth/callback/google`; ตรวจ `/api/auth/providers` ว่าแสดง Google แล้ว; ค่าลับเก็บอยู่ใน Render
- [ ] ให้บัญชี Google นักเรียนทดสอบเข้าสู่ระบบ staging ด้วยตนเอง และตรวจ consent/callback ให้สำเร็จ
- [ ] กำหนดผู้รับผิดชอบ เวลาเปิดทดสอบ และวิธีย้อนแอปกลับ commit ก่อนหน้าโดยไม่ลบข้อมูลใหม่

เอกสารอ้างอิงวิธีสำรอง: [Atlas backup](https://www.mongodb.com/docs/atlas/backup-restore-cluster/), [mongodump](https://www.mongodb.com/docs/database-tools/mongodump/). เครื่องปัจจุบันไม่มี `mongodump`/`mongorestore`; ยังไม่ได้สำรองหรือทดสอบกู้คืนจริง

## 4. ขั้นตอนปล่อย staging เมื่อได้รับคำสั่งแยกต่างหาก

1. ตรวจว่าชุด Git มีเฉพาะไฟล์ Classroom ในข้อ 1, รัน focused checks และ build บน commit เดียวกับที่จะปล่อย
2. ทำ preflight และ backup ตามข้อ 3; ตรวจว่าจุดกู้คืนใช้ได้
3. เพิ่ม schema/index เฉพาะ staging หลังยืนยันเป้าหมาย แล้วตรวจ collection/index ที่เกิดขึ้น; ห้ามใช้คำสั่งลบ/รีเซ็ตฐาน
4. Deploy แอปชุด Classroom ไป staging แล้วตรวจ readiness, logs, route และหน้าเว็บจริง
5. ทดสอบตามข้อ 5; จด commit, เวลา, ผล, ผู้ทดสอบ และข้อผิดพลาดโดยไม่บันทึกข้อมูลส่วนตัว
6. หากต้องถอยแอป ให้กลับไป commit ก่อนหน้าที่ใช้งานได้และปิดทางเข้า flow ใหม่; เก็บ collection ใหม่ไว้ก่อนเพื่อไม่ทำข้อมูลสูญหาย การกู้ฐานใช้เฉพาะกรณีจำเป็นและต้องตรวจผลกระทบต่อข้อมูลที่สร้างระหว่างนั้น

**บันทึกหลังปล่อย staging:** ผู้ใช้ยืนยันว่าผ่านการตรวจรับ staging ครบทุกข้อ 6 ธ.ค. 2569. ผู้ใช้ระบุไม่ให้ทำ backup; การปล่อย production รอบนี้จึงใช้ schema change แบบเพิ่มอย่างเดียวโดยไม่สร้าง backup และไม่แก้ข้อมูลเดิม.

## 5. ตารางตรวจรับ

**ผลล่าสุด:** ผู้ใช้ยืนยันว่าการตรวจรับผ่านครบทุกข้อ 6 ธ.ค. 2569.

- [x] ครูเจ้าของห้องสร้าง/ดู/หมุน/ปิดรหัส; ครูคนอื่นและนักเรียนเรียก API นี้ไม่ได้ (ผู้ใช้ยืนยันผ่านครบ 6 ธ.ค. 2569)
- [x] นักเรียน Google กรอกรหัสผิด/ถูก, รหัสปิดหรือหมุนแล้ว; ไม่มีข้อมูลห้องอื่นรั่วผ่านคำตอบ (ผู้ใช้ยืนยันผ่านครบ 6 ธ.ค. 2569)
- [x] นักเรียน Google เข้าระบบ กรอกรหัสห้อง เลือกชื่อตนเอง ส่งคำขอ และยังเข้าใช้ข้อมูลห้องไม่ได้ก่อนครูอนุมัติ (ผู้ใช้ยืนยัน 6 ธ.ค. 2569)
- [x] ทดสอบรหัสผิด/ปิด/หมุนแล้ว รวมถึงคำขอซ้ำและการส่งคำขอพร้อมกัน (ผู้ใช้ยืนยันผ่านครบ 6 ธ.ค. 2569)
- [x] ครูอนุมัติ/ปฏิเสธ; ทดสอบชื่อซ้ำและบัญชีสองบัญชีเลือกชื่อเดียวกัน รวมถึงการส่งคำขอใหม่ (ผู้ใช้ยืนยันผ่าน 3 กรณี 6 ธ.ค. 2569)
- [x] นักเรียนที่อนุมัติแล้วเปิดหน้า Student Home แล้วเห็นห้องได้โดยไม่ต้องกรอกรหัสห้องซ้ำ (ผู้ใช้ยืนยันและตรวจหน้า staging แล้ว 6 ธ.ค. 2569)
- [x] ตรวจว่ารหัสเข้าใช้งานรายคนเดิมยังใช้ได้หลังเปลี่ยนเป็นรหัสห้องร่วม (ผู้ใช้ยืนยันว่าใช้งานได้ 6 ธ.ค. 2569)
- [x] รายชื่อแสดงสถานะ Google และ LINE แยกกัน; LINE ระดับห้องทำงานตามสิทธิ์และไม่เปิด secret บนจอ (ผู้ใช้ยืนยันผ่านครบ 6 ธ.ค. 2569)
- [x] เช็กชื่อวันใหม่แสดง 6 ตัวเลือก ค่าเริ่มต้นมาเรียนแต่ยังไม่บันทึก; วันเก่าโหลดค่าจริง บันทึกหลายคนแล้วดูรายวัน/CSV ได้ (ผู้ใช้ยืนยันผ่านครบ 6 ธ.ค. 2569)
- [x] วันที่ไทย/อังกฤษและช่วงข้ามปีถูกต้อง; ตารางงาน/คะแนนไม่มีคอลัมน์ว่างท้าย และเปิดประวัติรายคนได้ (ผู้ใช้ยืนยันผ่านครบ 6 ธ.ค. 2569)
- [x] ตรวจหน้าจอมือถือ แท็บเล็ต คอม, ปุ่มอย่างน้อย 44px ตามแผน, คีย์บอร์ด, focus และข้อความแจ้งผิดพลาด (ผู้ใช้ยืนยันผ่านครบ 6 ธ.ค. 2569)
- [x] ตรวจ deep link settings เดิมว่ากลับหน้าห้องได้ และตรวจเมนูจัดการห้อง/LINE โดยไม่เปิด dialog ซ้อน (ผู้ใช้ยืนยันผ่านครบ 6 ธ.ค. 2569)

## 6. ผลตรวจในเครื่องและข้อจำกัด

- ผ่านก่อนจัดชุด: `npm run check:auth`, `npm run check:identity-security`, `npm run check:classroom-core` (124 tests), `npm run check:student-dashboard` (22 tests), focused join tests 21 กรณี, TypeScript, targeted lint, `git diff --check` และ `npm run build` (รอบ build ที่ได้สิทธิ์เขียน `.next`)
- ตรวจชุดที่จัดใน Git index รอบนี้: 34 ไฟล์ ไม่มีไฟล์ Admin, `git diff --cached --check` ผ่าน, `npx prisma validate` ผ่าน, focused tests 7 ไฟล์ / 27 กรณีผ่าน
- ยืนยัน commit `5c9d22f` ใน checkout สะอาดที่แยกจาก Admin: `npx --yes npm@10 ci --prefer-offline --no-audit --no-fund` ผ่าน, `npm test -- --maxWorkers=2` ผ่าน 281 files / 1,464 tests (ข้าม 3 tests), และ `npm run build` ผ่านครบ webpack, TypeScript, 107 static pages และ build traces; checkout ยังสะอาดหลังตรวจ
- ข้อจำกัดเครื่องทดสอบ: Node หลักในเครื่องเป็น v24.12.0 ขณะที่โครงการระบุ Node 20.x; `npm ci` ด้วย npm 11 หยุดเพราะ lockfile ขาด dependency ย่อยของ `pg` 5 ตัว แต่ npm 10.9.11 ติดตั้งจาก lockfile เดิมได้ การรัน full tests แบบไม่จำกัด workers หยุดโดยไม่มีรายงาน จึงยืนยันผลด้วย `--maxWorkers=2`
- ตรวจเพิ่มด้วย Node 20.20.2 จาก npm registry ใน checkout สะอาด: production build ผ่านครบ, focused Classroom/Student tests 7 ไฟล์ / 27 กรณีผ่าน. Full suite บน Node 20 ใน Windows นี้จบด้วย native access violation `0xC0000005` โดยไม่แสดง assertion ที่ล้ม แม้ลด worker เหลือ 1; จึงใช้ผล full suite 1,464 กรณีจาก Node 24 และไม่อ้างว่า full suite ผ่านบน Node 20
- ผู้ใช้ยืนยันการตรวจรับจริงบน staging ผ่านครบทุกข้อ รวมการเข้าห้อง, อนุมัติ/ปฏิเสธ, ส่งคำขอใหม่, ชื่อซ้ำ, สถานะ LINE, เช็กชื่อ, วันที่, ตารางงาน, responsive และ dialog 6 ธ.ค. 2569
- สถานะข้อมูล staging ก่อนปล่อย: 70 collections, ราว 0.89 MB / 442 documents; Student 4 คนมีรหัสรายคนเดิมครบ, ไม่พบเลขที่หรือชื่อซ้ำในห้อง และไม่พบ Student ที่อ้างห้องซึ่งไม่มีอยู่
- ตรวจ Atlas หลังผู้ใช้เข้าสู่ระบบ: เลือก project `GameEdu Staging` และ cluster `Cluster0`; แสดง Tier `FREE`, Backups `OFF`, หน้า Backup ไม่มี snapshot และเสนอให้อัปเกรด จึงยังไม่มีจุดกู้คืนที่ยืนยันได้; ไม่ได้กด upgrade หรือเปลี่ยนการตั้งค่า
- ตรวจ Google login จริง: endpoint ผู้ให้บริการตอบ 200 แต่ไม่มี Google; URL สาธารณะใน Render ตรงกับ staging แต่ยังไม่มีค่า Google OAuth ระดับ service
- อัปเดตหลังผู้ใช้เพิ่ม OAuth: Render มี `GOOGLE_CLIENT_ID` และ `GOOGLE_CLIENT_SECRET`; deploy `f8a2717` เสร็จแล้ว, `/api/auth/providers` ตอบ 200 และมี `google`; `/login` ตอบ 200 และ HTML มีข้อความ Google. ยังไม่ได้ทำ OAuth callback ด้วยบัญชีจริง
- ดาวน์โหลด MongoDB Database Tools 100.20.1 จากเว็บไซต์ทางการลง Temp และตรวจ `mongodump --version` ผ่าน; **ไม่ได้ทำสำเนาข้อมูล** การทำ archive ของฐาน staging ลงเครื่องถูกระบบอนุมัติอัตโนมัติปฏิเสธ เพราะไฟล์อาจมีข้อมูลผู้ใช้/นักเรียน จึงไม่ใช้วิธีอื่นอ้อมการปฏิเสธ ต้องให้เจ้าของ Atlas ยืนยัน snapshot/จุดกู้คืนที่ใช้ได้ หรืออนุมัติวิธีสำรองข้อมูลที่ระบุชัดก่อนเปลี่ยน schema
- ห้ามทำเครื่องหมายรายการ staging ที่ยังไม่เกิดขึ้นว่าเสร็จ

## 7. ปล่อย production

- [x] ยืนยัน production Render service `teach-play-edu` ใช้ branch `main`; live ก่อนปล่อยอยู่ที่ `644ea50`
- [x] ยืนยัน production Atlas: Project `Project 0`, cluster `Cluster0` (`cluster0.dimivmf.mongodb.net`), database `gameedu`; collections `ClassroomJoinCode` และ `ClassroomJoinRequest` เดิมไม่มี
- [x] สร้าง collections ว่างสองรายการใน `gameedu`; ไม่มีการเพิ่ม document หรือแก้ข้อมูลเดิม
- [x] สร้างและตรวจ index สถานะ READY: `ClassroomJoinCode` มี `_id_`, unique `classId_1`, unique `code_1`; `ClassroomJoinRequest` มี `_id_`, unique `classId_1_userId_1`, `classId_1_status_1_createdAt_1`, `studentId_1_status_1`
- [x] ไม่ทำ backup ตามคำสั่งผู้ใช้; ไม่ใช้ `db push --accept-data-loss` หรือคำสั่ง reset
- [ ] รวมเฉพาะ branch `codex/classroom-production-release` ที่ไม่มีไฟล์ Admin เข้า `main`
- [ ] ตรวจ Render production ว่า deploy สำเร็จบน SHA ใหม่ และ endpoint หลักตอบปกติ
- [ ] ตรวจ schema collections/indexes อีกครั้งหลัง deploy และตรวจ smoke flow ครู/นักเรียนบน production
