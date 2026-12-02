# 62) Classroom List, Settings, And Room Identity Redesign

Status: Planned — awaiting implementation approval
Created: 2026-12-02
Last updated: 2026-12-02
Owner: GameEdu Classroom / Teacher UX
Priority: P1 teacher workflow simplification

## 1. Objective

ปรับหน้ารายการห้องเรียนและการตั้งค่าห้องให้ใช้งานง่ายขึ้น โดยให้หน้ารายการทำหน้าที่เลือกห้องเท่านั้น รวมคำสั่งจัดการไว้ในเมนูสามจุด และย้ายการตั้งค่าจาก Modal ที่ยาวไปเป็นหน้าเต็มภายในบริบทของห้อง

ขอบเขตแผนนี้ประกอบด้วย:

1. ปรับการ์ดหน้ารายการห้องเรียนให้สั้นและอ่านเร็ว
2. ใช้เมนูสามจุดเป็นจุดเดียวสำหรับ ตั้งค่า ทำสำเนา และลบห้อง
3. สร้างหน้าตั้งค่าห้องแบบเต็มหน้า ไม่ใช้ Modal ยาว
4. รองรับวิชามาตรฐานและชื่อวิชาที่ครูกำหนดเอง
5. กำหนดรายการระดับชั้นที่เป็นมาตรฐาน พร้อมตัวเลือกอื่น ๆ
6. เพิ่มเลขห้อง เช่น `13` เพื่อแสดงอัตลักษณ์ห้องเป็น `ม.1/13`
7. เปลี่ยนไอคอนการ์ตูนเป็นไอคอนเลขห้องแบบมินิมอล
8. เพิ่มธีมห้องแบบกำหนดไว้ 16 สี

ไม่รวมในแผนนี้:

- การเปลี่ยนข้อมูลนักเรียน งาน คะแนน หรือการเช็กชื่อ
- การเปลี่ยนสูตรรายงานผลการเรียน
- การลบค่า `emoji` หรือ `image` เดิมจากฐานข้อมูลทันที
- การ Deploy production โดยไม่ได้รับอนุมัติแยกต่างหาก

## 2. Product Decisions

### A. หน้ารายการห้องมีหน้าที่เลือกห้อง

การ์ดห้องเรียนแสดงเฉพาะข้อมูลที่ครูต้องใช้ก่อนเปิดห้อง:

- ชื่อห้อง
- วิชา
- ระดับชั้นและเลขห้อง เช่น `ม.1/13`
- จำนวนนักเรียน
- ปีการศึกษาและภาคเรียนปัจจุบัน
- ปุ่ม `เปิดห้องเรียน`

ให้นำกล่องสถานะ LINE ขนาดใหญ่ ประวัติเตือน และ progress การเชื่อม LINE ออกจากการ์ด รายละเอียด Google Sheets และ LINE ยังคงอยู่ในหน้า `ภาพรวม` ของห้อง

### B. เมนูสามจุดเป็นจุดจัดการเดียว

เมนู `⋮` มุมขวาบนของการ์ดประกอบด้วย:

1. `ตั้งค่าห้องเรียน`
2. `ทำสำเนาห้อง`
3. ตัวคั่น
4. `ลบห้องเรียน`

ให้ลบปุ่มทำสำเนาที่แสดงแยกอยู่ข้างเมนูสามจุด เมนูต้องใช้ `DropdownMenu` จาก shared UI และกดได้ทั้งเมาส์ คีย์บอร์ด และจอสัมผัส

### C. ตั้งค่าเปิดเป็นหน้าเต็ม ไม่ใช้ Modal

เส้นทางที่แนะนำ:

```text
/dashboard/classrooms/[id]/settings
```

การกด `ตั้งค่าห้องเรียน` จากเมนูสามจุดหรือจากหน้าภายในห้องต้องเปิดเส้นทางเดียวกัน หน้าตั้งค่ามีปุ่มกลับไปยังห้อง และไม่เพิ่มแท็บ `ตั้งค่า` ใน navigation หลักของห้องเพื่อไม่ให้เมนูหลักรก

`ClassroomSettingsDialog` เดิมต้องถูกยกเลิกหลังหน้าใหม่ทำงานครบ และต้องลบจุด render ที่ซ้ำใน `classroom-dashboard.tsx` กับ `classroom-dashboard-overlays.tsx`

