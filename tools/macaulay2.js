// The page: the picture, the forms, the options and the answers. What the objects are is in objects*.js, and the drawing is in pictures.js.
(() => {
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.flatMap(rich)); return e; };
// text with \(math\) in it, as nodes. typeset() below fills in the math
const rich = k => typeof k !== 'string' || !k.includes('\\(') ? [k] : k.split(/\\\((.*?)\\\)/s).map((t, i, L) => {
  const p = t => (/^[.,;:?!)]+/.exec(t || '') || [''])[0]; if (i % 2 === 0) return i ? t.slice(p(t).length) : t;
  const m = Object.assign(document.createElement('span'), { className: 'm', tex: t }), q = p(L[i + 1]); if (!q) return m;
  const s = Object.assign(document.createElement('span'), { className: 'nw' }); s.append(m, q); return s; // keeps a period on the line of its formula
}).filter(t => t !== '');
const math = s => '\\(' + s + '\\)', call = (x, ...a) => typeof x === 'function' ? x(...a) : x;

// An object is { v: its Macaulay2 variable (o1, o2, ...), name, kind, def: its Macaulay2 code, ring, results, data }.
// Groups and some rings have no def and are computed here. A result is { v: r1, ..., op, label, code, say, data }.
let objs = [], gone = [], undo = null, sel = null, // gone: deleted, but the definition of another object still uses it
   form = null, count = 0, eng = null;
window.objects = () => objs;
const every = () => objs.concat(gone).sort((a, b) => a.v.slice(1) - b.v.slice(1));
const usable = f => objs.filter(o => f.kinds.includes(o.kind) && !o.error && (!f.ok || f.ok(o)));
const taken = n => every().some(o => o.name === n || (o.vars || []).some(x => x.split('_')[0] === n));
function freshName(kind, names = KINDS[kind].names) { for (let i = 0; ; i++) for (const c of names) if (!taken(c + (i || ''))) return c + (i || ''); }
const nameTex = n => n.replace(/^([A-Za-z]+)(\d+)$/, '{$1_{$2}}');
// the code with our names in place of o1, o2, ...
const named = code => code.replace(/(?<![A-Za-z0-9])o(\d+)(q?)\b/g, (m, i, q) => { const o = every().find(o => o.v === 'o' + i); return o ? o.name + q : m; });
const withNames = code => named(code.replace(/\(symbol ([A-Za-z])\)/g, '$1').replace(/symbol /g, '').replace(/^(use \w+; )+/, ''));
const short = code => withNames(code).replace(/polynomialRing\(([^()]*)\)/g, '$1[x]');

// ---------- running ----------
const quote = s => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
const line = (v, code, { pre, post, put } = {}) => `(${pre ? pre + '; ' : ''}${v} = value ${quote(code)}; ${post ? post + '; ' : ''}${put || 'put ' + v};)`;
const lineOf = o => line(o.v, o.def, o);
function answerOf(r) {
  const l = r.out.find(s => s.includes('@@J'));
  if (l) try { return { data: JSON.parse(l.slice(l.indexOf('@@J') + 3)) }; } catch (e) { return { error: 'The page could not read the answer.' }; }
  const m = /error: ([^\n]*(?:\n {4,}[^\n]*)*)/.exec(r.err.join('\n')), e = m ? m[1].replace(/\s+/g, ' ').trim() : 'Macaulay2 gave no answer';
  return { error: e[0].toUpperCase() + e.slice(1) + (/[.:]$/.test(e) ? '' : '.') };
}
// Macaulay2 is loaded the first time something needs it
function engine() {
  if (eng) return eng;
  if (!window.WebAssembly || !WebAssembly.Suspending) return null;
  eng = new M2Engine(status); PRELUDE().forEach(l => eng.send(l)); return eng;
}
const silent = r => !r.out.some(s => s.includes('@@J')) && !r.err.some(s => s.includes('error:'));
const send = l => engine() ? eng.send(l).then(r => silent(r) ? eng.send(l) : r).then(answerOf) : Promise.resolve({ error: 'This needs Macaulay2, which runs in Chrome or Edge 137, Firefox 153, Safari 27, or newer.' });
const askM2 = code => send(line('v0', code));
function settle(x, p) {
  return x.ready = p.then(a => {
    Object.assign(x, a);
    if (form) drawLeft(); else draw(); // a redraw would interrupt someone filling in a form
  });
}
let slow = null;
function status(s, x) {
  const t = $('status'), b = $('stop'); clearTimeout(slow);
  const say = (msg, button) => { t.textContent = msg; b.textContent = button || ''; b.hidden = !button; };
  if (s === 'load') say(x < 1 ? `Loading Macaulay2, ${Math.round(x * 100)}% of 26 MB` : 'Starting Macaulay2');
  else if (s === 'busy') slow = setTimeout(() => eng.booted && say('Computing', 'Stop'), 700);
  else if (s === 'dead') say(`Macaulay2 stopped: ${x}.`, 'Restart');
  else if (s === 'idle') { eng.booted = true; say(''); }
}
// Stopping a computation ends Macaulay2, so we start it again and define every object again.
function restart() {
  const waiting = eng.jobs; eng.jobs = []; eng.booted = false; eng.restart();
  PRELUDE().forEach(l => eng.send(l));
  for (const o of every()) if (o.data && o.def) eng.send(lineOf(o));
  eng.jobs.push(...waiting); eng.next();
}

// ---------- making objects ----------
function create(kind, name, d) { // not on the list yet
  const o = { v: 'o' + ++count, kind, name: name || freshName(kind), results: [], ...d };
  for (const k of ['def', 'pre', 'post', 'put']) if (o[k]) o[k] = o[k].replace(/o@/g, o.v);
  if (o.script) o.script = o.script.map(s => s.replace(/o@/g, o.v));
  return o;
}
function register(o, quiet) {
  objs.push(o); undo = null; if (!quiet) { sel = o; form = null; start = false; }
  if (o.def) { settle(o, send(lineOf(o))); } else o.ready = Promise.resolve();
  draw(); return o;
}
// an object with the same definition is used again
const same = (kind, d) => { const o = d.def ? every().find(o => o.kind === kind && o.def === d.def && !o.error && o.ring === d.ring && !o.proj === !d.proj && !o.post === !d.post) : null; return o ? back(o) : null; };
const back = o => { if (gone.includes(o)) { gone = gone.filter(x => x !== o); objs.push(o); } return o; };
window.restored = back;
// an ideal by its code. When it equals one that is here, we use that one
window.oneIdeal = async (ring, def) => (await already(ring, `{${def}}`))[0] || add('ideal', { def, ring });
const add = (kind, d, name) => (!name && same(kind, d)) || register(create(kind, name, d));
add.auto = a => add(a.kind, a.make());
add.oneVar = coef => add('ring', oneVarRing(coef));

