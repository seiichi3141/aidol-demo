// The character: head (view-corrected as in EEVEE, shaders made from the Blender materials) and the locks on one skeleton. Same files as the Godot project.
import * as T from 'three'; import { HairSim } from './hair_sim.js'; import { json, numbers, picture } from './source.js';
const turned = a => { const b = new Uint32Array(a.length); for (let i = 0; i < a.length; i += 3) { b[i] = a[i]; b[i + 1] = a[i + 2]; b[i + 2] = a[i + 1]; } return b; };      // Godot counts triangles clockwise, WebGL the other way
export class Model extends T.Group {
  mats = []; mouths = {}; brows = {}; shutEyes = {}; hair = new HairSim(); upright = new T.Matrix4();
  async load() {
    const [H, hb, S] = await Promise.all([json('head.json'), numbers('head'), json('three_shaders.json')]), F = r => new Float32Array(hb, r[0], r[1] / 4), I = r => new Int32Array(hb, r[0], r[1] / 4), pics = {};
    this.shared = { cam_head: { value: new T.Matrix4() }, body: { value: new T.Matrix4() }, ortho: { value: false } }; for (const k of H.keys) this.shared['key_' + k.toLowerCase()] = { value: 0 }; this.keyNames = H.keys;
    for (const o of H.objects) {
      const [w, h, at, len] = o.picture, num = new T.DataTexture(new Float32Array(hb, at, len / 4), w, h, T.RGBAFormat, T.FloatType); num.minFilter = num.magFilter = T.NearestFilter; num.generateMipmaps = false; num.needsUpdate = true;
      for (const s of o.surfaces) {
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(F(s.pos), 3)); g.setAttribute('uv2', new T.BufferAttribute(F(s.uv), 2)); g.setAttribute('pid', new T.BufferAttribute(F(s.ids), 1)); g.setIndex(new T.BufferAttribute(turned(I(s.index)), 1));
        const u = { ...this.shared, numbers: { value: num } }; for (const t of s.textures) u[t] = { value: pics[t] ??= await picture('tex/' + t) };
        const q = S[s.shader], m = new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: q.vert.replace('uniform vec3 VERTEX', ''), fragmentShader: q.frag, uniforms: u, side: q.cull ? T.FrontSide : T.DoubleSide }), parts = [new T.Mesh(g, m)]; this.mats.push(m);
        if (q.clear) { m.transparent = true; m.depthWrite = false; m.depthFunc = T.EqualDepth; const d = m.clone(); d.uniforms = u; d.colorWrite = false; d.depthWrite = true; d.depthFunc = T.LessEqualDepth; parts.push(new T.Mesh(g, d)); parts[1].renderOrder = 1; parts[0].renderOrder = 2; }      // brows seen through the bangs: first only their depth, so that no layer shows through another one
        for (const x of parts) { x.frustumCulled = false; x.name = o.name; this.add(x); if (o.mouth) (this.mouths[o.mouth] ??= []).push(x); if (o.brow !== undefined) (this.brows[o.brow] ??= []).push(x); if (o.eye) (this.shutEyes[o.eye] ??= []).push(x); }
      }
    }
    this.faces = await (await fetch('faces.json', { cache: 'no-cache' })).json(); this.mouth('X'); this.face('normal'); const [D, b] = await Promise.all([json('hair.json'), numbers('hair')]), head = new T.Bone(), all = [head], sf = await json('skin_field.json'); this.hair.grid = { ...sf, data: new Float32Array(b, sf.data[0], sf.data[1] / 4) }; this.add(head); const first = [];
    const sim = [], base = [];      // what a lock hangs on or belongs to always comes before it
    for (const l of D) {
      const on = l.hang; first.push(l.glue >= 0 ? first[l.glue] : all.length); let up = on >= 0 ? all[first[on] + l.hang_at] : head, at = on >= 0 ? new T.Vector3(...D[on].joints[l.hang_at]) : new T.Vector3(); base.push(on >= 0 ? first[on] + l.hang_at : 0); const mine = [];
      for (let k = 0; k + 1 < l.joints.length; k++) { const p = new T.Vector3(...l.joints[k]), j = new T.Bone(); j.position.copy(p).sub(at); up.add(j); up = j; at = p; all.push(j); mine.push(j); }
      sim.push(mine.length ? this.hair.add(l, mine, sim[on]) : undefined);
    }
    this.updateMatrixWorld(true); const skel = new T.Skeleton(all), ink = new T.MeshBasicMaterial({ color: new T.Color(.012, .05, .04), toneMapped: false }); this.hair.begin(); const imgs = await Promise.all(D.map(l => picture('hair/' + l.name)));
    D.forEach((l, i) => { for (const w of ['mesh', 'ink']) {
      const q = l[w], g = new T.BufferGeometry(), v = (r, C) => new C(b, r[0], r[1] / 4), bo = v(q.bones, Int32Array), bi = new Uint16Array(bo.length); for (let k = 0; k < bo.length; k++) bi[k] = bo[k] > 0 ? bo[k] + first[i] - 1 : base[i];
      g.setAttribute('position', new T.BufferAttribute(v(q.pos, Float32Array), 3)); g.setAttribute('uv', new T.BufferAttribute(v(q.uv, Float32Array), 2)); g.setAttribute('skinIndex', new T.BufferAttribute(bi, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(v(q.weights, Float32Array), 4)); g.setIndex(new T.BufferAttribute(turned(v(q.index, Int32Array)), 1));
      const m = new T.SkinnedMesh(g, w === 'ink' ? ink : new T.MeshBasicMaterial({ map: imgs[i], side: T.DoubleSide, toneMapped: false })); m.frustumCulled = false; m.name = l.name; this.add(m); m.bind(skel, new T.Matrix4());
    } });
    return this;
  }
  /** the talking mouth n in the expression shown: faces.json says which drawn mouth stands for it. rest 1 = lips closed for a longer while, 2 = the line is over (faces.json may give an own mouth for it, `end`). The grin with teeth (Grin) is not used by any expression */
  say(n, rest) { const M = this.shown.mouths ?? {}; this.mouth(rest === 2 && M.end || rest && M.rest || (M[n] ?? n)); }
  /** shows one drawn mouth (X = closed); a missing one falls back to its big brother, then to the closed mouth */
  mouth(n) { if (!this.mouths[n]) n = this.mouths[n[0]] ? n[0] : 'X'; for (const k in this.mouths) for (const m of this.mouths[k]) m.visible = k === n; }
  /** one of the drawn expressions of faces.json: its brows, its closed eyes; its keys come with pose() */
  face(n) { const F = this.faces[n], b = this.brows[F.brow] ? F.brow : ''; this.shown = F; for (const k in this.brows) for (const m of this.brows[k]) m.visible = k === b; for (const k in this.shutEyes) for (const m of this.shutEyes[k]) m.visible = !!F.shut?.includes(k); }
  /** what the keys are for the expression shown: b = how far the lids are shut by a blink (eyes that the expression shuts do not blink), half = on the way into an expression */
  keys(b, half) { const F = this.shown, k = {}; if (half) b = .5; for (const n in F.keys) k[n] = F.keys[n] * (n === 'Blush' ? 1 : 1 - b); if (F.shut) { for (const s of F.shut) k['Smile' + s] = 1; b = 0; } return { ...k, Blink: b }; }
  /** shape keys by name, e.g. {Blink: .5, A: 1} */
  pose(k) { for (const n of this.keyNames) this.shared['key_' + n.toLowerCase()].value = k[n] ?? 0; }
  /** before every drawn picture: the head shaders need to know from where they are seen (Blender axes) */
  seenFrom(cam) {
    this.updateMatrixWorld(true); cam.updateMatrixWorld(true); const inv = this.matrixWorld.clone().invert(), t = inv.clone().multiply(cam.matrixWorld), e = t.elements, c = [];
    for (let i = 0; i < 4; i++) c.push(e[i * 4], -e[i * 4 + 2], e[i * 4 + 1], i === 3 ? 1 : 0); this.shared.cam_head.value.fromArray(c); this.shared.body.value.copy(inv).multiply(this.upright); this.shared.ortho.value = !!cam.isOrthographicCamera;
  }
}
