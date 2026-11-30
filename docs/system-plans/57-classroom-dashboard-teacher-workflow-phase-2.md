# 57) Classroom Dashboard Teacher Workflow Phase 2

Status: Deployment approved; automated validation complete; manual production QA pending
Created: 2026-11-30
Last updated: 2026-11-30
Owner: GameEdu Classroom / Teacher Dashboard
Priority: P1 teacher workflow clarity and reliability

## 1. Objective

ปรับ Classroom Dashboard ให้ครูเห็นสถานะงานสำคัญและทำงานประจำได้โดยไม่ต้องเดาว่าระบบบันทึกข้อมูลแล้วหรือยัง โดยระยะนี้ครอบคลุม:

1. สถานะการบันทึกคะแนนรายช่อง
2. สรุปการเข้าเรียนทั้งภาคเรียนรายนักเรียนและการย้อนกลับไปแก้วันที่เลือก
3. งานใกล้ครบกำหนดและรายการที่ควรติดตามในหน้าภาพรวม
4. การแสดงผลบนจอคอมและมือถือ รวมถึง empty/error states
5. automated tests และ production build

ไม่รวมในระยะนี้:

- การเปลี่ยน schema หรือ migration
- การส่ง notification รูปแบบใหม่
- การ Deploy production โดยไม่ได้รับอนุมัติแยกต่างหาก

## 2. Implementation Checklist

### A. Grade entry feedback

- [x] แสดงสถานะ `กำลังบันทึก / บันทึกแล้ว / บันทึกไม่สำเร็จ` ที่ช่องคะแนน
- [x] ป้องกันการส่งซ้ำขณะคะแนนเดิมกำลังบันทึก
- [x] รองรับลองบันทึกใหม่จากช่องเดิมเมื่อเกิดข้อผิดพลาด
- [x] เพิ่มคำแปลไทยและอังกฤษ

### B. Attendance term summary

- [x] เพิ่ม service สรุป PRESENT / LATE / ABSENT / SICK / LEAVE / LEFT_EARLY ตามช่วงภาคเรียน
- [x] API ต้องตรวจ teacher/admin และ ownership ของห้อง
- [x] หน้าประวัติเช็กชื่อแสดงวันที่เช็กชื่อ อัตรามาเรียนของห้อง จำนวนต่ำกว่า 80% และยอดขาดรวม
- [x] แสดงตารางรายนักเรียนพร้อมเปอร์เซ็นต์และจำนวนครั้งของทุกสถานะ
- [x] รองรับกำหนดวันเริ่มและวันสิ้นสุดภาคเรียน โดยค่าเริ่มต้นอิงรอบ พ.ค.–ต.ค. / พ.ย.–เม.ย.
- [x] เลือกวันที่แล้วเปิดหน้าเช็กชื่อเพื่อแก้ไขได้
- [x] เพิ่ม unit/route tests สำหรับ date range และ authorization

### C. Overview follow-up and deadlines

- [x] แสดงงานใกล้ครบกำหนดหรือเลยกำหนดในหน้าภาพรวม
- [x] แสดงจำนวนงานส่งไม่ครบและงานรอตรวจโดยไม่เพิ่มเมนูงานด่วนซ้ำ
- [x] คงสถานะการเชื่อมต่อเฉพาะ Google Sheets และ LINE

### D. Responsive and empty states

- [x] คะแนนและสถานะบันทึกอ่านได้บน mobile/tablet/desktop
- [x] สรุปเช็กชื่อไม่ล้นหน้าจอเล็ก
- [x] มีข้อความเมื่อเดือนที่เลือกยังไม่มีข้อมูล
- [x] ไม่มีข้อความใหม่ที่ hardcode นอกระบบ i18n

### E. Validation

- [x] Targeted attendance tests ผ่าน
- [x] Classroom core tests ผ่าน
- [x] TypeScript ผ่าน
- [x] Targeted ESLint ไม่มี error
- [x] i18n checks ผ่านตาม baseline
- [x] Production build ผ่าน
- [x] อัปเดตผลลัพธ์และสถานะเอกสารเป็น Complete

## 3. Acceptance Criteria

1. ครูแก้คะแนนแล้วเห็นสถานะการบันทึกในช่องนั้นทันที
2. เมื่อบันทึกผิดพลาด ค่าในช่องไม่ถูกทำให้ดูเหมือนบันทึกสำเร็จ และครูลองใหม่ได้
3. ครูเลือกช่วงภาคเรียนและเห็นเปอร์เซ็นต์มาเรียนกับจำนวนทุกสถานะรายนักเรียน
4. การเปิดวันจากประวัติพาไปยังโหมดเช็กชื่อของวันนั้น
5. หน้าภาพรวมแสดง deadline ที่ต้องสนใจ โดยไม่มี quick-action menu ซ้ำ
6. Tests, typecheck และ build ผ่านก่อนปิดแผน

## 4. Validation Record

- Targeted attendance service/route: 2 files, 8 tests passed
- Classroom core: 19 files, 121 tests passed
- `tsc --noEmit`: passed
- Targeted ESLint: 0 errors, 0 warnings
- `check:i18n`: passed with 309 existing repository findings (no new finding from this phase)
- `check:i18n:thai`: passed; 177 fallback keys matched the existing baseline
- Production build: passed; `/api/classrooms/[id]/attendance/summary` included in the build route manifest

## 5. Remaining Risks

- Manual QA กับ Google Sheets และ LINE ต้องใช้บัญชีจริงหลัง Deploy
- การแจ้งเตือนแบบ push/email/LINE จาก deadline ไม่อยู่ในขอบเขตระยะนี้

