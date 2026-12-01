# 58) Classroom Attendance Student Detail Phase 3

Status: Deployment approved; automated validation complete; manual production QA pending
Created: 2026-12-01
Owner: GameEdu Classroom / Teacher Dashboard
Priority: P1 attendance follow-up

## 1. Objective

ต่อยอดสรุปการเข้าเรียนทั้งภาคเรียนให้ครูตรวจสอบนักเรียนรายบุคคลได้จากหน้าเดียว โดยเห็นวันที่และเหตุผลของสถานะผิดปกติ ส่งออกข้อมูล และติดตามผู้ที่มีอัตรามาเรียนต่ำกว่าเกณฑ์ได้ทันที

## 2. Implementation Checklist

### A. Student attendance detail

- [x] กดชื่อนักเรียนจากตารางสรุปเพื่อเปิดรายละเอียดรายบุคคล
- [x] แสดงวันที่แยกตาม มาเรียน ขาด ลา ป่วย สาย และกลับก่อน
- [x] กรองรายการตามสถานะได้
- [x] แสดงหมายเหตุของแต่ละวัน

### B. Attendance notes

- [x] เพิ่มหมายเหตุแบบ optional ใน AttendanceRecord โดยรองรับข้อมูลเดิม
- [x] ครูแก้หมายเหตุจากรายละเอียดรายวันได้
- [x] API ตรวจสิทธิ์ครูและ ownership ก่อนแก้ไข

### C. Export and follow-up

- [x] ส่งออก CSV สรุปทั้งห้องตามช่วงภาคเรียน
- [x] เน้นนักเรียนที่อัตรามาเรียนต่ำกว่า 80%
- [x] CSV มีจำนวนทุกสถานะ เปอร์เซ็นต์ และวันที่ผิดปกติ

### D. Validation

- [x] Unit tests สำหรับการสรุปรายวันและหมายเหตุ
- [x] Route authorization tests
- [x] Classroom core tests ผ่าน
- [x] TypeScript และ ESLint ผ่าน
- [x] Production build ผ่าน

## 3. Acceptance Criteria

1. ครูกดนักเรียนแล้วเห็นวันที่และสถานะตลอดช่วงภาคเรียนโดยไม่ต้องไล่เปิดทีละวัน
2. ครูกรองเฉพาะขาด ลา ป่วย สาย หรือกลับก่อนได้
3. ครูเพิ่มหรือแก้หมายเหตุรายวัน และข้อมูลยังอยู่หลังโหลดใหม่
4. ครูส่งออก CSV สรุปทั้งห้องได้
5. ผู้มีอัตรามาเรียนต่ำกว่า 80% แสดงอย่างชัดเจน

## 4. Validation Record

- Attendance service and route tests: 5 files, 22 tests passed
- Classroom core: 19 files, 122 tests passed
- Targeted ESLint: passed with no errors or warnings
- TypeScript server project: passed
- Production build: passed
- Deploy: approved on 2026-12-01
