# Hold Lot Tracker

เว็บแอปพลิเคชันสำหรับใช้งานบน `localhost` (ไม่ต้องใช้ Docker) สำหรับติดตาม **Hold Lot** รายวัน

## ฟีเจอร์หลัก
- **Smart Excel Import**: ลากไฟล์ Excel รวมจากอีเมลเข้ามา ระบบกรองตาม `Cust_Code` และ `ATTEN_DISP` ให้อัตโนมัติ (จำค่ากรองไว้ใช้รอบถัดไปได้)
- **ไม่มีแถวซ้ำ + History ไม่หาย**: ใช้เลข `Lot` เป็น Unique Key — หาก Lot เดิมยัง Hold ข้ามวันและโผล่ในไฟล์วันถัดไป ระบบจะอัปเดตเฉพาะค่าจาก Excel (`Holdtime`, `Aging_DC`, `Cum_CYC`, ฯลฯ) ทับแถวเดิม โดยเก็บ `Status`, `Comment History` และไฟล์ `PDF` เดิมไว้ครบ 100%
- **ค้นหาเลขคุยลูกค้าได้ทันที**: ค้นหาด้วย `Lot` หรือ `Cust_Assy_Lot` (พร้อมปุ่ม Copy คลิกเดียว)
- **Paired Status & Comment History**: เก็บประวัติการอัปเดต `Status` คู่กับ `Comment` พร้อมวัน-เวลา และ snapshot ค่า `Holdtime` ณ ตอนที่บันทึก
- **จัดการ 8 Status เองได้**: เปลี่ยนชื่อ, สี, ลำดับ และกำหนดสถานะปิดเคสได้ในหน้า Settings
- **แนบและอ่านไฟล์ PDF ในเว็บ**: ลากไฟล์ PDF มาวางในแต่ละ Lot และกดเปิดดูได้ทันทีในหน้าเว็บ
- **Dark / Light Mode**: ธีมมาตรฐานของ shadcn/ui (ค่าเริ่มต้น Dark mode)

## วิธีเปิดใช้งาน (สำหรับใช้งานจริง)
1. ดับเบิลคลิกไฟล์ `start-app.bat`
2. ระบบจะสตาร์ทเซิร์ฟเวอร์และเปิดหน้าเว็บที่ `http://localhost:3456` ให้อัตโนมัติ
3. เมื่อใช้งานเสร็จ ให้ปิดหน้าต่าง Command Prompt

## วิธีรันสำหรับพัฒนา (Dev Mode)
รันคำสั่งเดียวที่โฟลเดอร์หลัก (เปิดทั้ง Backend + Frontend พร้อมกัน):
```powershell
npm run dev
```
* **Frontend (Vite HMR)**: `http://localhost:5173`
* **Backend API**: `http://localhost:3456`
* *(หรือรันแยกได้ด้วย `npm run dev:server` และ `npm run dev:client`)*

เมื่อแก้โค้ดเสร็จ สั่ง build ใหม่เพื่ออัปเดตตัว `start-app.bat`:
```powershell
npm run build
```

## การสำรองข้อมูล (Backup)
ข้อมูลทั้งหมดเก็บอยู่ในโฟลเดอร์ `data/` เพียงโฟลเดอร์เดียว:
- `data/app.db` — ฐานข้อมูล SQLite
- `data/pdfs/` — ไฟล์ PDF ที่แนบไว้

หากต้องการสำรองข้อมูลหรือย้ายเครื่อง แค่ก๊อปปี้โฟลเดอร์ `data/` เก็บไว้ได้เลยครับ
