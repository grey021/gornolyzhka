// Сенсорное управление для телефона: джойстик слева, обзор пальцем справа, кнопки действий
export const isTouch = () => matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches;
export function makeTouch(h) {
  const st = document.createElement('style'); st.textContent = `
#tc{position:fixed;inset:0;pointer-events:auto;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
#tc .js{position:absolute;width:128px;height:128px;margin:-64px 0 0 -64px;border-radius:50%;background:rgba(255,255,255,.07);box-shadow:inset 0 0 0 2px rgba(255,255,255,.22);pointer-events:none;transition:opacity .2s}
#tc .js i{position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px;border-radius:50%;background:rgba(255,255,255,.28);box-shadow:0 0 0 1px rgba(255,255,255,.35)}
#tc .js.idle{opacity:.55}
#tc .b{position:absolute;display:grid;place-items:center;border-radius:50%;background:rgba(14,22,18,.42);box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.3);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);color:#fff;font-size:24px;line-height:1}
#tc .b.on{background:rgba(255,176,58,.45)}
#tc .b small{position:absolute;bottom:-17px;font-size:11px;font-weight:600;opacity:.8;white-space:nowrap}
#tc .use{width:84px;height:84px;font-size:34px;right:calc(22px + env(safe-area-inset-right));bottom:calc(30px + env(safe-area-inset-bottom))}
#tc .act{width:62px;height:62px;right:calc(118px + env(safe-area-inset-right));bottom:calc(42px + env(safe-area-inset-bottom))}
#tc .jmp{width:62px;height:62px;right:calc(30px + env(safe-area-inset-right));bottom:calc(132px + env(safe-area-inset-bottom))}
#tc .del{width:46px;height:46px;font-size:18px;right:calc(124px + env(safe-area-inset-right));bottom:calc(134px + env(safe-area-inset-bottom))}
#tc .bag,#tc .pau{width:46px;height:46px;font-size:20px;top:calc(12px + env(safe-area-inset-top))}
#tc .bag{right:calc(68px + env(safe-area-inset-right))}#tc .pau{right:calc(14px + env(safe-area-inset-right))}
`; document.head.append(st);
  const el = document.createElement('div'); el.id = 'tc'; el.className = 'hid';
  el.innerHTML = `<div class="js idle"><i></i></div><div class="b use" data-k="use">✊</div><div class="b act" data-k="act">✋</div><div class="b jmp" data-k="jmp">⤒</div><div class="b del" data-k="del">✕</div><div class="b bag" data-k="bag">🎒</div><div class="b pau" data-k="pau">⏸</div>`;
  document.getElementById('ui').prepend(el);
  const js = el.querySelector('.js'), knob = js.querySelector('i'), I = h.I;
  const home = () => { js.style.left = `calc(${Math.min(110, innerWidth * .17)}px + env(safe-area-inset-left))`; js.style.top = `${innerHeight - Math.min(130, innerHeight * .3)}px`; knob.style.transform = ''; js.classList.add('idle'); };
  home(); addEventListener('resize', home);
  const pts = new Map(); let useT = 0;
  const setMove = (dx, dy) => { const r = Math.hypot(dx, dy), R = 48, k = Math.min(1, r / R), a = r > 1e-3 ? 1 / r : 0, x = dx * a * k, y = dy * a * k, dz = k < .12 ? 0 : 1;
    I.f = Math.max(0, -y) * dz; I.b = Math.max(0, y) * dz; I.l = Math.max(0, -x) * dz; I.r = Math.max(0, x) * dz; I.run = k > .93 && -y > .7 ? 1 : 0; knob.style.transform = `translate(${x * R}px,${y * R}px)`; };
  const stopMove = () => { I.f = I.b = I.l = I.r = I.run = 0; home(); };
  el.addEventListener('pointerdown', e => { e.preventDefault(); const b = e.target.closest('.b'); el.setPointerCapture?.(e.pointerId);
    if (b) { const k = b.dataset.k; b.classList.add('on'); pts.set(e.pointerId, { k, b }); h.wake?.();
      if (k === 'use') { h.use(); useT = performance.now(); } else if (k === 'act') h.act(); else if (k === 'jmp') I.jump = 1; else if (k === 'del') h.del(); else if (k === 'bag') h.bag(); else if (k === 'pau') h.pause(); return; }
    const left = e.clientX < innerWidth * .42 && ![...pts.values()].some(p => p.k === 'move');
    if (left) { pts.set(e.pointerId, { k: 'move', x: e.clientX, y: e.clientY }); js.style.left = e.clientX + 'px'; js.style.top = e.clientY + 'px'; js.classList.remove('idle'); setMove(0, 0); }
    else pts.set(e.pointerId, { k: 'look', x: e.clientX, y: e.clientY }); });
  el.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) return; e.preventDefault();
    if (p.k === 'move') setMove(e.clientX - p.x, e.clientY - p.y);
    else if (p.k === 'look') { h.look((e.clientX - p.x) * 2.1, (e.clientY - p.y) * 2.1); p.x = e.clientX; p.y = e.clientY; } });
  const up = e => { const p = pts.get(e.pointerId); if (!p) return; pts.delete(e.pointerId); if (p.b) p.b.classList.remove('on'); if (p.k === 'move') stopMove(); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
  el.addEventListener('contextmenu', e => e.preventDefault());
  // без этого после касания кнопки браузер ещё и «щёлкает» по тому, что под ней (например, по кнопке «Закрыть» открывшейся панели)
  el.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
  return {
    show(v) { el.classList.toggle('hid', !v); if (!v) { for (const p of pts.values()) p.b?.classList.remove('on'); pts.clear(); stopMove(); } },
    tick() { const now = performance.now(); for (const p of pts.values()) if (p.k === 'use' && now - useT > 380) { useT = now; h.use(); } },
  };
}
