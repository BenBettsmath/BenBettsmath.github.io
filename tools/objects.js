// What every kind of object shares: reading input, the fields of the forms, and how Macaulay2 prints answers.
//
// Which file does what, in the order the page loads them:
//   m2engine.js            runs Macaulay2 in a worker        m2helpers.js   Macaulay2 functions of ours
//   shared.js              small functions for every file
//   groups.js, galois.js   finite groups and Galois groups in JavaScript
//   space.js, pictures.js  3D and 2D drawing
//   objects.js             this file
//   objects-groups.js      group, homomorphism
//   objects-rings.js       ring, ideal, polynomial, field, ring map
//   objects-modules.js     matrix, vector space, module, module map, complex
//   objects-geometry.js    variety
//   fieldext.js            extensions of Q: subfields, splitting fields
//   objects-local.js       power series, local rings, valuation rings, primes in number fields, Frobenius, symbolic powers
//   objects-simplicial.js  simplicial complexes, injective resolutions, spectral sequences
//   objects-homology.js    maps of complexes, localization of modules, local cohomology
//   objects-categories.js  functors and diagrams
//   objects-more.js        division, powers, and more options for the kinds above
//   realize.js, curve.js   groups as rotations, curves with zoom
//   typed.js               what can be typed to define an object
//   plane.js               the plane with bubbles            macaulay2.js   the page, the table view, and all the running
//
// A kind of object is KINDS[kind] = { label, names, ways, groups, top, auto, chains, views, tex, detail }.
//
// ways: how to define it. { label, fields, make(f) }, where make gets the filled in fields and returns
//   { def: Macaulay2 code, ring, ... } or, for objects computed in JavaScript, { data, ... }.
// groups: what we can do with it. { title, ops, when, other, num }. An op is
//   { label, code, say, tex }   code is Macaulay2, or a function of the object that returns it
//   { label, run, say, tex }    run(o, { other, n, text, m2 }) computes in JavaScript and returns an answer
//   { label, make }             make(o, add) creates new objects with add(kind, { def, ring, ... })
//   In code, say and tex, $ is the object, # the second object, @ the number, ~ what the visitor typed.
//   In say and tex, % is the ring. In code, \u00a7 is the ring.
//   when: o => true or false     pre: Macaulay2 code to run first     homog: true checks for homogeneous input first
//   why(yes, q, o, { other, text }): the reason for a yes or no, as text. await q(code) gives a list of formulas from Macaulay2
//   input: { hint, read(o, text) }   as: the kind an answer becomes when it is kept     into: o => the ring it is kept in
// other: { kinds, match(x, o), self } asks for a second object.
//   place: the ideals of the answer go into the picture     meet: also check whether their intersection is the ideal we started with
//   quick: with a second object, compute this at once        inside: the answer is a submodule of the object
//   need: why it cannot be used when the condition in when fails. An option with no reason is not shown then
// top: the rows shown first, by name      auto: the rows computed when the object is selected in the table view
// chains: pictures of chains, { label, when, run(o) or code(o), term }      views(o): other pictures, [key, label, draw(box)]
// tex(o), detail(o): the definition and the line below it, in LaTeX
//
// To add an option, put { label, code, say } into the ops of a group. That is enough for both views and for the exported code.

// ---------- reading polynomials the way we write them: xy, 2x^2y, x1x2 ----------
class Bad extends Error {}
const SUP = { '⁰': 0, '¹': 1, '²': 2, '³': 3, '⁴': 4, '⁵': 5, '⁶': 6, '⁷': 7, '⁸': 8, '⁹': 9 };

