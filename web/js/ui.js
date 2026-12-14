// Интерфейс Кубокрафта: меню, инвентарь и крафт, сундук, чат с голосом, мини-карта, полоски здоровья.
import { G, DAY_LEN } from './g.js?v=0.1.0';
import { BLOCKS, BY_KEY, ITEMS, CATS, COLORS, ARMOR_PARTS } from './blocks.js?v=0.1.0';
import { RECIPES, TAGS } from './recipes.js?v=0.1.0';
import { INV } from './player.js?v=0.1.0';
import { isTouch } from './input.js?v=0.1.0';
import { saveSettings } from './storage.js?v=0.1.0';
import { VERSION } from './version.js?v=0.1.0';
import { BIOMES } from './worldgen.js?v=0.1.0';
import { structName } from './structures.js?v=0.1.0';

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
    const surv = !p.creative;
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
      this.itemName.textContent = it ? it.name : '';
      this.itemName.classList.remove('show'); void this.itemName.offsetWidth; if (it) this.itemName.classList.add('show');
    }
  }

  fillSlot(el, s) {
    const img = el.querySelector('img'), b = el.querySelector('b'), u = el.querySelector('u');
    if (!s || !ITEMS[s.k]) { img.removeAttribute('src'); img.style.visibility = 'hidden'; b.textContent = ''; if (u) u.style.display = 'none'; el.title = ''; return; }
    img.src = G.atlas.icon(s.k, s.c);
    img.style.visibility = 'visible';
    b.textContent = s.n > 1 ? s.n : '';
    const it = ITEMS[s.k];
    el.title = it.name;
    if (u) {
      if (it.dur && s.d) { u.style.display = 'block'; const f = 1 - s.d / it.dur; u.style.width = (f * 80) + '%'; u.style.background = f > 0.5 ? '#5f5' : f > 0.2 ? '#fd4' : '#f55'; }
      else u.style.display = 'none';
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
    if (G.net && G.net.friend && G.net.friend.pos) {
      const f = G.net.friend.pos;
      const fx = f.x - p.pos.x + 64, fz = f.z - p.pos.z + 64;
      g.fillStyle = '#ffeb3b'; g.strokeStyle = '#000';
      g.beginPath(); g.arc(Math.max(4, Math.min(124, fx)), Math.max(4, Math.min(124, fz)), 4, 0, 7); g.fill(); g.stroke();
    }
    const c = G.world.gen.column(px, pz);
    const st = G.dim === 'overworld' ? G.structureAt(px, pz, Math.floor(p.pos.y)) : null;
    this.mapInfo.textContent = `${px}, ${Math.floor(p.pos.y)}, ${pz} · ${G.dim === 'hell' ? 'Пекло' : st ? structName(st) : BIOMES[c.biome] || ''}`;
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
    if (this.cursor) { G.player && G.player.give(this.cursor.k, this.cursor.n, this.cursor.c ? { c: this.cursor.c } : {}); this.setCursor(null); }
    this.screen = null;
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
  btn(text, onclick, cls = '') { return h('button', { class: 'btn ' + cls, onclick: (e) => { G.sfx.play('click'); onclick(e); } }, text); }

  // ---------- главное меню ----------
  openTitle() {
    G.paused = true;
    const logo = h('div', { class: 'logo' }, ...'КУБОКРАФТ'.split('').map((ch, i) => h('span', { style: `--i:${i}` }, ch)));
    const el = h('div', { class: 'title-screen' },
      logo,
      h('div', { class: 'tagline' }, 'Копай. Строй. Выживай. Вместе с другом.'),
      h('div', { class: 'menu' },
        this.btn('Играть', () => this.openWorlds(), 'big green'),
        this.btn('Играть с другом', () => this.openFriend(), 'big'),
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
          h('div', { class: 'wtext' }, h('b', {}, w.name), h('small', {}, `${w.mode === 'creative' ? 'Творчество' : 'Выживание'} · ${d.toLocaleDateString('ru')} ${d.toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })}`))));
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

  openNewWorld() {
    const st = { name: 'Новый мир', mode: 'survival', type: 'normal', seed: '' };
    const modeBtn = this.btn('', () => { st.mode = st.mode === 'survival' ? 'creative' : 'survival'; upd(); });
    const typeBtn = this.btn('', () => { st.type = st.type === 'normal' ? 'flat' : 'normal'; upd(); });
    const upd = () => {
      modeBtn.textContent = 'Режим: ' + (st.mode === 'survival' ? 'Выживание' : 'Творчество');
      typeBtn.textContent = 'Мир: ' + (st.type === 'normal' ? 'Обычный' : 'Плоский');
    };
    upd();
    const name = h('input', { value: st.name, maxlength: 32, oninput: (e) => { st.name = e.target.value; } });
    const seed = h('input', { placeholder: 'Зерно мира (можно пусто)', oninput: (e) => { st.seed = e.target.value; } });
    const body = h('div', { class: 'form' },
      h('label', {}, 'Название мира'), name,
      modeBtn, h('div', { class: 'hint' }, 'Выживание — добывай, крафти, следи за здоровьем и едой. Творчество — все блоки сразу, можно летать.'),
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
    const nick = h('input', { value: s.nick, maxlength: 16, placeholder: 'Твой ник', oninput: (e) => { s.nick = e.target.value.trim(); saveSettings(s); } });
    const body = h('div', { class: 'settings' },
      row('Ник', nick),
      row('Дальность', range('dist', 2, 12, 1, (v) => v + ' чанков')),
      row('Обзор', range('fov', 50, 110, 1, (v) => v + '°')),
      row('Мышь / пальцы', range('sens', 0.2, 3, 0.1, (v) => v.toFixed(1))),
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
      'Ключ Пекла (4 обсидиана + алмаз) открывает портал в Пекло. Только там есть пеклит.',
      'Копьё можно метнуть правой кнопкой — оно вернётся само.',
      'Золотое яблоко лечит даже когда ты сыт.',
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
      for (const it of Object.values(ITEMS)) if (it.cat === cat) grid.append(h('div', { class: 'citem' }, h('img', { src: G.atlas.icon(it.key) }), h('span', {}, it.name)));
    };
    draw();
    this.open({ el: this.panel(`Все блоки и вещи (${Object.keys(ITEMS).length})`, h('div', {}, tabs, grid, h('div', { class: 'btnrow' }, this.btn('Назад', back))), { onX: back, cls: 'wide' }), blocking: true });
  }

  openPause() {
    if (!G.playing || this.screen) return;
    G.paused = !(G.net && G.net.connected);
    const body = h('div', { class: 'menu' },
      this.btn('Вернуться в игру', () => this.close(), 'big green'),
      this.btn(G.net && G.net.connected ? 'Друг в игре' : 'Позвать друга', () => this.openFriend(), 'big'),
      h('div', { class: 'menu-row' }, this.btn('Настройки', () => this.openSettings(() => { this.close(true); this.screen = null; this.openPause(); })), this.btn('Как играть', () => this.openHelp(() => { this.close(true); this.openPause(); }))),
      this.btn('Сохранить и выйти', () => G.exitWorld(), 'big red'),
    );
    this.open({ el: this.panel('Пауза', body, { cls: 'narrow' }), blocking: true, onClose: () => { G.paused = false; } });
  }

  showDeath(msg) {
    G.input.unlock();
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
    this.cursorEl.innerHTML = '';
    if (s) this.cursorEl.append(h('img', { src: G.atlas.icon(s.k, s.c) }), s.n > 1 ? h('b', {}, s.n) : '');
  }

  slotEl(get, set, opts = {}) {
    const el = h('div', { class: 'slot ' + (opts.cls || '') }, h('img'), h('b'), h('u'));
    const click = (e, right) => {
      e.preventDefault();
      const s = get();
      const c = this.cursor;
      if (opts.accept && c && !opts.accept(c)) return;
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
        if (s.k === c.k && (s.c || null) === (c.c || null) && it.stack > 1) {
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

  openInventory(station) {
    if (!G.playing) return;
    const p = G.player;
    const quick = (i) => {
      const s = p.inv[i];
      if (s && ITEMS[s.k].armor !== undefined && !p.armor[ITEMS[s.k].slot]) { p.armor[ITEMS[s.k].slot] = s; p.inv[i] = null; G.dressMe(); return; }
      this.moveTo(p, i, i < 9 ? [...Array(27).keys()].map((k) => k + 9) : [...Array(9).keys()]);
    };
    const inv = this.invGrid(p, quick);
    const armorSlots = ARMOR_PARTS.map((_, i) => this.slotEl(() => p.armor[i], (v) => { p.armor[i] = v; G.dressMe(); }, { cls: 'armor a' + i, accept: (c) => ITEMS[c.k].slot === i && ITEMS[c.k].armor !== undefined }));
    const trash = this.slotEl(() => null, () => {}, { cls: 'trash', accept: () => true });
    trash.addEventListener('click', () => { if (this.cursor) { this.setCursor(null); } });
    const doll = h('div', { class: 'doll' }, h('div', { class: 'armor-col' }, armorSlots), h('div', { class: 'doll-info' }, h('b', {}, G.settings.nick || 'Игрок'), h('small', { class: 'stats' }), h('div', { class: 'trash-wrap' }, h('small', {}, 'Выбросить'), trash)));
    // правая часть: крафт или творческий набор
    const right = h('div', { class: 'craft' });
    let tab = p.creative ? 'build' : 'craft';
    let search = '';
    let onlyCan = false;
    const near = this.nearStations();
    if (station) near.add(station);
    const searchEl = h('input', { class: 'search', placeholder: 'Поиск…', oninput: (e) => { search = e.target.value.toLowerCase(); drawRight(); } });
    const tabs = h('div', { class: 'tabs' });
    const list = h('div', { class: 'rlist' });
    const drawRight = () => {
      tabs.innerHTML = '';
      const T = [['craft', 'Крафт'], ...(p.creative ? CATS : [])];
      for (const [k, n] of T) tabs.append(h('button', { class: 'tab' + (k === tab ? ' on' : ''), onclick: () => { tab = k; drawRight(); } }, n));
      list.innerHTML = '';
      if (tab === 'craft') {
        list.className = 'rlist';
        list.append(h('div', { class: 'craft-where' }, `Рядом: ${near.has('bench') ? 'верстак ✓' : 'нет верстака'} · ${near.has('furnace') ? 'печь ✓' : 'нет печи'}`,
          h('label', { class: 'only' }, h('input', { type: 'checkbox', checked: onlyCan || null, onchange: (e) => { onlyCan = e.target.checked; drawRight(); } }), ' только что могу')));
        const seen = new Set();
        let shown = 0;
        const sorted = RECIPES.map((r) => [r, this.canCraft(p, r, near)]).sort((x, y) => y[1] - x[1]);
        for (const [r, can] of sorted) {
          const out = ITEMS[r.out];
          if (search && !out.name.toLowerCase().includes(search)) continue;
          if (r.dyeRecipe && p.count(r.out) === 0) continue;
          if (onlyCan && !can) continue;
          const key = r.out + JSON.stringify(r.need) + (r.color || '');
          if (seen.has(key)) continue;
          seen.add(key);
          if (++shown > 400) break;
          const needs = Object.entries(r.need).map(([k, n]) => {
            const have = k[0] === '#' ? this.countTag(p, k.slice(1)) : p.count(k);
            const name = k === '#planks' ? 'любые доски' : k === '#log' ? 'любое бревно' : k === '#stone' ? 'булыжник' : ITEMS[k].name;
            const ikey = k === '#planks' ? 'oak_planks' : k === '#log' ? 'oak_log' : k === '#stone' ? 'cobble' : k;
            return h('span', { class: 'need' + (have >= n ? ' ok' : '') }, h('img', { src: G.atlas.icon(ikey) }), `${n} ${name}`);
          });
          const where = r.at === 'bench' ? 'верстак' : r.at === 'furnace' ? 'печь' : '';
          list.append(h('div', { class: 'recipe' + (can ? ' can' : ''), onclick: (e) => { if (can) { this.craft(p, r, e.shiftKey); drawRight(); } else this.toast(!this.hasItems(p, r) ? 'Не хватает вещей' : `Нужно стоять рядом: ${where}`); } },
            h('img', { class: 'rout', src: G.atlas.icon(r.out, r.color) }),
            h('div', { class: 'rtext' }, h('b', {}, (r.n > 1 ? r.n + ' × ' : '') + out.name + (r.color ? ` (${(COLORS.find((c) => c[0] === r.color) || [])[1]})` : '')), h('div', { class: 'needs' }, needs, where ? h('span', { class: 'at' }, where) : null))));
        }
        if (!shown) list.append(h('div', { class: 'empty' }, 'Ничего не найдено'));
      } else {
        list.className = 'rlist palette';
        for (const it of Object.values(ITEMS)) {
          if (it.cat !== tab && !search) continue;
          if (search && !it.name.toLowerCase().includes(search)) continue;
          list.append(h('div', { class: 'pitem', title: it.name, onclick: (e) => {
            if (this.cursor) { this.setCursor(null); return; }
            if (e.shiftKey) { p.give(it.key, it.stack); }
            else this.setCursor({ k: it.key, n: e.button === 2 ? 1 : it.stack });
          } }, h('img', { src: G.atlas.icon(it.key) })));
        }
      }
    };
    right.append(tabs, searchEl, list);
    drawRight();
    const el = this.panel(p.creative ? 'Инвентарь — творчество' : 'Инвентарь и крафт', h('div', { class: 'invwrap' }, h('div', { class: 'left' }, doll, inv.el), right), { cls: 'inventory' });
    this.open({
      el, closeOnE: true,
      key: (e) => e.target && e.target.tagName === 'INPUT' && e.code !== 'Escape',
      refresh: () => {
        inv.slots.forEach((s) => s.fill());
        armorSlots.forEach((s) => s.fill());
        doll.querySelector('.stats').textContent = `Здоровье ${Math.ceil(p.hp)}/20 · Защита ${p.armorPoints} · Уровень ${p.level}`;
      },
    });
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
  canCraft(p, r, near) { return this.hasItems(p, r) && (!r.at || near.has(r.at)); }
  craft(p, r, all) {
    let times = all ? 64 : 1;
    const near = this.nearStations();
    while (times-- > 0 && this.canCraft(p, r, near)) {
      if (!p.creative) {
        for (const [k, n] of Object.entries(r.need)) {
          if (k[0] === '#') {
            let left = n;
            for (let i = INV - 1; i >= 0 && left > 0; i--) { const s = p.inv[i]; if (s && TAGS[k.slice(1)](s.k)) { const t = Math.min(left, s.n); s.n -= t; left -= t; if (!s.n) p.inv[i] = null; } }
          } else if (r.dyeRecipe && k === r.out) {
            const i = p.inv.findIndex((s) => s && s.k === k);
            p.inv[i] = null;
          } else p.take(k, n);
        }
      }
      const left = p.give(r.out, r.n, r.color ? { c: r.color } : {});
      if (left) G.items.drop(p.pos.x, p.pos.y + 1, p.pos.z, { k: r.out, n: left });
      if (r.dyeRecipe) break;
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
      const s = this.slotEl(() => data[i], (v) => { data[i] = v; G.chestChanged && G.chestChanged(x, y, z); }, { quick: () => { const t = data[i]; if (t) { const left = p.give(t.k, t.n, t.c ? { c: t.c } : {}); data[i] = left ? { ...t, n: left } : null; } } });
      cgrid.append(s);
      return s;
    });
    G.sfx.play('place', 'wood');
    this.open({
      el: this.panel('Сундук', h('div', { class: 'chestwrap' }, cgrid, h('div', { class: 'sep' }, 'Мои вещи'), inv.el), { cls: 'chest-panel' }),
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
      ? `Кубокрафт ${VERSION} · ${fps} к/с\nXYZ: ${p.pos.x.toFixed(1)} / ${p.pos.y.toFixed(1)} / ${p.pos.z.toFixed(1)}\nЧанков: ${G.world.chunks.size} · Существ: ${G.mobs.list.length}\nВремя: ${hours}:00 · ${G.dim === 'hell' ? 'Пекло' : 'Обычный мир'}`
      : `${fps} к/с`;
  }
}
void BY_KEY;
