# แผนกู้คืนและเปิดใช้ Google Sheets บน Production

วันที่จัดทำ: 6 ธันวาคม 2569 (2026-12-06)
สถานะ: **เฟส 2 เสร็จ; เฟส 3 กำลังดำเนินการ — project แยก, APIs, Branding, OAuth client และ test user พร้อมแล้ว; ยังไม่ได้ตั้ง credentials ใน Render หรือทดสอบ callback end-to-end**

## เป้าหมาย

ทำให้ครูเชื่อมบัญชี Google และใช้สมุดคะแนน Google Sheets ได้ หลัง deploy โดยไม่เปิดระบบทุกห้องทันที และไม่แก้คะแนนจริงระหว่างตรวจรับ

## สิ่งที่ตรวจพบ

- โค้ด OAuth, การเชื่อมบัญชีครู, workbook, ส่งออกคะแนน, preview/import, draft, ประวัติ และ API อยู่ใน repository แล้ว
- ระบบตั้งใจปิดแบบ fail-closed: ต้องเปิด `GOOGLE_SHEETS_GRADEBOOK_ENABLED=true` และเพิ่ม Classroom ID ที่ต้องการใน `GOOGLE_SHEETS_PILOT_CLASSROOM_IDS` จึงจะแสดงและเรียกใช้ flow ได้
- ผลตรวจ Production พบว่าโค้ดอยู่ใน commit ที่ Live, global flag เปิด และ allowlist มีหนึ่งห้อง; ภาพ localhost ใช้ห้องคนละ ID จึงไม่ผ่าน allowlist ของ Production
- Google Sheets OAuth ใช้ `GOOGLE_SHEETS_CLIENT_ID`/`GOOGLE_SHEETS_CLIENT_SECRET` แยกจาก Google sign-in; รองรับ `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` และ `AUTH_GOOGLE_ID`/`AUTH_GOOGLE_SECRET` เป็น fallback ระหว่างย้ายระบบ
- Manual QA checklist ยังระบุ `GOOGLE_WORKSPACE_CLIENT_ID`/`GOOGLE_WORKSPACE_CLIENT_SECRET` ซึ่งไม่ตรงกับชื่อตัวแปรที่ OAuth code อ่าน
- OAuth สำหรับ Sheets ใช้ redirect path `/api/integrations/google-sheets/callback` แยกจาก Google sign-in callback

## แผนดำเนินงาน

### เฟส 1 — ตรวจของที่ Production ใช้อยู่ — ปิดรอบตรวจแล้ว

- [x] อ่าน commit SHA และสถานะ deploy ของ Web Service บน Render โดยไม่สั่ง deploy
- [x] ตรวจว่า commit มี Google Sheets rollout guard, OAuth routes, workbook/sync/import routes และ schema รุ่นที่รองรับ
- [x] ตรวจเฉพาะการมีอยู่/สถานะของ Environment variables โดยไม่แสดงหรือคัดลอกค่า secret
- [ ] ยืนยัน Production Classroom ID ที่จะใช้ pilot จากหน้าระบบหรือข้อมูลที่ผู้ดูแลยืนยัน
- [ ] ตรวจว่า MongoDB production มี collection/index ที่ schema ปัจจุบันต้องใช้แล้ว; หากไม่ตรง ให้หยุดและทำแผน schema แยกก่อน

**ผลส่งมอบ:** ระบุสาเหตุที่แน่นอนว่าเป็นโค้ด/commit, rollout flag, allowlist, OAuth หรือ schema พร้อมหลักฐานที่ไม่เปิดเผยข้อมูลลับ

#### ผลตรวจเฟส 1 — 6 ธันวาคม 2569

