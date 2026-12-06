# Checklist ทดสอบสมุดคะแนน Google Sheets ด้วยบัญชี Google จริง

> ให้ทดสอบด้วยห้องเรียนและข้อมูลจำลองในสภาพแวดล้อมที่ไม่ใช่ production ก่อนเสมอ ห้ามใช้คะแนนจริงของนักเรียนในรอบทดสอบแรก

## 1. เตรียมระบบ

- [ ] เปิด Google Sheets API และ Google Drive API ใน Google Cloud Project
- [ ] ตั้ง OAuth consent screen และ redirect URI ให้ตรงกับ environment ที่ทดสอบ
- [ ] ตั้ง Sheets OAuth Client ID/Secret เป็น `GOOGLE_SHEETS_CLIENT_ID`/`GOOGLE_SHEETS_CLIENT_SECRET`; เก็บ `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` หรือ `AUTH_GOOGLE_ID`/`AUTH_GOOGLE_SECRET` ไว้สำหรับ Google sign-in และใช้เป็น fallback เฉพาะตอนย้ายระบบ
- [ ] ตั้ง signing/encryption secret เป็น `AUTH_SECRET` หรือ `NEXTAUTH_SECRET`, URL เป็น `NEXT_PUBLIC_APP_URL` หรือ `NEXTAUTH_URL` และตั้ง `GOOGLE_SHEETS_MAINTENANCE_SECRET`
- [ ] Dark deploy โดยตั้ง `GOOGLE_SHEETS_GRADEBOOK_ENABLED=false` และ `GOOGLE_SHEETS_PILOT_CLASSROOM_IDS` ว่าง ตรวจว่าปุ่มเชื่อมและ API ที่เขียนข้อมูลยังปิด; endpoint ตรวจสถานะต้องบอกว่า feature ถูกปิดโดยไม่คืนข้อมูล connection
- [ ] เปิด pilot ด้วย `GOOGLE_SHEETS_GRADEBOOK_ENABLED=true` และ Classroom ObjectId ทดสอบเพียงห้องเดียว ห้ามใช้ `*` ในรอบแรก
- [ ] รัน `npm run check:google-sheets-pilot -- --classroom-id=<ObjectId>` ด้วย environment ของ pilot เพื่อตรวจห้องเป้าหมาย โดยไม่บันทึกค่า secret ในหลักฐาน
- [ ] ใช้ schema ฐานข้อมูลรุ่นล่าสุด และตรวจว่า Prisma Client generate สำเร็จ
- [ ] เตรียมบัญชีครูทดสอบ ห้องเรียน นักเรียน งานชนิดคะแนน และค่าปีการศึกษา/ภาคเรียน

Redirect URI ของ Google Sheets OAuth ต้องเป็น `<APP_ORIGIN>/api/integrations/google-sheets/callback` โดย `<APP_ORIGIN>` ต้องตรงกับ environment:

- Local: `http://localhost:3000/api/integrations/google-sheets/callback`
- Staging: `https://teach-play-edu-line-staging.onrender.com/api/integrations/google-sheets/callback`
- Production: `https://www.teachplayedu.com/api/integrations/google-sheets/callback`

Google sign-in ใช้ callback แยกต่างหาก: `<APP_ORIGIN>/api/auth/callback/google` (ให้แทน `<APP_ORIGIN>` ด้วย origin ของ Local, Staging หรือ Production ที่กำลังตั้งค่า)

## 2. เชื่อมบัญชี Google ของครู

- [ ] ครูเชื่อม Gmail สำเร็จและกลับมายังหน้าชั้นเรียนเดิม
- [ ] ตรวจ consent ว่าขอสิทธิ์เท่าที่จำเป็น และการยกเลิก consent แสดงข้อผิดพลาดที่เข้าใจได้
- [ ] เชื่อมซ้ำ/refresh token ได้โดยไม่สร้าง connection ซ้ำ
- [ ] Disconnect แล้ว token ใช้งานต่อไม่ได้ แต่ประวัติคะแนนเดิมยังอยู่
- [ ] Reconnect ด้วยบัญชีเดิมสำเร็จ และทดสอบนโยบายเมื่อเลือกคนละบัญชี

## 3. สร้างและเลือกสมุดคะแนน

- [ ] สร้าง Spreadsheet ใหม่จากระบบได้ ชื่อและลิงก์ถูกต้อง
- [ ] เลือก Spreadsheet ที่ระบบสร้างหรือได้รับสิทธิ์ผ่าน `drive.file` ได้
- [ ] ไม่สามารถมองเห็นหรือแก้ไฟล์อื่นใน Drive ที่แอปไม่ได้สร้าง/ไม่ได้รับสิทธิ์
- [ ] Export สร้างแท็บมาตรฐานและข้อมูลปีการศึกษา/ภาคเรียนถูกต้อง
- [ ] เพิ่มแท็บส่วนตัวในไฟล์แล้ว Export ซ้ำ ตรวจว่าแท็บส่วนตัวไม่ถูกเขียนทับ
- [ ] กด Export ซ้ำด้วย revision เดิมแล้วไม่สร้างงานหรือข้อมูลซ้ำ