function run(o, op, { other, n, text, shown, aside } = {}) {
  const nm = op.alias ? op.alias(o) : nameTex(o.name), fill = t => call(t, o).replace(/\$/g, () => nm).replace(/#/g, () => other ? nameTex(other.name) : '').replace(/@/g, n ?? '').replace(/~/g, () => shown || '').replace(/%/g, () => o.ring ? nameTex(o.ring.name) : '');
  const r = { v: 'r' + ++count, op, pre: /\\cong$/.test(op.tex || '') ? fill(op.tex) + ' ' : '', label: op.tex && !/\\cong$/.test(op.tex) ? math(fill(op.tex)) : (KINDS[o.kind].groups.some(g => g.title === 'Is it' && g.ops.includes(op)) ? 'Is it ' : '') + call(op.label, o), say: fill((op.say || '') + (op.alias ? ` Here \\(${nm}\\) is the ideal generated by the equations of \\(${nameTex(o.name)}\\).` : '')), nm, into: op.into, wait: !!op.place, from: op.tex && !/=\s*\\sum|,\?$/.test(op.tex) ? fill(op.tex) : '' };
  o.results.unshift(r); if (!aside) o.cur = r;
  const code = t => call(t, o).replace(/\$/g, o.v).replace(/#(?![\dA-Za-z(])/g, m => other ? other.v : m).replace(/@/g, n ?? '').replace(/§/g, () => (o.ring || o).v).replace(/~/g, () => text ?? '');
  if (op.run) settle(r, Promise.resolve().then(() => op.run(o, { other, n, text, ask: askM2 })).then(data => ({ data }), e => { if (e instanceof Bad || e instanceof Groups.GroupError) return { error: e.message }; throw e; }));
  else {
    r.code = code(op.code); if (/LengthLimit/.test(r.code)) r.say += ' Over a quotient ring this can go on forever, so we stop at \\(F_5\\).';
    r.use = op.use ? `use ${o.v}q` : text !== undefined && (o.ring || o).vars ? use(o.ring || o).replace(/; $/, '') : '';
    const pre = [op.homog ? `homog ${o.v}` : '', op.pre ? code(op.pre) : '', r.use].filter(Boolean).join('; ');
    settle(r, send(line(r.v, r.code, { pre })));
  }
  // the reason for a yes or no. why(yes, q, o) returns text, and q(code) asks Macaulay2 for a list of formulas
  if (op.why) r.ready.then(async () => {
    if (!r.data) return;
    const all = d => d.t === 'list' ? d.l.map(all) : d.t === 'str' ? d.v : tex(d, o);
    const q = async c => { const a = await send(line('v0', code(c), { pre: r.use || '' })); if (a.error) throw new Bad(a.error); const x = all(a.data); return Array.isArray(x) ? x : [x]; };
    try { const w = await op.why(r.data.t === 'bool' ? r.data.v : r.data, q, o, { other, text, n }); if (w) { r.why = fill(w); if (form) drawLeft(); else draw(); } } catch (e) { if (!(e instanceof Bad || e instanceof Groups.GroupError)) throw e; }
  });
  if (op.place) r.ready.then(async () => { if (r.data) await placeAll(o, r); r.wait = false; if (form) drawLeft(); else draw(); });
  draw(); if (aside) return r;
  if (innerWidth <= 900 && !run.quiet) r.ready.then(() => { const e = $('panel').querySelector('.res'); if (e && sel === o) queue = queue.then(() => scrollTo({ top: e.getBoundingClientRect().top + scrollY - 70 })); });
}
const KEEP = { ideal: 'ideal', module: 'module', free: 'module', matrix: 'matrix', complex: 'complex', group: 'group' };
const keepKind = (o, r, d) => { const k = r.op.as && d.t !== 'group' && d.t !== 'bool' ? r.op.as : KEEP[d.t]; return k === 'module' && (o.kind === 'vec' || isField(o)) ? 'vec' : k; };
async function keep(o, r, d, i, j) {
  const kind = keepKind(o, r, d);
  if (kind === 'group') return add('group', { data: { t: 'group', g: d.g }, g: d.g, uses: [o] });
  const ring = r.into ? r.into(o, add) || add.auto(auto.Q) : o.ring || o, def = i === undefined ? r.code : j === undefined ? `(${r.code})#${i}` : `((${r.code})#${i})#${j}`;
  if (kind === 'ideal' && i === undefined) { const [x] = await already(ring, `{${r.v}}`); if (x) { sel = x; return draw(); } }
  const x = add(kind, { def, ring, ...(r.use ? { pre: r.use } : {}), ...(kind === 'variety' ? { proj: o.proj } : {}), ...(r.op.inside ? { inside: r.op.inside === true ? o : r.op.inside(o) } : {}), ...(i === undefined && r.from ? { from: r.from } : {}) }); return x;
}
// which of these ideals are objects already. The code is for a list of ideals
async function already(ring, code, kind = 'ideal', proj) {
  const F = objs.filter(x => x.kind === kind && x.ring === ring && !x.proj === !proj && x.data && !x.error); if (!F.length) return [];
  const a = await askM2(`apply(${code}, P -> (p := position({${F.map(x => x.v).join(', ')}}, J -> J == P); if p === null then "" else toString p))`); return a.data ? a.data.l.map(x => x.v === '' ? null : F[+x.v]) : [];
}
// puts the ideals or varieties of an answer in the picture
async function placeAll(o, r) {
  const one = r.data.t === 'ideal', L = one ? [r.data] : r.data.l, kind = r.op.as === 'variety' ? 'variety' : 'ideal', V = kind === 'variety'; if (!L.length || L.length > 6) return;
  if (!one && L.length === 1) { const a = await askM2(`${V ? 'radical ' : ''}${o.v} == (${r.v})#0`); if (a.data && a.data.v) { if (o.kind === 'ideal') o.prime = true; r.self = V ? `\\(${r.nm}\\) is irreducible, so it is its only component.` : `${r.op.alias ? 'The ideal ' : ''}\\(${r.nm}\\) ${r.op.alias ? 'of the equations ' : ''}is prime, so it is its only ${call(r.op.label, o).toLowerCase().replace(/s$/, '')}.`; return; } }
  const old = await already(o.ring, one ? `{${r.v}}` : r.v, kind, o.proj);
  r.names = L.map((d, i) => { const x = old[i] || register(create(kind, freshName(kind, one || V ? undefined : 'PQ'), { def: one ? r.code : `(${r.code})#${i}`, ring: o.ring, ...(V ? { proj: o.proj } : {}), ...(one && r.from ? { from: r.from } : {}) }), true); if (r.op.meet) x.prime = true; return x.name; });
  if (V && L.length > 1) r.lead = `${r.nm} = ${r.names.map(nameTex).join(' \\cup ')}`;
  else if (r.op.meet && L.length > 1) { const a = await askM2(`${o.v} == intersect ${r.v}`); if (a.data && a.data.v) r.lead = `${r.nm} = ${r.names.map(nameTex).join(' \\cap ')}`; }
}

// ---------- answers ----------
const matrixTex = a => !a.r || !a.c ? '0' : a.m ? '\\begin{pmatrix}' + a.m.map(r => r.join(' & ')).join(' \\\\ ') + '\\end{pmatrix}' : `(\\text{a } ${a.r} \\times ${a.c} \\text{ matrix})`;
const gensTex = all => { const g = all.filter(x => x !== '0'); return !g.length ? '(0)' : g.length > 30 ? `(${g.slice(0, 30).join(',\\ ')},\\ \\dots) \\quad (${g.length} \\text{ generators})` : `(${g.join(',\\ ')})`; };
function freeTex(d, R, twists = true) {
  if (!d.d.length) return '0';
  const by = new Map(); for (const x of twists ? d.d : d.d.map(() => 0)) by.set(x, (by.get(x) || 0) + 1);
  return [...by].sort((a, b) => a[0] - b[0]).map(([x, n]) => R + (x ? `(${-x})` : '') + (n > 1 ? `^{${n}}` : '')).join(' \\oplus ');
}
function moduleTex(d, R) {
  if (d.t === 'free') return freeTex(d, R);
  const { g, r } = d, degs = [...new Set(d.d)].sort((a, b) => a - b), shifted = degs.some(x => x);
  if (!g && r.r === 1 && r.m) return shifted ? `\\bigl(${R}/${gensTex(r.m[0])}\\bigr)(${-degs[0]})` : `${R}/${gensTex(r.m[0])}`;
  if (!g && r.m && !shifted) { const at = r.m.map((row, i) => row.map((x, j) => x !== '0' ? j : -1).filter(j => j >= 0)), cols = at.flat(); if (r.r > 1 && new Set(cols).size === cols.length) return at.map((c, i) => c.length ? `${R}/${gensTex(c.map(j => r.m[i][j]))}` : R).join(' \\oplus '); }
  if (!g) return `\\operatorname{coker} ${matrixTex(r)}` + (shifted ? `\\quad \\text{with generators in degree${degs.length > 1 ? 's' : ''} } ${degs.join(', ')}` : '');
  if (!r) return g.r === 1 && g.m ? gensTex(g.m[0]) : `\\operatorname{im} ${matrixTex(g)}`;
  return `\\operatorname{im} ${matrixTex(g)} \\Big/ \\operatorname{im} ${matrixTex(r)}`;
}
Object.assign(window, { nameTex, gensTex, moduleTex, matrixTex });
const baseOf = o => { const R = o.ring || o; return R.self ? R.self.tex : nameTex(R.name); };
function tex(d, o, r) {
  const kind = r && keepKind(o, r, d);
  if (kind === 'variety' && d.t === 'ideal') return varietyTex(d, o);
  if (kind === 'vec') return spaceTex(d, baseOf(o));
  if (d.t === 'str') return `\\text{${d.v}}`;
  return d.t === 'ideal' ? gensTex(d.g) : d.t === 'free' || d.t === 'module' ? moduleTex(d, baseOf(o)) : d.t === 'matrix' ? matrixTex(d) : d.t === 'group' ? groupTex(d.g) : d.v;
}
function bettiTable(b) {
  const at = {}, is = b.map(x => x[0]), js = b.map(x => x[1] - x[0]);
  if (!b.length) return el('div', { textContent: 'The complex is zero.' });
  for (const [i, d, n] of b) at[[i, d - i]] = (at[[i, d - i]] || 0) + n;
  const span = a => { const lo = Math.min(...a), hi = Math.max(...a); return Array.from({ length: hi - lo + 1 }, (_, k) => lo + k); };
  const row = (h, xs, tag, cls = '') => el('tr', { className: cls }, el('th', { textContent: h }), ...xs.map(x => el(tag, { textContent: x })));
  const I = span(is), J = span(js);
  return el('table', { className: 'bt' }, row('', I, 'th'), row('total', I.map(i => J.reduce((s, j) => s + (at[[i, j]] || 0), 0)), 'td', 'tot'), ...J.map(j => row(j, I.map(i => at[[i, j]] || '.'), 'td')));
}
const named1 = n => { const x = objs.find(y => y.name === n); return x ? link(math(nameTex(n)), () => show(x)) : math(nameTex(n)); }; // a name that opens its object
const keepButton = f => el('button', { className: 'link', textContent: 'Add', onclick: f });
const item = (...k) => el('div', { className: 'item' }, ...k);
function complexView(d, R, lo = d.lo || 0) {
  return el('div', {}, item(math(d.mods.map(m => freeTex(m, R, d.homog)).join(' \\leftarrow '))), ...(lo ? [el('div', { className: 'note', textContent: `The first module is in degree ${lo}.` })] : []), ...d.maps.map((m, i) => m.r && m.c ? item(math(`\\partial_{${lo + i + 1}} = ${matrixTex(m)}`)) : ''));
}
// special ways to show a list, named by show in the op
const SHOW = {
  sum(d, o, r) {
    const R = baseOf(o), z = d.l.filter(x => x.v === '0').length, t = d.l.filter(x => x.v !== '0'), Z = (o.ring || o).type === 'Z';
    const s = [...t.map(x => Z ? `\\mathbb{Z}/${x.v}` : `${R}/(${x.v})`), ...(z ? [(Z ? '\\mathbb{Z}' : R) + (z > 1 ? `^{${z}}` : '')] : [])], num = x => Number(x.v.replace(/\\,/g, '')), n = Z ? t.reduce((a, x) => a * num(x), 1) : 0;
    return item(math(r.pre + (s.join(' \\oplus ') || '0')), Z && !z && n <= Groups.MAX ? el('button', { className: 'link', textContent: 'Keep as group', onclick: () => { const g = Groups.abelian(t.length ? t.map(num) : [1]); add('group', { data: { t: 'group', g }, g, desc: g.tex }); } }) : '');
  },
  homology: (d, o, r) => el('div', {}, ...d.l.map((p, i) => item(math(`H_{${p.l[0].v}} = ${moduleTex(p.l[1], baseOf(o))}`), keepButton(() => keep(o, r, p.l[1], i, 1))))),
  tangent: d => el('div', {}, item(`Dimension ${d.l[0].v}. The variety has dimension ${d.l[1].v} there, so the point is ${d.l[0].v === d.l[1].v ? 'smooth' : 'singular'}.`), d.l[2].g.filter(x => x !== '0').length ? item('Equations: ' , math(d.l[2].g.map(x => `${x} = 0`).join(',\\quad '))) : ''),
  points: d => el('div', {}, item(plural(d.l.length, 'point')), item(d.l.slice(0, 200).map(x => `(${x.v})`).join('  ') + (d.l.length > 200 ? ' …' : '')))
};
function rowsView(d, o) {
  const cell = x => { const L = [].concat(x); return el('td', {}, ...L.map((y, i) => math(String(y).replace(/\$/g, () => nameTex(o.name)) + (i < L.length - 1 ? ',' : ''))).flatMap(m => [m, ' '])); };
  return el('table', { className: 'rows' + (d.table ? ' mt' : '') }, el('tr', {}, ...d.head.map(h => el('th', {}, d.table ? (h ? math(h) : '') : h)), d.keep ? el('th') : ''), ...d.rows.map((r, i) => el('tr', {}, ...r.map(cell), d.keep ? el('td', {}, keepButton(() => add('group', { data: { t: 'group', g: d.keep[i] }, g: d.keep[i], uses: [o] }))) : '')));
}
// one case for each type of answer
function answer(d, o, r) {
  if (r.op.show) return SHOW[r.op.show](d, o, r);
  switch (d.t) {
    case 'betti': return bettiTable(d.b);
    case 'bool': return el('div', { textContent: d.v ? 'Yes' : 'No' });
    case 'text': return el('div', {}, d.v);
    case 'rows': return rowsView(d, o);
    case 'groups': return el('div', {}, ...d.l.map(g => item(math(`\\text{order } ${g.n}:\\quad ${groupTex(g)}`), keepButton(() => add('group', { data: { t: 'group', g }, g, uses: [o] })))));
    case 'group': return item(math(groupTex(d.g) + `,\\quad \\text{order } ${d.g.n}` + (d.more ? `,\\quad ${d.more}` : '')));
    case 'complex': return complexView(d, baseOf(o));
    case 'list': return el('div', {}, ...d.l.map((x, i) => item(el('span', {}, ...(r.names ? [named1(r.names[i]), ' '] : []), math((r.names ? '= ' : '') + tex(x, o, r))), !r.names && keepKind(o, r, x) ? keepButton(() => keep(o, r, x, i)) : '')), d.l.length ? '' : 'None');
  }
  return el('div', {}, math('\\displaystyle ' + tex(d, o, r)));
}
const objTex = (o, brief) => { const K = KINDS[o.kind]; return brief && K.short ? K.short(o) : K.tex ? K.tex(o) : o.data ? tex(o.data, o) : '\\cdots'; };

// ---------- the page ----------
let queue = Promise.resolve();
const done = new Map(); // each formula is typeset once, and copied after that
function typeset(root) {
  const fill = () => { const L = [...root.querySelectorAll('.m')].filter(m => !m.firstChild), left = []; for (const m of L) if (done.has(m.tex)) m.innerHTML = done.get(m.tex); else left.push(m); return left; };
  if (!fill().length) return;
  queue = queue.then(async () => {
    if (!root.isConnected) return; const ready = window.MathJax && MathJax.startup && MathJax.startup.promise; if (!ready) return new Promise(r => setTimeout(r, 200)).then(() => { setTimeout(() => typeset(root)); });
    await ready; const L = fill().filter(m => m.isConnected); if (!L.length) return;
    L.forEach(m => { m.textContent = '\\(' + m.tex + '\\)'; }); await MathJax.typesetPromise(L); L.forEach(m => done.set(m.tex, m.innerHTML)); if (MathJax.typesetClear) MathJax.typesetClear(L); if (done.size > 5000) done.clear();
  }).catch(() => {});
}
function openForm(kind, vals = {}, way = 0) {
  form = { kind, way, vals, name: freshName(kind) }; start = false; draw();
  const i = $('panel').querySelector('form input, form textarea, form select'); if (i) i.focus(); if (innerWidth <= 900) $('panel').scrollIntoView();
}
const link = (text, onclick, props = {}) => el('button', { type: 'button', onclick, ...props }, text);
const plus = (kind, vals, label) => link('New ' + (label || KINDS[kind].label).toLowerCase(), () => openForm(kind, vals));
const show = o => { sel = o; form = null; start = false; learn(o); draw(); };
let start = false; // the page with new objects and examples

// What we say about an object when it is clicked. KINDS[kind].about = { code(o), say(answer, o) } or { run(o) }
async function learn(o) {
  const A = KINDS[o.kind].about; if (!A || o.about || o.error || !o.data) return; if (A.when && !A.when(o)) return;
  if (A.run) { o.about = A.run(o); return; }
  o.about = '…'; const a = await askM2(A.code(o)); const all = d => d.t === 'list' ? d.l.map(all) : d.t === 'str' ? d.v : tex(d, o);
  o.about = a.error ? '' : A.say(all(a.data), o); if (form) drawLeft(); else draw();
}

// ---------- the picture ----------
const rel = new Map(), key = (a, b) => a.v + '<' + b.v, views = {}; // rel: is a contained in b
const top = o => { while (o.inside && objs.includes(o.inside)) o = o.inside; return o; };
const baseRing = o => o.kind === 'ring' ? (o.quot && !objs.some(x => x.kind === 'ideal' && x.ring === o) ? o.quot.ring : o) : o.ring;
const rowsOf = o => o.data.t === 'free' ? o.data.d.length : o.data.g ? o.data.g.r : 0;
// { nodes: [{ o, tex, cap }], le }. The first node may be a ring or a space that contains the others
function classesOf(G) { // the conjugacy classes of subgroups, and which contain a conjugate of which
  if (G.classLattice) return G.classLattice; const C = Groups.subgroupClasses(G).map(c => { const m = new Map(); for (let g = 0; g < G.n; g++) { const K = c.H.map(h => G.conj(g, h)).sort((a, b) => a - b); m.set(K.join(), K); } return { H: c.H, conj: [...m.values()], below: new Set() }; });
  C.forEach(a => C.forEach((b, j) => { if (b.H.length % a.H.length === 0) { const s = new Set(b.H); if (a.conj.some(K => K.every(x => s.has(x)))) a.below.add(j); } })); return G.classLattice = C;
}
function family(o) {
  const mine = f => { const L = objs.filter(x => x.data && !x.error && f(x)); return L.length > 14 ? L.filter(x => x === o || L.indexOf(x) >= L.length - 13) : L; };
  const cap = x => ({ o: x, tex: nameTex(x.name), cap: x.from || '', small: tex(x.data, x) });
  if (o.kind === 'group') {
    const chain = x => { let g = x.g, S = Groups.all(g); while (g.parent) { S = S.map(i => g.emb[i]); g = g.parent; } return { g, S: new Set(S) }; }, r = chain(o).g, L = objs.filter(x => x.kind === 'group' && !x.error && chain(x).g === r).map(x => ({ o: x, tex: nameTex(x.name), small: x.g.n <= 200 && groupType(x.g) || x.desc || '', S: chain(x).S }));
    if (!L.some(x => x.o.g === r)) L.unshift({ tex: 'G', small: groupType(r), S: new Set(Groups.all(r)) });
    let all = null; try { all = r.n <= 200 ? Groups.subgroups(r) : null; } catch (e) { if (!(e instanceof Groups.GroupError)) throw e; }
    // every subgroup when there are few. Otherwise one from each conjugacy class, and all of them on request
    const full = all && (all.length <= 12 || all.length <= 34 && family.all === r), C = all && !full ? classesOf(r) : null, few = C && C.length <= 24, ghost = (H, n) => ({ tex: H.length === 1 ? '1' : `\\langle ${Groups.smallGensOf(r, H).map(x => r.label(x)).join(', ')} \\rangle`, small: n > 1 ? `${n} \\text{ conjugates}` : '', S: new Set(H), ghost: () => { const g = Groups.sub(r, H), P = objs.find(x => x.g === r); show(register(create('group', null, { data: { t: 'group', g }, g, uses: P ? [P] : [] }), true)); } });
    if (full) for (const H of all) if (!L.some(x => x.S.size === H.length && H.every(h => x.S.has(h)))) L.push(ghost(H, 1));
    if (few) { for (const x of L) x.c = C.findIndex(c => c.conj.some(K => K.length === x.S.size && K.every(h => x.S.has(h)))); C.forEach((c, i) => { if (!L.some(x => x.c === i)) L.push({ ...ghost(c.H, c.conj.length), c: i, cls: true }); }); }
    const big = n => Groups.primeFactors(n).reduce((a, p) => a + p[1], 0); L.forEach(x => { x.lev = big(r.n) - big(x.S.size); }); // rows by the number of prime factors of the order
    const inn = (A, B) => A.size <= B.size && [...A].every(x => B.has(x));
    return { nodes: L, le: (a, b) => few && (a.cls || b.cls) ? C[a.c].below.has(b.c) : inn(a.S, b.S), more: all && !full && all.length <= 34 ? { label: `All ${all.length} subgroups`, go: () => { family.all = r; draw(); } } : null, note: few ? 'Subgroups up to conjugacy' : '' };
  }
  if (o.kind === 'ring' && o.type === 'Zn') { const D = Groups.all({ n: o.n + 1 }).filter(d => d && o.n % d === 0); if (D.length > 24) return null; return { nodes: D.map(d => ({ d, tex: d === 1 ? nameTex(o.name) : `(${d % o.n})`, small: d === 1 ? `\\mathbb{Z}/${o.n}` : '', o: d === 1 ? o : null })), le: (a, b) => a.d % b.d === 0 }; }
  const query = { ideal: (a, b) => `isSubset(${a.v}, ${b.v})`, variety: (a, b) => `isSubset(${b.v}, radical ${a.v})`, module: (a, b) => `isContained(${a.v}, ${b.v})`, vec: (a, b) => `isContained(${a.v}, ${b.v})` };
  let L, T, kind = o.kind;
  if (kind === 'ideal' || kind === 'ring') { const R = baseRing(o); if (!R || !R.data) return null; kind = 'ideal'; L = mine(x => x.kind === 'ideal' && x.ring === R); T = { o: R, tex: nameTex(R.name), small: KINDS.ring.tex(R) }; if (o.kind === 'ring' && R !== o) T.quot = o.quot; }
  else if (kind === 'variety') { L = mine(x => x.kind === 'variety' && x.ring === o.ring && x.proj === o.proj); const n = o.ring.vars.length - (o.proj ? 1 : 0); T = { tex: `\\mathbb{${o.proj ? 'P' : 'A'}}^{${n}}` }; }
  else if (kind === 'module') { const m = top(o); L = mine(x => x.kind === 'module' && top(x) === m); }
  else if (kind === 'vec') { L = mine(x => x.kind === 'vec' && x.ring === o.ring && rowsOf(x) === rowsOf(o)); T = { tex: `${baseOf(o)}^{${rowsOf(o)}}` }; }
  else return null;
  if (!o.data) return null;
  const todo = L.flatMap(a => L.filter(b => a !== b && !rel.has(key(a, b))).map(b => [a, b]));
  if (todo.length) { todo.forEach(([a, b]) => rel.set(key(a, b), null)); askM2(`{${todo.map(([a, b]) => query[kind](a, b)).join(', ')}}`).then(a => { todo.forEach(([x, y], i) => rel.set(key(x, y), a.data ? a.data.l[i].v === true : false)); if (form) drawLeft(); else draw(); }); }
  const known = L.filter(a => a === o || L.every(b => a === b || rel.get(key(a, b)) !== null || rel.get(key(b, a)) !== null)), le = (a, b) => rel.get(key(a, b)) === true, ready = L.every(a => L.every(b => a === b || rel.get(key(a, b)) !== null)), N = [];
  for (const x of ready ? L : [o].filter(x => L.includes(x))) { const e = N.find(n => le(n.o, x) && le(x, n.o)); if (e) { e.tex += ' = ' + nameTex(x.name); e.also = [...(e.also || []), x]; if (x === o) e.sel = true; } else N.push({ ...cap(x), small: kind === 'module' && x.inside ? '' : kind === 'variety' ? 'V' + gensTex(x.data.g) : tex(x.data, x) }); }
  if (kind === 'module') return { nodes: N, le: (a, b) => le(a.o, b.o) };
  T.top = true; return { nodes: [T, ...N], le: (a, b) => b.top || !a.top && le(a.o, b.o), quot: T.quot && { has: n => n.top || n.o === T.quot || (n.also || []).includes(T.quot) || le(T.quot, n.o) } };
}
const clip = t => t.length > 90 || /pmatrix/.test(t) ? '' : t; // no room for more under a name
function drawFamily(box, F, o) {
  const nodes = F.nodes.map(n => {
    const b = el(n.o || n.ghost ? 'button' : 'div', { className: 'node' + (n.o === o || n.sel ? ' on' : '') + (n.ghost ? ' ghost' : '') + (F.quot && !F.quot.has(n) ? ' dim' : '') }, el('span', { className: 'n' }, math(n.tex)), n.small && clip(n.small) ? el('span', { className: 's' }, math(clip(n.small))) : '');
    if (n.o || n.ghost) b.onclick = n.ghost || (() => show(n.o)); return Object.assign(n, { el: b });
  });
  const H = Pictures.hasse(nodes, F.le); if (F.note) box.append(el('div', { className: 'title', textContent: F.note })); box.append(H.box); if (F.more) box.append(el('div', { className: 'under' }, link(F.more.label, F.more.go))); return H.place;
}

// the primes, for a ring, an ideal, a polynomial, a module or an affine variety
const drawable = R => R && (R.type === 'Z' || R.type === 'poly' || R.type === 'quot');
const hasPrimes = o => o.kind === 'ring' ? drawable(o) : ['ideal', 'polynomial', 'module'].includes(o.kind) ? drawable(o.ring) : o.kind === 'variety' && !o.proj;
function primesOf(o) {
  const R = o.kind === 'ring' ? o : o.ring, more = o.kind !== 'ring' && o.kind !== 'module' ? [] : objs.filter(x => x.kind === 'ideal' && x.ring === R && x.prime), k = more.map(x => x.v).join();
  if (o.spec && o.spec.k === k) return o.spec; const old = o.spec, S = o.spec = { k };
  const C = { ring: '{}', ideal: `{${o.v}}`, variety: `{${o.v}}`, polynomial: `{ideal ${o.v}}`, module: `fiberIdeals ${o.v}` }[o.kind];
  const through = { ring: `ideal(0_${R.v})`, ideal: o.v, variety: o.v, polynomial: `ideal ${o.v}` }[o.kind], extra = [...more.map(x => x.v)];
  askM2(`primePicture(${R.v}, ${C}, {${extra.join(', ')}}${through ? ` | primeChain ${through}` : ''})`).then(a => { if (a.error) S.error = a.error; else { Object.assign(S, JSON.parse(a.data.v)); if (o.kind === 'ring') S.p.forEach(p => { p.d = 1; }); } if (form) drawLeft(); else draw(); });
  return old && old.p ? old : S;
}
const modP = R => R.coef && R.coef.type === 'Fp' && (n => n > 0 && R.coef.p ** n <= 1100 && (n < 3 || R.coef.p < 8))(R.vars.length) ? R.coef.p : 0; // small enough to draw every point
const primeTex = p => gensTex(p.x), zeroPrime = p => p.s.every(s => s === '0');
// the fiber at a prime p: the presentation matrix of the module with its entries taken mod p, and its rank
function fiberWhy(o, p, d) {
  const R = o.ring, P = R.quot ? R.quot.ring : R, name = nameTex(o.name), S = fetched(o, 'at' + p.s.join(), `${use(P)}matrixAt(${o.v}, ${p.s.every(s => s === '0') ? `ideal(0_${P.v})` : `ideal(${p.s.map(s => R.type === 'Z' ? s + '_ZZ' : s).join(', ')})`})`);
  if (!S.v) return ''; const A = S.v, n = A.r; return A.c === 0 ? `\\(${name}\\) is free, so \\(\\dim ${name}(\\mathfrak{p}) = ${d}\\).` : `${A.m && n * A.c <= 30 ? `Modulo \\(\\mathfrak{p}\\) the relations of \\(${name}\\) become \\(${matrixTex(A)}\\), of rank \\(${n - d}\\).` : `Modulo \\(\\mathfrak{p}\\) the matrix of relations of \\(${name}\\) has rank \\(${n - d}\\).`} So \\(\\dim ${name}(\\mathfrak{p}) = ${n} - ${n - d} = ${d}\\).`;
}
function drawPrimes(box, o) {
  const S = primesOf(o), R = o.kind === 'ring' ? o : o.ring, M = o.kind === 'module', n = R.vars.length, name = nameTex(o.name), real = R.coef && R.coef.type === 'Q';
  if (S.error) { box.append(el('div', { className: 'err' }, S.error)); return; } if (!S.p) { box.append(el('div', { className: 'soft', textContent: 'Computing the primes' })); return; }
  if (S.on && !S.p.includes(S.on)) S.on = null; const opts = { vars: R.vars, on: S.on, spot: S.spot, count: M, click: v => { S.spot = v; S.on = null; draw(); } }, field = R.type === 'quot' || R.type === 'poly';
  if (M && S.on === undefined) S.on = [...S.p].sort((a, b) => b.d - a.d || b.h - a.h)[0]; opts.on = S.on; const word = M ? `\\(\\dim ${name}(\\mathfrak{p}), \\text{ where } ${name}(\\mathfrak{p}) = ${name} \\otimes \\kappa(\\mathfrak{p})\\)` : o.kind === 'ring' ? `\\(\\operatorname{Spec} ${name}\\)` : o.kind === 'polynomial' ? `\\(V(${name})\\)` : o.kind === 'variety' ? `\\(${name}\\)` : `\\(V(${name})\\)`; if (o.kind !== 'variety') box.append(el('div', { className: 'title' }, word));
  const flat = !(M && real && field && n === 2) ? null : el('div', { className: 'tabs mid' }, ...['2D', '3D'].map(t => { const b = link(t, () => { views.flat = t; draw(); }, { className: (views.flat || '2D') === t ? 'on' : '' }); b.setAttribute('aria-pressed', (views.flat || '2D') === t); return b; })); if (flat) box.append(flat);
  const pic = flat && views.flat === '3D' ? Pictures.fibers3(S, R.vars, S.on) : R.type === 'Z' ? Pictures.primeLine(S, opts) : real && field && n === 2 ? Pictures.plane(S, opts) : real && field && n === 1 ? Pictures.complexPlane(S, opts) : real && field && n === 3 ? Pictures.space(S, R.vars, S.on) : field && modP(R) ? Pictures.modPlane(S, R.vars, modP(R), o.kind === 'ring') : null; if (pic) box.append(pic);
  const about = el('div', { className: 'spot' }), fiber = (p, d) => M ? ' ' + fiberWhy(o, p, d) : ''; about.setAttribute('aria-live', 'polite');
  if (S.on) { const p = S.on, k = R.type === 'Z' ? (zeroPrime(p) ? 'the generic point' : '') : modP(R) ? '' : pic && n === 2 ? (p.h === 0 ? 'the generic point of the plane' : p.h === 1 ? 'the generic point of this curve' + (p.path && !p.path.d ? ', which has no curve of real points' : '') : p.pts.length === 0 ? 'a point with no real coordinates' : p.pts.length > 1 ? `one prime with \\(${p.pts.length}\\) real points` : 'a closed point') : pic && n === 3 ? (p.h === 0 ? 'the generic point of the whole space' : p.h === 1 ? 'the generic point of this surface' : p.h === 2 ? 'the generic point of this curve' + (p.none ? ', and we found no curve of real points' : '') : !p.pts.length ? 'a point with no real coordinates' : p.pts.length > 1 ? `one prime with \\(${p.pts.length}\\) real points` : 'a closed point') : pic ? (p.h === 0 ? 'the generic point of the line' : p.pts.length > 1 ? `one prime with \\(${p.pts.length}\\) complex points` : 'a closed point') : ''; about.append(...rich(`\\(\\mathfrak{p} = ${primeTex(p)}\\)${k ? ', ' + k : ''}.${fiber(p, p.d)}`)); }
  else if (S.spot && n === 2) { const v = S.spot, d = Pictures.fiberAt(S, R.vars, v), g = R.vars.map((x, i) => varsTex([x]) + (v[i] ? (v[i] > 0 ? ' - ' : ' + ') + Math.abs(v[i]) : '')).join(',\\ '); about.append(...rich(d === null ? `\\((${v.join(', ')})\\) is not a point of \\(\\operatorname{Spec} ${nameTex(R.name)}\\).` : `\\(\\mathfrak{p} = (${g})\\), the closed point \\((${v.join(', ')})\\).${fiber({ s: R.vars.map((x, i) => `${x}-(${Math.round(v[i] * 4)}/4)`) }, d)}${o.kind === 'ideal' || o.kind === 'polynomial' ? ` It is ${d ? '' : 'not '}in \\(V(${name})\\).` : ''}`)); }
  box.append(about);
  if (S.p.length < 2) return; const maxH = Math.max(...S.p.map(p => p.h));
  const nodes = S.p.map((p, i) => { const has = M || o.kind === 'ring' || p.d, b = el('button', { className: 'node prime' + (p === S.on ? ' on' : '') + (has ? '' : ' dim'), onclick: () => { S.on = S.on === p ? null : p; S.spot = null; draw(); } }, el('span', { className: 'n' }, math(primeTex(p))), M ? el('span', { className: 'd', textContent: p.d }) : ''); if (M) b.lastChild.style.color = Pictures.color(p.d); return { el: b, i, p, up: p.up, lev: maxH - p.h }; });
  // an ideal that is not prime, between the primes in it and the primes that contain it
  if (!M && o.kind !== 'ring' && !S.p.some(p => p.w && p.d)) { nodes.forEach(x => { delete x.lev; }); nodes.push({ I: true, el: el('div', { className: 'node mark' }, el('span', { className: 'n' }, math(o.kind === 'ideal' ? name : o.kind === 'variety' ? `I(${name})` : `(${name})`))) }); }
  const H = Pictures.hasse(nodes, (a, b) => a === b || (a.I ? b.p.d > 0 : b.I ? a.p.w : a.up.includes(b.i))); box.append(H.box); return H.place;
}
// ---------- chains: KINDS[kind].chains = [{ label, when, code(o) or run(o), term(x, i, o) }], from the top down ----------
// a term is { tex, small, gap, def or make }, where gap describes the quotient by the next one
function drawChain(box, o, L) {
  const c = L.find(c => c.label === o.chain) || L[0]; o.chains = o.chains || {};
  if (L.length > 1) box.append(el('div', { className: 'tabs mid' }, ...L.map(x => { const b = link(x.label, () => { o.chain = x.label; draw(); }, { className: x === c ? 'on' : '' }); b.setAttribute('aria-pressed', x === c); return b; })));
  let S = o.chains[c.label];
  if (!S) { S = o.chains[c.label] = {}; if (c.run) { try { S.t = c.run(o); } catch (e) { if (!(e instanceof Bad || e instanceof Groups.GroupError)) throw e; S.error = e.message; } } else { S.code = c.code(o); askM2(S.code).then(a => { if (a.error) S.error = a.error; else S.t = c.finish ? c.finish(a.data.l, o) : a.data.l.map((x, i) => c.term(x, i, o)); if (form) drawLeft(); else draw(); }); } }
  if (S.error) { box.append(el('div', { className: 'err' }, S.error)); return; } if (!S.t) { box.append(el('div', { className: 'soft', textContent: 'Computing' })); return; }
  const keepTerm = (t, i) => async () => { if (t.make) return show(t.make()); if (c.kind === 'ideal') { const [x] = await already(o.ring || o, `{(${S.code})#${i}}`); if (x) return show(x); } show(register(create(c.kind, null, { def: `(${S.code})#${i}${c.at || ''}`, ring: o.ring || o, ...(c.kind === 'module' ? { inside: o } : {}) }), true)); };
  box.append(el('div', { className: 'chain' }, ...S.t.flatMap((t, i) => [el(t.fixed ? 'div' : 'button', { className: 'term' + (t.on ? ' on' : ''), onclick: t.fixed ? null : keepTerm(t, i) }, el('span', { className: 'n' }, math(t.tex)), t.small && clip(t.small) ? el('span', { className: 's' }, math(clip(t.small))) : ''), i < S.t.length - 1 ? el('div', { className: 'gap' }, t.gap ? math(t.gap) : '') : ''])));
}
// the exponents of a monomial ideal, or null
function exponents(o) {
  if (o.kind !== 'ideal' || !isPoly(o) || !o.data || ![2, 3].includes(o.ring.vars.length)) return null; const V = o.ring.vars.map(v => v.replace(/_(\d+)/, '_{$1}')), out = [];
  for (const g of o.data.g) { if (g === '0' || g === '1') return null; const e = V.map(() => 0); let s = g.replace(/\\,/g, ''); while (s) { const i = V.findIndex(v => s.startsWith(v)); if (i < 0) return null; s = s.slice(V[i].length); const m = /^\^\{(\d+)\}/.exec(s); e[i] += m ? +m[1] : 1; if (m) s = s.slice(m[0].length); } out.push(e); }
  const L = out.filter((g, i) => !out.some((h, j) => h.every((x, k) => x <= g[k]) && (h.some((x, k) => x < g[k]) || j < i))); return Math.max(...L.flat()) <= 11 ? L : null;
}
const SUPER = '⁰¹²³⁴⁵⁶⁷⁸⁹', plainMono = (g, V) => g.map((e, i) => e ? V[i] + (e > 1 ? [...String(e)].map(c => SUPER[c]).join('') : '') : '').join('');
function drawStairs(box, o, E) {
  const B = Pictures.multiBetti(E), W = o.ring.vars.map(v => v.replace(/_(\d+)/, '_{$1}')), mono = g => g.map((e, i) => e ? W[i] + (e > 1 ? `^{${e}}` : '') : '').join(''); const V = o.ring.vars.map(v => v.replace('_', '')), t = E.map(g => plainMono(g, V)); box.append(V.length === 2 ? Pictures.staircase(E, V, t, B) : Space.staircase(E, V, t, B, Pictures.STEP) || el('div', { className: 'err', textContent: NO3D }));
  if (B) for (const i in B) { const n = el('div', { className: 'step' }, el('i'), math(`F_{${i}}:`), ' ', math(B[i].sort((a, b) => a[0].reduce((s, x) => s + x) - b[0].reduce((s, x) => s + x)).slice(0, 24).map(([b, k]) => mono(b) + (k > 1 ? `\\ (${k})` : '')).join(',\\ ') + (B[i].length > 24 ? ',\\ \\dots' : ''))); n.firstChild.style.background = Pictures.STEP[i]; box.append(n); }
}
const NO3D = 'This browser cannot draw in 3D.';

// ---------- graphs of polynomials, matrices, subspaces and projective varieties ----------
// asks once and keeps the answer on the object
function fetched(o, k, code) {
  o.pics = o.pics || {}; if (!o.pics[k]) { const S = o.pics[k] = {}; askM2(code).then(a => { if (a.error) S.error = a.error; else S.v = a.data; if (form) drawLeft(); else draw(); }); } return o.pics[k];
}
const number = t => { const m = /^(-?)\\frac\{(\d+)\}\{(\d+)\}$/.exec(t.replace(/\\,/g, '')); return m ? (m[1] ? -1 : 1) * m[2] / m[3] : +t.replace(/\\,/g, ''); };
const rational = R => R.self ? R.self.type === 'Q' : R.type === 'Z' || R.type === 'poly' && R.coef.type === 'Q';
function numbers(o) { const m = o.data.t === 'matrix' && o.data.m; if (!m || !rational(o.ring) || o.data.r !== o.data.c || ![2, 3].includes(o.data.r)) return null; const A = m.map(r => r.map(number)); return A.flat().every(isFinite) ? A : null; }
function basis(o) { const d = o.data, n = rowsOf(o); if (d.t === 'free') return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => +(i === j))); const out = [], red = []; if (!d.g || !d.g.m) return out; for (let j = 0; j < d.g.c; j++) { const v = d.g.m.map(r => number(r[j])), w = [...v]; for (const [p, r] of red) { const c = w[p] / r[p]; r.forEach((x, i) => { w[i] -= c * x; }); } const p = w.findIndex(x => Math.abs(x) > 1e-9); if (p >= 0) { red.push([p, w]); out.push(v); } } return out; }
function graphOf(o) {
  const R = o.ring; if (!R) return null;
  if (o.kind === 'polynomial' && ['poly', 'polyZ'].includes(R.type) && ['Q', 'Z'].includes(R.coef.type) && R.vars.length < 3) return box => {
    const one = R.vars.length === 1, S = fetched(o, 'text', one ? `{toString ${o.v}, demark(",", if ${o.v} == 0 then {"0"} else apply(1 + first degree ${o.v}, i -> toString coefficient((ring ${o.v})_0^i, ${o.v})))}` : `toString ${o.v}`); if (S.error) return box.append(el('div', { className: 'err' }, S.error)); if (!S.v) return;
    box.append(el('div', { className: 'title' }, one ? `\\(y = ${nameTex(o.name)}(${varsTex(R.vars)})\\)` : `\\(z = ${nameTex(o.name)}(${varsTex(R.vars)})\\)`), one ? Pictures.graph(S.v.l[0].v, R.vars[0], Pictures.rootsOf(S.v.l[1].v.split(','))) : Pictures.surface(S.v.v, R.vars) || NO3D);
  };
  if (o.kind === 'variety' && o.proj && R.coef.type === 'Q' && [3, 4].includes(R.vars.length)) return box => {
    const n = R.vars.length, V = R.vars, tabs = [...(n === 3 ? ['Sphere'] : []), ...V.map(v => `\\(${varsTex([v])} = 1\\)`)], t = tabs.includes(o.chart) ? o.chart : tabs[tabs.length - 1], k = t === 'Sphere' ? n - 1 : tabs.indexOf(t) - (n === 3 ? 1 : 0), S = fetched(o, 'chart' + k, `projectivePicture(${o.v}, ${k})`);
    box.append(el('div', { className: 'tabs mid' }, ...tabs.map(x => { const b = link(x, () => { o.chart = x; draw(); }, { className: x === t ? 'on' : '' }); b.setAttribute('aria-pressed', x === t); return b; }))); if (S.error) return box.append(el('div', { className: 'err' }, S.error)); if (!S.v) return; const D = S.d = S.d || JSON.parse(S.v.v), names = V.filter((_, i) => i !== k).map(v => v.replace('_', '')), vars = names.map((_, i) => 'chart_' + i);
    box.append((t === 'Sphere' ? Space.sphere(D.cone, { vars: V, reader: Pictures.reader }) : n === 3 ? Pictures.plane(D.chart, { vars, names }) : Pictures.space(D.chart, vars, null, names)) || NO3D);
  };
  if (o.kind === 'matrix' && numbers(o)) return box => { const A = numbers(o), E = Pictures.eigen(A); box.append((A.length === 2 ? Pictures.matrix2(A) : Space.matrix3(A, E)) || NO3D); if (E.length) box.append(el('div', { className: 'legend' }, 'Real eigenvalues', ...E.map(e => el('span', { textContent: String(+e.l.toFixed(4)).replace('-', '−') })))); };
  if (o.kind === 'vec' && rational(R) && [2, 3].includes(rowsOf(o)) && o.data) return box => { const L = objs.filter(x => x.kind === 'vec' && x.data && !x.error && x.ring === R && rowsOf(x) === rowsOf(o) && (x === o || basis(x).length < rowsOf(o))); box.append(Pictures.subspaces(L.map(x => ({ b: basis(x), on: x === o })), rowsOf(o)) || NO3D); };
  return null;
}