### D. วิชามาตรฐานและวิชากำหนดเองต้องอยู่ร่วมกันได้

ตัวเลือกวิชา:

- วิชามาตรฐานจาก canonical subject catalog
- `วิชาอื่น ๆ / กรอกชื่อวิชาเอง`

เมื่อเลือกวิชาอื่น ๆ ให้แสดงช่องชื่อวิชา และตรวจสอบ:

- ต้องไม่เป็นค่าว่าง
- ตัดช่องว่างหน้าและหลัง
- จำกัดความยาวตาม schema
- ใช้ชื่อที่ normalize แล้วสำหรับจัดกลุ่มรายงานหลายห้อง

ข้อมูลที่แนะนำ:

```text
subjectId          canonical subject id หรือ null
customSubjectName  ชื่อวิชาที่ครูกำหนดเอง หรือ null
```

กฎข้อมูล:

- วิชามาตรฐาน: มี `subjectId` และ `customSubjectName = null`
- วิชากำหนดเอง: `subjectId = null` และมี `customSubjectName`
- ยังไม่ระบุวิชา: ทั้งสองค่าเป็น `null`
- ห้ามส่งสองค่าพร้อมกัน

รายงานต้องใช้ grouping key แยกระหว่าง canonical subject กับ custom subject เพื่อป้องกันชื่อชนกัน

### E. ระดับชั้นใช้ตัวเลือกมาตรฐาน

รายการระดับชั้น:

```text
ยังไม่ระบุ
อ.1 อ.2 อ.3
ป.1 ป.2 ป.3 ป.4 ป.5 ป.6
ม.1 ม.2 ม.3 ม.4 ม.5 ม.6
ปวช.1 ปวช.2 ปวช.3
ปวส.1 ปวส.2
อุดมศึกษา
อื่น ๆ
```

เมื่อเลือก `อื่น ๆ` ให้แสดงช่องกรอกชื่อระดับชั้นเอง ข้อมูลเดิมใน `grade` ต้องยังอ่านได้ระหว่างช่วงเปลี่ยนผ่าน

ข้อมูลที่แนะนำ:

```text
grade             ค่ามาตรฐานเดิม หรือ null
customGradeName   ชื่อระดับชั้นกำหนดเอง หรือ null
roomNumber        เลข/รหัสห้อง เช่น 13, A, EP1 หรือ null
```

`roomNumber` ต้องรองรับตัวเลขและตัวอักษร ความยาวสั้น และห้ามมีอักขระควบคุม

### F. อัตลักษณ์ห้องใช้เลขห้องแบบมินิมอล

แบบที่เลือก: `มินิมอล` (ตัวอย่างแบบที่ 3)

ตัวอย่างการแสดง:

```text
ม.1 + ห้อง 13  => ไอคอนหลัก 1/13  / ข้อความกำกับ “มัธยม”
ป.4 + ห้อง 2   => ไอคอนหลัก 4/2   / ข้อความกำกับ “ประถม”
อ.2 + ห้อง 1   => ไอคอนหลัก 2/1   / ข้อความกำกับ “อนุบาล”
ปวช.1 + ห้อง A => ไอคอนหลัก 1/A   / ข้อความกำกับ “ปวช.”
```

กฎ fallback:

1. มีระดับชั้นและเลขห้อง: แสดง `ชั้น/ห้อง`
2. มีเฉพาะระดับชั้น: แสดงเลขชั้นและชื่อหมวด
3. ไม่มีทั้งสองค่า: แสดงอักษรย่อจากชื่อห้อง ไม่ใช้ emoji การ์ตูน

ให้ลบตัวเลือก emoji การ์ตูนและการอัปโหลดรูปออกจาก UI หลัก แต่ยังไม่ลบข้อมูลเดิมจากฐานข้อมูลเพื่อป้องกัน compatibility issue

### G. ธีมห้องมี 16 สีหลัก

