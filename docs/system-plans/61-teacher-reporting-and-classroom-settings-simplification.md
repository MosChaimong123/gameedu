# 61) Teacher Reporting And Classroom Settings Simplification

Status: Implementation and automated validation complete; manual QA and Deploy pending
Created: 2026-12-01
Last updated: 2026-12-02
Owner: GameEdu Classroom / Teacher Reporting
Priority: P1 teacher usability and reporting correctness

## 1. Objective

ทำให้เมนูรายงานของครูเป็นพื้นที่สำหรับอ่านผล เปรียบเทียบหลายห้อง และค้นหานักเรียนที่ต้องติดตาม โดยไม่ซ้ำกับหน้าปฏิบัติงานในห้องเรียน พร้อมลดเมนูที่ไม่ได้ใช้งานและค่าตั้งค่าทางเทคนิคที่ครูไม่ควรต้องจัดการเอง

ขอบเขตแผนนี้ประกอบด้วย:

1. ยกเลิก UI ประวัติเกมและรายงานเกม โดยไม่ลบข้อมูลเกมในฐานข้อมูล
2. สร้างรายงานรวมหลายห้องตามวิชา ระดับชั้น ปีการศึกษา และภาคเรียน
3. เพิ่มคะแนนเฉลี่ย คะแนนสูงสุด และคะแนนต่ำสุด
4. แสดงการส่งงาน การเข้าเรียน และนักเรียนที่ต้องติดตาม
5. ลบงานหรือปุ่มในหน้ารายงานที่ซ้ำกับหน้าห้องเรียน
6. นำ “นโยบายควิซเริ่มต้นของห้อง” ออกจากหน้าตั้งค่าห้องเรียน

ไม่รวมในแผนนี้:

- การลบข้อมูล `GameHistory` จากฐานข้อมูล
- การลบ API เกมที่ระบบเกมส่วนอื่นอาจยังใช้งาน
- การ Deploy production โดยไม่ได้รับอนุมัติแยกต่างหาก

## 2. Product Decisions

### A. หน้ารายงานมีหน้าที่อ่านผลเท่านั้น

หน้ารายงานไม่ควรใช้สร้างงาน เช็กชื่อ หรือจัดการนักเรียน งานเหล่านี้มีพื้นที่ใน Classroom Dashboard อยู่แล้ว

ต้องลบออกจากหน้ารายงานใหม่:

- ประวัติเกมและรายงานเกม
- รายการกิจกรรมเกมล่าสุด
- ปุ่มเช็กชื่อรายห้อง
- ปุ่มสร้างหรือจัดการงาน
- รายการงานล่าสุดที่ซ้ำกับหน้าห้องเรียน
- action cards ที่พาครูไปทำงานประจำแทนการอ่านรายงาน

### B. หน้ารายงานใหม่ใช้ตัวกรองชุดเดียว

ตัวกรองหลัก:

- วิชา
- ระดับชั้น
- ปีการศึกษา
- ภาคเรียน 1 หรือภาคเรียน 2
- ห้องเรียน: ทุกห้องหรือเลือกเฉพาะห้อง

### C. คะแนนสูงสุดและต่ำสุดต้องตรวจสอบย้อนกลับได้

- แสดงคะแนนเฉลี่ย คะแนนสูงสุด และคะแนนต่ำสุดในภาพรวมวิชา
- แสดงสามค่านี้แยกรายห้อง
- กดคะแนนสูงสุดหรือต่ำสุดเพื่อเปิดรายชื่อนักเรียนที่เป็นเจ้าของคะแนนได้
- ระบุฐานการคำนวณและจำนวนงานที่ถูกนำมาคิด เพื่อป้องกันการตีความผิด

### D. นโยบายควิซไม่อยู่ในหน้าตั้งค่าห้อง

- ค่า environment ทำงานอัตโนมัติ ไม่แสดงเป็น dropdown ให้ครูเลือก
- ถ้าต้องรองรับหลายโหมดในอนาคต ให้อยู่ใน `สร้าง/แก้ไขควิซ > การตั้งค่าขั้นสูง`
- งานควิซแต่ละงานสามารถกำหนดทับค่าเริ่มต้นได้เมื่อมี use case จริง

## 3. Implementation Checklist

### Phase A — Retire game-history surfaces

