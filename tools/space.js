// 3D pictures: surfaces, curves and points of polynomials in three variables, fibers of a module over the plane,
// and the staircase of a monomial ideal. One WebGL canvas is used for all of them. Drag to turn it.
const Space = (() => {
let canvas, gl, prog, wrap, over, view = { a: -0.65, b: 0.42 }, scene = null;
const VS = 'attribute vec3 p,n;attribute vec4 c;uniform mat3 r;uniform float s;uniform vec3 o;varying vec3 vn;varying vec4 vc;void main(){vec3 q=r*(p-o)*s;float w=1.0+q.z*-0.16;gl_Position=vec4(q.x,q.y,-q.z*0.4,w);vn=r*n;vc=c;}';
const FS = 'precision mediump float;varying vec3 vn;varying vec4 vc;void main(){float l=length(vn)>0.1?0.45+0.55*abs(dot(normalize(vn),normalize(vec3(0.35,0.55,0.75)))):1.0;gl_FragColor=vec4(vc.rgb*l*vc.a,vc.a);}';
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
function setup() {
  if (canvas) return !!gl; canvas = document.createElement('canvas'); gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true }); if (!gl) return false;
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; }; prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog); gl.b = gl.createBuffer();
  wrap = document.createElement('div'); wrap.className = 'space'; over = document.createElement('div'); wrap.append(canvas, over); wrap.tabIndex = 0; wrap.setAttribute('role', 'img');
  let from = null; canvas.addEventListener('pointerdown', e => { from = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!from) return; turn((e.clientX - from[0]) * .009, (e.clientY - from[1]) * .009); from = [e.clientX, e.clientY]; }); for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { from = null; });
  wrap.addEventListener('keydown', e => { const d = { ArrowLeft: [-.12, 0], ArrowRight: [.12, 0], ArrowUp: [0, -.12], ArrowDown: [0, .12] }[e.key]; if (d) { e.preventDefault(); turn(...d); } }); return true;
}
const turn = (a, b) => { view.a += a; view.b = Math.max(-1.55, Math.min(1.55, view.b + b)); render(); };
// rows of the rotation: z points up on the screen when view.b = 0
const axes = () => { const [c, s, d, t] = [Math.cos(view.a), Math.sin(view.a), Math.cos(view.b), Math.sin(view.b)]; return [[c, -s, 0], [s * t, c * t, d], [-s * d, -c * d, t]]; };
const see = P => { const p = P.map((x, i) => x - scene.mid[i]), M = axes(), q = M.map(r => (r[0] * p[0] + r[1] * p[1] + r[2] * p[2]) * scene.scale), w = 1 - .16 * q[2]; return [q[0] / w, q[1] / w]; };
function render() {
  if (!scene || !canvas.isConnected) return; const W = canvas.clientWidth, D = Math.min(2, devicePixelRatio || 1); if (canvas.width !== Math.round(W * D)) canvas.width = canvas.height = Math.round(W * D);
  gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const M = axes(), u = n => gl.getUniformLocation(prog, n); gl.uniformMatrix3fv(u('r'), false, [0, 1, 2].flatMap(j => M.map(r => r[j]))); gl.uniform1f(u('s'), scene.scale); gl.uniform3fv(u('o'), scene.mid);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.b); if (scene.fresh) { gl.bufferData(gl.ARRAY_BUFFER, scene.data, gl.STATIC_DRAW); scene.fresh = false; }
  for (const [n, k, o] of [['p', 3, 0], ['n', 3, 12], ['c', 4, 24]]) { const l = gl.getAttribLocation(prog, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, k, gl.FLOAT, false, 40, o); }
  gl.depthMask(true); gl.drawArrays(gl.TRIANGLES, 0, scene.solid); gl.depthMask(false); gl.drawArrays(gl.TRIANGLES, scene.solid, scene.total - scene.solid); gl.depthMask(true);
  over.replaceChildren(...scene.labels.map(l => { const [x, y] = see(l.at), e = document.createElement('span'); e.textContent = l.text; if (l.color) e.style.color = l.color; if (l.italic) e.style.fontStyle = 'italic'; if (l.off) e.className = 'off'; if (l.side) e.className = 'side'; e.style.left = 50 + x * 50 + '%'; e.style.top = 50 - y * 50 + '%'; return e; }));
}

