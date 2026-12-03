# แผนปรับระบบสมัครสมาชิกและเข้าสู่ระบบ: สมัครใหม่ผ่าน Google เท่านั้น

สถานะ: เฟส 2–4 เสร็จในโค้ดและ automated checks; staging verification และ rollout ยังรอทำ  
วันที่: 2026-12-03  
ขอบเขต: การสมัครบัญชีสาธารณะของครูและนักเรียนบน GameEdu

## เป้าหมายและนโยบาย

- ผู้ใช้ใหม่สมัครได้ด้วย Google OAuth เท่านั้น โดยบัญชีที่ใช้สมัครสาธารณะต้องมีอีเมล Gmail (`@gmail.com`) ที่ Google ยืนยันแล้ว การพิมพ์ที่อยู่อีเมล Gmail ในฟอร์มรหัสผ่านไม่ถือว่าเป็นการสมัครผ่าน Google
- บัญชีที่มีอยู่แล้วเข้าสู่ระบบด้วยวิธีเดิมที่บัญชีรองรับได้ต่อไป โดยเฉพาะรหัสผ่านและ Google; ห้ามบังคับย้ายบัญชีหรือเปลี่ยน role โดยอัตโนมัติ
- การสร้าง ADMIN ผ่าน `/api/admin/register` เป็นกระบวนการภายในที่มีเงื่อนไขสิทธิ์/secret แยกต่างหาก; การสร้างโปรไฟล์นักเรียนและการเข้าด้วยรหัสนักเรียนไม่ใช่ public signup และยังทำงานตามเดิม
- หาก Google OAuth ไม่พร้อม ให้หยุดการสมัครใหม่พร้อมข้อความไทย/อังกฤษที่ชัดเจน แต่ยังเปิดทางเข้าสู่ระบบเดิมและช่องทางช่วยเหลือบัญชี
- รักษา policy ที่ไม่เชื่อมบัญชี Google กับบัญชีรหัสผ่านจากอีเมลตรงกันเพียงอย่างเดียว; การเชื่อมต้องผ่าน reauthentication ที่มีอยู่

## สิ่งที่พบในระบบปัจจุบัน

| จุด | พฤติกรรมปัจจุบัน | ผลต่อแผน |
|---|---|---|
| `/login?mode=register`, `/register` และ `src/app/register/signup-wizard.tsx` | มีฟอร์มชื่อ/วันเกิด/โรงเรียน/อีเมล/รหัสผ่าน และปุ่ม Google | เปลี่ยนหน้าเป็นเลือกบทบาทและสมัครผ่าน Google; ตัดฟอร์มรหัสผ่านสำหรับบัญชีใหม่ |
| `POST /api/register` | สร้าง User แบบรหัสผ่าน แล้วส่ง OTP ยืนยันอีเมล | ต้องปิดการสร้างบัญชีจาก endpoint นี้ฝั่ง server ไม่ใช่เพียงซ่อน UI |
| `src/auth.ts`, `src/lib/auth/prisma-auth-adapter.ts` | มี Google และ Credentials; ป้องกันการเชื่อม Google เข้าบัญชีรหัสผ่านโดยไม่ยืนยันตัวตนใหม่ | รักษา Credentials สำหรับบัญชีเดิม; วางข้อกำหนดสมัครใหม่ที่ขอบ OAuth ก่อนสร้าง User |
| `POST /api/auth/oauth-intent`, `/auth/complete-oauth` | intent เก็บบทบาท TEACHER/STUDENT; หลัง OAuth เปลี่ยน USER เป็นบทบาทที่เลือกและตั้ง `emailVerified` | แยกเจตนา **สมัคร** กับ **เข้าสู่ระบบ**; ห้ามให้ callback ที่ไม่มี intent สร้างบัญชี USER ค้างหรือยกระดับบทบาทผิด |
| `/api/auth/account-providers/google/link-intent` | มี flow เชื่อม Google กับบัญชีเดิมหลัง reauthentication | คงไว้เพื่อให้บัญชีเก่าที่อีเมลซ้ำเชื่อมอย่างปลอดภัย |
| `src/lib/auth/signup-policy.ts` กับ `signup-policy-client.ts` | server/client มีธงเปิดปิดการสมัครแยกกัน | ให้ server เป็นแหล่งตัดสินจริง; หน้าเว็บต้องสะท้อนสถานะเดียวกัน |

## เฟส 1 — สรุปสัญญาและตรวจข้อมูล (ยังไม่เปลี่ยนข้อมูลจริง)

- [ ] ยืนยันขอบเขตอีเมล: public signup รับเฉพาะ `@gmail.com`; Google Workspace/โดเมนอื่นที่เป็นบัญชี **เดิม** ยัง login ได้ แต่สมัครใหม่ไม่ได้
- [ ] ตรวจจำนวนบัญชีเดิมที่เป็น password only, Google linked, Google only, email ซ้ำ/ต่างตัวพิมพ์, role USER, TEACHER, STUDENT และ ADMIN ด้วยรายงานแบบ read only ที่ไม่พิมพ์ข้อมูลส่วนบุคคล
- [ ] ตรวจว่า Google OAuth client, redirect URI, cookie domain, `NEXTAUTH_URL`/`NEXT_PUBLIC_APP_URL` และ callback ทำงานใน staging โดยใช้บัญชีทดสอบที่ควบคุมได้
- [ ] ตรวจสิทธิ์ OAuth profile (`email`, `email_verified`, Google subject) และจุดที่ Auth.js adapter สร้าง User/Account เพื่อกำหนด guard ก่อนเขียนฐานข้อมูล
- [ ] ระบุวิธีจัดการบัญชี password only ที่ใช้ Gmail เดียวกับ Google: แสดงทางเข้าสู่ระบบเดิมและ flow เชื่อมบัญชีหลัง reauthentication; ห้ามสร้างบัญชีซ้ำหรือ auto-link

