(() => {
  "use strict";
  const CFG = window.LND_CONFIG || {};
  const DEMO = !CFG.API_URL;
  const $ = (s, el = document) => el.querySelector(s);
  const fmt = (n) => Number(n).toLocaleString("th-TH");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  let STORE = { products: [], promptpay: "", stripe: false };
  let filter = "ทั้งหมด";

  // ---------- API ----------
  async function api(action, payload) {
    if (DEMO) return demoApi(action, payload);
    if (!payload) {
      const r = await fetch(`${CFG.API_URL}?action=${encodeURIComponent(action)}`);
      return r.json();
    }
    // text/plain เพื่อไม่ให้เบราว์เซอร์ส่ง preflight (Apps Script ไม่รองรับ OPTIONS)
    const r = await fetch(CFG.API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action, ...payload }),
    });
    return r.json();
  }

  function demoApi(action, p) {
    const products = [
      { id: "EN|ดองล้วน1200โรล", type: "EN", name: "ดองล้วน1200โรล", price: 100, stock: 2, image: "", desc: "ไอดีเซิร์ฟ EN ดองทรัพยากรล้วน พร้อมสุ่ม 1200 โรล" },
      { id: "JP|ดองล้วน1700โรล", type: "JP", name: "ดองล้วน1700โรล", price: 150, stock: 2, image: "", desc: "ไอดีเซิร์ฟ JP ดองทรัพยากรล้วน พร้อมสุ่ม 1700 โรล" },
    ];
    return new Promise((res) => setTimeout(() => {
      if (action === "stock") return res({ ok: true, products, promptpay: "0812345678", stripe: true });
      const qty = p.qty || 1;
      const items = Array.from({ length: qty }, (_, i) => ({ username: `DemoUser${i + 1}`, password: `demo${1000 + i}` }));
      if (action === "verifySlip" || action === "stripeConfirm") return res({ ok: true, ref: "DEMO-REF-123456", items });
      if (action === "stripeCheckout") return res({ ok: false, error: "โหมดตัวอย่าง: ยังไม่ได้ใส่ Stripe key จึงยังเปิดหน้าจ่ายบัตรจริงไม่ได้" });
      res({ ok: false, error: "unknown action" });
    }, 700));
  }

  // ---------- PromptPay QR ----------
  function crc16(s) {
    let crc = 0xffff;
    for (let i = 0; i < s.length; i++) {
      crc ^= s.charCodeAt(i) << 8;
      for (let j = 0; j < 8; j++) crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
    return crc.toString(16).toUpperCase().padStart(4, "0");
  }
  const tlv = (id, v) => id + String(v.length).padStart(2, "0") + v;
  function promptpayPayload(target, amount) {
    let t = String(target).replace(/\D/g, "");
    let acc;
    if (t.length >= 15) acc = tlv("03", t);
    else if (t.length >= 13) acc = tlv("02", t);
    else acc = tlv("01", ("0000000000000" + t.replace(/^0/, "66")).slice(-13));
    const merchant = tlv("00", "A000000677010111") + acc;
    let p = tlv("00", "01") + tlv("01", "12") + tlv("29", merchant) + tlv("53", "764") + tlv("58", "TH");
    if (amount) p += tlv("54", Number(amount).toFixed(2));
    p += "6304";
    return p + crc16(p);
  }
  function qrImg(text) {
    const q = qrcode(0, "M");
    q.addData(text); q.make();
    return q.createDataURL(6, 2);
  }

  // ---------- Render ----------
  function renderFilters() {
    const types = ["ทั้งหมด", ...new Set(STORE.products.map((p) => p.type))];
    $("#filters").innerHTML = types.map((t) => `<button class="chip ${t === filter ? "active" : ""}" data-f="${esc(t)}">${esc(t)}</button>`).join("");
  }
  function renderGrid() {
    const list = STORE.products.filter((p) => filter === "ทั้งหมด" || p.type === filter);
    if (!list.length) { $("#grid").innerHTML = `<p class="muted">ยังไม่มีสินค้า</p>`; return; }
    $("#grid").innerHTML = list.map((p) => `
      <article class="card">
        <div class="card-img" style="${p.image ? `background-image:url('${esc(p.image)}')` : ""}">${p.image ? "" : esc(p.type)}</div>
        <div class="card-body">
          <span class="tag ${p.type === "JP" ? "jp" : ""}">${esc(p.type)}</span>
          <h3>${esc(p.name)}</h3>
          <div class="desc">${esc(p.desc || "")}</div>
          <div class="card-foot">
            <div><div class="price">฿${fmt(p.price)}</div><div class="stock ${p.stock ? "" : "out"}">${p.stock ? `เหลือ ${p.stock} ไอดี` : "สินค้าหมด"}</div></div>
            <button class="btn" data-buy="${esc(p.id)}" ${p.stock ? "" : "disabled"}>${p.stock ? "ซื้อเลย" : "หมด"}</button>
          </div>
        </div>
      </article>`).join("");
  }

  async function load() {
    try {
      const r = await api("stock");
      if (!r.ok) throw new Error(r.error || "โหลดสินค้าไม่สำเร็จ");
      STORE = r;
      renderFilters(); renderGrid();
    } catch (e) {
      $("#grid").innerHTML = `<div class="msg err">โหลดสินค้าไม่สำเร็จ: ${esc(e.message)}</div>`;
    }
  }

  // ---------- Modal / checkout ----------
  const modal = $("#modal"), body = $("#modalBody");
  const openModal = (html) => { body.innerHTML = html; modal.hidden = false; };
  const closeModal = () => { modal.hidden = true; body.innerHTML = ""; };
  $("#modalClose").onclick = closeModal;
  modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });

  function openCheckout(id) {
    const p = STORE.products.find((x) => x.id === id);
    if (!p) return;
    const state = { qty: 1, method: "promptpay", file: null };
    const total = () => p.price * state.qty;

    const draw = () => {
      openModal(`
        <span class="tag ${p.type === "JP" ? "jp" : ""}">${esc(p.type)}</span>
        <h3 style="margin-top:8px">${esc(p.name)}</h3>
        <div class="row"><span class="muted">จำนวน</span>
          <div class="qty"><button data-q="-1">−</button><input id="qty" value="${state.qty}" inputmode="numeric"><button data-q="1">+</button></div></div>
        <div class="row"><span class="muted">ยอดชำระ</span><span class="price">฿${fmt(total())}</span></div>
        <div class="tabs">
          <button class="chip ${state.method === "promptpay" ? "active" : ""}" data-m="promptpay">พร้อมเพย์ / โอน</button>
          <button class="chip ${state.method === "stripe" ? "active" : ""}" data-m="stripe" ${STORE.stripe ? "" : "disabled"}>บัตรเครดิต</button>
        </div>
        <div id="payArea"></div>
        <div id="payMsg"></div>`);
      drawPay();
    };

    const drawPay = () => {
      const area = $("#payArea");
      if (state.method === "promptpay") {
        area.innerHTML = `
          ${STORE.promptpay ? `<div class="qr-box"><img alt="QR พร้อมเพย์" src="${qrImg(promptpayPayload(STORE.promptpay, total()))}"></div>
          <p class="muted" style="text-align:center;margin:0">สแกนจ่าย ฿${fmt(total())} แล้วอัปโหลดสลิปด้านล่าง</p>` : `<div class="msg info">โอนเงินตามยอด แล้วอัปโหลดสลิป</div>`}
          <label class="drop"><input type="file" id="slip" accept="image/*"><span id="slipName">${state.file ? esc(state.file.name) : "แตะเพื่อเลือกรูปสลิป"}</span></label>
          <button class="btn block" id="paySlip" ${state.file ? "" : "disabled"}>ตรวจสลิปและรับไอดี</button>`;
        $("#slip").onchange = (e) => { state.file = e.target.files[0] || null; drawPay(); };
        $("#paySlip").onclick = () => submitSlip(p, state);
      } else {
        area.innerHTML = `<p class="muted">ระบบจะพาไปหน้าชำระเงินของ Stripe เมื่อจ่ายสำเร็จจะกลับมาหน้านี้พร้อมรหัสไอดี</p>
          <button class="btn block" id="payStripe">จ่ายด้วยบัตร ฿${fmt(total())}</button>`;
        $("#payStripe").onclick = () => submitStripe(p, state);
      }
    };

    body.onclick = (e) => {
      const q = e.target.closest("[data-q]"), m = e.target.closest("[data-m]");
      if (q) { state.qty = Math.min(p.stock, Math.max(1, state.qty + Number(q.dataset.q))); draw(); }
      if (m && !m.disabled) { state.method = m.dataset.m; draw(); }
    };
    body.onchange = (e) => {
      if (e.target.id === "qty") { state.qty = Math.min(p.stock, Math.max(1, parseInt(e.target.value, 10) || 1)); draw(); }
    };
    draw();
  }

  const showMsg = (html, cls = "err") => { $("#payMsg").innerHTML = `<div class="msg ${cls}">${html}</div>`; };
  const busy = (on) => { const a = $("#payArea"); if (a) a.style.opacity = on ? .4 : 1; if (on) showMsg(`<div class="spinner"></div>`, "info"); };

  function toBase64(file) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = rej;
      r.readAsDataURL(file);
    });
  }

  async function submitSlip(p, state) {
    if (state.file.size > 4 * 1024 * 1024) return showMsg("ไฟล์สลิปใหญ่เกิน 4MB");
    busy(true);
    try {
      const image = await toBase64(state.file);
      const r = await api("verifySlip", { productId: p.id, qty: state.qty, image });
      if (!r.ok) { busy(false); return showMsg(esc(r.error || "ตรวจสลิปไม่ผ่าน")); }
      showResult(p, r);
      load();
    } catch (e) { busy(false); showMsg("เชื่อมต่อไม่สำเร็จ ลองใหม่อีกครั้ง"); }
  }

  async function submitStripe(p, state) {
    busy(true);
    try {
      const back = location.origin + location.pathname;
      const r = await api("stripeCheckout", { productId: p.id, qty: state.qty, returnUrl: back });
      if (!r.ok) { busy(false); return showMsg(esc(r.error || "สร้างรายการชำระเงินไม่สำเร็จ")); }
      location.href = r.url;
    } catch (e) { busy(false); showMsg("เชื่อมต่อไม่สำเร็จ ลองใหม่อีกครั้ง"); }
  }

  async function handleStripeReturn() {
    const sp = new URLSearchParams(location.search);
    const sid = sp.get("session_id");
    if (!sid) return;
    history.replaceState(null, "", location.pathname);
    openModal(`<h3>กำลังยืนยันการชำระเงิน…</h3><div class="spinner"></div>`);
    try {
      const r = await api("stripeConfirm", { sessionId: sid });
      if (!r.ok) return openModal(`<h3>ยืนยันไม่สำเร็จ</h3><div class="msg err">${esc(r.error)}</div>`);
      showResult(null, r);
      load();
    } catch (e) { openModal(`<h3>ยืนยันไม่สำเร็จ</h3><div class="msg err">เชื่อมต่อไม่สำเร็จ กรุณาติดต่อแอดมิน</div>`); }
  }

  function showResult(p, r) {
    openModal(`
      <h3>ชำระเงินสำเร็จ 🎉</h3>
      <p class="muted">${p ? esc(p.name) + " · " : ""}รหัสอ้างอิง <b>${esc(r.ref)}</b></p>
      ${r.items.map((it, i) => `
        <div class="cred">
          <div class="muted" style="font-size:13px">ไอดีที่ ${i + 1}</div>
          <div class="kv"><span>User: ${esc(it.username)}</span><button class="copy" data-copy="${esc(it.username)}">คัดลอก</button></div>
          <div class="kv"><span>Pass: ${esc(it.password)}</span><button class="copy" data-copy="${esc(it.password)}">คัดลอก</button></div>
        </div>`).join("")}
      <div class="msg info">กรุณาแคปหน้าจอหรือจดรหัสเก็บไว้ ถ้าปิดหน้านี้ไปแล้ว อัปโหลดสลิปเดิมอีกครั้งเพื่อดูรหัสซ้ำได้</div>
      <button class="btn block" id="doneBtn">เสร็จสิ้น</button>`);
    $("#doneBtn").onclick = closeModal;
  }

  document.addEventListener("click", (e) => {
    const f = e.target.closest("[data-f]");
    if (f) { filter = f.dataset.f; renderFilters(); renderGrid(); }
    const b = e.target.closest("[data-buy]");
    if (b) openCheckout(b.dataset.buy);
    const c = e.target.closest("[data-copy]");
    if (c) { navigator.clipboard.writeText(c.dataset.copy); c.textContent = "คัดลอกแล้ว"; }
  });

  // ---------- Init ----------
  const name = CFG.SHOP_NAME || "LND Store";
  document.title = name;
  ["#shopName", "#heroTitle", "#footName"].forEach((s) => ($(s).textContent = name));
  if (CFG.TAGLINE) $("#heroTagline").textContent = CFG.TAGLINE;
  $("#year").textContent = new Date().getFullYear();
  const links = [];
  if (CFG.CONTACT?.line) links.push(`<a class="btn ghost" href="${esc(CFG.CONTACT.line)}" target="_blank" rel="noopener">LINE</a>`);
  if (CFG.CONTACT?.facebook) links.push(`<a class="btn ghost" href="${esc(CFG.CONTACT.facebook)}" target="_blank" rel="noopener">Facebook</a>`);
  $("#contactLinks").innerHTML = links.join("") || `<span class="muted">ยังไม่ได้ใส่ช่องทางติดต่อ (แก้ใน config.js)</span>`;
  $("#demoBanner").hidden = !DEMO;
  load();
  handleStripeReturn();
})();