- [x] ลบเมนู `ประวัติการเล่น` จาก navigation
- [x] ลบ tile ประวัติเกมจาก Teacher/Student Dashboard
- [x] ลบ KPI `เกมสัปดาห์นี้`
- [x] ลบส่วนกิจกรรมเกมล่าสุดจากหน้า Dashboard
- [x] ลบแท็บ `รายงานเกม` จากหน้ารายงาน
- [x] หยุด query ประวัติเกมในหน้ารายงานและ Dashboard summary
- [x] ให้ URL ประวัติเกมเดิม redirect กลับ Dashboard
- [x] ให้ URL รายละเอียดรายงานเกมเดิม redirect กลับหน้ารายงาน
- [x] เก็บข้อมูลและ API เกมไว้ ไม่ลบฐานข้อมูล
- [x] Targeted tests, ESLint และ TypeScript ผ่าน
- [ ] Deploy หลังได้รับอนุมัติ

### Phase B — Subject and classroom reporting foundation

- [x] ตรวจ schema ห้องเรียนว่ามี `subjectId`, ระดับชั้น, ปีการศึกษา และภาคเรียนที่ใช้อ้างอิงรายงานได้ครบหรือไม่
- [x] ใช้รหัสวิชากลางจาก subject catalog แทนชื่อวิชาแบบ free text
- [x] ตรวจ migration/backfill แล้ว: MongoDB รองรับ optional field โดยไม่ต้อง migration; ห้องเดิมคง `null` จนกว่าครูเลือกวิชา
- [x] สร้าง service รายงานที่ตรวจ teacher/admin และ ownership ของทุกห้อง
- [x] รองรับรวมหลายห้องที่เป็นวิชาเดียวกันโดยไม่รวมข้อมูลข้ามครู
- [x] กำหนดชัดเจนว่างานใดถูกคิดคะแนน โดยใช้เฉพาะงานที่เปิด `ติดตาม`
- [x] กำหนด denominator ของคะแนนให้สอดคล้องกับหมวดคะแนนและน้ำหนักที่ตั้งไว้

### Phase C — Report overview UI

- [x] เพิ่มตัวกรอง วิชา ระดับชั้น ปีการศึกษา ภาคเรียน และห้องเรียน
- [x] แสดงจำนวนนักเรียนทั้งหมด
- [x] แสดงคะแนนเฉลี่ย
- [x] แสดงคะแนนสูงสุด
- [x] แสดงคะแนนต่ำสุด
- [x] แสดงอัตราส่งงานครบ
- [x] แสดงอัตรามาเรียนเฉลี่ย
- [x] แสดงจำนวนนักเรียนที่ต้องติดตาม
- [x] ทำ loading, empty, partial-data และ error state
- [x] รองรับ responsive layout สำหรับ desktop, tablet และ mobile

### Phase D — Multi-class comparison

- [x] ตารางเปรียบเทียบรายห้อง: นักเรียน, เฉลี่ย, สูงสุด, ต่ำสุด, ส่งงานครบ, มาเรียน และต้องติดตาม
- [x] เรียงห้องตามชื่อ คะแนน หรือจำนวนผู้ต้องติดตามได้
- [x] เปิดรายละเอียดห้องจากแถวตารางได้
- [x] กดคะแนนสูงสุด/ต่ำสุดเพื่อดูรายชื่อนักเรียนได้
- [x] แสดงผลการเรียนแยกตามงานพร้อมจำนวนผู้ส่งและจำนวนงานค้าง

### Phase E — Student follow-up report

- [x] รวมคะแนนต่ำ งานค้าง และการเข้าเรียนต่ำไว้ในตารางเดียว
- [x] แสดงเหตุผลที่ถูกจัดเป็นนักเรียนต้องติดตาม
- [x] เปิดรายชื่อนักเรียนของห้องจากบริบทรายงานได้
- [x] ใช้ threshold คะแนนจาก academic configuration และเกณฑ์เข้าเรียนจาก report service ไม่ hardcode ใน UI

### Phase F — Remove duplicate report surfaces

- [x] ยุบแท็บ `งานมอบหมาย` เดิมหลังรายงานใหม่รองรับ submission summary แล้ว
- [x] ลบ Teacher Command Center ออกจากหน้ารายงาน
- [x] คงลิงก์ไป Classroom Dashboard เฉพาะใน drill-down ที่จำเป็น
- [x] ตรวจว่าไม่มีปุ่มเช็กชื่อ สร้างงาน หรือจัดการนักเรียนซ้ำในหน้ารายงาน

### Phase G — Quiz-policy cleanup

- [x] ลบ section `นโยบายควิซเริ่มต้นของห้องนี้` จาก modal ตั้งค่าห้อง
- [x] รักษาค่า environment เดิมเป็น system default
- [x] ตรวจว่า API และหน้า Quiz ใช้ค่า default ได้เมื่อ assignment ไม่ส่ง policy
- [x] คงตัวเลือก override ไว้เฉพาะ advanced settings ของงานควิซ ไม่เพิ่มกลับในตั้งค่าห้อง
- [x] เพิ่ม regression tests สำหรับการ resolve policy โดยไม่มี classroom policy