// ---------- a map with its kernel and image: KINDS[kind].map(o, ask) gives { A, B, K, I, coker }, where ask fetches from Macaulay2 ----------
function drawMap(box, o) {
  const D = KINDS[o.kind].map(o, (k, code) => fetched(o, k, code)); if (D.error) { box.append(el('div', { className: 'err' }, D.error)); return; } if (D.wait) { box.append(el('div', { className: 'soft', textContent: 'Computing' })); return; }
  const node = (t, c, r) => { const b = el(t.go ? 'button' : 'div', { className: 'node', onclick: t.go || null }, el('span', { className: 'n' }, math(t.tex)), t.small && clip(t.small) ? el('span', { className: 's' }, math(clip(t.small))) : ''); return { b, c, r }; }, zero = { tex: o.kind === 'hom' ? '1' : '0' };
  const N = [node(D.B, 1, 0), node(D.A, 0, 1), node(D.I, 1, 1), node(D.K, 0, 2), node(zero, 1, 2), node(zero, 0, 3)], h = Object.assign(document.createElement('div'), { className: 'hasse' }), S = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), gap = D.coker ? el('div', { className: 'node s' }, math(D.coker)) : null, name = el('div', { className: 'node s' }, math(nameTex(o.name))); h.append(S, ...N.map(n => n.b), name, ...(gap ? [gap] : [])); box.append(h);
  return () => {
    if (!h.isConnected) return; const W = box.clientWidth, X = [W * .27, W * .73], H = 88, y = r => r * H, at = n => [X[n.c], y(n.r)], put = (e, x, t) => { e.style.left = x - e.offsetWidth / 2 + 'px'; e.style.top = t + 'px'; }; h.style.width = W + 'px'; h.style.height = 3 * H + 40 + 'px'; S.setAttribute('width', W); S.setAttribute('height', 3 * H + 40); N.forEach(n => put(n.b, ...at(n)));
    let d = ''; for (const [a, b] of [[0, 2], [2, 4], [1, 3], [3, 5]]) d += `M${X[N[a].c]} ${y(N[a].r) + N[a].b.offsetHeight + 2}V${y(N[b].r) - 4}`; for (const [a, b, two] of [[1, 2, 1], [3, 4, 0]]) { const x0 = X[0] + N[a].b.offsetWidth / 2 + 8, x1 = X[1] - N[b].b.offsetWidth / 2 - 8, t = y(N[a].r) + 14; d += `M${x0} ${t}H${x1}M${x1 - 7} ${t - 5}L${x1} ${t}L${x1 - 7} ${t + 5}` + (two ? `M${x1 - 14} ${t - 5}L${x1 - 7} ${t}L${x1 - 14} ${t + 5}` : ''); }
    S.innerHTML = `<path d="${d}" fill="none" stroke="#8b9298" stroke-width="1.3"/>`; put(name, W / 2, H - 14); if (gap) { gap.style.left = X[1] - 12 - gap.offsetWidth + 'px'; gap.style.top = H / 2 + 2 + 'px'; } h.style.visibility = 'visible';
  };
}
const VIEW = { ideal: 'Ideals', ring: 'Ideals', module: 'Submodules', group: 'Subgroups', variety: 'Varieties', vec: 'Subspaces' };
let place = null;
function drawLeft() {
  const bar = $('objects'); bar.replaceChildren(...objs.map(o => { const b = link(math(nameTex(o.name)), () => show(o), { className: 'ob' + (o === sel && !form && !start ? ' on' : ''), title: '' }); b.setAttribute('aria-label', `${KINDS[o.kind].label} ${o.name}`); b.setAttribute('aria-pressed', o === sel); return b; }), objs.length ? link('New', () => { start = true; form = null; draw(); }, { className: 'new' + (start || form ? ' on' : '') }) : '', objs.length > 1 ? link('Delete all', () => remove(objs), { className: 'del' }) : '', undo ? el('span', { className: 'soft' }, `Deleted ${undo.D.length > 4 ? undo.D.length + ' objects' : undo.D.map(o => o.name).join(', ')}. `, link('Undo', () => { ({ objs, gone, sel } = undo); undo = null; form = null; start = !sel; draw(); }, { className: 'del' })) : '');
  const box = $('pic'), o = sel; box.textContent = ''; place = null; let any = false;
  if (o && !o.error && o.data && !start) {
    const P = hasPrimes(o), C = (KINDS[o.kind].chains || []).filter(c => !c.when || c.when(o)), E = exponents(o), Gr = graphOf(o), F = VIEW[o.kind] && !(o.kind === 'ring' && o.type === 'polyZ' && !objs.some(x => x.ring === o)) ? family(o) : null, v0 = views[o.kind] || (o.kind === 'module' && P && !(F && F.nodes.length > 1) || !F && !Gr || o.kind === 'variety' && !o.proj ? 'primes' : ['variety', 'polynomial', 'matrix'].includes(o.kind) ? 'graph' : 'inside'); let v = v0;
    const T = [F && ['inside', VIEW[o.kind]], P && ['primes', o.kind === 'module' ? 'Fibers' : o.kind === 'variety' ? 'Graph' : 'Primes'], C.length && ['chain', 'Chains'], E && ['stairs', 'Staircase'], Gr && ['graph', 'Graph'], KINDS[o.kind].map && ['map', 'Kernel and image']].filter(Boolean); if (T.length && !T.some(t => t[0] === v)) v = T[0][0];
    if (T.length > 1) box.append(el('div', { className: 'tabs' }, ...T.map(([k, t]) => { const b = link(t, () => { views[o.kind] = k; draw(); }, { className: k === v ? 'on' : '' }); b.setAttribute('aria-pressed', k === v); return b; })));
    if (T.length) { any = true; if (v === 'primes') place = drawPrimes(box, o); else if (v === 'inside') place = drawFamily(box, F, o); else if (v === 'chain') drawChain(box, o, C); else if (v === 'graph') Gr(box); else if (v === 'map') place = drawMap(box, o); else drawStairs(box, o, E); }
  }
  $('cols').classList.toggle('one', !any); $('showcode').hidden = !objs.some(o => o.def); typeset($('objects')); typeset(box);
  if (place) { const f = place; f(); queue = queue.then(() => { f(); }); }
}
addEventListener('resize', () => { if (place) place(); Space.render(); });
window.showObject = o => show(o);
window.submoduleObject = (M, def, from) => register(create('module', null, { def, ring: M.ring, inside: M, from }), true);
window.groupObject = (g, P) => register(create('group', null, { data: { t: 'group', g }, g, uses: P ? [P] : [] }), true);

