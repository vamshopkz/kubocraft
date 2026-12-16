// Кубокрафт — запуск игры и главный цикл.
import * as THREE from 'three';
import { G, DAY_LEN } from './g.js?v=0.4.1';
import { BLOCKS, BY_KEY, ITEMS } from './blocks.js?v=0.4.1';
import { loadAtlas } from './atlas.js?v=0.4.1';
import { makeMaterials } from './mesher.js?v=0.4.1';
import { Gen, H, SEA } from './worldgen.js?v=0.4.1';
import { World, rleEncode, rleDecode, key as ckey } from './world.js?v=0.4.1';
import { Player } from './player.js?v=0.4.1';
import { Input, isTouch } from './input.js?v=0.4.1';
import { UI } from './ui.js?v=0.4.1';
import { Sky } from './sky.js?v=0.4.1';
import { SFX } from './sfx.js?v=0.4.1';
import { Items } from './items.js?v=0.4.1';
import { Mobs, makeAvatar, dressAvatar, animateAvatar } from './mobs.js?v=0.4.1';
import { Net } from './net.js?v=0.4.1';
import * as store from './storage.js?v=0.4.1';
import { hashStr } from './noise.js?v=0.4.1';
import { VERSION } from './version.js?v=0.4.1';
import { structName } from './structures.js?v=0.4.1';
import { Stands } from './stands.js?v=0.4.1';
import { Social } from './social.js?v=0.4.1';
import { Falling, Tnt, Spawners, soak } from './mech.js?v=0.4.1';
import { Shots } from './shots.js?v=0.4.1';
import { Ender } from './ender.js?v=0.4.1';

THREE.ColorManagement.enabled = false;
const params = new URLSearchParams(location.search);

// ---------- сцена ----------
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setPixelRatio(Math.min(devicePixelRatio, isTouch ? 1.25 : 1.5));
renderer.autoClear = false;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, 1, 0.05, 1000);
scene.add(camera);
const amb = new THREE.AmbientLight(0xffffff, 0.7);
const sunL = new THREE.DirectionalLight(0xffffff, 0.6);
sunL.position.set(0.4, 1, 0.3);
scene.add(amb, sunL);
const handScene = new THREE.Scene();
const handCam = new THREE.PerspectiveCamera(70, 1, 0.01, 10);
handScene.add(new THREE.AmbientLight(0xffffff, 0.75));
const hl = new THREE.DirectionalLight(0xffffff, 0.5); hl.position.set(0.3, 1, 0.5); handScene.add(hl);
Object.assign(G, { renderer, scene, camera, store, sfx: SFX });

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = handCam.aspect = w / h;
  camera.updateProjectionMatrix(); handCam.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

G.settings = store.loadSettings();
if (!G.settings.nick) { G.settings.nick = 'Игрок' + (100 + Math.floor(Math.random() * 900)); store.saveSettings(G.settings); }

G.applySettings = () => {
  const s = G.settings;
  camera.fov = s.fov; camera.updateProjectionMatrix();
  SFX.setVolume(s.vol, s.music);
};

