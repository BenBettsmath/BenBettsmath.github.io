// Finite groups in plain JavaScript. A Group has n elements numbered 0, ..., n-1, with 0 the identity.
//   mul(i, j), inv[i], label(i) (TeX), gens (numbers of the generators), names (letters for the generators, or null)
//   perms[i] when the elements are permutations, parent and emb when it is a subgroup of parent
// Every algorithm uses only mul and inv, so a new way to build a group needs nothing else.
const Groups = (() => {
class GroupError extends Error {}
const MAX = 5040;

class Group {
  constructor(n, mul, o) {
    Object.assign(this, { n, names: null, perms: null, parent: null, emb: null, tex: '' }, o);
    if (n <= 1500) { const t = this.table = new Uint16Array(n * n); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) t[i * n + j] = mul(i, j); this.mul = (i, j) => t[i * n + j]; } else this.mul = mul;
    this.inv = new Uint16Array(n); this.ord = new Uint16Array(n);
    for (let i = 0; i < n; i++) { let k = 1, p = 0, x = i; while (x) { p = x; x = this.mul(x, i); k++; } this.ord[i] = k; this.inv[i] = p; }
    if (!this.gens) this.gens = smallGens(this);
  }
  pow(x, k) { k = ((k % this.ord[x]) + this.ord[x]) % this.ord[x]; let y = 0; while (k--) y = this.mul(y, x); return y; }
  conj(g, x) { return this.mul(this.mul(g, x), this.inv[g]); }
  label(i) { return this.lab ? this.lab(i) : String(i); }
  plain(i) { return plainOf(this.label(i)); }
}
const plainOf = s => s.replace(/\\begin\{pmatrix\}(.*?)\\end\{pmatrix\}/g, (_, m) => '[' + m.replace(/&/g, ',').replace(/\\\\/g, ';') + ']').replace(/\\,|\\ /g, ' ').replace(/[{}\\]/g, '').replace(/\s+/g, ' ').replace(/\s*([,;])\s*/g, '$1').trim();

// ---------- subsets as Uint8Array, subgroups as sorted lists ----------
function closure(G, xs) {
  const inH = new Uint8Array(G.n); inH[0] = 1; const H = [0], g = [...new Set(xs)].filter(x => x);
  for (let k = 0; k < H.length; k++) for (const x of g) { const y = G.mul(H[k], x); if (!inH[y]) { inH[y] = 1; H.push(y); } }
  return H.sort((a, b) => a - b);
}
function normalClosure(G, xs) {
  let H = closure(G, xs), more = true;
  while (more) { more = false; const s = new Set(H), add = []; for (const h of smallGensOf(G, H)) for (const g of G.gens) for (const c of [G.conj(g, h), G.conj(G.inv[g], h)]) if (!s.has(c)) add.push(c); if (add.length) { H = closure(G, [...smallGensOf(G, H), ...add]); more = true; } }
  return H;
}
function smallGensOf(G, H) {
  let K = [0]; const s = new Uint8Array(G.n), out = []; s[0] = 1;
  const byOrd = [...H].sort((a, b) => G.ord[b] - G.ord[a]);
  for (const h of byOrd) { if (K.length === H.length) break; if (!s[h]) { out.push(h); K = closure(G, out); s.fill(0); for (const k of K) s[k] = 1; } }
  return out;
}
const smallGens = G => smallGensOf({ n: G.n, mul: G.mul, ord: G.ord }, Array.from({ length: G.n }, (_, i) => i));
const all = G => Array.from({ length: G.n }, (_, i) => i);
function sub(G, H, tex = '') {
  const at = new Int32Array(G.n).fill(-1); H.forEach((h, i) => at[h] = i);
  const S = new Group(H.length, (i, j) => at[G.mul(H[i], H[j])], { parent: G, emb: H, lab: i => G.label(H[i]), perms: G.perms ? H.map(h => G.perms[h]) : null, tex });
  S.at = at; return S;
}
const isNormal = (G, H) => { const s = new Uint8Array(G.n); H.forEach(h => s[h] = 1); const g = smallGensOf(G, H); return G.gens.every(x => g.every(h => s[G.conj(x, h)])); };
const center = G => all(G).filter(x => G.gens.every(g => G.mul(x, g) === G.mul(g, x)));
const centralizer = (G, xs) => all(G).filter(g => xs.every(x => G.mul(g, x) === G.mul(x, g)));
const normalizer = (G, H) => { const s = new Uint8Array(G.n), h0 = smallGensOf(G, H); H.forEach(h => s[h] = 1); return all(G).filter(g => h0.every(h => s[G.conj(g, h)])); };
function derived(G, H = all(G), K = H) {
  const a = smallGensOf(G, H), b = smallGensOf(G, K), c = []; for (const x of a) for (const y of b) c.push(G.mul(G.mul(x, y), G.mul(G.inv[x], G.inv[y])));
  let D = closure(G, c); const both = [...a, ...b];
  for (;;) { const s = new Set(D), add = []; for (const d of smallGensOf(G, D)) for (const g of both) { const y = G.conj(g, d); if (!s.has(y)) add.push(y); } if (!add.length) return D; D = closure(G, [...smallGensOf(G, D), ...add]); }
}
function series(G, next) { const L = [all(G)]; for (;;) { const H = L[L.length - 1], K = next(H); if (K.length === H.length) return L; L.push(K); if (K.length === 1) return L; } }
const derivedSeries = G => series(G, H => derived(G, H));
const lowerCentral = G => series(G, H => derived(G, all(G), H));
const isAbelian = G => G.gens.every(a => G.gens.every(b => G.mul(a, b) === G.mul(b, a)));
const isCyclic = G => G.ord.includes(G.n);
const isSolvable = G => { const s = derivedSeries(G); return s[s.length - 1].length === 1; };
const isNilpotent = G => { const s = lowerCentral(G); return s[s.length - 1].length === 1; };
function classes(G) {
  if (G._cl) return G._cl; const seen = new Uint8Array(G.n), out = [];
  for (let x = 0; x < G.n; x++) if (!seen[x]) { const c = [x]; seen[x] = 1; for (let k = 0; k < c.length; k++) for (const g of G.gens) { const y = G.conj(g, c[k]); if (!seen[y]) { seen[y] = 1; c.push(y); } } out.push(c); }
  return G._cl = out.sort((a, b) => a.length - b.length || G.ord[a[0]] - G.ord[b[0]]);
}
const keyOf = H => H.join();
function normalSubgroups(G) {
  if (G._ns) return G._ns; const m = new Map([['0', [0]]]), base = [];
  for (const c of classes(G)) { const H = normalClosure(G, [c[0]]), k = keyOf(H); if (!m.has(k)) { m.set(k, H); base.push(H); } }
  const q = [...m.values()]; for (let i = 0; i < q.length; i++) { for (const B of base) { const s = new Set(q[i]); if (B.every(b => s.has(b))) continue; const J = closure(G, [...smallGensOf(G, q[i]), ...smallGensOf(G, B)]), k = keyOf(J); if (!m.has(k)) { m.set(k, J); q.push(J); if (m.size > 3000) throw new GroupError('There are more than 3000 normal subgroups.'); } } }
  return G._ns = [...m.values()].sort((a, b) => a.length - b.length);
}
const isSimple = G => G.n > 1 && normalSubgroups(G).length === 2;
// all subgroups, found by adding one element of prime power order at a time
function subgroups(G) {
  if (G._sg) return G._sg; if (G.n > 200) throw new GroupError('We list all subgroups only for groups of order at most 200.');
  const zup = new Map(); for (let x = 1; x < G.n; x++) if (primeFactors(G.ord[x]).length === 1) { const C = closure(G, [x]), k = keyOf(C); if (!zup.has(k)) zup.set(k, x); }
  const m = new Map([['0', [0]]]), q = [[0]], z = [...zup.values()];
  for (let i = 0; i < q.length; i++) { const s = new Uint8Array(G.n), g = smallGensOf(G, q[i]); q[i].forEach(h => s[h] = 1); for (const x of z) if (!s[x]) { const K = closure(G, [...g, x]), k = keyOf(K); if (!m.has(k)) { m.set(k, K); q.push(K); if (m.size > 4000) throw new GroupError('There are more than 4000 subgroups.'); } } }
  return G._sg = [...m.values()].sort((a, b) => a.length - b.length);
}
function subgroupClasses(G) {
  const seen = new Set(), out = [];
  for (const H of subgroups(G)) { if (seen.has(keyOf(H))) continue; const orb = [H]; seen.add(keyOf(H)); for (let i = 0; i < orb.length; i++) for (const g of G.gens) { const K = orb[i].map(h => G.conj(g, h)).sort((a, b) => a - b), k = keyOf(K); if (!seen.has(k)) { seen.add(k); orb.push(K); } } out.push({ H, size: orb.length }); }
  return out;
}
const primeFactors = n => { const out = []; for (let p = 2; p * p <= n; p++) if (n % p === 0) { let k = 0; while (n % p === 0) { n /= p; k++; } out.push([p, k]); } if (n > 1) out.push([n, 1]); return out; };
function sylow(G, p) {
  let pk = 1; while (G.n % (pk * p) === 0) pk *= p;
  const isP = m => { while (m % p === 0) m /= p; return m === 1; };
  let H = [0]; while (H.length < pk) { const s = new Set(H), N = normalizer(G, H), x = N.find(g => !s.has(g) && isP(G.ord[g])); H = closure(G, [...smallGensOf(G, H), x]); }
  return H;
}
function quotient(G, N, tex, nm) {
  if (!isNormal(G, N)) throw new GroupError('The subgroup is not normal, so the quotient is not a group.');
  const at = new Int32Array(G.n).fill(-1), rep = []; for (let g = 0; g < G.n; g++) if (at[g] < 0) { for (const h of N) at[G.mul(g, h)] = rep.length; rep.push(g); }
  const gens = [], names = []; G.gens.forEach((g, i) => { const c = at[g]; if (c && !gens.includes(c)) { gens.push(c); names.push(G.names ? G.names[i] : null); } });
  const Q = new Group(rep.length, (i, j) => at[G.mul(rep[i], rep[j])], { lab: i => i ? wrapLab(G.label(rep[i])) + nm : nm, gens, names: names.every(Boolean) && names.length ? names : null, tex });
  Q.proj = at; return Q;
}
const wrapLab = s => /^\(.*,.*\)$|^\\begin|^[^ ()]*$|^\([^()]*\)$/.test(s) ? s : s;

// ---------- homomorphisms ----------
// extend images of the generators to a map G -> H, or return null when it is not a homomorphism
function extend(G, H, gens, imgs) {
  const f = new Int32Array(G.n).fill(-1); f[0] = 0; const q = [0];
  for (let k = 0; k < q.length; k++) for (let i = 0; i < gens.length; i++) { const y = G.mul(q[k], gens[i]), z = H.mul(f[q[k]], imgs[i]); if (f[y] < 0) { f[y] = z; q.push(y); } else if (f[y] !== z) return null; }
  return q.length === G.n ? f : null;
}
function fingerprint(G) {
  if (G._fp) return G._fp; const cl = new Uint16Array(G.n), sq = new Uint16Array(G.n); for (const c of classes(G)) for (const x of c) cl[x] = c.length; for (let x = 0; x < G.n; x++) sq[G.mul(x, x)]++;
  return G._fp = all(G).map(x => G.ord[x] + '.' + cl[x] + '.' + sq[x]);
}
function homs(G, H, { iso = false, first = false, cap = 200000 } = {}) {
  const gens = smallGens(G), fg = iso && fingerprint(G), fh = iso && fingerprint(H);
  const cand = gens.map(g => all(H).filter(h => iso ? fh[h] === fg[g] : G.ord[g] % H.ord[h] === 0)), total = cand.reduce((a, c) => a * c.length, 1);
  if (total * G.n > cap * 400) throw new GroupError('There are too many cases to check for groups of this size.');
  const out = [], img = [];
  const rec = i => { if (first && out.length) return; if (i === gens.length) { const f = extend(G, H, gens, img); if (f && (!iso || new Set(f).size === G.n)) out.push(f); return; } for (const c of cand[i]) { img[i] = c; if (i && G.ord[G.mul(gens[i - 1], gens[i])] % H.ord[H.mul(img[i - 1], c)] !== 0) continue; rec(i + 1); if (first && out.length) return; } };
  rec(0); return out;
}
function isomorphic(G, H) {
  if (G.n !== H.n) return false; if ([...fingerprint(G)].sort().join() !== [...fingerprint(H)].sort().join()) return false;
  if (isAbelian(G)) return abelianType(G).join() === abelianType(H).join();
  return homs(G, H, { iso: true, first: true }).length > 0;
}
function automorphisms(G) {
  if (G.n > 200) throw new GroupError('We compute automorphisms only for groups of order at most 200.');
  const A = homs(G, G, { iso: true, cap: 400000 }); if (A.length > MAX) throw new GroupError(`There are ${A.length} automorphisms, too many to list.`);
  A.sort((a, b) => a.findIndex((x, i) => x !== i) < 0 ? -1 : b.findIndex((x, i) => x !== i) < 0 ? 1 : 0);
  const at = new Map(A.map((a, i) => [a.join(), i])), g = smallGens(G);
  return new Group(A.length, (i, j) => at.get(A[j].map(x => A[i][x]).join()), { lab: i => i ? g.map(x => `${G.label(x)} \\mapsto ${G.label(A[i][x])}`).join(',\\ ') : '1' });
}

// ---------- names ----------
// invariant factors d1 | d2 | ... of an abelian group
function abelianType(G) {
  const parts = primeFactors(G.n).map(([p, k]) => { const c = []; for (let i = 1; i <= k; i++) { const q = p ** i; let m = 0; for (let x = 0; x < G.n; x++) if (q % G.ord[x] === 0) m++; c.push(Math.round(Math.log(m) / Math.log(p))); } const out = []; for (let i = k; i >= 1; i--) { const cnt = (c[i - 1] - (c[i - 2] || 0)) - ((c[i] ?? c[i - 1]) - c[i - 1]); for (let j = 0; j < cnt; j++) out.push(p ** i); } return out; });
  const r = Math.max(0, ...parts.map(x => x.length)), d = []; for (let i = 0; i < r; i++) d.push(parts.reduce((a, x) => a * (x[i] || 1), 1)); return d.reverse();
}
const times = L => L.join(' \\times '), paren = s => / \\times | \\rtimes /.test(s) ? `(${s})` : s;
let lib = null;
function library(n) {
  lib = lib || new Map(); if (lib.has(n)) return lib.get(n); const L = [], add = f => { try { L.push(f()); } catch (e) { if (!(e instanceof GroupError)) throw e; } };
  for (const [k, m] of [[3, 6], [4, 24], [5, 120], [6, 720], [7, 5040]]) { if (m === n) add(() => symmetric(k)); if (m === 2 * n && k > 3) add(() => alternating(k)); }
  if (n % 2 === 0 && n >= 6) add(() => dihedral(n)); if (n % 4 === 0 && n >= 8) add(() => dicyclic(n / 4));
  for (const p of [3, 5, 7]) { if (p * (p * p - 1) === n) add(() => SL2(p)); if (p * (p * p - 1) * (p - 1) === n) add(() => GL2(p)); }
  if (n === 168) add(() => { const S = SL2(7); return Object.assign(quotient(S, center(S), '', ''), { tex: '\\operatorname{PSL}_2(\\mathbb{F}_7)' }); });
  lib.set(n, L); return L;
}
// a name for the isomorphism type. exact is false when the name does not determine the group
function identify(G) {
  if (G._id) return G._id; const done = (tex, exact = true) => G._id = { tex, exact };
  if (G.n === 1) return done('1'); if (isAbelian(G)) return done(times(abelianType(G).map(d => `C_{${d}}`)));
  for (const L of library(G.n)) if (isomorphic(G, L)) return done(L.tex);
  if (G.n > 1500) return done('', false);
  const ns = normalSubgroups(G), meet = (A, B) => { const s = new Set(A); return B.filter(b => s.has(b)).length; };
  for (const A of ns) if (A.length > 1 && A.length * A.length <= G.n) for (const B of ns) if (A.length * B.length === G.n && meet(A, B) === 1) { const a = identify(sub(G, A)), b = identify(sub(G, B)); return done(a.tex && b.tex ? times([paren(b.tex), paren(a.tex)].map(s => s.replace(/^\((.* \\times .*)\)$/, (m, x) => /\\rtimes/.test(x) ? m : x))) : '', a.exact && b.exact); }
  if (G.n <= 200) for (let i = ns.length - 1; i >= 0; i--) { const N = ns[i]; if (N.length === 1 || N.length === G.n) continue; let H; try { H = subgroups(G).find(K => K.length * N.length === G.n && meet(N, K) === 1); } catch (e) { break; } if (H) { const a = identify(sub(G, N)), b = identify(sub(G, H)); if (a.tex && b.tex) return done(`${paren(a.tex)} \\rtimes ${paren(b.tex)}`, false); } }
  return done('', false);
}
function compositionFactors(G) { const out = []; let H = G; while (H.n > 1) { const ns = normalSubgroups(H).filter(N => N.length < H.n), N = ns[ns.length - 1]; out.push(identify(quotient(H, N, '', '')).tex || `\\text{simple of order }${H.n / N.length}`); H = sub(H, N); } return out; }

// ---------- permutations ----------
const compose = (a, b) => b.map(x => a[x]); // first b, then a
const cyclesOf = p => { const seen = [], out = []; p.forEach((_, i) => { if (seen[i]) return; const c = []; for (let j = i; !seen[j]; j = p[j]) { seen[j] = 1; c.push(j + 1); } if (c.length > 1) out.push(c); }); return out; };
const cycleTex = p => cyclesOf(p).map(c => '(' + c.join(p.length > 9 ? '\\ ' : '\\,') + ')').join('') || '1';
function readCycles(s, deg) {
  const t = s.replace(/\\,|,/g, ' ').trim(); if (/^(1|e|\(\s*\))$/.test(t)) return Array.from({ length: deg || 1 }, (_, i) => i);
  if (!/^(\(\s*\d+(\s+\d+)*\s*\)\s*)+$/.test(t.replace(/\((\d+)\)/g, (m, d) => '(' + [...d].join(' ') + ')'))) throw new GroupError(`We cannot read ${s.trim()}. Write a permutation like (1 2 3)(4 5).`);
  const cs = [...t.matchAll(/\(([^)]*)\)/g)].map(m => { const w = m[1].trim(); return (/\s/.test(w) ? w.split(/\s+/) : [...w]).map(Number); }), max = Math.max(...cs.flat(), deg || 0);
  if (cs.flat().some(x => x < 1)) throw new GroupError('Number the points 1, 2, 3 and so on.'); if (max > 60) throw new GroupError('At most 60 points.');
  let p = Array.from({ length: max }, (_, i) => i);
  for (const c of [...cs].reverse()) { if (new Set(c).size < c.length) throw new GroupError(`A number is repeated in (${c.join(' ')}).`); const q = Array.from({ length: max }, (_, i) => i); c.forEach((x, i) => q[x - 1] = c[(i + 1) % c.length] - 1); p = compose(q, p); }
  return p;
}
function fromPerms(gens, o = {}) {
  const deg = Math.max(1, ...gens.map(g => g.length)), G0 = gens.map(g => [...g, ...Array.from({ length: deg - g.length }, (_, i) => g.length + i)]).filter(g => g.some((x, i) => x !== i));
  const id = Array.from({ length: deg }, (_, i) => i), at = new Map([[id.join(), 0]]), P = [id];
  for (let k = 0; k < P.length; k++) for (const g of G0) { const y = compose(P[k], g), s = y.join(); if (!at.has(s)) { if (P.length >= MAX) throw new GroupError(`This group has more than ${MAX} elements, which is too large here.`); at.set(s, P.length); P.push(y); } }
  return new Group(P.length, (i, j) => at.get(compose(P[i], P[j]).join()), { perms: P, lab: i => cycleTex(P[i]), gens: [...new Set(G0.map(g => at.get(g.join())))], ...o });
}
const orbits = G => { const deg = G.perms[0].length, seen = [], out = []; for (let i = 0; i < deg; i++) if (!seen[i]) { const o = [i]; seen[i] = 1; for (let k = 0; k < o.length; k++) for (const g of G.gens) { const y = G.perms[g][o[k]]; if (!seen[y]) { seen[y] = 1; o.push(y); } } out.push(o.sort((a, b) => a - b).map(x => x + 1)); } return out; };

