# Runbook: ถอด Socket.IO แล้วแก้ Google OAuth และความเสถียรบน Render

## เป้าหมายและลำดับ

1. ถอด Socket.IO ออกจากแอปและปรับหน้าที่อ้างอิงสถานะ real-time ให้แสดงข้อมูลถูกต้อง
2. ระบุเหตุที่ Google OAuth ปฏิเสธได้โดยไม่เปิดเผยข้อมูลลับ และแก้ข้อความที่ผู้ใช้เห็น
3. ตรวจเหตุรีสตาร์ตและทรัพยากรบน Render จากหลักฐานจริง

ทำทีละส่วนและตรวจรับก่อนเริ่มส่วนถัดไป ห้ามสรุปว่า Socket.IO เป็นเหตุให้เครื่องรีสตาร์ตหรือ Google OAuth ล้มเหลวจาก log ที่มีอยู่ นโยบายสิทธิ์ผู้ใช้ การบันทึกคะแนน และข้อมูลนักเรียนต้องคงเดิม

## หลักฐานปัจจุบัน

- `server.ts` สร้าง Socket.IO server และรับ connection แต่ไม่มี handler ของ `join-classroom`, `leave-classroom` หรือ `classroom-update` และไม่มีจุดส่ง `classroom-event`
- `src/app/layout.tsx` ครอบทุกหน้าด้วย `SocketProvider` จึงสร้าง connection แม้หน้าที่ไม่ใช้ห้องเรียน
- หน้าครู/นักเรียน/กระดานยังส่ง event และแสดงสถานะออนไลน์; ต้องตรวจผลกระทบก่อนลบ
- log มี `Session ID unknown`, `google_signup_policy`, `invalid_grant` และ Render restart ซึ่งยังไม่มีหลักฐานว่าเป็นสาเหตุเดียวกัน

## Baseline ขั้น 1.1 — 11 ธันวาคม 2026

- Checkout ที่สำรวจ: commit `20655db`; `git status --short` มีการแก้ไขเดิมใน `docs/system-plans/68-google-sheets-production-activation-recovery.md` และไฟล์/โฟลเดอร์ที่ยังไม่ tracked (`.next-dev.*.log`, แผนฉบับนี้, รูปแบรนด์, `skills/`, `video-review/`) จึงต้องรักษาไว้
- จาก log ที่ผู้ใช้แนบช่วง `04:15–04:46 UTC`: `Session ID unknown` 17 ครั้ง, `google_signup_policy` 2 ครั้ง, `invalid_grant` 1 ครั้ง, Render restart 1 ครั้ง; ตัวเลขนี้นับเฉพาะข้อความในไฟล์ที่แนบ ไม่ใช่จำนวนเหตุการณ์ทั้งหมดของบริการ
- พบ Socket.IO server ใน `server.ts` แต่มีเพียง handler `connection` และ `error`; ไม่พบ server handler ของ event ห้องเรียนใน source ปัจจุบัน
- `src/app/layout.tsx` เปิด `SocketProvider` ทุกหน้า; `ClassBoard.tsx` เปิด connection เพิ่มเอง; หน้า dashboard ครู/นักเรียน, presence hook และ points hook ยังเรียก socket
- ยังไม่มี Render events, กราฟ RAM/CPU หรือจำนวน active users สำหรับช่วงเวลาเดียวกันในหลักฐานที่เข้าถึงได้ จึงยังเทียบการใช้ทรัพยากรก่อน/หลังไม่ได้ ต้องเก็บจาก Render Dashboard ก่อนอ้างผลด้าน RAM หรือเหตุ restart

## ส่วนที่ 1 — ถอด Socket.IO ก่อน

### 1.1 สำรวจและเก็บ baseline

1. อ่าน `AGENTS.md` และ Skill `realtime-operator`, `classroom-teacher`, `student-portal`, `auth-expert`, `nextjs`, `vercel-react-best-practices`, `testing-qa` และ Skill UI ที่เกี่ยวข้องก่อนแก้ไฟล์ UI
2. ตรวจ `git status --short` และรักษาการแก้ไขเดิมของผู้อื่นไว้; ค้นผู้ใช้ socket อีกครั้งด้วย `rg -n "socket.io|useSocket|SocketProvider|classroom-event|join-classroom|classroom-update|onlineStudentIds" src server.ts scripts package.json`
3. บันทึก baseline บน Render: เวลา/เหตุ deploy หรือ restart, กราฟ RAM/CPU, จำนวน `Session ID unknown` ในช่วงเวลาที่เทียบกันได้ และจำนวนผู้ใช้งานโดยประมาณ ห้ามใช้ log เป็นตัวเลข RAM
4. ตรวจว่า event ห้องเรียนไม่มี server handler ใน release ที่จะเปลี่ยนจริง หากพบ handler หรือผู้ใช้งานอื่นนอกขอบเขตนี้ ให้ปรับรายการไฟล์และผลกระทบก่อนแก้

