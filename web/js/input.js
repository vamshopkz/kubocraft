// Управление: клавиатура+мышь на компьютере, джойстик и кнопки на телефоне.
import { G } from './g.js?v=0.4.0';

// телефон/планшет — когда главный «указатель» палец. Ноутбук с сенсорным экраном считается компьютером.
export const isTouch = matchMedia('(pointer: coarse)').matches || (!matchMedia('(pointer: fine)').matches && 'ontouchstart' in window);

// колёсико мыши или тачпад? Тачпад даёт плавные мелкие шаги и сдвиги вбок.
function isTrackpad(e) {
  if (e.ctrlKey) return false;               // щипок — не трогаем
  if (e.deltaX) return true;
  if (e.wheelDeltaY !== undefined && e.wheelDeltaY !== 0) return e.wheelDeltaY === -3 * e.deltaY || Math.abs(e.wheelDeltaY) % 120 !== 0;
  return e.deltaMode === 0 && Math.abs(e.deltaY) < 40 && !Number.isInteger(e.deltaY);
}

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mx = 0; this.my = 0;
    this.lmb = false; this.rmb = false; this.lmbP = false; this.rmbP = false;
    this.wheel = 0;
    this.locked = false;
    this.lastSpace = 0; this.lastW = 0;
    this.flyToggle = false; this.sprintTap = false;
    this.touch = { move: null, look: null, mx: 0, my: 0, lx: 0, ly: 0, jump: false, sneak: false, down: false, hold: false, tap: false, holdT: 0, attackP: false };
    this.enabled = false;

    addEventListener('keydown', (e) => this.onKey(e, true));
    addEventListener('keyup', (e) => this.onKey(e, false));
    canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      if (!this.locked && !isTouch) { this.lock(); this.drag = { b: e.button }; return; }
      if (e.button === 0) { this.lmb = true; this.lmbP = true; }
      if (e.button === 2) { this.rmb = true; this.rmbP = true; }
      if (e.button === 1) { e.preventDefault(); G.ui && G.ui.pickBlock(); }
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.lmb = false; if (e.button === 2) this.rmb = false; this.drag = null; });
    addEventListener('mousemove', (e) => {
      // мышь «захвачена» — крутим камеру; не захвачена (браузер не дал) — крутим, пока кнопка зажата
      if (this.locked || (this.drag && this.enabled && G.playing && !G.ui.anyOpen())) { this.mx += e.movementX; this.my += e.movementY; }
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    // два пальца по тачпаду — поворот камеры; колёсико мыши — выбор предмета
    addEventListener('wheel', (e) => {
      if (!this.enabled || !G.playing || G.ui.anyOpen() || isTouch) return;
      e.preventDefault();
      const pad = G.settings.pad !== false && isTrackpad(e);
      if (pad) {
        const k = 1.6 * (G.settings.padInv ? -1 : 1);
        this.mx -= e.deltaX * k; this.my -= e.deltaY * k;
        this.padT = performance.now();
      } else if (performance.now() - (this.padT || 0) > 250) {
        this.wheelAcc = (this.wheelAcc || 0) + e.deltaY;
        if (Math.abs(this.wheelAcc) >= 30 || e.deltaMode) { this.wheel += Math.sign(this.wheelAcc); this.wheelAcc = 0; }
      }
    }, { passive: false });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked && this.enabled && G.playing && !G.ui.anyOpen()) G.ui.openPause();
    });
    if (isTouch) this.setupTouch();
  }

  lock() { if (!isTouch && this.canvas.requestPointerLock) { try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch { /* браузер не дал */ } } }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }

  onKey(e, down) {
    const k = e.code;
    if (G.ui && G.ui.onKey(e, down)) return;
    if (!this.enabled) return;
    if (down) {
      if (k === 'Space' && !this.keys.has('Space')) {
        const now = performance.now();
        if (now - this.lastSpace < 300) this.flyToggle = true;
        this.lastSpace = now;
      }
      if (k === 'KeyW' && !this.keys.has('KeyW')) {
        const now = performance.now();
        if (now - this.lastW < 280) this.sprintTap = true;
        this.lastW = now;
      }
      this.keys.add(k);
      if (['Space', 'Tab', 'Slash', 'F3', 'F5'].includes(k)) e.preventDefault();
    } else {
      this.keys.delete(k);
      if (k === 'KeyW') this.sprintTap = false;
    }
  }

  setupTouch() {
    const t = this.touch;
    const el = document.getElementById('touch');
    el.classList.add('on');
    const stick = el.querySelector('.stick'), knob = el.querySelector('.knob');
    const R = 56;
    const area = this.canvas;
    area.addEventListener('touchstart', (e) => {
      if (!this.enabled) return;
      for (const tc of e.changedTouches) {
        if (tc.clientX < innerWidth * 0.4 && !t.move) {
          t.move = { id: tc.identifier, x: tc.clientX, y: tc.clientY };
          stick.style.left = tc.clientX - R + 'px'; stick.style.top = tc.clientY - R + 'px';
          stick.classList.add('on');
        } else if (!t.look) {
          t.look = { id: tc.identifier, x: tc.clientX, y: tc.clientY, sx: tc.clientX, sy: tc.clientY, t: performance.now(), moved: false };
          t.holdT = 0;
        }
      }
      e.preventDefault();
    }, { passive: false });
    area.addEventListener('touchmove', (e) => {
      for (const tc of e.changedTouches) {
        if (t.move && tc.identifier === t.move.id) {
          let dx = tc.clientX - t.move.x, dy = tc.clientY - t.move.y;
          const d = Math.hypot(dx, dy);
          if (d > R) { dx *= R / d; dy *= R / d; }
          t.mx = dx / R; t.my = -dy / R;
          knob.style.transform = `translate(${dx}px,${dy}px)`;
        } else if (t.look && tc.identifier === t.look.id) {
          t.lx += tc.clientX - t.look.x; t.ly += tc.clientY - t.look.y;
          t.look.x = tc.clientX; t.look.y = tc.clientY;
          if (Math.hypot(tc.clientX - t.look.sx, tc.clientY - t.look.sy) > 12) t.look.moved = true;
        }
      }
      e.preventDefault();
    }, { passive: false });
    const end = (e) => {
      for (const tc of e.changedTouches) {
        if (t.move && tc.identifier === t.move.id) { t.move = null; t.mx = t.my = 0; knob.style.transform = ''; stick.classList.remove('on'); }
        else if (t.look && tc.identifier === t.look.id) {
          const dtm = performance.now() - t.look.t;
          if (!t.look.moved && dtm < 300) t.tap = true;
          t.look = null; t.hold = false;
        }
      }
    };
    area.addEventListener('touchend', end);
    area.addEventListener('touchcancel', end);
    const btn = (sel, on, off) => {
      const b = el.querySelector(sel);
      b.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); on(); b.classList.add('down'); }, { passive: false });
      b.addEventListener('touchend', (e) => { e.preventDefault(); off && off(); b.classList.remove('down'); }, { passive: false });
    };
    btn('.b-jump', () => { t.jump = true; const now = performance.now(); if (now - this.lastSpace < 300) this.flyToggle = true; this.lastSpace = now; }, () => { t.jump = false; });
    btn('.b-sneak', () => { t.sneak = !t.sneak; el.querySelector('.b-sneak').classList.toggle('active', t.sneak); });
    btn('.b-down', () => { t.down = true; }, () => { t.down = false; });
    btn('.b-hit', () => { t.attackP = true; t.hitHeld = true; }, () => { t.hitHeld = false; });
  }

  // собрать всё в одно состояние на кадр
  read(dt) {
    const k = this.keys, t = this.touch;
    const sens = (G.settings ? G.settings.sens : 1) * 0.0022;
    const s = {
      moveX: (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0),
      moveY: (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0),
      jump: k.has('Space') || t.jump,
      sneak: k.has('ShiftLeft') || k.has('ShiftRight') || t.sneak,
      down: t.down,
      sprint: k.has('ControlLeft') || k.has('KeyR') || this.sprintTap,
      lookX: this.mx * sens, lookY: this.my * sens,
      attack: this.lmb, attackPressed: this.lmbP,
      use: this.rmb, usePressed: this.rmbP,
      flyToggle: this.flyToggle,
      autoJump: isTouch,
    };
    if (isTouch) {
      s.moveX = s.moveX || t.mx; s.moveY = s.moveY || t.my;
      if (Math.hypot(t.mx, t.my) > 0.95) s.sprint = true;
      s.lookX += t.lx * 0.0055 * (G.settings ? G.settings.sens : 1); s.lookY += t.ly * 0.0055 * (G.settings ? G.settings.sens : 1);
      t.lx = t.ly = 0;
      // долгое нажатие — ломать, короткое — ставить
      if (t.look && !t.look.moved) { t.holdT += dt; if (t.holdT > 0.32) t.hold = true; }
      if (t.look && t.look.moved && t.holdT < 0.32) t.holdT = 0;
      s.attack = s.attack || t.hold || t.hitHeld;
      s.attackPressed = s.attackPressed || t.attackP || (t.hold && t.holdT - dt <= 0.32);
      s.usePressed = s.usePressed || t.tap;
      s.use = s.use || t.tap;
      t.tap = false; t.attackP = false;
    }
    this.mx = this.my = 0;
    this.lmbP = this.rmbP = false;
    this.flyToggle = false;
    return s;
  }
}
