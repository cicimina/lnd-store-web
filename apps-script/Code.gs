/**
 * LND Store API — Google Apps Script ที่ผูกกับชีต "สต๊อก"
 *
 * ใช้แท็บเดิม:
 *   Stock   : ประเภท | ชื่อสินค้า | Username | Password | Status (พร้อมขาย / ขายแล้ว)
 *   History : วันที่ทำรายการ | รหัสอ้างอิงสลิป | ประเภทไอดี | (Username — สคริปต์เพิ่มให้ เพื่อให้ลูกค้าดูรหัสซ้ำได้)
 *
 * ค่าตั้งค่าอ่านจาก Script properties ก่อน ถ้าไม่มีจะใช้ค่าใน SETTINGS ด้านล่าง (คีย์ลับห้ามขึ้น GitHub):
 *   EASYSLIP_KEY       คีย์ EasySlip
 *   STRIPE_SECRET_KEY  คีย์ลับ Stripe (sk_live_... หรือ sk_test_...)
 *   PROMPTPAY_ID       เบอร์หรือเลขบัตรพร้อมเพย์สำหรับสร้าง QR (แบบทั่วไป · ธนาคาร)
 *   TRUEMONEY_NUMBER   เบอร์ TrueMoney Wallet ของร้าน (แบบทั่วไป · TrueMoney)
 *   RECEIVER_NAME      (แนะนำ) คำในชื่อบัญชีผู้รับ คั่นด้วย , ได้ เช่น ปภาดา,Prapada ใช้กันสลิปที่โอนเข้าบัญชีอื่น
 *   SITE_URL           (ไม่บังคับ) ลิงก์เว็บจริง เช่น https://lnd.store/ ใช้เป็นหน้ากลับจาก Stripe
 *
 * Username/Password จะถูกส่งออกไปเฉพาะหลังชำระเงินที่ตรวจแล้วเท่านั้น
 */

// ราคา: price = แบบทั่วไป (แนบสลิป), fastPrice = Fast Track (Stripe PromptPay)
// key = "ประเภท|ชื่อสินค้า" ให้ตรงกับแท็บ Stock
// สินค้าที่มีใน Stock แต่ไม่มีในนี้จะไม่แสดงบนเว็บ (กันขายโดยไม่มีราคา)
const PRODUCTS = {
  "EN|ดองล้วน1200โรล": { price: 100, fastPrice: 105, feat: "1,200 โรล เซิร์ฟเวอร์ EN" },
  "JP|ดองล้วน1700โรล": { price: 150, fastPrice: 155, feat: "1,700 โรล เซิร์ฟเวอร์ JP" },
};

// ค่าตั้งต้น: ถ้าใน Script properties มีค่าชื่อเดียวกัน จะใช้ค่าใน Script properties ก่อน
// อย่าใส่คีย์ลับลงไฟล์นี้ใน GitHub (ใส่ได้เฉพาะในโปรเจกต์ Apps Script ของชีต)
const SETTINGS = {
  EASYSLIP_KEY: "",
  STRIPE_SECRET_KEY: "",
  PROMPTPAY_ID: "0638243703",
  TRUEMONEY_NUMBER: "0638243703",
  RECEIVER_NAME: "ปภาดา,Prapada",
  SITE_URL: "",
};
function setting(name) {
  return PropertiesService.getScriptProperties().getProperty(name) || SETTINGS[name] || "";
}

// ชีต "สต๊อก": ใช้ได้ทั้งสคริปต์ที่ผูกกับชีต และสคริปต์แยก (script.new) ที่ไม่ไปทับโค้ดเว็บเดิม
const SHEET_ID = "1-mJqdeJq0YPjqUPKVqSctGnUbPfIOmsjFMEQ6Jpqraw";
function book() {
  return SpreadsheetApp.getActive() || SpreadsheetApp.openById(SHEET_ID);
}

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
      case "stripeQR": return json(stripeQR(body));
      case "freeClaim": return json(freeClaim(body));
      case "stripeStatus": return json(stripeStatus(body));
      case "stripeCancel": return json(stripeCancel(body));
      case "checkPromo": return json(checkPromo(body));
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
    return { id: key, type, name, price: p.price, fastPrice: p.fastPrice, feat: p.feat || "", stock: counts[key] || 0 };
  });
  return {
    ok: true,
    products,
    promptpay: setting("PROMPTPAY_ID") || "",
    truemoney: setting("TRUEMONEY_NUMBER") || "",
    stripe: !!setting("STRIPE_SECRET_KEY"),
  };
}