### 1.2 ปรับพฤติกรรมหน้าห้องเรียน

1. ตรวจ `src/components/classroom/classroom-dashboard.tsx`, `classroom-dashboard-toolbar.tsx`, `classroom-students-workspace.tsx` และ `classroom-student-roster.tsx` เอาจำนวน/จุดสถานะนักเรียนออนไลน์และจุดเชื่อมต่อที่อาศัย socket ออก ไม่แสดง `0 ออนไลน์` แทนค่าที่ไม่ทราบ; คงจำนวนรายชื่อและข้อมูลบัญชีที่มาจากฐานข้อมูล
2. ตรวจ `src/components/classroom/use-classroom-points-flow.ts`: คงการให้คะแนนผ่าน `awardBehaviorPoints` และ `resetBehaviorPoints`, การอัปเดตหน้าผู้กด และการจัดการ error; เอาเฉพาะการรับ/ส่ง `POINT_UPDATE` ผ่าน socket ออก หากต้องการข้อมูลข้ามเครื่องทันที ให้แยกเป็นงานใหม่พร้อมแหล่งข้อมูลที่ตรวจสิทธิ์ได้
3. ตรวจ `src/components/board/ClassBoard.tsx`: คงการโหลดและรีเฟรชข้อมูลหลังสร้าง/แก้โพสต์ของผู้ใช้เอง เอา socket ที่เปิดซ้ำและ `BOARD_UPDATE` ออก ระบุใน UI/บันทึกส่งมอบว่าข้อมูลจากเครื่องอื่นอาจต้องรีเฟรชหน้า จนกว่าจะมีวิธีอัปเดตใหม่
4. ตรวจ `src/components/student/StudentDashboardClient.tsx`: เอา hook ที่ใช้ socket เพื่อ presence ออก โดยไม่กระทบการเข้าห้องเรียน งานเรียน การแจ้งเตือน และสิทธิ์เข้ากระดาน
5. หลังไม่มีผู้เรียกใช้แล้ว ลบ `src/components/classroom/use-classroom-presence.ts`, `src/components/providers/socket-provider.tsx` และ `src/lib/socket/classroom-presence.ts` พร้อม test ที่ทดสอบเฉพาะ implementation ที่ลบ

### 1.3 ถอดส่วนเซิร์ฟเวอร์และการตั้งค่า

1. เอา `SocketProvider` ออกจาก `src/app/layout.tsx`
2. เอา Socket.IO server, การข้าม Next handler สำหรับ `/socket.io`, error listener และ startup log เฉพาะ socket ออกจาก `server.ts`; คง HTTP server, Next handler, health/ready endpoint, Sentry ส่วนอื่น และ LINE scheduler เดิม
3. ลบ helper ที่ไม่มีผู้ใช้ (`src/lib/socket-io-cors.ts`, `src/lib/resolve-socket-client-url.ts`) และปรับ `src/proxy.ts` เฉพาะข้อยกเว้น `/socket.io` ที่ไม่จำเป็นแล้ว
4. ถอน `socket.io` และ `socket.io-client` จาก `package.json` ผ่าน npm เพื่อให้ lockfile ตรงกัน; ตรวจ script/test ที่อ้าง socket เช่น `scripts/check-phase1-readiness.mjs`, `scripts/load-test-game.mjs` และ test ของ CORS โดยไม่รื้อส่วนที่ยังใช้จริง
5. ลบตัวแปรและข้อความเฉพาะ socket จาก `.env.example`, เอกสาร deploy และคำแปลที่ไม่มีผู้เรียกใช้; ตรวจ `rg` ซ้ำทั้งโค้ดและสคริปต์ ไม่ต้องแก้ประวัติแผนเก่า

### 1.4 ตรวจรับก่อนจบส่วนที่ 1

