// Небо: день и ночь, круглое солнце и луна, звёзды, мягкие облака, туман. В Пекле — красная мгла.
import * as THREE from 'three';
import { G, DAY_LEN } from './g.js?v=0.4.0';

function glowTex(inner, outer, size = 128, craters = false) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, inner); gr.addColorStop(0.35, inner); gr.addColorStop(0.42, outer); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  if (craters) {
    g.fillStyle = 'rgba(150,160,190,0.55)';
    for (const [x, y, r] of [[0.44, 0.42, 0.06], [0.56, 0.55, 0.04], [0.47, 0.6, 0.03]]) { g.beginPath(); g.arc(x * size, y * size, r * size, 0, 7); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

function cloudTex() {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 70; i++) {
    const x = rnd() * S, y = rnd() * S, r = 20 + rnd() * 50;
    for (let k = 0; k < 6; k++) {
      const ox = x + (rnd() - 0.5) * r * 1.6, oy = y + (rnd() - 0.5) * r * 0.7, rr = r * (0.5 + rnd() * 0.6);
      for (const [dx, dy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
        const gr = g.createRadialGradient(ox + dx, oy + dy, 0, ox + dx, oy + dy, rr);
        gr.addColorStop(0, 'rgba(255,255,255,0.55)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        g.fillRect(ox + dx - rr, oy + dy - rr, rr * 2, rr * 2);
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

const C = (h) => new THREE.Color(h);
const DAY = C(0x7cc0ff), NIGHT = C(0x0a1030), DUSK = C(0xff9a62), HORIZON_DAY = C(0xc8e6ff);

const PALE = new THREE.Color(0x9aa0a0);

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.g = new THREE.Group();
    scene.add(this.g);
    const sprite = (tex, s) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, fog: false, transparent: true })); m.scale.set(s, s, 1); m.renderOrder = -5; return m; };
    this.sun = sprite(glowTex('#fffbe0', 'rgba(255,220,120,0.35)'), 120);
    this.moon = sprite(glowTex('#e8eeff', 'rgba(170,190,255,0.2)', 128, true), 70);
    this.g.add(this.sun, this.moon);
    const n = 900, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      pos.set([Math.cos(a) * r * 380, Math.abs(u) * 380, Math.sin(a) * r * 380], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false }));
    this.g.add(this.stars);
    this.cloudT = cloudTex();
    this.cloudT.repeat.set(3, 3);
    this.clouds = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshBasicMaterial({ map: this.cloudT, transparent: true, depthWrite: false, opacity: 0.85, fog: false }));
    this.clouds.rotation.x = -Math.PI / 2;
    this.clouds.renderOrder = -1;
    scene.add(this.clouds);
    this.bg = new THREE.Color();
    scene.background = this.bg;
  }

  // t — время суток 0..1 (0 рассвет, 0.25 полдень, 0.5 закат, 0.75 полночь)
  update(dt, cam) {
    const t = ((G.time / DAY_LEN) % 1 + 1) % 1;
    const sh = G.mats.shared;
    const dist = (G.settings.dist + 0.5) * 16;
    this.g.position.copy(cam.position);
    const hell = G.dim === 'hell';
    const under = G.player && G.player.headInWater;
    const inLava = G.player && G.player.inLava && G.player.headInWater === false && G.world && G.world.block(Math.floor(cam.position.x), Math.floor(cam.position.y), Math.floor(cam.position.z)).lava;
    const end = G.dim === 'end';
    this.sun.visible = this.moon.visible = this.clouds.visible = !hell && !end;
    this.stars.visible = !hell;
    if (end) {
      // Эндермир: тёмно-фиолетовое небо, звёзды всегда видны
      this.bg.set(0x140c1f);
      sh.uFog.value.set(0x1c1129);
      sh.uDay.value = 0.55;
      sh.uFogNear.value = dist * 0.5; sh.uFogFar.value = dist * 0.98;
      sh.uBright.value = 0.1;
      this.stars.material.opacity = 1;
    } else if (hell) {
      this.bg.set(0x3a0d0a);
      sh.uFog.value.set(0x4a120c);
      sh.uDay.value = 0.42;
      sh.uFogNear.value = dist * 0.2; sh.uFogFar.value = dist * 0.95;
      sh.uBright.value = 0.06;
    } else {
      const a = t * Math.PI * 2;
      const sy = Math.sin(a), sx = Math.cos(a);
      this.sun.position.set(sx * 300, sy * 300, 60);
      this.moon.position.set(-sx * 300, -sy * 300, -60);
      const day = Math.max(0, Math.min(1, sy * 2.2 + 0.35));
      const dusk = Math.max(0, 1 - Math.abs(sy) * 4) * (sy > -0.25 ? 1 : 0);
      this.bg.copy(NIGHT).lerp(DAY, day).lerp(DUSK, dusk * 0.55);
      sh.uFog.value.copy(this.bg).lerp(HORIZON_DAY, day * 0.35).lerp(DUSK, dusk * 0.3);
      sh.uDay.value = 0.16 + day * 0.84;
      sh.uFogNear.value = dist * 0.55; sh.uFogFar.value = dist * 0.98;
      sh.uBright.value = 0.03;
      this.stars.material.opacity = Math.max(0, 1 - day * 2.2);
      this.clouds.material.opacity = 0.25 + day * 0.65;
      this.clouds.material.color.setScalar(0.35 + day * 0.65);
      this.clouds.position.set(cam.position.x, 140, cam.position.z);
      this.cloudT.offset.set((cam.position.x / 1600 * 3) + G.time * 0.0009, -(cam.position.z / 1600 * 3));
    }
    // ночное зрение: всё видно даже в темноте
    if (G.player && G.player.nightVision) { sh.uBright.value = Math.max(sh.uBright.value, 0.55); sh.uDay.value = Math.max(sh.uDay.value, 0.75); }
    // Седой лес — серая дымка
    if (!hell && !end && G.world && G.player && !under) {
      const c = G.world.gen.column(Math.floor(G.player.pos.x), Math.floor(G.player.pos.z));
      if (c.biome === 'pale') { sh.uFog.value.lerp(PALE, 0.7); sh.uFogNear.value *= 0.55; }
    }
    if (under) {
      this.bg.set(0x1b3f7a);
      sh.uFog.value.set(0x1b3f7a);
      sh.uFogNear.value = 1; sh.uFogFar.value = 22;
    }
    if (inLava) {
      sh.uFog.value.set(0xff5a10); sh.uFogNear.value = 0; sh.uFogFar.value = 2.5;
    }
    this.scene.fog = null;
  }
}