function readStock() {
  const sh = book().getSheetByName(STOCK_SHEET);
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
  const sh = book().getSheetByName(HISTORY_SHEET);
  const values = sh.getDataRange().getValues();
  return values.slice(1).filter((r) => String(r[1]) === ref).map((r) => String(r[3] || ""));
}

function itemsFromUsernames(usernames) {
  const byUser = {};
  readStock().forEach((r) => { byUser[r.username] = r; });
  return usernames.filter((u) => byUser[u]).map((u) => ({ username: u, password: byUser[u].password }));
}

/** ตัดสต๊อกและบันทึกประวัติ ภายใต้ล็อก กันขายไอดีเดียวซ้ำ */
function fulfil(ref, productId, qty, promo) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const already = findHistory(ref);
    if (already.length) return { ok: true, ref, items: itemsFromUsernames(already), repeat: true };

    const ready = readStock().filter((r) => r.key === productId && r.status === READY);
    if (ready.length < qty) return { ok: false, outOfStock: true, error: "สินค้าไม่พอ กรุณาติดต่อแอดมิน" };

    const ss = book();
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
    if (promo) usePromo(promo);
    SpreadsheetApp.flush();
    return { ok: true, ref, items: picked.map((r) => ({ username: r.username, password: r.password })) };
  } finally {
    lock.releaseLock();
  }
}

function productOf(productId) {
  const p = PRODUCTS[productId];
  if (!p) throw new Error("ไม่พบสินค้า");
  return p;
}

// ---------------- แบบทั่วไป: EasySlip (ธนาคาร / TrueMoney) ----------------
function easyslip(kind, image, key) {
  let res;
  if (kind === "truemoney") {
    const b64 = image.replace(/^data:[^,]+,/, "");
    const blob = Utilities.newBlob(Utilities.base64Decode(b64), "image/jpeg", "slip.jpg");
    res = UrlFetchApp.fetch("https://api.easyslip.com/v1/verify/truewallet", {
      method: "post", headers: { Authorization: "Bearer " + key }, payload: { file: blob }, muteHttpExceptions: true,
    });
  } else {
    // ลิงก์เดียวกับโค้ดเว็บเดิมที่ใช้งานได้อยู่ (ตรวจได้ทั้งธนาคารและทรูที่ผูกบัญชีไว้) ถ้าไม่ได้ค่อยลองลิงก์สำรอง
    const b64 = image.replace(/^data:[^,]+,/, "");
    res = UrlFetchApp.fetch("https://developer.easyslip.com/api/v1/verify", {
      method: "post", contentType: "application/json", headers: { Authorization: "Bearer " + key },
      payload: JSON.stringify({ image: b64 }), muteHttpExceptions: true,
    });
    const code = res.getResponseCode();
    if (code === 404 || code === 405 || code >= 500) {
      res = UrlFetchApp.fetch("https://api.easyslip.com/v1/verify", {
        method: "post", contentType: "application/json", headers: { Authorization: "Bearer " + key },
        payload: JSON.stringify({ data: image }), muteHttpExceptions: true,
      });
    }
  }
  try { return JSON.parse(res.getContentText() || "{}"); } catch (e) { return { status: res.getResponseCode(), message: "bad_response" }; }
}

