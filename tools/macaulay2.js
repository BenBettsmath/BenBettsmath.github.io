// The page: the list of objects, the forms, the options and the answers. What the objects are is in objects*.js.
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
let objs = [], sel = null, form = null, count = 0, eng = null;
window.objects = () => objs;
const usable = f => objs.filter(o => f.kinds.includes(o.kind) && !o.error && (!f.ok || f.ok(o)));
const taken = n => objs.some(o => o.name === n || (o.vars || []).some(x => x.split('_')[0] === n));
function freshName(kind) { for (let i = 0; ; i++) for (const c of KINDS[kind].names) if (!taken(c + (i || ''))) return c + (i || ''); }
const nameTex = n => n.replace(/^([A-Za-z]+)(\d+)$/, '{$1_{$2}}');
// the code with our names in place of o1, o2, ...
const named = code => code.replace(/(?<![A-Za-z0-9])o(\d+)(q?)\b/g, (m, i, q) => { const o = objs.find(o => o.v === 'o' + i); return o ? o.name + q : m; });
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
    if (form) drawShelf(); else draw(); // a redraw would interrupt someone filling in a form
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
  for (const o of objs) if (o.data && o.def) eng.send(lineOf(o));
  eng.jobs.push(...waiting); eng.next();
}

// ---------- making objects ----------
function create(kind, name, d) { // not on the list yet
  const o = { v: 'o' + ++count, kind, name: name || freshName(kind), results: [], ...d };
  for (const k of ['def', 'pre', 'post', 'put']) if (o[k]) o[k] = o[k].replace(/o@/g, o.v);
  if (o.script) o.script = o.script.map(s => s.replace(/o@/g, o.v));
  return o;
}
function register(o) {
  objs.push(o); sel = o; form = null;
  if (o.def) { settle(o, send(lineOf(o))); } else o.ready = Promise.resolve();
  draw(); return o;
}
// a ring or field that is already here is used again
const same = (kind, d) => ['ring', 'field'].includes(kind) && d.def ? objs.find(o => o.kind === kind && o.def === d.def && !o.error) : null;
const add = (kind, d, name) => (!name && same(kind, d)) || register(create(kind, name, d));
add.auto = a => add(a.kind, a.make());
add.oneVar = coef => add('ring', oneVarRing(coef));