### Phase H — Export and validation

- [x] ส่งออก CSV ตามตัวกรองปัจจุบัน
- [x] ใช้ calculation service เดียวกับ Google Sheets gradebook
- [x] Unit tests สำหรับค่าเฉลี่ย สูงสุด ต่ำสุด และห้องที่ไม่มีคะแนน
- [x] Tests สำหรับ tracked/untracked assignments
- [x] Route authorization และ ownership tests
- [x] Targeted ESLint
- [x] `npm.cmd run check:i18n`
- [x] `node node_modules/typescript/bin/tsc --noEmit`
- [x] `npm.cmd run predev`
- [x] `npm.cmd run build`
- [ ] Manual QA บน desktop และ mobile
- [x] อัปเดต checklist และ Validation Record ก่อนขออนุมัติ Deploy

## 4. Proposed Desktop Layout

```text
รายงานผลการเรียน

[วิชา] [ระดับชั้น] [ปีการศึกษา] [ภาคเรียน] [ทุกห้อง] [ส่งออก CSV]

นักเรียน | คะแนนเฉลี่ย | คะแนนสูงสุด | คะแนนต่ำสุด
ส่งงานครบ | มาเรียนเฉลี่ย | ต้องติดตาม

เปรียบเทียบผลแต่ละห้อง
ห้อง | นักเรียน | เฉลี่ย | สูงสุด | ต่ำสุด | ส่งงานครบ | มาเรียน | ต้องติดตาม

ผลการเรียนแยกตามงาน
งาน | คะแนนเฉลี่ย | ส่งแล้ว | งานค้าง | สถานะ

นักเรียนที่ต้องติดตาม
ชื่อ | ห้อง | คะแนน | ขาดเรียน | งานค้าง | เหตุผล
```

## 5. Acceptance Criteria

1. ครูเลือกวิชาและเห็นผลรวมของทุกห้องที่สอนวิชานั้นได้
2. คะแนนเฉลี่ย สูงสุด และต่ำสุดใช้ฐานการคำนวณเดียวกับสมุดคะแนน
3. งานที่ไม่ติดตามไม่ถูกคิดคะแนนและไม่ถูกนับเป็นงานค้าง
4. ครูเห็นความแตกต่างระหว่างห้องและรู้ว่าห้องใดควรติดตาม
5. ครูเปิดดูรายชื่อนักเรียนที่ได้คะแนนสูงสุดหรือต่ำสุดได้
6. ครูเห็นคะแนน งานค้าง และการเข้าเรียนของนักเรียนที่ต้องติดตามในจุดเดียว
7. หน้ารายงานไม่มีประวัติเกมหรือปุ่มปฏิบัติงานที่ซ้ำกับหน้าห้องเรียน
8. หน้าตั้งค่าห้องไม่มี dropdown นโยบายควิซที่อิง environment
9. Tests, typecheck, i18n และ production build ผ่านก่อน Deploy

## 6. Validation Record

Full automated validation on 2026-12-02:

- Phase 61 targeted tests: 6 files, 27 tests passed
- Classroom core regression: 19 files, 122 tests passed
- Targeted ESLint: passed with no errors or warnings
- TypeScript client project: passed
- TypeScript server project (`predev`): passed
- Prisma schema validation and Prisma client generation: passed
- `check:i18n`: completed with existing repository baseline (307 findings); no new finding from Phase 61
- Production build: passed; 118 static pages generated and `/api/teacher/academic-report` included
- Manual QA: pending on desktop and mobile
- Deploy: not performed

## 7. Remaining Risks

- ห้องเรียนเดิมที่ยังไม่มีวิชาจะไม่ถูกรวมเมื่อกรองตามวิชา จนกว่าครูจะเลือกวิชาในตั้งค่าห้อง
- คะแนนสูงสุด/ต่ำสุดอาจทำให้เข้าใจผิดหากนักเรียนทำงานไม่เท่ากัน จึงต้องแสดงจำนวนงานที่ถูกคิดควบคู่กัน
- Attendance range ต้องยึดปีการศึกษาและภาคเรียนเดียวกับ academic configuration
- CSV และ Google Sheets ต้องใช้ calculation service เดียวกับหน้า UI เพื่อไม่ให้ตัวเลขต่างกัน
- การลบ classroom quiz policy ต้องตรวจ fallback ฝั่ง API ก่อน เพื่อไม่ให้การสร้างควิซเดิมเสียหาย
