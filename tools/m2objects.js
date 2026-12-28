// The kinds of objects on the Macaulay2 page.
//
// To add an option to an object, add one line to its ops:
//   { label, code, say }   (and tex, if the answer should be titled by a formula)
// In code, say and tex, $ is the object, # is the second object, @ is the number n, and % is the ring (not in code).
//   homog: true    the answer only makes sense for homogeneous input, so we check that first
//   poly: true     only over a polynomial ring, not over a quotient
// To add a way to define an object, add an entry to its ways. make(f) gets the filled in fields and returns
// { def: Macaulay2 code, ring } (and vars, coef for a ring). To add a kind of object, add an entry to KINDS.

// ---------- reading polynomials the way we write them: xy, 2x^2y, x1x2 ----------
class Bad extends Error {}
const SUP = { '⁰': 0, '¹': 1, '²': 2, '³': 3, '⁴': 4, '⁵': 5, '⁶': 6, '⁷': 7, '⁸': 8, '⁹': 9 };
function poly(s, vars) {
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, m => '^' + [...m].map(c => SUP[c]).join('')).replace(/−/g, '-').replace(/\*\*/g, '^').replace(/·/g, '*');
  if (!s.trim()) throw new Bad('There is an empty entry.');
  const names = []; for (const v of vars) { names.push([v, v]); if (v.includes('_')) names.push([v.replace('_', ''), v]); }
  names.sort((a, b) => b[0].length - a[0].length);
  let i = 0, out = '', prev = 'op', depth = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    const num = /^\d+/.exec(s.slice(i)), v = names.find(n => s.startsWith(n[0], i));
    if (num || v || c === '(') {
      if (prev === 'atom') { if (num) throw new Bad('Write a power as x^2, not x2.'); out += '*'; }
      if (num) { out += num[0]; i += num[0].length; prev = 'atom'; }
      else if (v) { out += v[1]; i += v[0].length; prev = 'atom'; }
      else { out += c; i++; depth++; prev = 'op'; }
    } else if (c === ')') { if (prev !== 'atom' || --depth < 0) throw new Bad('Check the parentheses in ' + s.trim() + '.'); out += c; i++; }
    else if (c === '^') { const e = /^\^\s*\(?(\d+)\)?/.exec(s.slice(i)); if (!e || prev !== 'atom') throw new Bad('Powers need a whole number, like x^2.'); out += '^' + e[1]; i += e[0].length; }
    else if (c === '/') { const e = /^\/\s*(\d+)/.exec(s.slice(i)); if (!e || prev !== 'atom') throw new Bad('We can only divide by numbers.'); out += '*(1/' + e[1] + ')'; i += e[0].length; }
    else if ('+-*'.includes(c)) { if (c === '*' && prev !== 'atom') throw new Bad('Something is missing before *.'); if (prev === 'op' && /[+\-*]$/.test(out)) throw new Bad('Two signs in a row in ' + s.trim() + '.'); out += c; i++; prev = 'op'; }
    else if (/[A-Za-z]/.test(c)) throw new Bad(c + ' is not a variable here. The variables are ' + (vars.map(x => x.replace('_', '')).join(', ') || 'none') + '.');
    else throw new Bad('We cannot read ' + c + '.');
  }
  if (depth || prev !== 'atom') throw new Bad('Check ' + s.trim() + '. Something is missing.');
  return out;
}
const list = (s, vars) => { const L = s.split(/[,\n]/).map(t => t.trim()).filter(Boolean); if (!L.length) throw new Bad('Enter at least one element.'); return L.map(t => poly(t, vars)); };
function rows(s, vars) {
  const A = s.split('\n').filter(l => l.trim()).map(l => l.split(',').map(t => poly(t, vars)));
  if (!A.length) throw new Bad('Enter at least one row.');
  if (A.some(r => r.length !== A[0].length)) throw new Bad('Each row needs the same number of entries.');
  return A;
}
function readVars(s) {
  const out = [], one = t => { const m = /^([A-Za-z])_?(\d*)$/.exec(t); if (!m) throw new Bad(t + ' cannot be a variable. Use one letter, or a letter and a number like x1.'); return m[2] ? m[1] + '_' + m[2] : m[1]; };
  for (const t of s.split(/[,\s]+/).filter(Boolean)) {
    const r = /^(.+?)\.\.(.+)$/.exec(t);
    if (!r) { out.push(one(t)); continue; }
    const a = one(r[1]), b = one(r[2]), [a0, a1] = a.split('_'), [b0, b1] = b.split('_');
    if (a1 && b1 && a0 === b0 && +a1 <= +b1) for (let i = +a1; i <= +b1; i++) out.push(a0 + '_' + i);
    else if (!a1 && !b1 && a <= b) for (let i = a.charCodeAt(0); i <= b.charCodeAt(0); i++) out.push(String.fromCharCode(i));
    else throw new Bad('We cannot read the range ' + t + '.');
  }
  if (!out.length) throw new Bad('Enter at least one variable.');
  if (out.length > 40) throw new Bad('At most 40 variables.');
  if (new Set(out).size < out.length) throw new Bad('A variable is repeated.');
  for (const x of out) if (out.includes(x.split('_')[0]) && x.includes('_')) throw new Bad('Use either ' + x.split('_')[0] + ' or ' + x + ', not both.');
  return out;
}
const isPrimeNo = p => { if (p < 2) return false; for (let i = 2; i * i <= p; i++) if (p % i === 0) return false; return true; };
function readCoef(s) {
  if (s === 'QQ' || s === undefined) return 'QQ';
  const p = +s; if (!Number.isInteger(p) || !isPrimeNo(p) || p > 32749) throw new Bad('Enter a prime at most 32749.');
  return 'ZZ/' + p;
}
const whole = (s, lo, hi, what) => { const n = +s; if (!/^-?\d+$/.test(String(s).trim()) || n < lo || n > hi) throw new Bad(what + ' should be a whole number from ' + lo + ' to ' + hi + '.'); return n; };