- Render Production Web Service `teach-play-edu` อยู่ branch `main`; deployment สถานะ Live ที่ commit `b4ba2fd743e753a3e443028e520500ea1a6dcba5` (`docs: record production classroom release status`)
- ตรวจ tree ของ commit ที่ Live แล้ว พบ rollout guard, Sheets OAuth callback, routes สำหรับ connection/workbook/sync/import/history, readiness script และ `prisma/schema.prisma` ที่มีโมเดล `GoogleWorkspaceConnection` กับ `ClassroomGradebookSheet` อยู่ในชุด deploy จึงยืนยันได้ว่า implementation ไม่ได้หายจาก production commit นี้
- Environment ของ Render มีชื่อตัวแปรที่เกี่ยวข้องกับ Sheets/OAuth ปรากฏอยู่ โดยไม่อ่านหรือบันทึกค่า secret; ยืนยันค่า non-secret ได้ว่า `GOOGLE_SHEETS_GRADEBOOK_ENABLED=true` และมี Classroom ID ใน pilot allowlist จำนวน 1 ค่า: `6b0c3d97629f144e3a67af52`
- ภาพปัญหาที่ให้มาก่อนหน้านี้เป็น `localhost` ห้อง `6a01d7cc20927d50ece0a052` ซึ่งไม่ใช่ ID ที่อยู่ใน Production allowlist ที่ตรวจพบ ภาพนี้จึงอธิบายได้เฉพาะว่า local room ไม่ผ่าน allowlist; ยังใช้ยืนยันว่า production ห้องใดถูกหรือผิดไม่ได้
- เปิดหน้า Production โดยไม่ลงชื่อเข้าใช้ พบว่าระบบพาไปหน้า login จึงยังจับคู่ allowlist ID กับชื่อห้องจากหน้าครูไม่ได้ และไม่ได้ใช้/ขอข้อมูลเข้าสู่ระบบ
- ตรวจได้เพียงว่า schema ใน source ของ commit มีโมเดลที่จำเป็น; ยังไม่ได้ตรวจ collection/index ที่มีอยู่จริงใน MongoDB Production และยังไม่ได้ยืนยันว่า OAuth credentials/redirect URI ใช้ได้จริง
- **สรุป:** หลักฐานไม่สนับสนุนว่าโค้ด Sheets หายจาก production release นี้ ตัว global flag เปิดอยู่ แต่ rollout จำกัดไว้ห้องเดียว สาเหตุของห้องในภาพ localhost คือ ID ไม่ตรงกับ production pilot allowlist; สาเหตุของห้อง production ที่ผู้ใช้ตั้งใจใช้ยังไม่ฟันธงจนกว่าจะยืนยัน ID ห้องนั้นและสภาพ schema จริง
- **ขอบเขตที่ทำ:** ตรวจแบบอ่านอย่างเดียวผ่าน Render/GitHub UI และ source commit; ไม่แก้ Environment, ไม่อ่าน secret, ไม่เข้าระบบครู, ไม่ query/เปลี่ยนฐานข้อมูล และไม่ deploy

### เฟส 2 — แก้ความคลาดเคลื่อนของ preflight และคู่มือ

- [x] ปรับ `check-google-sheets-gradebook-readiness.mjs` ให้ตรวจ credential aliases ชุดเดียวกับ OAuth code และรองรับตรวจห้องด้วย `--classroom-id=<ObjectId>` โดยไม่แสดง ID ในผลลัพธ์
- [x] แก้ `google-sheets-gradebook-manual-qa-checklist.md` ให้ใช้ชื่อตัวแปร OAuth ที่ระบบรองรับจริง
- [x] แยก redirect URI ของ Google sign-in กับ Google Sheets OAuth และระบุ origin สำหรับ Local, Staging, Production ให้ชัด
- [x] ปรับเอกสาร Render ให้แยก URL production/staging และย้ำว่า `*` ไม่ใช้ในรอบ pilot
- [x] เพิ่มสถานะที่แยกกรณี global flag ปิด, ห้องไม่อยู่ใน allowlist, OAuth ยังไม่ตั้งค่า และการโหลดสถานะล้มเหลว

#### ผลงานเฟส 2