// checks a typed polynomial and returns it as Macaulay2 code
function poly(s, vars) {
  s = s
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, m => '^' + [...m].map(c => SUP[c]).join(''))
    .replace(/−/g, '-')
    .replace(/\*\*/g, '^')
    .replace(/·/g, '*');
  if (!s.trim()) throw new Bad('There is an empty entry.');
  const names = [];
  for (const v of vars) {
    names.push([v, v]);
    if (v.includes('_')) names.push([v.replace('_', ''), v]);
  }
  names.sort((a, b) => b[0].length - a[0].length);
  let i = 0,
    out = '',
    prev = 'op',
    depth = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const num = /^\d+/.exec(s.slice(i));
    const v = names.find(n => s.startsWith(n[0], i));
    if (num || v || c === '(') {
      if (prev === 'atom') {
        if (num) throw new Bad('Write a power as x^2, not x2.');
        out += '*';
      }
      if (num) {
        out += num[0];
        i += num[0].length;
        prev = 'atom';
      } else if (v) {
        out += v[1];
        i += v[0].length;
        prev = 'atom';
      } else {
        out += c;
        i++;
        depth++;
        prev = 'op';
      }
    } else if (c === ')') {
      if (prev !== 'atom' || --depth < 0) throw new Bad('Check the parentheses in ' + s.trim() + '.');
      out += c;
      i++;
    } else if (c === '^') {
      const e = /^\^\s*(?:\(\s*(\d+)\s*\)|(\d+))/.exec(s.slice(i));
      if (!e || prev !== 'atom') throw new Bad('Powers need a whole number, like x^2.');
      out += '^' + (e[1] || e[2]);
      i += e[0].length;
    } else if (c === '/') {
      const e = /^\/\s*(\d+)/.exec(s.slice(i));
      if (!e || prev !== 'atom') throw new Bad('We can only divide by numbers.');
      out += '*(1/' + e[1] + ')';
      i += e[0].length;
    } else if ('+-*'.includes(c)) {
      if (c === '*' && prev !== 'atom') throw new Bad('Something is missing before *.');
      if (prev === 'op' && /[+\-*]$/.test(out)) throw new Bad('Two signs in a row in ' + s.trim() + '.');
      out += c;
      i++;
      prev = 'op';
    } else if (/[A-Za-z]/.test(c))
      throw new Bad(
        vars.length
          ? c +
              ' is not a variable here. The variables are ' +
              vars.map(x => x.replace('_', '')).join(', ') +
              '.'
          : 'This ring has no variables, so we cannot use ' + c + '.'
      );
    else throw new Bad('We cannot read ' + c + '.');
  }
  if (depth || prev !== 'atom') throw new Bad('Check ' + s.trim() + '. Something is missing.');
  return out;
}

// several polynomials separated by commas or lines
const list = (s, vars) => {
  const L = s
    .split(/[,\n]/)
    .map(t => t.trim())
    .filter(Boolean);
  if (!L.length) throw new Bad('Enter at least one element.');
  return L.map(t => poly(t, vars));
};

// a matrix of polynomials, one row in each line
function rows(s, vars) {
  const A = s
    .split('\n')
    .filter(l => l.trim())
    .map(l => l.split(',').map(t => poly(t, vars)));
  if (!A.length) throw new Bad('Enter at least one row.');
  if (A.some(r => r.length !== A[0].length)) throw new Bad('Each row needs the same number of entries.');
  return A;
}

// reads variables like x, y or x1..x4
function readVars(s) {
  const out = [];
  const one = t => {
    const m = /^([A-Za-z])_?(\d*)$/.exec(t);
    if (!m) throw new Bad(t + ' cannot be a variable. Use one letter, or a letter and a number like x1.');
    return m[2] ? m[1] + '_' + m[2] : m[1];
  };
  for (const t of s.split(/[,\s]+/).filter(Boolean)) {
    const r = /^(.+?)\.\.(.+)$/.exec(t);
    if (!r) {
      out.push(one(t));
      continue;
    }
    const a = one(r[1]);
    const b = one(r[2]);
    const [a0, a1] = a.split('_');
    const [b0, b1] = b.split('_');
    if (a1 && b1 && a0 === b0 && +a1 <= +b1) for (let i = +a1; i <= +b1; i++) out.push(a0 + '_' + i);
    else if (!a1 && !b1 && a <= b)
      for (let i = a.charCodeAt(0); i <= b.charCodeAt(0); i++) out.push(String.fromCharCode(i));
    else throw new Bad('We cannot read the range ' + t + '.');
  }
  if (!out.length) throw new Bad('Enter at least one variable.');
  if (out.length > 40) throw new Bad('At most 40 variables.');
  if (new Set(out).size < out.length) throw new Bad('A variable is repeated.');
  for (const x of out)
    if (out.includes(x.split('_')[0]) && x.includes('_'))
      throw new Bad('Use either ' + x.split('_')[0] + ' or ' + x + ', not both.');
  return out;
}
const isPrimeNo = p => {
  if (p < 2) return false;
  for (let i = 2; i * i <= p; i++) if (p % i === 0) return false;
  return true;
};
const whole = (s, lo, hi, what) => {
  const n = +s;
  if (!/^-?\d+$/.test(String(s).trim()) || n < lo || n > hi)
    throw new Bad(what + ' should be a whole number from ' + lo + ' to ' + hi + '.');
  return n;
};

