// Pictures: a Hasse diagram (higher contains lower), and the primes of a ring in one or two variables drawn as points and curves.
const Pictures = (() => {
const NS = 'http://www.w3.org/2000/svg', svg = (t, a, p, text) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (text !== undefined) e.textContent = text; if (p) p.append(e); return e; };
const COLOR = ['#aab0b4', '#1295a3', '#7a3fa0', '#BA0C2F'], color = d => COLOR[Math.min(d, 3)]; // by the dimension of the fiber

// nodes: { el, lev } with el a DOM element. le(a, b): a is contained in b. lev is optional, 0 at the top.
// Gives a div and place(), which positions everything once the formulas have their size.
function hasse(nodes, le) {
  const lt = (a, b) => a !== b && le(a, b), lev = new Map(), up = n => { if (!lev.has(n)) lev.set(n, n.lev ?? Math.max(-1, ...nodes.filter(m => lt(n, m)).map(up)) + 1); return lev.get(n); };
  nodes.forEach(up);
  const E = nodes.flatMap(a => { const ab = nodes.filter(m => lt(a, m)); return ab.filter(b => !ab.some(m => lt(m, b))).map(b => [a, b]); });
  const rows = []; nodes.forEach(n => (rows[lev.get(n)] = rows[lev.get(n)] || []).push(n)); const C = Array.from(rows, c => c || []).filter(c => c.length);
  C.forEach((c, i) => c.forEach(n => lev.set(n, i)));
  // swap neighbors in a row while that gives fewer crossings and shorter lines
  const at = new Map(), put = c => c.forEach((n, i) => at.set(n, i - (c.length - 1) / 2)); C.forEach(put);
  const cost = () => E.reduce((k, [a, b], i) => { const d = (at.get(a) - at.get(b)) / Math.max(1, lev.get(a) - lev.get(b)); k += d * d; for (let j = i + 1; j < E.length; j++) { const [c, f] = E[j]; if (lev.get(a) === lev.get(c) && lev.get(b) === lev.get(f) && (at.get(a) - at.get(c)) * (at.get(b) - at.get(f)) < 0) k += 6; } return k; }, 0);
  for (let t = 0, best = cost(), go = true; go && t < 10; t++) { go = false; for (const c of C) for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) { [c[i], c[j]] = [c[j], c[i]]; put(c); const k = cost(); if (k < best - 1e-9) { best = k; go = true; } else { [c[i], c[j]] = [c[j], c[i]]; put(c); } } }
  const box = Object.assign(document.createElement('div'), { className: 'hasse' }), S = svg('svg', { 'aria-hidden': 'true' }, box);
  C.flat().forEach(n => box.append(n.el));
  const place = () => {
    if (!box.isConnected) return;
    const w = new Map(nodes.map(n => [n, n.el.offsetWidth])), h = new Map(nodes.map(n => [n, n.el.offsetHeight])), room = box.parentNode.clientWidth;
    const even = Math.max(...nodes.map(n => w.get(n))) + 22, many = Math.max(...C.map(c => c.length)); let x = new Map();
    if (even * many <= room) nodes.forEach(n => x.set(n, at.get(n) * even)); // the same distance everywhere, or each row as tight as it can be
    else C.forEach(c => { const s = c.reduce((a, n) => a + w.get(n) + 18, 0); let p = -s / 2; c.forEach(n => { x.set(n, p + w.get(n) / 2 + 9); p += w.get(n) + 18; }); });
    const lo = Math.min(...nodes.map(n => x.get(n) - w.get(n) / 2)), hi = Math.max(...nodes.map(n => x.get(n) + w.get(n) / 2)), W = Math.max(room, 2 * Math.max(-lo, hi) + 4), y = []; let t = 0;
    C.forEach((c, i) => { y[i] = t; t += Math.max(...c.map(n => h.get(n))) + 38; });
    box.style.width = W + 'px'; box.style.height = t - 34 + 'px'; S.setAttribute('width', W); S.setAttribute('height', t - 34); S.textContent = '';
    nodes.forEach(n => { n.el.style.left = W / 2 + x.get(n) - w.get(n) / 2 + 'px'; n.el.style.top = y[lev.get(n)] + 'px'; });
    for (const [a, b] of E) { const off = a.el.classList.contains('dim') || b.el.classList.contains('dim'); svg('line', { x1: W / 2 + x.get(a), y1: y[lev.get(a)] - 3, x2: W / 2 + x.get(b), y2: y[lev.get(b)] + h.get(b) + 2, stroke: '#8b9298', 'stroke-width': 1.3, opacity: off ? .3 : 1 }, S); }
    box.style.visibility = 'visible';
  };
  return { box, place };
}