// ---------- обводка блока и трещины ----------
const outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)), new THREE.LineBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.55 }));
outline.visible = false;
scene.add(outline);
const crackTex = [];
for (let s = 0; s < 6; s++) {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(20,10,0,0.8)'; g.lineWidth = 1.4;
  let seed = 3;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i <= s * 2 + 1; i++) {
    g.beginPath(); let x = 16, y = 16; g.moveTo(x, y);
    for (let k = 0; k < 3 + s; k++) { x += (rnd() - 0.5) * 14; y += (rnd() - 0.5) * 14; g.lineTo(x, y); }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.NoColorSpace;
  crackTex.push(t);
}
const crack = new THREE.Mesh(new THREE.BoxGeometry(1.006, 1.006, 1.006), new THREE.MeshBasicMaterial({ map: crackTex[0], transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
crack.visible = false;
scene.add(crack);
G.setOutline = (t) => {
  outline.visible = !!t && G.view !== 2;
  if (t) {
    const b = t.b;
    if (b.shape === 'slab') { outline.scale.set(1, 0.5, 1); outline.position.set(t.x + 0.5, t.y + ((t.v >> 12) & 1 ? 0.75 : 0.25), t.z + 0.5); }
    else if (b.shape === 'cross' || b.shape === 'torch') { outline.scale.set(0.6, b.shape === 'torch' ? 0.7 : 0.9, 0.6); outline.position.set(t.x + 0.5, t.y + (b.shape === 'torch' ? 0.35 : 0.45), t.z + 0.5); }
    else { outline.scale.set(1, 1, 1); outline.position.set(t.x + 0.5, t.y + 0.5, t.z + 0.5); }
  }
};
G.setCrack = (p, t) => {
  crack.visible = p > 0 && !!t;
  if (crack.visible) { crack.position.set(t.x + 0.5, t.y + 0.5, t.z + 0.5); crack.material.map = crackTex[Math.min(5, Math.floor(p * 6))]; }
};

// ---------- рука с предметом ----------
let handMesh = null, handKey = '';
const handArm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.7), new THREE.MeshLambertMaterial({ color: 0xe6b48a }));
handScene.add(handArm);
function updateHand(dt) {
  const p = G.player;
  const s = p.held;
  const k = s ? s.k + (s.c || '') : '';
  if (k !== handKey) {
    handKey = k;
    if (handMesh) handScene.remove(handMesh);
    handMesh = s ? G.items.itemMesh(s, 1.45) : null;
    if (handMesh) handScene.add(handMesh);
  }
  const bob = G.settings.bob ? Math.sin(p.walkDist * 2.2) * 0.03 : 0;
  const sw = Math.sin(Math.min(1, p.swing) * Math.PI);
  const eat = p.eatT > 0 ? Math.sin(p.eatT * 18) * 0.04 : 0;
  const base = new THREE.Vector3(0.6, -0.5 + bob + eat, -1.0);
  handArm.visible = !handMesh;
  handArm.position.set(0.5, -0.55 + bob - sw * 0.1, -0.7 + sw * 0.15);
  handArm.rotation.set(-0.3 - sw * 0.8, 0.15, 0);
  if (handMesh) {
    handMesh.position.copy(base).add(new THREE.Vector3(-sw * 0.25, sw * 0.12 + Math.abs(bob), sw * 0.1));
    handMesh.rotation.set(-sw * 1.1, ITEMS[s.k].block !== undefined ? 0.75 : -0.4, ITEMS[s.k].block !== undefined ? 0 : 0.2);
  }
  // освещение руки по времени суток
  const lum = G.dim === 'hell' ? 0.6 : G.mats.shared.uDay.value;
  handScene.children[0].intensity = 0.25 + lum * 0.6;
}

// ---------- мой вид со стороны ----------
let myAvatar = null;
G.dressMe = () => {
  if (!myAvatar) { myAvatar = makeAvatar({ nick: '' }); scene.add(myAvatar); }
  dressAvatar(myAvatar, G.player.armor);
  G.ui.refresh();
  if (G.net) G.net.send({ t: 'armor', a: G.player.armor });
};

// ---------- миры ----------
G.blockColors = [];
async function boot() {
  G.ui = new UI();
  G.ui.loading('Загружаю картинки…', 0);
  G.atlas = await loadAtlas((f) => G.ui.loading('Загружаю картинки…', f));
  G.mats = makeMaterials(G.atlas.texture);
  computeColors();
  G.sky = new Sky(scene);
  G.items = new Items(scene, G.atlas);
  G.mobs = new Mobs(scene);
  G.stands = new Stands(scene);
  G.falling = new Falling(scene);
  G.tnt = new Tnt(scene);
  G.spawners = new Spawners();
  G.shots = new Shots(scene);
  G.ender = new Ender();
  G.soak = soak;
  G.input = new Input(canvas);
  G.net = new Net();
  G.social = new Social();
  G.ui.socialBadge();
  G.applySettings();
  addEventListener('pointerdown', () => { SFX.init(); SFX.setVolume(G.settings.vol, G.settings.music); }, { once: true });
  addEventListener('keydown', () => { SFX.init(); SFX.setVolume(G.settings.vol, G.settings.music); }, { once: true });
  startPanorama();
  G.ui.loading(null);
  if (params.get('demo')) {
    await G.createWorld({ name: 'Демо', mode: params.get('mode') || 'survival', type: 'normal', seed: params.get('seed') || 'kubik', demo: true });
  } else G.ui.openTitle();
  requestAnimationFrame(loop);
}

function computeColors() {
  const g = G.atlas.canvas.getContext('2d', { willReadFrequently: true });
  const T = G.atlas.tile;
  for (const b of BLOCKS) {
    if (!b || !b.id) continue;
    const [x, y] = G.atlas.tiles[b.tex.top] || [0, 0];
    const d = g.getImageData(x, y, T, T).data;
    let r = 0, gg = 0, bb = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 100) { r += d[i]; gg += d[i + 1]; bb += d[i + 2]; n++; }
    G.blockColors[b.id] = n ? [r / n, gg / n, bb / n] : [128, 128, 128];
  }
}