- รัน focused tests ของ component/flow ที่แก้ แล้ว `npm run check:classroom-core`, `npm run check:student-dashboard`, `npm run predev`, `npm run lint`, `npm run build` และ `git diff --check`; แก้ test ที่ยัง mock socket ให้ทดสอบพฤติกรรมใหม่
- ทดสอบจริงทั้งครูและนักเรียน: เปิดห้อง, ให้/รีเซ็ตคะแนน, เปิดและแก้กระดาน, ส่งคำขอเข้าห้อง, โหลดซ้ำบนมือถือ และตรวจว่าข้อมูลที่บันทึกยังถูกต้อง
- ใน Network ของ browser ต้องไม่มีคำขอ `/socket.io` จากหน้าแอป และ log ใหม่ต้องไม่มี `Session ID unknown` จากแอปเวอร์ชันนี้; หากยังพบให้ตรวจ client ที่เปิดหน้าเวอร์ชันเก่าค้างและแหล่งคำขออื่นก่อนปิดงาน
- หากคะแนนหรือกระดานใช้งานไม่ได้หลังถอด ให้แก้ flow เดิมหรือย้อนเฉพาะ diff ส่วนที่ 1 ก่อนดำเนินต่อ ห้ามแก้ด้วยการเพิ่ม event เกมหรือเปิด socket กลับโดยไม่ตรวจสิทธิ์

ผลตรวจในเครื่อง (11 ธันวาคม 2026): `npm run build` ผ่าน รวม TypeScript และการสร้าง 108 หน้า; `check:classroom-core` ผ่าน 125 tests, `check:student-dashboard` ผ่าน 29 tests, `predev`, `tsc --noEmit`, `lint` และ `git diff --check` ผ่าน โดย lint ยังมี warnings เดิม การทดลอง `npm run start` บน port 3005 ค้างก่อนข้อความ Ready เพราะ `DATABASE_URL` ที่โหลดจริงชี้ `localhost:27017` แต่ไม่มี process ฟังพอร์ตนั้น (`ECONNREFUSED`); ไม่พบ MongoDB service หรือ `mongod` ใน PATH และ Docker daemon ไม่ทำงาน จึงยังตรวจ browser flow และ Network จริงไม่ได้ ต้องเริ่ม MongoDB local ที่มีข้อมูลทดสอบหรือใช้ environment ทดสอบที่เข้าถึงฐานข้อมูลได้ก่อนปิดขั้นนี้

## ส่วนที่ 2 — แก้ Google OAuth

### 2.1 ระบุเหตุปฏิเสธให้ชัด

1. อ่าน `src/auth.ts`, `src/app/api/auth/oauth-intent/route.ts`, `src/lib/auth/oauth-role-intent-cookie.ts`, `src/app/auth/error/page.tsx` และหน้า login/register พร้อม test ที่เกี่ยวข้อง
2. แยก audit reason เดิม `google_signup_policy` ตามกรณีที่ตรวจได้: signed intent ขาด/ไม่ถูกต้อง/หมดอายุ, `email_verified` ไม่ผ่าน, หรือบัญชีใหม่ไม่ใช่ `@gmail.com`; เก็บเฉพาะรหัสเหตุ ห้าม log email, profile, cookie, token หรือ OAuth code
3. คงกฎบัญชี Google ที่เชื่อมแล้วและเงื่อนไขการเชื่อมบัญชีเดิมตามโค้ดปัจจุบัน ห้ามขยายการเชื่อมจากการที่อีเมลตรงกันเพียงอย่างเดียว; เพิ่ม focused tests ให้ครอบคลุมแต่ละเหตุและกรณีที่ผ่าน

ผลดำเนินการ (11 ธันวาคม 2026): `auth.register.denied` แยกเหตุเป็น `google_signup_intent_missing`, `google_signup_intent_invalid_or_expired`, `google_signup_email_unverified` และ `google_signup_email_domain` โดยไม่เพิ่มข้อมูลระบุตัวตนใน audit; callback tests และ `npm run check:auth` ผ่าน การแยก intent ที่ลายเซ็นผิดออกจาก intent หมดอายุยังไม่ได้ทำ เพราะตัวถอดรหัสปัจจุบันคืน `null` สำหรับทั้งสองกรณี

### 2.2 แก้ประสบการณ์ผู้ใช้และ `invalid_grant`

