/* ═════════════════ ASCEND · Mini App v2 ═════════════════ */
'use strict';
const tg = window.Telegram?.WebApp;
try { tg?.ready(); tg?.expand(); tg?.setHeaderColor?.('#efe8da'); tg?.setBackgroundColor?.('#efe8da'); tg?.disableVerticalSwipes?.(); } catch (e) {}

const CFG = window.ASCEND_CONFIG || {};
const API = (new URLSearchParams(location.search).get('api') || CFG.API_URL || '').replace(/\/+$/, '');

const S = { content: null, p: null, tab: 'home', filter: 'all', battle: null, shownTurn: 0, poll: null, tick: null,
  busy: false, clashShown: 0, viewer: null, haptics: LS.get('haptics', true), beamed: false };
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Number(n).toLocaleString('ru-RU');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const haptic = (t = 'medium') => { if (S.haptics) try { tg?.HapticFeedback?.impactOccurred(t); } catch (e) {} };
const notify = t => { if (S.haptics) try { tg?.HapticFeedback?.notificationOccurred(t); } catch (e) {} };
document.addEventListener('pointerdown', () => SFX.unlock(), { once: true });

/* ═════════════ связь с сервером ═════════════ */
async function api(path, body = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  let r;
  try {
    r = await fetch(API + '/api/' + path, {
      method: 'POST', signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', 'X-Init-Data': tg?.initData || '' },
      body: JSON.stringify(body),
    });
  } catch (e) { throw new Error('Нет связи с сервером'); } finally { clearTimeout(timer); }
  let j = {};
  try { j = await r.json(); } catch (e) {}
  if (!r.ok) { const er = new Error(j.error || `Ошибка сервера ${r.status}`); er.status = r.status; throw er; }
  return j;
}
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2600);
}
function setProfile(p) {
  const prev = S.p?.user;
  S.p = Object.assign(S.p || {}, p); delete S.p.content; delete S.p.results;
  renderTop(prev);
  const dot = S.p.daily_ready || S.p.missions?.some(m => m.progress >= m.goal && !m.claimed);
  const hb = $('#nav button[data-tab="home"]');
  hb.querySelector('.dot')?.remove(); if (dot) hb.insertAdjacentHTML('beforeend', '<span class="dot"></span>');
}

/* ═════════════ данные карт ═════════════ */
const charData = cid => cid === 'oc' ? S.p.oc_card : S.content.characters[cid];
const owned = cid => cid === 'oc' ? (S.p.oc_card ? { max_form: S.p.oc_max_form, level: S.p.user.oc.level || 1 } : null) : S.p.cards[cid];
function calcStats(d, form, level) {
  const m = d.forms[form].mult, lv = 1 + 0.08 * (level - 1);
  const atk = Math.round(d.atk * m * lv), df = Math.round(d.df * m * lv), hp = Math.round(d.hp * lv * (1 + (m - 1) * 0.5));
  return { atk, df, hp, power: atk * 80 + df * 40 + hp * 5 };
}
const SFXW = ['ドン', 'ゴゴ', 'バン', 'ズン', 'ゴォ', 'ドド'];
const artUrl = a => !a ? '' : /^(https?:|data:)/.test(a) ? a : a.replace(/^\/+/, '');

