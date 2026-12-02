# แผนปรับ Teacher Dashboard เป็นศูนย์บัญชาการครู

วันที่จัดทำ: 2 ธันวาคม 2569 (2026-12-02)
สถานะ: implementation และ responsive QA ผ่าน; production build ผ่าน; known full-suite failures, browser accessibility QA และ rollout gates ยังเปิดอยู่
เจ้าของขอบเขต: Teacher Dashboard / GameEdu Web
เอกสารนี้ใช้แทนแนวทางออกแบบ Dashboard ใน `docs/dashboard-redesign-plan.md` สำหรับงานรอบใหม่ โดยเก็บเอกสารเดิมไว้เป็นประวัติ

## 1. เป้าหมาย

เปลี่ยนหน้า `/dashboard` จากหน้าเมนูแบบเกมและการ์ดภาพขนาดใหญ่ ให้เป็นศูนย์บัญชาการที่ช่วยครูตอบคำถามได้ทันทีว่า:

1. วันนี้มีอะไรต้องจัดการ
2. งานใดกำลังดำเนินการหรือใกล้ครบกำหนด
3. นักเรียนหรือชั้นเรียนใดต้องติดตาม
4. จะสร้างงาน ชุดคำถาม เปิดชั้นเรียน หรือดูรายงานจากตรงไหน

Dashboard ใหม่ต้องรักษาธีมสีและโลโก้ TeachPlayEdu เดิม ไม่สร้างแบรนด์ใหม่ และไม่เพิ่มระบบเกมเก่ากลับมา

## 2. หลักการตัดสินใจ

- ใช้ข้อมูลจริงจาก service/API ที่มีอยู่ ห้ามแสดงตัวเลขจำลองใน production
- ให้ “สิ่งที่ครูต้องทำต่อ” สำคัญกว่าเมนูและข่าวประชาสัมพันธ์
- มี Primary Action เด่นเพียงหนึ่งรายการต่อ viewport
- ใช้สีแบรนด์เพื่อสร้างลำดับสายตา ไม่ใช้สีสดเต็มพื้นที่ทุกการ์ด
- ใช้ Lucide icon ชุดเดียวกันแทน mascot และภาพตัวละคร
- Server Component โหลดข้อมูลและตรวจสิทธิ์ ส่วน Client Component ดูแล interaction เท่านั้น
- ใช้ `Link` สำหรับ navigation และ `button` สำหรับ action
- รองรับภาษาไทย/อังกฤษ มือถือ คีย์บอร์ด และ reduced motion
- Civilization Idle อยู่เฉพาะ Student Portal และไม่แสดงบน Teacher Dashboard

## 3. สิ่งที่ไม่รวมในงานนี้

- ไม่ออกแบบ Student Dashboard ใหม่
- ไม่แก้ Lesson Builder, Course Builder หรือ Classroom Dashboard ทั้งระบบ
- ไม่เพิ่ม Gold, Shop, Quest, Battle, Negamon หรือระบบเกมเก่า
- ไม่เปลี่ยน Prisma schema เว้นแต่ตรวจแล้วไม่มีวิธีใช้ข้อมูลจาก service ปัจจุบันจริง ๆ
- ไม่เปลี่ยนโลโก้หรือชื่อ TeachPlayEdu
- ไม่เปิดใช้ Next.js Cache Components ในงานนี้

## 4. Brand System ที่ต้องรักษา

แหล่งอ้างอิงหลัก: `src/app/globals.css`, `src/lib/brand-assets.ts` และ `public/brand/teach-play-edu-logo.png`

| Token | ค่า | การใช้งานใน Dashboard ใหม่ |
|---|---:|---|
| Sidebar เดิม | `oklch(0.22 0.07 300)` (plum) | คงธีม Sidebar ที่ใช้อยู่จริง |
| `brand-navy` | `#0A1128` | heading และข้อความสำคัญ |
| `brand-pink` | `#F43F8A` | Primary CTA, active accent, badge สำคัญ |
| `brand-cyan` | `#22D3EE` | Focus ring, information accent |
| `brand-yellow` | `#FDE047` | Warning highlight บนพื้นเข้ม/สีข้อความที่ผ่าน contrast |
| `brand-surface` | `#F5F3FF` | พื้นหลังหลักแบบอ่อน |
| White | `#FFFFFF` | Panel, row และ card surface |