## เฟส 2 — ปิดช่องสมัครแบบรหัสผ่านและกำหนด OAuth boundary

- [x] เปลี่ยน `POST /api/register` ให้ตอบ `410 REGISTRATION_DISABLED` โดยไม่สร้าง User, OTP หรือส่งอีเมล
- [x] แยก signed intent ของ Google เป็น `signup`/`login` อายุ 10 นาที ใน HttpOnly cookie แบบ Secure ใน production; จำกัด role เป็น TEACHER/STUDENT
- [x] ที่ Auth.js `signIn` callback ก่อน adapter สร้างบัญชีใหม่ ตรวจ Google profile, intent สมัคร, `email_verified`, และ `@gmail.com`; ปฏิเสธ fail closed
- [x] ให้ login ของ Google Account ที่เชื่อมอยู่แล้วผ่านโดยไม่ต้อง signup intent; บัญชี Google ใหม่ที่เริ่มจาก login ถูกปฏิเสธ
- [x] คง `allowDangerousEmailAccountLinking: false` และ provider-link intent/re-auth เดิม
- [x] `complete-oauth` ตั้ง role เป็น TEACHER/STUDENT เฉพาะ signed signup intent; login intent ไม่เปลี่ยน role

## เฟส 3 — ปรับ UI และการช่วยเหลือผู้ใช้

- [x] หน้า register เหลือเลือกบทบาทและสมัคร Google; แสดงข้อกำหนด Gmail, privacy/terms และข้อความเมื่อ Google ใช้ไม่ได้
- [x] คงหน้า login, password login, forgot password และ email verification สำหรับบัญชีเดิม
- [x] เพิ่มข้อความ Thai/English และสถานะ error, loading, keyboard/focus บนปุ่มเลือก role
- [x] ตัดฟอร์มวันเกิด/รหัสผ่าน/โรงเรียนออกจากขั้นสมัครนี้; ข้อมูลโปรไฟล์เพิ่มเติมทำภายหลังได้
- [ ] ตรวจ redirect `callbackUrl` และ role destination หลังสมัครและ login ทั้งครู/นักเรียน รวมถึงกรณีผู้ใช้ย้อนกลับหรือ OAuth ถูกยกเลิก

## เฟส 4 — ทดสอบ, rollout และ rollback

- [x] เพิ่ม test สำหรับปิด `POST /api/register` โดยไม่มี user/OTP/email write
- [x] เพิ่ม test ที่ OAuth boundary สำหรับ Gmail, Workspace, verified-email และ signed intent; ทดสอบ intent signature และ role behavior
- [ ] ทดสอบ browser จริงบน staging: Google สมัครใหม่ TEACHER/STUDENT, Google login เดิม, password login เดิม, link บัญชีเดิม, student code, ADMIN+MFA, Google ยกเลิก/ล่ม, มือถือ
- [x] รัน focused auth tests, `npm run check:auth`, `npm run check:i18n:auth`, scoped ESLint, `npm run predev`, `npm run build` และ `git diff --check`
- [ ] ก่อน rollout ตรวจตัวชี้วัด signup success/failure, OAuth callback error และบัญชี USER ค้าง โดยไม่ log token, OAuth profile หรืออีเมลเต็ม
- [ ] ใช้ feature flag ฝั่ง server สำหรับเปิด Google only signup หลัง staging ผ่าน; rollback เป็นการคืน flow สมัครเดิมจาก release/flag ที่เตรียมไว้โดยไม่ลบ User/Account หรือรหัสผ่านเดิม

## เกณฑ์เสร็จงาน

- [ ] ไม่มี public path ที่สร้างบัญชีใหม่ด้วยรหัสผ่านหรือ OAuth โดยไม่ผ่านนโยบาย Google+Gmail
- [ ] บัญชีเดิมทั้ง password และ Google เข้าสู่ระบบได้; บัญชีอีเมลซ้ำไม่ถูกเชื่อมเอง
- [ ] บทบาทและ session หลังสมัครถูกต้อง ไม่มีบัญชี USER ค้างหรือการยกระดับเป็น ADMIN
- [ ] UI และ API แสดงข้อผิดพลาดที่ใช้ดำเนินการต่อได้ และชุดตรวจในเฟส 4 ผ่าน

## ความเสี่ยงที่ต้องติดตาม

- นโยบาย `@gmail.com` กันบัญชี Google Workspace ใหม่; หากโรงเรียนต้องใช้ Workspace ในอนาคต ให้เพิ่มโดเมนที่อนุญาตอย่างชัดเจนและมีการตรวจ provider ก่อนเปิดใช้
- การปิด OTP สมัครใหม่ไม่ควรลบ OTP สำหรับบัญชีเดิมหรือการกู้คืนรหัสผ่าน
- Auth.js อาจสร้าง User/Account ก่อนเข้า `/auth/complete-oauth`; guard ใน route หลัง callback เพียงจุดเดียวช้าเกินไป ต้องตรวจขอบ adapter/callback ก่อนเขียนข้อมูล
- staging Google OAuth และ browser/mobile verification ยังไม่ได้ทำ; ไม่มีการ deploy หรือแก้ข้อมูล production ในงานนี้