// ---------- the primes ----------
// s is a polynomial as Macaulay2 prints it. vars are its variables, and the answer is a function of their values
function reader(s, vars) {
  if (!/^[\w\s+\-*^/().]*$/.test(s) || (s.match(/[A-Za-z]\w*/g) || []).some(v => !vars.includes(v))) return () => NaN;
  return new Function(...vars, 'return ' + s.replace(/\^/g, '**').replace(/(^|[(+*/])-/g, '$1(-1)*') + ';');
}
const near0 = v => Math.abs(v) < 1e-6;
function rootsOf(cs) { const c = cs.map(s => { const [n, d] = Galois.read(s); return Number(n) / Number(d); }); return c.length < 2 ? [] : Galois.complexRoots(c); }
// the points of a maximal ideal of Q[x, y]: roots of the two eliminants, tried in pairs
function realPoints(p, vars) {
  const F = p.s.map(s => reader(s, vars)), out = []; let L = [[]]; for (const c of p.e) { const r = rootsOf(c).filter(z => Math.abs(z[1]) < 1e-7).map(z => z[0]); L = L.flatMap(q => r.map(x => [...q, x])); }
  for (const q of L) if (q.length === vars.length && F.every(f => Math.abs(f(...q)) < 1e-5 * (1 + q.reduce((s, x) => s + x * x, 0)) ** 2) && !out.some(o => o.every((x, i) => near0(x - q[i])))) out.push(q);
  return out;
}
// the curve f = 0 in the square, by marching squares
function curve(f, R, N = 150) {
  const at = i => -R + 2 * R * (i + .137) / N, V = []; let d = '', any = 0; for (let i = 0; i <= N; i++) { V.push([]); for (let j = 0; j <= N; j++) V[i].push(f(at(i), at(j))); }
  const px = (x, y) => [210 + x * 200 / R, 210 - y * 200 / R], cut = (a, b, u, v) => { const t = u / (u - v); return px(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); };
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], v = c.map(([a, b]) => V[a][b]), P = [];
    for (let k = 0; k < 4; k++) { const l = (k + 1) % 4; if (v[k] > 0 !== v[l] > 0 && isFinite(v[k]) && isFinite(v[l])) P.push(cut(c[k].map(at), c[l].map(at), v[k], v[l])); }
    for (let k = 0; k + 1 < P.length; k += 2) { d += `M${P[k].map(n => n.toFixed(1))}L${P[k + 1].map(n => n.toFixed(1))}`; any++; }
  }
  return any ? d : '';
}
const step = R => R <= 6 ? 1 : R <= 12 ? 2 : R <= 30 ? 5 : R <= 60 ? 10 : Math.ceil(R / 50) * 10;
function frame(R, names, label) {
  const S = svg('svg', { viewBox: '0 0 420 420', role: 'img', class: 'plane', 'aria-label': label }), px = v => 210 + v * 200 / R, s = step(R);
  svg('rect', { x: 10, y: 10, width: 400, height: 400, fill: '#fff' }, S); const back = svg('g', {}, S), ax = svg('g', { stroke: '#d5d9dc', 'stroke-width': 1 }, S);
  svg('path', { d: 'M10 210H410M210 10V410', fill: 'none' }, ax);
  for (let v = s; v < R; v += s) for (const w of [v, -v]) { svg('path', { d: `M${px(w)} 206V214M206 ${px(w)}H214`, fill: 'none' }, ax); const a = { 'font-size': 12, fill: '#7d858a' }; svg('text', { x: px(w), y: 227, 'text-anchor': 'middle', ...a }, S, String(w).replace('-', '−')); svg('text', { x: 201, y: 420 - px(w) + 4, 'text-anchor': 'end', ...a }, S, String(w).replace('-', '−')); }
  svg('text', { x: 404, y: 202, 'font-size': 15, 'text-anchor': 'end', fill: '#5b625c', 'font-style': /^[a-z]/.test(names[0]) ? 'italic' : 'normal' }, S, names[0]); svg('text', { x: 218, y: 25, 'font-size': 15, fill: '#5b625c', 'font-style': /^[a-z]/.test(names[1]) ? 'italic' : 'normal' }, S, names[1]);
  return { S, back, px, py: v => 420 - px(v) };
}
const dot = (S, x, y, d, on, count) => { const g = svg('g', { class: 'pt' }, S); if (on) svg('circle', { cx: x, cy: y, r: 11, fill: 'none', stroke: '#1E1E1E', 'stroke-width': 1.5 }, g); svg('circle', { cx: x, cy: y, r: 6, fill: color(d), stroke: '#fff', 'stroke-width': 1.5 }, g); if (count) label(S, x + 10, y - 9, d); };
const label = (S, x, y, d) => { for (const h of [1, 0]) svg('text', { x, y, 'font-size': 17, 'font-weight': 600, fill: color(d), ...(h ? { stroke: '#fff', 'stroke-width': 5, 'stroke-linejoin': 'round' } : {}) }, S, d); };
const size = L => Math.min(60, Math.max(3.2, 1.25 * Math.max(0, ...L.flat().map(Math.abs))));