function makeGen(meta, dim) { return new Gen(meta.seedNum, dim === 'hell' || dim === 'end' ? dim : meta.type); }
const DIM_LOADING = { hell: 'Спускаюсь в Пекло…', end: 'Лечу в Эндермир…' };

let pano = null;
function startPanorama() {
  const meta = { seedNum: hashStr('kubocraft-menu-3'), type: 'normal' };
  const gen = makeGen(meta, 'overworld');
  const sp = gen.findSpawn();
  pano = { world: new World({ gen, dim: 'overworld', scene, atlas: G.atlas, mats: G.mats }), x: sp.x, z: sp.z, y: sp.y + 14, a: 0 };
  G.world = pano.world; G.dim = 'overworld'; G.time = DAY_LEN * 0.12;
}
function stopPanorama() { if (pano) { pano.world.dispose(); pano = null; } }

G.createWorld = async (st) => {
  const seedStr = (st.seed || '').trim() || String(Math.floor(Math.random() * 1e9));
  const seedNum = /^-?\d+$/.test(seedStr) ? (+seedStr >>> 0) : hashStr(seedStr);
  const gen = new Gen(seedNum, st.type);
  const meta = {
    id: 'w' + Date.now().toString(36), name: (st.name || 'Мир').slice(0, 32), seed: seedStr, seedNum, mode: st.hardcore ? 'survival' : st.mode, type: st.type,
    diff: st.hardcore ? 'hard' : (st.diff || 'normal'), hardcore: !!st.hardcore,
    created: Date.now(), played: Date.now(), time: DAY_LEN * 0.03, spawn: gen.findSpawn(), player: null, dim: 'overworld', chests: {}, pending: {}, version: VERSION,
  };
  if (st.demo) { meta.id = 'demo'; G.demo = true; }
  else await store.putWorld(meta);
  return G.startWorld(meta.id, st.demo ? meta : null);
};

G.startWorld = async (id, metaIn) => {
  G.ui.close(true);
  G.ui.loading('Создаю мир…', 0);
  const meta = metaIn || await store.getWorld(id);
  if (!meta) { G.ui.loading(null); G.ui.openTitle(); return; }
  stopPanorama();
  G.meta = meta;
  G.time = meta.time || 0;
  G.player = new Player();
  G.player.mode = meta.mode;
  if (meta.player) G.player.load(meta.player);
  else { const s = meta.spawn; G.player.pos.set(s.x, s.y, s.z); starterKit(G.player); }
  G.player.mode = meta.mode;
  await enterDim(meta.dim || 'overworld');
  return true;
};

// в творческом режиме руки пустые: все блоки берутся из инвентаря (E)
function starterKit(p) { void p; }

async function enterDim(dim) {
  const meta = G.meta;
  G.dim = dim; meta.dim = dim;
  let saved = new Map();
  if (G.guestChunks) saved = G.guestChunks[dim] || new Map();
  else if (!G.demo) saved = await store.loadChunks(meta.id, dim);
  const w = new World({ gen: makeGen(meta, dim), dim, scene, atlas: G.atlas, mats: G.mats, saved });
  w.onFall = (v, x, y, z) => G.falling.start(v, x, y, z);
  const chests = (meta.chests || {})[dim] || {};
  for (const [k, v] of Object.entries(chests)) w.chests.set(k, v);
  w.onSet = (x, y, z, v) => G.net && G.net.send({ t: 'b', d: dim, x, y, z, v });
  G.dims[dim] = w;
  G.world = w;
  // правки друга в этом измерении, пока нас тут не было
  for (const [x, y, z, v] of (meta.pending && meta.pending[dim]) || []) w.saved.set && applyFar(w, x, y, z, v);
  if (meta.pending) meta.pending[dim] = [];
  G.mobs.clear(); G.items.clear(); G.shots.clear();
  G.loadingWorld = true;
  G.playing = false;
  G.ui.loading(DIM_LOADING[dim] || 'Строю мир…', 0);
}

// поставить блок в чанк, который сейчас не загружен
function applyFar(w, x, y, z, v) {
  const c = w.chunk(x >> 4, z >> 4);
  if (c) { w.set(x, y, z, v & 4095, v >> 12, { remote: true, noFall: true }); return; }
  const k = ckey(x >> 4, z >> 4);
  const data = w.saved.has(k) ? rleDecode(w.saved.get(k)) : w.gen.generate(x >> 4, z >> 4);
  data[(y * 16 + (z & 15)) * 16 + (x & 15)] = v;
  w.saved.set(k, rleEncode(data));
}

