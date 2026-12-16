// Интерфейс Кубокрафта: меню, инвентарь и крафт, сундук, чат с голосом, мини-карта, полоски здоровья.
import { G, DAY_LEN } from './g.js?v=0.4.0';
import { BLOCKS, BY_KEY, ITEMS, CATS, COLORS, ARMOR_PARTS } from './blocks.js?v=0.4.0';
import { RECIPES, TAGS } from './recipes.js?v=0.4.0';
import { INV } from './player.js?v=0.4.0';
import { isTouch } from './input.js?v=0.4.0';
import { saveSettings } from './storage.js?v=0.4.0';
import { VERSION } from './version.js?v=0.4.0';
import { ServerList } from './net.js?v=0.4.0';
import { BIOMES } from './worldgen.js?v=0.4.0';
import { structName } from './structures.js?v=0.4.0';
import { lvl, hasEnch, describe, allBooks, tableOptions, countShelves, enchantable, anvilCombine, grind, enchLabel, enchFor, enchOnly } from './enchant.js?v=0.4.0';
import { fxName, FX } from './effects.js?v=0.4.0';

const $ = (s, el = document) => el.querySelector(s);
function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'html') e.innerHTML = v;
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}
const ICON = (name) => h('i', { class: 'ic ic-' + name });

// на телефоне — во весь экран и боком (браузер разрешает только после нажатия)
function landscape() {
  if (!isTouch || document.fullscreenElement) return;
  const el = document.documentElement;
  const go = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : null;
  Promise.resolve(go).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => {});
}

// ---------- логотип из настоящих кубиков: каждая буква — блоки из игры ----------
const FONT = {
  К: ['X...X', 'X..X.', 'X.X..', 'XX...', 'X.X..', 'X..X.', 'X...X'],
  У: ['X...X', 'X...X', 'X...X', '.XXXX', '....X', '...X.', 'XXX..'],
  Б: ['XXXXX', 'X....', 'X....', 'XXXX.', 'X...X', 'X...X', 'XXXX.'],
  О: ['.XXX.', 'X...X', 'X...X', 'X...X', 'X...X', 'X...X', '.XXX.'],
  Р: ['XXXX.', 'X...X', 'X...X', 'XXXX.', 'X....', 'X....', 'X....'],
  А: ['.XXX.', 'X...X', 'X...X', 'XXXXX', 'X...X', 'X...X', 'X...X'],
  Ф: ['..X..', '.XXX.', 'X.X.X', 'X.X.X', '.XXX.', '..X..', '..X..'],
  Т: ['XXXXX', '..X..', '..X..', '..X..', '..X..', '..X..', '..X..'],
};
const LOGO_BLOCKS = ['stone', 'cobble', 'copper_block', 'gold_block', 'diamond_block', 'emerald_block', 'lapis_block', 'iron_block', 'oak_planks'];
function cubeLogo(text) {
  const S = 16, D = 9;                       // размер кубика и глубина
  const cells = [];
  let col = 0;
  [...text].forEach((ch, li) => {
    const g = FONT[ch] || FONT.О;
    g.forEach((row, r) => [...row].forEach((c, x) => { if (c === 'X') cells.push({ c: col + x, r, li }); }));
    col += 6;
  });
  const W = (col - 1) * S + D + 8, H = 7 * S + D + 8;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H; cv.className = 'logo-cubes';
  const ctx = cv.getContext('2d');
  const has = new Set(cells.map((k) => k.c + ',' + k.r));
  const names = [...new Set([...LOGO_BLOCKS, 'grass_top', 'grass_side'])];
  const imgs = {};
  let left = names.length;
  const draw = () => {
    ctx.imageSmoothingEnabled = false;
    const X = (k) => 4 + k.c * S, Y = (k) => 4 + D + k.r * S;
    const tex = (k, face) => {
      const top = !has.has(k.c + ',' + (k.r - 1));
      if (top && k.li % 3 === 0) return imgs[face === 'top' ? 'grass_top' : face === 'front' ? 'grass_side' : 'grass_side'];   // у части букв сверху трава
      return imgs[LOGO_BLOCKS[k.li % LOGO_BLOCKS.length]];
    };
    const face = (img, a, b, c, d, e, f, shade) => {
      ctx.save(); ctx.setTransform(a / 16, b / 16, c / 16, d / 16, e, f);
      ctx.drawImage(img, 0, 0, 16, 16);
      ctx.fillStyle = shade; ctx.fillRect(0, 0, 16, 16);
      ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 1.2; ctx.strokeRect(0, 0, 16, 16);
      ctx.restore();
    };
    // сначала дальние грани (верх и бок), потом передние — так кубики не налезают
    const order = [...cells].sort((a, b) => a.r - b.r || b.c - a.c);
    for (const k of order) {
      const x = X(k), y = Y(k);
      if (!has.has(k.c + 1 + ',' + k.r)) face(tex(k, 'side'), D, -D, 0, S, x + S, y, 'rgba(0,0,0,.42)');
      if (!has.has(k.c + ',' + (k.r - 1))) face(tex(k, 'top'), S, 0, D, -D, x, y, 'rgba(255,255,255,.18)');
    }
    for (const k of cells) face(tex(k, 'front'), S, 0, 0, S, X(k), Y(k), 'rgba(0,0,0,0)');
  };
  for (const n of names) { const im = new Image(); im.onload = im.onerror = () => { if (--left === 0) draw(); }; im.src = 'textures/blocks/' + n + '.png'; imgs[n] = im; }
  return cv;
}
export const DIFF_NAME = { easy: 'Лёгкая', normal: 'Обычная', hard: 'Сложная' };

export class UI {
  constructor() {
    this.root = $('#screens');
    this.hud = $('#hud');
    this.screen = null;
    this.cursor = null;      // предмет «в руке» в инвентаре
    this.cursorEl = h('div', { class: 'cursor-item' });
    document.body.append(this.cursorEl);
    addEventListener('pointermove', (e) => { this.cursorEl.style.left = e.clientX + 'px'; this.cursorEl.style.top = e.clientY + 'px'; });
    this.chatLines = [];
    this.buildHud();
    this.socialBadge();
  }

  anyOpen() { return !!this.screen; }

  // ---------- HUD ----------
  buildHud() {
    const hud = this.hud;
    hud.innerHTML = '';
    this.mapCanvas = h('canvas', { width: 128, height: 128 });
    this.mapInfo = h('div', { class: 'map-info' });
    this.minimap = h('div', { class: 'minimap' }, this.mapCanvas, h('div', { class: 'map-arrow' }), this.mapInfo);
    this.voiceBtn = h('button', { class: 'tb voice off', title: 'Голос', onclick: () => G.net && G.net.toggleVoice() }, h('span', { class: 'mic' }), h('span', { class: 'mark' }));
    this.voiceBtn.style.display = 'none';
    this.topbar = h('div', { class: 'topbar' },
      h('button', { class: 'tb', title: 'Чат (T)', onclick: () => this.openChat() }, ICON('chat'), h('span', {}, 'Чат')),
      this.voiceBtn,
      h('button', { class: 'tb', title: 'Пауза (Esc)', onclick: () => this.openPause() }, ICON('pause')),
    );
    this.hotbar = h('div', { class: 'hotbar' });
    for (let i = 0; i < 9; i++) {
      this.hotbar.append(h('div', { class: 'hs', onclick: () => { G.player.sel = i; this.refresh(); } }, h('img'), h('b'), h('u')));
    }
    if (isTouch) this.hotbar.append(h('div', { class: 'hs more', onclick: () => this.openInventory() }, ICON('bag')));
    this.bars = h('div', { class: 'bars' },
      h('div', { class: 'row hp' }), h('div', { class: 'row food' }), h('div', { class: 'row armor' }), h('div', { class: 'row air' }),
    );
    this.xpbar = h('div', { class: 'xpbar' }, h('i'), h('b'));
    this.itemName = h('div', { class: 'item-name' });
    this.toasts = h('div', { class: 'toasts' });
    this.chatlog = h('div', { class: 'chatlog' });
    this.debug = h('div', { class: 'debug' });
    this.hurtEl = h('div', { class: 'hurt' });
    this.portalEl = h('div', { class: 'portal-glow' });
    this.cross = h('div', { class: 'cross' });
    this.fxEl = h('div', { class: 'fxlist' });
    this.bossEl = h('div', { class: 'bossbar', style: 'display:none' }, h('b'), h('div', { class: 'bb' }, h('i')));
    hud.append(this.fxEl, this.bossEl);
    hud.append(this.hurtEl, this.portalEl, this.minimap, this.topbar, this.cross, this.chatlog, this.toasts, this.itemName,
      h('div', { class: 'bottom' }, this.bars, this.xpbar, this.hotbar), this.debug);
  }

  refresh() {
    const p = G.player;
    if (!p) return;
    [...this.hotbar.children].slice(0, 9).forEach((el, i) => {
      const s = p.inv[i];
      el.classList.toggle('sel', i === p.sel);
      this.fillSlot(el, s);
    });
    const surv = !p.creative && !p.spectator;
    this.bars.classList.toggle('hc', !!(G.meta && G.meta.hardcore));
    this.hotbar.style.visibility = p.spectator ? 'hidden' : '';
    this.bars.style.visibility = surv ? 'visible' : 'hidden';
    this.xpbar.style.visibility = surv ? 'visible' : 'hidden';
    const icons = (el, n, cls, max = 10, show = true) => {
      el.style.display = show ? '' : 'none';
      el.innerHTML = '';
      for (let i = 0; i < max; i++) {
        const v = n - i * 2;
        el.append(h('i', { class: cls + (v >= 2 ? ' full' : v === 1 ? ' half' : '') }));
      }
    };
    const [hp, food, armor, air] = this.bars.children;
    icons(hp, Math.ceil(p.hp), 'heart');
    icons(food, p.food, 'apple');
    icons(armor, p.armorPoints, 'shield', 10, p.armorPoints > 0);
    icons(air, p.air * 2, 'bubble', 10, p.air < 10);
    hp.classList.toggle('low', p.hp <= 6);
    const need = 7 + p.level * 2;
    this.xpbar.children[0].style.width = (p.xp / need * 100) + '%';
    this.xpbar.children[1].textContent = p.level > 0 ? p.level : '';
    if (this.screen && this.screen.refresh) this.screen.refresh();
    const it = p.heldItem;
    if (it !== this._lastHeld) {
      this._lastHeld = it;
      this.itemName.textContent = it ? this.itemTitle(p.held) + (hasEnch(p.held) ? ' ✦' : '') : '';
      this.itemName.classList.remove('show'); void this.itemName.offsetWidth; if (it) this.itemName.classList.add('show');
    }
  }

  fillSlot(el, s) {
    const img = el.querySelector('img'), b = el.querySelector('b'), u = el.querySelector('u');
    el._s = s;
    el.classList.toggle('ench', hasEnch(s));
    if (!s || !ITEMS[s.k]) { img.removeAttribute('src'); img.style.visibility = 'hidden'; b.textContent = ''; if (u) u.style.display = 'none'; return; }
    img.src = G.atlas.icon(s.k, s.c);
    img.style.visibility = 'visible';
    b.textContent = s.n > 1 ? s.n : '';
    const it = ITEMS[s.k];
    if (u) {
      if (it.dur && s.d) { u.style.display = 'block'; const f = 1 - s.d / it.dur; u.style.width = (f * 80) + '%'; u.style.background = f > 0.5 ? '#5f5' : f > 0.2 ? '#fd4' : '#f55'; }
      else u.style.display = 'none';
    }
  }