1. ตรวจ redirect หลัง `AccessDenied` และแสดงข้อความไทย/อังกฤษที่ปลอดภัยและเข้าใจได้บนหน้า login/register พร้อมทางเริ่ม flow ใหม่ โดยไม่เปิดเผยว่ามีบัญชีอยู่หรือไม่
2. ตรวจ `NEXTAUTH_URL`/`NEXT_PUBLIC_APP_URL`/`AUTH_URL`, Google authorized redirect URI และการใช้ `www.teachplayedu.com` ให้ตรงกัน ตรวจว่าหนึ่ง callback ไม่ถูกเรียกซ้ำ; อย่าพิมพ์ค่า secret ลง log หรือเอกสาร
3. ทดสอบบัญชี Gmail ใหม่, บัญชี Google ที่เชื่อมแล้ว, กรณีไม่ผ่าน policy และการกดย้อน/กดซ้ำบน browser จริง; แยกผล `invalid_grant` จาก `AccessDenied`
4. รัน focused auth tests, `npm run check:auth`, `npm run check:identity-security`, `npm run predev`, `npm run lint` และ `git diff --check` ตามไฟล์ที่แก้

ผลดำเนินการ (11 ธันวาคม 2026): `/auth/error` แปลง `AccessDenied` และ `CallbackRouteError` เป็นรหัสข้อความที่ปลอดภัย หน้าเลือกบัญชี หน้า login และหน้า register แสดงข้อความไทย/อังกฤษพร้อมแนวทางเริ่มใหม่; focused tests, `check:identity-security`, type check, i18n และ lint ผ่านในเครื่อง โค้ด callback ใช้ path ภายในโดเมนเดียวกัน แต่ยังต้องเทียบ redirect URI และ environment บน Render/Google Console และทดสอบ OAuth จริงเพื่อระบุเหตุ `invalid_grant`

## ส่วนที่ 3 — ตรวจ Render และปิดงาน

1. ดู Render events รอบเวลา restart จริง แล้วระบุว่าเป็น deploy, health check, process crash, OOM หรือเหตุอื่นจากหลักฐานของ Render; หากหลักฐานไม่พอ ให้บันทึกว่าไม่ทราบสาเหตุ
2. เทียบ RAM/CPU และจำนวน restart ก่อนกับหลังส่วนที่ 1 ในช่วงเวลาที่ภาระงานใกล้กัน การลด log socket อย่างเดียวไม่ใช่หลักฐานว่าการใช้ RAM ลดลง
3. หากยังมี restart ให้แก้ตามสาเหตุที่พิสูจน์ได้เป็นงานแยก โดยรักษา health endpoint และ LINE worker; อย่าอัปเกรดเครื่องหรือเพิ่ม Redis เพียงเพราะเห็น `Session ID unknown`
4. ส่งมอบผลทดสอบ คำสั่งที่รันจริง ข้อจำกัดของการทดสอบ Google/Render และวิธีย้อนกลับ: revert diff ของแต่ละส่วนหรือ redeploy release ก่อนหน้าโดยไม่ลบข้อมูล production

สถานะ (11 ธันวาคม 2026): ภาพ Render Events แสดง deploy `20655db` สำเร็จเวลา 12:11 PM, deploy เริ่ม 12:03 PM และเวลา 11:16 AM มี `Instance failed: 6cz4z` พร้อม `dial tcp 10.281.111:10000: i/o timeout`; มี `Service recovered` ในเวลาเดียวกัน รายการนี้ชี้ว่า health check/proxy เชื่อมต่อ port ของ instance ไม่ทัน แล้วบริการกลับมารายงาน healthy แต่ไม่ได้ระบุสาเหตุภายใน process

ภาพ Metrics ตั้งช่วง 12 ชั่วโมงและมีจุดข้อมูลรายชั่วโมง: outbound bandwidth พุ่งใกล้ 11:00 AM ก่อน error 11:16 AM แล้วลดลง; ภาพไม่แสดงค่า memory หรือ CPU โดยแจ้งว่าต้องใช้ paid compute plan จึงไม่มีหลักฐานยืนยันหรือปฏิเสธ OOM และไม่มี baseline RAM ก่อน/หลังถอด Socket.IO ห้ามสรุปว่าการพุ่งของ outbound หรือ Socket.IO ทำให้ timeout โดยตรง