function finishLoading() {
  G.loadingWorld = false;
  const p = G.player;
  // не застрять в блоке
  for (let i = 0; i < 80; i++) {
    const ok = [0, 1].every((dy) => !BLOCKS[G.world.get(Math.floor(p.pos.x), Math.floor(p.pos.y) + dy, Math.floor(p.pos.z))].solid);
    if (ok) break;
    p.pos.y += 1;
  }
  G.ui.loading(null);
  document.body.classList.add('playing');
  G.playing = true; G.paused = false;
  G.input.enabled = true;
  G.ui.close(true);
  G.ui.refresh();
  G.dressMe();
  if (!isTouch) G.input.lock();
  if (!G.welcomed) { G.welcomed = true; G.ui.addChat(null, isTouch ? 'Добро пожаловать в Кубокрафт! Кнопка справа от вещей — инвентарь, «Чат» сверху — чат.' : 'Добро пожаловать в Кубокрафт! E — инвентарь, T — чат, /помощь — команды.', true); }
}

G.save = async () => {
  if (!G.meta || G.demo || G.guestChunks) return;
  const meta = G.meta;
  meta.player = G.player.save();
  meta.time = G.time;
  meta.played = Date.now();
  meta.chests = meta.chests || {};
  for (const [dim, w] of Object.entries(G.dims)) {
    meta.chests[dim] = Object.fromEntries(w.chests);
    await store.saveChunks(meta.id, dim, w.modifiedChunks());
  }
  await store.putWorld(meta);
};

G.exitWorld = async () => {
  G.ui.close(true);
  G.ui.loading('Сохраняю…', 1);
  await G.save();
  if (G.net && G.net.connected) G.net.leave();
  for (const w of Object.values(G.dims)) w.dispose();
  G.dims = {}; G.world = null; G.meta = null; G.playing = false; G.guestChunks = null; G.demo = false;
  document.body.classList.remove('playing');
  G.mobs.clear(); G.items.clear(); G.stands.clear(); G.falling.clear(); G.tnt.clear(); G.shots.clear(); G.ui.bossBar(null);
  G.input.enabled = false; G.input.unlock();
  if (myAvatar) myAvatar.visible = false;
  G.ui.loading(null);
  startPanorama();
  G.ui.openTitle();
};

G.changeDim = async (dim, pos) => {
  await G.save();
  const old = G.world;
  old.onSet = null;
  if (!G.demo && !G.guestChunks) await store.saveChunks(G.meta.id, G.dim, old.modifiedChunks());
  else if (G.guestChunks) G.guestChunks[G.dim] = old.modifiedChunks();
  old.dispose();
  delete G.dims[G.dim];
  G.player.pos.set(pos.x, pos.y, pos.z);
  G.player.vel.set(0, 0, 0);
  await enterDim(dim);
};

// ---------- порталы ----------
G.buildPortal = (h) => {
  const w = G.world, p = G.player;
  const ox = h.x + h.nx, oy = h.y + h.ny, oz = h.z + h.nz;
  const alongX = Math.abs(Math.sin(p.yaw)) < 0.707;
  const O = BY_KEY.obsidian.id, P = BY_KEY.portal.id;
  for (let a = -1; a <= 2; a++) for (let y = 0; y <= 4; y++) {
    const x = alongX ? ox + a : ox, z = alongX ? oz : oz + a;
    const edge = a === -1 || a === 2 || y === 0 || y === 4;
    w.set(x, oy + y, z, edge ? O : P);
  }
  G.sfx.play('portal');
  G.ui.toast('Портал открыт! Зайди в него и постой пару секунд.');
};
G.travelPortal = async () => {
  const p = G.player;
  if (G.dim === 'end') return;
  const to = G.dim === 'hell' ? 'overworld' : 'hell';
  G.sfx.play('portal');
  const x = Math.floor(p.pos.x), z = Math.floor(p.pos.z);
  await G.changeDim(to, { x: x + 0.5, y: 70, z: z + 0.5 });
  G.afterLoad = () => {
    const w = G.world;
    let y;
    if (to === 'hell') {
      for (y = 40; y < 95; y++) if (w.get(x, y, z) === 0 && w.get(x, y + 1, z) === 0 && BLOCKS[w.get(x, y - 1, z)].solid) break;
      if (y >= 95) {
        y = 64;
        for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) { w.set(x + dx, y - 1, z + dz, BY_KEY.pekelnik.id); for (let dy = 0; dy < 4; dy++) w.set(x + dx, y + dy, z + dz, 0); }
      }
    } else {
      y = H - 1;
      while (y > 1 && !BLOCKS[w.get(x, y, z)].solid) y--;
      y++;
    }
    p.pos.set(x + 0.5, y, z + 0.5);
    // обратный портал рядом, если его нет
    let has = false;
    for (let dy = -3; dy <= 4 && !has; dy++) for (let dz = -6; dz <= 6 && !has; dz++) for (let dx = -6; dx <= 6; dx++) if (BLOCKS[w.get(x + dx, y + dy, z + dz)].portal) { has = true; break; }
    if (!has) {
      for (let a = -1; a <= 2; a++) w.set(x + a, y - 1, z + 2, BY_KEY.obsidian.id);
      G.buildPortal({ x: x, y: y - 1, z: z + 2, nx: 0, ny: 1, nz: 0 });
    }
  };
};

