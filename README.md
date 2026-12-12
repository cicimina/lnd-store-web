# LND Store (เว็บใหม่)

หน้าเว็บอยู่ใน GitHub ส่วนสต๊อกไอดีและประวัติการขายอยู่ใน Google Sheet "สต๊อก" (แท็บ Stock และ History เดิม)
ตรงกลางมี Google Apps Script ทำหน้าที่เป็น API: หน้าเว็บเห็นแค่ชื่อสินค้า ราคา และจำนวนคงเหลือ
Username/Password จะถูกส่งให้ผู้ซื้อหลังตรวจการชำระเงินแล้วเท่านั้น

```
เบราว์เซอร์ลูกค้า ──> GitHub Pages (index.html, assets/, config.js)
        │
        └──> Apps Script Web App (apps-script/Code.gs) ──> Google Sheet: Stock / History
                     ├──> EasySlip (ตรวจสลิปพร้อมเพย์)
                     └──> Stripe Checkout (จ่ายบัตร)
```

## โหมดตัวอย่าง
ถ้า `API_URL` ใน `config.js` ว่าง เว็บจะใช้ข้อมูลจำลอง ไม่แตะชีตจริง ใช้ดูหน้าตาและลองกดสั่งซื้อได้

## ติดตั้ง Apps Script (ทำครั้งเดียว)
1. เปิดชีต "สต๊อก" > ส่วนขยาย > Apps Script
2. วางโค้ดจาก `apps-script/Code.gs` แทนของเดิม ราคาอยู่ใน `PRODUCTS` (price = แบบทั่วไป, fastPrice = Fast Track)
3. Project Settings > Script properties ใส่ค่า `EASYSLIP_KEY`, `STRIPE_SECRET_KEY`, `PROMPTPAY_ID`, `TRUEMONEY_NUMBER`, `RECEIVER_NAME` (แนะนำ ใส่ชื่อบัญชีรับเงิน คั่นด้วย , เช่น ไทย,อังกฤษ), `SITE_URL`
4. Deploy > New deployment > Web app: Execute as **Me**, Who has access **Anyone**
5. คัดลอกลิงก์ที่ลงท้าย `/exec` มาใส่ `API_URL` ใน `config.js` และใส่ลิงก์ติดต่อร้านใน `CONTACT_URL`
6. ใน Stripe เปิดใช้ PromptPay (Settings > Payment methods) ถ้าจะใช้โค้ดโปรโมชั่น ให้สร้าง Promotion code ใน Stripe

คีย์ลับต้องอยู่ใน Script properties เท่านั้น ห้ามใส่ใน `config.js` หรือไฟล์ใดใน GitHub

## เพิ่มสินค้าใหม่
- เพิ่มไอดีในแท็บ Stock ตามปกติ (Status = พร้อมขาย)
- ถ้าเป็นสินค้าชื่อใหม่ ให้เพิ่มบรรทัดใน `PRODUCTS` ของ Apps Script แล้ว Deploy > Manage deployments > Edit > New version

## ผูกโดเมน lnd.store (ทำหลังอนุมัติ)
1. GitHub repo > Settings > Pages > Custom domain ใส่ `lnd.store`
2. ที่ผู้ให้บริการโดเมน ตั้ง A record ไปที่ 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153 และ CNAME `www` ไปที่ `cicimina.github.io`
3. ติ๊ก Enforce HTTPS แล้วตั้ง `SITE_URL` ใน Script properties เป็น `https://lnd.store/`