- Readiness ตรวจ credential ของ Sheets ก่อน (`GOOGLE_SHEETS_CLIENT_ID`/`GOOGLE_SHEETS_CLIENT_SECRET`) พร้อม legacy fallbacks (`GOOGLE_CLIENT_ID`/`AUTH_GOOGLE_ID`, `GOOGLE_CLIENT_SECRET`/`AUTH_GOOGLE_SECRET`), รวมถึง `AUTH_SECRET`/`NEXTAUTH_SECRET` และ `NEXT_PUBLIC_APP_URL`/`NEXTAUTH_URL`; output แสดงเฉพาะ issue codes และสถานะ ไม่แสดงค่า secret หรือ classroom ID
- ใช้ `--classroom-id=<ObjectId>` เพื่อตรวจว่า ID ห้องเป้าหมายอยู่ใน allowlist โดยรายงานเพียงผลผ่าน/ไม่ผ่าน
- GET สถานะ Google Sheets ตรวจ session และ ownership ของห้องก่อน แล้วจึงตอบ availability reason; การเชื่อม/แก้ไขยังถูกปิดด้วย rollout guard เดิมเมื่อห้องไม่พร้อม
- อัปเดต checklist และคู่มือ Render ให้ตรงกับ OAuth aliases และ callback URI ของแต่ละ environment
- ตรวจ `node --check scripts/check-google-sheets-gradebook-readiness.mjs`, `npx tsc --noEmit`, `npm run check:i18n` และ `git diff --check`; TypeScript กับ syntax ผ่าน, i18n command จบด้วย exit code 0 แต่ยังรายงานข้อความเดิมที่น่าสงสัยจำนวนมากในไฟล์อื่น
- ลองเปิดหน้า localhost แล้ว แต่ custom server เชื่อม MongoDB `localhost:27017` ไม่ได้ (`EACCES`) ระหว่าง `ensureOperationalIndexes`; หยุด server โดยไม่ขอสิทธิ์เพิ่ม เพราะ startup นี้แตะการสร้างดัชนีได้ จึงยังส่งลิงก์ preview ที่ใช้งานได้ไม่ได้
- ไม่เปลี่ยนค่า Environment, Google Cloud, MongoDB หรือ production deployment

**เกณฑ์ผ่าน:** preflight และเอกสารไม่แนะนำชื่อตัวแปรที่ระบบไม่ได้อ่าน และไม่แสดง secret ใน output/log

### เฟส 3 — เตรียม Google และเปิดห้องนำร่อง

- [x] ตรวจ Google Sheets API และ Google Drive API ใน Google Cloud project ที่เปิดอยู่ — ทั้งคู่แสดงสถานะ Enabled; ต้องยืนยัน project ownership ก่อนนับเป็น production readiness
- [x] ตรวจ OAuth consent และ callback แบบอ่านอย่างเดียว: callback ของ Sheets สำหรับ `https://www.teachplayedu.com` มีอยู่ใน client `Gamedu` และตรงกับโดเมนที่ Render แสดง; ไม่ต้องเพิ่ม callback ของโดเมนแบบไม่มี `www`
- [x] แยก Google Cloud project สำหรับ GameEdu Production ชื่อ `TeachPlayEdu Production` (project ID `teachplayedu-production`) แทนการนำ project `Make Automation` ที่ใช้ร่วมกับระบบอื่นมาแก้
- [x] เปิด Google Sheets API และ Google Drive API ใน project `teachplayedu-production`; ไม่ได้เปิด API อื่น
- [x] สร้าง OAuth Branding ของแอป `TeachPlayEdu` แบบ External/Testing; ใช้ support/contact email ของบัญชีเจ้าของโปรเจกต์
- [x] ตั้ง Branding URLs เป็น `https://www.teachplayedu.com/`, `https://www.teachplayedu.com/privacy` และ `https://www.teachplayedu.com/terms`; เพิ่มเฉพาะ authorised domain `teachplayedu.com`
- [x] สร้าง Web OAuth client `TeachPlayEdu Production Google Sheets` โดยใช้ origin `https://www.teachplayedu.com` และ redirect `https://www.teachplayedu.com/api/integrations/google-sheets/callback`
- [x] เพิ่มบัญชีเจ้าของโปรเจกต์เป็น test user; ยืนยัน Publishing status ยังคงเป็น Testing
- [ ] เปลี่ยน OAuth consent จาก Testing เป็น Production หลังเตรียม Branding ให้ครบและได้รับการยืนยันจากผู้ใช้
- [x] ตรวจรายการตัวแปร OAuth, `AUTH_SECRET`, app URL, rollout flag, pilot allowlist และ maintenance secret ใน Render โดยไม่เปิดค่า credential/secret; ตรวจเฉพาะ flag และ URL สาธารณะ
- [ ] ตั้ง `GOOGLE_SHEETS_GRADEBOOK_ENABLED=true` และใส่ **Production Classroom ID ห้องเดียว** ใน `GOOGLE_SHEETS_PILOT_CLASSROOM_IDS`; ห้ามใช้ `*`
- [ ] รัน `npm run check:google-sheets-pilot` กับ environment ของ Production แบบไม่พิมพ์ secret
- [ ] เปลี่ยน Environment/restart เฉพาะเมื่อผลตรวจผ่านและมีการสั่งเปิดใช้ Production

