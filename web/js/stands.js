// Стойки для брони: показывают надетую на них одежду прямо в мире.
import { G } from './g.js?v=0.3.0';
import { makeStand, dressAvatar } from './mobs.js?v=0.3.0';

export class Stands {
  constructor(scene) { this.scene = scene; this.models = new Map(); this.t = 0; }

  update(dt, force) {
    this.t -= dt;
    if (this.t > 0 && !force) return;
    this.t = 0.4;
    const w = G.world;
    const seen = new Set();
    if (w) for (const c of w.chunks.values()) for (const [x, y, z, f] of c.stands || []) {
      const k = `${x},${y},${z}`;
      seen.add(k);
      let m = this.models.get(k);
      if (!m) {
        m = { av: makeStand(), sig: null };
        m.av.position.set(x + 0.5, y + 1 / 16, z + 0.5);
        m.av.rotation.y = -f * Math.PI / 2;
        this.scene.add(m.av);
        this.models.set(k, m);
      }
      const data = w.chests.get(k);
      const sig = JSON.stringify(data || null);
      if (sig !== m.sig) { m.sig = sig; dressAvatar(m.av, data || []); }
    }
    for (const [k, m] of this.models) if (!seen.has(k)) { this.scene.remove(m.av); this.models.delete(k); }
  }

  clear() { for (const m of this.models.values()) this.scene.remove(m.av); this.models.clear(); }
}
