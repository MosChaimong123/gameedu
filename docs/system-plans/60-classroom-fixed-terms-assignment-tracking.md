# 60) Classroom Fixed Terms And Assignment Tracking

Status: Implementation and automated validation complete; deployment approval pending
Created: 2026-12-01
Owner: GameEdu Classroom / Teacher Dashboard
Priority: P1 grading correctness

## 1. Objective

ลดความซับซ้อนของการตั้งค่าภาคเรียน และป้องกันงานที่ครูยังไม่ได้สั่งจากการถูกนับเป็นงานขาด โดยกำหนดภาคเรียนคงที่สองภาคเรียนและให้ครูเลือกชัดเจนว่างานใดต้องติดตามผล

## 2. Implementation Checklist

### A. Fixed terms

- [x] ล็อกภาคเรียนให้มีเฉพาะภาคเรียนที่ 1 และภาคเรียนที่ 2
- [x] ลบปุ่มเพิ่มภาคเรียนและลบภาคเรียน
- [x] ป้องกัน API รับภาคเรียนเพิ่มเติมหรือชื่อภาคเรียนที่ถูกแก้ไข
- [x] ปรับข้อมูลเดิมให้กลับมาใช้ภาคเรียนคงที่โดยไม่ล้างหมวดคะแนน

### B. Assignment tracking

- [x] เพิ่มตัวเลือก “ติดตาม” และ “ไม่ติดตาม” แยกต่อชิ้นงาน
- [x] งานใหม่หรือยังไม่เลือกเป็น “ไม่ติดตาม” โดยค่าเริ่มต้น
- [x] เปิดเลือกภาคเรียนและหมวดคะแนนเฉพาะงานที่ติดตาม
- [x] งานไม่ติดตามไม่ถูกนับเป็นงานขาด
- [x] งานไม่ติดตามไม่กระทบค่าเฉลี่ย เกรด และนักเรียนที่ต้องติดตาม
- [x] งานไม่ติดตามไม่ถูกส่งไป Google Sheets
- [x] รายงานการส่งงานแสดงเฉพาะงานที่ติดตาม

### C. Validation

- [x] Academic config route tests
- [x] Academic analytics tests
- [x] Google Sheets gradebook preview tests
- [x] Assignment analytics route tests
- [x] TypeScript และ ESLint ผ่าน
- [x] Classroom core tests ผ่าน
- [x] Production build ผ่าน
- [ ] ตรวจหน้าจอจริงหลัง Deploy

## 3. Acceptance Criteria

1. หน้าตั้งค่าไม่มีปุ่มเพิ่มหรือลบภาคเรียน
2. ครูเลือกได้ว่างานแต่ละชิ้นจะติดตามหรือไม่ติดตาม
3. งานที่ไม่ติดตามไม่ปรากฏเป็นงานขาดในหน้าผลการเรียน
4. งานที่ไม่ติดตามไม่ลดคะแนนเฉลี่ยหรือเกรดของนักเรียน
5. Google Sheets มีเฉพาะงานที่เลือกติดตามในภาคเรียนที่ใช้งาน

## 4. Validation Record

- Targeted grading and analytics tests: 4 files, 18 tests passed
- Targeted ESLint: passed with no errors or warnings
- TypeScript server project: passed
- Classroom core: 19 files, 122 tests passed
- Production build: passed
- Deploy: pending explicit approval
