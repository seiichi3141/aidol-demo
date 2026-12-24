// Talk test in three.js, played like drawn animation: 24 pictures a second, head and hair on threes, mouth and lids by their own time sheets, stands between the poses.
import * as T from 'three'; import { Model } from './model.js'; import { DT } from './hair_sim.js'; import { json, progress, sound_file } from './source.js';
const NECK = new T.Vector3(0, .15, -.45), $ = s => document.querySelector(s), rad = T.MathUtils.degToRad, Q = new URLSearchParams(location.search);
const gl = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: Q.has('test') }), scene = new T.Scene(), cam = new T.PerspectiveCamera(20, 1, .5, 60), model = new Model(); scene.background = new T.Color().setRGB(.953, .961, .969, T.SRGBColorSpace); scene.add(model); $('#stage').append(gl.domElement);
let mouth, act, sound, ctx, start = 0, frame = -1, done = 0, step = 3, take = 'a', look = [0, 0], far = 18.6, fit = 1, gust = false, playing = false, cost = 0, takes = [], out, turnNo = 0, volume = 70, muted = false, paused = false, wish = 'auto', worn = 'normal', worn_at = -99;
const size = () => { const w = innerWidth, h = innerHeight, r = Math.max(200, h - 84); gl.setPixelRatio(Math.min(devicePixelRatio, 2)); gl.setSize(w, h); cam.aspect = w / r; cam.setViewOffset(w, r, 0, 0, w, h); fit = Math.max(1, 1.1 / cam.aspect); cam.updateProjectionMatrix(); draw(); };      // the head stands above the bar; in a narrow window it is seen from farther away
/** head turned by yaw, pitch, roll (degrees) about the neck */
export const turn = (y, p, r) => { const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(rad(p), rad(y), rad(-r), 'YXZ')), o = NECK.clone().sub(NECK.clone().applyMatrix4(m)); return m.setPosition(o); };
/** place of the head at time t (seconds): quick ways between poses, then a stand */
const head = t => { const f = t * 24, P = act.poses; let r = P[0].slice(1, 4); for (const q of P.slice(1)) { if (f <= q[0]) break; const x = Math.min(1, (f - q[0]) / q[4]), e = 1 - (1 - x) ** 2.2; r = r.map((v, i) => v + (q[i + 1] - v) * e); } return turn(...r); };
const lids = f => { for (const [a, h] of act.blinks) { const k = f - a; if (k >= 0 && k < 6 + h) return k < 2 || k >= 4 + h ? .5 : 1; } return 0; };
const lips = f => { let s = 'X'; for (const [a, q] of mouth.sheet) if (a <= f) s = q; return s; };
/** 1 = the lips stay closed for a third of a second or longer (not only for an m, b or p), 2 = the line is over: the pose at the end */
const resting = f => { let a = 0, s = 'X'; for (const [b, q] of mouth.sheet) { if (b > f) return s === 'X' && b - a >= 8 ? 1 : 0; a = b; s = q; } return s === 'X' ? 2 : 0; };
/** the expression on picture f: the one that was chosen, or the one of the acting (act.faces: [picture, name]) */
const faceOf = f => { if (wish !== 'auto') return wish; let s = 'normal'; for (const [a, n] of act.faces ?? []) if (a <= f) s = n; return s; };
/** puts it on; the first two pictures of a new one have half shut lids, as drawn animation does it */
function wear(f, b = lids(f)) { const n = faceOf(f); if (n !== worn) { worn = n; worn_at = f; } model.face(n); return model.keys(b, f >= worn_at && f < worn_at + 2 && f > 1); }
const place = m => { model.matrixAutoUpdate = false; model.matrix.copy(m); model.matrixWorldNeedsUpdate = true; model.hair.last.copy(m); model.hair.show(); };
function picture(f) {      // what is drawn on picture f
  const g = f - f % step; if (g / 24 > done || f === 0) { while (done + DT <= g / 24 + 1e-6) { done += DT; model.hair.wind.set(gust ? Math.sin(done * 1.7) * 2 + 2.5 : 0, 0, gust ? Math.sin(done * 2.3) : 0); model.hair.step(head(done)); } place(head(done)); }
  const k = wear(f); model.say(lips(f), resting(f)); model.pose(k);
}
function draw() { const [a, b] = look.map(rad), at = new T.Vector3(0, 2.36, 0); cam.position.set(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)).multiplyScalar(far * fit).add(at); cam.lookAt(at); model.shared && model.seenFrom(cam); gl.render(scene, cam); }
async function ready(t) { take = t; [mouth, act] = await Promise.all(['mouth', 'act'].map(k => json(`voice/${k}_${t}.json`))); frame = -1; done = 0; worn_at = -99; const h = head(0); model.hair.reset(h); for (let i = 0; i < 120; i++) model.hair.step(h); picture(0); draw(); }
async function play(t = take) {      // the newest wish wins when several takes are chosen quickly
  const no = ++turnNo; if (!ctx) { if (navigator.audioSession) navigator.audioSession.type = 'playback'; ctx = new AudioContext(); out = ctx.createGain(); out.connect(ctx.destination); } ctx.resume(); sound?.stop(); sound = null; playing = paused = false; show(t); await ready(t); const b = await ctx.decodeAudioData(await sound_file(t)); await ctx.resume(); if (no !== turnNo) return;
  loud(); sound = ctx.createBufferSource(); sound.buffer = b; sound.connect(out); start = ctx.currentTime + .08; sound.start(start); playing = true; face();
}
/** stop where it is and go on from there: the clock of the voice stands still, and picture and hair follow it */
function pause() { if (!playing) return play(); paused = !paused; paused ? ctx.suspend() : ctx.resume(); face(); }
const face = () => { $('#go').textContent = !playing ? '再生' : paused ? '続きから' : '一時停止'; };
/** how loud: the slider (square law, as the ear hears it) times the gain that makes all takes equally loud */
function loud() { const v = muted ? 0 : volume; $('#vol').value = volume; $('#pc').textContent = v + '%'; $('#mute').textContent = v ? '音量' : '消音中'; try { localStorage.setItem('volume', volume); } catch { } if (out) out.gain.setTargetAtTime((v / 100) ** 2 * 10 ** ((takes.find(x => x.id === take)?.gain ?? 0) / 20), ctx.currentTime, .015); }
const setVolume = v => { volume = Math.max(0, Math.min(100, Math.round(v))); muted = false; loud(); };
const show = t => { for (const b of $('#takes').children) b.setAttribute('aria-pressed', b.dataset.id === t); };
function choose(n) { wish = n; for (const b of $('#faces').children) b.setAttribute('aria-pressed', b.dataset.id === n); if (!playing || paused) { const f = Math.max(0, frame); model.pose(wear(f)); worn_at = -99; model.pose(wear(f)); model.say(lips(f), resting(f)); draw(); } }
const other = d => play(takes[(takes.findIndex(x => x.id === take) + d + takes.length) % takes.length].id);
function loop() {
  requestAnimationFrame(loop); if (!playing || paused) return; const f = Math.floor((ctx.currentTime - (ctx.outputLatency || 0) - start) * 24); if (f < 0 || f === frame) return; frame = f; const u = performance.now(); picture(f); draw(); cost += (performance.now() - u - cost) * .1;
  if (f > mouth.frames + 12) { playing = false; face(); }
}
progress(p => { $('#load').textContent = `読み込み中 ${Math.round(p * 100)}%`; });
try { await model.load(); } catch (e) { $('#load').textContent = '表示できませんでした。新しいSafariかChromeで開いてください。'; throw e; } takes = await json('voice/takes.json'); await ready('a'); $('#load').hidden = true; addEventListener('resize', size); size();
for (const t of takes) { const b = document.createElement('button'); b.textContent = t.name; b.title = t.text; b.dataset.id = t.id; b.onclick = () => { b.blur(); play(t.id); }; $('#takes').append(b); } show(take);
for (const [id, name] of [['auto', 'おまかせ'], ...Object.entries(model.faces).map(([k, v]) => [k, v.name])]) { const b = document.createElement('button'); b.textContent = name; b.dataset.id = id; b.onclick = () => { b.blur(); choose(id); }; $('#faces').append(b); } choose('auto');
try { volume = +(localStorage.getItem('volume') ?? volume); } catch { } loud(); $('#bar').hidden = false; $('#go').onclick = () => { $('#go').blur(); pause(); }; $('#again').onclick = () => { $('#again').blur(); play(); }; $('#vol').oninput = e => setVolume(+e.target.value); $('#vol').onchange = e => e.target.blur(); $('#mute').onclick = () => { muted = !muted; loud(); $('#mute').blur(); };
const tellChoice = () => { $('#step').textContent = step; $('#wind').textContent = gust ? 'あり' : 'なし'; };
$('#windb').onclick = () => { gust = !gust; tellChoice(); $('#windb').blur(); }; $('#stepb').onclick = () => { step = step % 4 + 1; tellChoice(); $('#stepb').blur(); };
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase(), on = document.activeElement, slider = on === $('#vol'); if (slider && k.startsWith('arrow') || on?.tagName === 'BUTTON' && [' ', 'enter'].includes(k)) return;
  if (k === ' ') { e.preventDefault(); if (!e.repeat) pause(); } else if (k === 'r') play(); else if (k === 'arrowleft') other(-1); else if (k === 'arrowright') other(1); else if ('+=;'.includes(k)) setVolume(volume + 5); else if (k === '-') setVolume(volume - 5); else if (k === 'm') { muted = !muted; loud(); } else if (k === 'arrowup') step = Math.min(4, step + 1); else if (k === 'arrowdown') step = Math.max(1, step - 1); else if (k === 'w') gust = !gust; tellChoice();
});
const canvas = gl.domElement, fingers = new Map(), nearer = k => { far = Math.max(6, Math.min(30, far * k)); draw(); };      // one finger or the mouse turns, two fingers bring nearer
canvas.addEventListener('pointerdown', e => { fingers.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(k, e => fingers.delete(e.pointerId));
canvas.addEventListener('pointermove', e => {
  const o = fingers.get(e.pointerId); if (!o) return; const n = [e.clientX, e.clientY], F = [...fingers.values()], apart = () => { const [a, b] = [...fingers.values()]; return Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])); };
  if (F.length === 1) { fingers.set(e.pointerId, n); look = [look[0] - (n[0] - o[0]) * .3, Math.max(-40, Math.min(60, look[1] + (n[1] - o[1]) * .3))]; draw(); } else if (F.length === 2) { const d = apart(); fingers.set(e.pointerId, n); nearer(d / apart()); }
});
gl.domElement.addEventListener('wheel', e => { e.preventDefault(); nearer(e.deltaY > 0 ? 1.04 : .96); }, { passive: false });
// for checks and films: the same picture frame as godot's "shots", and single pictures of the scene
window.aidol = {
  shot(az, el, k = {}, m = 'X', px = 800, half = 4, face = 'normal') { model.mouth(m); model.face(face); gl.setPixelRatio(1); gl.setSize(px, px); const a = rad(az), b = rad(el), c = new T.OrthographicCamera(-half, half, half, -half, .5, 40), at = new T.Vector3(0, 1.8, 0); c.position.set(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)).multiplyScalar(14).add(at); c.lookAt(at); const h = turn(k.yaw ?? 0, k.pitch ?? 0, k.roll ?? 0); model.hair.reset(h); for (let i = 0; i < 400; i++) model.hair.step(h); place(h); model.pose({ ...model.keys(k.Blink ?? 0), ...k }); model.seenFrom(c); gl.render(scene, c); return gl.domElement.toDataURL('image/png'); },
  async film(t, s, w, h) { step = s; fit = 1; cam.clearViewOffset(); gl.setPixelRatio(1); gl.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); await ready(t); return mouth.frames; }, choose, worn: () => worn,
  cost: () => +cost.toFixed(1), view: () => ({ a: look[0], b: look[1], far }),
  // for recordings of the page, picture by picture: the page looks as while playing, but nothing runs by itself
  async begin(t) { playing = false; turnNo++; show(t); await ready(t); $('#go').textContent = '一時停止'; }, still(f, shown = true) { picture(f); shown && draw(); }, wind(on) { gust = on; tellChoice(); },
  look(a, b, d = far) { look = [a, b]; far = d; },
  frame(f, type = 'image/jpeg') { picture(f); draw(); return gl.domElement.toDataURL(type, .95); }
};
// which locks lie under a point of the shown picture (0..1 from the left and the top), nearest first
window.aidol.who = (x, y) => { const r = new T.Raycaster(); r.setFromCamera(new T.Vector2(x * 2 - 1, 1 - y * 2), cam); return [...new Set(r.intersectObjects(model.children.filter(o => o.isSkinnedMesh)).map(h => h.object.name + ' ' + h.distance.toFixed(2)))]; };
// loudest and mean level of what is really sent to the speakers during some milliseconds
window.aidol.level = async ms => { const a = ctx.createAnalyser(), d = new Float32Array(a.fftSize = 2048); out.connect(a); let p = 0, q = 0, n = 0; for (const e = performance.now() + ms; performance.now() < e; await new Promise(r => setTimeout(r, 20))) { a.getFloatTimeDomainData(d); for (const v of d) { p = Math.max(p, Math.abs(v)); q += v * v; n++; } } out.disconnect(a); return { peak: +p.toFixed(3), mean: +Math.sqrt(q / n).toFixed(4), take, playing, paused, frame, volume, muted, gain: +out.gain.value.toFixed(3) }; };
window.isReady = true; loop();
