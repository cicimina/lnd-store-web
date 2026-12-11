/**
 * LND Store API — Google Apps Script ที่ผูกกับชีต "สต๊อก"
 *
 * ใช้แท็บเดิม:
 *   Stock   : ประเภท | ชื่อสินค้า | Username | Password | Status (พร้อมขาย / ขายแล้ว)
 *   History : วันที่ทำรายการ | รหัสอ้างอิงสลิป | ประเภทไอดี | (Username — สคริปต์เพิ่มให้ เพื่อให้ลูกค้าดูรหัสซ้ำได้)
 *
 * ความลับทั้งหมดเก็บใน Project Settings > Script properties (ไม่อยู่ในโค้ด ไม่อยู่ใน GitHub):
 *   EASYSLIP_KEY       คีย์ EasySlip
 *   STRIPE_SECRET_KEY  คีย์ลับ Stripe (sk_live_... หรือ sk_test_...)
 *   PROMPTPAY_ID       เบอร์หรือเลขบัตรพร้อมเพย์สำหรับสร้าง QR
 *   RECEIVER_NAME      (ไม่บังคับ) คำในชื่อบัญชีผู้รับ ใช้กันสลิปที่โอนเข้าบัญชีอื่น
 *   SITE_URL           (ไม่บังคับ) ลิงก์เว็บจริง เช่น https://lnd.store/ ใช้เป็นหน้ากลับจาก Stripe
 *
 * Username/Password จะถูกส่งออกไปเฉพาะหลังชำระเงินที่ตรวจแล้วเท่านั้น
 */

// ราคาและรายละเอียดสินค้า: key = "ประเภท|ชื่อสินค้า" ให้ตรงกับแท็บ Stock
// สินค้าที่มีใน Stock แต่ไม่มีในนี้จะไม่แสดงบนเว็บ (กันขายโดยไม่มีราคา)
const PRODUCTS = {
  "EN|ดองล้วน1200โรล": { price: 100, image: "", desc: "ไอดีเซิร์ฟ EN ดองล้วน 1200 โรล" },
  "JP|ดองล้วน1700โรล": { price: 150, image: "", desc: "ไอดีเซิร์ฟ JP ดองล้วน 1700 โรล" },
};

const STOCK_SHEET = "Stock";
const HISTORY_SHEET = "History";
const READY = "พร้อมขาย";
const SOLD = "ขายแล้ว";
const SLIP_MAX_AGE_HOURS = 24;

// ---------------- entry points ----------------
function doGet(e) {
  try {
    if ((e.parameter.action || "stock") === "stock") return json(getStock());
    return json({ ok: false, error: "unknown action" });
  } catch (err) {
    return json({ ok: false, error: String(err.message || err) });
  }
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents || "{}");
    switch (body.action) {
      case "verifySlip": return json(verifySlip(body));
      case "stripeCheckout": return json(stripeCheckout(body));
      case "stripeConfirm": return json(stripeConfirm(body));
      default: return json({ ok: false, error: "unknown action" });
    }
  } catch (err) {
    console.error(err);
    return json({ ok: false, error: "ระบบขัดข้อง กรุณาติดต่อแอดมิน" });
  }
}

// ---------------- stock ----------------
function getStock() {
  const rows = readStock();
  const counts = {};
  rows.forEach((r) => { if (r.status === READY) counts[r.key] = (counts[r.key] || 0) + 1; });
  const products = Object.keys(PRODUCTS).map((key) => {
    const [type, name] = key.split("|");
    const p = PRODUCTS[key];
    return { id: key, type, name, price: p.price, image: p.image || "", desc: p.desc || "", stock: counts[key] || 0 };
  });
  const props = PropertiesService.getScriptProperties();
  return {
    ok: true,
    products,
    promptpay: props.getProperty("PROMPTPAY_ID") || "",
    stripe: !!props.getProperty("STRIPE_SECRET_KEY"),
  };
}