function cardHTML(cid, o = {}) {
  const d = o.data || charData(cid);
  if (!d) return '';
  const form = Math.min(o.form ?? 0, d.forms.length - 1), level = o.level ?? 1, f = d.forms[form];
  const st = o.fighter ? { atk: o.fighter.atk, df: o.fighter.df, hp: o.fighter.max_hp } : calcStats(d, form, level);
  const maxF = o.maxForm ?? d.forms.length - 1;
  const pips = d.forms.length > 1 ? `<div class="pips">${d.forms.map((_, i) => `<i class="${i <= maxF ? 'on' : ''}"></i>`).join('')}</div>` : '';
  const art = artUrl(f.art) || (d.look && window.OC3D && !o.ghost ? window.OC3D.snap(d.look, d.color, Math.min(form, 3)) : '');
  return `<div class="card r-${d.rarity} f${Math.min(form, 3)} ${o.locked ? 'locked' : ''} ${o.ghost ? 'ghost' : ''} ${o.ko ? 'ko' : ''} ${o.cls || ''}" style="--c:${d.color}" data-cid="${esc(cid)}">
    <div class="cf"><div class="art"><div class="tone"></div><div class="lines"></div><div class="aura"></div>
      <div class="glyph">${o.ghost ? '？' : f.glyph}</div><div class="sfx">${SFXW[(cid.charCodeAt(0) + form) % SFXW.length]}</div>
      ${art && !o.ghost ? `<img src="${esc(art)}" alt="" loading="lazy" onerror="this.remove()">` : ''}
      ${o.locked ? '<div class="lockico">🔒</div>' : ''}</div>
      <div class="rar">${d.rarity}</div><div class="elem">${S.content.elements[d.element] || '✦'}</div>
      ${o.ghost ? '' : `<div class="lv">LV ${level}</div>${pips}`}
      <div class="plate"><div class="nm">${o.ghost ? '???' : esc(d.name)}</div><div class="fm">${o.ghost ? 'не найден' : esc(f.name)}</div>
        ${o.ghost ? '' : `<div class="st"><span>⚔<b>${st.atk}</b></span><span>🛡<b>${st.df}</b></span><span>♥<b>${st.hp}</b></span></div>`}</div>
      <div class="holo"></div></div></div>`;
}
document.addEventListener('pointermove', e => {
  const c = e.target.closest?.('.card'); if (!c || c.closest('#battle')) return;
  const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
  c.style.setProperty('--ry', (x * 22) + 'deg'); c.style.setProperty('--rx', (-y * 22) + 'deg');
});
document.addEventListener('pointerout', e => { const c = e.target.closest?.('.card'); if (c && !c.contains(e.relatedTarget)) { c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg'); } });

/* ═════════════ каркас ═════════════ */
function renderTop(prev) {
  if (!S.p) return;
  const u = S.p.user;
  $('#topbar').innerHTML = `<div class="ava"><span>${esc((u.name || '?')[0].toUpperCase())}</span></div>
    <div class="who"><b>${esc(u.name)}</b><small>#${S.p.rank} · ${u.rating} 🏆</small></div>
    <div class="chip" id="cCr">💎 ${fmt(u.crystals)}</div><div class="chip" id="cZe">🪙 ${fmt(u.zeni)}</div>
    <button class="gear" id="gear">⚙</button>`;
  if (prev && prev.crystals !== u.crystals) $('#cCr').classList.add('bump');
  if (prev && prev.zeni !== u.zeni) $('#cZe').classList.add('bump');
  $('#gear').onclick = settingsModal;
}
function killViewer() { if (S.viewer) { S.viewer.dispose(); S.viewer = null; } }
window.addEventListener('oc3d-ready', () => { if (S.content && S.tab !== 'oc' && $('#battle').classList.contains('hidden')) render(); });
function go(tab) {
  S.tab = tab; haptic('light'); SFX.play('tap');
  $$('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  render(true); $('#view').scrollTop = 0;
}
$$('#nav button').forEach(b => b.onclick = () => go(b.dataset.tab));
const views = {}, bind = {};
function render(anim) {
  const v = $('#view');
  killViewer();
  v.innerHTML = views[S.tab]();
  if (anim) { v.classList.remove('enter'); void v.offsetWidth; v.classList.add('enter'); }
  (bind[S.tab] || (() => {}))(v);
}
function modal(html, onBind) {
  const m = $('#modal');
  m.innerHTML = `<div class="sheet"><button class="x">×</button>${html}</div>`;
  m.classList.remove('hidden');
  m.onclick = e => { if (e.target === m || e.target.classList.contains('x')) closeModal(); };
  onBind && onBind(m);
}
function closeModal() { $('#modal').classList.add('hidden'); $('#modal').innerHTML = ''; }

/* ═════════════ настройки и обучение ═════════════ */
function settingsModal() {
  modal(`<div class="ttl">Настройки</div>
    <div class="setrow">🔊 Звук <button class="tog ${SFX.on ? 'on' : ''}" id="tSnd"></button></div>
    <div class="setrow">📳 Вибрация <button class="tog ${S.haptics ? 'on' : ''}" id="tHap"></button></div>
    <div class="setrow">📖 Как играть <button class="btn sm paper" id="tTut"><span>Открыть</span></button></div>
    <p class="muted" style="margin-top:14px">ASCEND v${esc(CFG.VERSION || '2')} · API: ${esc(API || location.origin)}</p>`, m => {
    $('#tSnd', m).onclick = e => e.currentTarget.classList.toggle('on', SFX.toggle());
    $('#tHap', m).onclick = e => { S.haptics = !S.haptics; LS.set('haptics', S.haptics); e.currentTarget.classList.toggle('on', S.haptics); haptic(); };
    $('#tTut', m).onclick = () => tutorial(0);
  });
}
const TRIANGLE = `<svg viewBox="0 0 320 250" font-family="Dela Gothic One, sans-serif">
  <defs><marker id="ar" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#111"/></marker></defs>
  <g stroke="#111" stroke-width="3" fill="none" marker-end="url(#ar)">
    <path d="M230 105 Q 225 55 192 44"/><path d="M128 44 Q 85 55 82 105"/><path d="M80 150 Q 90 200 128 208"/><path d="M192 208 Q 230 200 238 150"/></g>
  <g font-size="11" fill="#111" font-family="Manrope, sans-serif" font-weight="800">
    <text x="236" y="72">контрит</text><text x="40" y="72">бьёт ×1.4</text><text x="52" y="196">+ки</text><text x="236" y="196">ломает</text></g>
  <g font-size="15" text-anchor="middle">
    <rect x="115" y="18" width="90" height="40" fill="#ff5a3c" stroke="#111" stroke-width="3"/><text x="160" y="44" fill="#fff">УДАР</text>
    <rect x="205" y="108" width="90" height="40" fill="#3a7bff" stroke="#111" stroke-width="3"/><text x="250" y="134" fill="#fff">БЛОК</text>
    <rect x="115" y="190" width="90" height="40" fill="#ffc83a" stroke="#111" stroke-width="3"/><text x="160" y="216" fill="#111">ЗАЛП</text>
    <rect x="25" y="108" width="90" height="40" fill="#29d4ff" stroke="#111" stroke-width="3"/><text x="70" y="134" fill="#111">ЗАРЯД</text></g>
  <text x="160" y="122" text-anchor="middle" font-size="12" fill="#e8322b">УЛЬТА</text>
  <text x="160" y="138" text-anchor="middle" font-size="9" fill="#111" font-family="Manrope, sans-serif" font-weight="800">не блокируется</text></svg>`;
const TUT = [
  { k: 'Основа', h: 'Бой вслепую', html: `<p>Каждый ход вы с соперником <b>одновременно</b> выбираете действие. Никто не видит выбор другого — побеждает тот, кто лучше <b>читает</b> противника.</p>${TRIANGLE}` },
  { k: 'Ресурсы', h: 'Ки, ульта и формы', html: `<div class="legend">
      <div><b>⚡ Ки</b>+1 за ход, +3 за Заряд, +1 при получении урона. Максимум 10.</div>
      <div><b>💥 Залп · 2 ки</b>x1.6 урона, ломает блок. Залп на залп — клэш лучей.</div>
      <div><b>🌠 Ульта · 5 ки</b>Уникальный приём бойца. Не блокируется и подавляет залп.</div>
      <div><b>🌀 Форма</b>Трансформация прямо в бою: статы растут, 10% HP лечится.</div></div>
      <p>Пока заряжаешься или трансформируешься — ты <b>открыт</b>. Удар по открытому бойцу — x1.4.</p>` },
  { k: 'Мастерство', h: 'Чтение и чутьё', html: `<div class="legend">
      <div><b>🧠 Прочтение</b>Угадал действие — комбо до x3, +15% урона за стак. У соперника комбо сгорает.</div>
      <div><b>👁 Чутьё</b>Враги в сюжете иногда выдают намерение. Но сильные — <b>блефуют</b>.</div>
      <div><b>☄️ Клэш лучей</b>Залп на залп: жми кнопку 3 секунды. Когда она вспыхнет золотом — нажатия x2!</div>
      <div><b>🌠 Мега-клэш</b>Ульта на ульту. Победитель ещё и применяет эффект своей ульты.</div></div>` },
  { k: 'Хаос', h: 'Ярость и арена', html: `<div class="legend">
      <div><b>🔥 Ярость</b>Копится от урона и прочтений. На 100 — <b>Пробуждение</b>: +30% урона и +1 ки/ход на 3 хода.</div>
      <div><b>🌑 События</b>Каждые 5 ходов арена меняет правила: Затмение, Буря Ки, Хаос…</div>
      <div><b>Статусы</b>🔥 поджог · 💫 оглушение · ❄️ заморозка · 🛡 щит · 💔 слом брони</div>
      <div><b>Пассивки</b>У каждого бойца своя. Смотри в «Картах» — это основа стратегии.</div></div>` },
];
function tutorial(i = 0) {
  const t = TUT[i];
  modal(`<div class="tut"><div class="kicker">${t.k} · ${i + 1}/${TUT.length}</div><h2>${t.h}</h2>${t.html}
    <div class="dots">${TUT.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
    <div class="grid2">${i > 0 ? '<button class="btn paper" id="tPrev"><span>Назад</span></button>' : '<span></span>'}
    <button class="btn" id="tNext"><span>${i < TUT.length - 1 ? 'Дальше' : 'В бой!'}</span></button></div></div>`, m => {
    $('#tNext', m).onclick = () => { SFX.play('tap'); if (i < TUT.length - 1) tutorial(i + 1); else { LS.set('tut', 1); closeModal(); } };
    const p = $('#tPrev', m); if (p) p.onclick = () => tutorial(i - 1);
  });
}

/* ═════════════ главная ═════════════ */
function nextStage() {
  const cl = S.p.user.cleared;
  for (const ch of S.content.chapters) for (const s of ch.stages) if (!cl.includes(s.id)) return { ch, s };
  return null;
}
function missionsHTML() {
  return S.p.missions.map(m => {
    const done = m.progress >= m.goal, rw = [m.reward.crystals ? `💎${m.reward.crystals}` : '', m.reward.zeni ? `🪙${m.reward.zeni}` : ''].join(' ');
    return `<div class="mission ${done ? 'done' : ''} ${m.claimed ? 'claimed' : ''}">
      <div><div class="mn">${esc(m.name)}</div><div class="mr">${m.progress}/${m.goal} · ${rw}</div></div>
      <div class="mb">${m.claimed ? '✅' : done ? `<button class="btn sm gold shine" data-claim="${m.id}"><span>Забрать</span></button>` : ''}</div>
      <div class="pb"><i style="width:${m.progress / m.goal * 100}%"></i></div></div>`;
  }).join('');
}
views.home = () => {
  const u = S.p.user, ns = nextStage(), lead = u.team[0], lo = owned(lead), ld = charData(lead);
  const st = calcStats(ld, lo.max_form, lo.level);
  return `
  <section class="hero"><div class="bigk">昇</div>
    <div class="hc">${cardHTML(lead, { form: lo.max_form, level: lo.level, maxForm: lo.max_form })}</div>
    <div class="hi"><div class="kicker" style="align-self:flex-start">Лидер команды</div>
      <h1>${esc(ld.name)}</h1><div class="ht">${esc(ld.title)}</div><div class="pl">PL ${fmt(st.power)}</div>
      <div class="acts">
        <button class="btn shine" data-go="story"><span>▶ ${ns ? esc(ns.s.id + ' ' + ns.s.title) : 'Сюжет'}</span></button>
        <button class="btn paper" data-go="arena"><span>⚔ Арена</span></button></div></div>
  </section>
  ${S.p.battle ? `<div class="strip red" id="resume"><div class="ic">⚔️</div><div><b>Бой идёт!</b><span>Вернуться на арену</span></div></div>` : ''}
  ${S.p.daily_ready ? `<div class="strip" id="daily"><div class="ic">🎁</div><div><b>Ежедневная награда</b><span>+${S.content.daily.crystals}💎 +${S.content.daily.zeni}🪙 — забери!</span></div></div>` : ''}
  <div class="panel tl"><div class="ttl">Миссии дня <small>обновляются в 03:00 МСК</small></div>${missionsHTML()}</div>
  <div class="grid2" style="margin-bottom:16px">
    <div class="tile" style="background:#c79a12" data-go="summon"><div class="k">召</div><span>${S.content.summon_cost}💎 за карту</span><b>Призыв</b></div>
    <div class="tile" style="background:${S.p.oc_card ? S.p.oc_card.color : '#6b3bd1'}" data-go="oc"><div class="k">我</div><span>${S.p.oc_card ? esc(S.p.oc_card.name) : '3D-конструктор'}</span><b>Мой боец</b></div>
    <div class="tile" style="background:#1f6b5a" data-go="cards"><div class="k">札</div><span>${Object.keys(S.p.cards).length}/${Object.keys(S.content.characters).length} карт</span><b>Коллекция</b></div>
    <div class="tile" style="background:#111" id="tutT"><div class="k">学</div><span>4 страницы</span><b>Как играть</b></div>
  </div>`;
};
bind.home = v => {
  $$('[data-go]', v).forEach(t => t.onclick = () => go(t.dataset.go));
  $('#tutT', v).onclick = () => tutorial(0);
  const d = $('#daily', v); if (d) d.onclick = async () => { try { setProfile(await api('daily')); SFX.play('coin'); notify('success'); toast('🎁 Награда получена!'); render(); } catch (e) { toast(e.message); } };
  const r = $('#resume', v); if (r) r.onclick = () => openBattle(S.p.battle);
  $$('[data-claim]', v).forEach(b => b.onclick = async () => {
    try { const c = FX.center(b); setProfile(await api('missions/claim', { id: b.dataset.claim })); FX.burst(c.x, c.y, '#ffc83a'); SFX.play('coin'); notify('success'); render(); } catch (e) { toast(e.message); }
  });
};

/* ═════════════ сюжет ═════════════ */
const allStages = () => S.content.chapters.flatMap(c => c.stages);
views.story = () => {
  const cl = S.p.user.cleared, all = allStages();
  return S.content.chapters.map((ch, ci) => {
    const done = ch.stages.filter(s => cl.includes(s.id)).length;
    return `<div class="chapter" style="--c:${ch.color}">
      <div class="head"><div class="num">${['一', '二', '三', '四', '五', '六'][ci] || ci + 1}</div><h3>${esc(ch.title)}</h3>
        <div class="pr"><i style="width:${done / ch.stages.length * 100}%"></i></div></div>
      <div class="panels">${ch.stages.map(s => {
        const gi = all.findIndex(x => x.id === s.id), prev = gi === 0 || cl.includes(all[gi - 1].id);
        const st = cl.includes(s.id) ? 'done' : prev ? 'open' : 'lock', boss = s.reward.unlock || s.reward.card;
        return `<div class="pn ${st}" data-stage="${s.id}"><div class="sid">${s.id}</div>
          <div class="faces">${s.enemies.map(e => { const d = S.content.characters[e.cid]; return `<i style="--fc:${d.color}">${d.forms[e.form].glyph}</i>`; }).join('')}</div>
          ${boss ? '<div class="boss">★ НАГРАДА</div>' : ''}<b>${esc(s.title)}</b><small>${'★'.repeat(s.diff)} ${st === 'done' ? '· пройдено' : st === 'lock' ? '· 🔒' : '· доступно'}</small></div>`;
      }).join('')}</div></div>`;
  }).join('');
};
bind.story = v => $$('[data-stage]', v).forEach(n => n.onclick = () => stageModal(n.dataset.stage));
function stageModal(id) {
  const ch = S.content.chapters.find(c => c.stages.some(s => s.id === id)), s = ch.stages.find(x => x.id === id);
  const r = s.reward, first = !S.p.user.cleared.includes(id);
  let unlock = '';
  if (r.unlock) unlock += `<div><div class="kicker">Новая форма</div>${cardHTML(r.unlock[0], { form: r.unlock[1] })}</div>`;
  if (r.card) unlock += `<div><div class="kicker">Новая карта</div>${cardHTML(r.card, { form: 0 })}</div>`;
  modal(`<div class="kicker" style="background:${ch.color}">${esc(ch.title)}</div>
    <div class="ttl">${esc(s.id)} · ${esc(s.title)}</div><div class="bubble">${esc(s.story)}</div>
    <div class="ttl" style="font-size:16px">Противники <small>сложность ${'★'.repeat(s.diff)}</small></div>
    <div class="grid3" style="margin-bottom:14px">${s.enemies.map(e => cardHTML(e.cid, { form: e.form, level: e.level, maxForm: e.max_form })).join('')}</div>
    <div class="ttl" style="font-size:16px">Награда <small>${first ? 'первое прохождение' : 'повтор: ¼ зени'}</small></div>
    <div class="row" style="margin-bottom:12px">${first ? `<span class="chip">💎 ${r.crystals || 0}</span><span class="chip">🪙 ${r.zeni || 0}</span>` : `<span class="chip">🪙 ${Math.floor((r.zeni || 0) / 4)}</span>`}</div>
    ${unlock && first ? `<div class="grid3" style="margin-bottom:14px">${unlock}</div>` : ''}
    <button class="btn block shine" id="fight"><span>⚔️ В бой</span></button>`, m => {
    $('#fight', m).onclick = () => startStage(id);
  });
}
async function startStage(id) {
  try { const b = await api('pve/start', { stage: id }); closeModal(); startBattleView(b); } catch (e) { toast(e.message); }
}

/* ═════════════ арена ═════════════ */
views.arena = () => {
  const u = S.p.user;
  return `<section class="hero" style="box-shadow:6px 6px 0 var(--blue);grid-template-columns:1fr;min-height:160px"><div class="bigk" style="color:var(--blue);opacity:.5">闘</div>
    <div class="hi"><div class="kicker" style="align-self:flex-start;background:var(--blue)">PvP · рейтинг</div><h1 style="font-size:34px">АРЕНА</h1>
      <div class="ht">Место #${S.p.rank} · ${u.rating} 🏆 · ${u.wins}W / ${u.losses}L</div></div></section>
  <button class="btn block shine" id="findm" style="margin-bottom:8px;font-size:18px;padding:16px"><span>🔥 Найти соперника</span></button>
  <p class="muted" style="text-align:center;margin-bottom:6px">Живой соперник — ±32 рейтинга. Если никого нет 15 сек — выйдет 👻 призрак чужой команды (±16).</p>
  <div class="sec">Топ бойцов</div><div id="lb" class="muted">Загрузка…</div>`;
};
bind.arena = async v => {
  $('#findm', v).onclick = findMatch;
  try {
    const { top } = await api('leaderboard');
    const el = $('#lb'); if (!el) return;
    el.classList.remove('muted');
    const pod = [top[1], top[0], top[2]];
    el.innerHTML = (top.length >= 3 ? `<div class="podium">${pod.map((r, k) => `<div class="p${[2, 1, 3][k]}"><b>${[2, 1, 3][k]}</b><span>${esc(r.name)}</span><span>${r.rating}🏆</span></div>`).join('')}</div>` : '') +
      `<div class="panel">${top.map((r, i) => `<div class="lb ${r.id === S.p.user.id ? 'me' : ''}"><div class="pos">${i + 1}</div><div>${esc(r.name)}<div class="muted" style="font-size:11px">${r.wins}W / ${r.losses}L</div></div><div class="rt">${r.rating}</div></div>`).join('') || 'Пока пусто'}</div>`;
  } catch (e) {}
};
async function findMatch() {
  let stop = false;
  modal(`<div class="ttl" style="justify-content:center">Поиск соперника</div><div class="search"><div class="ring"><div>闘</div></div></div>
    <p class="muted" style="text-align:center" id="qst">Ищем…</p><button class="btn paper block" id="qcancel" style="margin-top:12px"><span>Отмена</span></button>`, m => {
    $('#qcancel', m).onclick = () => { stop = true; api('pvp/leave').catch(() => {}); closeModal(); };
    m.onclick = null;
  });
  while (!stop) {
    try {
      const r = await api('pvp/queue');
      if (r.status === 'matched') { closeModal(); notify('success'); openBattle(r.battle); return; }
      const q = $('#qst'); if (q) q.textContent = `В очереди ${r.waited} сек · призрак через ${Math.max(0, r.ghost_in)} сек`;
    } catch (e) { toast(e.message); closeModal(); return; }
    await sleep(1500);
  }
}

/* ═════════════ коллекция ═════════════ */
views.cards = () => {
  const all = Object.keys(S.content.characters);
  if (S.p.oc_card) all.unshift('oc');
  const ord = ['OC', 'LR', 'UR', 'SR', 'R', 'C'];
  all.sort((a, b) => (!!owned(b) - !!owned(a)) || ord.indexOf(charData(a).rarity) - ord.indexOf(charData(b).rarity));
  const list = all.filter(cid => S.filter === 'all' || (S.filter === 'own' ? owned(cid) : charData(cid).rarity === S.filter));
  const team = S.p.user.team;
  return `<div class="panel"><div class="ttl">Команда <small>${team.length}/3 · первый выходит первым</small></div>
    <div class="team-slots">${team.map(cid => { const o = owned(cid); return o ? cardHTML(cid, { form: o.max_form, level: o.level, maxForm: o.max_form }) : ''; }).join('')}${'<div class="slot">+</div>'.repeat(3 - team.length)}</div></div>
  <div class="filters">${[['all', 'Все'], ['own', 'Мои'], ['LR', 'LR'], ['UR', 'UR'], ['SR', 'SR'], ['R', 'R'], ['C', 'C']].map(([k, n]) => `<button data-f="${k}" class="${S.filter === k ? 'on' : ''}">${n}</button>`).join('')}</div>
  <div class="grid3">${list.map(cid => { const o = owned(cid); return o ? cardHTML(cid, { form: o.max_form, level: o.level, maxForm: o.max_form, cls: team.includes(cid) ? 'sel' : '' }) : cardHTML(cid, { ghost: true }); }).join('')}</div>`;
};
bind.cards = v => {
  $$('[data-f]', v).forEach(b => b.onclick = () => { S.filter = b.dataset.f; SFX.play('tap'); render(); });
  $$('.card', v).forEach(c => c.onclick = () => { const cid = c.dataset.cid; if (owned(cid)) cardModal(cid); else toast('Карта не найдена — попробуй Призыв или Сюжет'); });
};
function abilityHTML(d) {
  return `<div class="ability ult" style="--c:${d.color}"><div class="t">Ульта · ${S.content.costs.ult} ки</div><b>${esc(d.ult.name)}</b><span>${esc(d.ult.desc)}</span></div>
    <div class="ability"><div class="t">Пассивка</div><b>${esc(d.passive.name)}</b><span>${esc(d.passive.desc)}</span></div>`;
}
function cardModal(cid, form) {
  const d = charData(cid), o = owned(cid);
  form = form ?? o.max_form;
  const st = calcStats(d, form, o.level), inTeam = S.p.user.team.includes(cid), lockedForm = form > o.max_form;
  const cost = o.level * S.content.train_cost;
  modal(`<div style="max-width:240px;margin:6px auto 0">${cardHTML(cid, { form, level: o.level, maxForm: o.max_form, locked: lockedForm })}</div>
    <div class="formtabs">${d.forms.map((f, i) => `<button data-form="${i}" class="${i === form ? 'on' : ''} ${i > o.max_form ? 'lk' : ''}">${i > o.max_form ? '🔒 ' : ''}${esc(f.name)}</button>`).join('')}</div>
    ${lockedForm ? `<div class="bubble">🔒 ${esc(unlockHint(cid, form))}</div>` : ''}
    <div class="ttl" style="margin-bottom:2px">${esc(d.name)}</div><div class="muted" style="margin-bottom:10px">${esc(d.title)} · ${d.rarity}</div>
    <div style="--c:${d.color}">
      <div class="statbar"><span>⚔ АТК</span><div class="bar"><i style="width:${Math.min(100, st.atk / 4)}%"></i></div><b>${st.atk}</b></div>
      <div class="statbar"><span>🛡 ЗАЩ</span><div class="bar"><i style="width:${Math.min(100, st.df / 2.4)}%"></i></div><b>${st.df}</b></div>
      <div class="statbar"><span>♥ HP</span><div class="bar"><i style="width:${Math.min(100, st.hp / 30)}%"></i></div><b>${st.hp}</b></div>
      <div class="statbar"><span>PL</span><div class="bar"><i style="width:${Math.min(100, st.power / 600)}%"></i></div><b>${fmt(st.power)}</b></div></div>
    ${form > 0 ? `<p class="muted" style="margin:6px 0">Трансформация в бою: ${d.forms[form].cost} ки · x${d.forms[form].mult} силы</p>` : ''}
    ${abilityHTML(d)}
    <p style="font-size:13px;font-weight:600;margin:10px 0 14px">${esc(d.lore)}</p>
    <div class="grid2"><button class="btn ${inTeam ? 'paper' : ''}" id="tteam"><span>${inTeam ? 'Убрать' : 'В команду'}</span></button>
      <button class="btn gold" id="ttrain" ${o.level >= S.content.max_level ? 'disabled' : ''}><span>${o.level >= S.content.max_level ? 'MAX' : `LV↑ ${fmt(cost)}🪙`}</span></button></div>`, m => {
    $$('[data-form]', m).forEach(b => b.onclick = () => { SFX.play('tap'); cardModal(cid, +b.dataset.form); });
    $('#tteam', m).onclick = async () => {
      let team = [...S.p.user.team];
      if (inTeam) { if (team.length === 1) return toast('В команде нужен хотя бы один боец'); team = team.filter(x => x !== cid); }
      else { if (team.length >= 3) return toast('Команда полна — сначала убери кого-то'); team.push(cid); }
      try { setProfile(await api('team', { team })); haptic(); closeModal(); render(); } catch (e) { toast(e.message); }
    };
    $('#ttrain', m).onclick = async () => {
      try { setProfile(await api('train', { cid })); SFX.play('coin'); notify('success'); toast('💪 Уровень повышен!'); cardModal(cid, form); render(); } catch (e) { toast(e.message); }
    };
  });
}
function unlockHint(cid, form) {
  if (cid === 'oc') return `Откроется после прохождения ${form}-й главы сюжета`;
  for (const ch of S.content.chapters) for (const s of ch.stages)
    if (s.reward.unlock && s.reward.unlock[0] === cid && s.reward.unlock[1] === form) return `Откроется в сюжете: ${s.id} «${s.title}»`;
  return 'Эту форму пока можно увидеть только у противников. Скоро — в новых главах.';
}

/* ═════════════ призыв ═════════════ */
views.summon = () => {
  const c = S.content;
  return `<div class="portal" id="portal"><div class="r1"></div><div class="r2"></div><div class="k">召</div></div>
  <div class="grid2" style="margin-bottom:14px">
    <button class="btn ink" data-n="1"><span>x1 · ${c.summon_cost}💎</span></button>
    <button class="btn gold shine" data-n="10"><span>x10 · ${fmt(c.summon_cost_10)}💎</span></button></div>
  <div class="panel"><div class="ttl" style="font-size:16px">Шансы</div>
    <div class="rates">${Object.entries(c.rates).map(([r, p]) => `<span>${r} · ${p}%</span>`).join('')}</div>
    <p class="muted" style="margin-top:10px">В x10 гарантирован минимум SR. Дубль = +1 уровень карты. Дубль на максимуме = +100💎.</p></div>`;
};
bind.summon = v => $$('[data-n]', v).forEach(b => b.onclick = async () => {
  try {
    $('#portal').classList.add('go'); haptic('heavy'); SFX.play('summon');
    const [p] = await Promise.all([api('summon', { count: +b.dataset.n }), sleep(1000)]);
    const results = p.results; setProfile(p); $('#portal')?.classList.remove('go');
    showReveal(results);
  } catch (e) { $('#portal')?.classList.remove('go'); toast(e.message); }
});
async function showReveal(results) {
  const w = document.createElement('div'); w.className = 'reveal';
  w.innerHTML = `<div class="cards ${results.length > 1 ? 'ten' : 'one'}">${results.map(r => {
    const d = charData(r.cid);
    const tag = r.result === 'new' ? '<div class="newtag">NEW</div>' : r.result === 'dupe' ? '<div class="newtag" style="background:#3a6bff">LV+1</div>' : '<div class="newtag" style="background:#c79a12">+100💎</div>';
    return `<div class="flip r-${d.rarity}"><div class="in"><div class="back">昇</div><div class="front">${cardHTML(r.cid, { form: 0, level: S.p.cards[r.cid]?.level || 1 })}</div></div>${tag}</div>`;
  }).join('')}</div><button class="btn gold" id="rvok" style="opacity:0;position:relative"><span>Забрать</span></button>`;
  document.body.appendChild(w);
  for (const f of $$('.flip', w)) {
    await sleep(results.length > 1 ? 170 : 450);
    f.classList.add('open');
    const c = FX.center(f), rare = f.classList.contains('r-LR') || f.classList.contains('r-UR');
    FX.burst(c.x, c.y, rare ? '#ffc83a' : '#ffffff', rare ? 1.4 : .6);
    SFX.play(rare ? 'rare' : 'tap'); haptic(rare ? 'heavy' : 'light');
  }
  const ok = $('#rvok', w); ok.style.opacity = 1; ok.onclick = () => { w.remove(); render(); };
}

/* ═════════════ свой боец (3D) ═════════════ */
const OC_COLORS = ['#ff4d1f', '#ffc43d', '#3dffc8', '#4f7dff', '#a43bff', '#ff3cac', '#5fe3ff', '#7dffb0', '#ffffff', '#ff7a7a'];
let ocDraft = null;
function draft() {
  if (!ocDraft) {
    const o = S.p.user.oc;
    ocDraft = o ? JSON.parse(JSON.stringify(o)) : { name: '', race: 'terran', style: 'brawler', color: '#3dffc8', points: { hp: 10, atk: 10, df: 10 } };
    ocDraft.look = Object.assign({}, S.content.oc_look_default, ocDraft.look || {});
    ocDraft.pv = Math.min(S.p.oc_max_form, 3);
  }
  return ocDraft;
}
function ocPreviewData(d) {
  const c = S.content, race = c.oc_races[d.race], style = c.oc_styles[d.style], pp = c.oc_per_point, mults = [[1, 0], [1.35, 3], [1.75, 5], [2.3, 8]];
  return {
    name: d.name || 'Безымянный', title: `${race.name} · ${style.name}`, rarity: 'OC', element: 'spirit', color: d.color, look: d.look,
    hp: Math.round((race.hp + d.points.hp * pp.hp) * style.hp), atk: Math.round((race.atk + d.points.atk * pp.atk) * style.atk),
    df: Math.round((race.df + d.points.df * pp.df) * style.df), ult: style.ult, passive: style.passive,
    forms: race.forms.map(([n, g], i) => ({ name: n, glyph: g, mult: mults[i][0], cost: mults[i][1], art: d.art || '' })),
  };
}
const LOOK_RU = {
  hair: { spikes: 'Шипы', short: 'Коротко', flow: 'Длинные', mohawk: 'Гребень', topknot: 'Пучок', none: 'Лысый' },
  build: { lean: 'Худой', normal: 'Атлет', heavy: 'Мощный' },
  extra: { none: 'Нет', scarf: 'Шарф', pads: 'Наплечники', cape: 'Плащ', visor: 'Визор' },
  colors: { skin: 'Кожа', hair_color: 'Волосы', outfit: 'Одежда', outfit2: 'Акцент', eyes: 'Глаза' },
};
const chips = (grp, vals, cur) => `<div class="chips">${vals.map(v => `<button data-${grp}="${v}" class="${cur === v ? 'on' : ''}">${esc(LOOK_RU[grp]?.[v] ?? v)}</button>`).join('')}</div>`;
views.oc = () => {
  const d = draft(), c = S.content, L = d.look, used = d.points.hp + d.points.atk + d.points.df, pf = S.p.oc_max_form, race = c.oc_races[d.race];
  return `<div class="stage3d"><div class="kicker">Создай легенду</div>
      <div id="oc3d" class="oc3d"><div class="hint3d">⟲ крути пальцем</div></div>
      <div class="formpick">${race.forms.map(([n], i) => `<button data-pv="${i}" class="${d.pv === i ? 'on' : ''} ${i > pf ? 'lk' : ''}">${i > pf ? '🔒 ' : ''}${esc(n)}</button>`).join('')}</div>
      <div class="minicard" id="ocprev">${cardHTML('oc', { data: ocPreviewData(d), form: d.pv, level: d.level || 1, maxForm: pf })}</div>
      <p class="muted3d">Открыто форм: ${pf + 1}/4. Каждая глава сюжета открывает новую — с более мощной аурой.</p></div>
  <div class="panel">
    <div class="field"><label>Имя</label><input type="text" id="ocname" maxlength="16" placeholder="Например, Кайрос" value="${esc(d.name)}"></div>
    <div class="field"><label>Причёска</label>${chips('hair', c.oc_look.hair, L.hair)}</div>
    <div class="field"><label>Телосложение</label>${chips('build', c.oc_look.build, L.build)}</div>
    <div class="field"><label>Аксессуар</label>${chips('extra', c.oc_look.extra, L.extra)}</div>
    <div class="field"><label>Цвета</label><div class="colors">${c.oc_look.colors.map(k => `<label class="cpick"><input type="color" data-lc="${k}" value="${esc(L[k])}"><span>${LOOK_RU.colors[k]}</span></label>`).join('')}</div></div>
    <div class="field"><label>Цвет ауры</label><div class="swatches">${OC_COLORS.map(col => `<button data-col="${col}" style="background:${col}" class="${d.color === col ? 'on' : ''}"></button>`).join('')}</div></div></div>
  <div class="panel">
    <div class="field"><label>Раса</label><div class="opt">${Object.entries(c.oc_races).map(([k, r]) => `<button data-race="${k}" class="${d.race === k ? 'on' : ''}"><b>${esc(r.name)}</b><span>${esc(r.desc)}</span></button>`).join('')}</div></div>
    <div class="field"><label>Стиль боя</label><div class="opt">${Object.entries(c.oc_styles).map(([k, st]) => `<button data-style="${k}" class="${d.style === k ? 'on' : ''}"><b>${esc(st.name)}</b><span>${esc(st.desc)}</span></button>`).join('')}</div></div>
    <div id="ocab">${abilityHTML(ocPreviewData(d))}</div>
    <div class="field" style="margin-top:12px"><label>Очки силы · <span id="ocpts">${c.oc_points - used}</span> осталось</label>
      ${[['hp', '♥ HP'], ['atk', '⚔ АТК'], ['df', '🛡 ЗАЩ']].map(([k, n]) => `<div class="slider"><span>${n}</span><input type="range" min="0" max="${c.oc_point_max}" value="${d.points[k]}" data-pt="${k}"><b id="pt-${k}">${d.points[k]}</b></div>`).join('')}</div>
    <button class="btn block shine" id="ocsave"><span>${S.p.user.oc ? '💾 Сохранить бойца' : '✨ Создать бойца'}</span></button></div>`;
};
bind.oc = v => {
  const d = draft(), c = S.content;
  const refresh = () => { $('#ocprev', v).innerHTML = cardHTML('oc', { data: ocPreviewData(d), form: d.pv, level: d.level || 1, maxForm: S.p.oc_max_form }); $('#ocab', v).innerHTML = abilityHTML(ocPreviewData(d)); };
  let tmr = null;
  const changed = (heavy = true) => { if (heavy && S.viewer) S.viewer.set(d.look, d.color, d.pv); clearTimeout(tmr); tmr = setTimeout(refresh, 250); };
  const startViewer = () => {
    if (!window.OC3D || S.viewer || !$('#oc3d', v) || S.tab !== 'oc') return;
    try { S.viewer = new window.OC3D.Viewer($('#oc3d', v)); S.viewer.set(d.look, d.color, d.pv); S.viewer.start(); refresh(); }
    catch (e) { $('#oc3d', v).innerHTML = '<div class="hint3d">3D недоступно на этом устройстве</div>'; }
  };
  startViewer();
  if (!window.OC3D) window.addEventListener('oc3d-ready', startViewer, { once: true });
  const pick = (attr, fn) => $$(`[data-${attr}]`, v).forEach(b => b.onclick = () => {
    $$(`[data-${attr}]`, v).forEach(x => x.classList.toggle('on', x === b)); haptic('light'); SFX.play('tap'); fn(b.dataset[attr]);
  });
  $('#ocname', v).oninput = e => { d.name = e.target.value; changed(false); };
  for (const k of ['hair', 'build', 'extra']) pick(k, val => { d.look[k] = val; changed(); });
  pick('col', val => { d.color = val; changed(); });
  pick('pv', val => { d.pv = +val; changed(); if (S.viewer) { SFX.play(+val ? 'transform' : 'tap'); } });
  pick('race', val => { d.race = val; render(); });
  pick('style', val => { d.style = val; changed(false); });
  $$('[data-lc]', v).forEach(inp => inp.oninput = () => { d.look[inp.dataset.lc] = inp.value; changed(); });
  $$('[data-pt]', v).forEach(inp => inp.oninput = () => {
    const k = inp.dataset.pt, others = Object.entries(d.points).filter(([x]) => x !== k).reduce((a, [, y]) => a + y, 0);
    const val = Math.min(+inp.value, c.oc_points - others); inp.value = val; d.points[k] = val;
    $('#pt-' + k, v).textContent = val; $('#ocpts', v).textContent = c.oc_points - others - val; changed(false);
  });
  $('#ocsave', v).onclick = async () => {
    try {
      const { pv, ...payload } = d;
      setProfile(await api('oc', payload)); ocDraft = null; SFX.play('rare'); notify('success'); toast('✨ Боец сохранён!');
      if (!S.p.user.team.includes('oc') && S.p.user.team.length < 3) setProfile(await api('team', { team: [...S.p.user.team, 'oc'] }));
      render();
    } catch (e) { toast(e.message); }
  };
};

/* ═════════════════════════ БОЙ ═════════════════════════ */
const ACT = {
  strike: { ic: '👊', n: 'УДАР', kj: '打', sub: 'бьёт заряд' }, guard: { ic: '🛡', n: 'БЛОК', kj: '守', sub: 'контрит удар' },
  charge: { ic: '⚡', n: 'ЗАРЯД', kj: '気', sub: '+3 ки' }, blast: { ic: '💥', n: 'ЗАЛП', kj: '波', sub: '2 ки · ломает блок' },
  ult: { ic: '🌠', n: 'УЛЬТА', kj: '極', sub: '5 ки' }, transform: { ic: '🌀', n: 'ФОРМА', kj: '変', sub: '' },
  swap: { ic: '🔁', n: 'СМЕНА', kj: '替', sub: 'из запаса' }, wait: { ic: '💫', n: 'ОГЛУШЁН', kj: '痺', sub: '' },
};
const ST_ICON = { burn: '🔥', stun: '💫', freeze: '❄️', armor: '💔', awake: '✴️', shield_t: '🛡' };
const ST_RU = { burn: 'ПОДЖОГ!', stun: 'ОГЛУШЁН!', freeze: 'ЗАМОРОЖЕН!', armor: 'БРОНЯ СЛОМАНА!', shield: 'ЩИТ!' };

async function openBattle(id) { try { startBattleView(await api('battle/state', { id })); } catch (e) { toast(e.message); } }
function startBattleView(b) {
  S.battle = b; S.shownTurn = b.last ? b.last.turn : 0; S.clashShown = 0; S.busy = false;
  killViewer(); closeModal();
  $('#battle').classList.remove('hidden');
  buildBattle(b); paintAll(b);
  clearInterval(S.poll); clearInterval(S.tick);
  S.poll = setInterval(pollBattle, 1200);
  S.tick = setInterval(tickTimer, 1000);
  if (b.turn === 1 && !b.last) intro(b).then(() => handleState(b, true)); else handleState(b, true);
}
function stopBattle() { clearInterval(S.poll); clearInterval(S.tick); S.battle = null; $('#battle').classList.add('hidden'); $('#battle').innerHTML = ''; FX.clear(); }
async function pollBattle() {
  const b = S.battle; if (!b || S.busy || b.phase === 'over') return;
  if (b.mode === 'pve' && b.phase !== 'clash') return;
  try { await handleState(await api('battle/state', { id: b.id })); } catch (e) {}
}
function tickTimer() {
  const b = S.battle; if (!b || b.mode === 'pve') return;
  b.deadline_in = Math.max(0, b.deadline_in - 1);
  const c = $('#tring'), s = $('#tsec'); if (!c) return;
  const left = b.deadline_in / 25; c.style.strokeDashoffset = 94.2 * (1 - left); c.style.stroke = left < .3 ? '#e8322b' : '#ffc83a';
  s.textContent = Math.ceil(b.deadline_in);
}
async function handleState(b, initial = false) {
  if (S.busy) return;
  S.busy = true;
  try {
    if (b.last && b.last.turn > S.shownTurn && !initial) await animateTurn(S.battle, b);
    if (b.last) S.shownTurn = Math.max(S.shownTurn, b.last.turn);
    S.battle = b;
    paintAll(b);
    if (b.phase === 'clash' && !b.clash_me && S.clashShown !== b.clash_info?.turn) { S.busy = false; return runClash(b); }
    if (b.phase === 'over') showResult(b);
  } finally { S.busy = false; }
}

/* ── каркас экрана боя ── */
function buildBattle(b) {
  $('#battle').innerHTML = `
    <div class="bt-top"><div class="turn" id="bturn"></div><div class="evchip hidden" id="bev"></div>
      <div class="timer ${b.mode === 'pve' ? 'hidden' : ''}"><svg viewBox="0 0 34 34"><circle cx="17" cy="17" r="15" fill="none" stroke="#333" stroke-width="3"/>
        <circle id="tring" cx="17" cy="17" r="15" fill="none" stroke="#ffc83a" stroke-width="3" stroke-dasharray="94.2" stroke-dashoffset="0"/></svg><span id="tsec"></span></div>
      <button class="mbtn" id="bmenu" ${b.mode === 'pve' ? 'style="margin-left:auto"' : ''}>☰</button></div>
    <div class="field-wrap">${fighterShell('op')}<div class="mid" id="mid"></div>${fighterShell('me')}</div>
    <div class="bt-log" id="blog"></div><div class="bt-actions" id="bacts"></div>`;
  $('#bmenu').onclick = battleMenu;
}
const fighterShell = k => `<div class="fighter ${k}" id="f${k === 'me' ? 'Me' : 'Op'}"><div class="f-card"><div class="cardslot"></div><div class="sts"></div></div>
  <div class="f-info"><div class="f-name"></div><div class="hp"><i class="chip"></i><i class="val"></i><i class="sh"></i><b></b></div>
    <div class="kirow"><div class="ki">${'<i></i>'.repeat(10)}</div><div class="rage"><i></i></div></div>
    <div class="meta"><div class="combo"></div><div class="bench"></div></div></div></div>`;
const sideEl = (b, i) => i === b.me ? $('#fMe') : $('#fOp');
function paintFighter(b, i, side) {
  const el = sideEl(b, i); if (!el) return;
  const f = side.team[side.active], key = `${f.cid}:${f.form}:${side.active}:${f.ko}`;
  const fc = $('.f-card', el);
  if (el.dataset.key !== key) {
    $('.cardslot', el).innerHTML = cardHTML(f.cid, { data: f, form: f.form, level: f.level, maxForm: f.max_form, fighter: f, ko: f.ko });
    $('.f-name', el).innerHTML = `${esc(f.name)}<small>${esc(side.name)} · PL ${fmt(f.power)}</small>`;
    el.dataset.key = key;
  }
  const p = clamp(f.hp / f.max_hp, 0, 1), sh = clamp((f.st?.shield || 0) / f.max_hp, 0, 1);
  const val = $('.hp .val', el), chip = $('.hp .chip', el);
  val.style.width = p * 100 + '%'; val.className = 'val ' + (p > .5 ? '' : p > .22 ? 'mid' : 'low');
  chip.style.width = p * 100 + '%'; $('.hp .sh', el).style.width = sh * 100 + '%';
  $('.hp b', el).textContent = `${fmt(f.hp)} / ${fmt(f.max_hp)}${f.st?.shield ? ` +🛡${fmt(f.st.shield)}` : ''}`;
  $$('.ki i', el).forEach((x, k) => { x.className = k < side.ki ? (side.ki >= 5 ? 'u' : 'on') : ''; });
  const rg = $('.rage', el); $('i', rg).style.width = clamp(side.limit, 0, 100) + '%'; rg.classList.toggle('full', side.limit >= 80);
  $('.combo', el).textContent = side.combo ? '🔥'.repeat(side.combo) + ` x${side.combo}` : '';
  $('.bench', el).innerHTML = side.team.map((x, k) => `<div class="mini ${x.ko ? 'ko' : ''} ${k === side.active ? 'act' : ''}" style="--c:${x.color}">${x.forms[x.form].glyph}<i style="width:${x.hp / x.max_hp * 100}%"></i></div>`).join('');
  $('.sts', el).innerHTML = Object.keys(f.st || {}).filter(k => ST_ICON[k]).map(k => `<i title="${k}">${ST_ICON[k]}</i>`).join('');
  fc.classList.toggle('awake', !!f.st?.awake);
  let shEl = $('.shield', fc);
  if (f.st?.shield && !shEl) fc.insertAdjacentHTML('beforeend', '<div class="shield"></div>'); else if (!f.st?.shield && shEl) shEl.remove();
}
function paintAll(b) {
  if (!$('#fMe')) return;
  paintFighter(b, b.me, b.sides[b.me]); paintFighter(b, 1 - b.me, b.sides[1 - b.me]);
  $('#bturn').innerHTML = `ХОД ${b.turn}<small>/${b.turn_limit}</small>`;
  const ev = $('#bev');
  if (b.event) { ev.classList.remove('hidden'); ev.textContent = `${b.event.icon} ${b.event.name} · ${b.event.left}`; ev.title = b.event.desc; } else ev.classList.add('hidden');
  $('#battle').className = b.event ? 'ev-' + b.event.id : '';
  const opEl = $('#fOp'); $('.tell', opEl)?.remove();
  if (b.tell && b.phase === 'choose' && !b.pending_me) opEl.insertAdjacentHTML('beforeend', `<div class="tell">${esc(active(b, 1 - b.me).name.split(' ')[0])} ${esc(b.tell)}</div>`);
  const pending = b.pending_me && b.phase === 'choose';
  const hint = b.phase === 'over' ? '' : pending ? (b.mode === 'pve' ? '' : b.pending_opp ? 'Соперник готов…' : 'Ждём соперника…') : b.legal?.wait ? 'Ты оглушён!' : b.pending_opp ? 'Соперник уже выбрал!' : 'Выбери действие';
  $('#mid').innerHTML = `<div style="text-align:center"><div class="vs">VS</div><div class="hint">${hint}</div></div>`;
  $('#blog').innerHTML = (b.last?.log || []).slice(-2).map(esc).join('<br>');
  paintActions(b);
  tickTimer();
}
const active = (b, i) => b.sides[i].team[b.sides[i].active];
function paintActions(b) {
  const box = $('#bacts'); if (!box) return;
  const legal = b.legal || {}, f = active(b, b.me), can = b.phase === 'choose' && !b.pending_me;
  if (legal.wait) {
    box.innerHTML = `<button class="act wait" data-act="wait" ${can ? '' : 'disabled'}><div class="ic">💫</div><b>ОГЛУШЁН — ПРОПУСТИТЬ ХОД</b></button>`;
  } else {
    const nf = f.form < f.max_form ? f.forms[f.form + 1] : null;
    const btn = (k, extra = '', sub) => `<button class="act ${k} ${extra}" data-act="${k}" ${can && legal[k] ? '' : 'disabled'}><div class="ic">${ACT[k].ic}</div><b>${ACT[k].n}</b><span>${esc(sub ?? ACT[k].sub)}</span></button>`;
    box.innerHTML = btn('strike') + btn('guard') + btn('charge') + btn('blast') +
      `<button class="act ult wide ${can && legal.ult ? 'ready' : ''}" data-act="ult" ${can && legal.ult ? '' : 'disabled'}><div class="ic">🌠</div><b>${esc(f.ult.name)}</b><span>${S.content.costs.ult} ки · ${esc(f.ult.desc)}</span></button>` +
      btn('transform', '', nf ? `${nf.cost} ки` : 'макс.') + btn('swap');
  }
  $$('[data-act]', box).forEach(x => x.onclick = () => chooseAction(x.dataset.act));
}
function battleMenu() {
  const b = S.battle;
  modal(`<div class="ttl">Меню боя</div>
    <div class="setrow">🔊 Звук <button class="tog ${SFX.on ? 'on' : ''}" id="tSnd"></button></div>
    <div class="setrow">📖 Правила <button class="btn sm paper" id="mTut"><span>Открыть</span></button></div>
    <button class="btn block paper" id="mFF" style="margin-top:14px" ${b?.phase === 'over' ? 'disabled' : ''}><span>🏳 Сдаться</span></button>`, m => {
    $('#tSnd', m).onclick = e => e.currentTarget.classList.toggle('on', SFX.toggle());
    $('#mTut', m).onclick = () => tutorial(0);
    $('#mFF', m).onclick = async () => {
      if (!(await confirmBox('Сдаться? Засчитается поражение.'))) return;
      closeModal();
      try { await handleState(await api('battle/surrender', { id: b.id })); } catch (e) { toast(e.message); }
    };
  });
}
function confirmBox(text) {
  return new Promise(res => { if (tg?.showConfirm && tg.platform !== 'unknown') { try { return tg.showConfirm(text, ok => res(ok)); } catch (e) {} } res(confirm(text)); });
}
async function chooseAction(type) {
  const b = S.battle; if (S.busy || !b) return;
  const action = { type };
  if (type === 'swap') { const to = await pickBench(b.sides[b.me]); if (to === null) return; action.to = to; }
  haptic('heavy'); SFX.play('tap');
  $$('#bacts .act').forEach(x => { x.disabled = true; if (x.dataset.act === type) x.classList.add('chosen'); });
  $('.tell', $('#fOp'))?.remove();
  const h = $('#mid .hint'); if (h) h.textContent = b.mode === 'pve' ? '' : 'Ждём соперника…';
  try { await handleState(await api('battle/act', { id: b.id, action })); } catch (e) { toast(e.message); paintAll(S.battle); }
}
function pickBench(s) {
  return new Promise(res => {
    const opts = s.team.map((f, k) => ({ f, k })).filter(({ f, k }) => !f.ko && k !== s.active);
    modal(`<div class="ttl">Кого выпустить?</div><div class="grid3">${opts.map(({ f, k }) => `<div data-k="${k}">${cardHTML(f.cid, { data: f, form: f.form, level: f.level, maxForm: f.max_form, fighter: f })}<div style="text-align:center;font-weight:800;font-size:12px;margin-top:4px">♥ ${f.hp}/${f.max_hp}</div></div>`).join('')}</div>`, m => {
      $$('[data-k]', m).forEach(x => x.onclick = () => { closeModal(); res(+x.dataset.k); });
      const orig = m.onclick; m.onclick = e => { orig(e); if ($('#modal').classList.contains('hidden')) res(null); };
    });
  });
}

/* ── эффекты экрана ── */
function stamp(text, cls = '', host) {
  host = host || $('#mid'); if (!host) return;
  host.querySelectorAll(':scope > .stamp').forEach(x => x.remove());
  const d = document.createElement('div'); d.className = 'stamp ' + cls; d.textContent = text; host.appendChild(d);
  setTimeout(() => d.remove(), 1100);
}
function floatNum(el, text, cls = '') {
  const c = FX.center(el), d = document.createElement('div');
  d.className = 'dmgf ' + cls; d.textContent = text;
  d.style.left = c.x + (Math.random() * 40 - 20) + 'px'; d.style.top = c.y - c.h * .1 + (Math.random() * 20 - 10) + 'px';
  document.body.appendChild(d); setTimeout(() => d.remove(), 1150);
}
function shake(big) { const bt = $('#battle'); const k = big ? 'shake-big' : 'shake'; bt.classList.remove('shake', 'shake-big'); void bt.offsetWidth; bt.classList.add(k); setTimeout(() => bt.classList.remove(k), 520); }
function impactFrame() { const bt = $('#battle'); bt.classList.add('impact'); setTimeout(() => bt.classList.remove('impact'), 70); }
function showQuote(el, text) {
  if (!el) return; $('.quote', el)?.remove();
  const q = document.createElement('div'); q.className = 'quote'; q.textContent = text; el.appendChild(q); setTimeout(() => q.remove(), 1700);
}
async function cutIn(f, name, gold) {
  const w = document.createElement('div');
  w.className = 'cutin' + (gold ? ' gold' : ''); w.style.setProperty('--c', gold ? '#ffc83a' : f.color);
  w.innerHTML = `<div class="bg"></div><div class="band"></div><div class="who">${cardHTML(f.cid, { data: f, form: f.form, level: f.level, fighter: f })}</div>
    <div class="mv"><small>${gold ? 'ЯРОСТЬ 100' : esc(f.name.toUpperCase())}</small><b>${esc(name)}</b></div><div class="kj">${gold ? '覚醒' : '必殺'}</div>`;
  document.body.appendChild(w);
  SFX.play('cutin'); haptic('heavy');
  setTimeout(() => { const c = { x: innerWidth / 2, y: innerHeight / 2 }; FX.sparks(c.x, c.y, gold ? '#ffc83a' : f.color, 40, 14); }, 200);
  await sleep(1150); w.classList.add('out'); await sleep(200); w.remove();
}
async function banner(e) {
  const d = document.createElement('div'); d.className = 'banner';
  d.innerHTML = `<b>${e.icon} ${esc(e.name)}</b><span>${esc(e.desc)} · 2 хода</span>`;
  document.body.appendChild(d); SFX.play('event'); setTimeout(() => d.remove(), 1850); await sleep(1300);
}
async function reveal(acts, me) {
  const mid = $('#mid'); if (!mid || !acts[0]) return;
  const a = ACT[acts[me]] || ACT.guard, o = ACT[acts[1 - me]] || ACT.guard;
  const r = document.createElement('div'); r.className = 'revealp';
  r.innerHTML = `<div class="p me"><div class="kj">${a.kj}</div><div class="w">${a.n}<small>ТЫ</small></div></div>
    <div class="p op"><div class="w">${o.n}<small>СОПЕРНИК</small></div><div class="kj">${o.kj}</div></div>`;
  mid.appendChild(r); SFX.play('reveal'); haptic('heavy');
  const c = FX.center(mid); setTimeout(() => FX.sparks(c.x, c.y, '#ffffff', 22, 8), 250);
  await sleep(780); r.classList.add('out'); await sleep(200); r.remove();
}
async function intro(b) {
  const me = b.me, w = document.createElement('div'); w.className = 'intro';
  const row = i => b.sides[i].team.map(f => cardHTML(f.cid, { data: f, form: f.form, level: f.level, fighter: f })).join('');
  w.innerHTML = `<div class="side op">${row(1 - me)}</div><div class="vsx">VS</div><div class="side me">${row(me)}</div>`;
  document.body.appendChild(w); SFX.play('reveal');
  await sleep(1400); w.classList.add('out'); stamp('БОЙ!', 'red'); SFX.play('boom'); shake(true); await sleep(300); w.remove();
  showQuote($('#fOp'), active(b, 1 - me).quotes?.start); await sleep(500); showQuote($('#fMe'), active(b, me).quotes?.start);
  if (!LS.get('tut', 0)) setTimeout(() => tutorial(0), 600);
}

/* ── проигрывание хода ── */
async function animateTurn(prev, b) {
  if (!prev || !$('#fMe')) return;
  const me = b.me, D = JSON.parse(JSON.stringify(prev.sides)), ev = b.last.events;
  const disp = { me, sides: D };
  S.beamed = false;
  const clashTurn = S.clashShown === b.last.turn;
  if (!clashTurn) await reveal(b.last.acts || [], me);
  const cardOf = i => $('.f-card', sideEl(disp, i));
  const fa = i => D[i].team[D[i].active];
  const paint = i => paintFighter(disp, i, D[i]);
  for (const e of ev) {
    switch (e.t) {
      case 'quote': showQuote(sideEl(disp, e.side), e.text); await sleep(200); break;
      case 'stunned': stamp('💫 ОГЛУШЁН', 'white sm', cardOf(e.side)); await sleep(500); break;
      case 'swap': {
        const c = cardOf(e.side); SFX.play('swap'); c.classList.add('swapout'); await sleep(260);
        D[e.side].active = e.to; paint(e.side); c.classList.remove('swapout'); await sleep(320); break;
      }
      case 'charge': D[e.side].ki = Math.min(10, D[e.side].ki + e.gain); FX.rise(cardOf(e.side), fa(e.side).color); SFX.play('charge'); paint(e.side); await sleep(520); break;
      case 'transform': {
        const c = cardOf(e.side), of = fa(e.side), nf = JSON.parse(JSON.stringify(b.sides[e.side].team[D[e.side].active]));
        SFX.play('transform'); FX.rise(c, of.color, 70); c.classList.add('tf'); haptic('heavy'); await sleep(450);
        nf.hp = Math.min(nf.max_hp, Math.round(of.hp / of.max_hp * nf.max_hp + nf.max_hp * .1)); nf.ko = false; nf.st = of.st;
        D[e.side].ki = Math.max(0, D[e.side].ki - nf.forms[nf.form].cost);
        D[e.side].team[D[e.side].active] = nf; paint(e.side);
        const cc = FX.center(c); FX.burst(cc.x, cc.y, nf.color, 1.5); stamp(e.name.toUpperCase() + '!', '', $('#mid')); shake();
        await sleep(650); c.classList.remove('tf'); break;
      }
      case 'ult': if (clashTurn) break; D[e.side].ki = Math.max(0, D[e.side].ki - S.content.costs.ult); paint(e.side); await cutIn(fa(e.side), e.name); break;
      case 'guard': { const c = cardOf(e.side), cc = FX.center(c); FX.ring(cc.x, cc.y, '#66ccff', 90); SFX.play('block'); stamp('БЛОК!', 'blue'); await sleep(420); break; }
      case 'guardbreak': { const cc = FX.center(cardOf(e.side)); FX.burst(cc.x, cc.y, '#66ccff', .8); stamp('БЛОК ПРОБИТ!', 'red sm'); await sleep(380); break; }
      case 'overpower': stamp('ЗАЛП ПОДАВЛЕН!', 'sm'); await sleep(380); break;
      case 'standoff': stamp('…ПРОТИВОСТОЯНИЕ…', 'white sm'); SFX.play('charge'); await sleep(650); break;
      case 'read':
        D[e.side].combo = e.combo; D[1 - e.side].combo = 0; paint(0); paint(1);
        stamp(e.side === me ? 'ПРОЧТЕНО!' : 'ТЕБЯ ПРОЧЛИ!', e.side === me ? '' : 'red'); SFX.play(e.side === me ? 'read' : 'bad'); notify(e.side === me ? 'success' : 'warning');
        await sleep(600); break;
      case 'hit': await playHit(e, disp, b); break;
      case 'dodge': { const c = cardOf(e.side); c.classList.add('dodge'); SFX.play('dodge'); floatNum(c, 'МИМО!', 'info'); await sleep(380); c.classList.remove('dodge'); await sleep(150); break; }
      case 'heal': {
        const t = D[e.side].team[e.idx]; if (!t) break;
        t.hp = Math.min(t.max_hp, t.hp + e.amount);
        if (e.idx === D[e.side].active) { FX.heal(cardOf(e.side)); floatNum(cardOf(e.side), '+' + fmt(e.amount), 'heal'); SFX.play('heal'); }
        paint(e.side); await sleep(260); break;
      }
      case 'status': {
        const f = fa(e.side), fin = b.sides[e.side].team[D[e.side].active];
        f.st = f.st || {};
        if (e.s === 'shield') { f.st.shield = fin?.st?.shield || Math.round(f.max_hp * .35); f.st.shield_t = 2; } else f.st[e.s] = fin?.st?.[e.s] || 1;
        paint(e.side); const c = cardOf(e.side);
        if (e.s === 'burn') FX.flames(c); else { const cc = FX.center(c); FX.ring(cc.x, cc.y, e.s === 'freeze' ? '#9ef' : '#fff', 80); }
        stamp(ST_RU[e.s] || '!', 'sm', $('#mid')); SFX.play('block'); await sleep(450); break;
      }
      case 'drain': D[e.side].ki = Math.max(0, D[e.side].ki - e.amount); floatNum(cardOf(e.side), `−${e.amount} ки`, 'info'); paint(e.side); await sleep(300); break;
      case 'ko': {
        const c = cardOf(e.side), f = fa(e.side); f.hp = 0; paint(e.side);
        c.classList.add('koanim'); SFX.play('ko'); notify('error'); shake(true);
        const cc = FX.center(c); FX.burst(cc.x, cc.y, '#ff3a3a', 1.3); stamp('K.O.', 'red');
        await sleep(950); f.ko = true; c.classList.remove('koanim'); paint(e.side); break;
      }
      case 'awaken': {
        D[e.side].limit = 0; await cutIn(fa(e.side), 'ПРОБУЖДЕНИЕ', true);
        fa(e.side).st = Object.assign(fa(e.side).st || {}, { awake: 3 }); paint(e.side); SFX.play('awaken');
        FX.rise(cardOf(e.side), '#ffc83a', 60); await sleep(400); break;
      }
      case 'event': $('#battle').className = 'ev-' + e.id; await banner(e); break;
      case 'clash': stamp(e.winner === me ? 'ПРОДАВИЛ!' : 'ЛУЧ ПРОРВАН!', e.winner === me ? '' : 'red'); await sleep(450); break;
      case 'surrender': stamp('СДАЧА', 'white'); await sleep(600); break;
    }
  }
  await sleep(250);
}
async function playHit(e, disp, b) {
  const me = disp.me, D = disp.sides;
  const src = $('.f-card', sideEl(disp, e.from)), dst = $('.f-card', sideEl(disp, e.to));
  const a = FX.center(src), t = FX.center(dst), att = D[e.from].team[D[e.from].active], color = att.color;
  const big = e.kind === 'ult' || e.kind === 'clash';
  if (e.kind === 'strike' || e.kind === 'counter') {
    src.classList.add(e.from === me ? 'lunge-up' : 'lunge-down'); SFX.play('whoosh');
    if (e.kind === 'counter') stamp('КОНТРУДАР!', 'blue sm');
    await sleep(170);
  } else if (e.kind === 'blast') { SFX.play('blast'); await FX.orb(a, t, color, 380, 18); }
  else if (e.kind === 'ult') { if (!S.beamed) { SFX.play('ult'); S.beamed = true; await FX.beam(a, t, color, 36, 850); } else await sleep(110); }
  else if (e.kind === 'clash') { SFX.play('ult'); await FX.beam(a, t, color, 48, 950); }
  else if (e.kind === 'burn') FX.flames(dst);
  const tgt = D[e.to].team[D[e.to].active];
  if (e.absorbed) { tgt.st = tgt.st || {}; tgt.st.shield = Math.max(0, (tgt.st.shield || 0) - e.absorbed); if (!tgt.st.shield) delete tgt.st.shield; floatNum(dst, '🛡−' + fmt(e.absorbed), 'info'); }
  tgt.hp = Math.max(0, tgt.hp - e.amount);
  if (e.kind !== 'burn') { FX.burst(t.x, t.y, color, big ? 1.7 : e.crit ? 1.3 : 1); impactFrame(); }
  dst.classList.add('hurt'); shake(big || e.crit);
  if (e.amount) floatNum(dst, fmt(e.amount), e.crit ? 'crit' : e.kind === 'burn' ? 'burn' : '');
  SFX.play(e.crit ? 'crit' : big ? 'boom' : 'hit'); haptic(big ? 'heavy' : 'medium');
  paintFighter(disp, e.to, D[e.to]);
  await sleep(big ? 240 : 190);
  src.classList.remove('lunge-up', 'lunge-down'); dst.classList.remove('hurt');
  await sleep(140);
}

/* ── клэш лучей ── */
async function runClash(b) {
  S.busy = true; S.clashShown = b.clash_info.turn;
  const me = b.me, info = b.clash_info, mega = info.mega;
  await reveal(mega ? ['ult', 'ult'] : ['blast', 'blast'], me);
  const w = document.createElement('div'); w.className = 'clash' + (mega ? ' mega' : '');
  w.style.setProperty('--cl', info.colors[me]); w.style.setProperty('--cr', info.colors[1 - me]);
  w.innerHTML = `<div class="title">${mega ? 'МЕГА-КЛЭШ!' : 'КЛЭШ ЛУЧЕЙ!'}</div>
    <div class="names"><span>${esc(info.names[me])}</span><span>${esc(info.names[1 - me])}</span></div>
    <div class="beamwrap"><div class="beam l" style="width:50%"></div><div class="beam r" style="width:50%"></div><div class="beam-core" style="left:50%"></div></div>
    <div class="count" id="ccount">Приготовься…</div><button class="mash" id="mash">ЖМИ!</button><div class="tbar"><i id="ctb"></i></div>`;
  document.body.appendChild(w); SFX.play('ult'); haptic('heavy');
  await sleep(900);
  const DUR = mega ? 4000 : 3000, t0 = performance.now(), surgeAt = DUR * (0.35 + Math.random() * 0.35);
  let taps = 0, running = true, lastSfx = 0;
  const L = $('.beam.l', w), R = $('.beam.r', w), core = $('.beam-core', w), mash = $('#mash', w), cnt = $('#ccount', w);
  const inSurge = el => el >= surgeAt && el <= surgeAt + 480;
  mash.addEventListener('pointerdown', ev => {
    ev.preventDefault(); if (!running) return;
    const el = performance.now() - t0, k = inSurge(el) ? 2 : 1; taps += k; haptic('light');
    cnt.textContent = `${taps} ${k > 1 ? '· РЫВОК x2!' : ''}`;
    const c = FX.center(core); FX.sparks(c.x, c.y, k > 1 ? '#ffc83a' : info.colors[me], k > 1 ? 10 : 4, 8);
  });
  await new Promise(res => {
    const step = now => {
      const el = now - t0, expected = (el / DUR) * (mega ? 30 : 22) + 1;
      const pos = clamp(50 + (taps - expected) * 2.2, 12, 88);
      L.style.width = pos + '%'; R.style.width = (100 - pos) + '%'; core.style.left = pos + '%';
      $('#ctb', w).style.width = Math.max(0, 100 - el / DUR * 100) + '%';
      mash.classList.toggle('surge', inSurge(el)); if (inSurge(el) && el - surgeAt < 40) SFX.play('surge');
      if (now - lastSfx > 110) { SFX.play('clash'); lastSfx = now; }
      if (el >= DUR) return res();
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  running = false; mash.classList.remove('surge');
  cnt.textContent = `${taps} нажатий · ждём соперника…`;
  try {
    let nb = await api('battle/clash', { id: b.id, taps });
    while (nb.phase === 'clash') { await sleep(1000); nb = await api('battle/state', { id: b.id }); }
    const res = nb.last?.events?.find(e => e.t === 'clash'), win = res?.winner === me;
    L.style.width = win ? '100%' : '0%'; R.style.width = win ? '0%' : '100%'; core.style.left = win ? '100%' : '0%';
    $('.title', w).textContent = win ? 'ТЫ ПРОДАВИЛ!' : 'ЛУЧ ПРОРВАН!';
    if (res) cnt.textContent = `${res.taps[me]} против ${res.taps[1 - me]}`;
    SFX.play(win ? 'boom' : 'bad'); notify(win ? 'success' : 'error');
    await sleep(1100); w.remove(); S.busy = false;
    await handleState(nb);
  } catch (e) { w.remove(); S.busy = false; toast(e.message); }
}

/* ── итог ── */
async function showResult(b) {
  clearInterval(S.poll); clearInterval(S.tick);
  if ($('.result')) return;
  const r = b.rewards || {}, win = b.winner === b.me, draw = b.winner === null, st = b.sides[b.me].stats || {};
  await sleep(350);
  const el = document.createElement('div'); el.className = 'result ' + (win ? 'win' : 'lose');
  let extra = '';
  if (r.unlock) extra += `<div style="width:130px">${cardHTML(r.unlock[0], { form: r.unlock[1] })}<div style="font-weight:800;margin-top:6px">Новая форма!</div></div>`;
  if (r.card) extra += `<div style="width:130px">${cardHTML(r.card, { form: 0 })}<div style="font-weight:800;margin-top:6px">Новая карта!</div></div>`;
  const all = allStages(), idx = all.findIndex(x => x.id === b.stage), next = b.mode === 'pve' && win ? all[idx + 1] : null;
  el.innerHTML = `<h2>${draw ? 'НИЧЬЯ' : win ? 'ПОБЕДА' : 'ПОРАЖЕНИЕ'}</h2>
    <div class="rstats"><div><b>${fmt(st.dmg || 0)}</b><span>урон</span></div><div><b>${st.reads || 0}</b><span>прочтений</span></div><div><b>x${st.max_combo || 0}</b><span>макс. комбо</span></div>
      <div><b>${st.crits || 0}</b><span>критов</span></div><div><b>${st.ults || 0}</b><span>ульт</span></div><div><b>${st.clash_wins || 0}</b><span>клэшей</span></div></div>
    <div class="rw">${r.rating !== undefined ? `<div>🏆 ${r.rating > 0 ? '+' : ''}${r.rating}</div>` : ''}${r.crystals ? `<div>💎 +${r.crystals}</div>` : ''}${r.zeni ? `<div>🪙 +${r.zeni}</div>` : ''}</div>
    ${extra ? `<div class="row" style="justify-content:center;gap:14px">${extra}</div>` : ''}
    <div class="btns">${next ? `<button class="btn gold shine" id="rnext"><span>▶ ${esc(next.id)}</span></button>` : ''}
      ${b.mode === 'pve' && !win ? '<button class="btn" id="rretry"><span>↻ Ещё раз</span></button>' : ''}
      <button class="btn paper" id="rdone"><span>Дальше</span></button></div>`;
  document.body.appendChild(el);
  SFX.play(win ? 'win' : 'lose'); notify(win ? 'success' : 'error');
  if (win) { const c = { x: innerWidth / 2, y: innerHeight * .2 }; FX.burst(c.x, c.y, '#ffc83a', 2); setTimeout(() => FX.burst(c.x - 90, c.y + 40, '#ff4d1f', 1.2), 250); setTimeout(() => FX.burst(c.x + 90, c.y + 40, '#3fe0ff', 1.2), 450); }
  const leave = async then => {
    el.remove(); stopBattle();
    try { setProfile(await api('me')); } catch (e) {}
    if (then) then(); else render();
  };
  $('#rdone', el).onclick = () => leave();
  const rn = $('#rnext', el); if (rn) rn.onclick = () => leave(() => { go('story'); stageModal(next.id); });
  const rr = $('#rretry', el); if (rr) rr.onclick = () => leave(() => startStage(b.stage));
}

/* ═════════════ старт ═════════════ */
(async function boot() {
  FX.init();
  const msg = $('#spmsg');
  const fail = e => {
    const noApi = !API && /github\.io$/.test(location.hostname);
    msg.innerHTML = e.status === 401 ? 'Открой игру через кнопку в Telegram-боте'
      : noApi ? 'Не указан адрес API.<br><small>Впиши его в config.js → API_URL</small>'
      : `${esc(e.message)}<br><small>API: ${esc(API || location.origin)}</small>`;
    $('.sp-bar').style.display = 'none';
  };
  try {
    const [p] = await Promise.all([api('me'), sleep(900)]);
    S.content = p.content; setProfile(p);
    $$('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === 'home'));
    render();
    $('#splash').classList.add('out'); setTimeout(() => $('#splash')?.remove(), 600);
    if (p.battle) openBattle(p.battle);
    else if (!LS.get('tut', 0)) setTimeout(() => tutorial(0), 700);
  } catch (e) { fail(e); }
})();