// ---------- команды чата ----------
G.command = (line) => {
  const [cmd, ...a] = line.trim().split(/\s+/);
  const p = G.player;
  const say = (t) => G.ui.addChat(null, t, true);
  const c = (cmd || '').toLowerCase();
  if (['помощь', 'help', '?'].includes(c)) {
    say('Команды: /время день|ночь, /режим творчество|выживание, /тп x y z, /дом, /семя, /дай <предмет> [сколько], /найти деревня|шахта|ледниковая шахта|шахта стража|город|крепость');
  } else if (['время', 'time'].includes(c)) {
    const m = { день: 0.03, утро: 0.03, полдень: 0.25, вечер: 0.48, ночь: 0.55, полночь: 0.75 };
    const v = m[a[0]] ?? (+a[0] / 24);
    if (isNaN(v)) return say('Напиши: /время день');
    const cur = Math.floor(G.time / DAY_LEN);
    G.time = (cur + 1) * DAY_LEN + v * DAY_LEN;
    if (G.net && G.net.role === 'host') G.net.send({ t: 'time', time: G.time });
    say('Время изменено');
  } else if (G.meta.hardcore && ['режим', 'mode', 'gamemode', 'тп', 'tp', 'дай', 'give', 'время', 'time'].includes(c)) {
    say('В хардкоре эта команда не работает — всё по-честному!');
  } else if (['режим', 'mode', 'gamemode'].includes(c)) {
    const m = /^(т|c|creative|1)/i.test(a[0] || '') ? 'creative' : 'survival';
    if (G.net && G.net.role === 'guest') return say('Режим меняет хозяин мира');
    p.mode = m; G.meta.mode = m; if (m === 'survival') p.flying = false;
    G.ui.refresh();
    say(m === 'creative' ? 'Режим: Творчество' : 'Режим: Выживание');
  } else if (['тп', 'tp'].includes(c)) {
    const [x, y, z] = a.map(Number);
    if ([x, y, z].some(isNaN)) return say('Напиши: /тп 100 80 -20');
    p.pos.set(x, y, z); p.vel.set(0, 0, 0); p.fallStart = null;
  } else if (['дом', 'home', 'спавн'].includes(c)) {
    const s = p.spawn || G.meta.spawn;
    if (G.dim !== 'overworld') G.changeDim('overworld', s); else p.pos.set(s.x, s.y, s.z);
  } else if (['найти', 'find', 'locate', 'где'].includes(c)) {
    const q = a.join(' ').toLowerCase();
    if (!q) return say('Напиши: /найти деревня, /найти шахта, /найти ледниковая шахта, /найти шахта стража, /найти город, /найти рабочая шахта, /найти крепость');
    if (G.dim !== 'overworld') return say('Постройки ищутся в обычном мире');
    let test = null;
    if (/город/.test(q)) test = (s) => s.kind === 'city';
    else if (/крепост|портал|энд/.test(q)) test = (s) => s.kind === 'stronghold';
    else if (/деревн/.test(q)) test = (s) => s.kind === 'village';
    else if (/шахт|рудник/.test(q)) {
      const ice = /ледн|лед|лёд/.test(q), deep = /страж|вард/.test(q);
      const type = ice && deep ? 'ice_deep' : ice ? 'ice' : deep ? 'deep' : null;
      const ab = /забро/.test(q) ? false : /рабоч|кур/.test(q) ? true : null;
      test = (s) => s.kind === 'mine' && (!type || s.type === type) && (ab === null || s.active === ab);
    }
    if (!test) return say('Не понял, что искать. Пример: /найти город');
    const s = G.world.gen.findNearest(test, p.pos.x, p.pos.z);
    if (!s) return say('Поблизости такого нет — отойди подальше и спроси ещё раз');
    const dx = s.x - p.pos.x, dz = s.z - p.pos.z;
    const DIRS = ['на север', 'на северо-восток', 'на восток', 'на юго-восток', 'на юг', 'на юго-запад', 'на запад', 'на северо-запад'];
    const dir = DIRS[((Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) % 8) + 8) % 8];
    const y = s.kind === 'village' ? G.world.gen.column(s.x, s.z).h + 1 : s.y + 1;
    say(`${structName(s)}: x ${s.x}, y ${y}, z ${s.z} — ${Math.round(Math.hypot(dx, dz))} блоков ${dir}.${p.creative ? ` Перенестись: /тп ${s.x} ${y} ${s.z}` : ''}`);
  } else if (['семя', 'seed', 'зерно'].includes(c)) {
    say('Зерно мира: ' + G.meta.seed);
  } else if (['дай', 'give'].includes(c)) {
    if (!p.creative) return say('Команда /дай работает в творческом режиме');
    const q = (a[0] || '').toLowerCase();
    const it = ITEMS[q] || Object.values(ITEMS).find((x) => x.name.toLowerCase() === a.slice(0, a.length - (isNaN(+a[a.length - 1]) ? 0 : 1)).join(' ').toLowerCase()) || Object.values(ITEMS).find((x) => x.name.toLowerCase().includes(q));
    if (!it) return say('Не нашёл такой предмет');
    const n = +a[a.length - 1] || it.stack;
    p.give(it.key, n);
    say(`Выдано: ${it.name} × ${n}`);
  } else if (['кубокрафт', 'радуга'].includes(c)) {
    // тайная команда
    const cols = ['red', 'orange', 'yellow', 'lime', 'green', 'cyan', 'blue', 'purple'];
    const x0 = Math.floor(p.pos.x), y0 = Math.floor(p.pos.y), z0 = Math.floor(p.pos.z) - 6;
    cols.forEach((col, i) => { for (let a2 = 0; a2 <= 180; a2 += 4) { const r = 12 - i, ang = a2 * Math.PI / 180; G.world.set(x0 + Math.round(Math.cos(ang) * r), y0 + Math.round(Math.sin(ang) * r), z0, BY_KEY['fluff_' + col].id); } });
    say('🌈'.length ? 'Радуга!' : '');
  } else say('Нет такой команды. /помощь — список.');
};

