/**
 * L&D API — ตัวโหลด (วางไฟล์นี้ครั้งเดียว ไม่ต้องแก้อีก)
 * โหลดโค้ดล่าสุดจาก GitHub (apps-script/Code.gs) แล้วทำงาน • แก้โค้ดที่ GitHub แล้วมีผลภายใน 5 นาที ไม่ต้อง deploy ใหม่
 * คีย์ลับทั้งหมดอยู่ใน การตั้งค่าโปรเจกต์ > พร็อพเพอร์ตี้ของสคริปต์ (EASYSLIP_KEY, STRIPE_SECRET_KEY)
 */
var LND_SRC = "https://raw.githubusercontent.com/cicimina/lnd-store-web/main/apps-script/Code.gs";

function lndApi_() {
  var cache = CacheService.getScriptCache();
  var code = cache.get("lnd_src");
  if (!code) {
    var res = UrlFetchApp.fetch(LND_SRC + "?t=" + Date.now(), { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) throw new Error("โหลดโค้ดจาก GitHub ไม่ได้ (" + res.getResponseCode() + ")");
    code = res.getContentText();
    try { cache.put("lnd_src", code, 300); } catch (e) {}
  }
  return new Function(code + "\nreturn { doGet: doGet, doPost: doPost };")();
}

function doGet(e) { return lndApi_().doGet(e); }
function doPost(e) { return lndApi_().doPost(e); }