// ---------- building a scene ----------
const sub = (a, b) => a.map((x, i) => x - b[i]), len = a => Math.hypot(...a), unit = a => { const l = len(a) || 1; return a.map(x => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
class Scene {
  constructor(scale) { this.scale = scale; this.mid = [0, 0, 0]; this.a = []; this.b = []; this.labels = []; }
  tri(p, n, c, alpha = 1) { const T = alpha < 1 ? this.b : this.a; p.forEach((q, i) => T.push(...q, ...(n ? (Array.isArray(n[0]) ? n[i] : n) : [0, 0, 0]), ...c, alpha)); }
  quad(p, n, c, alpha) { this.tri([p[0], p[1], p[2]], n, c, alpha); this.tri([p[0], p[2], p[3]], n, c, alpha); }
  tube(p, q, r, c, k = 6) { const d = unit(sub(q, p)), e = unit(cross(d, Math.abs(d[2]) < .9 ? [0, 0, 1] : [1, 0, 0])), f = cross(d, e), at = i => { const t = 2 * Math.PI * i / k; return e.map((x, j) => x * Math.cos(t) + f[j] * Math.sin(t)); }; for (let i = 0; i < k; i++) { const u = at(i), v = at(i + 1), o = (m, w) => m.map((x, j) => x + r * w[j]); this.tri([o(p, u), o(q, u), o(q, v)], [u, u, v], c); this.tri([o(p, u), o(q, v), o(p, v)], [u, v, v], c); } }
  ball(p, r, c, k = 10) { const at = (i, j) => { const s = Math.PI * i / k, t = 2 * Math.PI * j / k; return [Math.sin(s) * Math.cos(t), Math.sin(s) * Math.sin(t), Math.cos(s)]; }, o = u => p.map((x, i) => x + r * u[i]); for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) { const Q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]; this.tri([o(Q[0]), o(Q[1]), o(Q[2])], [Q[0], Q[1], Q[2]], c); this.tri([o(Q[0]), o(Q[2]), o(Q[3])], [Q[0], Q[2], Q[3]], c); } }
  text(at, text, o = {}) { this.labels.push({ at, text, ...o }); }
  axes(R, names, lo = -R) { const g = rgb('#9aa1a6'); [0, 1, 2].forEach(i => { if (!names[i]) return; const p = [0, 0, 0], q = [0, 0, 0]; p[i] = lo; q[i] = R; this.tube(p, q, R * .006, g, 4); q[i] = R * 1.09; this.text(q, names[i], { italic: true }); }); }
  show(label) { if (!setup()) return null; scene = this; this.solid = this.a.length / 10; this.total = this.solid + this.b.length / 10; this.data = new Float32Array(this.a.concat(this.b)); this.a = this.b = null; this.fresh = true; wrap.setAttribute('aria-label', label); requestAnimationFrame(render); return wrap; }
}