// ---------- сеть: что пришло от друга ----------
const SHIRTS = [0x3fae8c, 0xd8603a, 0x4a7ad8, 0xc8b030, 0x9a4ac8, 0x3ac8d8, 0xd84a8a, 0x6a9a3a];
const friendGhost = (key) => {
  const f = G.net.player(key);
  if (!f.avatar) {
    const i = [...G.net.players.keys()].indexOf(key);
    f.avatar = makeAvatar({ nick: f.nick, shirt: SHIRTS[Math.max(0, i) % SHIRTS.length], pants: 0x3a3a48, hair: 0x2a1a0a });
    scene.add(f.avatar);
  }
  return f;
};
let guestBuf = null;
G.onNet = (m, key) => {
  const n = G.net;
  switch (m.t) {
    case 'b': {
      const w = G.dims[m.d];
      if (w && w.chunk(m.x >> 4, m.z >> 4)) w.set(m.x, m.y, m.z, m.v & 4095, m.v >> 12, { remote: true, noFall: true });
      else if (w) applyFar(w, m.x, m.y, m.z, m.v);
      else if (G.meta) { (G.meta.pending[m.d] = G.meta.pending[m.d] || []).push([m.x, m.y, m.z, m.v]); }
      break;
    }
    case 'p': {
      const f = friendGhost(key);
      f.pos = { x: m.x, y: m.y, z: m.z }; f.yaw = m.yaw; f.dim = m.d; f.walk = m.w; f.swing = m.s; f.held = m.h;
      break;
    }
    case 'armor': { const f = friendGhost(key); dressAvatar(f.avatar, m.a); break; }
    case 'time': G.time = m.time; break;
    case 'chest': { const w = G.dims[m.d]; if (w) w.chests.set(m.k, m.data); if (G.meta) { G.meta.chests[m.d] = G.meta.chests[m.d] || {}; G.meta.chests[m.d][m.k] = m.data; } break; }
    // гость получает мир хозяина
    case 'world': guestBuf = { info: m, chunks: { overworld: new Map(), hell: new Map(), end: new Map() }, chests: m.chests || {} }; G.ui.loading('Получаю мир друга…', 0.1); break;
    case 'ch': if (guestBuf) guestBuf.chunks[m.d].set(m.k, Uint16Array.from(atob(m.data).match(/[\s\S]{2}/g) || [], (s) => s.charCodeAt(0) | (s.charCodeAt(1) << 8))); break;
    case 'ready': if (guestBuf) startGuest(guestBuf); guestBuf = null; break;
    default: break;
  }
  void n;
};

