// ตั้งค่าเว็บ
// API_URL: ลิงก์ Web App ของ Apps Script (ลงท้ายด้วย /exec)
// ถ้าเว้นว่างไว้ เว็บจะทำงานใน "โหมดตัวอย่าง" ใช้ข้อมูลจำลอง ไม่แตะชีตจริง
window.LND_CONFIG = {
  API_URL: "https://script.google.com/macros/s/AKfycbxhzgpahRvGwR_1bHaGNblcCo7UHUC4yJKjrX2E0O-35IeQVSUuOnoZSn2uEzxvW68kQw/exec",
  CONTACT_URL: "https://m.me/100070147893299", // ลิงก์ปุ่ม "ติดต่อร้าน" เช่น https://line.me/ti/p/~yourid หรือเพจ Facebook
  STOCK_REFRESH_SECONDS: 30,
  // บัญชีรับโอน (แบบทั่วไป) แสดงให้ลูกค้าเห็นในหน้าชำระเงิน
  BANK: { name: "ธนาคารกรุงไทย", number: "7310586581", holder: "ปภาดา บุญสร้าง" },
  // รูป QR ของธนาคารตามยอดเงิน ถ้ายอดไหนไม่มีรูป เว็บจะสร้าง QR พร้อมเพย์ให้เอง
  QR_IMAGES: { 100: "assets/qr-100.jpg", 150: "assets/qr-150.jpg" },
};