const plural = (n, w) => (n === 1 ? `1 ${w}` : `${n} ${/(s|x|ch)$/.test(w) ? w + 'es' : w + 's'}`);

// ---------- coefficients and rings ----------
// coefficients: { code, tex, type: 'Q' | 'Fp' | 'Z' | 'field', p, field }
const QQ = { code: 'QQ', tex: '\\mathbb{Q}', type: 'Q' };
const ZZ = { code: 'ZZ', tex: '\\mathbb{Z}', type: 'Z' };
function primeField(s) {
  const p = +s;
  if (!Number.isInteger(p) || !isPrimeNo(p) || p > 32749) throw new Bad('Enter a prime at most 32749.');
  return { code: 'ZZ/' + p, tex: `\\mathbb{Z}/${p}`, type: 'Fp', p };
}
// a ring or field object has type 'poly' (over a field), 'polyZ', 'quot', 'quotZ', 'Z', 'Zn' or 'field', and vars, coef
const letters = R => [...R.vars, ...(R.coef && R.coef.field ? R.coef.field.vars : [])];
const use = R => (R.coef && R.coef.field ? use(R.coef.field) : '') + (R.vars.length ? `use ${R.v}; ` : '');
const elementOf = (R, s) => {
  const e = poly(s, letters(R));
  return /[A-Za-z]/.test(e) ? e : `(${e})_${R.v}`;
};
const listIn = (R, s) => {
  const L = s.split(/[,\n]/).filter(t => t.trim());
  if (!L.length) throw new Bad('Enter at least one element.');
  return L.map(t => elementOf(R, t));
};
const matrixIn = (R, s) =>
  `matrix(${R.v}, {${rows(s, letters(R))
    .map(r => '{' + r.join(', ') + '}')
    .join(', ')}})`;
const overField = o => {
  const R = o.ring || o;
  return R.type === 'poly' || R.type === 'quot';
};
const isPoly = o => (o.ring || o).type === 'poly';
const oneVar = o => isPoly(o) && (o.ring || o).vars.length === 1;
const isPID = o => {
  const R = o.ring || o;
  return R.type === 'Z' || oneVar(R);
};
const isField = o => (o.ring || o).type === 'field';
// why an option with this condition cannot be used
const need = (p, text) => {
  p.need = text;
  return p;
};
need(overField, 'This needs a ring over a field.');
need(isPoly, 'This needs a polynomial ring over a field.');
need(oneVar, 'This needs a polynomial ring in one variable over a field.');
need(isPID, 'This needs \\(\\mathbb{Z}\\) or a polynomial ring in one variable over a field.');
need(isField, 'This needs entries in a field.');
const input = (hint, read) => ({ hint, read });
const elementInput = hint => input(hint, (o, s) => elementOf(o.ring || o, s));

// ---------- fields of the forms ----------
const symbolOf = x => {
  const [a, i] = x.split('_');
  return i ? `(symbol ${a})_${i}` : 'symbol ' + a;
};
const polyRing = (vars, coef, order) => ({
  def: `${coef.code}[${vars.map(symbolOf).join(', ')}${order && order !== 'GRevLex' ? ', MonomialOrder => ' + order : ''}]`,
  type: coef.type === 'Z' ? 'polyZ' : 'poly',
  vars,
  coef
});
const oneVarRing = coef => ({ def: `polynomialRing(${coef.code})`, type: 'poly', vars: ['x'], coef });
const auto = {
  // rings the page can make on the way
  Qx: { label: '\u211a[x]', kind: 'ring', make: () => oneVarRing(QQ) },
  Qxy: { label: '\u211a[x, y]', kind: 'ring', make: () => polyRing(['x', 'y'], QQ) },
  Qxyz: { label: '\u211a[x, y, z]', kind: 'ring', make: () => polyRing(['x', 'y', 'z'], QQ) },
  Qxyzw: { label: '\u211a[x, y, z, w]', kind: 'ring', make: () => polyRing(['x', 'y', 'z', 'w'], QQ) },
  Z: { label: '\u2124', kind: 'ring', make: () => ({ def: 'ZZ', type: 'Z', vars: [], coef: ZZ }) },
  Q: {
    label: '\u211a',
    kind: 'field',
    make: () => ({ def: 'QQ', type: 'field', vars: [], coef: null, self: QQ })
  }
};
const text = (id, label, val, hint) => ({ id, label, type: 'text', val, hint });
const area = (id, label, val, hint) => ({ id, label, type: 'area', val, hint });
// a table of entries, read as text with one row per line. size(f) gives a fixed number of rows and columns
const grid = (id, label, size) => ({ id, label, type: 'grid', size });
const choice = (id, label, opts) => ({ id, label, type: 'choice', opts });
const object = (id, label, kinds, o = {}) => ({ id, label, type: 'object', kinds: [].concat(kinds), ...o });
const COEF = { id: 'coef', label: 'Coefficients', type: 'coef' };
const usableRing = R => R.type !== 'Zn' && !R.local;
const inLocal = o => !!(o.local || (o.ring && o.ring.local));
const RING = (o = {}) =>
  object('ring', 'In the ring', 'ring', { ok: usableRing, autos: [auto.Qxyz, auto.Qx, auto.Z], ...o });