## 4. Preview และ Diff

- [ ] แก้คะแนนตัวเลขใน Sheet แล้ว Preview แสดงค่าเดิม/ใหม่และชนิด `CHANGED`
- [ ] เติมคะแนนในช่องว่างและลบคะแนนเดิม แล้วเห็น `ADDED`/`DELETED`
- [ ] ทดสอบค่าติดลบ เกินคะแนนเต็ม ตัวอักษร สูตรผิด Student ID/Assignment ID หายหรือซ้ำ
- [ ] ลบทั้งแถวหรือคอลัมน์ ตรวจว่าระบบแจ้งปัญหาโครงสร้างและไม่ตีความเป็นการลบจำนวนมาก
- [ ] งาน checklist, quiz และ worksheet ไม่ถูกนำเข้าด้วย score-only flow
- [ ] ตัวกรองและค้นหา Diff แสดงรายการตรงกับข้อมูลจริง

## 5. Draft และ Apply

- [ ] เลือกบางรายการ สร้าง Draft และยืนยันว่าคะแนนใน GameEdu ยังไม่เปลี่ยน
- [ ] แก้ Sheet หลังสร้าง Draft แล้ว Apply ต้องถูกปฏิเสธเป็น stale
- [ ] แก้คะแนนใน GameEdu หลังสร้าง Draft แล้ว Apply ต้อง conflict และไม่เขียนทับค่าใหม่กว่า
- [ ] ปล่อย Draft เกินอายุ ตรวจว่าแสดง `EXPIRED` และ Apply ไม่ได้
- [ ] Cancel Draft แล้วคะแนนไม่เปลี่ยนและไม่สามารถ Apply ร่างเดิม
- [ ] Apply สำเร็จแบบ transaction: เพิ่ม/แก้/ลบครบ หรือ rollback ทั้งชุดเมื่อมีรายการผิด
- [ ] กด Apply ซ้ำ/ส่ง request ซ้ำ ได้ผล idempotent และไม่มี audit ซ้ำ
- [ ] การลบ Submission ที่มีคำตอบ attempt หรือ cheating log ต้องถูกปฏิเสธ

## 6. ประวัติ ตัวกรอง และสถิติ

- [ ] ประวัติแสดงครูผู้ยืนยัน เวลา ค่าเดิม/ใหม่ และจำนวนเพิ่ม/แก้/ลบถูกต้อง
- [ ] กรองฝั่ง server ด้วยนักเรียน งาน ชนิดการเปลี่ยน และภาคเรียนแล้วได้เฉพาะรายการที่เลือก
- [ ] สรุปตามปีการศึกษา/ภาคเรียนตรงกับจำนวน audit rows
- [ ] ประวัติเก่าที่ไม่มีข้อมูลภาคเรียนแสดง “ไม่ระบุภาคเรียน”
- [ ] โหลดหน้าถัดไปแล้วไม่มีรายการซ้ำหรือหาย แม้มีการนำเข้าใหม่ระหว่างทดสอบ
- [ ] เปลี่ยนชื่อนักเรียน/งาน แล้วตรวจว่าประวัติยังแสดงชื่อ ณ เวลา Apply ตาม audit metadata

## 7. Maintenance และกรณีผิดพลาด

- [ ] เรียก maintenance endpoint ด้วย secret ผิดต้องถูกปฏิเสธ
- [ ] เรียกด้วย secret ถูกต้องแล้ว Draft หมดอายุเปลี่ยนเป็น `STALE` โดยไม่ลบ snapshot/audit
- [ ] ถอนสิทธิ์แอปจาก Google Account แล้ว Preview/Export แจ้งให้เชื่อมใหม่อย่างปลอดภัย
- [ ] จำลอง refresh token หมดอายุ, Google API timeout และ quota error; ระบบไม่บันทึกผลสำเร็จเท็จ
- [ ] ตรวจ log/audit ว่าไม่มี access token, refresh token หรือข้อมูลคะแนนทั้งตารางหลุดออกมา

## 8. ตรวจรับและย้อนกลับ

- [ ] เก็บหลักฐานภาพหน้าจอ request ID เวลา บัญชีทดสอบ และผลแต่ละกรณี โดยไม่บันทึก token
- [ ] ทดสอบปิด feature flag/ซ่อนเมนูแล้ว flow คะแนนเดิมยังใช้งานได้
- [ ] ยืนยันแผน rollback รุ่นแอปและฐานข้อมูลก่อนเปิดให้ครูจริง
- [ ] เปิดใช้งานแบบกลุ่มครูนำร่อง ติดตาม error rate, OAuth failure, sync failure และ apply conflict ก่อนขยายผล