// spec: { p: primes, c: chain of ideals, b: generators of the ideal of the ring }, as primePicture gives it.
// opts: { vars, on: the chosen prime, spot: the chosen point, count: write the dimensions, click(point) }
function plane(spec, { vars, on, spot, count, click }) {
  const names = vars.map(v => v.replace(/_/, '')), pts = spec.p.filter(p => p.h === 2).map(p => [p, p.pts = p.pts || realPoints(p, vars)]), R = size(pts.flatMap(x => x[1]).concat(spot ? [spot] : []));
  const { S, back, px, py } = frame(R, names, 'The real points of the primes. The diagram below lists the primes.'), zero = spec.p.find(p => p.s.every(s => s === '0'));
  if (zero && (zero.d || zero === on)) svg('rect', { x: 10, y: 10, width: 400, height: 400, fill: zero.d ? color(zero.d) : '#8b9298', opacity: zero === on ? .3 : .16 }, back);
  if (zero && zero.d && count) label(S, 22, 396, zero.d);
  spec.p.filter(p => p.h === 1).sort((a, b) => a.d - b.d).forEach((p, i) => {
    p.path = p.path && p.path.R === R ? p.path : { R, d: curve(reader(p.s[0], vars), R) }; const d = p.path.d; if (!d) return;
    if (p === on) svg('path', { d, stroke: '#1E1E1E', 'stroke-width': 8, 'stroke-linecap': 'round', fill: 'none', opacity: .25 }, S);
    svg('path', { d, stroke: color(p.d), 'stroke-width': 3, 'stroke-linecap': 'round', fill: 'none' }, S);
    if (count && p.d) { const q = d.split('M').filter(Boolean).map(s => s.split('L')[0].split(',').map(Number)).filter(q => q[0] > 25 && q[0] < 390 && q[1] > 35 && q[1] < 395), far = q.sort((a, b) => Math.hypot(b[0] - 210, b[1] - 210) - Math.hypot(a[0] - 210, a[1] - 210))[0]; if (far) label(S, far[0] + 9, far[1] - 7, p.d); }
  });
  for (const [p, L] of pts) for (const [x, y] of L) if (Math.abs(x) < R && Math.abs(y) < R) dot(S, px(x), py(y), p.d, p === on, count);
  if (spot) { svg('path', { d: `M${px(spot[0]) - 8} ${py(spot[1])}h16m-8 -8v16`, stroke: '#1E1E1E', 'stroke-width': 2, fill: 'none' }, S); }
  if (click) { S.style.cursor = 'crosshair'; S.addEventListener('click', e => { const r = S.getBoundingClientRect(), g = step(R) / 2, v = [(e.clientX - r.left) * 420 / r.width, (e.clientY - r.top) * 420 / r.height].map((c, i) => Math.round((i ? 210 - c : c - 210) * R / 200 / g) * g + 0); if (v.every(c => Math.abs(c) < R)) click(v); }); }
  return S;
}
// the curve of a prime as segments in the coordinates of the plane, for the 3D picture
const segments = (p, vars, R) => (p.s.length === 1 ? curve(reader(p.s[0], vars), R, 70) : '').split('M').filter(Boolean).map(s => s.split('L').map(q => { const [x, y] = q.split(',').map(Number); return [(x - 210) * R / 200, (210 - y) * R / 200]; }));
const space = (spec, vars, on) => Space.primes(spec, { vars, on, reader, points: realPoints, color });
const fibers3 = (spec, vars, on) => { const L = spec.p.filter(p => p.h === 2).flatMap(p => p.pts = p.pts || realPoints(p, vars)), R = Math.max(2.4, size(L) * .8); return Space.fibers(spec, { vars, on, R, color, segments: p => p.seg = p.seg || segments(p, vars, R) }); };
// the monomials of a monomial ideal in two variables
function staircase(gens, names, shown) {
  const D = Math.min(14, Math.max(...gens.flat()) + 2), u = 360 / D, S = svg('svg', { viewBox: '0 0 420 420', role: 'img', class: 'plane', 'aria-label': 'The monomials in the ideal are the shaded region' }), x = a => 30 + a * u, y = b => 390 - b * u, inI = (a, b) => gens.some(g => g[0] <= a && g[1] <= b);
  for (const g of gens) svg('rect', { x: x(g[0]), y: y(D), width: x(D) - x(g[0]), height: y(g[1]) - y(D), fill: '#1295a3', opacity: 1 }, svg('g', {}, S)); S.style.setProperty('--o', 1); S.querySelectorAll('rect').forEach(r => r.setAttribute('fill', '#cfeaec'));
  let d = '', L = [...gens].sort((a, b) => a[0] - b[0]); L.forEach((g, i) => { d += (i ? `V${y(g[1])}` : `M${x(g[0])} ${y(D)}V${y(g[1])}`) + `H${x(L[i + 1] ? L[i + 1][0] : D)}`; }); svg('path', { d, fill: 'none', stroke: '#1295a3', 'stroke-width': 2 }, S);
  svg('path', { d: `M30 ${y(D)}V390H${x(D)}`, fill: 'none', stroke: '#7d858a', 'stroke-width': 1.2 }, S); for (let a = 0; a < D; a++) for (let b = 0; b < D; b++) svg('circle', { cx: x(a), cy: y(b), r: 2.6, fill: inI(a, b) ? '#1295a3' : '#9aa1a6' }, S);
  names.forEach((n, i) => svg('text', { x: i ? 14 : x(D) + 6, y: i ? y(D) - 4 : 395, 'font-size': 16, 'font-style': 'italic', fill: '#5b625c' }, S, n)); L.forEach(g => { svg('circle', { cx: x(g[0]), cy: y(g[1]), r: 5, fill: '#BA0C2F' }, S); if (L.length < 10) for (const h of [1, 0]) svg('text', { x: x(g[0]) + 9, y: y(g[1]) - 9, 'font-size': 15, 'font-style': 'italic', fill: '#BA0C2F', ...(h ? { stroke: '#cfeaec', 'stroke-width': 4 } : {}) }, S, shown[gens.indexOf(g)]); });
  return S;
}
// how many ideals of the chain are zero at the point, or null when the point is not in Spec of the ring
const fiberAt = (spec, vars, pt) => { const z = g => g.every(s => Math.abs(reader(s, vars)(...pt)) < 1e-9); return z(spec.b) ? spec.c.filter(z).length : null; };
// one variable over Q: a prime (f) is the set of roots of f in the complex plane
function complexPlane(spec, { on, count }) {
  const L = spec.p.filter(p => p.h === 1).map(p => [p, p.pts = p.pts || rootsOf(p.e[0])]), R = size(L.flatMap(x => x[1])), { S, back, px, py } = frame(R, ['Re', 'Im'], 'The roots in the complex plane of each prime. The diagram below lists the primes.'), zero = spec.p.find(p => p.h === 0 && p.s.every(s => s === '0'));
  if (zero && (zero.d || zero === on)) svg('rect', { x: 10, y: 10, width: 400, height: 400, fill: zero.d ? color(zero.d) : '#8b9298', opacity: zero === on ? .3 : .16 }, back); if (zero && zero.d && count) label(S, 22, 396, zero.d);
  for (const [p, Z] of L) Z.forEach(([x, y]) => dot(S, px(x), py(y), p.d, p === on, count)); return S;
}
// the integers: one point for each prime number, and the line for (0)
function primeLine(spec, { on, count }) {
  const val = p => Math.abs(+p.s[0]), N = [...new Set([2, 3, 5, 7, 11, 13, ...spec.p.map(val).filter(Boolean)])].sort((a, b) => a - b), W = 560, S = svg('svg', { viewBox: `0 0 ${W} 110`, role: 'img', class: 'plane', 'aria-label': 'The prime numbers as points on a line' }), x = i => 40 + i * (W - 90) / N.length, zero = spec.p.find(p => !val(p));
  if (zero === on && on) svg('line', { x1: 20, y1: 55, x2: W - 20, y2: 55, stroke: '#1E1E1E', 'stroke-width': 11, opacity: .2 }, S);
  svg('line', { x1: 20, y1: 55, x2: W - 20, y2: 55, stroke: color(zero ? zero.d : 0), 'stroke-width': 3 }, S); if (zero && zero.d && count) label(S, W - 34, 44, zero.d);
  N.forEach((n, i) => { const p = spec.p.find(p => val(p) === n), d = p ? p.d : zero ? zero.d : 0; dot(S, x(i), 55, d, p && p === on, count && p && d); svg('text', { x: x(i), y: 88, 'text-anchor': 'middle', 'font-size': 15, fill: '#5b625c' }, S, n); });
  svg('text', { x: x(N.length), y: 88, 'font-size': 15, 'text-anchor': 'middle', fill: '#5b625c' }, S, '…'); return S;
}
return { hasse, plane, complexPlane, primeLine, fiberAt, color, space, fibers3, staircase };
})();