function run(o, op, { other, n, text, shown } = {}) {
  const fill = t => call(t, o).replace(/\$/g, () => nameTex(o.name)).replace(/#/g, () => other ? nameTex(other.name) : '').replace(/@/g, n ?? '').replace(/~/g, () => shown || '').replace(/%/g, () => o.ring ? nameTex(o.ring.name) : '');
  const r = { v: 'r' + ++count, op, label: op.tex ? math(fill(op.tex)) : op.label, say: fill(op.say || ''), into: op.into };
  o.results.unshift(r);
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
    if (!r.data || r.data.t !== 'bool') return;
    const all = d => d.t === 'list' ? d.l.map(all) : d.t === 'str' ? d.v : tex(d, o);
    const q = async c => { const a = await send(line('v0', code(c), { pre: r.use || '' })); if (a.error) throw new Bad(a.error); const x = all(a.data); return Array.isArray(x) ? x : [x]; };
    try { const w = await op.why(r.data.v, q, o, { other, text, n }); if (w) { r.why = fill(w); if (form) drawShelf(); else draw(); } } catch (e) { if (!(e instanceof Bad || e instanceof Groups.GroupError)) throw e; }
  });
  draw();
  if (innerWidth <= 1050 && !run.quiet) r.ready.then(() => { const e = $('panel').querySelector('.answers .res'); if (e && sel === o) queue = queue.then(() => scrollTo({ top: e.getBoundingClientRect().top + scrollY - 70 })); });
}
const KEEP = { ideal: 'ideal', module: 'module', free: 'module', matrix: 'matrix', complex: 'complex', group: 'group' };
const keepKind = (o, r, d) => { const k = r.op.as && d.t !== 'group' && d.t !== 'bool' ? r.op.as : KEEP[d.t]; return k === 'module' && (o.kind === 'vec' || isField(o)) ? 'vec' : k; };
function keep(o, r, d, i, j) {
  const kind = keepKind(o, r, d);
  if (kind === 'group') return add('group', { data: { t: 'group', g: d.g }, g: d.g, uses: [o] });
  const ring = r.into ? r.into(o, add) || add.auto(auto.Q) : o.ring || o;
  add(kind, { def: i === undefined ? r.code : j === undefined ? `(${r.code})#${i}` : `((${r.code})#${i})#${j}`, ring, ...(kind === 'variety' ? { proj: o.proj } : {}) });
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
  if (!g) return `\\operatorname{coker} ${matrixTex(r)}` + (shifted ? `\\quad \\text{with generators in degree${degs.length > 1 ? 's' : ''} } ${degs.join(', ')}` : '');
  if (!r) return g.r === 1 && g.m ? gensTex(g.m[0]) : `\\operatorname{im} ${matrixTex(g)}`;
  return `\\operatorname{im} ${matrixTex(g)} \\Big/ \\operatorname{im} ${matrixTex(r)}`;
}
Object.assign(window, { nameTex, gensTex, moduleTex });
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
const keepButton = f => el('button', { className: 'link', textContent: 'Keep as object', onclick: f });
const item = (...k) => el('div', { className: 'item' }, ...k);
function complexView(d, R, lo = d.lo || 0) {
  return el('div', {}, item(math(d.mods.map(m => freeTex(m, R, d.homog)).join(' \\leftarrow '))), ...(lo ? [el('div', { className: 'note', textContent: `The first module is in degree ${lo}.` })] : []), ...d.maps.map((m, i) => m.r && m.c ? item(math(`\\partial_{${lo + i + 1}} = ${matrixTex(m)}`)) : ''));
}
// special ways to show a list, named by show in the op
const SHOW = {
  sum(d, o, r) {
    const R = baseOf(o), z = d.l.filter(x => x.v === '0').length, t = d.l.filter(x => x.v !== '0'), Z = (o.ring || o).type === 'Z';
    const s = [...t.map(x => Z ? `\\mathbb{Z}/${x.v}` : `${R}/(${x.v})`), ...(z ? [(Z ? '\\mathbb{Z}' : R) + (z > 1 ? `^{${z}}` : '')] : [])], num = x => Number(x.v.replace(/\\,/g, '')), n = Z ? t.reduce((a, x) => a * num(x), 1) : 0;
    return item(math(s.join(' \\oplus ') || '0'), Z && !z && n <= Groups.MAX ? el('button', { className: 'link', textContent: 'Keep as group', onclick: () => { const g = Groups.abelian(t.length ? t.map(num) : [1]); add('group', { data: { t: 'group', g }, g, desc: g.tex }); } }) : '');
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
    case 'list': return el('div', {}, ...d.l.map((x, i) => item(math(tex(x, o, r)), keepKind(o, r, x) ? keepButton(() => keep(o, r, x, i)) : '')), d.l.length ? '' : 'None');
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
  form = { kind, way, vals, name: freshName(kind) }; draw();
  const i = $('panel').querySelector('form input, form textarea, form select'); if (i) i.focus(); if (innerWidth < 900) $('panel').scrollIntoView();
}
const plus = (kind, vals, label) => el('button', { type: 'button', textContent: '+ ' + (label || KINDS[kind].label), className: form && form.kind === kind && !vals ? 'on' : '', onclick: () => openForm(kind, vals) });

function drawShelf() {
  $('shelf').replaceChildren(...objs.map(o => {
    const on = o === sel && !form;
    const b = el('button', { className: 'ob' + (on ? ' on' : ''), onclick: () => { sel = o; form = null; draw(); } });
    b.setAttribute('aria-pressed', on);
    b.append(...rich(math(nameTex(o.name))), ' ', el('span', { className: 'k', textContent: KINDS[o.kind].label.toLowerCase() }), el('div', { className: 't' }, o.error ? 'error' : math(objTex(o, true))));
    return b;
  }), objs.length ? '' : el('div', { className: 'note', style: 'padding:.7em .8em', textContent: 'No objects yet.' }));
  $('showcode').hidden = !objs.some(o => o.def); typeset($('shelf'));
}

// ---------- forms ----------
// each field gives { input, get, peek }. get() returns text or an object, and peek() is what the other fields may look at
function field(x) {
  const old = form.vals[x.id];
  if (x.type === 'text' || x.type === 'area') {
    const small = /^(n|d|p|k|m|a)$/.test(x.id) && x.type === 'text' && x.val.length < 3;
    const i = el(x.type === 'area' ? 'textarea' : 'input', { value: old ?? x.val, spellcheck: false, autocomplete: 'off', placeholder: call(x.hint, form.seen) || '', className: small ? '' : 'wide' }); if (small) i.size = 5;
    return { input: i, get: () => i.value, keep: () => i.value };
  }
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
  p.append(el('div', { className: 'top', textContent: 'New ' + kind.label.toLowerCase() }),
    el('div', { className: 'row' }, ...(kind.ways.length > 1 ? kind.ways : []).map((w, i) => { const b = el('button', { type: 'button', textContent: w.label, className: i === form.way ? 'on' : '', onclick: () => { form.way = i; draw(); } }); b.setAttribute('aria-pressed', i === form.way); return b; })));
  const f = el('form', { noValidate: true }); form.seen = {};
  const put = (id, label, { input, more }) => { input.id = 'f-' + id; f.append(el('div', { className: 'field' }, el('label', { htmlFor: input.id, textContent: label }), input, more || '')); };
  const save = () => { form.name = name.value; for (const k in F) form.vals[k] = F[k].keep(); };
  for (const x of way.fields) { F[x.id] = field(x); put(x.id, call(x.label, form.seen), F[x.id]); if (F[x.id].watch) F[x.id].input.onchange = () => { save(); draw(); $('f-' + x.id).focus(); }; }
  const name = el('input', { value: form.name, size: 4, autocomplete: 'off', spellcheck: false }); put('name', 'Name', { input: name });
  const err = el('div', { className: 'err' }); err.setAttribute('aria-live', 'polite');
  f.append(err, el('div', { className: 'row' }, el('button', { className: 'main', textContent: 'Create' }), el('button', { type: 'button', textContent: 'Cancel', onclick: () => { form = null; draw(); } })));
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
      fresh.forEach(register); add(form ? form.kind : kindKey, d, n);
    } catch (x) { if (!(x instanceof Bad || x instanceof Groups.GroupError)) throw x; err.replaceChildren(...rich(x.message)); typeset(err); }
  };
  const kindKey = form.kind; p.append(f);
}