  // подсказка над вещью: название и чары
  itemTitle(s) { const it = ITEMS[s.k]; return s.nm ? `${s.nm} (${it.name})` : it.name; }
  tipOn(el, get) {
    el.addEventListener('pointerenter', () => this.showTip(get(), el));
    el.addEventListener('pointerleave', () => this.showTip(null));
    // нажал на вещь — над ней на пару секунд появляется название (и на телефоне тоже)
    el.addEventListener('pointerdown', () => { const s = get(); if (s) this.flashTip(s, el); });
  }
  flashTip(s, el) {
    this.showTip(s, el, true);
    this.tipHold = performance.now() + 1800;
    clearTimeout(this.tipT);
    this.tipT = setTimeout(() => { this.tipHold = 0; this.showTip(null); }, 1800);
  }
  showTip(s, el, force) {
    if (!this.tipEl) { this.tipEl = h('div', { class: 'tip' }); document.body.append(this.tipEl); }
    const t = this.tipEl;
    if (!s && force === undefined && performance.now() < (this.tipHold || 0)) return;
    if (force === false) this.tipHold = 0;
    if (!s || !ITEMS[s.k] || (isTouch && !force)) { t.style.display = 'none'; return; }
    t.innerHTML = '';
    t.append(h('b', { class: hasEnch(s) ? 'en' : '' }, this.itemTitle(s)));
    const ids = s.e ? Object.keys(s.e) : [];
    describe(s).forEach((d, i) => {
      const id = ids[i];
      t.append(h('div', { class: d.startsWith('Проклятие') ? 'curse' : '' }, d));
      // на книге видно, для чего этот чар
      if (s.k === 'ench_book' && id) t.append(h('small', { class: enchOnly(id) ? 'only' : 'for' }, (enchOnly(id) ? 'только для: ' : 'для: ') + enchFor(id)));
    });
    const it = ITEMS[s.k];
    // зелья: что они делают
    if (it.fx) {
      if (!it.fx.length) t.append(h('small', {}, 'Без эффекта'));
      for (const [e, l, sec] of it.fx) t.append(h('div', { class: FX[e] && e === 'harm' || e === 'poison' || e === 'slow' || e === 'weak' ? 'curse' : 'fxl' }, fxName(e, l) + (sec ? ` (${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')})` : '')));
    }
    if (it.dur) t.append(h('small', {}, `Прочность: ${it.dur - (s.d || 0)} / ${Math.round(it.dur)}`));
    t.style.display = 'block';
    const r = el.getBoundingClientRect();
    if (force) {
      // над вещью, по центру
      t.style.left = Math.max(4, Math.min(innerWidth - t.offsetWidth - 4, r.left + r.width / 2 - t.offsetWidth / 2)) + 'px';
      t.style.top = (r.top - t.offsetHeight - 6 > 4 ? r.top - t.offsetHeight - 6 : r.bottom + 6) + 'px';
    } else {
      t.style.left = Math.min(innerWidth - 230, r.right + 6) + 'px';
      t.style.top = Math.max(4, r.top - 4) + 'px';
    }
  }

  toast(t, ms = 2600) {
    const e = h('div', { class: 'toast' }, t);
    this.toasts.append(e);
    setTimeout(() => e.classList.add('out'), ms);
    setTimeout(() => e.remove(), ms + 500);
  }
  hurtFlash() { this.hurtEl.classList.remove('on'); void this.hurtEl.offsetWidth; this.hurtEl.classList.add('on'); }
  portalGlow(v) { this.portalEl.style.opacity = v; }
  // полоска здоровья босса (Визор, Дракон)
  bossBar(m) {
    const el = this.bossEl;
    if (!el) return;
    if (!m) { el.style.display = 'none'; this._boss = null; return; }
    el.style.display = '';
    if (this._boss !== m) { this._boss = m; el.querySelector('b').textContent = m.k.name; }
    el.querySelector('i').style.width = Math.max(0, m.hp / (m.maxHp || m.k.hp) * 100) + '%';
  }
  // эффекты зелий справа сверху
  drawFx() {
    const p = G.player, el = this.fxEl;
    if (!el || !p) return;
    const list = Object.entries(p.fx || {}).filter(([, e]) => e.t > 0);
    const key = list.map(([id, e]) => id + e.l + Math.ceil(e.t)).join();
    if (key === this._fxKey) return;
    this._fxKey = key;
    el.innerHTML = '';
    for (const [id, e] of list) {
      const sec = Math.ceil(e.t);
      el.append(h('div', { class: 'fx' }, h('i', { style: `background:${FX[id] ? FX[id][1] : '#999'}` }), h('span', {}, fxName(id, e.l)), h('small', {}, `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`)));
    }
  }
  particles(x, y, z, b) { G.items && G.items.particles(x, y, z, b); }
  setTarget(t) { G.setOutline && G.setOutline(t); }
  setBreak(p, t) { G.setCrack && G.setCrack(p, t); }

  pickBlock() {
    const p = G.player;
    const t = G.world.raycast(p.eyePos(), p.lookDir(), 6);
    if (!t) return;
    const k = t.b.key;
    const i = p.inv.findIndex((s, j) => j < 9 && s && s.k === k);
    if (i >= 0) p.sel = i;
    else if (p.creative && ITEMS[k]) p.inv[p.sel] = { k, n: ITEMS[k].stack };
    this.refresh();
  }