| # | Theme | Gradient token | สีโดยสรุป |
|---|---|---|---|
| 1 | Ocean Blue | `from-blue-500 to-cyan-500` | ฟ้า–น้ำเงิน |
| 2 | Sky Breeze | `from-sky-400 to-blue-400` | ฟ้าอ่อน–ฟ้าสด |
| 3 | Teal Wave | `from-teal-500 to-cyan-600` | เขียวน้ำทะเล–ฟ้า |
| 4 | Mint Fresh | `from-emerald-500 to-teal-400` | มิ้นต์–เขียวสด |
| 5 | Elven Forest | `from-green-600 to-emerald-700` | เขียวป่า–มรกต |
| 6 | Lime Energy | `from-lime-500 to-green-500` | เขียวมะนาว–เขียว |
| 7 | Golden Glory | `from-amber-400 to-orange-500` | เหลืองทอง–ส้ม |
| 8 | Sunset Glow | `from-orange-400 to-pink-500` | ส้ม–ชมพู |
| 9 | Dragon Fire | `from-red-500 to-orange-500` | แดง–ส้ม |
| 10 | Rose Garden | `from-pink-500 to-rose-600` | ชมพู–กุหลาบ |
| 11 | Sakura Pink | `from-pink-400 to-rose-400` | ชมพูอ่อน–ชมพูสด |
| 12 | Royal Purple | `from-violet-500 to-purple-700` | ม่วง–ม่วงเข้ม |
| 13 | Indigo Night | `from-indigo-600 to-indigo-950` | คราม–น้ำเงินเข้ม |
| 14 | Midnight | `from-blue-900 to-violet-950` | กรม–ม่วงเข้ม |
| 15 | Dark Knight | `from-slate-700 to-slate-950` | เทาเข้ม–ดำ |
| 16 | Silver Cloud | `from-slate-400 to-slate-600` | เทาอ่อน–เทาเข้ม |

หน้าตั้งค่าแสดง 4 คอลัมน์บน desktop และ 2 คอลัมน์บน mobile พร้อมเครื่องหมายเลือกที่เห็นชัด `สร้างธีมเอง` อยู่ในส่วนขั้นสูงและไม่ปะปนกับ 16 สีหลัก

## 3. Proposed Settings Layout

```text
[← กลับไปห้อง]  ตั้งค่าห้องเรียน                         [บันทึก]

ข้อมูลห้อง
ชื่อห้อง             [________________________]
วิชา                 [ฟิสิกส์ ▼]
ชื่อวิชากำหนดเอง     [________________________]  (แสดงตามเงื่อนไข)
ระดับชั้น            [ม.1 ▼]
เลขห้อง              [13]

ตัวอย่างอัตลักษณ์ห้อง
[ 1/13 ]  ฟิสิกส์ ม.1/13
  มัธยม

ธีมสีห้อง
[Ocean] [Sky] [Teal] [Mint]
[Forest][Lime][Gold] [Sunset]
[Fire]  [Rose][Sakura][Purple]
[Indigo][Midnight][Dark][Silver]

การเชื่อมต่อ
Google Sheets  [สถานะ] [ไปหน้าจัดการ]
LINE           [สถานะ] [ไปหน้าจัดการ]

การจัดการขั้นสูง
[ทำสำเนาห้อง]
[รีเซ็ตคะแนนพฤติกรรม]
[รีเซ็ตข้อมูลการส่งงาน]

พื้นที่อันตราย
[ลบห้องเรียน]
```

## 4. Implementation Checklist

### Phase A — Data model and validation

- [x] เพิ่ม `customSubjectName`, `customGradeName` และ `roomNumber` ใน Classroom schema
- [x] กำหนด Zod schema สำหรับชื่อวิชา ชื่อระดับชั้น และเลขห้อง
- [x] กำหนด mutual-exclusion rule ระหว่าง `subjectId` กับ `customSubjectName`
- [x] สร้าง helper สำหรับ normalize custom subject grouping key
- [x] สร้าง helper สำหรับแปลงระดับชั้นและเลขห้องเป็น icon label
- [x] รองรับข้อมูลห้องเดิมที่ยังไม่มี field ใหม่โดยไม่ต้อง destructive migration
- [x] รัน Prisma generate และ schema validation

### Phase B — Classroom API contracts

- [x] อัปเดต POST `/api/classrooms` ให้รับ field ใหม่
- [x] อัปเดต PATCH `/api/classrooms/[id]` ให้รับ field ใหม่
- [x] อัปเดต duplicate route ให้คัดลอกวิชา ระดับชั้น เลขห้อง และธีม
- [x] ตรวจ teacher/admin authorization และ classroom ownership
- [x] เพิ่ม validation error ที่ผ่าน shared API error contract
- [x] เพิ่ม route tests สำหรับ canonical/custom/invalid payload