### กติกาการใช้สี

- [x] รักษาสี Sidebar plum ตามธีมเว็บไซต์จริง (ไม่เปลี่ยนเป็น Navy)
- [ ] ใช้ `brand-pink` กับ Primary CTA และ active state เท่านั้น
- [x] ใช้ `brand-cyan` กับ focus/ข้อมูลประกอบ ไม่ใช้เป็นพื้นการ์ดขนาดใหญ่
- [ ] ใช้ emerald/amber/rose เฉพาะ success/warning/error
- [ ] ไม่ใช้สีหมวดหลายสีเป็นพื้นเต็มการ์ดในแถวเดียว
- [ ] ตรวจ contrast ข้อความและไอคอนอย่างน้อย WCAG AA
- [ ] ห้าม hardcode สีใหม่ หาก token เดิมรองรับได้

## 5. Logo และ Brand Lockup

โลโก้จริงอยู่ที่ `public/brand/teach-play-edu-logo.png` และเรียกผ่าน `BrandLogo`

### ปัญหาที่ต้องแก้

- ไฟล์โลโก้จริงเป็นสี่เหลี่ยมจัตุรัส แต่ `BrandLogo` ประกาศ intrinsic size เป็น `320×100`
- โลโก้มีรายละเอียดมาก เมื่อย่อเหลือประมาณ 40px จะอ่านชื่อบนภาพได้ยาก
- Sidebar แสดงทั้งภาพโลโก้และข้อความชื่อระบบ จึงต้องกำหนด lockup ให้ชัด

### แนวทาง

- [x] ตรวจขนาดไฟล์จริงและแก้ `width`/`height` ใน `brand-logo.tsx` ให้ตรงอัตราส่วน
- [x] Desktop Sidebar แสดงโลโก้ TeachPlayEdu พร้อมข้อความแบรนด์
- [x] Mobile Topbar ใช้โลโก้ 32px พร้อมชื่อที่ไม่ล้น
- [x] แสดงโลโก้เพียงตำแหน่งเดียวบน Desktop
- [x] รักษา `alt="TeachPlayEdu"`
- [ ] โลโก้ต้องไม่ถูกบีบ ยืด ครอบ หรือตัดส่วนสำคัญ
- [ ] ไม่ใช้โลโก้เป็นภาพพื้นหลังหรือ watermark ของ Dashboard

## 6. Information Architecture เป้าหมาย

```text
Dashboard Header
├─ สวัสดี คุณครู
├─ ภาพรวมการสอนวันนี้
└─ Primary CTA: สร้างงานให้นักเรียน

KPI
├─ ชั้นเรียน
├─ นักเรียน
├─ ชุดคำถาม
└─ สิ่งที่ต้องจัดการ

Primary Work Area
├─ ทำงานต่อ
└─ สิ่งที่ต้องจัดการ

Quick Actions
├─ สร้างงาน
├─ สร้างชุดคำถาม
├─ เปิดชั้นเรียน
└─ ดูรายงาน

Supporting Information
├─ ชั้นเรียนล่าสุด
└─ ข่าวสารและการอัปเดต
```

## 7. Layout เป้าหมาย

```text
┌ Sidebar ───────┬──────────────────────────────────────────────────┐
│ Logo + Brand   │ สวัสดี คุณครู              [+ สร้างงานให้นักเรียน] │
│ Navigation     │ ภาพรวมการสอนวันนี้                              │
│                ├────────┬────────┬────────┬───────────────────────┤
│                │ ห้องเรียน│ นักเรียน │ ชุดคำถาม │ ต้องจัดการ          │
│                ├───────────────────────┬──────────────────────────┤
│                │ ทำงานต่อ              │ สิ่งที่ต้องจัดการ          │
│                ├───────────────────────┴──────────────────────────┤
│                │ ทางลัด 4 รายการ                                  │
│                ├───────────────────────┬──────────────────────────┤
│                │ ชั้นเรียนล่าสุด        │ ข่าวสารและการอัปเดต        │
└────────────────┴───────────────────────┴──────────────────────────┘
```

## 8. Data Contract และการใช้ข้อมูล

### ข้อมูลที่มีอยู่แล้ว