#### ความคืบหน้าเฟส 3 — 6 ธันวาคม 2569

- [x] รัน `npm run check:google-sheets-pilot` ในเครื่องเพื่อยืนยันว่า local ไม่สามารถใช้แทน Production preflight ได้; ผลไม่ผ่านตามที่คาด เพราะ `DATABASE_URL` ชี้ localhost, flag/allowlist ไม่ได้ตั้ง, maintenance secret ไม่มี และ app URL ใน local ไม่ใช่ HTTPS
- [x] รัน unit tests เฉพาะ rollout และ OAuth: 2 ไฟล์, 10 tests ผ่าน
- [x] ตรวจ Google Cloud แบบอ่านอย่างเดียว: Sheets API และ Drive API แสดง Enabled; พบ OAuth clients ชื่อ `GameEdu Staging` (สร้าง 6 ธ.ค. 2569) และ `Gamedu`
- [x] ตรวจ client `GameEdu Staging`: มี origin ของ staging และ Google sign-in callback เท่านั้น ยังไม่มี Google Sheets callback
- [x] ตรวจ client `Gamedu`: มี Google Sheets callback สำหรับ `https://www.teachplayedu.com`; ภายหลังยืนยันว่า Render แสดงโดเมนนี้เป็น production URL และ `NEXTAUTH_URL`/`NEXT_PUBLIC_APP_URL` ใช้โดเมนเดียวกัน จึงไม่จำเป็นต้องเพิ่ม callback แบบไม่มี `www`
- [x] ตรวจ Audience: External แต่สถานะ Publishing เป็น Testing และมี test user เพียง 1 คน; ปุ่ม publish ยังปิดเพราะ Branding ตั้งค่าไม่ครบ จึงยังไม่พร้อมให้ครูทั่วไปใช้ Production
- [x] ตรวจ Branding แบบอ่านอย่างเดียว: App name เป็น `Make`; หน้าแรก, privacy policy และ terms URL ว่าง; authorised domains มี `integromat.com`, `gameedu-app.onrender.com`, `teachplayedu.com` และ staging domain — ไม่ได้แก้ไขหรือบันทึกค่า
- [x] ตรวจ source แล้วมีหน้าสาธารณะ `/privacy` และ `/terms` สำหรับใช้เตรียม consent links; ยังไม่ได้ยืนยันการเปิดจาก Production และไม่ได้ใส่ URL ใน Google Cloud
- [x] ภาพล่าสุดจากผู้ใช้ยืนยันว่ามีการสร้าง OAuth client `GameEdu Staging` แล้ว; ไม่ได้อ่านหรือคัดลอก client secret
- [x] ตรวจ Render Production `teach-play-edu` แบบอ่านอย่างเดียว: service แสดงโดเมน `www.teachplayedu.com`; `NEXTAUTH_URL` และ `NEXT_PUBLIC_APP_URL` ตรงกับโดเมนนี้ และ `GOOGLE_SHEETS_GRADEBOOK_ENABLED` เป็น `true`
- [x] ยืนยันว่ามีรายการตัวแปร `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `AUTH_SECRET`, `NEXTAUTH_SECRET`, `GOOGLE_SHEETS_MAINTENANCE_SECRET` และ `GOOGLE_SHEETS_PILOT_CLASSROOM_IDS` ใน Render; ไม่เปิดค่า credential/secret; การมีชื่อแปรยังไม่ยืนยันว่า OAuth client ID ตรงกับ `Gamedu`
- [x] ผู้ใช้เลือกให้แยก project; สร้าง `TeachPlayEdu Production` (ID `teachplayedu-production`) ใน Google Cloud สำเร็จ และยืนยันว่า project นี้ active
- [x] เปิด Sheets API และ Drive API ใน project ใหม่; สถานะทั้งคู่เป็น Enabled
- [x] สร้าง OAuth Branding `TeachPlayEdu` แบบ External/Testing พร้อม public URLs, authorised domain และ contact email
- [x] สร้าง OAuth client `TeachPlayEdu Production Google Sheets`; origin และ callback ใช้ production `www` URL ตาม Render; เพิ่มเจ้าของโปรเจกต์เป็น test user
- [ ] ยังไม่ได้จับคู่ client ID กับ Render Production, ตั้ง OAuth credentials ใน Render, ทดสอบ callback/Sheets จริง, publish OAuth app, ตรวจฐานข้อมูล Production, เปลี่ยน classroom allowlist หรือ deploy
- **ขั้นถัดไป:** เจ้าของบัญชีเก็บ Client ID และ Client secret จากหน้าต่าง OAuth client ให้ปลอดภัย (ห้ามส่ง secret ในแชต); จากนั้นตั้ง Environment ของ Render โดยใช้ชื่อแปรที่โค้ดอ่าน แล้วตรวจ preflight และ callback ในห้อง pilot ก่อนพิจารณา publish/ขยายการใช้

#### แยก credential ของ Sheets ออกจาก Google sign-in — 6 ธันวาคม 2569

- [x] ตรวจพบว่า `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` ถูกอ่านทั้งโดย NextAuth Google sign-in และ Google Sheets OAuth; การนำ client Sheets ไปใส่ Environment ชุดเดิมอาจทำให้ Google sign-in ใช้ OAuth client ที่ไม่มี `/api/auth/callback/google`
- [x] เพิ่ม `GOOGLE_SHEETS_CLIENT_ID`/`GOOGLE_SHEETS_CLIENT_SECRET` ให้ Google Sheets OAuth เลือกใช้ก่อน และคง legacy fallback เพื่อรองรับ deployment เก่า
- [x] ปรับ readiness script ให้รับชื่อตัวแปร Sheets เฉพาะและ fallback เดิม โดยไม่แสดงค่า
- [x] รัน `npm run predev` และ `git diff --check` ผ่าน; ไม่ได้รัน test suite ในรอบนี้
- [ ] ยังไม่เปลี่ยน Render Environment; หลังโค้ดนี้ deploy แล้วจึงใส่ Sheets client credentials ภายใต้ชื่อตัวแปรใหม่ โดยคง Google sign-in credentials เดิม

### เฟส 4 — ตรวจรับ end-to-end ในห้อง pilot

- [ ] ครูเห็นปุ่มเชื่อม Google Sheets เฉพาะห้อง pilot และ OAuth กลับมาหน้าเดิมได้
- [ ] ตรวจชื่อบัญชี Google ที่เชื่อม, scopes ที่อนุญาต และการยกเลิก/เชื่อมใหม่
- [ ] สร้างหรือเลือก spreadsheet ที่ทดสอบได้ และยืนยันว่าแอปไม่เห็นไฟล์ Drive นอกสิทธิ์ `drive.file`
- [ ] ส่งออกคะแนนตัวอย่างและตรวจว่า student/assignment mapping ถูกต้อง
- [ ] แก้ข้อมูลทดสอบใน Sheet แล้วตรวจ preview/diff, สร้าง draft, stale/conflict, apply และประวัติ
- [ ] ตรวจว่า rollback หรือ apply ซ้ำไม่ทำให้ audit/คะแนนซ้ำ และไม่มีข้อมูลคะแนนเปลี่ยนก่อนครูยืนยัน
- [ ] เก็บ commit, เวลา, classroom ID และผลผ่าน/ไม่ผ่าน; ห้ามเก็บ token หรือ secret ในหลักฐาน

**เกณฑ์ผ่าน:** ทุกข้อ end-to-end ผ่านด้วยบัญชีครูและข้อมูลทดสอบก่อนขยาย pilot

### เฟส 5 — ขยายการใช้งานหรือย้อนกลับ

- [ ] คง allowlist แบบรายห้องและเพิ่มห้องเป็นชุดเล็กหลังตรวจรับแต่ละรอบ
- [ ] ยังไม่ใช้ wildcard จนกว่าจะมีการอนุมัติ rollout ทั่วระบบโดยชัดเจน
- [ ] หากพบปัญหา ให้ตั้ง `GOOGLE_SHEETS_GRADEBOOK_ENABLED=false` และ restart/redeploy ตามขั้นตอนที่ผู้ใช้สั่ง
- [ ] ตรวจ UI/API ถูกปิด และระบบคะแนนเดิมยังใช้ได้
- [ ] ห้ามลบ Google connection, workbook mapping, import draft หรือประวัติคะแนนระหว่าง rollback

## ขอบเขตและข้อควรระวัง

- แผนนี้ไม่รวมการเขียนคะแนนจริงเพื่อทดสอบ; ใช้ห้อง pilot และข้อมูลที่ระบุชัดว่าเป็นข้อมูลทดสอบ
- ไม่ทำ schema push หรือแก้ฐานข้อมูล production ในแผนเปิด rollout นี้ หากพบ schema ไม่พร้อมให้หยุดและแยกงานตรวจ schema
- ไม่เปลี่ยน secrets, OAuth scopes, consent policy หรือสิทธิ์บัญชีโดยไม่มีคำสั่งสำหรับขั้นนั้น
- Production classroom ID ที่ผู้ใช้ต้องการและสถานะ collection/index ใน MongoDB ยังไม่ยืนยันตามข้อค้างของเฟส 1
- การ deploy/เปิด Production จะทำเมื่อผู้ใช้สั่งเท่านั้น

## คำสั่งตรวจที่เกี่ยวข้อง

```bash
npm run check:google-sheets-dark-deploy
npm run check:google-sheets-pilot
npx vitest run src/lib/google-workspace/__tests__/google-sheets-rollout.test.ts src/lib/google-workspace/__tests__/google-sheets-oauth.test.ts
git diff --check
```

## จุดพักงาน Google Sheets / OAuth Production — 7 ธันวาคม 2569

หัวข้อนี้เป็นสถานะล่าสุดสำหรับกลับมาทำงานต่อ ข้อความสถานะที่ลงวันที่ 6 ธันวาคมด้านบนเป็นบันทึก ณ เวลานั้น ไม่ใช่รายการงานค้างปัจจุบัน

- [x] ตั้งค่า Google Cloud project `teachplayedu-production`, OAuth client สำหรับ Google Sheets, authorised domain และลิงก์หน้าแรก/Privacy/Terms ของ Production แล้ว
- [x] ยืนยันเจ้าของโดเมน `teachplayedu.com` แล้ว
- [x] แอป OAuth เป็น External และ In production; Google ยืนยัน **Branding** แล้ว และหน้า Branding แสดงว่าเผยแพร่ให้ผู้ใช้เห็นแล้ว
- [x] บันทึกคำอธิบายการใช้สิทธิ์ใน Data access และใส่วิดีโอสาธิต [Google Sheets OAuth และการส่งคะแนน](https://youtu.be/FA4BxRuo6A4) แล้ว
- [x] ผู้ใช้ยืนยันว่าการส่งคะแนนขึ้น Google Sheets ใช้งานได้ และมีการตั้งค่าเริ่มต้นให้งานเป็น “ติดตาม” เพื่อส่งคะแนนได้ทันที
- [ ] **Data access verification ยังไม่ได้ส่งตรวจ**: แอปขอ `https://www.googleapis.com/auth/spreadsheets` ซึ่งเป็น sensitive scope; สถานะ Branding verified ไม่เท่ากับการอนุมัติ scope นี้
- [ ] เมื่อกลับมาทำต่อ เปิด Google Auth Platform → Verification centre ใน project `teachplayedu-production` แล้วกด **Prepare for verification**; ตรวจข้อมูลที่กรอกไว้, เหตุผลของ scope และวิดีโอสาธิต ก่อนกด **Submit for verification**
- [ ] ติดตามอีเมลจาก Google และแก้ตามข้อทักท้วง หากมี; หลังได้รับอนุมัติจึงตรวจสถานะ Data access และทดสอบเชื่อม Google Sheets ด้วยบัญชีครูนอกกลุ่มทดสอบ