function b64(u16) {
  let s = '';
  for (let i = 0; i < u16.length; i++) s += String.fromCharCode(u16[i] & 255, u16[i] >> 8);
  return btoa(s);
}
G.sendWorldTo = async (peer) => {
  const n = G.net, meta = G.meta;
  const send = (m) => n.sendTo(peer, m);
  if (!meta) return;
  await G.save();
  const chests = {};
  for (const [d, w] of Object.entries(G.dims)) chests[d] = Object.fromEntries(w.chests);
  send({ t: 'world', seedNum: meta.seedNum, seed: meta.seed, type: meta.type, mode: meta.mode === 'spectator' ? 'survival' : meta.mode, diff: meta.diff, hardcore: meta.hardcore, dragonDead: !!meta.dragonDead, time: G.time, spawn: { x: G.player.pos.x + 1, y: G.player.pos.y + 0.5, z: G.player.pos.z }, dim: G.dim, chests });
  for (const dim of ['overworld', 'hell', 'end']) {
    const map = G.dims[dim] ? G.dims[dim].modifiedChunks() : (G.demo ? new Map() : await store.loadChunks(meta.id, dim));
    for (const [k, v] of map) send({ t: 'ch', d: dim, k, data: b64(v) });
  }
  send({ t: 'ready' });
  send({ t: 'armor', a: G.player.armor });
};
async function startGuest(buf) {
  const m = buf.info;
  if (G.playing) { for (const w of Object.values(G.dims)) w.dispose(); G.dims = {}; G.playing = false; }
  stopPanorama();
  G.guestChunks = buf.chunks;
  G.meta = { id: 'guest', name: 'Мир друга', seed: m.seed, seedNum: m.seedNum, type: m.type, mode: m.mode, diff: m.diff, hardcore: m.hardcore, dragonDead: m.dragonDead, spawn: m.spawn, chests: buf.chests, pending: {}, time: m.time };
  G.time = m.time;
  G.player = new Player();
  G.player.mode = m.mode;
  G.player.pos.set(m.spawn.x, m.spawn.y, m.spawn.z);
  starterKit(G.player);
  await enterDim(m.dim);
}
G.chestChanged = (x, y, z) => {
  if (!G.net || !G.net.connected) return;
  const k = `${x},${y},${z}`;
  G.net.send({ t: 'chest', d: G.dim, k, data: G.world.chests.get(k) });
};
G.structureAt = (x, z, y) => (G.world && G.world.gen.structureAt ? G.world.gen.structureAt(x, z, y) : null);

