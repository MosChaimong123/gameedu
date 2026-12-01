# 59) Classroom Student Roster Simplification

Status: Implementation and automated validation complete; deployment approval pending
Created: 2026-12-01
Owner: GameEdu Classroom / Teacher Dashboard
Priority: P1 teacher workflow clarity

## 1. Objective

ทำให้หน้า “นักเรียน” ใช้สำหรับดูและจัดการสมาชิกห้องเรียนเพียงหน้าที่เดียว โดยย้ายงานด้านคะแนนออกจากหน้านี้ ลดข้อมูลซ้ำกับหน้า “งานและคะแนน” และทำให้ครูค้นหาสถานะนักเรียนได้เร็วขึ้น

## 2. Implementation Checklist

### A. Student-only roster

- [x] ลบตารางงาน คะแนนสะสม และช่องกรอกคะแนนออกจากหน้า “นักเรียน”
- [x] แสดงเลขที่ ชื่อ ชื่อเล่น รหัสเข้าเรียน และสถานะบัญชี
- [x] แสดงสถานะออนไลน์/ออฟไลน์
- [x] ใช้ป้ายเลขที่แบบ 2 หลักแทนรูปการ์ตูนและอักษรย่อของนักเรียน
- [x] รวมเลขที่ไว้กับชื่อและลบคอลัมน์ `#` ที่ซ้ำออกจากตารางรายชื่อและตารางคะแนน
- [x] เปิดประวัตินักเรียนได้จากแต่ละแถว

### B. Search and filters

- [x] ค้นหาด้วยชื่อ ชื่อเล่น หรือรหัสเข้าเรียน
- [x] กรองออนไลน์ ออฟไลน์ เชื่อมบัญชีแล้ว หรือใช้รหัสเข้าเรียน
- [x] รองรับการเลือกนักเรียนหลายคน

### C. Remove unrelated actions

- [x] นำทางไปเช็กชื่อผ่านแท็บเฉพาะ ไม่แสดงปุ่มเช็กชื่อซ้ำในหน้า “นักเรียน”
- [x] ลบเครื่องมือสุ่มนักเรียนออกจากหน้า Classroom Dashboard
- [x] คงการเพิ่ม จัดการ และดูรหัสเข้าเรียนไว้ในหน้า “นักเรียน”

### D. Validation

- [x] Dashboard component tests ผ่าน
- [x] Classroom core tests ผ่าน
- [x] TypeScript และ ESLint ผ่าน
- [x] Production build ผ่าน
- [ ] ตรวจหน้าจอจริงหลัง Deploy

## 3. Acceptance Criteria

1. หน้า “นักเรียน” ไม่มีงานหรือช่องกรอกคะแนนซ้ำกับหน้า “งานและคะแนน”
2. ครูค้นหาและกรองรายชื่อนักเรียนได้จากหน้าเดียว
3. ครูเห็นสถานะออนไลน์และรูปแบบการเข้าสู่ระบบของนักเรียนแต่ละคน
4. ครูเพิ่ม จัดการ ดูรหัส และเปิดประวัตินักเรียนได้โดยไม่ออกจากบริบทหน้ารายชื่อ
5. หน้า “งานและคะแนน” ยังคงเป็นจุดเดียวสำหรับกรอกและจัดการคะแนน

## 4. Validation Record

- Targeted dashboard tests: 2 files, 5 tests passed
- Classroom core: 19 files, 122 tests passed
- Targeted ESLint: passed with no errors or warnings
- TypeScript server project: passed
- Production build: passed
- Deploy: pending explicit approval