- `getTeacherDashboardSummary()` มีจำนวนชุดคำถาม ชั้นเรียน นักเรียน และรายการทำงานต่อ
- `get-teacher-overview` มีจำนวนชั้นเรียน นักเรียน การเช็กชื่อ และการส่งงานที่ขาด
- Assignment overview มี overdue, due soon และ missing submissions
- Teacher news มีข้อมูลข่าวสารตาม plan

### กติกา

- [ ] ตรวจ authorization ฝั่ง server ก่อนอ่านข้อมูลครู
- [ ] รวม query ที่เป็นอิสระด้วย `Promise.all`
- [ ] ใช้ service เดิมก่อนสร้าง query ใหม่
- [ ] หลีกเลี่ยงการ fetch ซ้ำจาก client หาก page โหลดข้อมูลเดียวกันจาก server ได้
- [ ] แต่ละ KPI ต้องมี fallback โดยไม่ทำให้ทั้ง Dashboard ล้ม
- [ ] วันที่ใช้ `Intl.DateTimeFormat` หรือ `toLocaleDateString(locale, ...)`
- [ ] ตัวเลขใช้ `Intl.NumberFormat` หรือ `toLocaleString(locale)`
- [ ] ระบุ empty, loading และ error state ของทุกส่วน
- [ ] ไม่มีข้อมูลรางวัล token, mission หรือ game history บน Teacher Dashboard

## 9. แผนดำเนินงานพร้อมเช็กลิสต์

### Phase 0 — Baseline และขอบเขต

เป้าหมาย: บันทึกสภาพเดิมและป้องกันการแก้ส่วนที่ไม่เกี่ยวข้อง

- [ ] เปิด `/dashboard` ด้วยบัญชีครูที่มีข้อมูลจริง
- [ ] บันทึกภาพ Desktop 1536px, Tablet 768px และ Mobile 375px
- [ ] ตรวจว่า production และ workspace ใช้ revision เดียวกันหรือบันทึกความแตกต่าง
- [ ] บันทึกเส้นทางของทุก CTA ปัจจุบัน
- [ ] ตรวจข้อมูลที่ `getTeacherDashboardSummary` และ teacher overview คืนจริง
- [ ] ระบุ feature flags ที่กระทบเมนู Dashboard
- [ ] ยืนยันว่า Civilization Idle ไม่เกี่ยวกับ Teacher Dashboard
- [ ] รัน baseline checks ก่อนแก้โค้ด

```bash
npm run predev
npm run check:i18n
npm run check:classroom-core
npm run check:assignment-quiz
git diff --check
```

**Gate Phase 0**

- [ ] มีภาพ baseline ครบ 3 viewport
- [ ] ทราบ data source และ route ของทุกส่วนที่จะคงไว้
- [ ] ไม่มี requirement ที่ต้องคืนระบบเกมเก่า

### Phase 1 — Brand Shell และ Logo

เป้าหมาย: ทำให้ Sidebar, Topbar, สี และโลโก้ถูกต้องก่อนเปลี่ยนเนื้อหา

ไฟล์หลัก:

- `src/components/layout/brand-logo.tsx`
- `src/components/layout/sidebar.tsx`
- `src/components/layout/topbar.tsx`
- `src/app/globals.css`

เช็กลิสต์:

- [x] แก้ intrinsic ratio ของโลโก้ให้ตรงไฟล์จริง
- [ ] กำหนด logo size สำหรับ Desktop/Mobile
- [x] รักษาชื่อ `TeachPlayEdu` และ alt text
- [x] รักษาสี Sidebar plum ตามธีมปัจจุบัน
- [ ] ใช้ Brand Pink เฉพาะ Primary CTA/active accent
- [ ] ใช้ Brand Surface เป็นพื้นหลังหน้า
- [x] ทำ focus ring ด้วย Brand Cyan
- [ ] ลด animation จุดกระพริบหรือ decorative motion ที่ไม่ช่วยงาน
- [ ] ตรวจ Sidebar ไม่ตัดข้อความภาษาไทยและอังกฤษ

**Gate Phase 1**

- [x] โลโก้ไม่บิดเบี้ยวจากภาพตรวจ Desktop/Tablet/Mobile
- [x] ไม่มีโลโก้ซ้ำบน Desktop
- [ ] สีที่เพิ่มใหม่อ้างผ่าน token
- [ ] Contrast ผ่าน WCAG AA

### Phase 2 — ถอด Game UI และ Content เก่า