### Phase C — Classroom list simplification

- [x] ลดข้อมูลการ์ดให้เหลือข้อมูลห้องที่จำเป็น
- [x] นำกล่อง LINE readiness ขนาดใหญ่ออกจากการ์ด
- [x] แสดงวิชา ระดับชั้น/เลขห้อง นักเรียน และภาคเรียน
- [x] เปลี่ยน emoji เป็นไอคอนเลขห้องแบบมินิมอล
- [x] รวม ตั้งค่า ทำสำเนา และลบไว้ในเมนูสามจุด
- [x] ลบปุ่มทำสำเนาแยกจากการ์ด
- [x] เพิ่มปุ่มสร้างห้องให้เห็นชัดใน page header
- [x] ตรวจ keyboard, touch target และ screen-reader label

### Phase D — Full-page classroom settings

- [x] เพิ่ม route `/dashboard/classrooms/[id]/settings`
- [x] โหลดข้อมูลด้วย teacher/admin guard เดียวกับ Classroom Dashboard
- [x] สร้างฟอร์มด้วย react-hook-form และ Zod
- [x] เพิ่มข้อมูลพื้นฐาน วิชา ระดับชั้น และเลขห้อง
- [x] เพิ่ม live preview ของไอคอนเลขห้องและชื่อห้อง
- [x] เพิ่มตัวเลือกธีม 16 สี
- [x] ย้าย custom gradient ไป advanced section
- [x] แสดงสถานะ Google Sheets และ LINE พร้อมลิงก์ไปหน้าจัดการ
- [x] ย้ายทำสำเนาและ reset actions ไป advanced section
- [x] แยกลบห้องไว้ใน danger zone พร้อม confirmation สองขั้น
- [x] ทำ sticky save action เฉพาะ mobile โดยไม่บังเนื้อหา

### Phase E — Remove the legacy settings UI

- [x] เปลี่ยนปุ่ม settings ในห้องให้เปิดหน้า settings route
- [x] ลบ `ClassroomSettingsDialog` จาก `classroom-dashboard.tsx`
- [x] ลบ `ClassroomSettingsDialog` จาก `classroom-dashboard-overlays.tsx`
- [x] ลบ component เก่าเมื่อไม่มี importer เหลือ
- [x] ลบ icon preset และ image upload จาก primary classroom settings flow
- [x] คง field legacy `emoji` และ `image` ใน schema เพื่อไม่ทำลายข้อมูลเดิม แต่ไม่แสดงใน primary flow

### Phase F — Reporting compatibility

- [x] อัปเดตรายงานครูให้รวม canonical และ custom subjects อย่างถูกต้อง
- [x] เพิ่ม custom subject ในตัวกรองรายงาน
- [x] ป้องกัน custom subject ชื่อใกล้เคียงถูกแยกเพราะช่องว่าง/ตัวพิมพ์
- [x] อัปเดต payload รายงาน/CSV ให้แสดงชื่อวิชาที่ครูเห็นจริง
- [x] ทดสอบ fallback ห้องเก่าที่ไม่มีวิชาและเลขห้อง

### Phase G — Create-classroom flow

- [x] ปรับ Create Classroom ให้ใช้ตัวเลือกวิชาแบบใหม่
- [x] เพิ่มระดับชั้นและเลขห้อง
- [x] แสดง preview ไอคอนแบบมินิมอล
- [x] ใช้ธีม 16 สีชุดเดียวกับหน้า Settings
- [x] ไม่แสดง emoji picker ใน flow ใหม่
- [x] สร้างห้องสำเร็จแล้วเปิดห้องตาม flow ที่กำหนด

### Phase H — Validation and release

- [x] Unit tests สำหรับ subject/grade/room identity helpers
- [x] Route authorization and payload tests
- [x] Classroom card and menu component contract tests
- [x] Settings form contract tests
- [x] Teacher report regression tests
- [x] `npm.cmd run test:classroom-core`
- [x] `npm.cmd run check:i18n`
- [x] Targeted ESLint
- [x] `node node_modules/typescript/bin/tsc --noEmit`
- [x] `npm.cmd run predev`
- [x] `npm.cmd run build`
- [ ] Manual QA บน desktop, tablet และ mobile
- [x] อัปเดต checklist และ Validation Record
- [ ] ขออนุมัติก่อน Deploy

