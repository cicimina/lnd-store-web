(() => {
  "use strict";
  const CFG = window.LND_CONFIG || {};
  const DEMO = !CFG.API_URL;
  const $ = (s, el = document) => el.querySelector(s);
  const fmt = (n) => Number(n).toLocaleString("th-TH");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };

  let STORE = { products: [], promptpay: "", truemoney: "", stripe: false };

  // ---------------- API ----------------
  async function api(action, payload) {
    if (DEMO) return demoApi(action, payload || {});
    if (!payload) return (await fetch(`${CFG.API_URL}?action=${encodeURIComponent(action)}`)).json();
    const r = await fetch(CFG.API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" }, // ไม่มี preflight
      body: JSON.stringify({ action, ...payload }),
    });
    return r.json();
  }

  function demoApi(action, p) {
    const products = [
      { id: "EN|ดองล้วน1200โรล", type: "EN", name: "ดองล้วน1200โรล", feat: "1,200 โรล เซิร์ฟเวอร์ EN", price: 100, fastPrice: 105, stock: 2 },
      { id: "JP|ดองล้วน1700โรล", type: "JP", name: "ดองล้วน1700โรล", feat: "1,700 โรล เซิร์ฟเวอร์ JP", price: 150, fastPrice: 155, stock: 2 },
    ];
    return new Promise((res) => setTimeout(() => {
      if (action === "stock") return res({ ok: true, products, promptpay: "0812345678", truemoney: "0812345678", stripe: true });
      if (action === "checkPromo") { const c = String(p.code).toUpperCase(); return res(c === "DEMO10" ? { ok: true, label: "ลด 10%", pct: 10 } : c === "ADMIN" ? { ok: true, label: "ลด 100%", pct: 100 } : { ok: false, error: "ไม่พบโค้ดนี้ (ลองใช้ DEMO10 หรือ ADMIN)" }); }
      if (action === "freeClaim") return res({ ok: true, ref: "PROMO-DEMO", items: [{ username: "DemoUser01", password: "12345678" }] });
      if (action === "verifySlip") return res({ ok: true, ref: "DEMO-" + Date.now().toString(36).toUpperCase(), items: [{ username: "DemoUser01", password: "12345678" }] });
      if (action === "stripeQR") return res({ ok: true, pi: "pi_demo" + Date.now().toString(36), data: promptpayPayload("0812345678", p.amount || 105), amount: p.amount || 105 });
      if (action === "stripeStatus") return res({ ok: false, pending: true });
      if (action === "stripeCancel") return res({ ok: true });
      if (action === "stripeCheckout") return res({ ok: false, error: "โหมดตัวอย่าง: ยังไม่ได้ใส่ Stripe key จึงยังเปิดหน้าสแกน PromptPay ของ Stripe ไม่ได้" });
      res({ ok: false, error: "unknown action" });
    }, 700));
  }

  // ---------------- PromptPay QR ----------------
  function crc16(s) {
    let c = 0xffff;
    for (let i = 0; i < s.length; i++) {
      c ^= s.charCodeAt(i) << 8;
      for (let j = 0; j < 8; j++) c = c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1;
      c &= 0xffff;
    }
    return c.toString(16).toUpperCase().padStart(4, "0");
  }
  const tlv = (id, v) => id + String(v.length).padStart(2, "0") + v;
  function promptpayPayload(target, amount) {
    const t = String(target).replace(/\D/g, "");
    const acc = t.length >= 15 ? tlv("03", t) : t.length >= 13 ? tlv("02", t) : tlv("01", ("0000000000000" + t.replace(/^0/, "66")).slice(-13));
    let p = tlv("00", "01") + tlv("01", "12") + tlv("29", tlv("00", "A000000677010111") + acc) + tlv("53", "764") + tlv("58", "TH");
    if (amount) p += tlv("54", Number(amount).toFixed(2));
    p += "6304";
    return p + crc16(p);
  }
  function qrImg(text) { if (typeof qrcode !== "function") return ""; const q = qrcode(0, "M"); q.addData(text); q.make(); return q.createDataURL(6, 2); }

  // ---------------- Mirror art ----------------
  function mirror(type, c1, c2, sub) {
    const id = "m" + type.replace(/\W/g, "");
    const pt = (a, rx, ry) => { const r = (a * Math.PI) / 180; return [(150 + Math.cos(r) * rx).toFixed(1), (222 + Math.sin(r) * ry).toFixed(1)]; };
    const curls = [30, 60, 120, 150, 210, 240, 300, 330].map((a) => {
      const [x, y] = pt(a, 132, 176);
      return `<circle cx="${x}" cy="${y}" r="11" fill="none" stroke="url(#g${id})" stroke-width="3"/><circle cx="${x}" cy="${y}" r="4" fill="url(#g${id})"/>`;
    }).join("");
    const studs = [0, 180].map((a) => {
      const [x, y] = pt(a, 128, 172);
      return `<rect x="${x - 7}" y="${y - 7}" width="14" height="14" transform="rotate(45 ${x} ${y})" fill="url(#g${id})"/>`;
    }).join("");
    return `<svg viewBox="0 0 300 420" role="img" aria-label="กระจก ${type}">
      <defs>
        <linearGradient id="g${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3dfa8"/><stop offset=".5" stop-color="#c4a064"/><stop offset="1" stop-color="#8a6a3a"/></linearGradient>
        <radialGradient id="i${id}" cx=".5" cy=".42" r=".65"><stop offset="0" stop-color="${c2}"/><stop offset="1" stop-color="#0f1016"/></radialGradient>
        <clipPath id="c${id}"><ellipse cx="150" cy="222" rx="104" ry="146"/></clipPath>
      </defs>
      <path d="M150 22 l14 30 l22-26 l2 34 l28-14 l-12 30 h-108 l-12-30 l28 14 l2-34 l22 26 Z" fill="none" stroke="url(#g${id})" stroke-width="3" stroke-linejoin="round"/>
      <rect x="143" y="42" width="14" height="14" transform="rotate(45 150 49)" fill="${c1}"/>
      ${curls}
      <ellipse cx="150" cy="222" rx="124" ry="168" fill="none" stroke="url(#g${id})" stroke-width="9"/>
      <ellipse cx="150" cy="222" rx="112" ry="154" fill="none" stroke="url(#g${id})" stroke-width="2"/>
      ${studs}
      <ellipse cx="150" cy="222" rx="104" ry="146" fill="url(#i${id})" opacity=".88"/>
      <g clip-path="url(#c${id})" fill="${c1}">
        <path d="M30 170 C90 140 150 200 280 150 L280 175 C150 225 90 165 30 195Z" opacity=".22"/>
        <path d="M20 250 C100 215 170 280 290 230 L290 255 C170 305 100 240 20 275Z" opacity=".18"/>
        <path d="M20 320 C110 290 170 340 290 300 L290 322 C170 362 110 312 20 342Z" opacity=".14"/>
      </g>
      <path d="M150 112 c-28 0 -46 18 -46 46 c0 34 22 64 46 74 c24-10 46-40 46-74 c0-28 -18-46 -46-46Z" fill="${c1}" opacity=".5"/>
      <path d="M118 158 l22 8 l-22 4Z M182 158 l-22 8 l22 4Z" fill="${c2}"/>
      <path d="M140 200 h20" stroke="${c2}" stroke-width="3"/>
      <ellipse cx="150" cy="222" rx="104" ry="146" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="2"/>
      <text x="150" y="288" text-anchor="middle" font-family="Cormorant Garamond, Georgia, serif" font-size="60" font-weight="600" fill="#f4ecd9">${type}</text>
      <path d="M108 300 h84" stroke="#f4ecd9" stroke-width="1.5" opacity=".7"/>
      <path d="M150 309 l12 4 l-12 4 l-12 -4Z" fill="#e9d3a1"/>
      <text x="150" y="338" text-anchor="middle" font-family="sans-serif" font-size="10" letter-spacing="2" fill="#e9e3d6">${sub}</text>
      <rect x="140" y="381" width="20" height="20" transform="rotate(45 150 391)" fill="#14131b" stroke="url(#g${id})" stroke-width="3"/>
      <rect x="145" y="386" width="10" height="10" transform="rotate(45 150 391)" fill="${c1}"/>
    </svg>`;
  }
  const THEME = {
    EN: { c1: "#8fd45e", c2: "#27452b", sub: "ENGLISH WORLD", server: "English server", cls: "en", star: "var(--en)" },
    JP: { c1: "#9d7cf0", c2: "#332858", sub: "JAPANESE WORLD", server: "Japanese server", cls: "jp", star: "var(--jp)" },
  };
  const theme = (t) => THEME[t] || THEME.EN;

  // ---------------- Render ----------------
  function renderServers() {
    const list = STORE.products;
    if (!list.length) { $("#servers").innerHTML = `<p class="muted center">ยังไม่มีสินค้า</p>`; return; }
    $("#servers").innerHTML = list.map((p) => {
      const th = theme(p.type), out = !p.stock;
      return `<div class="server">
        <button class="mirror" data-buy="${esc(p.id)}" ${out ? "disabled" : ""} aria-label="เลือก ${esc(p.type)}">${mirror(esc(p.type), th.c1, th.c2, th.sub)}</button>
        <p class="mirror-hint">แตะกระจกเพื่อเลือก ${esc(p.type)} <b style="color:${th.star}">✦</b></p>
        <article class="card ${th.cls}">
          <div class="kicker">${th.server}</div>
          <div class="avail ${out ? "out" : ""}">${out ? "สินค้าหมด" : `พร้อมขาย ${p.stock} ไอดี`}</div>
          <h3>เซิร์ฟเวอร์ ${esc(p.type)}</h3>
          <div class="pname">${esc(p.name)}</div>
          <div class="feat">${esc(p.feat || "")}</div>
          <hr>
          <div class="price-big">฿ ${fmt(p.fastPrice)}<small>Fast Track</small></div>
          <div class="price-reg">ทั่วไป ฿${fmt(p.price)}</div>
          <button class="btn-gold" data-buy="${esc(p.id)}" ${out ? "disabled" : ""}><span>${out ? "สินค้าหมด" : "เลือก " + esc(p.type)}</span><span>→</span></button>
        </article>
      </div>`;
    }).join("");
    $("#footPrices").innerHTML = "Fast Track " + list.map((p) => `${esc(p.type)} ฿${fmt(p.fastPrice)}`).join(" · ") +
      "<br>ทั่วไป " + list.map((p) => `${esc(p.type)} ฿${fmt(p.price)}`).join(" · ");
  }

  async function loadStock() {
    try {
      const r = await api("stock");
      if (!r.ok) throw new Error(r.error || "โหลดสต๊อกไม่สำเร็จ");
      STORE = r;
      renderServers();
    } catch (e) {
      if (!STORE.products.length) $("#servers").innerHTML = `<div class="msg err">โหลดสต๊อกไม่สำเร็จ: ${esc(e.message)}</div>`;
    }
  }

  // ---------------- คำสั่งซื้อที่รอโอน ----------------
  const pending = () => store.get("lnd_pending", null);
  function setPending(po) { store.set("lnd_pending", po); renderCart(); }
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(16) + Math.random().toString(16).slice(2)).replace(/-/g, "");
  const ICON_CLOCK = `<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`;
  const ICON_COPY = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>`;
  const ICON_SYNC = `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 3v5h5"/><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16"/><path d="M20 21v-5h-5"/></svg>`;
  const ICON_SHIELD = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 3 5 6v6c0 4 3 7.5 7 9 4-1.5 7-5 7-9V6l-7-3Z"/><path d="m9 12 2 2 4-4"/></svg>`;

  // ---------------- Orders ("ตะกร้าของฉัน") ----------------
  const orders = () => store.get("lnd_orders", []);
  function saveOrder(o) { const list = orders().filter((x) => x.ref !== o.ref); list.unshift(o); store.set("lnd_orders", list.slice(0, 30)); renderCart(); }
  function renderCart() {
    const n = orders().length + (pending() ? 1 : 0);
    $("#cartSub").textContent = pending() ? "มีรายการรอโอน" : n ? `คำสั่งซื้อ ${n} รายการ` : "ยังไม่มีรายการ";
    $("#cartBtn").classList.toggle("has", !!n);
    const bd = $("#cartBadge"); bd.hidden = !n; bd.textContent = n;
  }
  function credHtml(items) {
    return items.map((it, i) => `<div class="cred">
      <div class="muted" style="font-size:13px">ไอดีที่ ${i + 1}</div>
      <div class="kv"><span>User: ${esc(it.username)}</span><button class="copy" data-copy="${esc(it.username)}">คัดลอก</button></div>
      <div class="kv"><span>Pass: ${esc(it.password)}</span><button class="copy" data-copy="${esc(it.password)}">คัดลอก</button></div></div>`).join("");
  }
  function openOrders() {
    const po = pending();
    const pp = po && STORE.products.find((x) => x.id === po.productId);
    if (po && pp) return openCheckout(po.productId, true);
    const list = orders();
    openModal(`<div class="m-kicker">L&amp;D GACHA SHOP</div><h2 class="m-title">ตะกร้าของฉัน</h2>
      ${list.length ? list.map((o) => `<div class="order"><b>${esc(o.title)}</b> <span class="muted">· ${esc(o.date)} · อ้างอิง ${esc(o.ref)}</span>${credHtml(o.items)}</div>`).join("")
        : `<p class="muted">ยังไม่มีคำสั่งซื้อในเบราว์เซอร์นี้</p>`}
      <p class="hint" style="margin-top:14px">รายการนี้เก็บไว้ในเบราว์เซอร์นี้เท่านั้น ถ้าเปลี่ยนเครื่อง อัปโหลดสลิปเดิมอีกครั้งเพื่อดูรหัสได้</p>`);
  }

  // ---------------- Modal ----------------
  const modal = $("#modal"), body = $("#modalBody");
  const openModal = (h) => { body.innerHTML = h; modal.hidden = false; document.body.style.overflow = "hidden"; };
  const closeModal = () => { modal.hidden = true; body.innerHTML = ""; document.body.style.overflow = ""; };
  $("#modalClose").onclick = closeModal;
  modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !modal.hidden) closeModal(); });

  const ICON_QR = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4M20 17v.01"/></svg>`;
  const ICON_UP = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 15V4m0 0-4 4m4-4 4 4"/><path d="M4 15v4h16v-4"/></svg>`;
  const contactUrl = () => CFG.CONTACT_URL || "#";

  function openCheckout(id, resume) {
    const p = STORE.products.find((x) => x.id === id);
    if (!p || (!p.stock && !resume)) return;
    const st = { method: STORE.stripe ? "fast" : "general", promo: null, email: store.get("lnd_email", ""), remember: true, file: null, stage: resume ? "pay" : "choose" };
    if (resume) st.method = (pending() || {}).fast ? "fast" : "general";
    const base = () => st.method === "fast" ? p.fastPrice : p.price;
    const offOf = (pr) => !pr ? 0 : pr.pct ? Math.round(base() * pr.pct) / 100 : pr.method === st.method ? pr.amountOff : 0;
    const price = () => st.stage === "pay" && pending() ? pending().price : Math.max(0, base() - offOf(st.promo));
    const head = () => `<div class="m-kicker">L&amp;D GACHA SHOP</div>
      <h2 class="m-title">ไอดีเซิร์ฟเวอร์ ${esc(p.type)}</h2><hr class="m-line">
      <div class="m-prod"><div class="m-badge">${esc(p.type)}</div><div><b>${esc(p.name)}</b><small>Disney Twisted-Wonderland</small></div><div class="m-price">฿${fmt(price())}</div></div><hr class="m-line">`;

    const draw = () => {
      if (st.stage === "pay") return (pending() || {}).fast ? drawFast() : drawPay();
      openModal(`${head()}
        <p class="m-note">เลือกช่องทางชำระเงินได้เลย ไม่ต้องเข้าสู่ระบบและไม่มีเวลานับถอยหลัง ระบบจะเลือกไอดีให้หลังยืนยันการชำระเงิน</p>
        <div class="m-label">ช่องทางชำระเงิน</div>
        <button class="opt ${st.method === "fast" ? "on" : ""}" data-m="fast" ${STORE.stripe ? "" : "disabled"}>${ICON_QR}
          <span><b>Fast Track · PromptPay · ฿${fmt(p.fastPrice)}</b><small>สแกน QR บนหน้านี้ • ยืนยันอัตโนมัติ • ไม่ต้องแนบสลิป</small></span></button>
        <button class="opt ${st.method === "general" ? "on" : ""}" data-m="general">${ICON_UP}
          <span><b>แบบทั่วไป · พร้อมเพย์ · ฿${fmt(p.price)}</b><small>สแกนได้ทั้งแอปธนาคารและ TrueMoney • แนบสลิป</small></span></button>
        <div class="promo"><div class="promo-head"><b>โค้ดโปรโมชั่น</b><span>ใช้ได้ทั้ง 2 ช่องทาง</span></div>
          <div class="promo-row"><input class="input" id="promo" placeholder="กรอกโค้ดของคุณ" value="${esc(st.promo ? st.promo.code : "")}"><button class="btn-olive" id="promoBtn">ใช้โค้ด</button></div>
          <div id="promoMsg">${st.promo ? `<div class="msg ok">${esc(st.promo.label)} · เหลือ ฿${fmt(price())}</div>` : ""}</div></div>
        ${st.method === "general" || price() === 0 ? "" : `
          <div class="m-label" style="font-size:19px;color:#f4ecd9">อีเมลสำหรับชำระเงิน</div>
          <input class="input email" id="email" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com" value="${esc(st.email)}">
          <label class="check"><input type="checkbox" id="remember" ${st.remember ? "checked" : ""}> จำอีเมลในเบราว์เซอร์นี้สำหรับครั้งต่อไป</label>
          <p class="hint">กรอกครั้งแรก แล้วระบบจะจำหลังสร้าง QR สำเร็จ • รับไอดีบนหน้าเว็บนี้</p>
          <button class="po-card" id="payCard">หรือจ่ายด้วยบัตรเครดิต/เดบิต (หน้าชำระเงิน Stripe) ↗</button>`}
        <div id="payMsg"></div>
        <button class="btn-gold center" id="goPay" style="margin-top:8px"><span>${price() === 0 ? "รับไอดีฟรี" : "ไปชำระเงิน"}</span><span>→</span></button>
        <a class="m-contact" href="${esc(contactUrl())}" target="_blank" rel="noopener">ติดต่อร้าน ↗</a>`);
    };

    const drawPay = () => {
      const po = pending();
      const bank = CFG.BANK || {};
      const qrSrc = (CFG.QR_IMAGES || {})[price()];
      const qr = qrSrc || (STORE.promptpay ? qrImg(promptpayPayload(STORE.promptpay, price())) : "");
      openModal(`<div class="m-kicker">L&amp;D GACHA SHOP</div><h2 class="m-title">คำสั่งซื้อของคุณ</h2>
        <div class="po-status">${ICON_CLOCK}<div><b>รอโอน / แนบสลิป</b>
          <p>กรุณารอสักครู่ อย่าปิดหรือรีเฟรชหน้านี้ หลังโอนแล้วให้แนบสลิปและรอรับไอดี</p>
          <p class="po-sub">สลับไปแอปธนาคารได้ แล้วกลับมาเบราว์เซอร์เดิม · ไม่ต้องโอนซ้ำ</p></div></div>
        <div class="po-line"><span>${esc(p.type)} • ${esc(p.name)}</span><span class="m-price">฿${fmt(price())}</span></div>
        <div class="po-id">เลขคำสั่งซื้อ ${esc(po.id.slice(0, 8))}… <button class="icon-copy" data-copy="${esc(po.id)}" aria-label="คัดลอกเลขคำสั่งซื้อ">${ICON_COPY}</button></div>
        ${bank.number ? `<div class="po-bank">
          <div class="muted">${esc(bank.name)}</div>
          <div class="po-acc"><span>${esc(bank.number)}</span><button class="icon-copy" data-copy="${esc(bank.number)}" aria-label="คัดลอกเลขบัญชี">${ICON_COPY}</button></div>
          <div class="muted">${esc(bank.holder)}</div>
          <div class="po-amt"><span>ยอดโอน</span><b>฿${Number(price()).toFixed(2)}</b></div></div>` : ""}
        ${qr ? `<div class="po-qr"><div class="po-qr-title">${ICON_QR} QR ชำระเงิน ${esc(bank.name || "พร้อมเพย์")}</div>
          <img src="${qr}" alt="QR พร้อมเพย์ ยอด ${price()} บาท" class="${qrSrc ? "qr-card" : "qr-gen"}">
          <a class="po-save" href="${qr}" target="_blank" rel="noopener">เปิดรูป QR เพื่อบันทึก</a>
          <p class="muted center">QR นี้สำหรับยอด ฿${Number(price()).toFixed(2)} • ตรวจชื่อผู้รับก่อนโอน<br>สแกนได้ทั้งแอปธนาคารและ TrueMoney</p></div>` : ""}
        <label class="po-drop"><input type="file" id="slip" accept="image/jpeg,image/png,image/webp,image/gif">${ICON_UP}
          <b>${st.file ? esc(st.file.name) : "เลือกภาพสลิปโอนเงิน"}</b><small>JPG, PNG, WebP, GIF • ไม่เกิน 4 MB</small></label>
        <div id="payMsg"></div>
        <button class="btn-gold center" id="sendSlip" ${st.file ? "" : "disabled"}><span>ตรวจสลิปและรับไอดี</span>${ICON_SHIELD}</button>
        <p class="hint" style="margin-top:12px">ระบบจะตรวจยอด บัญชีผู้รับ เวลาโอน และสลิปซ้ำ</p>
        <button class="po-cancel" id="cancelPo">✕ ยกเลิกรายการในตะกร้า</button>
        <p class="hint center">ใช้เมื่อยังไม่ได้โอนเงิน · หากโอนแล้วให้แนบสลิปต่อ</p>
        <a class="m-contact" href="${esc(contactUrl())}" target="_blank" rel="noopener">ติดต่อร้าน ↗</a>`);
    };

    let pollT = null;
    const stopPoll = () => { clearTimeout(pollT); pollT = null; };
    const drawFast = () => {
      const po = pending();
      const amt = po.price;
      const qr = po.qr || (po.data ? qrImg(po.data) : "");
      openModal(`<div class="m-kicker">L&amp;D GACHA SHOP</div><h2 class="m-title">คำสั่งซื้อของคุณ</h2>
        <div class="po-status">${ICON_CLOCK}<div><b>รอโอน / ยืนยันอัตโนมัติ</b>
          <p>กรุณารอสักครู่ อย่าปิดหรือรีเฟรชหน้านี้ ไม่ต้องแนบสลิป ระบบกำลังรอยืนยันเงินเข้า</p>
          <p class="po-sub">สลับไปแอปธนาคารได้ แล้วกลับมาเบราว์เซอร์เดิม · ไม่ต้องโอนซ้ำ</p></div></div>
        <div class="po-line"><span>${esc(p.type)} • ${esc(p.name)}</span><span class="m-price">฿${fmt(amt)}</span></div>
        <div class="po-id">เลขคำสั่งซื้อ ${esc(po.id.slice(3, 11))}… <button class="icon-copy" data-copy="${esc(po.id)}" aria-label="คัดลอกเลขคำสั่งซื้อ">${ICON_COPY}</button></div>
        <div class="po-qr"><div class="po-qr-title">${ICON_QR} QR ชำระเงิน Fast Track · PromptPay</div>
          ${qr ? `<img src="${esc(qr)}" alt="QR พร้อมเพย์ ยอด ${amt} บาท" class="qr-gen">
          <a class="po-save" href="${esc(qr)}" target="_blank" rel="noopener">เปิดรูป QR เพื่อบันทึก</a>` : ""}
          <p class="muted center">QR นี้สำหรับยอด ฿${Number(amt).toFixed(2)} • ตรวจชื่อผู้รับก่อนโอน</p></div>
        <div class="po-status po-wait">${ICON_SYNC}<div><b>รอยืนยันการชำระเงินอัตโนมัติ</b>
          <p>สแกน QR แล้วกลับมาหน้านี้ ระบบจะแสดงไอดีให้เมื่อยืนยันเงินเข้า</p>
          <p class="po-sub">ไม่ต้องแนบสลิป • ตรวจสถานะทุก 3 วินาที</p>
          <button class="po-check" id="checkNow">${ICON_SYNC}<span>ตรวจสถานะล่าสุด</span></button></div></div>
        <div id="payMsg"></div>
        <button class="po-cancel" id="cancelPo">✕ ยกเลิกรายการในตะกร้า</button>
        <p class="hint center">ใช้เมื่อยังไม่ได้โอนเงิน · หากโอนแล้วให้รอสักครู่</p>
        <a class="m-contact" href="${esc(contactUrl())}" target="_blank" rel="noopener">ติดต่อร้าน ↗</a>`);
      poll(0);
    };
    async function poll(delay) {
      stopPoll();
      pollT = setTimeout(async () => {
        const po = pending();
        if (!po || !po.fast || modal.hidden) return stopPoll();
        if (Date.now() - po.created > 30 * 60 * 1000) { stopPoll(); return msg("QR หมดอายุแล้ว ถ้ายังไม่ได้โอน ให้ยกเลิกแล้วสั่งใหม่ ถ้าโอนแล้วกรุณาติดต่อร้าน"); }
        try {
          const r = await api("stripeStatus", { pi: po.id });
          if (pending() && pending().id !== po.id) return;
          if (r.ok) { stopPoll(); return done(r.title || `ไอดีเซิร์ฟเวอร์ ${p.type} · ${p.name}`, r); }
          if (!r.pending) { stopPoll(); return msg(esc(r.error || "ยืนยันไม่สำเร็จ กรุณาติดต่อร้าน")); }
        } catch (err) {}
        poll(3000);
      }, delay);
    }

    body.onclick = (e) => {
      const m = e.target.closest("[data-m]");
      if (m && !m.disabled) { saveFields(); st.method = m.dataset.m; return draw(); }
      if (e.target.closest("#checkNow")) return poll(0);
      if (e.target.closest("#cancelPo")) {
        const po = pending();
        if (po && po.fast) api("stripeCancel", { pi: po.id }).catch(() => {});
        stopPoll(); setPending(null); return closeModal();
      }
      if (e.target.closest("#promoBtn")) return applyPromo();
      if (e.target.closest("#goPay")) return goPay();
      if (e.target.closest("#payCard")) return payCard();
      if (e.target.closest("#sendSlip")) return sendSlip();
    };
    body.onchange = (e) => { if (e.target.id === "slip") { st.file = e.target.files[0] || null; drawPay(); } };

    function saveFields() {
      const em = $("#email"), rm = $("#remember");
      if (em) st.email = em.value.trim();
      if (rm) st.remember = rm.checked;
    }
    const msg = (h, cls = "err") => { const el = $("#payMsg"); if (el) el.innerHTML = h ? `<div class="msg ${cls}">${h}</div>` : ""; };
    const busy = (on) => { const b = $("#goPay") || $("#sendSlip"); if (b) b.disabled = on; msg(""); if (on) $("#payMsg").innerHTML = `<div class="spin"></div>`; };

    async function applyPromo() {
      saveFields();
      const code = $("#promo").value.trim();
      if (!code) return;
      $("#promoMsg").innerHTML = `<div class="spin"></div>`;
      try {
        const r = await api("checkPromo", { code, productId: p.id, method: st.method });
        if (!r.ok) { st.promo = null; draw(); $("#promo").value = code; $("#promoMsg").innerHTML = `<div class="msg err">${esc(r.error || "ใช้โค้ดไม่ได้")}</div>`; return; }
        st.promo = { code, label: r.label, pct: Number(r.pct) || 0, amountOff: Number(r.amountOff) || 0, method: st.method };
        draw();
      } catch (err) { $("#promoMsg").innerHTML = `<div class="msg err">เชื่อมต่อไม่สำเร็จ</div>`; }
    }

    async function goPay() {
      saveFields();
      if (st.promo && price() === 0) {
        busy(true);
        try {
          const r = await api("freeClaim", { productId: p.id, promo: st.promo.code, method: st.method });
          if (!r.ok) { busy(false); return msg(esc(r.error || "ใช้โค้ดไม่สำเร็จ")); }
          return done(`ไอดีเซิร์ฟเวอร์ ${p.type} · ${p.name}`, r);
        } catch (err) { busy(false); return msg("เชื่อมต่อไม่สำเร็จ ลองใหม่อีกครั้ง"); }
      }
      if (st.method === "general") {
        setPending({ id: newId(), productId: p.id, price: price(), promo: st.promo ? st.promo.code : "", created: Date.now() });
        st.stage = "pay"; return draw();
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(st.email)) return msg("กรุณากรอกอีเมลให้ถูกต้อง");
      busy(true);
      try {
        const r = await api("stripeQR", { productId: p.id, email: st.email, promo: st.promo ? st.promo.code : "", amount: price() });
        if (!r.ok) { busy(false); return msg(esc(r.error || "สร้าง QR ไม่สำเร็จ")); }
        store.set("lnd_email", st.remember ? st.email : "");
        setPending({ id: r.pi, productId: p.id, price: r.amount, qr: r.qr || "", data: r.data || "", created: Date.now(), fast: true });
        st.stage = "pay"; draw();
      } catch (err) { busy(false); msg("เชื่อมต่อไม่สำเร็จ ลองใหม่อีกครั้ง"); }
    }

    async function payCard() {
      saveFields();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(st.email)) return msg("กรุณากรอกอีเมลให้ถูกต้อง");
      busy(true);
      try {
        const r = await api("stripeCheckout", { productId: p.id, email: st.email, promo: st.promo ? st.promo.code : "", card: true, returnUrl: location.origin + location.pathname });
        if (!r.ok) { busy(false); return msg(esc(r.error || "สร้างรายการชำระเงินไม่สำเร็จ")); }
        store.set("lnd_email", st.remember ? st.email : "");
        location.href = r.url;
      } catch (err) { busy(false); msg("เชื่อมต่อไม่สำเร็จ ลองใหม่อีกครั้ง"); }
    }

    async function sendSlip() {
      if (st.file.size > 4 * 1024 * 1024) return msg("ไฟล์สลิปใหญ่เกิน 4MB");
      busy(true);
      try {
        const image = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(st.file); });
        const r = await api("verifySlip", { productId: p.id, method: "bank", image, promo: (pending() || {}).promo || "" });
        if (!r.ok) { busy(false); return msg(esc(r.error || "ตรวจสลิปไม่ผ่าน")); }
        done(`ไอดีเซิร์ฟเวอร์ ${p.type} · ${p.name}`, r);
      } catch (err) { busy(false); msg("เชื่อมต่อไม่สำเร็จ ลองใหม่อีกครั้ง"); }
    }
    draw();
  }

  function done(title, r) {
    setPending(null);
    saveOrder({ ref: r.ref, title, date: new Date().toLocaleString("th-TH"), items: r.items });
    openModal(`<div class="m-kicker">L&amp;D GACHA SHOP</div><h2 class="m-title">ชำระเงินสำเร็จ ✦</h2>
      <p class="muted">${esc(title)}<br>รหัสอ้างอิง <b style="color:var(--gold-text)">${esc(r.ref)}</b></p>
      ${credHtml(r.items)}
      <p class="hint">บันทึกไว้ใน "ตะกร้าของฉัน" แล้ว แนะนำให้ผูกบัญชีและเปลี่ยนรหัสโอนทันทีหลังเข้าเกม</p>
      <button class="btn-gold center" id="okBtn"><span>เสร็จสิ้น</span></button>`);
    $("#okBtn").onclick = closeModal;
    loadStock();
  }

  async function handleStripeReturn() {
    const sid = new URLSearchParams(location.search).get("session_id");
    if (!sid) return;
    history.replaceState(null, "", location.pathname);
    openModal(`<h2 class="m-title">กำลังยืนยันการชำระเงิน…</h2><div class="spin"></div>`);
    for (let i = 0; i < 8; i++) {
      try {
        const r = await api("stripeConfirm", { sessionId: sid });
        if (r.ok) return done(r.title || "Fast Track", r);
        if (!r.pending) return openModal(`<h2 class="m-title">ยืนยันไม่สำเร็จ</h2><div class="msg err">${esc(r.error)}</div><a class="m-contact" href="${esc(contactUrl())}" target="_blank" rel="noopener">ติดต่อร้าน ↗</a>`);
      } catch (e) {}
      await new Promise((res) => setTimeout(res, 3000));
    }
    openModal(`<h2 class="m-title">ยังไม่ได้รับยอดชำระ</h2><div class="msg err">ถ้าจ่ายแล้ว กรุณาติดต่อร้านพร้อมอีเมลที่ใช้ชำระเงิน</div><a class="m-contact" href="${esc(contactUrl())}" target="_blank" rel="noopener">ติดต่อร้าน ↗</a>`);
  }

  // ---------------- Global events ----------------
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-buy]");
    if (b && !b.disabled) openCheckout(b.dataset.buy);
    const c = e.target.closest("[data-copy]");
    if (c) { e.preventDefault(); navigator.clipboard.writeText(c.dataset.copy).then(() => { if (c.classList.contains("icon-copy")) c.innerHTML = "✓"; else c.textContent = "คัดลอกแล้ว"; }, () => {}); }
  });
  $("#cartBtn").onclick = openOrders;
  $("#cartFab").onclick = openOrders;
  // แสดงไอคอนตะกร้าลอยเมื่อเลื่อนพ้นส่วนหัว
  const fabCheck = () => $("#cartFab").classList.toggle("show", scrollY > $(".top").offsetHeight * 0.6);
  addEventListener("scroll", fabCheck, { passive: true });
  fabCheck();
  $("#refreshBtn").onclick = (e) => { e.preventDefault(); loadStock(); };
  const fab = $("#contactFab");
  fab.href = contactUrl();
  if (!CFG.CONTACT_URL) fab.removeAttribute("target");

  const tabs = [...document.querySelectorAll("#tabs a")];
  const io = new IntersectionObserver((ents) => ents.forEach((en) => {
    if (en.isIntersecting) tabs.forEach((t) => t.classList.toggle("on", t.getAttribute("href") === "#" + en.target.id));
  }), { rootMargin: "-40% 0px -55% 0px" });
  ["shop", "how", "faq", "guide"].forEach((id) => io.observe(document.getElementById(id)));

  const sp = $("#sparkles");
  const rnd = (a, b) => (a + Math.random() * (b - a)).toFixed(1);
  const n = innerWidth < 600 ? 14 : 24;
  sp.innerHTML = Array.from({ length: n }, () => {
    const v = [1, 2, 3, 4].map((k) => `--x${k}:${rnd(-90, 90)}px;--y${k}:${rnd(-120, 60)}px`).join(";");
    return `<span class="ff" style="left:${rnd(0, 100)}%;top:${rnd(15, 100)}%;--s:${rnd(3, 6)}px;--d:${rnd(18, 34)}s;--g:${rnd(5, 9)}s;--dl:-${rnd(0, 30)}s;--gl:-${rnd(0, 9)}s;${v}"></span>`;
  }).join("");

  const sec = Number(CFG.STOCK_REFRESH_SECONDS) || 30;
  $("#refreshSec").textContent = sec;
  $("#demoBanner").hidden = !DEMO;
  renderCart();
  loadStock();
  setInterval(loadStock, sec * 1000);
  handleStripeReturn();
})();