// ---------- f = 0 in a cube, by marching tetrahedra ----------
const TETS = [[0, 5, 1, 6], [0, 1, 2, 6], [0, 2, 3, 6], [0, 3, 7, 6], [0, 7, 4, 6], [0, 4, 5, 6]], CORNER = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
function surface(f, R, N) {
  const at = i => -R + 2 * R * (i + .0137 * (i > 0 && i < N)) / N, X = Array.from({ length: N + 1 }, (_, i) => at(i)), V = new Float64Array((N + 1) ** 3), id = (i, j, k) => (i * (N + 1) + j) * (N + 1) + k, out = [];
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) for (let k = 0; k <= N; k++) V[id(i, j, k)] = f(X[i], X[j], X[k]) || 1e-12;
  const P = new Array(8), v = new Array(8);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) {
    let pos = 0; for (let c = 0; c < 8; c++) { const [a, b, d] = CORNER[c]; v[c] = V[id(i + a, j + b, k + d)]; if (v[c] > 0) pos++; } if (pos === 0 || pos === 8) continue;
    for (let c = 0; c < 8; c++) { const [a, b, d] = CORNER[c]; P[c] = [X[i + a], X[j + b], X[k + d]]; }
    for (const t of TETS) { const A = t.filter(c => v[c] > 0), B = t.filter(c => v[c] <= 0); if (!A.length || !B.length) continue; const m = (a, b) => { const s = v[a] / (v[a] - v[b]); return P[a].map((x, l) => x + (P[b][l] - x) * s); };
      if (A.length === 1) out.push([m(A[0], B[0]), m(A[0], B[1]), m(A[0], B[2])]); else if (B.length === 1) out.push([m(A[0], B[0]), m(A[1], B[0]), m(A[2], B[0])]);
      else { const q = [m(A[0], B[0]), m(A[0], B[1]), m(A[1], B[1]), m(A[1], B[0])]; out.push([q[0], q[1], q[2]], [q[0], q[2], q[3]]); } }
  }
  return out;
}
const grad = (f, p, h) => [0, 1, 2].map(i => { const a = [...p], b = [...p]; a[i] += h; b[i] -= h; return (f(...a) - f(...b)) / (2 * h); });
// where all of F vanish, as segments: the zeros of a second function on the surface of the first
function curve(F, R, N) {
  const near = (f, p) => Math.abs(f(...p)) <= .6 * (2 * R / N) * (len(grad(f, p, 1e-4)) + 1e-9) + 1e-9;
  for (let a = 0; a < F.length; a++) for (let b = 0; b < F.length; b++) {
    if (a === b) continue; const out = [], rest = F.filter((_, i) => i !== a && i !== b);
    for (const T of surface(F[a], R, N)) { const v = T.map(p => F[b](...p) || 1e-13), S = []; for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; if (v[i] > 0 !== v[j] > 0) { const s = v[i] / (v[i] - v[j]); S.push(T[i].map((x, l) => x + (T[j][l] - x) * s)); } } if (S.length === 2 && rest.every(f => near(f, S[0].map((x, l) => (x + S[1][l]) / 2)))) out.push(S); }
    if (out.length > 3) return out;
  }
  return [];
}

