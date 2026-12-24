// Интерфейс: меню, полоски, панель предметов, крафт, сундук, подсказки
import { ITEMS, RECIPES, HOT, SLOTS, canCraft } from './game.js?v=621d3891';
import { QUALS, RESS, GFX } from './quality.js?v=621d3891';
const RECIPE_GROUPS = [['Инструменты и оружие', ['axe', 'pick', 'club', 'spear', 'bow', 'arrow', 'bonesword', 'torch']], ['Постройки', ['foundation', 'wall', 'doorway', 'window', 'door', 'floor', 'roof', 'stairs', 'stakes']], ['Обиход', ['campfire', 'chest', 'bed', 'bandage']]];
export function makeUI(h) {
  const st = document.createElement('style'); st.textContent = `
#ui{position:fixed;inset:0;pointer-events:none;user-select:none;text-shadow:0 0 2px rgba(16,28,46,.55),0 1px 10px rgba(16,28,46,.6);--p:clamp(14px,2.2vw,30px)}#ui>*{position:absolute;transition:opacity .3s}
.hid{opacity:0!important;pointer-events:none!important}.hid *{pointer-events:none!important}
#menu{inset:0;display:flex;flex-direction:column;justify-content:flex-end;gap:16px;padding:var(--p);background:linear-gradient(to top,rgba(10,20,16,.72),rgba(10,20,16,0) 60%)}
#menu h1{font-weight:650;font-size:clamp(40px,7vw,92px);line-height:.95;letter-spacing:-.03em}#menu p{max-width:52ch;font-size:clamp(14px,1.25vw,17px);color:#e6eee8}
.row{display:flex;gap:10px 18px;flex-wrap:wrap;align-items:center}button{pointer-events:auto;font:600 16px/1 inherit;font-family:inherit;border:0;border-radius:4px;padding:14px 24px;background:#e8481c;color:#fff;cursor:pointer;min-height:46px}button:hover{background:#ff5a2b}button:disabled{background:rgba(255,255,255,.12);color:rgba(255,255,255,.45);cursor:default}button:focus-visible{outline:3px solid #fff;outline-offset:3px}button.g{background:rgba(255,255,255,.16);backdrop-filter:blur(8px)}button.g:hover{background:rgba(255,255,255,.28)}
.keys{display:grid;grid-template-columns:auto auto;gap:4px 14px;font-size:14px;color:#dfe9e2;justify-content:start}.keys b{font-weight:600;color:#fff}
#ch{left:50%;top:50%;width:6px;height:6px;margin:-3px;border-radius:50%;background:rgba(255,255,255,.85);box-shadow:0 0 3px rgba(0,0,0,.6)}
#pr{left:50%;top:calc(50% + 26px);transform:translateX(-50%);font-size:15px;font-weight:600;white-space:nowrap;text-align:center}#pr small{display:block;font-weight:500;opacity:.85;font-size:13px;margin-top:3px}
#bars{left:var(--p);bottom:var(--p);display:grid;gap:6px;font-size:12px;font-weight:600}.bar{display:grid;grid-template-columns:18px 150px;align-items:center;gap:8px}.bar i{font-style:normal;text-align:center}.bar div{height:8px;border-radius:4px;background:rgba(0,0,0,.35);overflow:hidden;box-shadow:0 0 0 1px rgba(255,255,255,.12)}.bar span{display:block;height:100%;width:50%;border-radius:4px;transition:width .3s}
#hot{left:50%;bottom:var(--p);transform:translateX(-50%);display:flex;gap:5px}.sl{position:relative;width:54px;height:54px;border-radius:6px;background:rgba(14,22,18,.55);box-shadow:inset 0 0 0 1px rgba(255,255,255,.14);display:grid;place-items:center;font-size:26px;backdrop-filter:blur(6px);pointer-events:auto;cursor:pointer}.sl.on{box-shadow:inset 0 0 0 2px #ffb03a,0 0 12px rgba(255,176,58,.35)}.sl b{position:absolute;right:4px;bottom:2px;font-size:12px;font-weight:650}.sl u{position:absolute;left:5px;right:5px;bottom:3px;height:3px;background:#6fd36f;border-radius:2px;text-decoration:none}.sl em{position:absolute;left:4px;top:2px;font-size:10px;font-style:normal;opacity:.6}
#info{right:var(--p);bottom:var(--p);text-align:right;font-size:13px;opacity:.92;font-variant-numeric:tabular-nums}
#msg{left:50%;top:14%;transform:translateX(-50%);font-size:clamp(17px,1.8vw,24px);font-weight:600;text-align:center;white-space:pre-line}
#vig{inset:0;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 45%,rgba(170,10,0,.55));opacity:0;transition:opacity .15s}#cold{inset:0;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 50%,rgba(150,200,255,.35));opacity:0}
#pan{inset:0;display:flex;justify-content:center;align-items:center;gap:18px;padding:var(--p);background:rgba(8,14,12,.55);backdrop-filter:blur(3px);pointer-events:auto}.box{background:rgba(16,26,22,.82);border-radius:8px;padding:16px;box-shadow:0 0 0 1px rgba(255,255,255,.1);max-height:86vh;overflow:auto}.box h2{font-size:16px;margin:0 0 10px;font-weight:650}.grid{display:grid;grid-template-columns:repeat(8,54px);gap:5px}
.rc{display:grid;grid-template-columns:34px 1fr auto;gap:10px;align-items:center;padding:7px 8px;border-radius:6px;margin-bottom:4px;background:rgba(255,255,255,.04)}.rc .ic{font-size:24px;text-align:center}.rc .nm{font-weight:600;font-size:14px}.rc .nd{font-size:12px;opacity:.8}.rc .nd s{text-decoration:none;color:#ff8a6a}.rc button{padding:8px 14px;min-height:34px;font-size:14px}.grp{font-size:12px;text-transform:uppercase;letter-spacing:.06em;opacity:.6;margin:10px 0 6px}
#tip{font-size:12px;opacity:.75;margin-top:10px;max-width:470px}#dead{inset:0;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:16px;background:rgba(40,0,0,.45);pointer-events:auto}#dead h1{font-size:54px}
#fd{inset:0;background:#000;opacity:0}#set{inset:0;display:flex;justify-content:center;align-items:center;padding:var(--p);background:rgba(8,14,12,.6);backdrop-filter:blur(3px);pointer-events:auto;z-index:3}#set .box{max-width:560px}#set .row button{min-width:0}#set button.on{background:#ffb03a;color:#111}#set .sn{font-size:13px;opacity:.8;margin-top:8px;max-width:60ch}
#pan .x{position:absolute;right:calc(12px + env(safe-area-inset-right));top:calc(10px + env(safe-area-inset-top));min-height:40px;padding:10px 16px;z-index:2}
.box{touch-action:pan-y;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
#menu .tkeys{display:none}
body.touch #menu .keys{display:none}body.touch #menu .tkeys{display:grid}
body.touch #ch{width:8px;height:8px;margin:-4px}
body.touch #bars{left:calc(12px + env(safe-area-inset-left));top:calc(12px + env(safe-area-inset-top));bottom:auto}
body.touch #info{right:calc(124px + env(safe-area-inset-right));top:calc(14px + env(safe-area-inset-top));bottom:auto;left:calc(190px + env(safe-area-inset-left));font-size:12px;line-height:1.3}
body.touch #hot{bottom:calc(10px + env(safe-area-inset-bottom));gap:4px}
body.touch #hot .sl{width:40px;height:40px;font-size:20px}
body.touch #msg{top:22%}
@media (max-width:820px),(max-height:520px){
 .bar{grid-template-columns:16px 110px}.bar div{height:7px}
 #pan{align-items:flex-start;flex-wrap:wrap;overflow:auto;padding:52px 8px 8px;gap:10px}
 .box{max-height:none;padding:12px}.grid{grid-template-columns:repeat(8,40px);gap:4px}.grid .sl{width:40px;height:40px;font-size:20px}
 #crb{width:min(380px,100%)!important}
 #menu{gap:10px;overflow:auto}#menu h1{font-size:clamp(34px,9vw,60px)}#menu p{font-size:14px}
 button{padding:12px 18px;min-height:44px}
}
@media (max-height:520px){#menu p{max-width:70ch}#menu .tkeys,#menu .keys{grid-template-columns:auto auto auto auto}}
@media (orientation:portrait) and (pointer:coarse){
 body.touch #hot{bottom:calc(205px + env(safe-area-inset-bottom))}
 body.touch #info{left:calc(12px + env(safe-area-inset-left));right:calc(12px + env(safe-area-inset-right));top:calc(128px + env(safe-area-inset-top))}
 body.touch #bars{top:calc(12px + env(safe-area-inset-top))}
 #rot{display:block!important}
}
@media (max-width:420px){body.touch #hot .sl{width:40px;height:40px;font-size:20px}body.touch #hot{gap:3px}}
#rot{display:none;font-size:13px;opacity:.85}#cont.hid,#fs.hid{display:none}
`; document.head.append(st);
  const u = document.getElementById('ui'); u.innerHTML = `<div id="fd"></div><div id="vig"></div><div id="cold"></div><div id="ch" class="hid"></div><div id="pr" class="hid"></div><div id="bars" class="hid"></div><div id="hot" class="hid"></div><div id="info" class="hid"></div><div id="msg" class="hid" role="status"></div>
<div id="pan" class="hid"><button class="g x" id="pcl">Закрыть</button><div class="box" id="invb"><h2 id="ttl">Вещи</h2><div class="grid" id="inv"></div><div id="tip">Щелчок по еде — съесть. Щелчок по вещи — взять в руку (в выбранную ячейку пояса). Пояс — первый ряд, клавиши 1–8.</div><div id="chb" class="hid" style="margin-top:14px"><h2>Сундук</h2><div class="grid" id="chest"></div></div></div><div class="box" id="crb" style="width:380px"><h2>Изготовить</h2><div id="rec"></div></div></div>
<div id="set" class="hid"><div class="box"><h2>Качество графики</h2><div class="row" id="setq"></div><p class="sn" id="setqn"></p><h2 style="margin-top:16px">Разрешение</h2><div class="row" id="setr"></div><p class="sn">«Авто» само снижает разрешение, когда кадры не успевают. Проценты считаются от разрешения экрана.</p><div class="row" style="margin-top:14px"><button id="setx">Готово</button></div></div></div>
<div id="dead" class="hid"><h1>Вы погибли</h1><p id="dwhy"></p><button id="rsp">Очнуться</button></div>
<div id="menu"><h1>Глушь</h1><p>Горная долина 11,6 × 11,6 км вокруг старого лыжного склона: снег на вершинах, внизу лето, реки и озёра. Рубите лес, собирайте камни и ягоды, стройте дом, мастерите оружие и держитесь подальше от волков и лешаков.</p><div class="row"><button id="go">Новая игра</button><button class="g hid" id="cont">Продолжить</button><button class="g" id="gfx">Графика</button><button class="g" id="fs">На весь экран</button></div>
<div class="keys"><b>WASD, мышь</b><span>идти и смотреть, Shift — бежать, Пробел — прыжок</span><b>ЛКМ</b><span>ударить, рубить, поставить постройку, съесть еду в руке</span><b>E</b><span>подобрать, напиться, открыть, сорвать ягоды, лечь спать</span><b>Tab или I</b><span>вещи и изготовление</span><b>1–8, колесо</b><span>пояс</span><b>X</b><span>разобрать постройку (вернёт половину)</span><b>Esc, M</b><span>пауза, звук</span></div><div class="keys tkeys"><b>Левый палец</b><span>идти; толкните до края — бежать</span><b>Правый палец</b><span>смотреть вокруг</span><b>✊</b><span>ударить, рубить, поставить постройку, съесть</span><b>✋</b><span>подобрать, напиться, открыть, лечь спать</span><b>⤒ ✕</b><span>прыжок, разобрать постройку</span><b>🎒 ⏸</b><span>вещи и изготовление, пауза</span></div><p id="rot">Повернув телефон боком, видно больше.</p></div>`;
  const $ = i => u.querySelector('#' + i), vis = (e, v) => $(e).classList.toggle('hid', !v); let mt = 0;
  let armed = false, saved = false; $('go').onclick = () => { if (saved && !armed) { armed = true; $('go').textContent = 'Точно заново? Сохранение пропадёт'; return; } armed = false; h.go(true); }; $('cont').onclick = () => h.go(false); $('rsp').onclick = () => h.respawn(); $('pcl').onclick = () => h.closePanel?.();
  const drawSet = () => { $('setq').innerHTML = QUALS.map(q => `<button class="g${q.id === GFX.q ? ' on' : ''}" data-q="${q.id}">${q.n}</button>`).join(''); $('setr').innerHTML = RESS.map(r => `<button class="g${r.id === GFX.res ? ' on' : ''}" data-r="${r.id}">${r.n}</button>`).join(''); $('setqn').textContent = h.qPending?.() ? 'Новое качество включится, когда нажмёте «Готово»: игра сохранится и перезагрузится.' : 'Выше качество — дальше видно лес, гуще трава и чётче тени, но телефону и слабому компьютеру тяжелее.'; };
  $('gfx').onclick = () => { drawSet(); vis('set', true); };
  $('setq').onclick = e => { const b = e.target.closest('button'); if (b) { h.setQ(b.dataset.q); drawSet(); } };
  $('setr').onclick = e => { const b = e.target.closest('button'); if (b) { const v = b.dataset.r; h.setRes(v === 'auto' ? v : +v); drawSet(); } };
  $('setx').onclick = () => { vis('set', false); h.applyQ?.(); }; let panDown = false; $('pan').addEventListener('pointerdown', () => { panDown = true; }, true); $('pan').addEventListener('click', e => { if (!panDown) { e.stopPropagation(); e.preventDefault(); } }, true); /* «щелчок» от касания, открывшего панель, не должен её закрыть */ if (!document.fullscreenEnabled) $('fs').remove(); else $('fs').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
  const BARS = [['hp', '❤', '#e5484d'], ['food', '🍖', '#e89a3c'], ['water', '💧', '#4aa8ff'], ['warm', '🌡', '#cfe6ff'], ['stam', '⚡', '#f0d34a']]; $('bars').innerHTML = BARS.map(([k, i, c]) => `<div class="bar" title="${k}"><i>${i}</i><div><span id="b_${k}" style="background:${c}"></span></div></div>`).join('');
  const slotHTML = (s, i, on, hot) => `<div class="sl${on ? ' on' : ''}" data-i="${i}">${hot ? `<em>${i + 1}</em>` : ''}${s ? ITEMS[s.id].i : ''}${s && s.n > 1 ? `<b>${s.n}</b>` : ''}${s && s.d && ITEMS[s.id].dur ? `<u style="width:${Math.max(4, 44 * s.d / ITEMS[s.id].dur)}px"></u>` : ''}</div>`;
  let lastHot = '', panel = null, lb = 0;
  $('hot').onclick = e => { const el = e.target.closest('.sl'); if (el) h.select(+el.dataset.i); };
  $('inv').onclick = e => { const el = e.target.closest('.sl'); if (el) h.invClick(+el.dataset.i); };
  $('chest').onclick = e => { const el = e.target.closest('.sl'); if (el) h.chestClick(+el.dataset.i); };
  $('rec').onclick = e => { const b = e.target.closest('button'); if (b) h.craft(+b.dataset.r); };
  let touch = false; const TW = t => touch && t ? t.replace(/ЛКМ/g, '✊').replace(/\bE —/g, '✋ —').replace(/\bE у /g, '✋ у ').replace(/X — /g, '✕ — ').replace(/\(Tab\)/g, '(🎒)').replace(/E — /g, '✋ — ') : t;
  const api = {
    setTouch(v) { touch = v; document.body.classList.toggle('touch', v); $('tip').textContent = v ? 'Нажмите на еду, чтобы съесть. Нажмите на вещь, чтобы взять её в руку (в выбранную ячейку пояса). Пояс — первый ряд.' : 'Щелчок по еде — съесть. Щелчок по вещи — взять в руку (в выбранную ячейку пояса). Пояс — первый ряд, клавиши 1–8.'; },
    get touch() { return touch; },
    menu(v, hasSave) { saved = !!hasSave; armed = false; vis('menu', v); vis('cont', !!hasSave); $('go').textContent = 'Новая игра'; if (v) (hasSave ? $('cont') : $('go')).focus({ preventScroll: true }); },
    hudOn(v) { for (const k of ['ch', 'bars', 'hot', 'info']) vis(k, v); if (!v) vis('pr', false); },
    fade(v) { $('fd').style.opacity = v; },
    msg(t, sec = 2.6) { $('msg').textContent = TW(t); vis('msg', true); clearTimeout(mt); mt = setTimeout(() => vis('msg', false), sec * 1000); },
    prompt(t, sub) { vis('pr', !!t); if (t) $('pr').innerHTML = TW(t) + (sub ? `<small>${TW(sub)}</small>` : ''); },
    hurt(k) { $('vig').style.opacity = Math.min(1, k); }, cold(k) { $('cold').style.opacity = k; },
    dead(v, why) { vis('dead', v); if (why) $('dwhy').textContent = why; },
    bars(S, now) { if (now - lb < 120) return; lb = now; for (const [k] of BARS) $('b_' + k).style.width = Math.max(0, Math.min(100, S[k])) + '%'; },
    info(t) { $('info').textContent = TW(t); },
    hot(S) { const k = JSON.stringify([S.inv.slice(0, HOT), S.sel]); if (k === lastHot) return; lastHot = k; $('hot').innerHTML = S.inv.slice(0, HOT).map((s, i) => slotHTML(s, i, i === S.sel, true)).join(''); if (panel) api.panel(S, panel.chest); },
    get open() { return !!panel; },
    panel(S, chest) { if (!panel) panDown = false; panel = { chest }; vis('pan', true); vis('chb', !!chest); $('ttl').textContent = chest ? 'Вещи' : 'Вещи';
      $('inv').innerHTML = S.inv.map((s, i) => slotHTML(s, i, i === S.sel, i < HOT)).join('');
      if (chest) $('chest').innerHTML = chest.map((s, i) => slotHTML(s, i, false, false)).join('');
      $('rec').innerHTML = RECIPE_GROUPS.map(([g, ids]) => `<div class="grp">${g}</div>` + ids.map(id => { const r = RECIPES.findIndex(q => q.o === id); if (r < 0) return ''; const R = RECIPES[r], ok = canCraft(S, R); return `<div class="rc"><div class="ic">${ITEMS[id].i}</div><div><div class="nm">${ITEMS[id].n}${R.n ? ' ×' + R.n : ''}</div><div class="nd">${Object.entries(R.need).map(([k, v]) => { const have = S.inv.reduce((a, s) => a + (s && s.id === k ? s.n : 0), 0); return have >= v ? `${ITEMS[k].n} ${v}` : `<s>${ITEMS[k].n} ${have}/${v}</s>`; }).join(', ')}</div></div><button data-r="${r}" ${ok ? '' : 'disabled'}>Сделать</button></div>`; }).join('')).join(''); },
    close() { panel = null; vis('pan', false); } };
  return api;
}