// ---------- forms ----------
// each field gives { input, get, peek }. get() returns text or an object, and peek() is what the other fields may look at
// a table for the entries of a matrix. Tab goes to the next entry and Enter to the next row. At the end of the first row Tab adds a column,
// and at the end of the table Enter adds a row. An empty column or row that was added this way goes away again
function entries(x, old) {
  const fixed = x.size && x.size(form.seen), box = el('div', { className: 'grid' }), tab = el('div', { className: 'cells' }), split = s => s.replace(/\r/g, '').replace(/\n+$/, '').split('\n').map(l => l.split(/\t|,/).map(c => c.trim()));
  let A = old ? split(old).map(r => r.map(c => c === '0?' ? '' : c)) : [['', ''], ['', '']], autoR = false, autoC = false; const shape = (m, n) => { A = Array.from({ length: m }, (_, i) => Array.from({ length: n }, (_, j) => (A[i] || [])[j] || '')); }; shape(fixed ? fixed[0] : A.length, fixed ? fixed[1] : Math.max(...A.map(r => r.length)));
  const m = () => A.length, n = () => A[0].length, cell = (i, j) => tab.children[i * n() + j], blankR = i => A[i].every(c => !c), blankC = j => A.every(r => !r[j]), at = (i, j) => { const c = cell(i, j); if (c) { c.focus(); c.select(); } };
  const changed = () => box.dispatchEvent(new Event('input', { bubbles: true })), build = () => { tab.style.gridTemplateColumns = `repeat(${n()}, minmax(2.6em, 5.5em))`; tab.replaceChildren(...A.flatMap((r, i) => r.map((v, j) => { const c = el('input', { value: v, placeholder: '0', autocomplete: 'off', spellcheck: false, ariaLabel: `Row ${i + 1}, column ${j + 1}` }); c.oninput = () => { A[i][j] = c.value; if (c.value.trim()) { if (i === m() - 1) autoR = false; if (j === n() - 1) autoC = false; } }; c.onfocus = () => c.select(); c.onkeydown = e => key(e, i, j, c); c.onpaste = e => paste(e, i, j); return c; }))); size.textContent = `${m()} × ${n()}`; };
  const resize = (a, b) => { if (fixed || a < 1 || b < 1 || a > 30 || b > 30) return; shape(a, b); build(); changed(); };
  const tidy = () => { if (autoC && n() > 1 && blankC(n() - 1)) shape(m(), n() - 1); if (autoR && m() > 1 && blankR(m() - 1)) shape(m() - 1, n()); autoC = autoR = false; };
  function key(e, i, j, c) {
    const go = (a, b) => { e.preventDefault(); at(a, b); };
    if (e.key === 'Tab' && !e.shiftKey && !fixed && i === 0 && j === n() - 1 && A.every((r, k) => !k || blankR(k))) { if (autoC && !c.value.trim()) { autoC = false; if (n() > 1) { shape(m(), n() - 1); build(); changed(); } if (m() > 1) go(1, 0); return; } if (c.value.trim() && n() < 30) { shape(m(), n() + 1); autoC = true; build(); changed(); go(0, n() - 1); } return; }
    if (e.key === 'Enter') {
      if (e.ctrlKey || e.metaKey) return; e.preventDefault(); if (autoC && blankC(n() - 1) && n() > 1) { shape(m(), n() - 1); build(); changed(); } autoC = false;
      if (i < m() - 1) return at(i + 1, 0); if (fixed || blankR(i)) { if (!A.every((r, k) => blankR(k))) { if (!fixed && m() > 1 && blankR(m() - 1)) shape(m() - 1, n()); build(); changed(); box.closest('form').requestSubmit(); } return; } shape(m() + 1, n()); autoR = true; build(); changed(); at(m() - 1, 0);
    }
    if (e.key === 'ArrowDown' && i < m() - 1) go(i + 1, j); if (e.key === 'ArrowUp' && i) go(i - 1, j); if (e.key === 'ArrowRight' && c.selectionStart === c.value.length && j < n() - 1) go(i, j + 1); if (e.key === 'ArrowLeft' && c.selectionEnd === 0 && j) go(i, j - 1);
  }
  function paste(e, i, j) { const t = e.clipboardData.getData('text'); if (!/[\n\t,]/.test(t)) return; e.preventDefault(); const B = split(t.trim()), w = Math.max(...B.map(r => r.length)); if (!fixed) shape(Math.min(30, Math.max(m(), i + B.length)), Math.min(30, Math.max(n(), j + w))); B.forEach((r, a) => r.forEach((v, b) => { if (A[i + a] && j + b < n()) A[i + a][j + b] = v; })); build(); changed(); at(Math.min(m() - 1, i + B.length - 1), Math.min(n() - 1, j + w - 1)); }
  const size = el('span', { className: 'soft' }), ctl = (t, name, f) => { const b = link(t, f); b.setAttribute('aria-label', name); return b; };
  box.setAttribute('role', 'group'); box.setAttribute('aria-label', call(x.label, form.seen)); build(); box.append(tab, fixed ? '' : el('div', { className: 'size' }, size, el('span', { className: 'soft' }, 'rows ', ctl('−', 'Remove a row', () => resize(m() - 1, n())), ' ', ctl('+', 'Add a row', () => resize(m() + 1, n()))), el('span', { className: 'soft' }, 'columns ', ctl('−', 'Remove a column', () => resize(m(), n() - 1)), ' ', ctl('+', 'Add a column', () => resize(m(), n() + 1)))));
  const text = z => A.map(r => r.map(c => c.trim() || z).join(', ')).join('\n');
  return { input: box, keep: () => text('0?'), get: () => { if (A.every(r => r.every(c => !c.trim()))) throw new Bad('Fill in at least one entry.'); tidy(); return text('0'); } };
}
function field(x) {
  const old = form.vals[x.id];
  if (x.type === 'text' || x.type === 'area') {
    const small = /^(n|d|p|k|m|a)$/.test(x.id) && x.type === 'text' && x.val.length < 3;
    const i = el(x.type === 'area' ? 'textarea' : 'input', { value: old ?? x.val, spellcheck: false, autocomplete: 'off', placeholder: call(x.hint, form.seen) || '', className: small ? '' : 'wide' }); if (small) i.size = 5;
    return { input: i, get: () => i.value, keep: () => i.value };
  }
  if (x.type === 'grid') return entries(x, old);
  if (x.type === 'choice') { const s = el('select', {}, ...x.opts.map(o => el('option', { value: o[0], textContent: o[1] }))); s.value = old ?? x.opts[0][0]; return { input: s, get: () => s.value, keep: () => s.value }; }
  if (x.type === 'coef') {
    const fs = objs.filter(o => o.kind === 'field' && !o.error && !o.self), s = el('select', {}, el('option', { value: 'QQ', textContent: 'ℚ' }), el('option', { value: 'p', textContent: 'ℤ/p' }), el('option', { value: 'ZZ', textContent: 'ℤ' }), ...fs.map(o => el('option', { value: o.v, textContent: o.name })));
    const init = old && old.self ? (old.self.type === 'Q' ? 'QQ' : 'p') : old && old.v ? old.v : old ? old.s : 'QQ', p = el('input', { value: old && old.p ? old.p : '101', size: 5, ariaLabel: 'The prime p' }); p.style.marginLeft = '.5em';
    s.value = init; p.hidden = init !== 'p'; s.onchange = () => { p.hidden = s.value !== 'p'; };
    return { input: s, more: p, keep: () => ({ s: s.value, p: p.value }), get: () => s.value === 'QQ' ? QQ : s.value === 'ZZ' ? ZZ : s.value === 'p' ? primeField(p.value.trim()) : (o => ({ code: o.v, tex: nameTex(o.name), type: 'field', field: o }))(fs.find(o => o.v === s.value)) };
  }
  const c = usable(x), autos = (x.autos || []).filter(a => !same(a.kind, a.make()));
  if (!c.length && !autos.length) return { input: el('span', {}, ...x.kinds.map(k => plus(k, {})).flatMap(b => [b, ' '])), keep: () => undefined, get: () => { const k = KINDS[x.kinds[0]].label.toLowerCase(); throw new Bad(`Make ${/^[aeiou]/.test(k) ? 'an' : 'a'} ${k} first.`); } };
  const s = el('select', { className: 'obj' }, ...c.map(o => el('option', { value: o.v, textContent: o.name })), ...autos.map((a, i) => el('option', { value: 'new' + i, textContent: `new ${a.label}` })));
  const pre = [old, sel, sel && sel.ring].find(o => c.includes(o)); s.value = typeof old === 'string' && [...s.options].some(o => o.value === old) ? old : pre ? pre.v : c.length ? c[c.length - 1].v : 'new0';
  const pick = () => c.find(o => o.v === s.value);
  form.seen[x.id] = pick() || (a => a && { kind: a.kind, ...a.make() })(autos[+s.value.slice(3)]);
  return { input: s, watch: true, keep: () => pick() || s.value, get: later => pick() || (a => { const o = create(a.kind, null, a.make()); later.push(o); return o; })(autos[+s.value.slice(3)]) };
}
function drawForm(p) {
  const kind = KINDS[form.kind], way = kind.ways[form.way], get = {}, F = {};
  p.append(el('h2', { textContent: 'New ' + kind.label.toLowerCase() }),
    el('div', { className: 'tabs ways' }, ...(kind.ways.length > 1 ? kind.ways : []).map((w, i) => { const b = el('button', { type: 'button', textContent: w.label, className: i === form.way ? 'on' : '', onclick: () => { form.way = i; draw(); } }); b.setAttribute('aria-pressed', i === form.way); return b; })));
  const f = el('form', { noValidate: true }); form.seen = {};
  const put = (id, label, { input, more }) => { input.id = 'f-' + id; f.append(el('div', { className: 'field' }, el('label', { htmlFor: input.id, textContent: label }), input, more || '')); };
  const save = () => { form.name = name.value; for (const k in F) form.vals[k] = F[k].keep(); };
  for (const x of way.fields) { F[x.id] = field(x); put(x.id, call(x.label, form.seen), F[x.id]); if (F[x.id].watch) F[x.id].input.onchange = () => { save(); draw(); $('f-' + x.id).focus(); }; }
  const name = el('input', { value: form.name, size: 4, autocomplete: 'off', spellcheck: false }); put('name', 'Name', { input: name });
  const err = el('div', { className: 'err' }); err.setAttribute('aria-live', 'polite');
  f.append(err, el('div', { className: 'row' }, el('button', { className: 'main', textContent: 'Create' }), el('button', { type: 'button', textContent: 'Cancel', onclick: () => { form = null; start = !objs.length; draw(); } })));
  f.oninput = () => { err.textContent = ''; save(); };
  f.onsubmit = e => {
    e.preventDefault(); save();
    try {
      const v = {}, fresh = []; for (const k in F) v[k] = F[k].get(fresh);
      const n = name.value.trim();
      if (!/^[A-Za-z]\d*$/.test(n)) throw new Bad('A name is one letter, or a letter and a number like I2.');
      const d = way.make(v), letter = x => x.split('_')[0];
      for (const o of fresh) if (o.name === n) o.name = [...KINDS[o.kind].names].find(c => c !== n && !taken(c)) || o.name + '1';
      if (taken(n) || (d.vars || []).some(x => letter(x) === n) || fresh.some(o => o.vars.some(x => letter(x) === n))) throw new Bad(n + ' is already used.');
      if (d.vars) { const c = objs.find(o => d.vars.some(x => letter(x) === o.name)); if (c) throw new Bad(`${c.name} is the name of an object, so it cannot be a variable.`); }
      fresh.forEach(x => register(x)); add(form ? form.kind : kindKey, d, n);
    } catch (x) { if (!(x instanceof Bad || x instanceof Groups.GroupError)) throw x; err.replaceChildren(...rich(x.message)); typeset(err); }
  };
  const kindKey = form.kind; p.append(f);
}