// ---------- ways to build groups ----------
const lim = n => { if (n > MAX) throw new GroupError(`This group has ${n} elements. The limit here is ${MAX}.`); };
const pw = (a, k) => k === 0 ? '' : k === 1 ? a : `${a}^{${k}}`;
// elements a^i b^j with b a b^-1 = a^k and b^m = a^t
function metacyclic(n, m, k, t, o, [a, b] = ['a', 'b']) {
  lim(n * m); const kp = [1 % n]; for (let j = 1; j <= m; j++) kp.push(kp[j - 1] * k % n); if (kp[m] !== 1 % n) throw new GroupError(`We need ${k}^${m} = 1 mod ${n}, so that b^${m} = 1 acts as the identity.`);
  return new Group(n * m, (x, y) => { const i = x % n, j = (x - i) / n, i2 = y % n, j2 = (y - i2) / n; let c = i + i2 * kp[j], d = j + j2; if (d >= m) { d -= m; c += t; } return c % n + d * n; }, { gens: [...(n > 1 ? [1] : []), ...(m > 1 ? [n] : [])], names: [...(n > 1 ? [a] : []), ...(m > 1 ? [b] : [])], lab: x => pw(a, x % n) + pw(b, Math.floor(x / n)) || '1', ...o });
}
const cyclic = n => metacyclic(n, 1, 1, 0, { tex: `C_{${n}}` });
const dihedral = N => { if (N % 2 || N < 2) throw new GroupError('The order of a dihedral group is even.'); return metacyclic(N / 2, 2, N / 2 === 1 ? 0 : N / 2 - 1, 0, { tex: `D_{${N}}` }, ['r', 's']); };
const dicyclic = n => metacyclic(2 * n, 2, 2 * n - 1, n, { tex: `Q_{${4 * n}}` });
function quaternion() {
  const u = [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2], [0, 3], [1, 3]], T = [[[0, 0], [0, 1], [0, 2], [0, 3]], [[0, 1], [1, 0], [0, 3], [1, 2]], [[0, 2], [1, 3], [1, 0], [0, 1]], [[0, 3], [0, 2], [1, 1], [1, 0]]];
  return new Group(8, (x, y) => { const [s, a] = u[x], [t, b] = u[y], [w, c] = T[a][b]; return u.findIndex(z => z[0] === (s ^ t ^ w) && z[1] === c); }, { gens: [2, 4], names: ['i', 'j'], lab: x => (u[x][0] ? '-' : '') + ['1', 'i', 'j', 'k'][u[x][1]], tex: 'Q_{8}' });
}
const semidirect = (n, m, k) => metacyclic(n, m, k % n, 0, { tex: `C_{${n}} \\rtimes C_{${m}}` });
function symmetric(n) { if (n > 7) throw new GroupError('At most n = 7 here.'); return fromPerms(n < 2 ? [[0]] : [readCycles('(1 2)', n), Array.from({ length: n }, (_, i) => (i + 1) % n)], { tex: `S_{${n}}` }); }
function alternating(n) { if (n > 7) throw new GroupError('At most n = 7 here.'); return fromPerms(n < 3 ? [[0]] : Array.from({ length: n - 2 }, (_, i) => readCycles(`(1 2 ${i + 3})`, n)), { tex: `A_{${n}}` }); }
function abelian(ds) {
  const n = ds.reduce((a, b) => a * b, 1); lim(n); const dec = x => ds.map(d => { const r = x % d; x = (x - r) / d; return r; }), enc = v => { let x = 0; for (let i = ds.length - 1; i >= 0; i--) x = x * ds[i] + v[i]; return x; };
  return new Group(n, (x, y) => { const a = dec(x), b = dec(y); return enc(a.map((u, i) => (u + b[i]) % ds[i])); }, { gens: ds.map((d, i) => enc(ds.map((_, j) => +(i === j && d > 1)))).filter(Boolean), lab: x => ds.length === 1 ? String(x) : '(' + dec(x).join(',') + ')', tex: ds.map(d => `\\mathbb{Z}/${d}`).join(' \\times '), additive: true });
}
const gcd = (a, b) => b ? gcd(b, a % b) : Math.abs(a);
function units(n) { if (n < 1 || n > 3000) throw new GroupError('Take n from 1 to 3000.'); const U = n === 1 ? [0] : Array.from({ length: n }, (_, i) => i).filter(x => gcd(x, n) === 1), at = new Map(U.map((u, i) => [u, i])); return new Group(U.length, (i, j) => at.get(U[i] * U[j] % n), { lab: i => String(U[i]), tex: `(\\mathbb{Z}/${n})^{\\times}` }); }
function matrices(p, det1) {
  if (![2, 3, 5, 7].includes(p)) throw new GroupError('Take p = 2, 3, 5 or 7.'); const M = [[1, 0, 0, 1]]; for (let a = 0; a < p; a++) for (let b = 0; b < p; b++) for (let c = 0; c < p; c++) for (let d = 0; d < p; d++) { const e = ((a * d - b * c) % p + p) % p; if ((det1 ? e === 1 : e) && !(a === 1 && !b && !c && d === 1)) M.push([a, b, c, d]); }
  const at = new Map(M.map((m, i) => [m.join(), i])), G = new Group(M.length, (i, j) => { const [a, b, c, d] = M[i], [e, f, g, h] = M[j]; return at.get([(a * e + b * g) % p, (a * f + b * h) % p, (c * e + d * g) % p, (c * f + d * h) % p].join()); }, { lab: i => { const [a, b, c, d] = M[i]; return `\\begin{pmatrix} ${a} & ${b} \\\\ ${c} & ${d} \\end{pmatrix}`; }, tex: `\\operatorname{${det1 ? 'SL' : 'GL'}}_2(\\mathbb{F}_{${p}})` }); return G;
}
const GL2 = p => matrices(p, false), SL2 = p => matrices(p, true);
function product(G, H) {
  lim(G.n * H.n); const n = G.n;
  return new Group(n * H.n, (x, y) => G.mul(x % n, y % n) + n * H.mul(Math.floor(x / n), Math.floor(y / n)), { gens: [...G.gens, ...H.gens.map(h => h * n)], lab: x => `(${G.label(x % n)},\\,${H.label(Math.floor(x / n))})` });
}
// words such as r^2 s, (ab)^3, [a,b], over single letters
function readWord(s, letters) {
  s = s.replace(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, m => '^' + [...m].map(c => c === '⁻' ? '-' : '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)).join(''));
  let i = 0; const inv = w => [...w].reverse().map(x => -x), ws = () => { while (/\s|\*/.test(s[i] || '')) i++; };
  const power = w => { ws(); if (s[i] === "'") { i++; return power(inv(w)); } if (s[i] !== '^') return w; const m = /^\^\s*[({]?\s*(-?\d+)\s*[)}]?/.exec(s.slice(i)); if (!m) throw new GroupError('Powers need a whole number, like r^-1.'); i += m[0].length; const k = +m[1]; if (Math.abs(k) > 5000) throw new GroupError('That power is too large.'); const u = k < 0 ? inv(w) : w, out = []; for (let j = 0; j < Math.abs(k); j++) out.push(...u); return power(out); };
  const seq = end => { const out = []; for (;;) { ws(); const c = s[i]; if (c === undefined || (end && end.includes(c))) return out; let w;
    if (c === '(') { i++; w = seq(')'); if (s[i] !== ')') throw new GroupError('A parenthesis is not closed.'); i++; }
    else if (c === '[') { i++; const a = seq(','); if (s[i] !== ',') throw new GroupError('Write a commutator as [a,b].'); i++; const b = seq(']'); if (s[i] !== ']') throw new GroupError('A bracket is not closed.'); i++; w = [...a, ...b, ...inv(a), ...inv(b)]; }
    else if (c === '1' || (c === 'e' && !letters.includes('e'))) { i++; w = []; }
    else { const k = letters.indexOf(c); if (k < 0) throw new GroupError(`${c} is not one of the generators ${letters.join(', ')}.`); i++; w = [k + 1]; }
    out.push(...power(w)); } };
  const w = seq(''); if (i < s.length) throw new GroupError(`Check ${s.trim()}.`); return w;
}
function rankOf(M) { M = M.map(r => r.map(BigInt)); let k = 0; for (let j = 0; M.length && j < M[0].length; j++) { const i = M.findIndex((r, l) => l >= k && r[j]); if (i < 0) continue; [M[k], M[i]] = [M[i], M[k]]; for (let l = k + 1; l < M.length; l++) if (M[l][j]) { const a = M[k][j], b = M[l][j]; M[l] = M[l].map((x, t) => x * a - M[k][t] * b); } k++; } return k; }
// Todd-Coxeter coset enumeration over the trivial subgroup
function presentation(letters, relText) {
  if (!letters.length || new Set(letters).size < letters.length) throw new GroupError('Give different letters for the generators.');
  const rels = splitTop(relText).filter(s => s.trim()).flatMap(s => { const p = s.split('=').map(t => readWord(t, letters)); return p.length === 1 ? p : p.slice(1).map((w, i) => [...p[i], ...[...w].reverse().map(x => -x)]); }).filter(w => w.length);
  const free = letters.length - rankOf(rels.map(w => letters.map((_, i) => w.reduce((s, x) => s + (x === i + 1 ? 1 : x === -i - 1 ? -1 : 0), 0)))); // the rank of the abelianization
  if (free > 0) throw new GroupError(`This group is infinite, because its abelianization maps onto \\(\\mathbb{Z}${free > 1 ? `^{${free}}` : ''}\\). We can only work with finite groups.`);
  const k = letters.length, col = x => x > 0 ? 2 * (x - 1) : 2 * (-x - 1) + 1, T = [new Int32Array(2 * k).fill(-1)], par = [0], CAP = 60000; let live = 1;
  const find = c => { while (par[c] !== c) { par[c] = par[par[c]]; c = par[c]; } return c; };
  const tooBig = () => { throw new GroupError(`The enumeration did not finish. The group is infinite or has more than ${MAX} elements, or the relations are too hard for this method.`); };
  const def = (c, x) => { if (T.length >= CAP) tooBig(); const d = T.length; T.push(new Int32Array(2 * k).fill(-1)); par.push(d); T[c][x] = d; T[d][x ^ 1] = c; live++; return d; };
  const merge = (a, b) => { const q = [[a, b]]; while (q.length) { let [u, v] = q.pop(); u = find(u); v = find(v); if (u === v) continue; if (u > v) [u, v] = [v, u]; par[v] = u; live--; for (let x = 0; x < 2 * k; x++) { const d = T[v][x]; if (d < 0) continue; T[v][x] = -1; if (T[d][x ^ 1] === v) T[d][x ^ 1] = -1; const u1 = find(u), d1 = find(d); if (T[u1][x] >= 0) q.push([T[u1][x], d1]); else if (T[d1][x ^ 1] >= 0) q.push([T[d1][x ^ 1], u1]); else { T[u1][x] = d1; T[d1][x ^ 1] = u1; } } } };
  const scan = (c, w, fill) => { for (;;) { let f = c, i = 0, b = c, j = w.length - 1; while (i <= j && T[f][w[i]] >= 0) f = find(T[f][w[i++]]); if (i > j) { if (f !== b) merge(f, b); return; } while (j >= i && T[b][w[j] ^ 1] >= 0) b = find(T[b][w[j--] ^ 1]); if (j < i) { merge(f, b); return; } if (j === i) { T[f][w[i]] = b; T[b][w[i] ^ 1] = f; return; } if (!fill) return; def(f, w[i]); } };
  const W = rels.map(w => w.map(col)), short = [...W].sort((a, b) => a.length - b.length);
  for (let c = 0; c < T.length; c++) { if (par[c] !== c) continue; for (const w of short) { if (par[c] !== c) break; scan(c, w, true); } if (par[c] === c) for (let x = 0; x < 2 * k; x++) if (T[c][x] < 0) def(c, x); }
  const L = []; for (let c = 0; c < T.length; c++) if (par[c] === c) L.push(c); if (L.length > MAX) tooBig(); const at = new Map(L.map((c, i) => [c, i]));
  const A = letters.map((_, g) => L.map(c => at.get(find(T[c][2 * g]))));
  // the elements in the order of shortest words, with coset c.g the product by g on the right
  const word = Array(L.length).fill(null), order = [0], pos = []; word[0] = []; for (let i = 0; i < order.length; i++) for (let g = 0; g < k; g++) { const d = A[g][order[i]]; if (!word[d]) { word[d] = [...word[order[i]], g]; order.push(d); } } order.forEach((c, i) => pos[c] = i);
  const act = (c, w) => { for (const g of w) c = A[g][c]; return c; };
  const lab = i => { const w = word[order[i]]; let s = ''; for (let j = 0; j < w.length;) { let e = j; while (w[e] === w[j]) e++; s += pw(letters[w[j]], e - j); j = e; } return s || '1'; };
  const gens = [], names = []; letters.forEach((l, g) => { const e = pos[A[g][0]]; if (e) { gens.push(e); names.push(l); } });
  return new Group(L.length, (i, j) => pos[act(order[i], word[order[j]])], { lab, gens: [...new Set(gens)], names, allNames: letters, allGens: letters.map((_, g) => pos[A[g][0]]), tex: '' });
}
const splitTop = s => { const out = ['']; let d = 0; for (const c of s) { if ('([{'.includes(c)) d++; if (')]}'.includes(c)) d--; if ((c === ',' || c === '\n') && d === 0) out.push(''); else out[out.length - 1] += c; } return out; };
// read an element: its label, a permutation in cycles, or a word in the generators
function element(G, s) {
  const t = plainOf(s); if (!t) throw new GroupError('Enter an element.');
  if (!G._pl) G._pl = new Map(all(G).map(i => [G.plain(i).replace(/\s/g, ''), i]));
  const k = G._pl.get(t.replace(/\s/g, '')); if (k !== undefined) return k; if (t === '1') return 0;
  if (G.parent) { const g = element(G.parent, s), i = G.at[g]; if (i < 0) throw new GroupError(`${s.trim()} is not in this subgroup.`); return i; }
  if (G.perms) { const d = G.perms[0].length, p = readCycles(s, d), i = p.length > d ? -1 : G.perms.findIndex(q => q.every((x, j) => x === p[j])); if (i < 0) throw new GroupError(`${s.trim()} is not in this group.`); return i; }
  const nm = G.allNames || G.names, gs = G.allGens || G.gens; if (nm) return readWord(s, nm).reduce((x, g) => G.mul(x, g > 0 ? gs[g - 1] : G.inv[gs[-g - 1]]), 0);
  throw new GroupError(`${s.trim()} is not an element. The elements look like ${G.plain(Math.min(1, G.n - 1))}.`);
}
const elements = (G, s) => splitTop(s).filter(t => t.trim()).map(t => element(G, t));

return { Group, GroupError, MAX, closure, normalClosure, smallGensOf, sub, isNormal, center, centralizer, normalizer, derived, derivedSeries, lowerCentral, isAbelian, isCyclic, isSolvable, isNilpotent, isSimple, classes, normalSubgroups, subgroups, subgroupClasses, primeFactors, sylow, quotient, extend, homs, isomorphic, automorphisms, abelianType, identify, compositionFactors, fromPerms, readCycles, cycleTex, orbits, cyclic, dihedral, dicyclic, quaternion, semidirect, symmetric, alternating, abelian, units, GL2, SL2, product, presentation, element, elements, splitTop, all, gcd };
})();
if (typeof module !== 'undefined') module.exports = Groups;