function verifySlip(body) {
  const p = productOf(body.productId);
  const key = setting("EASYSLIP_KEY");
  if (!key) return { ok: false, error: "ยังไม่ได้ตั้งค่า EasySlip" };
  const image = String(body.image || "");

  // ลองตามช่องทางที่ลูกค้าเลือกก่อน ถ้าไม่ผ่านให้ลองอีกแบบอัตโนมัติ
  // (ลูกค้าหลายคนสแกน QR พร้อมเพย์ด้วยแอป TrueMoney หรือเลือกผิดช่อง สลิปจึงเป็นคนละแบบกับที่เลือก)
  const first = body.method === "truemoney" ? "truemoney" : "bank";
  const order = [first, first === "bank" ? "truemoney" : "bank"];
  let r, kind;
  for (const k of order) {
    r = easyslip(k, image, key);
    kind = k;
    if (r.status === 200 && r.data) break;
    if (["image_size_too_large", "invalid_base64", "quota_exceeded", "unauthorized", "slip_pending"].indexOf(r.message) !== -1) break;
  }
  if (r.status !== 200 || !r.data) {
    const m = { invalid_base64: "ไฟล์รูปไม่ถูกต้อง", invalid_image: "ไฟล์รูปไม่ถูกต้อง", image_size_too_large: "รูปใหญ่เกินไป", slip_pending: "ธนาคารยังไม่ยืนยันสลิป ลองใหม่ในอีก 5 นาที", slip_not_found: "ไม่พบข้อมูลสลิปนี้", qrcode_not_found: "ไม่พบ QR บนสลิป กรุณาใช้รูปสลิปเต็มใบ", quota_exceeded: "ระบบตรวจสลิปเต็มโควตา กรุณาติดต่อร้าน", unauthorized: "ระบบตรวจสลิปตั้งค่าไม่ถูกต้อง กรุณาติดต่อร้าน" };
    return { ok: false, error: m[r.message] || "ตรวจสลิปไม่ผ่าน กรุณาติดต่อร้านพร้อมแนบสลิป" };
  }
  const isTW = kind === "truemoney";
  const d = r.data;
  const ref = isTW ? "TW:" + d.transactionId : String(d.transRef || d.transactionId);

  // สลิปที่เคยใช้แล้ว: คืนไอดีเดิมให้ (กรณีลูกค้าปิดหน้าไป) แทนที่จะขายใหม่
  const already = findHistory(ref);
  if (already.length) return { ok: true, ref, items: itemsFromUsernames(already), repeat: true };

  const amount = Number(d.amount && typeof d.amount === "object" ? d.amount.amount : d.amount);
  let need = p.price, usedPromo = "";
  if (body.promo) { const pr = promoPrice(body.promo, p.price, false); if (pr.ok) { need = pr.final; usedPromo = body.promo; } }
  if (!(amount >= need)) return { ok: false, error: `ยอดในสลิป ฿${amount} ไม่ถึงราคา ฿${need}` };

  const when = d.time && !/T/.test(String(d.date)) ? new Date(d.date + "T" + d.time + "+07:00") : new Date(d.date);
  const ageH = (Date.now() - when.getTime()) / 36e5;
  if (ageH > SLIP_MAX_AGE_HOURS) return { ok: false, error: "สลิปนี้เก่าเกินไป" };

  // ตรวจว่าโอนเข้าบัญชีร้าน: ชื่อผู้รับต้องมีคำใน RECEIVER_NAME (ใส่ได้หลายคำ คั่นด้วย ,)
  // TrueMoney ตรวจเลขท้าย 4 ตัวของเบอร์ผู้รับด้วย ถ้า EasySlip ส่งมา
  const rc = d.receiver || {};
  const want = (setting("RECEIVER_NAME") || "").split(",").map((x) => x.trim()).filter(Boolean);
  const names = isTW ? String(rc.name || "") : [rc.account && rc.account.name && rc.account.name.th, rc.account && rc.account.name && rc.account.name.en, rc.displayName, rc.name].filter(Boolean).join(" ");
  const nameOk = !want.length || !names || want.some((w) => names.toLowerCase().indexOf(w.toLowerCase()) !== -1);
  let phoneOk = true;
  const tm = (setting("TRUEMONEY_NUMBER") || "").replace(/\D/g, "");
  const rp = String(rc.phone || "").replace(/\D/g, "");
  if (isTW && tm && rp.length >= 4) phoneOk = tm.slice(-4) === rp.slice(-4);
  if (!nameOk || !phoneOk) return { ok: false, error: "บัญชีผู้รับในสลิปไม่ใช่บัญชีของร้าน" };

  return fulfil(ref, body.productId, 1, usedPromo);
}

// ---------------- Fast Track: Stripe (PromptPay หรือบัตร) ----------------
function stripe(method, path, payload) {
  const key = setting("STRIPE_SECRET_KEY");
  if (!key) throw new Error("ยังไม่ได้ตั้งค่า Stripe");
  const opt = { method, muteHttpExceptions: true, headers: { Authorization: "Bearer " + key, "Stripe-Version": "2024-06-20" } };
  if (payload) opt.payload = payload;
  return JSON.parse(UrlFetchApp.fetch("https://api.stripe.com/v1/" + path, opt).getContentText());
}