  // ---------- мини-карта ----------
  updateMap(force) {
    if (!G.settings.map) { this.minimap.style.display = 'none'; return; }
    this.minimap.style.display = '';
    const now = performance.now();
    if (!force && now - (this._mapT || 0) < 450) { this.minimap.querySelector('.map-arrow').style.transform = `translate(-50%,-50%) rotate(${-G.player.yaw}rad)`; return; }
    this._mapT = now;
    const p = G.player, w = G.world;
    const g = this.mapCanvas.getContext('2d');
    const img = g.createImageData(128, 128);
    const cols = G.blockColors;
    const px = Math.floor(p.pos.x), pz = Math.floor(p.pos.z);
    const under = G.dim === 'hell' || (w.get(px, Math.floor(p.pos.y + 2), pz) !== 0 && p.pos.y < 50);
    const startY = under ? Math.floor(p.pos.y) + 1 : 127;
    for (let z = 0; z < 128; z++) for (let x = 0; x < 128; x++) {
      const wx = px + x - 64, wz = pz + z - 64;
      const i = (z * 128 + x) * 4;
      if (!w.loaded(wx, wz)) { img.data[i + 3] = 0; continue; }
      let y = startY, id = 0;
      if (under) { while (y > 0 && (id = w.get(wx, y, wz)) !== 0) y--; while (y > 0 && (id = w.get(wx, y, wz)) === 0) y--; }
      else { const c = w.chunk(wx >> 4, wz >> 4); y = c ? c.top : 0; while (y > 0 && (id = w.get(wx, y, wz)) === 0) y--; }
      const c = cols[id] || [255, 0, 255];
      const sh = under ? 0.8 + Math.min(0.3, (y - p.pos.y) * 0.04) : 0.75 + (y - 44) * 0.008;
      img.data[i] = Math.min(255, c[0] * sh); img.data[i + 1] = Math.min(255, c[1] * sh); img.data[i + 2] = Math.min(255, c[2] * sh); img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    // друг на карте
    if (G.net) for (const pl of G.net.players.values()) {
      if (!pl.pos || pl.dim !== G.dim) continue;
      const f = pl.pos;
      const fx = f.x - p.pos.x + 64, fz = f.z - p.pos.z + 64;
      g.fillStyle = '#ffeb3b'; g.strokeStyle = '#000';
      g.beginPath(); g.arc(Math.max(4, Math.min(124, fx)), Math.max(4, Math.min(124, fz)), 4, 0, 7); g.fill(); g.stroke();
    }
    const c = G.world.gen.column(px, pz);
    const st = G.dim === 'overworld' ? G.structureAt(px, pz, Math.floor(p.pos.y)) : null;
    this.mapInfo.textContent = `${px}, ${Math.floor(p.pos.y)}, ${pz} · ${G.dim === 'hell' ? 'Пекло' : G.dim === 'end' ? 'Эндермир' : st ? structName(st) : BIOMES[c.biome] || ''}`;
    this.minimap.querySelector('.map-arrow').style.transform = `translate(-50%,-50%) rotate(${-p.yaw}rad)`;
  }

  // ---------- клавиши ----------
  onKey(e, down) {
    if (!down) return false;
    const k = e.code;
    if (this.screen && this.screen.key && this.screen.key(e)) return true;
    if (this.screen) {
      if (k === 'Escape' || (k === 'KeyE' && this.screen.closeOnE)) { e.preventDefault(); this.close(); return true; }
      return this.screen.blocking !== false;
    }
    if (!G.playing) return false;
    if (k === 'Escape') { this.openPause(); return true; }
    if (k === 'KeyE') { this.openInventory(); return true; }
    if (k === 'KeyT' || k === 'Enter') { e.preventDefault(); this.openChat(); return true; }
    if (k === 'Slash') { e.preventDefault(); this.openChat('/'); return true; }
    if (k === 'KeyQ') { G.items.throwHeld(G.player); return true; }
    if (k === 'F3') { e.preventDefault(); this.debugOn = !this.debugOn; this.debug.style.display = this.debugOn ? 'block' : 'none'; return true; }
    if (k === 'F5' || k === 'KeyV') { e.preventDefault(); G.view = ((G.view || 0) + 1) % 3; return true; }
    if (k === 'KeyM') { G.settings.map = !G.settings.map; saveSettings(G.settings); return true; }
    if (k === 'KeyK' && G.net && G.net.connected) { G.net.toggleVoice(); return true; }
    if (/^Digit[1-9]$/.test(k)) { G.player.sel = +k.slice(5) - 1; this.refresh(); return true; }
    return false;
  }
  wheel(n) { if (!n) return; const p = G.player; p.sel = (p.sel + (n > 0 ? 1 : -1) + 9) % 9; this.refresh(); }

  // ---------- окна ----------
  open(scr) {
    this.close(true);
    this.screen = scr;
    this.root.innerHTML = '';
    this.root.append(scr.el);
    this.root.classList.add('on');
    document.body.classList.add('menu-open');
    G.input && G.input.unlock();
    if (scr.refresh) scr.refresh();
  }
  close(silent) {
    if (this.screen && this.screen.onClose) this.screen.onClose();
    if (this.cursor) { G.player && this.giveBack(G.player, this.cursor); this.setCursor(null); }
    this.screen = null;
    this.showTip(null, null, false);
    this.root.innerHTML = '';
    this.root.classList.remove('on');
    document.body.classList.remove('menu-open');
    if (!silent && G.playing) { G.paused = false; G.input.lock(); }
  }

  panel(title, body, opts = {}) {
    const el = h('div', { class: 'panel ' + (opts.cls || '') },
      title ? h('div', { class: 'ptitle' }, h('span', {}, title), opts.noClose ? null : h('button', { class: 'x', onclick: () => (opts.onX ? opts.onX() : this.close()) }, '×')) : null,
      body);
    return h('div', { class: 'scrbg ' + (opts.bg || '') }, el);
  }
  btn(text, onclick, cls = '') { return h('button', { class: 'btn ' + cls, onclick: (e) => { G.sfx.play('click'); landscape(); onclick(e); } }, text); }

  // ---------- главное меню ----------
  openTitle() {
    G.paused = true;
    if (this.srvPick) { this.srvPick = false; G.afterLoad = null; }
    const logo = cubeLogo('КУБОКРАФТ');
    const el = h('div', { class: 'title-screen' },
      logo,
      h('div', { class: 'tagline' }, 'Копай. Строй. Выживай. Вместе с другом.'),
      h('div', { class: 'menu' },
        this.btn('Играть', () => this.openWorlds(), 'big green'),
        h('div', { class: 'menu-row' }, this.btn('Играть с другом', () => this.openPlayFriend(), 'big'), this.btn('Серверы', () => this.openServers(), 'big')),
        h('div', { class: 'menu-row' }, this.btn('Настройки', () => this.openSettings(() => this.openTitle())), this.btn('Как играть', () => this.openHelp(() => this.openTitle()))),
        this.btn('Все блоки и вещи', () => this.openCatalog(() => this.openTitle())),
      ),
      h('div', { class: 'ver' }, 'Кубокрафт ' + VERSION),
    );
    this.open({ el, blocking: true, key: () => false });
  }

  async openWorlds() {
    const list = await G.store.listWorlds();
    const box = h('div', { class: 'worlds' });
    let selected = list[0] ? list[0].id : null;
    const draw = () => {
      box.innerHTML = '';
      if (!list.length) box.append(h('div', { class: 'empty' }, 'Миров пока нет. Создай первый!'));
      for (const w of list) {
        const d = new Date(w.played || w.created);
        box.append(h('div', { class: 'wcard' + (w.id === selected ? ' sel' : ''), onclick: () => { selected = w.id; draw(); }, ondblclick: () => G.startWorld(w.id) },
          h('div', { class: 'wicon ' + w.mode }),
          h('div', { class: 'wtext' }, h('b', {}, w.name, w.hardcore ? h('span', { class: 'hc-badge' }, w.dead ? 'Хардкор · мир закончен' : 'Хардкор') : null), h('small', {}, `${w.mode === 'creative' ? 'Творчество' : w.mode === 'spectator' ? 'Только смотреть' : 'Выживание'} · ${DIFF_NAME[w.diff || 'normal']} · ${d.toLocaleDateString('ru')} ${d.toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })}`))));
      }
    };
    draw();
    const body = h('div', {}, box, h('div', { class: 'btnrow' },
      this.btn('Играть', () => selected && G.startWorld(selected), 'green'),
      this.btn('Новый мир', () => this.openNewWorld(), ''),
      this.btn('Удалить', async () => {
        if (!selected) return;
        const w = list.find((x) => x.id === selected);
        if (!confirm(`Удалить мир «${w.name}» навсегда?`)) return;
        await G.store.deleteWorld(selected);
        this.openWorlds();
      }, 'red'),
      this.btn('Назад', () => this.openTitle()),
    ));
    this.open({ el: this.panel('Выбери мир', body, { onX: () => this.openTitle() }), blocking: true });
  }

  // переключатели режима, сложности и хардкора (и для своего мира, и для игры с другом)
  worldSettings(st) {
    const modeBtn = this.btn('', () => { st.mode = st.mode === 'survival' ? 'creative' : 'survival'; if (st.mode === 'creative') st.hardcore = false; upd(); });
    const diffBtn = this.btn('', () => { if (st.hardcore) return this.toast('В хардкоре сложность всегда «Сложная»'); st.diff = { easy: 'normal', normal: 'hard', hard: 'easy' }[st.diff]; upd(); });
    const hcBtn = this.btn('', () => { st.hardcore = !st.hardcore; if (st.hardcore) { st.mode = 'survival'; st.diff = 'hard'; } upd(); });
    const note = h('div', { class: 'hint' });
    const upd = () => {
      modeBtn.textContent = 'Режим: ' + (st.mode === 'survival' ? 'Выживание' : 'Творчество');
      diffBtn.textContent = 'Сложность: ' + DIFF_NAME[st.diff];
      hcBtn.textContent = 'Хардкор: ' + (st.hardcore ? 'Вкл' : 'Выкл');
      hcBtn.classList.toggle('red', st.hardcore);
      diffBtn.style.opacity = st.hardcore || st.mode === 'creative' ? 0.6 : 1;
      note.textContent = st.hardcore ? 'Хардкор: жизнь одна! Погибнешь — мир закончится, останется только смотреть.'
        : st.mode === 'creative' ? 'Творчество: все блоки в инвентаре (E), можно летать, никто не обидит.'
          : { easy: 'Лёгкая: монстры бьют слабо, от голода не умрёшь.', normal: 'Обычная: как задумано.', hard: 'Сложная: монстры бьют сильнее, голод опаснее.' }[st.diff];
    };
    upd();
    return h('div', { class: 'wset' }, h('div', { class: 'wset-row' }, modeBtn, diffBtn, hcBtn), note);
  }

  openNewWorld() {
    const st = { name: 'Новый мир', mode: 'survival', type: 'normal', seed: '', diff: 'normal', hardcore: false };
    const typeBtn = this.btn('', () => { st.type = st.type === 'normal' ? 'flat' : 'normal'; upd(); });
    const upd = () => {
      typeBtn.textContent = 'Мир: ' + (st.type === 'normal' ? 'Обычный' : 'Плоский');
    };
    upd();
    const name = h('input', { value: st.name, maxlength: 32, oninput: (e) => { st.name = e.target.value; } });
    const seed = h('input', { placeholder: 'Зерно мира (можно пусто)', oninput: (e) => { st.seed = e.target.value; } });
    const body = h('div', { class: 'form' },
      h('label', {}, 'Название мира'), name,
      this.worldSettings(st),
      typeBtn, h('label', {}, 'Зерно'), seed,
      h('div', { class: 'btnrow' }, this.btn('Создать мир', () => G.createWorld(st), 'green'), this.btn('Отмена', () => this.openWorlds())),
    );
    this.open({ el: this.panel('Новый мир', body, { onX: () => this.openWorlds() }), blocking: true, key: (e) => e.target && e.target.tagName === 'INPUT' && e.code !== 'Escape' });
  }

  openSettings(back) {
    const s = G.settings;
    const row = (label, input) => h('div', { class: 'srow' }, h('span', {}, label), input);
    const range = (k, min, max, step, fmt) => {
      const out = h('b', {}, fmt(s[k]));
      const inp = h('input', { type: 'range', min, max, step, value: s[k], oninput: (e) => { s[k] = +e.target.value; out.textContent = fmt(s[k]); saveSettings(s); G.applySettings(); } });
      return h('div', { class: 'range' }, inp, out);
    };
    const tog = (k) => { const b = this.btn(s[k] ? 'Вкл' : 'Выкл', () => { s[k] = !s[k]; b.textContent = s[k] ? 'Вкл' : 'Выкл'; saveSettings(s); G.applySettings(); }, 'small'); return b; };
    const nick = h('div', { class: 'nick-row' }, h('b', {}, (G.social && G.social.me.nick) || 'нет'), this.btn('Сменить', () => this.openNick(() => this.openSettings(back)), 'small'));
    const body = h('div', { class: 'settings' },
      row('Ник', nick),
      row('Дальность', range('dist', 2, 12, 1, (v) => v + ' чанков')),
      row('Обзор', range('fov', 50, 110, 1, (v) => v + '°')),
      row('Мышь / пальцы', range('sens', 0.2, 3, 0.1, (v) => v.toFixed(1))),
      isTouch ? null : row('Тачпад: два пальца крутят камеру', tog('pad')),
      isTouch ? null : row('Тачпад: обратный поворот', tog('padInv')),
      row('Звуки', range('vol', 0, 1, 0.05, (v) => Math.round(v * 100) + '%')),
      row('Музыка', range('music', 0, 1, 0.05, (v) => Math.round(v * 100) + '%')),
      row('Мини-карта (M)', tog('map')),
      row('Покачивание при ходьбе', tog('bob')),
      row('Показывать FPS', tog('showFps')),
      h('div', { class: 'btnrow' }, this.btn('Готово', back, 'green')),
    );
    this.open({ el: this.panel('Настройки', body, { onX: back }), blocking: true, key: (e) => e.target && e.target.tagName === 'INPUT' && e.code !== 'Escape' });
  }

  openHelp(back) {
    const keys = [
      ['W A S D', 'ходить'], ['Пробел', 'прыжок (два раза — полёт в творчестве)'], ['Shift', 'присесть (не упадёшь с края)'],
      ['Ctrl или W дважды', 'бег'], ['Левая кнопка', 'ломать / бить'], ['Правая кнопка', 'ставить / есть / открыть'],
      ['Колёсико, 1–9', 'выбрать предмет'], ['E', 'инвентарь и крафт'], ['Q', 'выбросить предмет'], ['T', 'чат'], ['/', 'команда'],
      ['M', 'мини-карта'], ['V или F5', 'вид от третьего лица'], ['K', 'голос (с другом)'], ['F3', 'координаты и FPS'], ['Средняя кнопка', 'взять блок под прицелом'],
      ['Тачпад: два пальца', 'крутить камеру'], ['Shift + клик', 'скрафтить сразу много'],
    ];
    const secrets = [
      'Мотыгой вскопай траву, посади семена — вырастет пшеница. Из пшеницы — хлеб.',
      'Топором по бревну (правая кнопка) — оно станет ошкуренным. По позеленевшей меди — очистится.',
      'Медь со временем зеленеет сама.',
      'Краской по Пушку — он перекрасится, и пух с него будет цветной.',
      'Покорми животное пшеницей или семенами — появится малыш.',
      'Принеси жителю изумруд — он что-то подарит.',
      'Под землёй прячутся тайники, шахты (обычные, ледниковые, шахты Стража — заброшенные и рабочие с курицами) и Тёмный город. Команда /найти город подскажет, где ближайший.',
      'В Тёмном городе живёт Страж глубин. Он не видит, но слышит: подкрадывайся, присев (Shift).',
      'Ключ Пекла (4 обсидиана + алмаз) открывает портал в Пекло. Только там есть назарит.',
      'Копьё можно метнуть правой кнопкой — оно вернётся само.',
      'Золотое яблоко лечит даже когда ты сыт.',
      'В инвентаре — мини-верстак 2×2: доски, палки, факелы, верстак. Всё большое — на верстаке 3×3.',
      'Стол чар: положи вещь и лазурит, выбери чары. Чем больше книжных полок вокруг стола (через одну клетку), тем сильнее чары. Всего полок — до 15.',
      'Починку опытом, Ледоход, Быстрый шаг крадучись, Скорость по песку душ, Порыв ветра и проклятия стол не даёт — их книги лежат только в сундуках шахт, тайников и Тёмного города.',
      'Наковальня соединяет вещи и книги только С ЧАРАМИ и только с РАЗНЫМИ чарами. Там же можно дать вещи имя.',
      'Точило снимает чары (кроме проклятий) и отдаёт за них опыт.',
      'Кузнечный стол: алмазная вещь + назарит = назаритовая. Чары остаются.',
      'Стойка для брони: надень на неё броню или нажми «Поменяться одеждой» — обменяетесь всей бронёй сразу.',
      'Коптильня жарит еду, плавильная печь плавит руду, камнерез режет камень на ступеньки и плиты, ткацкий станок делает ковры.',
      'Хардкор: жизнь одна, всегда «Сложно». Погиб — мир можно только смотреть.',
      'Наковальня падает, если под ней пусто. От удара (и от работы) она трескается: целая → надбитая → треснувшая → разбилась. Под падающую наковальню лучше не вставать!',
      'Динамит поджигают огнивом (железо + кремень). Кремень иногда выпадает из гравия. Взрыв поджигает соседний динамит.',
      'Яйцо призыва: правой кнопкой по земле — появится существо. По клетке призыва — клетка начнёт звать это существо.',
      'Губка впитывает воду вокруг и становится мокрой. Высуши её в печи.',
      'На блок слизи можно прыгать с высоты — подбросит вверх и не разобьёшься.',
      'По лестнице лезут вверх, если идти на неё. Присел — висишь на месте.',
      'Сухой бетон рядом с водой сам твердеет в бетон.',
      'Нотный блок: нажми — сменится нота (16 нот). Проигрыватель играет мелодию.',
      'Нажми на любую вещь в инвентаре — над ней появится её название.',
      'Серверы: в паузе нажми «Открыть сервер» — твой мир появится в списке «Серверы» у всех. Зайти могут до 8 игроков, пока ты в игре.',
      'В некоторых джунглях растёт бамбук — там живут панды. Бамбук ломается сразу весь, если сломать нижний.',
      'Седой лес: серые деревья и висячий мох. Ночью открываются глазоцветы, а из Сердца в стволе выходит Скрипень. Он двигается, только пока на него не смотришь. Сломай Сердце — Скрипень рассыплется.',
      'Око Края (жемчуг Края + огненный порошок): брось его — оно полетит в сторону Крепости. Иди за ним. Иногда око разбивается. Когда Крепость прямо под тобой — копай вниз.',
      'В Крепости есть комната с порталом: 12 рамок над лавой. Вставь Око в каждую пустую рамку — портал откроется. Команда /найти крепость подскажет, где она.',
      'В Эндермире живёт Дракон. Кристаллы на столбах лечат его — сначала разбей их (стрелами или рукой). Побеждённый дракон оставляет портал домой и Яйцо дракона.',
      'Жемчуг Края бросают правой кнопкой — переносит туда, куда упал, но немного ранит. Иногда из него вылезает чешуйница Края.',
      'Визор: поставь песок душ буквой Т (4 блока) и сверху 3 черепа чёрного скелета. Беги! Черепа выпадают из чёрных скелетов в Пекле.',
      'Голем: 4 железных блока буквой Т и тыква сверху. Снеговик: 2 снежных блока и тыква.',
      'Варочная стойка: 3 бутылки воды + пекельный нарост = странное зелье. Потом добавка: сахар — скорость, золотая морковь — ночное зрение и т. д. Светящаяся пыль — сильнее (II), красная пыль — дольше, порох — взрывное, драконье дыхание — оседающее.',
      'Бутылку наполняют, нажав по воде. Пить зелье — держать правую кнопку.',
      'Некоторые чары только для одной вещи: Жатва и Вспашка — мотыга, Широкий копатель и Клад — лопата, Лесоруб и Раскол — топор, Жила — кирка, Вампир — меч, Рывок — копьё, Ночной глаз — шлем, Устойчивость — нагрудник. На книге написано «только для: …».',
      'Костная мука растит ростки и траву. Тотем бессмертия спасает от смерти, если он лежит на панели внизу.',
    ];
    const body = h('div', { class: 'help' },
      h('h3', {}, 'Управление'),
      h('div', { class: 'keys' }, keys.map(([a, b]) => h('div', {}, h('kbd', {}, a), h('span', {}, b)))),
      h('h3', {}, 'На телефоне'),
      h('p', {}, 'Левая часть экрана — джойстик. Правая — смотреть. Коротко нажать — поставить, долго держать — ломать.'),
      h('h3', {}, 'Тайные механики'),
      h('ul', {}, secrets.map((s) => h('li', {}, s))),
      h('div', { class: 'btnrow' }, this.btn('Понятно', back, 'green')),
    );
    this.open({ el: this.panel('Как играть', body, { onX: back }), blocking: true });
  }

  openCatalog(back) {
    let cat = 'build';
    const grid = h('div', { class: 'catalog' });
    const tabs = h('div', { class: 'tabs' });
    const draw = () => {
      tabs.innerHTML = '';
      for (const [k, n] of CATS) tabs.append(h('button', { class: 'tab' + (k === cat ? ' on' : ''), onclick: () => { cat = k; draw(); } }, n));
      grid.innerHTML = '';
      for (const it of Object.values(ITEMS)) if (it.cat === cat && !(it.block !== undefined && BLOCKS[it.block].hidden)) grid.append(h('div', { class: 'citem' }, h('img', { src: G.atlas.icon(it.key) }), h('span', {}, it.name)));
    };
    draw();
    this.open({ el: this.panel(`Все блоки и вещи (${Object.keys(ITEMS).length})`, h('div', {}, tabs, grid, h('div', { class: 'btnrow' }, this.btn('Назад', back))), { onX: back, cls: 'wide' }), blocking: true });
  }

  openPause() {
    if (!G.playing || this.screen) return;
    G.paused = !(G.net && G.net.connected);
    const body = h('div', { class: 'menu' },
      this.btn('Вернуться в игру', () => this.close(), 'big green'),
      h('div', { class: 'menu-row' }, this.btn(G.net && G.net.connected ? 'Кто в игре' : 'Позвать друга', () => (G.net && G.net.connected ? this.openFriend() : this.openPlayFriend())), this.btn('Общение', () => this.openSocial())),
      G.net && G.net.role === 'guest' ? null : this.btn(G.net && G.net.server ? `Сервер открыт · ${G.net.count()}/${G.net.server.max}` : 'Открыть сервер', () => (G.net.server ? this.openServerInfo() : this.openServerSetup()), G.net && G.net.server ? 'gold' : ''),
      h('div', { class: 'menu-row' }, this.btn('Настройки', () => this.openSettings(() => { this.close(true); this.screen = null; this.openPause(); })), this.btn('Как играть', () => this.openHelp(() => { this.close(true); this.openPause(); }))),
      this.btn('Сохранить и выйти', () => G.exitWorld(), 'big red'),
    );
    this.open({ el: this.panel('Пауза', body, { cls: 'narrow' }), blocking: true, onClose: () => { G.paused = false; } });
  }

  // ---------- серверы ----------
  // Сервер — это мир игрока, открытый для всех: пока хозяин играет, любой может зайти из списка.
  openServers() {
    const back = () => { if (this.srvList) { this.srvList.close(); this.srvList = null; } this.openTitle(); };
    const box = h('div', { class: 'worlds servers' });
    const MODE = { survival: 'Выживание', creative: 'Творчество', spectator: 'Выживание' };
    const draw = () => {
      if (!this.srvList) return;
      box.innerHTML = '';
      const list = this.srvList.fresh();
      if (!list.length) box.append(h('div', { class: 'empty' }, 'Ищу открытые серверы… Если никого нет — открой свой!'));
      for (const m of list) {
        const full = m.n >= m.max;
        box.append(h('div', { class: 'wcard srv' },
          h('div', { class: 'wicon ' + (m.mode || 'survival') }),
          h('div', { class: 'wtext' },
            h('b', {}, m.name, m.hardcore ? h('span', { class: 'hc-badge' }, 'Хардкор') : null),
            h('small', {}, `Хозяин: ${m.nick} · ${MODE[m.mode] || 'Выживание'} · ${DIFF_NAME[m.diff || 'normal']}${m.ver !== VERSION ? ' · версия ' + m.ver : ''}`)),
          h('div', { class: 'srv-n' + (full ? ' full' : '') }, `${m.n}/${m.max}`),
          this.btn(full ? 'Мест нет' : 'Войти', () => { if (!full) this.joinServer(m); }, full ? '' : 'green')));
      }
    };
    if (!this.srvList) this.srvList = new ServerList(() => this.screen && this.screen.srv && draw());
    draw();
    const body = h('div', {},
      h('p', { class: 'hint' }, 'Это миры игроков, открытые для всех. Сервер работает, пока его хозяин в игре — платных серверов нет.'),
      box,
      h('div', { class: 'btnrow' },
        this.btn('Открыть свой сервер', () => {
          this.srvList.close(); this.srvList = null;
          this.srvPick = true;
          G.afterLoad = () => { this.srvPick = false; this.openServerSetup(); };
          this.openWorlds();
          this.toast('Выбери мир — он станет сервером');
        }, 'green'),
        this.btn('Назад', back)));
    this.open({ el: this.panel('Серверы', body, { onX: back }), blocking: true, srv: true });
    clearInterval(this.srvT);
    this.srvT = setInterval(() => { if (this.screen && this.screen.srv) draw(); else clearInterval(this.srvT); }, 5000);
  }
  joinServer(m) {
    if (this.srvList) { this.srvList.close(); this.srvList = null; }
    G.net.join(m.code);
    const status = h('div', { class: 'inv-status' });
    const upd = () => { status.textContent = G.net.state === 'fail' ? `Не получилось зайти на «${m.name}». Попробуй ещё раз.` : G.net.state === 'full' ? G.net.statusText() : `Захожу на сервер «${m.name}»… ${G.net.statusText()}`; };
    G.net.onStatus = upd; upd();
    const body = h('div', { class: 'menu' }, h('div', { class: 'wait-anim' }, h('i'), h('i'), h('i')), status, this.btn('Отмена', () => { G.net.leave(); this.openServers(); }, 'big'));
    this.open({ el: this.panel('Сервер', body, { cls: 'narrow', noClose: true }), blocking: true, onClose: () => { G.net.onStatus = null; } });
  }
  openServerSetup() {
    const back = () => { this.close(true); this.openPause(); };
    const name = h('input', { class: 'search', maxlength: 28, value: (G.meta && G.meta.name && G.meta.name !== 'Новый мир' ? G.meta.name : `Мир ${G.settings.nick || 'игрока'}`) });
    let max = 4;
    const maxRow = h('div', { class: 'wset-row' });
    const drawMax = () => { maxRow.innerHTML = ''; for (const n of [2, 4, 6, 8]) maxRow.append(this.btn(String(n), () => { max = n; drawMax(); }, n === max ? 'gold' : '')); };
    drawMax();
    const body = h('div', { class: 'menu' },
      h('p', { class: 'hint' }, 'Твой мир появится в списке «Серверы» у всех игроков. Зайти сможет любой, пока ты в игре.'),
      h('label', { class: 'fl' }, 'Название сервера'), name,
      h('label', { class: 'fl' }, 'Сколько игроков (с тобой)'), maxRow,
      this.btn('Открыть сервер', () => {
        const nm = name.value.trim() || 'Мой сервер';
        G.net.openServer(nm, max);
        this.toast(`Сервер «${nm}» открыт! Код: ${G.net.code}`);
        this.close();
      }, 'big green'),
      this.btn('Назад', back));
    this.open({ el: this.panel('Открыть сервер', body, { cls: 'narrow', onX: back }), blocking: true });
  }
  openServerInfo() {
    const back = () => { this.close(true); this.openPause(); };
    const n = G.net;
    const status = h('div', { class: 'friend-status' });
    const upd = () => { status.textContent = n.server ? `«${n.server.name}» · код ${n.code} · игроков ${n.count()} из ${n.server.max}` : 'Сервер закрыт'; };
    n.onStatus = upd; upd();
    const body = h('div', { class: 'menu' }, status,
      h('p', { class: 'hint' }, [...n.players.values()].map((p) => p.nick).join(', ') || 'Пока никто не зашёл.'),
      this.btn('Закрыть сервер', () => { n.closeServer(); if (!n.connected) n.leave(); this.toast('Сервер закрыт'); back(); }, 'red'),
      this.btn('Назад', back));
    this.open({ el: this.panel('Мой сервер', body, { cls: 'narrow', onX: back }), blocking: true, onClose: () => { n.onStatus = null; } });
  }

  showDeath(msg) {
    G.input.unlock();
    if (G.meta && G.meta.hardcore) {
      const watch = () => {
        const p = G.player;
        this.close(); p.dead = false; p.hp = 20; p.mode = 'spectator'; p.flying = true;
        G.meta.mode = 'spectator'; G.meta.dead = true; G.save && G.save(); this.refresh();
        this.toast('Теперь можно только летать и смотреть');
      };
      const body = h('div', { class: 'menu' },
        h('div', { class: 'death-msg' }, `Ты ${msg}!`),
        h('div', { class: 'death-sub' }, 'Хардкор: жизнь была одна. Этот мир закончен.'),
        this.btn('Смотреть мир', watch, 'big'),
        this.btn('Выйти в меню', () => { G.meta.mode = 'spectator'; G.meta.dead = true; G.exitWorld(); }, 'big red'),
      );
      this.open({ el: this.panel('', body, { bg: 'red', noClose: true, cls: 'narrow' }), blocking: true, key: (e) => e.code === 'Escape' });
      return;
    }
    const body = h('div', { class: 'menu' },
      h('div', { class: 'death-msg' }, `Ты ${msg}!`),
      h('div', { class: 'death-sub' }, 'Вещи остались на месте гибели — можно вернуться за ними.'),
      this.btn('Возродиться', () => { this.close(); G.player.respawn(); }, 'big green'),
      this.btn('Выйти в меню', () => G.exitWorld(), 'big'),
    );
    this.open({ el: this.panel('', body, { bg: 'red', noClose: true, cls: 'narrow' }), blocking: true, key: (e) => e.code === 'Escape' });
  }

  // ---------- игра с другом ----------
  openFriend() {
    const back = () => (G.playing ? (this.close(true), this.openPause()) : this.openTitle());
    if (!G.net) { this.toast('Сеть не готова'); return; }
    const net = G.net;
    const status = h('div', { class: 'friend-status' });
    const codeEl = h('div', { class: 'code' });
    const input = h('input', { placeholder: 'Код друга', maxlength: 6, class: 'code-in', oninput: (e) => { e.target.value = e.target.value.replace(/\D/g, ''); } });
    const upd = () => {
      status.textContent = net.statusText();
      codeEl.textContent = net.code || '······';
    };
    net.onStatus = upd;
    const body = h('div', { class: 'friend' },
      h('p', {}, 'Без серверов: ваши устройства соединяются напрямую. Один показывает код, второй его вводит.'),
      G.playing ? h('div', { class: 'fbox' },
        h('h4', {}, 'Позвать друга в мой мир'),
        codeEl,
        this.btn(net.code ? 'Новый код' : 'Показать код', () => { net.host(); upd(); }, 'green'),
      ) : h('div', { class: 'hint' }, 'Чтобы позвать друга — зайди в свой мир и нажми «Позвать друга» в паузе.'),
      h('div', { class: 'fbox' },
        h('h4', {}, 'Зайти к другу'),
        input,
        this.btn('Подключиться', () => { if (input.value.length === 6) { net.join(input.value); upd(); } else this.toast('Код — 6 цифр'); }),
      ),
      status,
      net.connected ? this.btn('Отключиться', () => { net.leave(); upd(); }, 'red') : null,
      h('div', { class: 'btnrow' }, this.btn('Назад', back)),
    );
    upd();
    this.open({ el: this.panel('Играть с другом', body, { onX: back }), blocking: true, key: (e) => e.target && e.target.tagName === 'INPUT' && e.code !== 'Escape', onClose: () => { net.onStatus = null; } });
  }

  // ---------- общение: ник, поиск, друзья ----------
  socialBadge() {
    const S = G.social;
    if (!this.socialBtn) {
      this.socialBadgeEl = h('b', { class: 'badge' });
      this.socialBtn = h('button', { class: 'social-btn', onclick: () => { G.sfx.play('click'); this.openSocial(); } }, ICON('people'), h('span', {}, 'Общение'), this.socialBadgeEl);
      document.body.append(this.socialBtn);
    }
    const n = S ? S.inbox.size : 0;
    this.socialBadgeEl.textContent = n || '';
    this.socialBadgeEl.style.display = n ? '' : 'none';
    if (this.screen && this.screen.social) this.screen.refresh();
  }

  openNick(after) {
    const S = G.social;
    const back = () => (after ? after() : this.openTitle());
    const input = h('input', { class: 'code-in nick-in', maxlength: 16, placeholder: 'Например: Кубик_2015', value: S.me.nick || (G.settings.nick && !/^Игрок\d+$/.test(G.settings.nick) ? G.settings.nick : '') });
    const msg = h('div', { class: 'hint' }, 'Ник видят друзья. От 3 до 16 букв или цифр.');
    const go = async () => {
      msg.textContent = 'Проверяю, свободен ли ник…';
      const err = await S.claim(input.value);
      if (err) { msg.textContent = err; msg.classList.add('bad'); return; }
      this.toast('Готово! Твой ник: ' + S.me.nick);
      back();
    };
    const body = h('div', { class: 'form' }, h('label', {}, S.me.nick ? 'Новый ник' : 'Придумай себе ник'), input, msg,
      h('div', { class: 'btnrow' }, this.btn('Готово', go, 'green'), this.btn('Назад', back)));
    this.open({ el: this.panel(S.me.nick ? 'Сменить ник' : 'Твой ник', body, { onX: back, cls: 'narrow' }), blocking: true,
      key: (e) => { if (e.code === 'Enter') { go(); return true; } return e.target && e.target.tagName === 'INPUT' && e.code !== 'Escape'; } });
    setTimeout(() => input.focus(), 30);
  }

  openSocial(tab0) {
    const S = G.social;
    const back = () => (G.playing ? (this.close(true), this.openPause()) : this.openTitle());
    if (!S.me.nick) return this.openNick(() => this.openSocial(tab0));
    let tab = tab0 || (S.inbox.size ? 'friends' : 'search');
    let q = '';
    S.startSearch();
    const tabs = h('div', { class: 'tabs soc-tabs' });
    const list = h('div', { class: 'soc-list' });
    const input = h('input', { class: 'search', placeholder: 'Ник друга…', oninput: (e) => { q = e.target.value; tab = 'search'; draw(); } });
    const dot = (on) => h('i', { class: 'dot' + (on ? ' on' : '') });
    const row = (nick, on, ...btns) => h('div', { class: 'soc-row' }, h('i', { class: 'soc-ava' }, (nick || '?')[0].toUpperCase()), h('div', { class: 'soc-name' }, h('b', {}, nick), h('small', {}, dot(on), on ? 'в сети' : 'не в сети')), ...btns);
    const draw = () => {
      tabs.innerHTML = '';
      const fr = S.friendsList(), req = S.requests();
      tabs.append(
        h('button', { class: 'tab' + (tab === 'search' ? ' on' : ''), onclick: () => { tab = 'search'; draw(); } }, 'Поиск'),
        h('button', { class: 'tab' + (tab === 'friends' ? ' on' : ''), onclick: () => { tab = 'friends'; draw(); } }, `Друзья (${fr.length})`, req.length ? h('b', { class: 'badge' }, req.length) : null));
      list.innerHTML = '';
      if (tab === 'search') {
        if (!S.ready) list.append(h('div', { class: 'empty' }, 'Подключаюсь…'));
        const res = S.find(q);
        if (S.ready && !res.length) list.append(h('div', { class: 'empty' }, q ? 'Никого не нашлось. Проверь ник — или пусть друг сначала зайдёт в игру и придумает ник.' : 'Напиши ник друга в поиске.'));
        for (const d of res) {
          const fr2 = S.me.friends[d.id], sent = S.me.out[d.id], asks = S.inbox.get(d.id);
          list.append(row(d.nick, S.isOnline(d.id),
            fr2 ? h('span', { class: 'soc-tag' }, 'Друг ✓')
              : asks && asks.t === 'req' ? this.btn('Принять дружбу', () => { S.accept(d.id); draw(); }, 'green small')
                : sent ? h('span', { class: 'soc-tag' }, 'Заявка отправлена')
                  : this.btn('Добавить в друзья', () => { S.addFriend(d.id, d.nick); this.toast(`Заявка отправлена: ${d.nick}`); draw(); }, 'green small')));
        }
      } else {
        if (req.length) {
          list.append(h('div', { class: 'soc-head' }, 'Хотят дружить'));
          for (const r of req) list.append(row(r.nick, S.isOnline(r.id), this.btn('Принять', () => { S.accept(r.id); draw(); }, 'green small'), this.btn('Нет', () => { S.decline(r.id); draw(); }, 'small')));
        }
        list.append(h('div', { class: 'soc-head' }, 'Мои друзья'));
        if (!fr.length) list.append(h('div', { class: 'empty' }, 'Друзей пока нет. Найди друга по нику во вкладке «Поиск».'));
        for (const f of fr) {
          list.append(row(f.nick, f.on,
            this.btn('Позвать играть', () => this.inviteFriend(f), 'green small'),
            this.btn('Убрать', () => { if (confirm(`Убрать ${f.nick} из друзей?`)) { S.removeFriend(f.id); draw(); } }, 'small')));
        }
        const outs = Object.entries(S.me.out);
        if (outs.length) {
          list.append(h('div', { class: 'soc-head' }, 'Ждут ответа'));
          for (const [id, o] of outs) list.append(row(o.nick, S.isOnline(id), h('span', { class: 'soc-tag' }, 'Заявка отправлена')));
        }
      }
    };
    const me = h('div', { class: 'soc-me' }, h('span', {}, 'Мой ник: ', h('b', {}, S.me.nick)), this.btn('Сменить', () => this.openNick(() => this.openSocial()), 'small'));
    const body = h('div', { class: 'social' }, me, h('div', { class: 'soc-top' }, input, tabs), list, h('div', { class: 'btnrow' }, this.btn('Назад', back)));
    S.listeners.add(draw);
    draw();
    this.open({ el: this.panel('Общение', body, { onX: back }), blocking: true, social: true, refresh: draw,
      key: (e) => e.target && e.target.tagName === 'INPUT' && e.code !== 'Escape',
      onClose: () => { S.listeners.delete(draw); S.stopSearch(); } });
  }

  // «Играть с другом»: список друзей → позвать → настроить мир
  openPlayFriend() {
    const S = G.social;
    const back = () => (G.playing ? (this.close(true), this.openPause()) : this.openTitle());
    if (!S.me.nick) return this.openNick(() => this.openPlayFriend());
    const list = h('div', { class: 'soc-list' });
    const draw = () => {
      list.innerHTML = '';
      const fr = S.friendsList();
      if (!fr.length) list.append(h('div', { class: 'empty' }, 'Друзей пока нет. Нажми «Общение», найди друга по нику и отправь заявку. Когда он согласится — он появится здесь.'));
      for (const f of fr) list.append(h('div', { class: 'soc-row' }, h('i', { class: 'soc-ava' }, f.nick[0].toUpperCase()),
        h('div', { class: 'soc-name' }, h('b', {}, f.nick), h('small', {}, h('i', { class: 'dot' + (f.on ? ' on' : '') }), f.on ? 'в сети' : 'не в сети')),
        this.btn(G.playing ? 'Позвать в мой мир' : 'Позвать', () => this.inviteFriend(f), 'green small')));
    };
    S.listeners.add(draw);
    draw();
    const body = h('div', { class: 'social' },
      h('p', { class: 'hint' }, G.playing ? 'Друг получит приглашение и зайдёт в твой мир.' : 'Выбери друга — ему придёт приглашение, а ты пока настроишь мир.'),
      list,
      h('div', { class: 'btnrow' }, this.btn('Общение', () => this.openSocial('search')), this.btn('По коду', () => this.openFriend()), this.btn('Назад', back)));
    this.open({ el: this.panel(G.playing ? 'Позвать друга' : 'Игра с другом', body, { onX: back }), blocking: true, social: true, refresh: draw,
      onClose: () => S.listeners.delete(draw) });
  }

  inviteFriend(f) {
    const S = G.social;
    if (G.playing) {
      // уже в мире: открываем мир для друга и зовём сразу
      if (G.net.role === 'guest') { this.toast('Звать друзей может только хозяин мира'); return; }
      if (G.net.role !== 'host' || !G.net.code) G.net.host();
      S.go(f.id, G.net.code);
      this.toast(`Приглашение отправлено: ${f.nick}`);
      this.close();
      return;
    }
    const code = String(100000 + Math.floor(Math.random() * 900000));
    G.invite = { id: f.id, nick: f.nick, code, yes: null };
    S.invite(f.id, { code });
    this.openInviteSetup();
  }

  openInviteSetup() {
    const S = G.social, inv = G.invite;
    const st = { name: `Мир с ${inv.nick}`, mode: 'survival', type: 'normal', seed: '', diff: 'normal', hardcore: false };
    const status = h('div', { class: 'inv-status' });
    const upd = () => {
      status.className = 'inv-status' + (inv.yes === true ? ' ok' : inv.yes === false ? ' bad' : '');
      status.textContent = inv.yes === true ? `${inv.nick} согласен! Жми «Начать игру».` : inv.yes === false ? `${inv.nick} отказался. Можно позвать другого друга.` : `Приглашение отправлено: ${inv.nick}. Ждём ответ… А ты пока настрой мир.`;
    };
    upd();
    const cancel = () => { S.cancel(inv.id); G.invite = null; this.openPlayFriend(); };
    const name = h('input', { value: st.name, maxlength: 32, oninput: (e) => { st.name = e.target.value; } });
    const body = h('div', { class: 'form' }, status,
      h('label', {}, 'Название мира'), name,
      this.worldSettings(st),
      h('div', { class: 'btnrow' }, this.btn('Начать игру', async () => {
        const code = inv.code;
        await G.createWorld(st);
        G.afterLoad = () => {
          G.net.host(code);
          if (inv.yes) S.go(inv.id, code);
          this.toast(inv.yes ? `Ждём ${inv.nick} в мире…` : `Мир открыт. Когда ${inv.nick} согласится — он зайдёт.`, 4000);
        };
      }, 'green'), this.btn('Отмена', cancel, 'red')));
    this.open({ el: this.panel('Игра с другом', body, { onX: cancel }), blocking: true, invite: true, refresh: upd,
      key: (e) => e.target && e.target.tagName === 'INPUT' && e.code !== 'Escape' });
  }

  // ответ друга на приглашение (у хозяина)
  inviteAnswer(from, m) {
    const inv = G.invite;
    if (!inv || inv.id !== from) return;
    inv.yes = m.t === 'yes';
    this.toast(inv.yes ? `${m.nick} согласен играть!` : `${m.nick} отказался`, 3500);
    if (inv.yes && G.playing && G.net.role === 'host' && G.net.code === inv.code) G.social.go(from, inv.code);
    if (this.screen && this.screen.invite) this.screen.refresh();
  }

  // приглашение пришло мне
  showInvite(from, m) {
    this.hideInvite();
    const S = G.social;
    const mode = m.t === 'go' ? 'Друг уже в своём мире.' : 'Друг сейчас настраивает мир.';
    const yes = async () => {
      this.hideInvite();
      S.answer(from, true);
      if (G.playing) await G.exitWorld();
      if (m.t === 'go') this.joinFriend(from, m.nick, m.code);
      else this.waitHost(from, m.nick, m.code);
    };
    const no = () => { this.hideInvite(); S.answer(from, false); };
    this.invEl = h('div', { class: 'invite-pop' }, h('i', { class: 'soc-ava' }, (m.nick || '?')[0].toUpperCase()),
      h('div', { class: 'ip-text' }, h('b', {}, `${m.nick} зовёт тебя играть!`), h('small', {}, mode)),
      this.btn('Играть', yes, 'green small'), this.btn('Нет', no, 'small'));
    document.body.append(this.invEl);
    G.sfx.play('level');
  }
  hideInvite() { if (this.invEl) { this.invEl.remove(); this.invEl = null; } }
  inviteCancelled(from, m) {
    this.hideInvite();
    if (G.waitHost && G.waitHost.id === from) { G.waitHost = null; this.toast(`${m.nick} отменил игру`); this.openTitle(); }
  }

  // я согласился, хозяин ещё настраивает мир
  waitHost(from, nick, code) {
    G.waitHost = { id: from, nick, code };
    const cancel = () => { G.waitHost = null; this.openTitle(); };
    const body = h('div', { class: 'menu' }, h('div', { class: 'wait-anim' }, h('i'), h('i'), h('i')),
      h('div', { class: 'inv-status' }, `Ждём, пока ${nick} настроит мир и нажмёт «Начать игру»…`),
      this.btn('Отмена', cancel, 'big'));
    this.open({ el: this.panel('Игра с другом', body, { onX: cancel, cls: 'narrow' }), blocking: true });
  }
  hostReady(from, m) { const w = G.waitHost; G.waitHost = null; this.joinFriend(from, m.nick || (w && w.nick), m.code || (w && w.code)); }
  joinFriend(from, nick, code) {
    G.net.join(code);
    const status = h('div', { class: 'inv-status' });
    const upd = () => { status.textContent = G.net.state === 'fail' ? `Не получилось зайти к ${nick}. Попробуйте ещё раз.` : `Захожу в мир ${nick}… ${G.net.statusText()}`; };
    G.net.onStatus = upd; upd();
    const body = h('div', { class: 'menu' }, h('div', { class: 'wait-anim' }, h('i'), h('i'), h('i')), status, this.btn('Отмена', () => { G.net.leave(); this.openTitle(); }, 'big'));
    this.open({ el: this.panel('Игра с другом', body, { cls: 'narrow', noClose: true }), blocking: true, onClose: () => { G.net.onStatus = null; } });
  }

  // ---------- чат ----------
  addChat(from, text, sys) {
    const line = { from, text, sys, t: performance.now() };
    this.chatLines.push(line);
    if (this.chatLines.length > 100) this.chatLines.shift();
    const el = h('div', { class: 'cl' + (sys ? ' sys' : '') }, from ? h('b', {}, `<${from}> `) : null, text);
    this.chatlog.append(el);
    while (this.chatlog.children.length > 8) this.chatlog.firstChild.remove();
    setTimeout(() => el.classList.add('fade'), 9000);
    if (this.screen && this.screen.chat) this.screen.refresh();
    if (!sys) G.sfx.play('chat');
  }

  openChat(prefix = '') {
    const log = h('div', { class: 'chat-log' });
    const input = h('input', { class: 'chat-in', maxlength: 200, placeholder: 'Напиши сообщение или /помощь', value: prefix });
    const send = () => {
      const t = input.value.trim();
      input.value = '';
      if (!t) return;
      if (t.startsWith('/')) G.command(t.slice(1));
      else {
        const nick = G.settings.nick || 'Я';
        this.addChat(nick, t);
        if (G.net && G.net.connected) G.net.sendChat(t);
      }
    };
    const voice = h('button', { class: 'tb voice', onclick: () => G.net.toggleVoice() }, h('span', { class: 'mic' }), h('span', { class: 'mark' }));
    const head = h('div', { class: 'chat-head' }, h('span', {}, 'Чат'),
      G.net && G.net.connected ? voice : h('span', { class: 'hint' }, 'Голос появится, когда играешь с другом'),
      h('button', { class: 'x', onclick: () => this.close() }, '×'));
    const scr = {
      chat: true, closeOnE: false,
      el: h('div', { class: 'chat-screen' }, h('div', { class: 'chat-box' }, head, log, h('div', { class: 'chat-row' }, input, this.btn('Отправить', send, 'green small')))),
      refresh: () => {
        log.innerHTML = '';
        for (const l of this.chatLines.slice(-60)) log.append(h('div', { class: 'cl' + (l.sys ? ' sys' : '') }, l.from ? h('b', {}, `<${l.from}> `) : null, l.text));
        log.scrollTop = log.scrollHeight;
        if (G.net) this.setVoiceBtn(voice, G.net.voiceOn);
      },
      key: (e) => {
        if (e.code === 'Enter') { send(); if (!isTouch) this.close(); return true; }
        if (e.code === 'Escape') { this.close(); return true; }
        return true;
      },
    };
    this.chatlog.style.visibility = 'hidden';
    scr.onClose = () => { this.chatlog.style.visibility = ''; };
    this.open(scr);
    setTimeout(() => { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }, 30);
  }

  // кнопка голоса: зачёркнута — выключен, галочка — включен
  setVoiceBtn(el, on) {
    el.classList.toggle('on', !!on);
    el.classList.toggle('off', !on);
    el.title = on ? 'Голос включен — нажми, чтобы выключить' : 'Голос выключен — нажми, чтобы включить';
  }
  updateVoice() {
    const n = G.net;
    this.voiceBtn.style.display = n && n.connected ? '' : 'none';
    if (n) this.setVoiceBtn(this.voiceBtn, n.voiceOn);
    if (this.screen && this.screen.chat) this.screen.refresh();
  }

  // ---------- инвентарь и крафт ----------
  setCursor(s) {
    this.cursor = s;
    this.showTip(null);
    this.cursorEl.innerHTML = '';
    this.cursorEl.classList.toggle('ench', hasEnch(s));
    if (s) this.cursorEl.append(h('img', { src: G.atlas.icon(s.k, s.c) }), s.n > 1 ? h('b', {}, s.n) : '');
  }

  slotEl(get, set, opts = {}) {
    const el = h('div', { class: 'slot ' + (opts.cls || '') }, h('img'), h('b'), h('u'));
    this.tipOn(el, get);
    const click = (e, right) => {
      e.preventDefault();
      const s = get();
      const c = this.cursor;
      if (opts.accept && c && !opts.accept(c)) return;
      if (opts.lock && opts.lock()) { this.toast('Проклятие: эту одежду не снять'); return; }
      if (opts.takeOnly && c) return;
      if (e.shiftKey && s && opts.quick) { opts.quick(); this.refresh(); return; }
      if (!c && s) {
        if (right && s.n > 1) { const half = Math.ceil(s.n / 2); this.setCursor({ ...s, n: half }); s.n -= half; }
        else { this.setCursor(s); set(null); }
      } else if (c && !s) {
        if (right) { set({ ...c, n: 1 }); c.n--; this.setCursor(c.n ? c : null); }
        else { set(c); this.setCursor(null); }
      } else if (c && s) {
        const it = ITEMS[s.k];
        if (s.k === c.k && (s.c || null) === (c.c || null) && it.stack > 1 && !s.e && !c.e && !s.nm && !c.nm) {
          const add = right ? Math.min(1, it.stack - s.n) : Math.min(c.n, it.stack - s.n);
          s.n += add; c.n -= add;
          this.setCursor(c.n ? c : null);
        } else { set(c); this.setCursor(s); }
      }
      G.sfx.play('click');
      this.refresh();
    };
    el.addEventListener('click', (e) => click(e, false));
    el.addEventListener('contextmenu', (e) => click(e, true));
    el.fill = () => this.fillSlot(el, get());
    return el;
  }

  invGrid(p, onQuick) {
    const grid = h('div', { class: 'inv-grid' });
    const bar = h('div', { class: 'inv-grid hotrow' });
    const slots = [];
    for (let i = 9; i < INV; i++) { const j = i; const s = this.slotEl(() => p.inv[j], (v) => { p.inv[j] = v; }, { quick: () => onQuick(j) }); grid.append(s); slots.push(s); }
    for (let i = 0; i < 9; i++) { const j = i; const s = this.slotEl(() => p.inv[j], (v) => { p.inv[j] = v; }, { quick: () => onQuick(j) }); bar.append(s); slots.push(s); }
    return { el: h('div', { class: 'inv' }, grid, bar), slots };
  }

  moveTo(p, from, range) {
    const s = p.inv[from];
    if (!s) return;
    p.inv[from] = null;
    const it = ITEMS[s.k];
    for (const i of range) { const t = p.inv[i]; if (t && t.k === s.k && t.n < it.stack && (t.c || null) === (s.c || null)) { const a = Math.min(s.n, it.stack - t.n); t.n += a; s.n -= a; if (!s.n) return; } }
    for (const i of range) if (!p.inv[i]) { p.inv[i] = s; return; }
    p.inv[from] = s;
  }

  // что «приложено» к вещи кроме ключа и количества (цвет, износ, чары, имя)
  extraOf(s) { const { k, n, ...x } = s || {}; void k; void n; return x; }
  giveBack(p, s) {
    if (!s) return;
    const left = p.give(s.k, s.n, this.extraOf(s));
    if (left) G.items.drop(p.pos.x, p.pos.y + 1, p.pos.z, { ...s, n: left });
  }

  // где делается рецепт
  whereName(at) { return { bench: 'верстак', furnace: 'печь', cutter: 'камнерез', loom: 'ткацкий станок', smith: 'кузнечный стол', brew: 'варочная стойка' }[at] || ''; }
  stationOk(r, st) {
    if (st === 'furnace') return r.at === 'furnace';
    if (st === 'smoker') return r.at === 'furnace' && ITEMS[r.out].cat === 'food';
    if (st === 'blast') return r.at === 'furnace' && ITEMS[r.out].cat !== 'food';
    return r.at === st;
  }
  cellsOf(r) { return Object.values(r.need).reduce((a, b) => a + b, 0); }

  // какая вещь получится из того, что лежит в сетке (порядок клеток не важен)
  matchGrid(grid, size) {
    const cells = grid.filter(Boolean);
    if (!cells.length) return null;
    for (const r of RECIPES) {
      if (r.at && !(r.at === 'bench' && size === 9)) continue;
      if (this.cellsOf(r) !== cells.length) continue;
      const left = { ...r.need };
      let ok = true;
      for (const c of cells) {
        let key = left[c.k] > 0 ? c.k : null;
        if (!key) key = Object.keys(left).find((k) => k[0] === '#' && left[k] > 0 && TAGS[k.slice(1)](c.k));
        if (!key) { ok = false; break; }
        left[key]--;
      }
      if (!ok) continue;
      if (r.dyeRecipe) { const base = cells.find((c) => c.k === r.out); return { r, out: { ...base, n: 1, c: r.color } }; }
      return { r, out: { k: r.out, n: r.n } };
    }
    return null;
  }

  takeCraft(p, grid, size, all) {
    const m = this.matchGrid(grid, size);
    if (!m) return;
    const consume = () => { for (let i = 0; i < grid.length; i++) if (grid[i]) { grid[i].n--; if (grid[i].n <= 0) grid[i] = null; } };
    if (all) {
      for (let n = 0; n < 64; n++) {
        const mm = this.matchGrid(grid, size);
        if (!mm || mm.r !== m.r) break;
        this.giveBack(p, mm.out);
        consume();
      }
    } else {
      const c = this.cursor, o = m.out;
      if (!c) this.setCursor({ ...o });
      else if (c.k === o.k && (c.c || null) === (o.c || null) && !c.e && !o.e && c.n + o.n <= ITEMS[o.k].stack) { c.n += o.n; this.setCursor(c); }
      else return;
      consume();
    }
    G.sfx.play('pop');
    this.refresh();
  }

  // книга рецептов: разложить нужное по клеткам сетки
  fillGrid(p, grid, size, r, many) {
    for (let i = 0; i < grid.length; i++) if (grid[i]) { this.giveBack(p, grid[i]); grid[i] = null; }
    const units = [];
    for (const [k, n] of Object.entries(r.need)) for (let i = 0; i < n; i++) units.push(k);
    if (units.length > size) { this.toast('Нужен верстак — сетка 3×3'); return; }
    const matches = (k, s) => s && (k[0] === '#' ? TAGS[k.slice(1)](s.k) : s.k === k);
    let sets = many ? 64 : 1;
    if (!p.creative) {
      for (const [k, n] of Object.entries(r.need)) {
        const have = k[0] === '#' ? this.countTag(p, k.slice(1)) : p.count(k);
        sets = Math.min(sets, Math.floor(have / n));
      }
      if (!sets) { this.toast('Не хватает вещей'); this.refresh(); return; }
    }
    const def = (k) => ({ '#planks': 'oak_planks', '#log': 'oak_log', '#stone': 'cobble' }[k] || k);
    units.forEach((k, i) => {
      if (p.creative && !p.inv.some((s) => matches(k, s))) { grid[i] = { k: def(k), n: ITEMS[def(k)].stack > 1 ? sets : 1 }; return; }
      // берём из той стопки, где больше всего
      let best = -1;
      for (let j = 0; j < INV; j++) if (matches(k, p.inv[j]) && (best < 0 || p.inv[j].n > p.inv[best].n)) best = j;
      if (best < 0) return;
      const s = p.inv[best];
      const it = ITEMS[s.k];
      if (it.stack === 1) { grid[i] = s; p.inv[best] = null; return; }
      const take = Math.min(sets, s.n);
      grid[i] = { ...s, n: take };
      if (!p.creative) { s.n -= take; if (!s.n) p.inv[best] = null; }
    });
    G.sfx.play('click');
    this.refresh();
  }

  openInventory(station) {
    if (!G.playing) return;
    const p = G.player;
    if (p.spectator) return;
    const LIST = ['furnace', 'smoker', 'blast', 'loom', 'cutter', 'brew'];
    const listMode = LIST.includes(station);
    const size = station === 'bench' ? 9 : 4;
    const grid = new Array(size).fill(null);
    const quick = (i) => {
      const s = p.inv[i];
      if (s && ITEMS[s.k].armor !== undefined && !p.armor[ITEMS[s.k].slot]) { p.armor[ITEMS[s.k].slot] = s; p.inv[i] = null; G.dressMe(); return; }
      this.moveTo(p, i, i < 9 ? [...Array(27).keys()].map((k) => k + 9) : [...Array(9).keys()]);
    };
    const inv = this.invGrid(p, quick);
    const armorSlots = ARMOR_PARTS.map((_, i) => this.slotEl(() => p.armor[i], (v) => { p.armor[i] = v; G.dressMe(); }, {
      cls: 'armor a' + i,
      accept: (c) => ITEMS[c.k].slot === i && ITEMS[c.k].armor !== undefined,
      lock: () => !p.creative && lvl(p.armor[i], 'curse_bind') > 0,
    }));
    const trash = this.slotEl(() => null, () => {}, { cls: 'trash', accept: () => true });
    trash.addEventListener('click', () => { if (this.cursor) { this.setCursor(null); } });
    const doll = h('div', { class: 'doll' }, h('div', { class: 'armor-col' }, armorSlots), h('div', { class: 'doll-info' }, h('b', {}, G.settings.nick || 'Игрок'), h('small', { class: 'stats' }), h('div', { class: 'trash-wrap' }, h('small', {}, 'Выбросить'), trash)));

    // сетка крафта: 2×2 в инвентаре, 3×3 у верстака
    const cells = grid.map((_, i) => this.slotEl(() => grid[i], (v) => { grid[i] = v; }, { quick: () => { const s = grid[i]; grid[i] = null; this.giveBack(p, s); } }));
    const result = h('div', { class: 'slot result' }, h('img'), h('b'), h('u'));
    result.addEventListener('click', (e) => { e.preventDefault(); this.takeCraft(p, grid, size, e.shiftKey); });
    result.addEventListener('contextmenu', (e) => { e.preventDefault(); this.takeCraft(p, grid, size, true); });
    const craftBox = listMode ? null : h('div', { class: 'craftbox' },
      h('div', { class: 'ctitle' }, size === 9 ? 'Верстак 3×3' : 'Мини-верстак 2×2'),
      h('div', { class: 'crow' }, h('div', { class: 'cgrid g' + (size === 9 ? 3 : 2) }, cells), h('i', { class: 'arrow' }), result),
      h('small', { class: 'hint' }, 'Положи вещи в клетки — справа появится результат. Shift — сделать сразу много.'));

    // правая часть: книга рецептов или творческий набор
    const right = h('div', { class: 'craft' });
    let tab = p.creative && !station ? 'build' : 'craft';
    let search = '';
    let onlyCan = false;
    const fitsHere = (r) => listMode ? this.stationOk(r, station) : ((!r.at && this.cellsOf(r) <= size) || (r.at === 'bench' && size === 9));
    const searchEl = h('input', { class: 'search', placeholder: 'Поиск…', oninput: (e) => { search = e.target.value.toLowerCase(); drawRight(); } });
    const tabs = h('div', { class: 'tabs' });
    const list = h('div', { class: 'rlist' });
    const SNAME = { furnace: 'печи', smoker: 'коптильни', blast: 'плавильной печи', loom: 'ткацкого станка', cutter: 'камнереза', brew: 'варочной стойки: 3 бутылки + 1 добавка' };
    const drawRight = () => {
      tabs.innerHTML = '';
      const T = [['craft', listMode ? 'Что можно сделать' : 'Рецепты'], ...(p.creative && !listMode ? CATS : [])];
      for (const [k, n] of T) tabs.append(h('button', { class: 'tab' + (k === tab ? ' on' : ''), onclick: () => { tab = k; drawRight(); } }, n));
      list.innerHTML = '';
      if (tab === 'craft') {
        list.className = 'rlist';
        list.append(h('div', { class: 'craft-where' }, listMode ? `Рецепты ${SNAME[station]}` : size === 9 ? 'Нажми на рецепт — вещи сами лягут в сетку' : 'Большие вещи — на верстаке 3×3',
          h('label', { class: 'only' }, h('input', { type: 'checkbox', checked: onlyCan || null, onchange: (e) => { onlyCan = e.target.checked; drawRight(); } }), ' только что могу')));
        const seen = new Set();
        let shown = 0;
        const rs = RECIPES.filter((r) => !listMode || this.stationOk(r, station)).map((r) => [r, this.hasItems(p, r) && fitsHere(r)]).sort((x, y) => y[1] - x[1] || fitsHere(y[0]) - fitsHere(x[0]));
        for (const [r, can] of rs) {
          const out = ITEMS[r.out];
          if (search && !out.name.toLowerCase().includes(search)) continue;
          if (r.dyeRecipe && p.count(r.out) === 0) continue;
          if (onlyCan && !can) continue;
          const key = r.out + JSON.stringify(r.need) + (r.color || '') + (r.at || '');
          if (seen.has(key)) continue;
          seen.add(key);
          if (++shown > 400) break;
          const needs = Object.entries(r.need).map(([k, n]) => {
            const have = k[0] === '#' ? this.countTag(p, k.slice(1)) : p.count(k);
            const name = k === '#planks' ? 'любые доски' : k === '#log' ? 'любое бревно' : k === '#stone' ? 'булыжник' : ITEMS[k].name;
            const ikey = k === '#planks' ? 'oak_planks' : k === '#log' ? 'oak_log' : k === '#stone' ? 'cobble' : k;
            return h('span', { class: 'need' + (have >= n ? ' ok' : '') }, h('img', { src: G.atlas.icon(ikey) }), `${n} ${name}`);
          });
          const here = fitsHere(r);
          const where = here ? '' : r.at ? this.whereName(r.at) : 'верстак 3×3';
          list.append(h('div', { class: 'recipe' + (can ? ' can' : ''), onclick: (e) => {
            if (!here) { this.toast(`Это делается: ${where}`); return; }
            if (listMode) { if (can) { this.craft(p, r, e.shiftKey, () => this.hasItems(p, r)); drawRight(); } else this.toast('Не хватает вещей'); return; }
            this.fillGrid(p, grid, size, r, e.shiftKey);
            drawRight();
          } },
          h('img', { class: 'rout', src: G.atlas.icon(r.out, r.color) }),
          h('div', { class: 'rtext' }, h('b', {}, (r.n > 1 ? r.n + ' × ' : '') + out.name + (r.color ? ` (${(COLORS.find((c) => c[0] === r.color) || [])[1]})` : '')), h('div', { class: 'needs' }, needs, where ? h('span', { class: 'at' }, where) : null))));
        }
        if (!shown) list.append(h('div', { class: 'empty' }, 'Ничего не найдено'));
      } else {
        list.className = 'rlist palette';
        const todo = [];
        const pal = (st) => todo.push(st);
        const make = (st) => {
          const el = h('div', { class: 'pitem' + (hasEnch(st) ? ' ench' : '') }, h('img', { src: G.atlas.icon(st.k) }));
          this.tipOn(el, () => st);
          el.addEventListener('click', (e) => {
            if (this.cursor) { this.setCursor(null); return; }
            const it = ITEMS[st.k];
            if (e.shiftKey) this.giveBack(p, { ...st, n: it.stack });
            else this.setCursor({ ...st, e: st.e ? { ...st.e } : undefined, n: st.e ? 1 : it.stack });
            G.sfx.play('click');
          });
          return el;
        };
        for (const it of Object.values(ITEMS)) {
          if (it.key === 'ench_book' || (it.block !== undefined && BLOCKS[it.block].hidden)) continue;
          if (it.cat !== tab && !search) continue;
          if (search && !it.name.toLowerCase().includes(search)) continue;
          pal({ k: it.key, n: 1 });
        }
        if (tab === 'ench' || search) for (const b of allBooks()) if (!search || describe(b).join(' ').toLowerCase().includes(search) || 'книга'.includes(search)) pal(b);
        // книг очень много — показываем по 240, остальные появляются при прокрутке вниз
        let at = 0;
        const more = h('div', { class: 'more' }, 'Ещё…');
        const batch = () => {
          const frag = document.createDocumentFragment();
          for (const st of todo.slice(at, at + 240)) frag.append(make(st));
          at += 240;
          more.remove();
          list.append(frag);
          if (at < todo.length) { more.textContent = `Ещё ${todo.length - at}…`; list.append(more); }
        };
        batch();
        if (tab === 'ench' && !search) list.prepend(h('div', { class: 'craft-where' }, `Книг чар: ${todo.length}. Наведи или нажми — видно, для какой вещи чар.`));
        more.onclick = batch;
        if (this._palObs) this._palObs.disconnect();
        this._palObs = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting) && at < todo.length) { batch(); this._palObs.observe(more); } }, { rootMargin: '200px' });
        this._palObs.observe(more);
      }
    };
    right.append(tabs, searchEl, list);
    drawRight();
    const title = listMode ? BLOCKS[BY_KEY[{ furnace: 'furnace', smoker: 'smoker', blast: 'blast_furnace', loom: 'loom', cutter: 'stonecutter', brew: 'brewing_stand' }[station]].id].name
      : station === 'bench' ? 'Верстак' : p.creative ? 'Инвентарь — творчество' : 'Инвентарь';
    const el = this.panel(title, h('div', { class: 'invwrap' }, h('div', { class: 'left' }, craftBox, doll, inv.el), right), { cls: 'inventory' });
    this.open({
      el, closeOnE: true,
      key: (e) => e.target && e.target.tagName === 'INPUT' && e.code !== 'Escape',
      onClose: () => { for (let i = 0; i < grid.length; i++) if (grid[i]) { this.giveBack(p, grid[i]); grid[i] = null; } },
      refresh: () => {
        inv.slots.forEach((s) => s.fill());
        armorSlots.forEach((s) => s.fill());
        cells.forEach((s) => s.fill());
        const m = listMode ? null : this.matchGrid(grid, size);
        this.fillSlot(result, m && m.out);
        result.classList.toggle('ready', !!m);
        doll.querySelector('.stats').textContent = `Здоровье ${Math.ceil(p.hp)}/20 · Защита ${p.armorPoints} · Уровень ${p.level}`;
      },
    });
  }

  // правая кнопка по станку
  openStation(st, h0) {
    if (st === 'bench' || ['furnace', 'smoker', 'blast', 'loom', 'cutter', 'brew'].includes(st)) return this.openInventory(st);
    if (st === 'enchant') return this.openEnchant(h0);
    if (st === 'anvil') return this.openAnvil(h0);
    if (st === 'grind') return this.openGrind();
    if (st === 'smith') return this.openSmith();
  }

  // окно станка: сверху его клетки, снизу мои вещи
  stationPanel(title, top, holders, refreshTop, cls = '') {
    const p = G.player;
    const quick = (i) => {
      const s = p.inv[i];
      const free = holders.find((x) => !x.get() && (!x.accept || x.accept(s)));
      if (s && free) { free.set(s); p.inv[i] = null; return; }
      this.moveTo(p, i, i < 9 ? [...Array(27).keys()].map((k) => k + 9) : [...Array(9).keys()]);
    };
    const inv = this.invGrid(p, quick);
    G.sfx.play('place', 'stone');
    this.open({
      el: this.panel(title, h('div', { class: 'chestwrap ' + cls }, top, h('div', { class: 'sep' }, 'Мои вещи'), inv.el), { cls: 'chest-panel station' }),
      closeOnE: true,
      key: (e) => e.target && e.target.tagName === 'INPUT' && e.code !== 'Escape',
      onClose: () => { for (const x of holders) if (x.get() && !x.keep) { this.giveBack(p, x.get()); x.set(null); } },
      refresh: () => { inv.slots.forEach((s) => s.fill()); refreshTop(); },
    });
  }

  // ---------- стол чар ----------
  openEnchant(h0) {
    const p = G.player;
    const st = { item: null, lapis: null };
    const shelves = h0 ? countShelves(G.world, h0.x, h0.y, h0.z, BY_KEY.bookshelf.id) : 0;
    const H = [{ get: () => st.item, set: (v) => { st.item = v; } }, { get: () => st.lapis, set: (v) => { st.lapis = v; }, accept: (s) => s && s.k === 'lapis' }];
    const itemSlot = this.slotEl(H[0].get, H[0].set, { cls: 'big-slot' });
    const lapisSlot = this.slotEl(H[1].get, H[1].set, { cls: 'lapis-slot', accept: (c) => c.k === 'lapis' });
    const opts = h('div', { class: 'ench-opts' });
    const info = h('div', { class: 'hint' });
    const draw = () => {
      itemSlot.fill(); lapisSlot.fill();
      opts.innerHTML = '';
      const s = st.item;
      let list = [];
      if (!s) info.textContent = 'Положи инструмент, оружие, одежду или книгу — и лазурит.';
      else if (hasEnch(s)) info.textContent = 'Эта вещь уже зачарована. Добавить чары можно на наковальне — книгой.';
      else if (!enchantable(s.k)) info.textContent = 'Эту вещь зачаровать нельзя.';
      else { list = tableOptions(s.k, shelves, p.enchSeed); info.textContent = `Книжных полок рядом: ${shelves} из 15 (чем больше — тем сильнее чары). Твой уровень: ${p.creative ? '∞' : p.level}.`; }
      for (let i = 0; i < 3; i++) {
        const o = list[i];
        if (!o) { opts.append(h('div', { class: 'ench-opt off' }, h('span', { class: 'lap' }, i + 1), h('div', {}, h('b', {}, '· · ·')), h('i', { class: 'lvl' }, ''))); continue; }
        const first = Object.entries(o.list)[0];
        const can = p.creative || (p.level >= o.cost && st.lapis && st.lapis.n >= o.lapis);
        opts.append(h('button', { class: 'ench-opt' + (can ? ' can' : ''), onclick: () => {
          if (!can) { this.toast(p.level < o.cost ? `Нужен уровень опыта ${o.cost}` : `Нужно лазурита: ${o.lapis}`); return; }
          if (!p.creative) { p.level -= o.lapis; p.xp = Math.min(p.xp, 7 + p.level * 2 - 1); st.lapis.n -= o.lapis; if (!st.lapis.n) st.lapis = null; }
          const out = { ...s, n: 1, e: { ...o.list } };
          if (s.k === 'book') { out.k = 'ench_book'; if (s.n > 1) this.giveBack(p, { k: 'book', n: s.n - 1 }); }
          st.item = out;
          p.enchSeed = (Math.random() * 1e9) | 0;
          G.sfx.play('level');
          this.toast('Зачаровано: ' + describe(out).join(', '));
          this.refresh();
        } }, h('span', { class: 'lap' }, o.lapis), h('div', {}, h('b', {}, `${first ? enchLabel(first[0], first[1]) : '?'} …`), h('small', {}, `уровень ${o.cost} · лазурит ${o.lapis}`)), h('i', { class: 'lvl' }, o.cost)));
      }
    };
    const top = h('div', { class: 'ench-box' }, h('div', { class: 'ench-left' }, h('div', { class: 'ench-book' }), h('div', { class: 'ench-slots' }, itemSlot, lapisSlot), h('small', {}, 'вещь · лазурит')), h('div', { class: 'ench-right' }, opts, info));
    this.stationPanel('Стол чар', top, H, draw, 'ench-wrap');
  }

  // ---------- наковальня ----------
  openAnvil(at) {
    const p = G.player;
    const st = { a: null, b: null };
    const H = [{ get: () => st.a, set: (v) => { st.a = v; } }, { get: () => st.b, set: (v) => { st.b = v; } }];
    const sa = this.slotEl(H[0].get, H[0].set), sb = this.slotEl(H[1].get, H[1].set);
    const res = h('div', { class: 'slot result' }, h('img'), h('b'), h('u'));
    const msg = h('div', { class: 'anvil-msg' });
    const name = h('input', { class: 'search', placeholder: 'Новое имя вещи (можно не писать)', maxlength: 30, oninput: () => this.refresh() });
    const calc = () => anvilCombine(st.a, st.b, name.value);
    res.addEventListener('click', (e) => {
      e.preventDefault();
      const r = calc();
      if (!r.res) { if (r.err) this.toast(r.err); return; }
      if (!p.creative && p.level < r.cost) { this.toast(`Нужен уровень опыта ${r.cost}`); return; }
      if (this.cursor) return;
      this.setCursor(r.res);
      st.a = null; st.b = null; name.value = '';
      if (!p.creative) p.level -= r.cost;
      G.sfx.play('anvil');
      // от работы наковальня трескается: 12% за раз (0 → надбитая → треснувшая → разбилась)
      if (at && !p.creative && Math.random() < 0.12) {
        const w = G.world, b = BLOCKS[w.get(at.x, at.y, at.z)];
        if (b && b.anvil !== undefined) {
          const next = ['anvil_chipped', 'anvil_damaged'][b.anvil];
          if (next) { w.set(at.x, at.y, at.z, BY_KEY[next].id, 0, { noFall: true }); this.toast(next === 'anvil_chipped' ? 'Наковальня надбилась' : 'Наковальня треснула'); }
          else { w.set(at.x, at.y, at.z, 0); G.sfx.play('anvil_break'); this.particles(at.x + 0.5, at.y + 0.5, at.z + 0.5, b); this.toast('Наковальня разбилась!'); this.refresh(); setTimeout(() => this.close(), 600); return; }
        }
      }
      this.refresh();
    });
    const draw = () => {
      sa.fill(); sb.fill();
      const r = calc();
      this.fillSlot(res, r.res || null);
      res.classList.toggle('ready', !!r.res);
      msg.className = 'anvil-msg' + (r.err ? ' bad' : '');
      msg.textContent = r.err ? r.err : r.res ? `Цена: ${r.cost} ур. опыта${!p.creative && p.level < r.cost ? ' — не хватает' : ''}` : 'Слева — вещь, рядом — вещь или книга с ДРУГИМИ чарами.';
    };
    const top = h('div', { class: 'anvil-box' }, name, h('div', { class: 'crow' }, sa, h('i', { class: 'plus' }), sb, h('i', { class: 'arrow' }), res), msg,
      h('small', { class: 'hint' }, 'Соединять можно только вещи с чарами. Одинаковые чары не соединяются.'));
    const ab = at && BLOCKS[G.world.get(at.x, at.y, at.z)];
    this.stationPanel(ab && ab.anvil ? ab.name : 'Наковальня', top, H, draw, 'anvil-wrap');
  }

  // ---------- точило ----------
  openGrind() {
    const p = G.player;
    const st = { a: null };
    const H = [{ get: () => st.a, set: (v) => { st.a = v; } }];
    const sa = this.slotEl(H[0].get, H[0].set);
    const res = h('div', { class: 'slot result' }, h('img'), h('b'), h('u'));
    res.addEventListener('click', (e) => {
      e.preventDefault();
      const r = grind(st.a);
      if (!r || this.cursor) return;
      this.setCursor(r.res); st.a = null;
      G.items.orb(p.pos.x, p.pos.y + 1, p.pos.z, r.xp);
      G.sfx.play('hit', 'stone');
      this.refresh();
    });
    const draw = () => { sa.fill(); const r = grind(st.a); this.fillSlot(res, r && r.res); res.classList.toggle('ready', !!r); };
    const top = h('div', { class: 'anvil-box' }, h('div', { class: 'crow' }, sa, h('i', { class: 'arrow' }), res), h('small', { class: 'hint' }, 'Точило снимает чары (кроме проклятий) и возвращает немного опыта.'));
    this.stationPanel('Точило', top, H, draw);
  }

  // ---------- кузнечный стол: алмазная вещь + назарит = назаритовая (чары остаются) ----------
  openSmith() {
    const p = G.player;
    const st = { base: null, mat: null };
    const H = [{ get: () => st.base, set: (v) => { st.base = v; } }, { get: () => st.mat, set: (v) => { st.mat = v; }, accept: (s) => s && s.k === 'peklit' }];
    const sa = this.slotEl(H[0].get, H[0].set), sb = this.slotEl(H[1].get, H[1].set, { accept: (c) => c.k === 'peklit' });
    const res = h('div', { class: 'slot result' }, h('img'), h('b'), h('u'));
    const calc = () => {
      const b = st.base;
      if (!b || !st.mat || !b.k.startsWith('diamond_')) return null;
      const k = 'peklit_' + b.k.slice(8);
      return ITEMS[k] ? { ...b, k, n: 1, d: undefined } : null;
    };
    res.addEventListener('click', (e) => {
      e.preventDefault();
      const r = calc();
      if (!r || this.cursor) return;
      if (r.d === undefined) delete r.d;
      this.setCursor(r); st.base = null; st.mat.n--; if (!st.mat.n) st.mat = null;
      G.sfx.play('hit', 'metal');
      this.refresh();
    });
    const draw = () => { sa.fill(); sb.fill(); const r = calc(); this.fillSlot(res, r); res.classList.toggle('ready', !!r); };
    const top = h('div', { class: 'anvil-box' }, h('div', { class: 'crow' }, sa, h('i', { class: 'plus' }), sb, h('i', { class: 'arrow' }), res), h('small', { class: 'hint' }, 'Алмазная вещь + назарит = назаритовая. Чары остаются.'));
    this.stationPanel('Кузнечный стол', top, H, draw);
  }

  // ---------- стойка для брони ----------
  openStand(x, y, z) {
    const p = G.player;
    const data = G.world.chest(x, y, z);
    const changed = () => { G.chestChanged && G.chestChanged(x, y, z); G.stands.update(0, true); };
    const H = ARMOR_PARTS.map((_, i) => ({ get: () => data[i], set: (v) => { data[i] = v; changed(); }, accept: (s) => s && ITEMS[s.k].armor !== undefined && ITEMS[s.k].slot === i, keep: true }));
    const slots = H.map((x2, i) => this.slotEl(x2.get, x2.set, { cls: 'armor a' + i, accept: (c) => ITEMS[c.k].armor !== undefined && ITEMS[c.k].slot === i }));
    const swap = this.btn('Поменяться одеждой', () => {
      for (let i = 0; i < 4; i++) { if (!p.creative && lvl(p.armor[i], 'curse_bind')) continue; const t = p.armor[i]; p.armor[i] = data[i]; data[i] = t; }
      G.dressMe(); changed(); this.refresh();
    }, 'small');
    const top = h('div', { class: 'stand-box' }, h('div', { class: 'armor-col row' }, slots), swap);
    this.stationPanel('Стойка для брони', top, H, () => slots.forEach((s) => s.fill()));
  }

  nearStations() {
    const s = new Set();
    const p = G.player, w = G.world;
    const x0 = Math.floor(p.pos.x), y0 = Math.floor(p.pos.y), z0 = Math.floor(p.pos.z);
    for (let y = y0 - 2; y <= y0 + 3; y++) for (let z = z0 - 4; z <= z0 + 4; z++) for (let x = x0 - 4; x <= x0 + 4; x++) {
      const b = BLOCKS[w.get(x, y, z)];
      if (b && b.station) s.add(b.station);
    }
    if (p.creative) { s.add('bench'); s.add('furnace'); }
    return s;
  }
  countTag(p, tag) { let n = 0; for (const s of p.inv) if (s && TAGS[tag](s.k)) n += s.n; return n; }
  hasItems(p, r) {
    if (p.creative) return true;
    return Object.entries(r.need).every(([k, n]) => (k[0] === '#' ? this.countTag(p, k.slice(1)) : p.count(k)) >= n);
  }
  craft(p, r, all, ok) {
    let times = all ? 64 : 1;
    while (times-- > 0 && ok()) {
      if (!p.creative) {
        for (const [k, n] of Object.entries(r.need)) {
          if (k[0] === '#') {
            let left = n;
            for (let i = INV - 1; i >= 0 && left > 0; i--) { const s = p.inv[i]; if (s && TAGS[k.slice(1)](s.k)) { const t = Math.min(left, s.n); s.n -= t; left -= t; if (!s.n) p.inv[i] = null; } }
          } else p.take(k, n);
        }
      }
      const left = p.give(r.out, r.n, r.color ? { c: r.color } : {});
      if (left) G.items.drop(p.pos.x, p.pos.y + 1, p.pos.z, { k: r.out, n: left });
    }
    G.sfx.play('pop');
    this.refresh();
  }

  openChest(x, y, z) {
    const p = G.player;
    const data = G.world.chest(x, y, z);
    const quick = (i) => {
      const s = p.inv[i];
      if (!s) return;
      const j = data.findIndex((d) => !d);
      if (j >= 0) { data[j] = s; p.inv[i] = null; }
    };
    const inv = this.invGrid(p, quick);
    const cgrid = h('div', { class: 'inv-grid chest' });
    const cs = data.map((_, i) => {
      const s = this.slotEl(() => data[i], (v) => { data[i] = v; G.chestChanged && G.chestChanged(x, y, z); }, { quick: () => { const t = data[i]; if (t) { const left = p.give(t.k, t.n, this.extraOf(t)); data[i] = left ? { ...t, n: left } : null; G.chestChanged && G.chestChanged(x, y, z); } } });
      cgrid.append(s);
      return s;
    });
    G.sfx.play('place', 'wood');
    this.open({
      el: this.panel(BLOCKS[G.world.get(x, y, z) & 4095].name, h('div', { class: 'chestwrap' }, cgrid, h('div', { class: 'sep' }, 'Мои вещи'), inv.el), { cls: 'chest-panel' }),
      closeOnE: true,
      refresh: () => { inv.slots.forEach((s) => s.fill()); cs.forEach((s) => s.fill()); },
    });
  }

  // ---------- загрузка ----------
  loading(text, frac) {
    let el = $('#loading');
    if (!el) { el = h('div', { id: 'loading' }, h('div', { class: 'lt' }), h('div', { class: 'lbar' }, h('i'))); document.body.append(el); }
    el.style.display = text ? 'flex' : 'none';
    if (text) { el.querySelector('.lt').textContent = text; el.querySelector('i').style.width = Math.round((frac || 0) * 100) + '%'; }
  }

  updateDebug(fps) {
    const show = this.debugOn || G.settings.showFps;
    this.debug.style.display = show ? 'block' : 'none';
    if (!show) return;
    const p = G.player;
    const t = ((G.time / DAY_LEN) % 1 + 1) % 1;
    const hours = Math.floor(((t + 0.25) % 1) * 24);
    this.debug.textContent = this.debugOn
      ? `Кубокрафт ${VERSION} · ${fps} к/с\nXYZ: ${p.pos.x.toFixed(1)} / ${p.pos.y.toFixed(1)} / ${p.pos.z.toFixed(1)}\nЧанков: ${G.world.chunks.size} · Существ: ${G.mobs.list.length}\nВремя: ${hours}:00 · ${G.dim === 'hell' ? 'Пекло' : G.dim === 'end' ? 'Эндермир' : 'Обычный мир'}`
      : `${fps} к/с`;
  }
}
void BY_KEY;
