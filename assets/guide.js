(() => {
  "use strict";
  const CFG = window.LND_CONFIG || {};
  const $ = (s) => document.querySelector(s);
  const fab = $("#contactFab");
  fab.href = CFG.CONTACT_URL || "#";

  // ภาพขยายเต็มจอ แตะเพื่อซูม 2 เท่า
  const lb = $("#lightbox"), img = $("#lbImg"), sc = $("#lbScroll");
  const open = (src) => { img.src = src; img.classList.remove("big"); lb.hidden = false; document.body.style.overflow = "hidden"; };
  const close = () => { lb.hidden = true; img.src = ""; document.body.style.overflow = ""; };
  document.addEventListener("click", (e) => {
    const z = e.target.closest("[data-zoom]");
    if (z && !z.classList.contains("missing")) open(z.dataset.zoom);
  });
  img.addEventListener("click", (e) => {
    const r = img.getBoundingClientRect();
    const fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
    img.classList.toggle("big");
    if (img.classList.contains("big")) requestAnimationFrame(() => {
      sc.scrollLeft = fx * img.offsetWidth - sc.clientWidth / 2;
      sc.scrollTop = fy * img.offsetHeight - sc.clientHeight / 2;
    });
  });
  $("#lbClose").onclick = close;
  lb.addEventListener("click", (e) => { if (e.target === lb || e.target === sc) close(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !lb.hidden) close(); });

  // หิ่งห้อย
  const sp = $("#sparkles");
  const rnd = (a, b) => (a + Math.random() * (b - a)).toFixed(1);
  sp.innerHTML = Array.from({ length: innerWidth < 600 ? 12 : 20 }, () => {
    const v = [1, 2, 3, 4].map((k) => `--x${k}:${rnd(-90, 90)}px;--y${k}:${rnd(-120, 60)}px`).join(";");
    return `<span class="ff" style="left:${rnd(0, 100)}%;top:${rnd(15, 100)}%;--s:${rnd(3, 6)}px;--d:${rnd(18, 34)}s;--g:${rnd(5, 9)}s;--dl:-${rnd(0, 30)}s;--gl:-${rnd(0, 9)}s;${v}"></span>`;
  }).join("");
})();