**เกณฑ์จบงานที่ค้าง:** Verification centre แสดงว่า sensitive scope ผ่านการตรวจ และครูที่ไม่ใช่ test user เชื่อม Google Sheets ใน Production ได้จริง การเผยแพร่ Branding อย่างเดียวไม่ใช่เกณฑ์นี้

**ขอบเขตการพักงาน:** ยังไม่กดส่งคำขอตรวจ Data access เพิ่ม ไม่แก้โค้ดหรือ deploy จากบันทึกนี้ และไม่บันทึก OAuth secret/token ในแผน

## สถานะพัฒนาระบบ Sheet ในห้องเรียน — 9 ธันวาคม 2569

- [x] ปรับ export ให้เขียนข้อมูลแท็บมาตรฐานใน `values:batchUpdate` คำขอเดียว แทนการล้างก่อนแล้วค่อยเขียน
- [x] ก่อน export ซ้ำ ตรวจ metadata revision และ Classroom ID; หากตรวจพบ Sheet ที่ยังไม่ได้นำเข้าหรือผูกกับคนละห้อง ให้หยุดก่อนเขียนทับ
- [x] ขยาย import preview/draft ให้รองรับรายการที่มากกว่า 500 สูงสุด 5,000 รายการต่อ draft และไม่อนุญาตสร้าง draft จาก preview ที่ถูกตัดข้อมูล
- [x] ปรับรายการ Diff และประวัติให้แสดงเป็นการ์ดบนมือถือ พร้อมตารางบนจอใหญ่ และแสดงสรุปจำนวนเพิ่ม/เปลี่ยน/ลบก่อน Apply
- [x] `npm run predev` ผ่าน
- [x] Google Sheets focused Vitest ผ่าน 14 ไฟล์ 54 tests
- [x] `git diff --check` ผ่าน
- [ ] `npm run check:google-sheets-pilot` ในเครื่องไม่ผ่านตามสภาพแวดล้อม: DATABASE_URL เป็น localhost, rollout flag/allowlist และ maintenance secret ไม่มี, app URL ไม่ใช่ HTTPS; ต้องรันใน environment ของ staging
- [ ] `npm run check:i18n` จบด้วย exit code 0 แต่รายงาน hardcoded strings จำนวนมากใน repo ซึ่งอยู่นอกขอบเขตการแก้ครั้งนี้
- [ ] ยังต้องทำ E2E ใน staging ด้วยบัญชีครูและ Sheet ทดสอบ รวมกรณี OAuth, import/apply และตรวจว่าการแก้คะแนนใน Sheet ถูกตรวจพบก่อน export
- [ ] ยังต้องดำเนิน Google Data access verification สำหรับ sensitive `spreadsheets` scope และทดสอบ Production หลัง Google อนุมัติ

**ข้อจำกัดของ export guard:** ตรวจการแก้ Sheet จาก `SourceRevision`/`JobKey` metadata; ไม่ใช่การเปรียบเทียบ checksum ของทุกเซลล์ จึงควรตรวจ manual QA ก่อนเปิดกว้าง