function findPromo(code) {
  code = String(code || "").trim();
  if (!code) return null;
  const r = stripe("get", "promotion_codes?active=true&limit=1&code=" + encodeURIComponent(code));
  const pc = r.data && r.data[0];
  if (!pc || !pc.coupon || !pc.coupon.valid) return null;
  return pc;
}
function discountFor(pc, priceBaht) {
  const c = pc.coupon;
  if (c.amount_off) return { off: Math.min(priceBaht, c.amount_off / 100), label: `ลด ฿${c.amount_off / 100}` };
  if (c.percent_off) return { off: Math.round(priceBaht * c.percent_off) / 100, label: `ลด ${c.percent_off}%` };
  return { off: 0, label: "" };
}

// ---------------- โค้ดโปรโมชั่น: แท็บ Promo ในชีต (ใช้ได้ทั้ง 2 ช่องทาง) ----------------
// Promo : วันที่เริ่ม | วันที่หมดเขต | ส่วนลด(เป็นเปอร์เซ็นต์) | รหัสโปร | จำนวน | (ใช้ไปแล้ว — สคริปต์นับให้)
//   ใช้ได้ถึงสิ้นวันหมดเขต • จำนวน = ตัวเลข หรือ "no limit"/เว้นว่าง = ไม่จำกัด
const PROMO_SHEET = "Promo";
function promoDate(v, endOfDay) {
  let d = null;
  if (v instanceof Date) d = new Date(v.getTime());
  else {
    const m = String(v || "").trim().match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
    if (m) d = new Date(Number(m[3]) > 2400 ? Number(m[3]) - 543 : Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  }
  if (!d || isNaN(d)) return null;
  if (endOfDay) d.setHours(23, 59, 59, 999); else d.setHours(0, 0, 0, 0);
  return d;
}
function sheetPromo(code) {
  const sh = book().getSheetByName(PROMO_SHEET);
  if (!sh) return null;
  const want = String(code || "").trim().toUpperCase();
  const rows = sh.getDataRange().getValues().slice(1);
  const now = new Date();
  for (const r of rows) {
    if (String(r[3] || "").trim().toUpperCase() !== want) continue;
    const start = promoDate(r[0], false), end = promoDate(r[1], true);
    const pct = Math.max(0, Math.min(100, Number(r[2]) || 0));
    if ((start && now < start) || (end && now > end) || !pct) return { expired: true };
    const limit = Number(String(r[4] || "").trim());
    if (String(r[4] || "").trim() !== "" && isFinite(limit) && (Number(r[5]) || 0) >= limit) return { full: true };
    return { pct };
  }
  return null;
}
// นับการใช้โค้ด (เรียกภายใน lock ของ fulfil หลังขายสำเร็จ)
function usePromo(code) {
  const want = String(code || "").trim().toUpperCase();
  if (!want) return;
  const sh = book().getSheetByName(PROMO_SHEET);
  if (!sh) return;
  if (!sh.getRange(1, 6).getValue()) sh.getRange(1, 6).setValue("ใช้ไปแล้ว");
  const codes = sh.getRange(1, 4, sh.getLastRow(), 1).getValues();
  for (let i = 1; i < codes.length; i++) {
    if (String(codes[i][0] || "").trim().toUpperCase() === want) {
      const c = sh.getRange(i + 1, 6);
      c.setValue((Number(c.getValue()) || 0) + 1);
      return;
    }
  }
}

// คืนราคาหลังหักส่วนลด: base = ราคาของช่องทางที่ลูกค้าเลือก
function promoPrice(code, base, allowStripe) {
  code = String(code || "").trim();
  if (!code) return { ok: true, final: base, off: 0, label: "" };
  const sp = sheetPromo(code);
  if (sp && sp.pct) {
    const off = Math.round(base * sp.pct) / 100;
    return { ok: true, final: Math.max(0, base - off), off, label: `ลด ${sp.pct}%`, pct: sp.pct, source: "sheet" };
  }
  if (sp && sp.expired) return { ok: false, error: "โค้ดนี้หมดอายุหรือยังไม่เริ่มใช้" };
  if (sp && sp.full) return { ok: false, error: "โค้ดนี้ถูกใช้ครบจำนวนสิทธิ์แล้ว" };
  if (allowStripe && setting("STRIPE_SECRET_KEY")) {
    const pc = findPromo(code);
    if (pc) { const d = discountFor(pc, base); return { ok: true, final: Math.max(0, base - d.off), off: d.off, label: d.label, source: "stripe", pc }; }
  }
  return { ok: false, error: "ไม่พบโค้ดนี้ หรือโค้ดหมดอายุแล้ว" };
}

function checkPromo(body) {
  const p = productOf(body.productId);
  const fast = body.method !== "general";
  const r = promoPrice(body.code, fast ? p.fastPrice : p.price, fast);
  if (!r.ok) return r;
  return { ok: true, label: r.label, amountOff: r.off, pct: r.pct || 0, final: r.final };
}

// ส่วนลด 100%: รับไอดีได้เลยโดยไม่ต้องชำระเงิน
function freeClaim(body) {
  const p = productOf(body.productId);
  const fast = body.method !== "general";
  const r = promoPrice(body.promo, fast ? p.fastPrice : p.price, false);
  if (!r.ok) return r;
  if (r.final > 0) return { ok: false, error: "โค้ดนี้ยังต้องชำระเงิน" };
  return fulfil("PROMO:" + String(body.promo).trim().toUpperCase() + ":" + Utilities.getUuid().slice(0, 8), body.productId, 1, body.promo);
}

function stripeCheckout(body) {
  const p = productOf(body.productId);
  const available = readStock().filter((r) => r.key === body.productId && r.status === READY).length;
  if (!available) return { ok: false, error: "สินค้าหมด" };
  const email = String(body.email || "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "อีเมลไม่ถูกต้อง" };

  const site = setting("SITE_URL") || body.returnUrl;
  const [type, name] = body.productId.split("|");
  const payload = {
    mode: "payment",
    "payment_method_types[0]": body.card ? "card" : "promptpay",
    customer_email: email,
    success_url: site + "?session_id={CHECKOUT_SESSION_ID}",
    cancel_url: site,
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "thb",
    "line_items[0][price_data][unit_amount]": String(Math.round(p.fastPrice * 100)),
    "line_items[0][price_data][product_data][name]": `ไอดีเซิร์ฟเวอร์ ${type} · ${name}`,
    "metadata[productId]": body.productId,
  };
  if (body.promo) {
    const pr = promoPrice(body.promo, p.fastPrice, true);
    if (!pr.ok) return pr;
    if (pr.final <= 0) return { ok: false, error: "โค้ดนี้รับฟรี กดปุ่มรับไอดีได้เลย" };
    if (pr.source === "stripe") payload["discounts[0][promotion_code]"] = pr.pc.id;
    else payload["line_items[0][price_data][unit_amount]"] = String(Math.round(pr.final * 100));
    payload["metadata[expected]"] = String(Math.round(pr.final * 100));
    payload["metadata[promo]"] = String(body.promo).trim().toUpperCase();
  }
  const s = stripe("post", "checkout/sessions", payload);
  if (!s.url) return { ok: false, error: (s.error && s.error.message) || "สร้างรายการชำระเงินไม่สำเร็จ" };
  return { ok: true, url: s.url };
}

function stripeConfirm(body) {
  const sid = String(body.sessionId || "");
  if (!/^cs_[A-Za-z0-9_]+$/.test(sid)) return { ok: false, error: "รหัสการชำระเงินไม่ถูกต้อง" };
  const s = stripe("get", "checkout/sessions/" + sid);
  if (s.payment_status !== "paid") return { ok: false, pending: true, error: "ยังไม่ได้รับการชำระเงิน" };

  const productId = s.metadata && s.metadata.productId;
  const p = productOf(productId);
  const gross = (s.amount_total || 0) + ((s.total_details && s.total_details.amount_discount) || 0);
  const expected = Number((s.metadata && s.metadata.expected) || p.fastPrice * 100);
  if (gross < expected) return { ok: false, error: "ยอดชำระไม่ตรง กรุณาติดต่อร้าน" };

  const ref = "STRIPE:" + s.payment_intent;
  const [type, name] = productId.split("|");
  const r = fulfil(ref, productId, 1, s.metadata && s.metadata.promo);
  if (!r.ok && r.outOfStock) {
    stripe("post", "refunds", { payment_intent: s.payment_intent });
    return { ok: false, error: "ขออภัย สินค้าหมดระหว่างชำระเงิน ระบบคืนเงินให้อัตโนมัติแล้ว" };
  }
  r.title = `ไอดีเซิร์ฟเวอร์ ${type} · ${name}`;
  return r;
}

// ---------------- util ----------------
function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ---------------- Fast Track: QR PromptPay บนหน้าเว็บ (Stripe PaymentIntent) ----------------
function stripeQR(body) {
  const p = productOf(body.productId);
  const available = readStock().filter((r) => r.key === body.productId && r.status === READY).length;
  if (!available) return { ok: false, error: "สินค้าหมด" };
  const email = String(body.email || "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "อีเมลไม่ถูกต้อง" };
  let amount = p.fastPrice, promo = "";
  if (body.promo) {
    const pr = promoPrice(body.promo, p.fastPrice, true);
    if (!pr.ok) return pr;
    if (pr.final <= 0) return { ok: false, error: "โค้ดนี้รับฟรี กดปุ่มรับไอดีได้เลย" };
    if (pr.final < 10) return { ok: false, error: "ยอดหลังหักส่วนลดต่ำกว่า ฿10 ซึ่ง Stripe ไม่รับ กรุณาใช้แบบทั่วไป" };
    amount = pr.final;
    promo = String(body.promo).trim().toUpperCase();
  }
  const pi = stripe("post", "payment_intents", {
    amount: String(Math.round(amount * 100)),
    currency: "thb",
    "payment_method_types[0]": "promptpay",
    "payment_method_data[type]": "promptpay",
    "payment_method_data[billing_details][email]": email,
    receipt_email: email,
    confirm: "true",
    description: "ไอดีเซิร์ฟเวอร์ " + body.productId.replace("|", " · "),
    "metadata[productId]": body.productId,
    "metadata[promo]": promo,
  });
  if (pi.error) return { ok: false, error: pi.error.message || "สร้าง QR ไม่สำเร็จ" };
  const q = pi.next_action && pi.next_action.promptpay_display_qr_code;
  if (!q) return { ok: false, error: "สร้าง QR ไม่สำเร็จ กรุณาเปิด PromptPay ใน Stripe" };
  return { ok: true, pi: pi.id, qr: q.image_url_png || "", data: q.data || "", amount };
}

function stripeStatus(body) {
  const id = String(body.pi || "");
  if (!/^pi_[A-Za-z0-9]+$/.test(id)) return { ok: false, error: "รหัสการชำระเงินไม่ถูกต้อง" };
  const pi = stripe("get", "payment_intents/" + id);
  if (pi.error) return { ok: false, error: "ไม่พบรายการชำระเงิน" };
  if (pi.status === "succeeded") {
    const productId = pi.metadata && pi.metadata.productId;
    productOf(productId);
    const [type, name] = productId.split("|");
    const r = fulfil("STRIPE:" + pi.id, productId, 1, pi.metadata && pi.metadata.promo);
    if (!r.ok && r.outOfStock) {
      stripe("post", "refunds", { payment_intent: pi.id });
      return { ok: false, error: "ขออภัย สินค้าหมดระหว่างชำระเงิน ระบบคืนเงินให้อัตโนมัติแล้ว" };
    }
    r.title = `ไอดีเซิร์ฟเวอร์ ${type} · ${name}`;
    return r;
  }
  if (pi.status === "canceled" || (pi.status === "requires_payment_method" && pi.last_payment_error)) {
    return { ok: false, error: "QR หมดอายุหรือถูกยกเลิกแล้ว กรุณาสั่งใหม่" };
  }
  return { ok: false, pending: true };
}

function stripeCancel(body) {
  const id = String(body.pi || "");
  if (!/^pi_[A-Za-z0-9]+$/.test(id)) return { ok: false };
  const pi = stripe("get", "payment_intents/" + id);
  if (pi.status === "requires_action" || pi.status === "requires_payment_method") stripe("post", "payment_intents/" + id + "/cancel");
  return { ok: true };
}