// spec as in pictures.js, for three variables. reader and points come from there
function primes(spec, { vars, on, reader, points, color }) {
  const names = vars.map(v => v.replace('_', '')), pts = spec.p.filter(p => p.h === 3).map(p => [p, p.pts = p.pts || points(p, vars)]), R = Math.min(40, Math.max(2.4, 1.3 * Math.max(0, ...pts.flatMap(x => x[1]).flat().map(Math.abs)))), S = new Scene(.66 / R);
  const shown = spec.p.filter(p => p.h === 1), many = spec.p.some(p => p.h > 1) || shown.length > 1; S.axes(R, names);
  for (const p of shown) { const f = reader(p.s[0], vars), key = 'm' + R; p[key] = p[key] || surface(f, R, 34).map(T => [T, T.map(q => unit(grad(f, q, 1e-3)))]); const c = rgb(color(p.d)); for (const [T, n] of p[key]) S.tri(T, n, c, on ? (p === on ? .85 : .16) : many ? .5 : 1); }
  for (const p of spec.p.filter(p => p.h === 2)) { const F = p.s.map(s => reader(s, vars)), key = 'm' + R; p[key] = p[key] || curve(F, R, 30); p.none = !p[key].length; const c = rgb(color(p.d)); for (const [a, b] of p[key]) S.tube(a, b, R * (p === on ? .028 : .017), c, 5); }
  for (const [p, L] of pts) for (const q of L) S.ball(q, R * (p === on ? .06 : .042), rgb(color(p.d))); return S.show('The real points of the primes, in three dimensions');
}
// over each point of the plane, the height is the dimension of the fiber
function fibers(spec, { vars, on, segments, R, color }) {
  const H = R * .55, S = new Scene(.61 / R), zero = spec.p.find(p => p.h === 0 && p.s.every(s => s === '0')), g = rgb('#c9ced2'), fl = (x, y) => [x, y, 0], names = vars.map(v => v.replace('_', '')), base = zero ? zero.d : 0; S.axes(R, names); const lift = 0;
  const top = Math.max(1, ...spec.p.map(p => p.d)); S.mid = [0, 0, H * top * .42]; S.tube([0, 0, 0], [0, 0, H * top * 1.12], R * .005, rgb('#9aa1a6'), 4); for (let d = 1; d <= top; d++) S.text([0, 0, H * d], String(d), { color: '#5b625c', side: true });
  S.quad([fl(-R, -R), fl(R, -R), fl(R, R), fl(-R, R)], [0, 0, 1], g, .3); if (base) S.quad([[-R, -R, H * base], [R, -R, H * base], [R, R, H * base], [-R, R, H * base]], [0, 0, 1], rgb(color(base)), .45);
  for (const p of spec.p.filter(p => p.h === 1)) { const c = rgb(color(p.d)); for (const [a, b] of segments(p)) { S.tube([...a, lift], [...b, lift], R * (p === on ? .022 : .012), c, 5); if (p.d > base) { const n = unit([b[1] - a[1], a[0] - b[0], 0]); S.quad([[...a, H * base], [...b, H * base], [...b, H * p.d], [...a, H * p.d]], n, c, .5); S.tube([...a, H * p.d], [...b, H * p.d], R * .009, c, 4); } } }
  for (const p of spec.p.filter(p => p.h === 2)) for (const [x, y] of p.pts || []) { const c = rgb(color(p.d)); S.ball([x, y, lift], R * .032, c); if (p.d) { S.tube([x, y, 0], [x, y, H * p.d], R * (p === on ? .034 : .022), c, 8); S.ball([x, y, H * p.d], R * .04, c); } }
  return S.show('The dimension of the fiber as a height over the plane');
}
// the monomials not in a monomial ideal in three variables, as unit cubes
function staircase(gens, names, shown) {
  const D = Math.min(12, Math.max(...gens.flat()) + 1), S = new Scene(1.12 / D), out = (a, b, c) => a >= 0 && b >= 0 && c >= 0 && a < D && b < D && c < D && !gens.some(g => g[0] <= a && g[1] <= b && g[2] <= c), C = ['#8fd0d6', '#2f9ba6', '#c9e8ea'].map(rgb), m = D * .42, q = (a, b, c) => [a - m, b - m, c - m];
  const edge = (p, r) => S.tube(p, r, D * .0035, rgb('#1f6a72'), 4);
  for (let a = 0; a < D; a++) for (let b = 0; b < D; b++) for (let c = 0; c < D; c++) { if (!out(a, b, c)) continue;
    const F = [[[1, 0, 0], [q(a + 1, b, c), q(a + 1, b + 1, c), q(a + 1, b + 1, c + 1), q(a + 1, b, c + 1)], 0], [[0, 1, 0], [q(a, b + 1, c), q(a + 1, b + 1, c), q(a + 1, b + 1, c + 1), q(a, b + 1, c + 1)], 1], [[0, 0, 1], [q(a, b, c + 1), q(a + 1, b, c + 1), q(a + 1, b + 1, c + 1), q(a, b + 1, c + 1)], 2]];
    for (const [n, P, k] of F) if (!out(a + n[0], b + n[1], c + n[2])) { S.quad(P, [0, 0, 0], C[k]); for (let i = 0; i < 4; i++) edge(P[i], P[(i + 1) % 4]); } }
  [0, 1, 2].forEach(i => { const p = [0, 0, 0], r = [0, 0, 0]; r[i] = D + .5; S.tube(q(...p), q(...r), D * .005, rgb('#7d858a'), 4); r[i] = D + .95; S.text(q(...r), names[i], { italic: true }); });
  gens.forEach((g, i) => { S.ball(q(...g), D * .021, rgb('#BA0C2F')); if (gens.length < 9) S.text(q(...g), shown[i], { color: '#BA0C2F', off: true }); }); if (view.stairs !== true) { view = { a: Math.PI + .78, b: .6, stairs: true }; } return S.show('The staircase of the ideal: a cube for each monomial that is not in it');
}
const usual = () => { if (view.stairs) view = { a: -0.65, b: 0.42 }; };
return { primes: (...a) => { usual(); return primes(...a); }, fibers: (...a) => { usual(); return fibers(...a); }, staircase, render };
})();
