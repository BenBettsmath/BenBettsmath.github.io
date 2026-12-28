// The Macaulay2 page. The kinds of objects and their options are in m2objects.js, the engine is in m2engine.js.
(() => {
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const math = s => '\\(' + s + '\\)';

// An object is { v: its Macaulay2 variable (o1, o2, ...), name, kind, def: its Macaulay2 code, ring, results, data }.
// A result is { v: r1, r2, ..., label, code, say, data }.
let objs = [], sel = null, form = null, count = 0, eng = null;
const usable = kind => objs.filter(o => o.kind === kind && !o.error);
const taken = n => objs.some(o => o.name === n || (o.vars || []).some(x => x.split('_')[0] === n));
function freshName(kind) {
  for (let i = 0; ; i++) for (const c of KINDS[kind].names) if (!taken(c + (i || ''))) return c + (i || '');
}
const nameTex = n => n.replace(/^([A-Za-z]+)(\d+)$/, '$1_{$2}');
// the code with our names in place of o1, o2, ...
const withNames = code => code.replace(/\(symbol ([A-Za-z])\)/g, '$1').replace(/symbol /g, '').replace(/^use \w+; /, '').replace(/(?<![A-Za-z0-9])o\d+\b/g, v => (objs.find(o => o.v === v) || { name: v }).name);

// ---------- running ----------
const quote = s => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
const line = (v, code, check) => `(${check ? `homog ${check}; ` : ''}${v} = value ${quote(code)}; put ${v};)`;
function answerOf(r) {
  const l = r.out.find(s => s.includes('@@J'));
  if (l) try { return { data: JSON.parse(l.slice(l.indexOf('@@J') + 3)) }; } catch (e) { return { error: 'The page could not read the answer.' }; }
  const m = /error: ([^\n]*(?:\n {4,}[^\n]*)*)/.exec(r.err.join('\n'));
  const e = m ? m[1].replace(/\s+/g, ' ').trim() : 'Macaulay2 gave no answer'; return { error: e[0].toUpperCase() + e.slice(1) + (/[.:]$/.test(e) ? '' : '.') };
}
const ask = (x, code) => eng.send(line(x.v, code, x.check)).then(answerOf).then(a => {
  Object.assign(x, a);
  if (form) drawShelf(); else draw(); // a redraw would interrupt someone filling in a form
  if (sel && sel.results[0] === x) showNewest();
});
const showNewest = () => { const e = $('panel').querySelector('.res'); if (e && !form) queue = queue.then(() => e.scrollIntoView({ block: 'nearest' })); };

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
  PRELUDE.forEach(l => eng.send(l));
  for (const o of objs) if (o.data) eng.send(line(o.v, o.def));
  eng.jobs.push(...waiting); eng.next();
}
function add(kind, name, d) {
  const o = { v: 'o' + ++count, kind, name, results: [], ...d };
  objs.push(o); sel = o; form = null; draw(); ask(o, o.def);
  return o;
}
function run(o, op, other, n) {
  const code = (typeof op.code === 'function' ? op.code(o) : op.code).replace(/\$/g, o.v).replace(/#/g, other ? other.v : '').replace(/@/g, n);
  const fill = t => t.replace(/\$/g, () => nameTex(o.name)).replace(/#/g, () => other ? nameTex(other.name) : '').replace(/@/g, n).replace(/%/g, () => o.ring ? nameTex(o.ring.name) : '');
  const cut = /LengthLimit/.test(code) ? ` Over a quotient ring this can go on forever, so we stop at ${math('F_5')}.` : '';
  const r = { v: 'r' + ++count, label: op.tex ? math(fill(op.tex)) : op.label, code, say: fill(op.say) + cut, check: op.homog ? o.v : '' };
  o.results.unshift(r); draw(); ask(r, code);
}
const KEEP = { ideal: 'ideal', module: 'module', free: 'module' };
function keep(o, r, i) {
  const kind = KEEP[(i === undefined ? r.data : r.data.l[i]).t];
  add(kind, freshName(kind), { def: i === undefined ? r.code : `(${r.code})#${i}`, ring: o.ring || o });
}

// ---------- answers ----------
const fieldTex = k => k === 'QQ' ? '\\mathbb{Q}' : `\\mathbb{Z}/${k.slice(3)}`;
const matrixTex = a => !a.r || !a.c ? '0' : a.m ? '\\begin{pmatrix}' + a.m.map(r => r.join(' & ')).join(' \\\\ ') + '\\end{pmatrix}' : `(\\text{a } ${a.r} \\times ${a.c} \\text{ matrix})`;
const gensTex = all => { const g = all.filter(x => x !== '0'); return !g.length ? '(0)' : g.length > 30 ? `(${g.slice(0, 30).join(',\\ ')},\\ \\dots) \\quad (${g.length} \\text{ generators})` : `(${g.join(',\\ ')})`; };
function freeTex(d, R, twists = true) {
  if (!d.d.length) return '0';
  const by = new Map(); for (const x of twists ? d.d : d.d.map(() => 0)) by.set(x, (by.get(x) || 0) + 1);
  return [...by].sort((a, b) => a[0] - b[0]).map(([x, n]) => R + (x ? `(${-x})` : '') + (n > 1 ? `^{${n}}` : '')).join(' \\oplus ');
}
function moduleTex({ g, r, d }, R) {
  const degs = [...new Set(d)].sort((a, b) => a - b), shifted = degs.some(x => x);
  if (!g && r.r === 1 && r.m) return shifted ? `\\bigl(${R}/${gensTex(r.m[0])}\\bigr)(${-degs[0]})` : `${R}/${gensTex(r.m[0])}`;
  if (!g) return `\\operatorname{coker} ${matrixTex(r)}` + (shifted ? `\\quad \\text{with generators in degree${degs.length > 1 ? 's' : ''} } ${degs.join(', ')}` : '');
  if (!r) return g.r === 1 && g.m ? gensTex(g.m[0]) : `\\operatorname{im} ${matrixTex(g)}`;
  return `\\operatorname{im} ${matrixTex(g)} \\Big/ \\operatorname{im} ${matrixTex(r)}`;
}
const tex = (d, R) => d.t === 'ideal' ? gensTex(d.g) : d.t === 'free' ? freeTex(d, R) : d.t === 'module' ? moduleTex(d, R) : d.v;
function bettiTable(b) {
  const at = {}, is = b.map(x => x[0]), js = b.map(x => x[1] - x[0]);
  for (const [i, d, n] of b) at[[i, d - i]] = (at[[i, d - i]] || 0) + n;
  const span = a => { const lo = Math.min(...a), hi = Math.max(...a); return Array.from({ length: hi - lo + 1 }, (_, k) => lo + k); };
  const row = (h, xs, tag, cls = '') => el('tr', { className: cls }, el('th', { textContent: h }), ...xs.map(x => el(tag, { textContent: x })));
  const I = span(is), J = span(js);
  return el('table', { className: 'bt' }, row('', I, 'th'), row('total', I.map(i => J.reduce((s, j) => s + (at[[i, j]] || 0), 0)), 'td', 'tot'), ...J.map(j => row(j, I.map(i => at[[i, j]] || '.'), 'td')));
}
// one case for each type that disp in m2objects.js can print
function answer(d, R, onkeep) {
  if (d.t === 'betti') return bettiTable(d.b);
  if (d.t === 'bool') return el('div', { textContent: d.v ? 'Yes' : 'No' });
  if (d.t === 'list') return el('div', {}, ...d.l.map((x, i) => el('div', { className: 'item' }, math(tex(x, R)), KEEP[x.t] ? el('button', { className: 'link', textContent: 'Keep as object', onclick: () => onkeep(i) }) : '')), d.l.length ? '' : 'None');
  if (d.t === 'complex') return el('div', {}, el('div', { className: 'item' }, math(d.mods.map(m => freeTex(m, R, d.homog)).join(' \\leftarrow '))),
    ...d.maps.map((m, i) => m.r && m.c ? el('div', { className: 'item' }, math(`\\partial_{${i + 1}} = ${matrixTex(m)}`)) : ''));
  return el('div', {}, math('\\displaystyle ' + tex(d, R)));
}
function ringTex(o) {
  if (o.quot) return `${nameTex(o.quot.ring.name)}/${nameTex(o.quot.name)}`;
  const v = o.vars.map(x => x.replace(/_(\d+)/, '_{$1}'));
  return `${fieldTex(o.coef)}[${(v.length > 8 ? [v[0], v[1], '\\dots', v[v.length - 1]] : v).join(', ')}]`;
}
const objTex = o => o.kind === 'ring' ? ringTex(o) : o.data ? tex(o.data, nameTex(o.ring.name)) : '\\cdots';

// ---------- the page ----------
let queue = Promise.resolve();
const typeset = e => { if (window.MathJax && MathJax.typesetPromise) queue = queue.then(() => MathJax.typesetPromise([e])).catch(() => {}); };
function openForm(kind, vals = {}) {
  form = { kind, way: 0, vals, name: freshName(kind) }; draw();
  const i = $('panel').querySelector('form input, form textarea, form select'); if (i) i.focus();
}
const plus = (kind, vals) => el('button', { type: 'button', textContent: '+ ' + KINDS[kind].label, className: form && form.kind === kind && !vals ? 'on' : '', onclick: () => openForm(kind, vals) });

function drawShelf() {
  $('shelf').replaceChildren(...objs.map(o => {
    const on = o === sel && !form;
    const b = el('button', { className: 'ob' + (on ? ' on' : ''), onclick: () => { sel = o; form = null; draw(); } });
    b.setAttribute('aria-pressed', on);
    b.append(math(nameTex(o.name)), ' ', el('span', { className: 'k', textContent: KINDS[o.kind].label.toLowerCase() }), el('div', { className: 't' }, o.error ? 'error' : math(objTex(o))));
    return b;
  }), objs.length ? '' : el('div', { className: 'note', style: 'padding:.7em .8em', textContent: 'No objects yet.' }));
  typeset($('shelf'));
}

// each field gives { input, get }, and get() returns text or an object
function field(x, old) {
  if (x.type === 'text' || x.type === 'area') {
    const i = el(x.type === 'area' ? 'textarea' : 'input', { value: old ?? x.val, spellcheck: false, autocomplete: 'off', placeholder: x.hint || '', className: x.id === 'n' ? '' : 'wide' });
    if (x.id === 'n') i.size = 4;
    return { input: i, get: () => i.value };
  }
  if (x.type === 'coef') {
    const s = el('select', {}, el('option', { value: 'QQ', textContent: 'ℚ' }), el('option', { value: 'p', textContent: 'ℤ/p' }));
    const p = el('input', { value: old && old !== 'QQ' ? old : '101', size: 5, ariaLabel: 'The prime p' }); p.style.marginLeft = '.5em';
    s.value = old && old !== 'QQ' ? 'p' : 'QQ'; p.hidden = s.value === 'QQ'; s.onchange = () => { p.hidden = s.value === 'QQ'; };
    return { input: s, more: p, get: () => s.value === 'QQ' ? 'QQ' : p.value.trim() };
  }
  const c = usable(x.kind);
  if (!c.length) return { input: plus(x.kind, {}), get: () => { throw new Bad(`Make ${/^[AEIOU]/.test(KINDS[x.kind].label) ? 'an' : 'a'} ${KINDS[x.kind].label.toLowerCase()} first.`); } };
  const s = el('select', {}, ...c.map(o => el('option', { value: o.v, textContent: o.name })));
  s.value = [old, sel, sel && sel.ring, c[c.length - 1]].find(o => c.includes(o)).v;
  return { input: s, get: () => c.find(o => o.v === s.value) };
}
function drawForm(p) {
  const kind = KINDS[form.kind], way = kind.ways[form.way], get = {};
  p.append(el('div', { className: 'top', textContent: 'New ' + kind.label.toLowerCase() }),
    el('div', { className: 'row' }, ...kind.ways.map((w, i) => { const b = el('button', { type: 'button', textContent: w.label, className: i === form.way ? 'on' : '', onclick: () => { form.way = i; draw(); } }); b.setAttribute('aria-pressed', i === form.way); return b; })));
  const f = el('form', { noValidate: true });
  const put = (id, label, { input, more }) => { input.id = 'f-' + id; f.append(el('div', { className: 'field' }, el('label', { htmlFor: input.id, textContent: label }), input, more || '')); };
  for (const x of way.fields) { const g = field(x, form.vals[x.id]); put(x.id, x.label, g); get[x.id] = g.get; }
  const name = el('input', { value: form.name, size: 4, autocomplete: 'off', spellcheck: false }); put('name', 'Name', { input: name });
  const err = el('div', { className: 'err' }); err.setAttribute('aria-live', 'polite');
  f.append(err, el('div', { className: 'row' }, el('button', { className: 'main', textContent: 'Create' }), el('button', { type: 'button', textContent: 'Cancel', onclick: () => { form = null; draw(); } })));
  f.oninput = () => { err.textContent = ''; form.name = name.value; for (const k in get) try { form.vals[k] = get[k](); } catch (e) { delete form.vals[k]; } };
  f.onsubmit = e => {
    e.preventDefault();
    try {
      const v = {}; for (const k in get) v[k] = get[k]();
      const n = name.value.trim();
      if (!/^[A-Za-z]\d*$/.test(n)) throw new Bad('A name is one letter, or a letter and a number like I2.');
      const d = way.make(v);
      if (taken(n) || (d.vars || []).some(x => x.split('_')[0] === n)) throw new Bad(n + ' is already used.');
      if (d.vars) { const c = objs.find(o => d.vars.some(x => x.split('_')[0] === o.name)); if (c) throw new Bad(`${c.name} is the name of an object, so it cannot be a variable.`); }
      add(form.kind, n, d);
    } catch (x) { if (!(x instanceof Bad)) throw x; err.textContent = x.message; }
  };
  p.append(f);
}
function drawObject(p, o) {
  p.append(el('div', { className: 'top' }, math(`${nameTex(o.name)} = \\displaystyle ${objTex(o)}`)), el('div', { className: 'cmd', textContent: `${o.name} = ${withNames(o.def)}` }));
  if (o.error) p.append(el('div', { className: 'err', textContent: o.error }));
  else for (const g of KINDS[o.kind].groups) p.append(el('div', { className: 'grp' }, el('div', { className: 'g', textContent: g.title }), group(o, g)));
  if (!objs.some(x => x !== o && (x.ring === o || x.quot === o || [x.def, ...x.results.map(r => r.code)].some(c => new RegExp(`(?<![A-Za-z0-9])${o.v}\\b`).test(c)))))
    p.append(el('div', { className: 'grp' }, el('button', { className: 'link', textContent: `Remove ${o.name}`, onclick: () => { objs = objs.filter(x => x !== o); sel = objs[objs.length - 1] || null; draw(); } })));
  for (const r of o.results) {
    const links = el('span', {}, r.data && KEEP[r.data.t] ? el('button', { className: 'link', textContent: 'Keep as object', onclick: () => keep(o, r) }) : '',
      el('button', { className: 'link', textContent: 'Remove', onclick: () => { o.results = o.results.filter(x => x !== r); draw(); } }));
    p.append(el('div', { className: 'res' }, el('div', { className: 'h' }, el('strong', { textContent: r.label }), links),
      el('div', { className: 'b' }, r.error ? el('div', { className: 'err', textContent: r.error }) : r.data ? answer(r.data, nameTex((o.ring || o).name), i => keep(o, r, i)) : '…'),
      el('div', { className: 'cmd', textContent: withNames(r.code) }), el('div', { className: 'note say' }, r.say)));
  }
}
function group(o, g) {
  const row = el('div', { className: 'row' }), quot = o.ring && o.ring.quot;
  let other = null, num = null;
  if (g.other) {
    const c = usable(g.other).filter(x => x.ring === o.ring && (g.self || x !== o));
    if (!c.length) { row.append(plus(g.other, { ring: o.ring })); return row; }
    other = el('select', { ariaLabel: g.title }, ...c.map(x => el('option', { value: x.v, textContent: x.name })));
    other.value = (c.includes(o.other) ? o.other : c[c.length - 1]).v; other.onchange = () => { o.other = objs.find(x => x.v === other.value); };
    row.append(other);
  }
  for (const op of g.ops) {
    if (op.poly && quot) continue;
    if (typeof op.code === 'string' && op.code.includes('@') && !num) {
      num = el('input', { id: 'num', value: o.num ?? g.num, size: 2 }); num.oninput = () => { o.num = num.value; num.style.borderColor = ''; };
      row.append(el('label', { htmlFor: 'num', textContent: 'n =', style: 'margin-left:.6em' }), num);
    }
    const usesNum = num && op.code.includes('@');
    row.append(el('button', { textContent: op.label + (usesNum ? ' n' : ''), onclick: () => {
      const n = num ? num.value.trim() : ''; if (usesNum && !/^\d{1,2}$/.test(n)) { num.style.borderColor = '#BA0C2F'; num.focus(); return; }
      run(o, op, other && objs.find(x => x.v === other.value), n);
    } }));
  }
  return row;
}
function draw() {
  $('newbar').replaceChildren(...Object.keys(KINDS).map(k => plus(k))); drawShelf();
  const p = $('panel'); p.textContent = '';
  if (form) drawForm(p); else if (sel) drawObject(p, sel); else p.textContent = 'Make a ring to begin.';
  typeset(p); if (!$('code').hidden) $('code').value = script();
}
// everything on the page as Macaulay2 code
const script = () => ['needsPackage "Complexes"', ...objs.filter(o => !o.error).flatMap(o => {
  const u = /^use (\w+); /.exec(o.def);
  return [...(u ? ['use ' + withNames(u[1])] : []), `${o.name} = ${withNames(o.def)}`, ...[...o.results].reverse().filter(r => r.data).map(r => withNames(r.code))];
})].join('\n');
$('showcode').onclick = () => { const c = $('code'); c.hidden = !c.hidden; $('showcode').textContent = c.hidden ? 'Show as Macaulay2 code' : 'Hide the code'; draw(); };
$('stop').onclick = restart;

draw();
if (!window.WebAssembly || !WebAssembly.Suspending) $('status').textContent = 'This page needs Chrome or Edge 137, Firefox 153, Safari 27, or newer.';
else {
  eng = new M2Engine(status); PRELUDE.forEach(l => eng.send(l));
  const R = add('ring', 'R', KINDS.ring.ways[0].make({ vars: 'x, y, z, w', coef: 'QQ' }));
  add('ideal', 'I', KINDS.ideal.ways[0].make({ ring: R, gens: 'xy, yz, zw, xw' }));
}
})();
