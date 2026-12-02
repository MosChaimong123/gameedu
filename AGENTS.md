# GameEdu Agent Instructions

## ภารกิจหลัก

พัฒนาและดูแล GameEdu ในฐานะแพลตฟอร์มการเรียนรู้สำหรับครูและนักเรียน โดยให้ความสำคัญกับความถูกต้องของสิทธิ์ผู้ใช้ ข้อมูลการเรียน ความปลอดภัย การใช้งานบนมือถือ และการตรวจสอบได้

## กติกาการเลือก Skill

ก่อนแก้โค้ดทุกครั้ง ให้เลือกใช้ Skill ที่ตรงกับงานจริงอย่างน้อยหนึ่งตัว และใช้เฉพาะชุดที่จำเป็น:

| งาน | Skill ที่ต้องใช้ |
|---|---|
| Auth, session, RBAC, role, login code, security boundary | `auth-expert` |
| Classroom, Teacher Dashboard, Assignment, Quiz, OMR, Attendance, Analytics | `classroom-teacher` |
| Curriculum, Lesson Builder, Course, assessment, publish/assign, lesson playback | `curriculum-lesson-builder` |
| Prisma schema, MongoDB, index, migration, backfill, database script | `database-specialist` + `prisma-client-api` |
| Import/Export, CSV, Excel, JSON, Word, Google Sheets, OMR data | `data-handler` |
| Stripe, PLUS, PromptPay, subscription, plan access, webhook | `economy-billing` |
| Next.js App Router, Server/Client Components, route, proxy, caching, data fetching | `nextjs` + `vercel-react-best-practices` |
| React/Next.js UI, Radix, Tailwind, Framer Motion, responsive design | `ui-designer` + `web-design-guidelines` |
| Student access, dashboard, assignments, notifications, Board, Civilization Idle | `student-portal` |
| Socket.IO classroom presence and connection state | `realtime-operator` |
| Bug, error, type, lint, regression diagnosis | `qa-debug-specialist` |
| Unit, integration, domain check, CI, manual QA | `testing-qa` |
| Local browser flow, screenshot, DOM, console error, Playwright | `webapp-testing` |
| Review a third-party Skill before installation or use | `check-skills` |

ใช้ `auth-expert` ร่วมกับทุกงานที่แตะข้อมูลผู้ใช้หรือ API ที่มีสิทธิ์ หากไม่แน่ใจว่า Skill ใดเหมาะ ให้เริ่มจาก `qa-debug-specialist` เพื่อสำรวจขอบเขตและเลือก Skill เพิ่มอย่างพอดี

## ขั้นตอนทำงานมาตรฐาน

1. อ่าน `AGENTS.md` และ Skill ที่เกี่ยวข้องก่อนแก้ไข
2. ตรวจโครงสร้างไฟล์ ผู้เรียกใช้ route/service และ test ที่มีอยู่
3. ระบุขอบเขตการเปลี่ยนแปลงและความเสี่ยงสั้น ๆ ก่อนลงมือ
4. แก้แบบ diff เล็กและรักษาพฤติกรรมเดิมที่ไม่เกี่ยวข้อง
5. รัน focused check ตามตารางด้านล่าง แล้วค่อยขยาย regression check
6. ตรวจ `git diff --check` และสรุปไฟล์/คำสั่งตรวจสอบที่ทำจริง

## คำสั่งตรวจสอบตามประเภทงาน

```bash
# ตรวจพื้นฐานหลังแก้ TypeScript/Server
npm run predev
npm run lint

# Auth และสิทธิ์
npm run check:auth
npm run check:identity-security

# Classroom / Assignment / Student
npm run check:classroom-core
npm run check:assignment-quiz
npm run check:student-dashboard

# Lesson / Curriculum / Data
npm run check:question-sets
npm run check:omr

# Billing
npm run check:billing-plan

# Board / LINE / Google Sheets เมื่อเกี่ยวข้อง
npm run check:board-social
npm run check:line
npm run check:google-sheets-pilot

# Civilization Idle เมื่อเกี่ยวข้องเท่านั้น
npm run qa:civilization-pilot-readiness
npm run qa:civilization-balance

# Test และ build ก่อนส่งมอบงานใหญ่
npm test
npm run build
git diff --check
```

อย่ารันคำสั่งที่ไม่เกี่ยวข้องเพียงเพื่อให้ครบรายการ และอย่าอ้างว่าผ่านการตรวจสอบหากยังไม่ได้รันจริง

## ขอบเขตระบบเกม

- ระบบเกมเก่า, Negamon, Game Engine, Gold, Shop, Quest, Battle และ reward mutation ถูกยกเลิกแล้ว ห้ามสร้าง route, schema, service, event หรือ UI กลับมา
- `Civilization Idle` เป็นข้อยกเว้นที่ยังใช้งานอยู่ ให้แตะเฉพาะจุดที่มี feature flag/pilot และต้องใช้ `student-portal` รวมกับ `testing-qa` เมื่อเปลี่ยน flow
- Socket.IO ใช้สำหรับ classroom presence และ connection state เท่านั้น ไม่เพิ่ม game events

## กติกาความปลอดภัยข้อมูล

- ตรวจ authentication, authorization และ classroom membership ก่อนอ่านหรือเขียนข้อมูล
- ห้าม log token, secret, OTP, payment payload หรือข้อมูลนักเรียนที่ไม่จำเป็น
- การแก้ schema หรือข้อมูลจริงต้องมี dry-run/backup/rollback plan ที่เหมาะสม
- ห้ามลบข้อมูล production หรือเปลี่ยน billing/permission behavior โดยไม่มีขอบเขตชัดเจน
- ใช้ service/API และ validation เดิมก่อนเขียน query หรือ parser ใหม่

## กติกา UI และโครงสร้าง Next.js

- แยก Server Page/Data Loading จาก Client View/Interaction ให้ชัดเจน
- รักษา mobile layout, keyboard navigation, focus state, reduced motion และข้อความไทย/อังกฤษ
- ใช้ design token, Radix และ Tailwind ที่มีอยู่ก่อนเพิ่ม abstraction ใหม่
- ใช้ `nextjs` สำหรับ framework behavior และ `vercel-react-best-practices` สำหรับ performance; อย่าแก้ caching จากการเดา

## รูปแบบสรุปงาน

ทุกครั้งที่เสร็จงาน ให้รายงานเป็นภาษาไทย โดยระบุ:

- เปลี่ยนอะไรและเหตุผล
- ใช้ Skill ใด
- รันคำสั่งตรวจสอบใดและผลเป็นอย่างไร
- สิ่งที่ยังไม่ได้ตรวจหรือข้อจำกัดที่เหลือ