// ---------- fields of the forms ----------
const RING = { id: 'ring', label: 'In the ring', type: 'object', kind: 'ring' };
const IDEAL = { id: 'I', label: 'Ideal', type: 'object', kind: 'ideal' };
const COEF = { id: 'coef', label: 'Coefficients', type: 'coef' };
const text = (id, label, val, hint) => ({ id, label, type: 'text', val, hint });
const area = (id, label, val) => ({ id, label, type: 'area', val });

const matrixIn = (R, s) => `matrix(${R.v}, {${rows(s, R.vars).map(r => '{' + r.join(', ') + '}').join(', ')}})`;
const variable = x => { const [a, i] = x.split('_'); return i ? `(symbol ${a})_${i}` : 'symbol ' + a; };
// over a quotient ring a resolution can be infinite, so there we stop at length 5
const res = (o, M) => `freeResolution(${M}${o.ring.quot ? ', LengthLimit => 5' : ''})`;
const F = 'where \\(F_0 \\leftarrow F_1 \\leftarrow \\cdots\\) is its free resolution';

const KINDS = {
  ring: {
    label: 'Ring', names: 'RSTABQ',
    ways: [
      { label: 'Polynomial ring', fields: [text('vars', 'Variables', 'x, y, z', 'x, y, z or x1..x5'), COEF],
        make: f => { const vars = readVars(f.vars), coef = readCoef(f.coef); return { def: `${coef}[${vars.map(variable).join(', ')}]`, vars, coef }; } },
      { label: 'Quotient R/I', fields: [IDEAL],
        make: f => ({ def: `${f.I.ring.v}/${f.I.v}`, vars: f.I.ring.vars, coef: f.I.ring.coef, quot: f.I }) }
    ],
    groups: [
      { title: 'Compute', ops: [
        { label: 'Dimension', code: 'dim $', say: 'The largest \\(n\\) with a chain of primes \\(P_0 \\subsetneq P_1 \\subsetneq \\cdots \\subsetneq P_n\\) in \\($\\).' },
        { label: 'Hilbert series', code: 'hilbertSeries($, Reduce => true)', homog: true, say: 'The sum of \\((\\dim $_d)\\,T^d\\) over all degrees \\(d\\), where \\($_d\\) is the vector space of elements of degree \\(d\\).' },
        { label: 'Is it a domain?', code: 'isPrime ideal(0_$)', say: 'In a domain, a product of nonzero elements is nonzero.' }
      ] }
    ]
  },
  ideal: {
    label: 'Ideal', names: 'IJKLPQ',
    ways: [
      { label: 'Generators', fields: [RING, text('gens', 'Generators', '', 'xy, yz, x^2 - 3z^2')],
        make: f => ({ def: `use ${f.ring.v}; ideal(${list(f.gens, f.ring.vars).map(g => /^[-+\d*()/]+$/.test(g) ? `(${g})_${f.ring.v}` : g).join(', ')})`, ring: f.ring }) }
    ],
    groups: [
      { title: 'Decompose', ops: [
        { label: 'Associated primes', code: 'associatedPrimes $', say: 'The primes of \\(%\\) that are the annihilator of an element of \\(%/$\\).' },
        { label: 'Primary decomposition', code: 'primaryDecomposition $', say: 'Primary ideals whose intersection is \\($\\). An ideal \\(Q \\neq %\\) is primary if \\(fg \\in Q\\) implies \\(f \\in Q\\) or \\(g^n \\in Q\\) for some \\(n\\).' },
        { label: 'Radical', code: 'radical $', say: 'All \\(f\\) with \\(f^n \\in $\\) for some \\(n\\).' },
        { label: 'Is it prime?', code: 'isPrime $', say: '\\($\\) is prime if \\(%/$\\) is a domain.' }
      ] },
      { title: 'Resolve', ops: [
        { label: 'Free resolution', code: o => res(o, 'comodule $'), say: 'Free modules and maps \\(F_0 \\leftarrow F_1 \\leftarrow \\cdots\\) with \\(\\operatorname{coker} \\partial_1 = %/$\\) and \\(\\ker \\partial_i = \\operatorname{im} \\partial_{i+1}\\).' },
        { label: 'Betti table', code: o => 'betti ' + res(o, 'comodule $'), homog: true, say: `The entry in row \\(j\\) and column \\(i\\) is the number of generators of \\(F_i\\) in degree \\(i+j\\) for \\(%/$\\), ${F}.` },
        { label: 'Projective dimension', code: 'pdim comodule $', homog: true, poly: true, say: 'The length of the minimal free resolution of \\(%/$\\).' },
        { label: 'Regularity', code: 'regularity comodule $', homog: true, poly: true, say: 'The number of the last row in the Betti table of \\(%/$\\).' }
      ] },
      { title: 'Measure', ops: [
        { label: 'Dimension', code: 'dim $', say: 'The Krull dimension of \\(%/$\\).' },
        { label: 'Codimension', code: 'codim $', poly: true, say: 'The smallest height of a prime containing \\($\\).' },
        { label: 'Degree', code: 'degree $', homog: true, say: 'The multiplicity of \\(%/$\\). When \\(%/$\\) has dimension \\(0\\), this is its dimension as a vector space.' }
      ] },
      { title: 'Gröbner bases', ops: [
        { label: 'Gröbner basis', code: 'ideal gens gb $', poly: true, say: 'Generators of \\($\\) whose leading terms generate the ideal of all leading terms of \\($\\). The order is graded reverse lexicographic.' },
        { label: 'Initial ideal', code: 'ideal monomialIdeal leadTerm $', poly: true, say: 'The ideal of all leading terms of \\($\\). The order is graded reverse lexicographic.' }
      ] },
      { title: 'With another ideal', other: 'ideal', ops: [
        { label: 'Sum', tex: '$ + #', code: '$ + #', say: 'All \\(f + g\\) with \\(f \\in $\\) and \\(g \\in #\\).' },
        { label: 'Intersection', tex: '$ \\cap #', code: 'intersect($, #)', say: 'All \\(f\\) in both \\($\\) and \\(#\\).' },
        { label: 'Product', tex: '$ #', code: '$ * #', say: 'The ideal generated by all \\(fg\\) with \\(f \\in $\\) and \\(g \\in #\\).' },
        { label: 'Quotient', tex: '$ : #', code: '$ : #', say: 'All \\(f\\) with \\(f\\,# \\subseteq $\\).' }
      ] }
    ]
  },
  module: {
    label: 'Module', names: 'MNPQEL',
    ways: [
      { label: 'R/I', fields: [IDEAL], make: f => ({ def: `comodule ${f.I.v}`, ring: f.I.ring }) },
      { label: 'Free module', fields: [RING, text('n', 'Rank', '2')], make: f => ({ def: `${f.ring.v}^${whole(f.n, 0, 100, 'The rank')}`, ring: f.ring }) },
      { label: 'Cokernel of a matrix', fields: [RING, area('m', 'One row per line', 'x, y, 0\n0, y, z')], make: f => ({ def: `use ${f.ring.v}; coker ${matrixIn(f.ring, f.m)}`, ring: f.ring }) }
    ],
    groups: [
      { title: 'Resolve', ops: [
        { label: 'Free resolution', code: o => res(o, '$'), say: 'Free modules and maps \\(F_0 \\leftarrow F_1 \\leftarrow \\cdots\\) with \\(\\operatorname{coker} \\partial_1 \\cong $\\) and \\(\\ker \\partial_i = \\operatorname{im} \\partial_{i+1}\\).' },
        { label: 'Betti table', code: o => 'betti ' + res(o, '$'), homog: true, say: `The entry in row \\(j\\) and column \\(i\\) is the number of generators of \\(F_i\\) in degree \\(i+j\\) for \\($\\), ${F}.` },
        { label: 'Projective dimension', code: 'pdim $', homog: true, poly: true, say: 'The length of the minimal free resolution of \\($\\).' }
      ] },
      { title: 'Compute', ops: [
        { label: 'Simplify', code: 'prune $', say: 'A module isomorphic to \\($\\) with fewer generators and relations when possible.' },
        { label: 'Annihilator', code: 'annihilator $', say: 'All \\(f \\in %\\) with \\(f$ = 0\\).' },
        { label: 'Dimension', code: 'dim $', say: 'The Krull dimension of \\(%/\\operatorname{ann}($)\\).' }
      ] },
      { title: 'With another module', other: 'module', self: true, num: '1', ops: [
        { label: 'Direct sum', tex: '$ \\oplus #', code: '$ ++ #', say: 'Pairs \\((a, b)\\) with \\(a \\in $\\) and \\(b \\in #\\).' },
        { label: 'Tensor product', tex: '$ \\otimes #', code: 'prune($ ** #)', say: 'Generated by \\(a \\otimes b\\) with \\(a \\in $\\) and \\(b \\in #\\), linear over \\(%\\) in each factor.' },
        { label: 'Hom', tex: '\\operatorname{Hom}($, #)', code: 'prune Hom($, #)', say: 'The \\(%\\)-linear maps \\($ \\to #\\).' },
        { label: 'Ext', tex: '\\operatorname{Ext}^{@}($, #)', code: 'prune Ext^@($, #)', say: 'The cohomology of \\(\\operatorname{Hom}(F, #)\\) in degree \\(@\\), where \\(F\\) is a free resolution of \\($\\).' },
        { label: 'Tor', tex: '\\operatorname{Tor}_{@}($, #)', code: 'prune Tor_@($, #)', say: 'The homology of \\(F \\otimes #\\) in degree \\(@\\), where \\(F\\) is a free resolution of \\($\\).' }
      ] }
    ]
  }
};