เป้าหมาย: เอาองค์ประกอบที่ขัดกับระบบปัจจุบันออกก่อนประกอบ Dashboard ใหม่

ไฟล์หลัก:

- `src/app/dashboard/page.tsx`
- `src/components/dashboard/dashboard-content.tsx`
- `src/components/dashboard/quick-actions.tsx`
- `src/components/dashboard/dashboard-menu-hero-card.tsx`
- `src/components/dashboard/dashboard-menu-tile.tsx`
- `src/components/dashboard/top-insights.tsx`
- `src/lib/dashboard-menu-assets.ts`
- `src/lib/translations.ts`

เช็กลิสต์:

- [x] ลบ Hero “เริ่มเล่นเกม” จาก Teacher Dashboard
- [x] แยก `gamePlay`, `heroHostGame` และข้อความเกมออกจาก teacher flow
- [x] ลบ mascot/character images จาก Teacher Dashboard
- [x] ลบ Daily Missions และ reward/token UI
- [x] หยุด query `teacherMission` ที่ใช้เฉพาะหน้า Dashboard
- [x] เก็บ Teacher News ใน neutral surface
- [x] ตรวจ Student Dashboard regression ด้วย component test และ `check:student-dashboard`
- [ ] ไม่ลบ asset ที่ยังมีผู้ใช้งานอื่นโดยไม่ค้น reference ก่อน
- [ ] ลบ import และ translation key ที่ไม่มีผู้ใช้แล้วอย่างปลอดภัย

**Gate Phase 2**

- [ ] ไม่พบคำหรือภาพ Game/Quest/Gold/Battle/Negamon บน Teacher Dashboard
- [ ] ไม่มี mission/reward data request จาก `/dashboard`
- [ ] เส้นทาง Student Portal ยังทำงานตามเดิม

### Phase 3 — Header และ KPI

เป้าหมาย: ให้ครูเข้าใจสถานะสำคัญได้ภายในหน้าจอแรก

เช็กลิสต์:

- [x] เพิ่ม heading `สวัสดี คุณครู` และ subtitle ภาพรวมงานประจำวัน
- [x] ใช้ชื่อผู้ใช้เมื่อมีข้อมูล และมี fallback ที่ไม่แสดงค่าว่าง
- [x] เพิ่ม Primary CTA `สร้างชุดคำถาม` (route ที่มีอยู่จริง)
- [x] CTA ใช้ Brand Pink และมีเพียงปุ่มเดียวที่เด่นที่สุด
- [x] KPI ชั้นเรียนเชื่อม `/dashboard/classrooms`
- [x] KPI นักเรียนเชื่อม `/dashboard/classrooms`
- [x] KPI ชุดคำถามเชื่อม `/dashboard/my-sets`
- [x] KPI สิ่งที่ต้องจัดการใช้ข้อมูล attendance/submission จริง
- [ ] ตัวเลขใช้ tabular numerals และ locale ที่ถูกต้อง
- [x] รองรับค่า 0, ตัวเลขยาว และ data source ล้มบางส่วน
- [x] KPI เป็น `Link` และมี hover/focus state

**Gate Phase 3**

- [ ] Desktop เห็น Header + KPI ทั้งหมดโดยไม่เลื่อน
- [ ] Mobile KPI ไม่เกิด horizontal scroll
- [ ] ไม่มีตัวเลขจำลองหรือค่าที่ไม่มีแหล่งข้อมูล

### Phase 4 — ทำงานต่อและสิ่งที่ต้องจัดการ

เป้าหมาย: ให้ Dashboard ช่วยตัดสินใจ ไม่ใช่แค่เป็นเมนู

เช็กลิสต์ฝั่ง “ทำงานต่อ”:

- [x] ใช้ `pendingItems` จาก summary เดิม
- [x] แสดงชนิดรายการ ชื่อ และวันที่แก้ล่าสุด
- [x] จำกัดจำนวนรายการบน Dashboard
- [x] มี empty state ที่ชวนเริ่มงานใหม่
- [x] ชื่อยาวใช้ truncate

เช็กลิสต์ฝั่ง “สิ่งที่ต้องจัดการ”:

- [x] แสดง deadline ของงานที่ยังขาดส่งและทำเครื่องหมายเลยกำหนด/ใกล้ครบกำหนด
- [x] แสดง missing submissions
- [x] แสดงการเช็กชื่อที่ยังไม่ครบเมื่อข้อมูลรองรับ
- [x] แต่ละรายการกดไปยังหน้าชั้นเรียนเพื่อจัดการต่อ
- [ ] แยก warning/error ด้วยสีสถานะ ไม่ใช้ Brand Pink แทนทุกสถานะ
- [x] ใช้ข้อมูลจาก teacher overview ที่มีอยู่

**Gate Phase 4**

- [ ] ครูเข้าถึงงานสำคัญจาก Dashboard ได้ภายใน 1 คลิก
- [ ] Empty/error state ไม่ทำให้โครงหน้าแตก
- [ ] ไม่มี fetch ซ้ำโดยไม่มีเหตุผล

### Phase 5 — Quick Actions

เป้าหมาย: ลดเมนูขนาดใหญ่ให้เหลือทางลัดหลักที่สแกนง่าย

รายการหลัก:

1. จัดการชุดคำถาม
2. เปิดชั้นเรียน
3. จัดการบทเรียน
4. ดูรายงาน

เช็กลิสต์:

- [x] ใช้ Lucide icon ชุดเดียวกัน
- [x] ใช้ card สีขาว ขอบอ่อน และ accent จาก Brand Pink/Cyan
- [x] ไม่ใช้ภาพตัวละคร
- [x] ใช้ `Link` สำหรับ navigation
- [x] มี label และคำอธิบายสั้น
- [x] รองรับชื่อภาษาอังกฤษที่ยาวด้วย truncate
- [x] Desktop แสดง 4 คอลัมน์, Tablet 2×2, Mobile 1 คอลัมน์
- [x] เมนูรอง เช่น ตั้งค่าและคลังสื่อยังอยู่ใน Sidebar
- [ ] ตรวจ feature flag และ locked state ที่ยังจำเป็น

**Gate Phase 5**

- [x] ทุก Quick Action ไป route ที่ถูกต้อง (ยืนยัน route จากโค้ดและ component test)
- [ ] Cmd/Ctrl+Click และเปิดแท็บใหม่ได้
- [ ] ไม่มี `div role="button"` สำหรับ navigation

### Phase 6 — ชั้นเรียนล่าสุดและข่าวสาร

เป้าหมาย: แสดงข้อมูลสนับสนุนโดยไม่แย่งความสำคัญจากงานหลัก

เช็กลิสต์:

- [ ] ชั้นเรียนล่าสุดแสดงชื่อ จำนวนผู้เรียน งานที่เปิด และงานที่ต้องตรวจเมื่อมีข้อมูล
- [x] จำกัดรายการและมีลิงก์ `ดูชั้นเรียนทั้งหมด`
- [x] Teacher News ใช้ neutral white surface
- [x] ข่าวไม่มี mascot/reward styling
- [x] วันที่ข่าวใช้ locale ของผู้ใช้
- [x] ข่าวยาวใช้ line-clamp
- [ ] Empty state ไม่แสดงพื้นที่สีขนาดใหญ่โดยไม่มีเนื้อหา

**Gate Phase 6**

- [ ] ข้อมูลสนับสนุนอยู่ใต้ Primary Work Area
- [ ] News ไม่เป็นองค์ประกอบที่เด่นกว่างานค้าง

### Phase 7 — Responsive, Accessibility และ Motion

เช็กลิสต์ Responsive:

- [x] 1536px: ตรวจภาพและไม่พบ overflow
- [x] 1280px: ตรวจภาพและไม่พบข้อความหรือปุ่มเบียดกัน
- [x] 768px: KPI 2×2 และ panel เรียงตามลำดับ
- [x] 375px: document scroll width เท่ากับ viewport ไม่มี horizontal scroll
- [x] Mobile navigation, logo, search, account controls และ Primary CTA ไม่ชนกัน
- [ ] รองรับ safe area บนอุปกรณ์มือถือ

เช็กลิสต์ Accessibility:

- [x] มี heading hierarchy ที่ถูกต้อง เริ่มจาก `h1`
- [x] Navigation ใช้ `Link`; ไม่มี action แบบฟอร์มในส่วน Dashboard ใหม่
- [ ] Icon-only button มี `aria-label`
- [x] Decorative icons ใช้ `aria-hidden="true"`
- [x] ทุก interactive element มี visible `focus-visible`
- [ ] ลำดับ Tab ตรงกับลำดับสายตา
- [ ] Contrast ผ่าน WCAG AA
- [ ] สถานะ asynchronous ที่สำคัญใช้ `aria-live` เมื่อเหมาะสม
- [ ] ตรวจที่ 200% zoom

เช็กลิสต์ Motion:

- [ ] ใช้ motion เฉพาะ feedback หรือ section entrance ที่จำเป็น
- [ ] หยุด infinite decorative animation
- [x] รองรับ `prefers-reduced-motion` ผ่าน global stylesheet
- [x] ไม่ใช้ `transition-all`
- [ ] Animate เฉพาะ transform/opacity เมื่อทำได้

**Gate Phase 7**

- [ ] Keyboard ใช้งาน flow หลักได้ครบ
- [ ] Reduced motion ไม่มี animation วนซ้ำ
- [ ] ทุก viewport ผ่าน visual review

### Phase 8 — Tests, QA และ Rollout

Automated checks:

```bash
npm run predev
npm run lint
npm run check:i18n
npm run check:classroom-core
npm run check:assignment-quiz
npm run check:student-dashboard
npm test
npm run build
git diff --check
```

เช็กลิสต์ Automated:

- [x] เพิ่ม regression test ของ Dashboard content
- [ ] ทดสอบ fallback เมื่อ query บางตัวล้ม
- [x] ทดสอบ Quick Action href
- [x] ทดสอบ role ครูและ student regression
- [x] ทดสอบ empty state
- [x] ทดสอบ TH/EN ด้วย i18n regression test
- [x] TypeScript ผ่าน (`npm run predev`)
- [x] Lint ผ่านแบบเจาะจง; full lint ไม่มี error แต่มี warning เดิม 31 จุด
- [x] Production build ผ่านด้วย `npx next build --webpack` (TypeScript, 111 static pages และ route collection ผ่าน)
- [x] `git diff --check` ผ่านสำหรับไฟล์งานนี้

เช็กลิสต์ Manual QA:

- [ ] ครูใหม่ที่ยังไม่มีชั้นเรียน
- [ ] ครูที่มี 1 ชั้นเรียนและข้อมูลน้อย
- [x] ครูที่มีหลายชั้นเรียนและชื่อยาว (QA preview data)
- [x] งานใกล้ครบกำหนดและขาดส่ง (QA preview data)
- [ ] ไม่มีงานต้องจัดการ
- [ ] Teacher News ว่างและมีหลายรายการ
- [ ] สลับภาษา TH/EN
- [ ] ใช้คีย์บอร์ดอย่างเดียว
- [ ] เปิด reduced motion
- [ ] Zoom 200%
- [ ] ทดสอบ Chrome และ Edge
- [x] ตรวจ Chrome ที่ Mobile 375px, Tablet 768px, Desktop 1280/1536px

Rollout:

- [ ] เก็บภาพก่อน/หลังใน viewport เดียวกัน
- [ ] ตรวจ production env และ feature flags
- [ ] Deploy ไป staging/preview ก่อน production
- [ ] Smoke test auth, classroom, assignment และ report links
- [ ] ตรวจ browser console ไม่มี error ใหม่
- [ ] เตรียม rollback เป็น revision ก่อนหน้า
- [ ] บันทึกข้อจำกัดหรือรายการติดตามหลัง deploy

## 10. ไฟล์ที่คาดว่าจะเกี่ยวข้อง

### Brand และ Layout

- `src/app/globals.css`
- `src/app/dashboard/layout.tsx`
- `src/components/layout/brand-logo.tsx`
- `src/components/layout/sidebar.tsx`
- `src/components/layout/topbar.tsx`

### Dashboard

- `src/app/dashboard/page.tsx`
- `src/components/dashboard/dashboard-content.tsx`
- `src/components/dashboard/dashboard-kpi-row.tsx`
- `src/components/dashboard/dashboard-continue-working.tsx`
- `src/components/dashboard/quick-actions.tsx`
- `src/components/dashboard/top-insights.tsx`
- `src/components/dashboard/teacher-command-center.tsx`
- `src/lib/services/teacher/get-teacher-dashboard-summary.ts`
- `src/lib/services/teacher/get-teacher-overview.ts`
- `src/lib/navigation/dashboard-nav.ts`
- `src/lib/translations.ts`