// ---------- the options of an object ----------
const refs = o => [o.ring, o.to, o.quot, o.G, o.H, o.coef && o.coef.field, ...(o.uses || [])];
const usedBy = (o, L) => L.some(x => x !== o && (refs(x).includes(o) || [x.def, ...x.results.map(r => r.code)].some(c => c && new RegExp(`(?<![A-Za-z0-9])${o.v}q?\\b`).test(c))));
// deleting an object also deletes what is made over it: the ideals of a ring, the maps from a module, ...
const over = (x, o) => [x.ring, x.to, x.G, x.H, x.src, x.tgt, x.coef && x.coef.field, x.quot && x.quot.ring].includes(o);
function remove(D) {
  const was = { objs, gone, sel, D }, i = objs.indexOf(sel); D = new Set(D); for (let n = 0; n < D.size;) { n = D.size; for (const x of objs) if ([...D].some(o => over(x, o))) D.add(x); }
  was.D = [...D]; objs = objs.filter(x => !D.has(x)); let G = gone.concat(was.D); for (let n = -1; n !== G.length;) { n = G.length; G = G.filter(o => usedBy(o, objs.concat(G))); } gone = G.filter(o => ![...objs].includes(o));
  if (D.has(sel)) sel = objs[Math.min(i, objs.length - 1)] || null; form = null; start = !sel; undo = was; draw();
}
const homogeneous = o => { const x = o.quot || o, d = x.data || {}; return d.h ?? d.homog; };
const missing = (o, op, g) => { // why we cannot use this option, or '' when we can, or null when it does not belong here
  for (const x of [g, op]) if (x.when && !x.when(o)) return x.need || x.when.need || null;
  return op.homog && homogeneous(o) === false ? 'This needs generators whose terms all have the same degree.' : '';
};
const nameOf = (o, op, g) => { const l = call(op.label, o); return g.title === 'Is it' ? 'Is it ' + l : l; };
const options = o => { const L = KINDS[o.kind].groups.flatMap(g => g.ops.map(op => ({ g, op, why: missing(o, op, g) })).filter(x => x.why !== null).map(x => ({ ...x, label: nameOf(o, x.op, g) }))); return L.filter(x => !x.why || !L.some(y => y !== x && !y.why && y.label === x.label)); };
const partners = (o, g) => usable({ kinds: g.other.kinds }).filter(x => (g.other.self || x !== o) && (g.other.match ? g.other.match(x, o) : x.ring === o.ring));
const asksNumber = (o, op, g) => g.num && (op.run ? true : [op.code, op.pre].some(c => c && call(c, o).includes('@')));
const say = (box, m) => { box.replaceChildren(...rich(m)); typeset(box); };
async function go(o, { g, op }, a = {}) { // a: { other, n, text, shown }
  if (op.open) { if (op.open.field === 'coef') return openForm('ring', { coef: o }); return openForm(op.open.kind, { [op.open.field]: o }, op.open.way || 0); }
  if (op.make) { const x = await op.make(o, add, askM2, a); if (x) { sel = x; form = null; draw(); } return; }
  run(o, op, a);
}
// an option that cannot be used yet is gray and says why, on hover and when it is clicked
function option(o, x, act, err) {
  const b = link(x.text || x.label, async () => { if (x.why) return say(err, x.why); say(err, ''); try { await act(); } catch (e) { if (!(e instanceof Bad || e instanceof Groups.GroupError)) throw e; say(err, e.message); } });
  if (x.why) { b.setAttribute('aria-disabled', 'true'); b.append(el('span', { className: 'tip' }, x.why)); } return b;
}
const errBox = () => { const e = el('div', { className: 'err small' }); e.setAttribute('aria-live', 'polite'); return e; };

