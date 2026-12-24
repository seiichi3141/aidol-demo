// Hair that swings lock by lock (the same calculation as godot/hair_sim.gd; change both).
import { Vector3, Quaternion, Matrix4 } from 'three';
export const DT = 1 / 120;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** distance outside a plain solid for skull, jaw and neck (head axes) */
export function outside(x, y, z) { const a = (Math.hypot(x / 1.66, (y - 2.75) / 1.85, (z + .15) / 1.85) - 1) * 1.7; return y < 1.4 ? Math.min(a, Math.hypot(x, z + .35) - .72) : a; }
export class HairSim {
  beat = 1.25; calm = .34; tipLate = .72; weight = .45; most = .55; together = .7; wind = new Vector3(); nearSkin = .30; locks = []; last = new Matrix4();
  /** distance from the real skin, from the grid made in Blender */
  skin(x, y, z) {
    const G = this.grid, [a, m, c] = G.n, b = a * m, u = clamp((x - G.origin[0]) / G.step, 0, a - 1.001), v = clamp((y - G.origin[1]) / G.step, 0, m - 1.001), w = clamp((z - G.origin[2]) / G.step, 0, c - 1.001), X = u | 0, Y = v | 0, Z = w | 0, f = u - X, g = v - Y, h = w - Z, i = X + a * Y + b * Z, D = G.data, L = (p, q, t) => p + (q - p) * t;
    return L(L(L(D[i], D[i + 1], f), L(D[i + a], D[i + a + 1], f), g), L(L(D[i + b], D[i + b + 1], f), L(D[i + a + b], D[i + a + b + 1], f), g), h);
  }
  /** l.on = the lock it springs from (or none), l.hang_at = the joint there */
  add(l, bones, on) {
    const P = l.joints.map(q => new Vector3(...q)), n = P.length - 1, L = l.free, w = 2 * Math.PI * this.beat * Math.sqrt(3 / clamp(L, .35, 5)), W = [];
    for (const [at, s] of [[P[n < 2 ? n : Math.ceil(n * .5)], w], [P[n], w * this.tipLate]]) {
      const o = outside(at.x, at.y, at.z), g = new Vector3(outside(at.x + .01, at.y, at.z) - o, outside(at.x, at.y + .01, at.z) - o, outside(at.x, at.y, at.z + .01) - o).normalize();
      W.push({ at, arm: at.clone().sub(P[0]), w: s, x: at.clone(), v: new Vector3(), out: g, room: clamp(o - .05, 0, 9), bend: new Vector3() });
    }
    this.locks.push({ name: l.name, on, k: l.hang_at, at: P.map(q => q.clone()), phi: P.slice(1).map(() => new Vector3()), bones, P, n, L, W, most: this.most * clamp(L / 2.2, .4, 1), near: [], bend: [new Vector3(), new Vector3()], gap: P.map(q => Math.min(this.skin(q.x, q.y, q.z), this.nearSkin) - .015), R: P.slice(1).map(() => new Quaternion()) });
    return this.locks.at(-1);
  }
  /** the turn of every joint for a lock with its two bends, beginning with the turn of what it hangs on */
  turns(l, from) { for (let k = 0; k < l.n; k++) { const s = (k + .5) / l.n, u = smooth(.25, 1, s), w = l.on ? smooth(0, .7, s) : smooth(-.15, .55, s), r = l.phi[k].copy(from).multiplyScalar(1 - smooth(0, .7, s)).addScaledVector(l.bend[0], w * (1 - u)).addScaledVector(l.bend[1], 1.25 * u), a = r.length(); a > 1e-6 ? l.R[k].setFromAxisAngle(r.clone().divideScalar(a), a) : l.R[k].identity(); } }
  begin() {
    const K = this.locks;
    K.forEach((a, i) => { a.near = K.map((b, j) => [a.W[0].at.distanceToSquared(b.W[0].at) + .5 * a.W[1].at.distanceToSquared(b.W[1].at), j]).filter(q => q[1] !== i).sort((p, q) => p[0] - q[0]).slice(0, 6).filter(q => q[0] < 1).map(q => K[q[1]]); });
    this.reset(new Matrix4());
  }
  reset(t) { this.last.copy(t); for (const l of this.locks) for (const q of l.W) { q.x.copy(q.at).applyMatrix4(t); q.v.set(0, 0, 0); } }
  /** one step of DT with the head at t */
  step(t) {
    const down = new Vector3(0, -1, 0), tilt = down.clone().sub(down.clone().transformDirection(t)), home = new Vector3(), was = new Vector3(), wind = this.wind;
    for (const l of this.locks) {
      const g = this.weight * l.L * clamp(l.L / 1.5, .3, 1);
      for (const q of l.W) {
        home.copy(q.at).applyMatrix4(t); was.copy(q.at).applyMatrix4(this.last); const k = q.w * q.w, c = 2 * this.calm * q.w;
        for (const a of ['x', 'y', 'z']) { const hv = (home[a] - was[a]) / DT; q.v[a] += ((home[a] + tilt[a] * g - q.x[a]) * k + (hv * .6 - q.v[a]) * c + wind[a]) * DT; q.x[a] += q.v[a] * DT; }
      }
    }
    this.last.copy(t);
  }
  /** hands the bends to the bones (once per shown picture) */
  show() {
    const inv = this.last.clone().invert(), d = new Vector3(), r = new Vector3(), m = new Vector3(), up = new Quaternion();
    for (const l of this.locks) for (const q of l.W) {
      d.copy(q.x).applyMatrix4(inv).sub(q.at); const inward = -d.dot(q.out); if (inward > q.room) d.addScaledVector(q.out, inward - q.room);
      q.bend.crossVectors(q.arm, d).divideScalar(Math.max(q.arm.lengthSq(), .04)); const s = q.bend.length(); s > 1e-6 ? q.bend.multiplyScalar(l.most * Math.tanh(s / l.most) / s) : q.bend.set(0, 0, 0);
    }
    for (let go = 0; go < 2; go++) {      // twice, so that it spreads
      for (const l of this.locks) for (let k = 0; k < 2; k++) { l.bend[k].copy(l.W[k].bend); if (l.near.length) { m.set(0, 0, 0); for (const j of l.near) m.add(j.W[k].bend); l.bend[k].lerp(m.divideScalar(l.near.length), this.together); } }
      for (const l of this.locks) for (let k = 0; k < 2; k++) l.W[k].bend.copy(l.bend[k]);
    }
    for (const l of this.locks) {
      const root = l.at[0].copy(l.P[0]), from = new Vector3(); up.identity(); if (l.on) { const o = l.on; up.copy(o.R[l.k]); root.sub(o.P[l.k]).applyQuaternion(up).add(o.at[l.k]); from.copy(o.phi[l.k]); }      // springs from another lock and goes with it
      this.turns(l, from); const S = (p, x, y, z) => this.skin(p.x + x, p.y + y, p.z + z), h = .05;
      for (let go = 0; go < 5; go++) {      // keep the whole line of the lock outside of the skin
        const at = root.clone(); let worst = .004, w = null, wk = 0;
        for (let k = 0; k < l.n; k++) { at.add(d.copy(l.P[k + 1]).sub(l.P[k]).applyQuaternion(l.R[k])); const miss = l.gap[k + 1] - S(at, 0, 0, 0); if (miss > worst) { worst = miss; w = at.clone(); wk = k; } }
        if (!w) break;
        r.set(S(w, h, 0, 0) - S(w, -h, 0, 0), S(w, 0, h, 0) - S(w, 0, -h, 0), S(w, 0, 0, h) - S(w, 0, 0, -h)).normalize().multiplyScalar(worst * 1.3); const arm = w.sub(root), fix = m.crossVectors(arm, r).divideScalar(Math.max(arm.lengthSq(), .04)), low = wk < l.n * .5; l.bend[0].addScaledVector(fix, low ? 1.5 : .8); l.bend[1].addScaledVector(fix, low ? .3 : 1); this.turns(l, from);
      }
      for (let k = 0; k < l.n; k++) { l.at[k + 1].copy(l.P[k + 1]).sub(l.P[k]).applyQuaternion(l.R[k]).add(l.at[k]); l.bones[k].quaternion.copy(up.invert()).multiply(l.R[k]); up.copy(l.R[k]); }
    }
  }
}