### Candidates สำหรับลบหรือเลิกใช้หลังตรวจ reference

- `src/components/dashboard/dashboard-menu-hero-card.tsx`
- `src/components/dashboard/dashboard-menu-tile.tsx`
- teacher-only usage ใน `src/lib/dashboard-menu-assets.ts`
- mission rendering ใน `src/components/dashboard/top-insights.tsx`

ห้ามลบไฟล์ candidate จนกว่าจะใช้ `rg` ตรวจผู้เรียกทั้งหมดและยืนยันว่า Student Portal หรือหน้าอื่นไม่ใช้งาน

## 11. Definition of Done

งานถือว่าเสร็จเมื่อ:

- [ ] Dashboard ไม่มี Hero เกม, mascot, missions หรือ reward token
- [ ] ใช้โลโก้ TeachPlayEdu จริงโดยไม่บิดเบี้ยว
- [ ] ใช้สีตาม Brand System และ contrast ผ่าน
- [ ] ครูเห็น KPI และสิ่งที่ต้องจัดการในหน้าจอแรก
- [ ] งานสำคัญเข้าถึงได้ภายใน 1 คลิก
- [ ] Quick Actions เหลือรายการหลักที่ชัดเจน
- [ ] TH/EN, mobile, keyboard และ reduced motion ทำงาน
- [ ] ไม่มี Student Portal/Civilization Idle regression
- [ ] Focused checks, test, lint, build และ `git diff --check` ผ่านจริง
- [ ] มีภาพ Before/After และบันทึกผล Manual QA

## 12. บันทึกความคืบหน้า

ให้ผู้พัฒนาอัปเดตส่วนนี้เมื่อปิดแต่ละ Phase ห้ามติ๊กเสร็จหากยังไม่ได้ตรวจ Gate

| วันที่ | Phase | ผู้ดำเนินการ | ผลลัพธ์ | คำสั่งตรวจสอบ | หมายเหตุ |
|---|---|---|---|---|---|
| 2026-12-02 | Implementation + QA | Codex | ปรับ Dashboard ครูและ Topbar responsive; แก้ grid overflow ที่ 375px; ต่อ attendance/submission/deadline, TH/EN, logo ratio, role checks และ regression tests | Chrome screenshots + DOM widths ที่ 1536/1280/768/375 (ไม่มี overflow); `predev`; focused lint; 37 focused tests; `check:student-dashboard` (29 tests); clean production build ด้วย Webpack + server TypeScript; `git diff --check` | Full `check:i18n` มี hardcoded strings เดิมหลายไฟล์; full test ล้ม 10 tests/3 suites จากไฟล์ economy/Negamon/history ที่ถูกลบและ reward behavior ที่ retire ก่อนงานนี้; full lint ไม่มี error แต่มี 31 warnings; keyboard-only/zoom 200%/Edge, real-account/empty data และ before-after comparison ยังไม่ทำ |
| 2026-12-03 | ตรวจ staging ก่อน deploy | Codex | พบ Render service `teach-play-edu-line-staging` ที่ผูก branch `codex/staging-release-readiness`; commit ล่าสุดบน remote ตรงกับ local HEAD; Prisma schema ไม่เปลี่ยน | `render services`, `render deploys list`, `git ls-remote`, `git diff --quiet -- prisma/schema.prisma` | Workspace มี 260 ไฟล์เปลี่ยน (226 ลบ, 29 แก้, 5 ใหม่); auto review ปฏิเสธคำสั่งอ่าน Render env vars เพราะอาจเข้าถึง secret จึงยังยืนยันไม่ได้ว่า `DATABASE_URL` ของ staging แยกจาก production; service มี pre-deploy `prisma db push` จึงรอการยืนยันก่อน push |

## 13. Skills ที่ต้องใช้ระหว่างพัฒนา

- `ui-designer` — composition, responsive, theme และ motion
- `web-design-guidelines` — accessibility และ interface audit
- `classroom-teacher` — workflow และข้อมูลที่ครูต้องใช้
- `nextjs` + `vercel-react-best-practices` — Server/Client boundary และ performance
- `auth-expert` — session, authorization และข้อมูลผู้ใช้
- `testing-qa` + `webapp-testing` — regression, browser flow และ visual QA