function drawObject(p, o) {
  const K = KINDS[o.kind], view = K.view && o.data, head = `${nameTex(o.name)} ${K.sep || '='} \\displaystyle ${objTex(o)}`;
  p.append(el('h2', {}, el('button', { className: 'name', onclick: () => show(o) }, math(view ? nameTex(o.name) : head))));
  if (view) p.append(complexView(o.data, baseOf(o)));
  if (K.detail && !o.error) { const t = K.detail(o); if (t) p.append(el('div', { className: 'soft' }, math(t))); }
  if (o.from) p.append(el('div', { className: 'soft' }, math(`${nameTex(o.name)} = ${o.from}`)));
  if (o.error) { p.append(el('div', { className: 'err' }, o.error)); p.append(el('div', { className: 'acts' }, link('Delete', () => remove([o])))); return; }
  if (o.about) p.append(el('p', { className: 'about' }, o.about));
  const all = options(o), err = errBox(), also = all.filter(x => x.op.also);
  if (also.length) p.append(el('div', { className: 'acts also' }, el('span', { className: 'soft', textContent: 'See as' }), ...also.map(x => option(o, { ...x, text: x.op.also }, () => go(o, x), err))));
  const row = el('div', { className: 'acts' }), main = (K.main || []).map(l => all.find(x => x.label === l && !x.g.input && !x.g.num && !x.why)).filter(Boolean).slice(0, 4);
  for (const x of main) row.append(option(o, x, () => { o.mode = ''; return go(o, x); }, err));
  const G = K.groups.filter(g => g.other && !(g.when && !g.when(o))), P = [...new Set(G.flatMap(g => partners(o, g)))], kinds = [...new Set(G.flatMap(g => g.other.kinds))].map(k => KINDS[k].label.toLowerCase());
  const mode = m => () => { o.mode = o.mode === m ? '' : m; if (o.mode === 'with') o.cur = null; draw(); };
  if (G.length) row.append(option(o, { label: 'Combine with…', why: P.length ? '' : `There is no other ${kinds.join(' or ')} here to combine it with.` }, mode('with'), err));
  row.append(option(o, { label: 'More' }, mode('more'), err), link('Delete', () => remove([o]))); [...row.children].forEach(b => { const on = b.textContent === 'More' && o.mode === 'more' || /^Combine/.test(b.textContent) && o.mode === 'with'; if (/^(More|Combine)/.test(b.textContent)) b.setAttribute('aria-expanded', on); b.classList.toggle('on', on); });
  p.append(row, err); if (o.mode === 'with' && P.length) p.append(drawWith(o, G, P));
  if (o.mode === 'more') p.append(drawMore(o, all));
  if (o.cur && o.results.includes(o.cur)) p.append(drawAnswer(o, o.cur));
  const old = o.results.filter(r => r !== o.cur && !r.aside); if (old.length) p.append(el('div', { className: 'old' }, 'Earlier: ', ...old.slice(0, 8).flatMap(r => [link(r.label, () => { o.cur = r; draw(); }), ' '])));
}
function drawAnswer(o, r) {
  const single = r.data && !['list', 'rows', 'groups'].includes(r.data.t) && !r.op.show && !r.names && keepKind(o, r, r.data);
  return el('div', { className: 'res' }, el('div', { className: 'h' }, el('strong', {}, r.label), single ? keepButton(() => keep(o, r, r.data)) : ''),
    el('div', { className: 'b' }, r.error ? el('div', { className: 'err' }, r.error) : r.data ? (r.lead ? el('div', { className: 'item' }, math(r.lead)) : '') : r.wait ? '' : '…', r.self ? el('div', {}, r.self) : r.data && !r.wait ? answer(r.data, o, r) : r.wait ? '…' : ''), r.why ? el('div', { className: 'why' }, r.why) : '',
    r.say || r.code ? el('details', { open: !!o.det, ontoggle: e => { o.det = e.target.open; } }, el('summary', { textContent: 'Details' }), r.say ? el('div', { className: 'say' }, r.say) : '', r.code ? el('div', { className: 'cmd', textContent: short(r.code) }) : '') : '');
}
// a second object: the short answers at once, the other options as links
function drawWith(o, G, P) {
  const box = el('div', { className: 'with' }), err = errBox(); if (!P.includes(o.other)) o.other = P.length === 1 ? P[0] : null;
  box.append(el('div', { className: 'tabs' }, ...P.map(x => { const b = link(math(nameTex(x.name)), () => { o.other = x; draw(); }, { className: x === o.other ? 'on' : '' }); b.setAttribute('aria-pressed', x === o.other); return b; }))); if (!o.other) return box;
  const x = o.other, m = o.memo = o.memo || {}; o.pairs = o.pairs || {}; const row = el('div', { className: 'acts' }); let num = null;
  for (const g of G) if (partners(o, g).includes(x)) for (const op of g.ops) {
    const why = missing(o, op, g); if (why === null) continue;
    if (op.quick && !why) { const k = x.v + g.title + op.label; if (!o.pairs[k]) { o.pairs[k] = 1; setTimeout(() => { o.pairs[k] = run(o, op, { other: x, aside: true }); const r = o.pairs[k]; r.aside = true; if (o.kind === 'ideal') r.ready.then(async () => { if (r.data && r.data.t === 'ideal') { const [z] = await already(o.ring, `{${r.v}}`); if (z) { r.is = z; draw(); } } }); draw(); }); } const r = o.pairs[k]; if (r !== 1) box.append(el('div', { className: 'item' }, r.error ? r.error : r.data ? math(`${r.from} = ${r.is && objs.includes(r.is) ? nameTex(r.is.name) : tex(r.data, o, r)}`) : r.label, r.data && !(r.is && objs.includes(r.is)) && keepKind(o, r, r.data) ? keepButton(() => keep(o, r, r.data)) : '')); continue; }
    const n = asksNumber(o, op, g); if (n && !num) { num = el('input', { value: m.n ?? g.num, size: 3, ariaLabel: 'n', className: 'num' }); num.oninput = () => { m.n = num.value; }; }
    row.append(option(o, { label: nameOf(o, op, g) + (n ? ' n' : ''), why }, () => { const a = { other: x }; if (n) { a.n = num.value.trim(); if (!/^\d{1,5}$/.test(a.n)) throw new Bad('Enter a whole number.'); } return go(o, { g, op }, a); }, err));
  }
  if (num) row.append(el('label', {}, 'n = ', num)); box.append(row, err); return box;
}
function drawMore(o, all) {
  const box = el('div', { className: 'more' }), find = el('input', { value: o.search || '', placeholder: 'Find an option', ariaLabel: 'Find an option', className: 'find', autocomplete: 'off', spellcheck: false }), list = el('div'); box.append(find, list); o.opened = o.opened || {};
  const act = (x, focus) => { if (x.g.other) { o.mode = 'with'; return draw(); } if (x.g.input || x.g.num) { o.search = ''; o.opened[x.g.title] = true; draw(); const i = $('panel').querySelector(`[data-g="${CSS.escape(x.g.title)}"] input`); if (i) i.focus(); return; } return go(o, x); };
  const fill = () => {
    list.textContent = ''; const q = (o.search || '').trim().toLowerCase(), err = errBox();
    if (q) { const L = all.filter(x => x.label.toLowerCase().includes(q)); list.append(L.length ? el('div', { className: 'acts' }, ...L.map(x => option(o, x, () => act(x), err))) : el('div', { className: 'soft', textContent: 'No option with that name.' }), err); return typeset(list); }
    for (const g of KINDS[o.kind].groups) { if (g.other) continue; const L = all.filter(x => x.g === g); if (!L.length) continue; const d = el('details', { open: !!o.opened[g.title], ontoggle: e => { o.opened[g.title] = e.target.open; } }, el('summary', { textContent: g.title }), groupRow(o, g, L)); d.dataset.g = g.title; list.append(d); }
    if (o.def) list.append(el('details', {}, el('summary', { textContent: 'Macaulay2 code' }), el('div', { className: 'cmd', textContent: `${o.name} = ${o.shown || short(o.def)}` }))); typeset(list);
  };
  find.oninput = () => { o.search = find.value; fill(); }; fill(); return box;
}
function groupRow(o, g, L) {
  const row = el('div', { className: 'acts' }), err = errBox(), memo = o.memo = o.memo || {}; let num = null, inp = null;
  if (g.input && L.some(x => !x.why)) { inp = el('input', { value: memo[g.title] ?? '', placeholder: call(g.input.hint, o), ariaLabel: g.title, autocomplete: 'off', spellcheck: false, className: 'el' }); inp.oninput = () => { memo[g.title] = inp.value; say(err, ''); }; row.append(inp); }
  for (const x of L) {
    const n = !x.why && asksNumber(o, x.op, g); if (n && !num) { num = el('input', { value: memo[g.title] ?? g.num, size: 3, ariaLabel: g.title, className: 'num' }); num.oninput = () => { memo[g.title] = num.value; say(err, ''); }; row.append(num); }
    row.append(option(o, { ...x, text: call(x.op.label, o) }, () => {
      const a = {}; try { if (n) { a.n = num.value.trim(); if (!/^\d{1,5}$/.test(a.n)) throw new Bad('Enter a whole number.'); } if (g.input) { a.text = g.input.read(o, inp.value); a.shown = shownTex(inp.value); } } catch (e) { (inp || num).focus(); throw e; }
      return go(o, x, a);
    }, err));
  }
  const first = () => [...row.querySelectorAll('button')].find(b => !b.hasAttribute('aria-disabled')); for (const i of [inp, num]) if (i) i.onkeydown = e => { if (e.key === 'Enter' && first()) first().click(); };
  return el('div', {}, row, err);
}
const shownTex = s => s.trim().replace(/\s*\n\s*/g, ', ').replace(/\*/g, '').replace(/\^\s*\(?(-?\d+)\)?/g, '^{$1}').replace(/([A-Za-z])_?(\d+)/g, '$1_{$2}').replace(/(\d)\s+(?=\d)/g, '$1\\,').replace(/[#$%&~\\]/g, m => m === '\\' ? '\\' : '\\' + m);

function drawStart(p) {
  p.append(el('h2', { textContent: 'New' }), ...AREAS.map(a => el('div', { className: 'area' }, el('span', { className: 'soft', textContent: a.label }), el('div', { className: 'acts' }, ...a.kinds.map(k => link(KINDS[k].label, () => openForm(k)))))),
    el('h2', { textContent: 'Examples', style: 'margin-top:1.3em' }), el('div', { className: 'acts' }, ...EXAMPLES.map(x => link(x.label, () => example(x)))));
}
function draw() {
  const p = $('panel'), a = document.activeElement, was = a && (p.contains(a) || $('pic').contains(a) || $('objects').contains(a)) && a.tagName === 'BUTTON' ? [a.closest('#panel, #pic, #objects').id, a.textContent] : null, find = a && a.className === 'find';
  if (!sel && !form) start = true; drawLeft(); p.textContent = '';
  if (form) drawForm(p); else if (start) drawStart(p); else drawObject(p, sel);
  typeset(p); if (!$('code').hidden) $('code').value = script();
  if (was) { const b = [...$(was[0]).querySelectorAll('button')].find(b => b.textContent === was[1]); if (b) b.focus({ preventScroll: true }); } if (find) { const f = p.querySelector('.find'); if (f) f.focus(); }
}
function example(x) {
  let last = null; const go1 = (o, label) => { last = o; o.ready.then(() => { if (o.error) return; for (const g of KINDS[o.kind].groups) if (!g.when || g.when(o)) for (const op of g.ops) if (call(op.label, o) === label && (!op.when || op.when(o))) { run.quiet = true; run(o, op); run.quiet = false; return; } }); };
  go1.later = (o, L) => { last = o; [...L].reverse().forEach(l => go1(o, l)); };
  x.make((k, d, n) => add(k, d, n && !taken(n) ? n : undefined), go1, views); if (last) { sel = last; start = false; draw(); }
}
// everything on the page that Macaulay2 computed, as Macaulay2 code
function script() {
  // in the order things were made, which is the order of the numbers in o1, r2, ...
  const plain = c => c.replace(/^(use \w+; )+/, ''), uses = c => [...(/^(use \w+; )+/.exec(c) || [''])[0].matchAll(/use \w+/g)].map(m => m[0]);
  const parts = every().filter(o => !o.error && o.def).flatMap(o => [[o.v, o.script || [...uses(o.def), `${o.v} = ${plain(o.def)}`]], ...(gone.includes(o) ? [] : o.results).filter(r => r.data && r.code).map(r => [r.v, [...(r.use ? r.use.split('; ') : []), r.code]])]);
  const L = parts.sort((a, b) => a[0].slice(1) - b[0].slice(1)).flatMap(p => p[1]).map(l => named(l.replace(/(?<!\()symbol ([A-Za-z])(?=[,\]])/g, '$1'))), H = [], need = t => { for (const h in HELPERS) if (!H.includes(h) && new RegExp(`\\b${h}\\b`).test(t)) { H.push(h); need(HELPERS[h].slice(h.length)); } };
  need(L.join('\n')); return ['needsPackage "Complexes"', ...H.reverse().map(h => HELPERS[h]), ...L].join('\n');
}
$('showcode').onclick = () => { const c = $('code'); c.hidden = !c.hidden; $('showcode').textContent = c.hidden ? 'Show as Macaulay2 code' : 'Hide the code'; draw(); };
$('stop').onclick = restart;
draw();
})();