const KINDS = {};
const AREAS = [];
const EXAMPLES = [];

// ---------- put X prints X as JSON for the page to draw ----------
// To show a new type of answer, add a case to disp here and to answer() in macaulay2.js, and to tex() when it can be kept.
const PRELUDE = () => [
  String.raw`needsPackage "Complexes";`,
  ...Object.values(HELPERS).map(h => h + ';'),
  String.raw`(
jl = L -> "[" | demark(",", toList L) | "]";
tx = f -> format texMath f;
jm = A -> if numRows A * numColumns A > 600 then "null" else jl apply(entries A, r -> jl apply(r, tx));
jmat = A -> "{\"t\":\"matrix\",\"r\":" | toString numRows A | ",\"c\":" | toString numColumns A | ",\"m\":" | jm A | "}";
jdeg = M -> jl apply(degrees M, d -> toString(if #d > 0 then d#0 else 0));
jfree = M -> "{\"t\":\"free\",\"d\":" | jdeg M | "}";
jmod = M -> if M == 0 then "{\"t\":\"free\",\"d\":[]}" else if isFreeModule M then jfree M
  else "{\"t\":\"module\",\"h\":" | toString isHomogeneous M | ",\"d\":" | (if isHomogeneous M then jdeg ambient M else "[]") | ",\"g\":" | (if M.?generators then jmat generators M else "null") | ",\"r\":" | (if M.?relations then jmat relations M else "null") | "}";
jcx = C -> ((lo,hi) := concentration C;
  "{\"t\":\"complex\",\"homog\":" | toString isHomogeneous C | ",\"lo\":" | toString lo | ",\"mods\":" | (jl (for i from lo to hi list jfree C_i)) | ",\"maps\":" | (jl (for i from lo+1 to hi list jmat matrix dd^C_i)) | "}");
disp = X -> if instance(X, Ideal) then "{\"t\":\"ideal\",\"h\":" | toString isHomogeneous X | ",\"g\":" | (jl apply(flatten entries generators X, tx)) | "}"
  else if instance(X, Module) then jmod X
  else if instance(X, Complex) then jcx X
  else if instance(X, ComplexMap) then ((lo,hi) := concentration source X; "{\"t\":\"chainmap\",\"lo\":" | toString lo | ",\"maps\":" | (jl (for i from lo to hi list jmat matrix X_i)) | "}")
  else if instance(X, BettiTally) then "{\"t\":\"betti\",\"b\":" | (jl apply(pairs X, p -> jl {toString p#0#0, toString p#0#2, toString p#1})) | "}"
  else if instance(X, List) then "{\"t\":\"list\",\"l\":" | (jl apply(X, disp)) | "}"
  else if instance(X, RingMap) then "{\"t\":\"ringmap\",\"g\":" | (jl apply(flatten entries matrix X, tx)) | "}"
  else if instance(X, Matrix) then jmat X
  else if instance(X, String) then "{\"t\":\"str\",\"v\":" | format X | "}"
  else if instance(X, Boolean) then "{\"t\":\"bool\",\"v\":" | toString X | "}"
  else if instance(X, VisibleList) then "{\"t\":\"list\",\"l\":" | (jl apply(toList X, disp)) | "}"
  else if instance(X, Ring) then "{\"t\":\"ring\"}"
  else "{\"t\":\"tex\",\"v\":" | tx X | "}";
putField = A -> (<< endl << "@@J{\"t\":\"ring\",\"m\":" | tx((ideal A)_0) | "}" << endl;);
put = X -> (<< endl << "@@J" << disp X << endl;);
homog = X -> if not isHomogeneous X then error "this needs homogeneous input, for example generators whose terms all have the same degree";
)`
];