// ---------- put X prints X as JSON for the page to draw ----------
// To show a new type of answer, add a case to disp here and to answer() in macaulay2.js.
const PRELUDE = [String.raw`needsPackage "Complexes";`, String.raw`(
jl = L -> "[" | demark(",", toList L) | "]";
tx = f -> format texMath f;
jm = A -> if numRows A * numColumns A > 600 then "null" else jl apply(entries A, r -> jl apply(r, tx));
jmat = A -> "{\"t\":\"matrix\",\"r\":" | toString numRows A | ",\"c\":" | toString numColumns A | ",\"m\":" | jm A | "}";
jdeg = M -> jl apply(degrees M, d -> toString(if #d > 0 then d#0 else 0));
jfree = M -> "{\"t\":\"free\",\"d\":" | jdeg M | "}";
jmod = M -> if M == 0 then "{\"t\":\"free\",\"d\":[]}" else if isFreeModule M then jfree M
  else "{\"t\":\"module\",\"d\":" | (if isHomogeneous M then jdeg ambient M else "[]") | ",\"g\":" | (if M.?generators then jmat generators M else "null") | ",\"r\":" | (if M.?relations then jmat relations M else "null") | "}";
jcx = C -> ((lo,hi) := concentration C;
  "{\"t\":\"complex\",\"homog\":" | toString isHomogeneous C | ",\"mods\":" | (jl (for i from lo to hi list jfree C_i)) | ",\"maps\":" | (jl (for i from lo+1 to hi list jmat matrix dd^C_i)) | "}");
disp = X -> if instance(X, Ideal) then "{\"t\":\"ideal\",\"g\":" | (jl apply(flatten entries generators X, tx)) | "}"
  else if instance(X, Module) then jmod X
  else if instance(X, Complex) then jcx X
  else if instance(X, BettiTally) then "{\"t\":\"betti\",\"b\":" | (jl apply(pairs X, p -> jl {toString p#0#0, toString p#0#2, toString p#1})) | "}"
  else if instance(X, List) then "{\"t\":\"list\",\"l\":" | (jl apply(X, disp)) | "}"
  else if instance(X, Boolean) then "{\"t\":\"bool\",\"v\":" | toString X | "}"
  else if instance(X, Ring) then "{\"t\":\"ring\"}"
  else "{\"t\":\"tex\",\"v\":" | tx X | "}";
put = X -> (<< endl << "@@J" << disp X << endl;);
homog = X -> if not isHomogeneous X then error "this needs homogeneous input, for example generators whose terms all have the same degree";
)`];
