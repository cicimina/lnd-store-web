// ประกายวิบวับเวลาแตะ/คลิก และลากนิ้วหรือเมาส์บนหน้าเว็บ
(() => {
  "use strict";
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const cv = document.createElement("canvas");
  cv.setAttribute("aria-hidden", "true");
  cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999";
  document.body.appendChild(cv);
  const ctx = cv.getContext("2d");
  const COLORS = ["#f3dfa8", "#e9c77a", "#ffffff", "#a8f07a", "#c3a8ff", "#9fd8ff", "#ffb3d9"];
  let W = 0, H = 0, dpr = 1, parts = [], running = false, down = false, last = null;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  addEventListener("resize", resize);

  function spawn(x, y, n, burst) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = burst ? 1.5 + Math.random() * 3.5 : Math.random() * 1.2;
      parts.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (burst ? 0.6 : 0.3),
        r: (burst ? 3 : 2) + Math.random() * (burst ? 5 : 4),
        life: 0, max: 40 + Math.random() * 40,
        rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.2,
        c: COLORS[(Math.random() * COLORS.length) | 0],
        star: Math.random() < 0.65,
      });
    }
    if (parts.length > 600) parts.splice(0, parts.length - 600);
    if (!running) { running = true; requestAnimationFrame(tick); }
  }

  function drawStar(p, s) {
    const r = p.r * s, i = r * 0.28;
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const rr = k % 2 ? i : r, a = p.rot + (k * Math.PI) / 4;
      ctx.lineTo(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
  }

  function tick() {
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";
    parts = parts.filter((p) => p.life < p.max);
    for (const p of parts) {
      p.life++;
      p.x += p.vx; p.y += p.vy;
      p.vx *= 0.96; p.vy = p.vy * 0.96 + 0.03;
      p.rot += p.vr;
      const t = p.life / p.max;
      const twinkle = 0.6 + 0.4 * Math.sin(p.life * 0.5 + p.r);
      const s = t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8;
      ctx.globalAlpha = Math.max(0, s) * twinkle;
      ctx.fillStyle = p.c;
      ctx.shadowColor = p.c;
      ctx.shadowBlur = 12;
      if (p.star) drawStar(p, 0.6 + s * 0.6);
      else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.35 * (0.5 + s), 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    if (parts.length) requestAnimationFrame(tick);
    else { running = false; ctx.clearRect(0, 0, W, H); }
  }

  addEventListener("pointerdown", (e) => { down = true; last = { x: e.clientX, y: e.clientY }; spawn(e.clientX, e.clientY, 22, true); }, { passive: true });
  addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return; // touchmove จัดการแทน
    const drag = down || e.pointerType === "mouse";
    if (!drag || !last) { last = { x: e.clientX, y: e.clientY }; return; }
    const dx = e.clientX - last.x, dy = e.clientY - last.y, dist = Math.hypot(dx, dy);
    if (dist < 6) return;
    const steps = Math.min(6, Math.ceil(dist / 14));
    for (let k = 1; k <= steps; k++) spawn(last.x + (dx * k) / steps, last.y + (dy * k) / steps, down ? 2 : 1, false);
    last = { x: e.clientX, y: e.clientY };
  }, { passive: true });
  const up = () => { down = false; };
  addEventListener("pointerup", up, { passive: true });
  addEventListener("pointercancel", up, { passive: true });
  // นิ้วลากเลื่อนหน้าจอบนมือถือจะยิง touchmove แทน pointermove
  addEventListener("touchmove", (e) => {
    const t = e.touches[0]; if (!t) return;
    if (!last) { last = { x: t.clientX, y: t.clientY }; return; }
    const dx = t.clientX - last.x, dy = t.clientY - last.y, dist = Math.hypot(dx, dy);
    if (dist < 6) return;
    const steps = Math.min(6, Math.ceil(dist / 14));
    for (let k = 1; k <= steps; k++) spawn(last.x + (dx * k) / steps, last.y + (dy * k) / steps, 2, false);
    last = { x: t.clientX, y: t.clientY };
  }, { passive: true });
  addEventListener("touchend", () => { last = null; up(); }, { passive: true });
})();