## 5. Suggested File Scope

คาดว่าจะเกี่ยวข้องกับไฟล์หลักต่อไปนี้:

```text
prisma/schema.prisma
src/app/dashboard/classrooms/page.tsx
src/app/dashboard/classrooms/create-classroom-dialog.tsx
src/app/dashboard/classrooms/[id]/settings/page.tsx
src/app/api/classrooms/route.ts
src/app/api/classrooms/[id]/route.ts
src/app/api/classrooms/[id]/duplicate/route.ts
src/components/classroom/classroom-card.tsx
src/components/classroom/classroom-management-button.tsx
src/components/classroom/classroom-settings-page.tsx
src/components/classroom/classroom-dashboard-toolbar.tsx
src/components/classroom/classroom-dashboard.tsx
src/components/classroom/classroom-dashboard-overlays.tsx
src/lib/services/classroom-settings/update-classroom-basics.ts
src/lib/services/teacher/get-teacher-academic-report.ts
src/lib/translations.ts
```

ควรสร้าง shared modules สำหรับ:

```text
src/lib/classroom-grade-options.ts
src/lib/classroom-theme-presets.ts
src/lib/classroom-room-identity.ts
src/lib/classroom-subject-display.ts
```

## 6. Acceptance Criteria

1. การ์ดห้องไม่มีปุ่มทำสำเนาแยกและไม่มี LINE panel ขนาดใหญ่
2. เมนูสามจุดมี ตั้งค่า ทำสำเนา และลบ โดยใช้งานได้บน keyboard/mobile
3. ตั้งค่าเปิดเป็นหน้าเต็มและไม่เปิด Modal เดิม
4. ครูเลือกวิชามาตรฐานหรือกรอกชื่อวิชาเองได้
5. ครูเลือกระดับชั้นจากรายการมาตรฐานหรือกรอกค่าอื่นได้
6. ครูกำหนดเลขห้องและเห็น preview เช่น `1/13` ได้ทันที
7. การ์ดห้องใช้ไอคอนเลขห้องแบบมินิมอลแทนไอคอนการ์ตูน
8. มีธีมหลัก 16 สีและแสดงผลสม่ำเสมอในรายการห้องกับหน้าห้อง
9. รายงานรวมหลายห้องยังกรองวิชามาตรฐานและวิชากำหนดเองได้ถูกต้อง
10. ห้องเดิมยังเปิดและแก้ไขได้โดยไม่สูญเสียข้อมูล
11. Tests, typecheck, i18n และ production build ผ่านก่อน Deploy
12. ไม่มี Deploy จนกว่าจะได้รับอนุมัติชัดเจน

## 7. Validation Record

- Implementation: completed through Phase A-H (2026-12-02)
- Automated tests: targeted 22/22 passed; classroom core 122/122 passed
- ESLint: passed for changed TypeScript files (Prisma schema ignored by ESLint config)
- TypeScript: `tsc --noEmit` and `predev` passed
- i18n: check passed (report-only findings remain in the repository baseline)
- Prisma validation: passed; Prisma Client regenerated
- Production build: passed; settings route included in build output
- Manual QA: pending
- Deploy: not performed

## 8. Risks And Mitigations

### Custom subject naming

ชื่อวิชาที่ครูพิมพ์ต่างกันเล็กน้อยอาจแยกรายงานเป็นคนละวิชา ต้อง normalize สำหรับ grouping แต่เก็บ display name เดิมไว้แสดงผล

### Existing classroom grade values

ข้อมูลเดิมอาจใช้รูปแบบระดับชั้นที่ไม่อยู่ในรายการใหม่ ต้องรองรับเป็น custom value แทนการตัดทิ้ง

### Legacy emoji/image

การลบ field ทันทีเสี่ยงกระทบข้อมูลเดิม จึงลบเฉพาะ UI ก่อน และคง compatibility fallback จนกว่าจะมี migration แยก

### Destructive actions

เมนูสามจุดทำให้ปุ่มลบเข้าถึงง่ายขึ้น จึงต้องแยกสี destructive, มีคำเตือนชัด และยืนยันสองขั้น

### Report grouping

ห้ามใช้ชื่อที่แสดงเพียงอย่างเดียวเป็น identity ของวิชามาตรฐาน ต้องใช้ canonical id และ normalized custom key แยกกัน