function readStock() {
  const sh = SpreadsheetApp.getActive().getSheetByName(STOCK_SHEET);
  const values = sh.getDataRange().getValues();
  const h = values[0].map(String);
  const c = {
    type: h.indexOf("ประเภท"), name: h.indexOf("ชื่อสินค้า"),
    user: h.indexOf("Username"), pass: h.indexOf("Password"), status: h.indexOf("Status"),
  };
  const out = [];
  for (let i = 1; i < values.length; i++) {
    const v = values[i];
    if (!v[c.user]) continue;
    out.push({
      row: i + 1, statusCol: c.status + 1,
      key: String(v[c.type]).trim() + "|" + String(v[c.name]).trim(),
      username: String(v[c.user]), password: String(v[c.pass]), status: String(v[c.status]).trim(),
    });
  }
  return out;
}

// ---------------- order core ----------------
function findHistory(ref) {
  const sh = SpreadsheetApp.getActive().getSheetByName(HISTORY_SHEET);
  const values = sh.getDataRange().getValues();
  return values.slice(1).filter((r) => String(r[1]) === ref).map((r) => String(r[3] || ""));
}

function itemsFromUsernames(usernames) {
  const byUser = {};
  readStock().forEach((r) => { byUser[r.username] = r; });
  return usernames.filter((u) => byUser[u]).map((u) => ({ username: u, password: byUser[u].password }));
}

/** ตัดสต๊อกและบันทึกประวัติ ภายใต้ล็อก กันขายไอดีเดียวซ้ำ */
function fulfil(ref, productId, qty) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const already = findHistory(ref);
    if (already.length) return { ok: true, ref, items: itemsFromUsernames(already), repeat: true };

    const ready = readStock().filter((r) => r.key === productId && r.status === READY);
    if (ready.length < qty) return { ok: false, outOfStock: true, error: "สินค้าไม่พอ กรุณาติดต่อแอดมิน" };

    const ss = SpreadsheetApp.getActive();
    const stock = ss.getSheetByName(STOCK_SHEET);
    const hist = ss.getSheetByName(HISTORY_SHEET);
    if (!hist.getRange(1, 4).getValue()) hist.getRange(1, 4).setValue("Username");

    const picked = ready.slice(0, qty);
    const now = Utilities.formatDate(new Date(), "Asia/Bangkok", "yyyy-MM-dd HH:mm:ss");
    const type = productId.split("|")[0];
    picked.forEach((r) => {
      stock.getRange(r.row, r.statusCol).setValue(SOLD);
      hist.appendRow([now, ref, type, r.username]);
    });
    SpreadsheetApp.flush();
    return { ok: true, ref, items: picked.map((r) => ({ username: r.username, password: r.password })) };
  } finally {
    lock.releaseLock();
  }
}

function priceOf(productId, qty) {
  const p = PRODUCTS[productId];
  if (!p) throw new Error("ไม่พบสินค้า");
  qty = Math.floor(Number(qty));
  if (!(qty >= 1 && qty <= 20)) throw new Error("จำนวนไม่ถูกต้อง");
  return { qty, total: p.price * qty };
}