// ---------- the options of an object ----------
const refs = o => [o.ring, o.to, o.quot, o.G, o.H, o.coef && o.coef.field, ...(o.uses || [])];
const usedBy = o => objs.some(x => x !== o && (refs(x).includes(o) || [x.def, ...x.results.map(r => r.code)].some(c => c && new RegExp(`(?<![A-Za-z0-9])${o.v}q?\\b`).test(c))));
function drawObject(p, o) {
  const K = KINDS[o.kind], view = K.view && o.data;
  p.append(el('div', { className: 'top' }, math(view ? nameTex(o.name) : `${nameTex(o.name)} ${K.sep || '='} \\displaystyle ${objTex(o)}`)));
  if (view) p.append(complexView(o.data, baseOf(o)));
  if (K.detail && !o.error) { const t = K.detail(o); if (t) p.append(el('div', { className: 'note' }, math(t))); }
  if (o.def) p.append(el('div', { className: 'cmd', textContent: `${o.name} = ${o.shown || short(o.def)}` }));
  if (o.error) p.append(el('div', { className: 'err' }, o.error));
  const opts = el('div'), res = el('div', { className: 'answers' });
  if (!o.error) for (const g of K.groups) { if (g.when && !g.when(o)) continue; const row = group(o, g); if (row) opts.append(el('div', { className: 'grp' }, el('div', { className: 'g', textContent: g.title }), row)); }
  if (!usedBy(o)) opts.append(el('div', { className: 'grp' }, el('button', { className: 'link', textContent: `Remove ${o.name}`, onclick: () => { objs = objs.filter(x => x !== o); sel = objs[objs.length - 1] || null; draw(); } })));
  for (const r of o.results) {
    const links = el('span', {}, r.data && !['list', 'rows', 'groups'].includes(r.data.t) && !r.op.show && keepKind(o, r, r.data) ? el('button', { className: 'link', textContent: 'Keep as object', onclick: () => keep(o, r, r.data) }) : '',
      el('button', { className: 'link', textContent: 'Remove', onclick: () => { o.results = o.results.filter(x => x !== r); draw(); } }));
    res.append(el('div', { className: 'res' }, el('div', { className: 'h' }, el('strong', {}, r.label), links),
      el('div', { className: 'b' }, r.error ? el('div', { className: 'err' }, r.error) : r.data ? answer(r.data, o, r) : '…'),
      r.why ? el('div', { className: 'why' }, r.why) : '', r.code ? el('div', { className: 'cmd', textContent: short(r.code) }) : '', r.say ? el('div', { className: 'note say' }, r.say) : ''));
  }
  p.append(el('div', { className: 'work' }, opts, res));
}
function group(o, g) {
  const ops = g.ops.filter(op => !op.when || op.when(o)); if (!ops.length) return null;
  const row = el('div', { className: 'row' }); let other = null, num = null, inp = null;
  if (g.other) {
    const c = usable({ kinds: g.other.kinds }).filter(x => (g.other.self || x !== o) && (g.other.match ? g.other.match(x, o) : x.ring === o.ring));
    if (!c.length) { const k = g.other.kinds[0]; row.append(plus(k, g.other.match || !o.ring ? {} : { ring: o.ring })); return row; }
    other = el('select', { ariaLabel: g.title }, ...c.map(x => el('option', { value: x.v, textContent: x.name })));
    other.value = (c.includes(o.other) ? o.other : c[c.length - 1]).v; other.onchange = () => { o.other = objs.find(x => x.v === other.value); }; row.append(other);
  }
  const memo = o.memo = o.memo || {}, needsNum = op => g.num && (op.run ? true : [op.code, op.pre].some(c => c && call(c, o).includes('@')));
  if (g.input) { inp = el('input', { value: memo[g.title] ?? '', placeholder: call(g.input.hint, o), ariaLabel: g.title, autocomplete: 'off', spellcheck: false, className: 'el' }); inp.oninput = () => { memo[g.title] = inp.value; bad(''); }; row.append(inp); }
  const err = el('div', { className: 'err small' }); err.setAttribute('aria-live', 'polite'); const bad = m => { err.replaceChildren(...rich(m)); typeset(err); };
  for (const op of ops) {
    if (needsNum(op) && !num) { num = el('input', { value: memo[g.title] ?? g.num, size: 3, ariaLabel: g.title, className: 'num' }); num.oninput = () => { memo[g.title] = num.value; bad(''); }; if (g.other) row.append(el('span', { textContent: 'n =' })); row.append(num); }
    const label = call(op.label, o) + (g.other && needsNum(op) ? ' n' : '');
    row.append(el('button', { textContent: label, onclick: async () => {
      try {
        if (op.open) { if (op.open.field === 'coef') return openForm('ring', { coef: o }); return openForm(op.open.kind, { [op.open.field]: o }, op.open.way || 0); }
        if (op.make) { const x = await op.make(o, add, askM2); if (x) { sel = x; form = null; draw(); } return; }
        const a = { other: other && objs.find(x => x.v === other.value) };
        if (needsNum(op)) { a.n = num.value.trim(); if (!/^\d{1,5}$/.test(a.n)) throw new Bad('Enter a whole number.'); }
        if (g.input) { a.text = g.input.read(o, inp.value); a.shown = shownTex(inp.value); }
        run(o, op, a);
      } catch (x) { if (!(x instanceof Bad || x instanceof Groups.GroupError)) throw x; bad(x.message); (inp || num || row.querySelector('button')).focus(); }
    } }));
  }
  if (g.input) inp.onkeydown = e => { if (e.key === 'Enter') row.querySelector('button').click(); };
  row.append(err); return row;
}
const shownTex = s => s.trim().replace(/\s*\n\s*/g, ', ').replace(/\*/g, '').replace(/\^\s*\(?(-?\d+)\)?/g, '^{$1}').replace(/([A-Za-z])_?(\d+)/g, '$1_{$2}').replace(/(\d)\s+(?=\d)/g, '$1\\,').replace(/[#$%&~\\]/g, m => m === '\\' ? '\\' : '\\' + m);

function draw() {
  $('newbar').replaceChildren(...AREAS.map(a => el('div', { className: 'area' }, el('span', { className: 'an', textContent: a.label }), el('div', { className: 'row' }, ...a.kinds.map(k => plus(k)))))); drawShelf();
  const p = $('panel'); p.textContent = '';
  if (form) drawForm(p); else if (sel) drawObject(p, sel); else p.append(el('div', { className: 'g', textContent: 'Examples' }), el('div', { className: 'row' }, ...EXAMPLES.map(x => el('button', { textContent: x.label, onclick: () => example(x) }))));
  typeset(p); if (!$('code').hidden) $('code').value = script();
}
function example(x) {
  let last = null; const start = (o, label) => { last = o; o.ready.then(() => { if (o.error) return; for (const g of KINDS[o.kind].groups) if (!g.when || g.when(o)) for (const op of g.ops) if (call(op.label, o) === label && (!op.when || op.when(o))) { run.quiet = true; run(o, op); run.quiet = false; return; } }); };
  start.later = (o, L) => { last = o; [...L].reverse().forEach(l => start(o, l)); };
  x.make((k, d, n) => add(k, d, n && !taken(n) ? n : undefined), start); if (last) { sel = last; draw(); }
}
// everything on the page that Macaulay2 computed, as Macaulay2 code
function script() {
  // in the order things were made, which is the order of the numbers in o1, r2, ...
  const plain = c => c.replace(/^(use \w+; )+/, ''), uses = c => [...(/^(use \w+; )+/.exec(c) || [''])[0].matchAll(/use \w+/g)].map(m => m[0]);
  const parts = objs.filter(o => !o.error && o.def).flatMap(o => [[o.v, o.script || [...uses(o.def), `${o.v} = ${plain(o.def)}`]], ...o.results.filter(r => r.data && r.code).map(r => [r.v, [...(r.use ? r.use.split('; ') : []), r.code]])]);
  const L = parts.sort((a, b) => a[0].slice(1) - b[0].slice(1)).flatMap(p => p[1]).map(l => named(l.replace(/(?<!\()symbol ([A-Za-z])(?=[,\]])/g, '$1'))), H = [], need = t => { for (const h in HELPERS) if (!H.includes(h) && new RegExp(`\\b${h}\\b`).test(t)) { H.push(h); need(HELPERS[h].slice(h.length)); } };
  need(L.join('\n')); return ['needsPackage "Complexes"', ...H.reverse().map(h => HELPERS[h]), ...L].join('\n');
}
$('showcode').onclick = () => { const c = $('code'); c.hidden = !c.hidden; $('showcode').textContent = c.hidden ? 'Show as Macaulay2 code' : 'Hide the code'; draw(); };
$('stop').onclick = restart;
$('home').onclick = () => { sel = null; form = null; draw(); };
draw();
})();