// ---------- главный цикл ----------
let last = performance.now(), fpsN = 0, fpsT = 0, fps = 60, sendT = 0, saveT = 0;
const tmpV = new THREE.Vector3();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  fpsN++; fpsT += dt; if (fpsT >= 1) { fps = fpsN; fpsN = 0; fpsT = 0; }

  if (pano) {
    pano.a += dt * 0.05;
    camera.position.set(pano.x, pano.y, pano.z);
    camera.rotation.set(-0.18, pano.a, 0, 'YXZ');
    pano.world.update(pano.x, pano.z, 5, 8);
    G.time += dt * 2;
    G.sky.update(dt, camera);
    renderer.clear();
    renderer.render(scene, camera);
    return;
  }
  if (!G.world || !G.player) { renderer.clear(); renderer.render(scene, camera); return; }
  const p = G.player;
  const dist = G.settings.dist;

  if (G.loadingWorld) {
    const pending = G.world.update(p.pos.x, p.pos.z, Math.min(dist, 3), 40);
    const need = 2;
    let ready = 0, total = 0;
    const pcx = Math.floor(p.pos.x / 16), pcz = Math.floor(p.pos.z / 16);
    for (let dz = -need; dz <= need; dz++) for (let dx = -need; dx <= need; dx++) { total++; const c = G.world.chunk(pcx + dx, pcz + dz); if (c && !c.dirty) ready++; }
    G.ui.loading(DIM_LOADING[G.dim] || 'Строю мир…', ready / total);
    if (ready === total || pending === 0) { if (G.afterLoad) { G.afterLoad(); G.afterLoad = null; } finishLoading(); }
    camera.position.set(p.pos.x, p.pos.y + 1.6, p.pos.z);
    G.sky.update(dt, camera);
    renderer.clear(); renderer.render(scene, camera);
    return;
  }

  const inp = G.input.read(dt);
  const active = G.playing && !G.paused && !G.ui.anyOpen();
  if (G.input.wheel) { if (active) G.ui.wheel(G.input.wheel); G.input.wheel = 0; }
  if (active || (G.net && G.net.connected && G.playing)) {
    const pi = active ? inp : { moveX: 0, moveY: 0, lookX: 0, lookY: 0 };
    p.update(dt, pi);
    G.time += dt;
    G.mobs.update(dt);
    G.items.update(dt);
    G.falling.update(dt); G.tnt.update(dt); G.spawners.update(dt); G.shots.update(dt); G.ender.update(dt);
    G.world.tick(dt, p.pos.x, p.pos.z);
  }
  G.world.update(p.pos.x, p.pos.z, dist, 7);
  G.stands.update(dt);
  SFX.musicTick(dt);

  // камера
  const eye = p.eyePos();
  const bobY = G.settings.bob && p.onGround ? Math.abs(Math.sin(p.walkDist * 2.2)) * 0.05 : 0;
  camera.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
  const view = G.view || 0;
  if (view === 0) camera.position.set(eye.x, eye.y + bobY, eye.z);
  else {
    const d = p.lookDir().multiplyScalar(view === 1 ? -1 : 1);
    let k = 0.3;
    while (k < 4 && !BLOCKS[G.world.get(Math.floor(eye.x + d.x * k), Math.floor(eye.y + d.y * k), Math.floor(eye.z + d.z * k))].solid) k += 0.2;
    camera.position.set(eye.x + d.x * (k - 0.3), eye.y + d.y * (k - 0.3), eye.z + d.z * (k - 0.3));
    if (view === 2) camera.lookAt(eye);
  }
  if (myAvatar) {
    myAvatar.visible = view !== 0 && !p.dead;
    myAvatar.position.set(p.pos.x, p.pos.y - (p.sneak ? 0.15 : 0), p.pos.z);
    myAvatar.rotation.y = p.yaw;
    myAvatar.userData.head.rotation.x = -p.pitch * 0.6;
    animateAvatar(myAvatar, p.walkDist, Math.sin(Math.min(1, p.swing) * Math.PI));
  }
  // друг
  const n = G.net;
  if (n && n.connected) {
    sendT -= dt;
    if (sendT <= 0) { sendT = 0.1; n.send({ t: 'p', x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2), yaw: +p.yaw.toFixed(2), d: G.dim, w: +p.walkDist.toFixed(2), s: +p.swing.toFixed(2), h: p.held ? p.held.k : null }); }
    if (n.role === 'host') { n._tt = (n._tt || 0) - dt; if (n._tt <= 0) { n._tt = 5; n.send({ t: 'time', time: G.time }); } }
    for (const f of n.players.values()) {
      if (!f.avatar || !f.pos) continue;
      f.avatar.visible = f.dim === G.dim;
      tmpV.set(f.pos.x, f.pos.y, f.pos.z);
      f.avatar.position.lerp(tmpV, Math.min(1, dt * 12));
      f.avatar.rotation.y = f.yaw;
      animateAvatar(f.avatar, f.walk || 0, Math.sin(Math.min(1, f.swing || 0) * Math.PI));
    }
  }
  // свет для существ и вещей
  const day = G.mats.shared.uDay.value;
  amb.intensity = 0.25 + day * 0.55; sunL.intensity = 0.15 + day * 0.5;
  G.sky.update(dt, camera);
  G.ui.updateMap(); G.ui.drawFx();
  G.ui.updateDebug(fps);
  saveT += dt;
  if (saveT > 60) { saveT = 0; G.save(); }

  renderer.clear();
  renderer.render(scene, camera);
  if (view === 0 && !p.dead) {
    updateHand(dt);
    renderer.clearDepth();
    renderer.render(handScene, handCam);
  }
}

addEventListener('visibilitychange', () => { if (document.hidden && G.playing) G.save(); });
addEventListener('beforeunload', () => { if (G.playing) G.save(); });

boot().catch((e) => { console.error(e); document.body.insertAdjacentHTML('beforeend', `<pre class="fatal">Ошибка: ${e.message}</pre>`); });
void SEA;