// ---------------- EasySlip ----------------
function verifySlip(body) {
  const { qty, total } = priceOf(body.productId, body.qty);
  const key = PropertiesService.getScriptProperties().getProperty("EASYSLIP_KEY");
  if (!key) return { ok: false, error: "ยังไม่ได้ตั้งค่า EasySlip" };

  const res = UrlFetchApp.fetch("https://api.easyslip.com/v1/verify", {
    method: "post",
    contentType: "application/json",
    headers: { Authorization: "Bearer " + key },
    payload: JSON.stringify({ data: String(body.image || "") }),
    muteHttpExceptions: true,
  });
  const r = JSON.parse(res.getContentText() || "{}");
  if (r.status !== 200 || !r.data) {
    const m = { invalid_base64: "ไฟล์รูปไม่ถูกต้อง", image_size_too_large: "รูปใหญ่เกินไป", slip_pending: "ธนาคารยังไม่ยืนยันสลิป ลองใหม่ในอีก 5 นาที", slip_not_found: "ไม่พบข้อมูลสลิปนี้", qrcode_not_found: "ไม่พบ QR บนสลิป" };
    return { ok: false, error: m[r.message] || "ตรวจสลิปไม่ผ่าน" };
  }
  const d = r.data;
  const ref = String(d.transRef);

  // สลิปที่เคยใช้แล้ว: คืนไอดีเดิมให้ (กรณีลูกค้าปิดหน้าไป) แทนที่จะขายใหม่
  const already = findHistory(ref);
  if (already.length) return { ok: true, ref, items: itemsFromUsernames(already), repeat: true };

  const amount = Number(d.amount && d.amount.amount);
  if (amount < total) return { ok: false, error: `ยอดในสลิป ฿${amount} ไม่ถึงยอดที่ต้องชำระ ฿${total}` };

  const ageH = (Date.now() - new Date(d.date).getTime()) / 36e5;
  if (ageH > SLIP_MAX_AGE_HOURS) return { ok: false, error: "สลิปนี้เก่าเกินไป" };

  const want = PropertiesService.getScriptProperties().getProperty("RECEIVER_NAME");
  if (want) {
    const acc = (d.receiver && d.receiver.account) || {};
    const names = [acc.name && acc.name.th, acc.name && acc.name.en].filter(Boolean).join(" ");
    if (names.indexOf(want) === -1) return { ok: false, error: "บัญชีผู้รับในสลิปไม่ใช่บัญชีของร้าน" };
  }

  return fulfil(ref, body.productId, qty);
}

// ---------------- Stripe ----------------
function stripe(method, path, payload) {
  const key = PropertiesService.getScriptProperties().getProperty("STRIPE_SECRET_KEY");
  if (!key) throw new Error("ยังไม่ได้ตั้งค่า Stripe");
  const res = UrlFetchApp.fetch("https://api.stripe.com/v1/" + path, {
    method, payload, muteHttpExceptions: true,
    headers: { Authorization: "Bearer " + key },
  });
  return JSON.parse(res.getContentText());
}

function stripeCheckout(body) {
  const { qty, total } = priceOf(body.productId, body.qty);
  const available = readStock().filter((r) => r.key === body.productId && r.status === READY).length;
  if (available < qty) return { ok: false, error: "สินค้าไม่พอ" };

  const site = PropertiesService.getScriptProperties().getProperty("SITE_URL") || body.returnUrl;
  const [type, name] = body.productId.split("|");
  const s = stripe("post", "checkout/sessions", {
    mode: "payment",
    success_url: site + "?session_id={CHECKOUT_SESSION_ID}",
    cancel_url: site,
    "line_items[0][quantity]": String(qty),
    "line_items[0][price_data][currency]": "thb",
    "line_items[0][price_data][unit_amount]": String(PRODUCTS[body.productId].price * 100),
    "line_items[0][price_data][product_data][name]": `${type} ${name}`,
    "metadata[productId]": body.productId,
    "metadata[qty]": String(qty),
    "metadata[total]": String(total),
  });
  if (!s.url) return { ok: false, error: (s.error && s.error.message) || "สร้างรายการชำระเงินไม่สำเร็จ" };
  return { ok: true, url: s.url };
}

function stripeConfirm(body) {
  const sid = String(body.sessionId || "");
  if (!/^cs_[A-Za-z0-9_]+$/.test(sid)) return { ok: false, error: "รหัสการชำระเงินไม่ถูกต้อง" };
  const s = stripe("get", "checkout/sessions/" + sid);
  if (s.payment_status !== "paid") return { ok: false, error: "ยังไม่ได้รับการชำระเงิน" };

  const ref = "STRIPE:" + s.payment_intent;
  const productId = s.metadata.productId;
  const qty = Number(s.metadata.qty);
  if (s.amount_total < priceOf(productId, qty).total * 100) return { ok: false, error: "ยอดชำระไม่ตรง กรุณาติดต่อแอดมิน" };

  const r = fulfil(ref, productId, qty);
  if (!r.ok && r.outOfStock) {
    stripe("post", "refunds", { payment_intent: s.payment_intent });
    return { ok: false, error: "ขออภัย สินค้าหมดระหว่างชำระเงิน ระบบคืนเงินเข้าบัตรให้อัตโนมัติแล้ว" };
  }
  return r;
}

// ---------------- util ----------------
function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
