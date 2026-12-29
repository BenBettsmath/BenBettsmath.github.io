// The objects as bubbles on a plane. The shape says what an object is, a subobject is the top half of a shape and a quotient the bottom half.
// The objects, the options and the answers come from macaulay2.js, through window.Calc.
(() => {
  let C;
  let el;
  let math;
  let rich;
  let stage;
  let world;
  let wiresSvg;
  let bar;
  let foot;
  let view = { x: 0, y: 0, k: 1 };
  let next = null;
  let note = null;
  let ticking = 0;
  let full = false;

  const Plane = (window.Plane = { on: false, box: null, sync, show, begin, flush: () => update() });
  const Gone = new WeakMap();
  const St = new Map();
  const S = o => St.get(o);
  const all = () => C.objs.filter(o => S(o));
  const isMap = o => ['modmap', 'hom', 'ringmap', 'chainmap'].includes(o.kind);
  const ends = o => (o.kind === 'hom' ? [o.G, o.H] : o.kind === 'ringmap' ? [o.ring, o.to] : [o.src, o.tgt]);

  // runs f and shows our own errors as a message
  const guard = async f => {
    try {
      return await f();
    } catch (e) {
      if (!(e instanceof Bad || e instanceof Groups.GroupError)) throw e;
      tell(e.message);
    }
  };
  const plain = t =>
    String(t)
      .replace(/\\,/g, '')
      .replace(/\\frac\{(-?\d+)\}\{(\d+)\}/g, '$1/$2')
      .replace(/\^\{(\d+)\}/g, '^$1')
      .replace(/_\{(\d+)\}/g, '$1')
      .replace(/[{}]/g, '');

  // ---------- shapes ----------
  const FAM = {
    group: 'hex',
    ring: 'round',
    field: 'round',
    ideal: 'round',
    module: 'hump',
    vec: 'hump',
    complex: 'strand',
    matrix: 'rect',
    polynomial: 'seed',
    series: 'seed',
    valuation: 'round',
    simplicial: 'tri',
    spectral: 'rect',
    variety: 'port',
    modmap: 'arrow',
    hom: 'arrow',
    ringmap: 'arrow',
    chainmap: 'arrow',
    functor: 'arrow'
  };

  // the path of a shape with corner size c, k humps and direction dir
  function outline(f, part, w, h, c, k = 2, dir = 'r') {
    const up = part !== 'quo';
    const dn = part !== 'sub';
    if (f === 'rect') {
      const r = Math.min(9, h / 5);
      return `M${r} 0H${w - r}Q${w} 0 ${w} ${r}V${h - r}Q${w} ${h} ${w - r} ${h}H${r}Q0 ${h} 0 ${h - r}V${r}Q0 0 ${r} 0Z`;
    }
    if (f === 'seed') {
      const r = Math.min(w, h) * 0.46;
      return `M0 0H${w - r}Q${w} 0 ${w} ${r}V${h}H${r}Q0 ${h} 0 ${h - r}Z`;
    }
    if (f === 'strand') {
      const r = Math.min(c, h / 2);
      return `M${r} 0H${w - r}Q${w} 0 ${w} ${r}V${h - r}Q${w} ${h} ${w - r} ${h}H${r}Q0 ${h} 0 ${h - r}V${r}Q0 0 ${r} 0Z`;
    }
    if (f === 'tri') return `M${c} 0H${w - c}L${w} ${h}H0Z`;
    if (f === 'arrow')
      return dir === 'd'
        ? `M0 0L${w / 2} ${c}L${w} 0V${h - c}L${w / 2} ${h}L0 ${h - c}Z`
        : dir === 'u'
          ? `M0 ${c}L${w / 2} 0L${w} ${c}V${h}L${w / 2} ${h - c}L0 ${h}Z`
          : dir === 'l'
            ? `M${w} 0H${c}L0 ${h / 2}L${c} ${h}H${w}L${w - c} ${h / 2}Z`
            : `M0 0H${w - c}L${w} ${h / 2}L${w - c} ${h}H0L${c} ${h / 2}Z`;
    const arcs = (y, d) => {
      let s = '';
      for (let i = 1; i <= k; i++) s += `A${w / k / 2} ${c} 0 0 1 ${d ? (w * i) / k : w * (1 - i / k)} ${y}`;
      return s;
    };
    let s = '';
    if (!up) s = `M0 0H${w}`;
    else if (f === 'hex') s = `M0 ${c}L${w / 2} 0L${w} ${c}`;
    else if (f === 'hump') s = `M0 ${c}` + arcs(c, 1);
    else {
      const r = f === 'port' ? w / 2 : c;
      s = `M0 ${r}A${w / 2} ${r} 0 0 1 ${w} ${r}`;
    }
    if (!dn) s += `V${h}H0Z`;
    else if (f === 'hex') s += `V${h - c}L${w / 2} ${h}L0 ${h - c}Z`;
    else if (f === 'hump') s += `V${h - c}` + arcs(h - c, 0) + 'Z';
    else s += `V${h - c}A${w / 2} ${c} 0 0 1 0 ${h - c}Z`;
    return s;
  }

  // the small picture of a type in menus
  function icon(kind, part) {
    const f = FAM[kind] || 'round';
    const w = 20;
    const h = part && part !== 'whole' ? 12 : f === 'rect' ? 14 : f === 'arrow' ? 13 : 20;
    const s = svgNode('svg', { class: 'ic', viewBox: '-1 -1 22 22', 'aria-hidden': 'true' });
    const y = (20 - h) / 2;
    const g = svgNode('g', {
      transform: `translate(0,${y})`,
      stroke: 'currentColor',
      'stroke-width': 1.8,
      'stroke-linejoin': 'round',
      fill: 'currentColor'
    });
    s.append(g);
    g.append(
      svgNode('path', {
        d: outline(
          f,
          part,
          w,
          h,
          f === 'hex' ? 5 : f === 'hump' ? 4 : f === 'arrow' ? 6 : 10,
          kind === 'complex' ? 3 : 2
        ),
        'fill-opacity': kind === 'functor' ? 0.9 : 0.25
      })
    );
    if (f === 'port') g.append(svgNode('path', { d: 'M3 14C8 -2 11 22 17 6', fill: 'none' }));
    if (kind === 'field') g.append(svgNode('circle', { cx: 10, cy: 10, r: 5, fill: 'none' }));
    if (kind === 'vec') g.append(svgNode('circle', { cx: 10, cy: 10, r: 1.5 }));
    return s;
  }
  const ok = (L, c, h, a = 1) => `oklch(${L} ${c} ${((h % 360) + 360) % 360} / ${a})`;
  const HUES = [205, 20, 300, 75, 150, 255, 340, 110];
  const turn = [-28, 30, -58, 62, -88, 94, 125];

  // whether an object is drawn whole, as a subobject (top half) or as a quotient (bottom half)
  function partOf(o) {
    if (o.kind === 'ideal') return 'sub';
    if (o.kind === 'ring') return o.quot ? 'quo' : 'whole';
    if (o.kind === 'group') return o.g && o.g.parent ? 'sub' : o.g && o.g.proj ? 'quo' : 'whole';
    if (o.kind === 'module')
      return o.inside
        ? 'sub'
        : /^(use \w+; )?(coker|comodule) o\d+$/.test(o.def) || /^o\d+\/o\d+$/.test(o.def)
          ? 'quo'
          : 'whole';
    return 'whole';
  }

  // the same for an answer that is not an object yet
  const partOfKind = (k, d) =>
    d && d.t === 'obj'
      ? 'whole'
      : k === 'ideal'
        ? 'sub'
        : k === 'group' && d && d.g
          ? d.g.parent
            ? 'sub'
            : d.g.proj
              ? 'quo'
              : 'whole'
          : 'whole';

  // the type under the name
  const kindName = (o, p = partOf(o)) =>
    o.kind === 'module'
      ? p === 'sub'
        ? 'submodule'
        : p === 'quo'
          ? 'quotient'
          : 'module'
      : o.kind === 'ring' && p === 'quo'
        ? 'quotient ring'
        : o.kind === 'group' && p === 'quo'
          ? 'quotient group'
          : C.typeName(o);

  // the colors of a bubble from its hue
  function paint(s) {
    const h = s.h;
    const d = s.part === 'sub' ? -0.035 : s.part === 'quo' ? 0.02 : 0;
    const F = s.dark;
    for (const [k, v] of Object.entries({
      '--fill': F ? ok(0.57, 0.13, h) : ok(0.945 + d, 0.042, h),
      '--mid': F ? ok(0.47, 0.13, h) : ok(0.885 + d, 0.075, h),
      '--top': F ? ok(0.66, 0.12, h) : '#fff',
      '--soft': F ? ok(0.75, 0.08, h) : ok(0.85 + d, 0.05, h),
      '--line': ok(F ? 0.42 : 0.6 + d, 0.125, h),
      '--ink': F ? '#fff' : ok(0.4, 0.11, h),
      '--text': F ? '#fff' : '#1E1E1E',
      '--dim': F ? ok(0.93, 0.03, h) : '#4d534f'
    }))
      s.el.style.setProperty(k, v);
  }

  // ---------- what an object is made from ----------
  // the objects that o is made from, for the threads and for placing it
  function parents(o) {
    const def = (o.def || '').replace(/^(use \w+; )+/, '');
    const L = C.objs.filter(
      x =>
        x !== o &&
        (C.mentions(def, x) ||
          [
            ...(o.uses || []),
            o.quot,
            o.G,
            o.H,
            o.src,
            o.tgt,
            o.to,
            o.inside,
            o.coef && !o.quot && o.coef.field
          ].includes(x))
    );
    const M = L.filter(x => x !== o.ring);
    const I = o.image && o.image.filter(x => L.includes(x));
    if (isMap(o)) return ends(o).filter(x => S(x));
    if (I && I.length) return I;
    return M.length ? M : L.length ? L : o.ring && C.objs.includes(o.ring) ? [o.ring] : [];
  }
  const seat = o => {
    const s = S(o);
    return { cx: s.x + s.w / 2, cy: s.y + s.hh / 2 };
  };
  function place0(o) {
    // where a new object goes
    const s = S(o);
    const P = parents(o).filter(p => S(p).put);
    const at = (x, y) => {
      s.x = x - s.w / 2;
      s.y = y - s.hh / 2;
    };
    if (next && next.kind === o.kind) {
      s.x = next.x;
      s.y = next.y;
      next = null;
      return true;
    }
    if (o.at) {
      at(o.at[0] + 160, o.at[1] + 100);
      return false;
    }
    if (o.corner && o.corner.every(x => S(x) && S(x).put)) {
      const [a, b, c] = o.corner.map(seat);
      let x = a.cx + b.cx - c.cx;
      let y = a.cy + b.cy - c.cy;
      let u = a.cx - c.cx;
      let v = a.cy - c.cy;
      if (
        o.corner[0] !== o.corner[1] &&
        Math.abs((a.cx - c.cx) * (b.cy - c.cy) - (a.cy - c.cy) * (b.cx - c.cx)) < 9e3
      ) {
        x = (a.cx + b.cx) / 2 - v * 0.8;
        y = (a.cy + b.cy) / 2 - Math.abs(u) * 0.8;
      }
      at(x, y);
      return false;
    }
    if (o.above && S(o.above) && S(o.above).put) {
      const q = S(o.above);
      at(q.x + q.w / 2, q.y + s.hh / 2);
      q.y += s.hh + 90;
      seatAt(o.above);
      return false;
    }
    if (o.below && S(o.below) && S(o.below).put) {
      const q = S(o.below);
      at(q.x + q.w / 2, q.y + q.hh + 90 + s.hh / 2);
      return false;
    }
    if (isMap(o)) {
      const [a, b] = ends(o).map(x => (S(x) && S(x).put ? seat(x) : null));
      if (a && b) {
        if (a.cx === b.cx && a.cy === b.cy) at(a.cx + 260, a.cy - 60);
        else at((a.cx + b.cx) / 2, (a.cy + b.cy) / 2);
        return false;
      }
    }
    if (o.like && S(o.like)) {
      const D = window
        .diagramOf(o.like)
        .filter(x => S(x) && S(x).put && !(o.image && x.image && x.image[0] === o.image[0]));
      const top = Math.min(...D.map(x => S(x).y));
      const bot = Math.max(...D.map(x => S(x).y + S(x).hh));
      const q = seat(o.like);
      at(q.cx, q.cy + bot - top + 70);
      return false;
    }
    const hit = (x, y) =>
      all().some(q => {
        const t = S(q);
        return (
          !isArrow(q) &&
          t.put &&
          q !== o &&
          x < t.x + t.w + 16 &&
          x + s.w > t.x - 16 &&
          y < t.y + t.hh + 16 &&
          y + s.hh > t.y - 16
        );
      });
    if (P.length) {
      const c = P.reduce((a, p) => a + seat(p).cx, 0) / P.length;
      const b = Math.max(...P.map(p => S(p).y + S(p).hh));
      for (let r = 0; r < 5; r++)
        for (const i of [0, 1, -1, 2, -2]) {
          const x = c - s.w / 2 + i * (s.w + 34);
          const y = b + 46 + r * 80;
          if (!hit(x, y)) {
            s.x = x;
            s.y = y;
            return false;
          }
        }
      s.x = c - s.w / 2;
      s.y = b + 50;
      return false;
    }
    const W = stage.clientWidth;
    const H = stage.clientHeight;
    const m = [(W / 2 - view.x) / view.k - s.w / 2, (H * 0.36 - view.y) / view.k - s.hh / 2];
    for (let r = 0; r < 9; r++)
      for (const [i, j] of [
        [0, 0],
        [1, 0],
        [-1, 0],
        [2, 0],
        [-2, 0],
        [0, 1],
        [1, 1],
        [-1, 1]
      ]) {
        const x = m[0] + i * (s.w + 40);
        const y = m[1] + (j + r) * (s.hh + 40);
        if (!hit(x, y)) {
          s.x = x;
          s.y = y;
          return false;
        }
      }
    s.x = m[0];
    s.y = m[1];
    return false;
  }

  // the color of a new object: near its parents, and far from the others when it has none
  function hue(o) {
    const P = parents(o);
    const kin = all().filter(x => x !== o && S(x).put && parents(x)[0] === P[0]).length;
    const h = p => S(p).h;
    if (o.like && S(o.like)) return h(o.like) + 40;
    if (!P.length) {
      const used = all()
        .filter(x => x !== o && S(x).put)
        .map(x => S(x).h);
      const far = c =>
        Math.min(
          400,
          ...used.map(u => {
            const d = Math.abs(((((u - c) % 360) + 540) % 360) - 180);
            return d;
          })
        );
      return HUES.reduce((a, b) => (far(b) > far(a) + 8 ? b : a));
    }
    if (P.length === 1 || P[0] === P[1]) return h(P[0]) + turn[kin % 7];
    const r = x => (h(x) * Math.PI) / 180;
    return (
      (Math.atan2(Math.sin(r(P[0])) + Math.sin(r(P[1])), Math.cos(r(P[0])) + Math.cos(r(P[1]))) * 180) /
        Math.PI +
      kin * 12
    );
  }

  // ---------- keeping the bubbles up to date ----------
  const FIRST = {
    group: ['Order'],
    ideal: ['Height'],
    module: ['Annihilator'],
    vec: ['Dimension'],
    matrix: ['Determinant'],
    polynomial: ['Factor'],
    variety: ['Dimension'],
    field: ['Degree'],
    modmap: ['Injective', 'Surjective'],
    hom: ['Injective', 'Surjective'],
    ringmap: ['Kernel'],
    complex: ['Homology'],
    functor: ['Exact']
  };

  // asks for an update in the next frame
  function sync(all_) {
    if (all_) full = true;
    if (!ticking)
      ticking = requestAnimationFrame(() => {
        ticking = 0;
        update();
      });
  }

  // makes the bubbles agree with the list of objects
  function update() {
    if (!Plane.on) return;
    const L = C.objs;
    let fresh = [];
    for (const [o, s] of St)
      if (!L.includes(o)) {
        s.el.remove();
        St.delete(o);
        Gone.set(o, s);
      }
    for (const s of St.values()) if (s.beside && !S(s.beside)) s.beside = null;
    for (const o of L)
      if (!S(o) && Gone.has(o)) {
        const s = Gone.get(o);
        Gone.delete(o);
        St.set(o, s);
        s.sigT = s.sigB = s.sigP = s.sigD = '';
        world.append(s.el);
      }
    for (const o of L)
      if (!S(o)) {
        const s = { x: 0, y: 0, w: 140, hh: 120, el: el('div', { className: 'o' }), put: false };
        St.set(o, s);
        world.append(s.el);
        s.el.onpointerdown = e => carry(e, o);
        fresh.push(o);
      }
    fresh = fresh.filter(o => !isMap(o)).concat(fresh.filter(isMap));
    for (const o of fresh) {
      S(o).h = hue(o);
      build(o);
      S(o).fresh = !place0(o);
      S(o).put = true;
      seatAt(o);
    }
    for (const o of L) if (!fresh.includes(o)) build(o);
    marks();
    begins();
    pairs();
    badges();
    if (fresh.length) {
      relax(fresh.length === 1 && !isMap(fresh[0]) ? fresh[0] : null);
      const o = fresh.filter(x => !isMap(x)).at(-1) || fresh.at(-1);
      see(fresh.length > 1 ? fresh : [o]);
      if (Plane.editNext === o) {
        Plane.editNext = null;
        edit(o);
      }
    } else wires();
    starts();
    drawFoot();
    if (full) {
      full = false;
      if (C.form) formBox();
      else if (Plane.box) {
        Plane.box.remove();
        Plane.box = null;
      }
    }
  }

  // computes the first rows of new objects
  function begins() {
    for (const o of C.objs) {
      const s = S(o);
      if (s.begun || !o.data || o.error) continue;
      s.begun = true;
      if (o.results.length) continue;
      const T = C.options(o);
      for (const l of (o.kind === 'ring' && o.quot ? ['Dimension'] : FIRST[o.kind]) || []) {
        const x = T.find(x => x.label === l && !x.why && !x.g.input && !C.asksNumber(o, x.op, x.g));
        if (x) C.run(o, x.op, { quiet: true }).auto = true;
      }
      sync();
    }
  }
  const kill = L => {
    close();
    C.form = null;
    C.remove(L);
    note = null;
    drawFoot();
  };
  // marks the selected bubble, the small ones and the arrows. An arrow shows its card only when it is selected
  const marks = () => {
    for (const o of all()) {
      const s = S(o);
      s.el.classList.toggle('on', o === C.sel);
      s.el.classList.toggle('small', inDiagram(o));
      if (isArrow(o)) {
        s.el.classList.add('map');
        s.el.classList.toggle('chain', o.kind === 'chainmap');
        s.el.classList.toggle('delta', !!o.snake);
        s.el.classList.toggle('open', o === C.sel || !!s.editing);
        dress(o);
      }
    }
  };
  const seatAt = o => {
    const s = S(o);
    s.el.style.left = s.x + 'px';
    s.el.style.top = s.y + 'px';
  };
  function build(o) {
    // redraws the parts of a bubble that changed
    const s = S(o);
    s.part = partOf(o);
    s.dark = o.kind === 'functor';
    paint(s);
    if (!s.core) {
      s.core = el('div', { className: 'core' });
      s.top = el('div', { className: 'top' });
      s.pics = el('div', { className: 'picbox' });
      s.body = el('div', { className: 'bodybox' });
      s.plus = el('button', { className: 'plus', textContent: '+', ariaLabel: 'Add to ' + o.name });
      s.plus.onpointerdown = e => {
        e.stopPropagation();
        e.preventDefault();
        if (e.button) return;
        const a = document.activeElement;
        if (a && a !== document.body) a.blur();
        C.sel = o;
        marks();
        addMenu(o);
      };
      s.plus.onclick = e => {
        if (e.detail === 0) addMenu(o);
      };
      s.del = el('button', {
        className: 'kill',
        textContent: '×',
        ariaLabel: 'Delete ' + o.name,
        title: 'Delete'
      });
      s.del.onpointerdown = e => e.stopPropagation();
      s.del.onclick = () => kill([o]);
      s.core.append(s.top, s.pics, s.body, s.plus);
      s.inn = el('div', { className: 'in' }, s.core);
      s.sh = svgNode('svg', { class: 'sh' });
      s.big = el('div', { className: 'big' });
      s.el.append(s.sh, s.inn, s.big, s.del);
      new ResizeObserver(() => {
        if (S(o) === s) resized(o);
      }).observe(s.core);
    }
    const sigT = [
      o.name,
      o.v,
      o.error,
      !!o.data,
      o.from,
      s.part,
      o.data && o.kind !== 'group' ? JSON.stringify(o.data).length : 0,
      o.quot && o.quot.name,
      o.ring && o.ring.name,
      ...(isMap(o) ? ends(o).map(x => x.name) : []),
      o.kind === 'functor' ? o.ftex : ''
    ].join('|');
    if (s.sigT !== sigT && !s.editing) {
      s.sigT = sigT;
      header(o, s);
      C.typeset(s.top);
      s.big.replaceChildren(...rich(math(nameTex(o.name))));
      C.typeset(s.big);
    }
    const sigB =
      JSON.stringify(
        o.results.map(r => [r.v, !!r.data, r.error, r.why, r.is && r.is.name, r.wait, !!r.old, had(o, r)])
      ) + (o.error || '');
    if (s.sigB !== sigB) {
      s.sigB = sigB;
      if (o.kind === 'complex' && o.data && !s.editing) {
        header(o, s);
        C.typeset(s.top);
      }
      rowsOf(o, s);
      C.typeset(s.body);
    }
    if (o.kind === 'variety' && !s.chose && o.data && s.picFor !== o.v) {
      s.picFor = o.v;
      const V = pictures(o);
      s.pic = (
        V.find(v => v.key === (o.proj ? 'disc' : 'zoom')) ||
        V.find(v => v.key === (o.proj ? 'graph' : 'primes')) ||
        {}
      ).key;
    }
    picture(o, s);
    dress(o);
  }
  let later = 0;

  // a bubble changed its size, so its shape and its neighbors have to follow
  function resized(o) {
    dress(o);
    if (!later)
      later = requestAnimationFrame(() => {
        later = 0;
        pairs();
        relax(null, true);
      });
  }
  const derived = o =>
    !!o.remake ||
    !!o.image ||
    (o.kind !== 'ring' &&
      !o.typed &&
      !(o.made && o.made.way === 0 && ['ideal', 'polynomial', 'variety', 'matrix'].includes(o.kind)) &&
      parents(o).some(p => p !== o.ring));
  const canType = o => !!TYPED[o.kind] && !derived(o);
  const canForm = o => !!o.made && !o.remake;

  // name, type and definition, each of which can be clicked and edited
  function header(o, s) {
    const h = [];
    const nm = el(
      'button',
      { className: 'nm', ariaLabel: `Rename ${o.name}` },
      math(nameTex(o.name)),
      o.from ? el('span', { className: 'fr' }, math(`= ${o.from}`)) : ''
    );
    tap(nm, o, () => rename(o));
    h.push(
      nm,
      el(
        'div',
        { className: 'kd' },
        kindName(o) +
          (o.ring && !isMap(o) && !['functor', 'ring'].includes(o.kind) && C.objs.includes(o.ring)
            ? ['ideal', 'polynomial'].includes(o.kind)
              ? ' in '
              : ' over '
            : ''),
        o.ring && !isMap(o) && !['functor', 'ring'].includes(o.kind) && C.objs.includes(o.ring)
          ? math(nameTex(o.ring.name))
          : ''
      )
    );
    const box = el('div', { className: 'df' }, o.from ? el('div', { className: 'fr2' }, math(o.from)) : '');
    h.push(box);
    if (o.error) {
      box.append(el('div', { className: 'err' }, o.error));
    }
    if (!o.data && !o.error) box.append(el('span', { className: 'soft', textContent: '…' }));
    if (o.error || o.data) {
      const typed = canType(o);
      const can = typed || canForm(o);
      let shown = null;
      if (o.data && !o.error) {
        if (
          o.kind === 'matrix' &&
          typed &&
          o.data.m &&
          o.data.r * o.data.c <= 36 &&
          o.data.m.flat().every(x => plain(x).length < 14)
        ) {
          shown = cells(o);
          box.append(shown);
          s.top.replaceChildren(...h);
          return;
        }
        const t =
          o.kind === 'complex' && o.data.mods.length > 5
            ? `\\text{length } ${o.data.mods.length - 1}`
            : o.kind === 'variety' && o.data.g.every(g => g === '0')
              ? `\\mathbb{${o.proj ? 'P' : 'A'}}^{${o.ring.vars.length - (o.proj ? 1 : 0)}}`
              : o.kind === 'variety' && o.typed && !o.param
                ? C.shownTex(o.typed.replace(/\n/g, ', '))
                : o.kind === 'variety' && o.data.g
                  ? o.data.g
                      .map(g => `${g} = 0`)
                      .slice(0, 6)
                      .join(',\\ ') || '0 = 0'
                  : C.objTex(o, true);
        if (o.kind === 'complex' && o.data.mods.length < 9) {
          box.append(strand(o, s));
          s.top.replaceChildren(...h);
          return;
        }
        s.eq = el(
          can ? 'button' : 'span',
          { className: can ? 'ed' : '' },
          math(`${isMap(o) ? '' : o.kind === 'group' && o.g.parent ? '' : ''}${t}`)
        );
        box.append(s.eq);
        const d = o.param
          ? `\\text{closure of } ${C.shownTex(o.param.text)}`
          : KINDS[o.kind].detail && o.kind !== 'group' && KINDS[o.kind].detail(o);
        if (d) {
          const e = el(
            o.param && can ? 'button' : 'div',
            { className: 'dt' + (o.param && can ? ' ed' : '') },
            math(d)
          );
          if (o.param && can) tap(e, o, () => edit(o));
          box.append(e);
        }
      } else if (can) box.append((s.eq = el('button', { className: 'ed', textContent: 'change' })));
      if (can && s.eq) {
        s.eq.setAttribute('aria-label', `Change ${o.name}`);
        tap(s.eq, o, () => edit(o));
      }
    }
    s.top.replaceChildren(...h);
  }
  // a click on something that can also be used to drag the bubble
  function tap(e, o, f) {
    e.onpointerdown = ev => carry(ev, o, () => f());
    e.onclick = ev => {
      if (ev.detail === 0) f();
    };
  }

  // turns the name into an input
  function rename(o) {
    if (view.k < 0.5) goTo(o, 0.85);
    C.sel = o;
    marks();
    const s = S(o);
    const b = s.top.querySelector('.nm');
    const i = el('input', { className: 'w', value: o.name, size: 3, spellcheck: false, ariaLabel: 'Name' });
    s.editing = true;
    b.replaceWith(i);
    i.focus();
    i.select();
    let over = false;
    const end = yes => {
      if (over) return;
      over = true;
      s.editing = false;
      s.sigT = '';
      const n = i.value.trim();
      if (yes && n !== o.name) {
        if (!/^[A-Za-z]\d*$/.test(n)) tell('A name is one letter, or a letter and a number like I2.');
        else if (C.taken(n)) tell(n + ' is already used.');
        else {
          o.name = n;
          for (const t of St.values()) t.sigT = t.sigB = t.sigP = '';
        }
      }
      C.draw();
    };
    i.onblur = () => end(true);
    i.onkeydown = e => {
      if (e.key === 'Enter') end(true);
      if (e.key === 'Escape') end(false);
    };
    i.onpointerdown = e => e.stopPropagation();
  }
  function edit(o) {
    // change the definition by typing it, or in the form when there is nothing to type
    close();
    C.sel = o;
    marks();
    if (view.k < 0.5) goTo(o, 0.85);
    const s = S(o);
    const T = TYPED[o.kind];
    const ways = KINDS[o.kind].ways.length > 1 || !canType(o);
    const form = () => {
      s.editing = false;
      s.sigT = '';
      const m = o.made || {};
      C.openForm(o.kind, { ...(m.vals || (o.ring ? { ring: o.ring } : {})) }, m.way || 0, o);
    };
    if (!canType(o)) return form();
    const box = s.top.querySelector('.df');
    const was = o.typed || T.text(o);
    const lines = o.kind === 'matrix';
    const i = el(lines ? 'textarea' : 'input', {
      className: 'w',
      value: was,
      spellcheck: false,
      autocomplete: 'off',
      ariaLabel: `Definition of ${o.name}`
    });
    const err = el('div', { className: 'err small' });
    const size = () => {
      if (!lines) i.style.width = Math.min(30, Math.max(9, i.value.length + 2)) + 'ch';
    };
    err.setAttribute('aria-live', 'polite');
    s.editing = true;
    let over = false;
    const more =
      ways &&
      el('button', {
        className: 'more',
        textContent: 'other ways',
        onclick: () => {
          over = true;
          form();
        }
      });
    if (more)
      more.onpointerdown = e => {
        e.preventDefault();
        e.stopPropagation();
      };
    const stop = () => {
      over = true;
      s.editing = false;
      s.sigT = '';
      C.draw();
    };
    const end = async () => {
      if (over) return;
      const t = i.value.trim();
      if (t === was || !t) return stop();
      over = true;
      try {
        const d = readFor(o, T, t);
        s.editing = false;
        s.sigT = '';
        close();
        await C.redefine(o, d, { typed: t });
      } catch (e) {
        if (!(e instanceof Bad || e instanceof Groups.GroupError)) throw e;
        over = false;
        s.editing = true;
        err.replaceChildren(...rich(e.message));
        C.typeset(err);
        i.classList.add('bad');
      }
    };
    i.oninput = () => {
      size();
      err.textContent = '';
      i.classList.remove('bad');
    };
    i.onblur = end;
    i.onkeydown = e => {
      if (e.key === 'Enter' && (!lines || e.ctrlKey)) {
        e.preventDefault();
        end();
      }
      if (e.key === 'Escape') {
        i.onblur = null;
        stop();
      }
    };
    i.onpointerdown = e => e.stopPropagation();
    size();
    box.replaceChildren(i, err, more || '');
    i.focus();
    i.select();
  }
  // reads what was typed. When the ring lacks a variable and nothing else depends on this object, we move it to a ring that has it
  function readFor(o, T, t) {
    if (!['ideal', 'polynomial', 'variety'].includes(o.kind)) return T.read(t, o);
    const f = /\b(sin|cos|tan|exp|log|ln|sqrt)\b/i.exec(t);
    if (f) throw new Bad(`Only polynomials work here, so we cannot use ${f[1]}.`);
    try {
      return T.read(t, o);
    } catch (e) {
      const R = o.ring;
      const L = [...new Set(t.match(/[a-z]_?\d*/g) || [])].map(v => v.replace('_', ''));
      const has = Q => Q.vars && L.every(v => Q.vars.some(x => x.replace('_', '') === v));
      if (!(e instanceof Bad) || !L.length || L.length > 6 || has(R) || C.objs.some(x => C.madeFrom(x, o)))
        throw e;
      const Q =
        C.objs.find(
          x => x.kind === 'ring' && x.type === (R.type === 'polyZ' ? 'polyZ' : 'poly') && !x.error && has(x)
        ) ||
        C.register(
          C.create(
            'ring',
            null,
            polyRing(
              [
                ...new Set([
                  ...(R.type === 'poly' || R.type === 'polyZ' ? R.vars : []),
                  ...L.sort().map(v => readVars(v)[0])
                ])
              ],
              R.coef || QQ
            )
          ),
          true
        );
      return T.read(t, { ...o, ring: Q });
    }
  }
  function cells(o) {
    // the entries of a matrix. Drag a whole number sideways to change it
    const g = el('span', { className: 'mx' });
    const A = o.data.m.map(r => r.map(plain));
    const wide = () =>
      g.childNodes.forEach((q, t) => {
        const c = t % A[0].length;
        q.style.width = Math.max(...A.map(r => r[c].length)) + 0.5 + 'ch';
      });
    g.style.gridTemplateColumns = `repeat(${A[0].length}, auto)`;
    const set = () => {
      wide();
      change(o, A.map(r => r.join(', ')).join('\n'));
    };
    A.forEach((r, i) =>
      r.forEach((x, j) => {
        const e = el('input', { value: x, spellcheck: false, ariaLabel: `Row ${i + 1}, column ${j + 1}` });
        const s = () => S(o);
        e.onfocus = () => {
          s().editing = true;
          e.was = A[i][j];
        };
        e.oninput = () => {
          A[i][j] = e.value.trim() || '0';
          wide();
        };
        e.onblur = () => {
          s().editing = false;
          if (A[i][j] !== e.was) set();
          else s().sigT !== '' && sync();
        };
        e.onkeydown = ev => {
          if (ev.key === 'Enter') e.blur();
          if (ev.key === 'Escape') {
            A[i][j] = e.was;
            e.value = e.was;
            e.blur();
          }
        };
        e.onpointerdown = ev => {
          ev.stopPropagation();
          close();
          C.sel = o;
          marks();
          if (!/^-?\d+$/.test(A[i][j])) return;
          const v0 = +A[i][j];
          let on = false;
          track(
            ev,
            m => {
              const dx = m.clientX - ev.clientX;
              if (!on && Math.abs(dx) < 6) return;
              if (!on) {
                on = true;
                e.blur();
                s().editing = true;
              }
              const v = String(v0 + Math.round(dx / 14));
              if (v !== A[i][j]) {
                A[i][j] = v;
                e.value = v;
                set();
              }
            },
            () => {
              if (on) {
                s().editing = false;
                s().sigT = '';
                sync();
              }
            }
          );
        };
        g.append(e);
      })
    );
    wide();
    return g;
  }
  // changes that come quickly one after the other: we only compute the last one
  const waiting = new Map();

  // redefines an object from typed text. While one change runs, only the last text waits
  async function change(o, t) {
    const busy = waiting.has(o);
    waiting.set(o, t);
    if (busy) return;
    while (waiting.get(o) !== null) {
      const t = waiting.get(o);
      waiting.set(o, null);
      let done = false;
      await guard(async () => {
        await C.redefine(o, TYPED[o.kind].read(t, o), { typed: t });
        done = true;
      });
      if (!done && S(o) && !S(o).editing) {
        S(o).sigT = '';
        sync();
      }
    }
    waiting.delete(o);
  }

  // ---------- rows ----------
  const had = (o, r) => {
    const k = C.objs.filter(
      x =>
        x.def && r.code && (x.def === r.code || x.def.startsWith(`(${r.code})#`)) && x.ring === (o.ring || o)
    );
    return k.map(x => x.name).join();
  };

  // an answer that can be dragged out to become an object
  function chip(kind, part, content, h, act, on) {
    const b = el('span', { className: 'chip' + (on ? ' on' : ''), tabIndex: 0 }, icon(kind, part), content);
    b.setAttribute('role', 'button');
    for (const [k, v] of [
      ['--cl', ok(0.6, 0.13, h + 8)],
      ['--cf', ok(0.985, 0.015, h + 8)],
      ['--ci', ok(0.42, 0.12, h + 8)]
    ])
      b.style.setProperty(k, v);
    b.onpointerdown = e => pull(e, kind, act, b);
    b.onkeydown = e => {
      if (e.key === 'Enter') guard(() => act());
    };
    return b;
  }
  const shortTex = (k, x, o, r) =>
    k === 'complex' ? KINDS.complex.short({ data: x, ring: o.ring || o }) : C.tex(x, o, r);

  // the answer in a row
  function valueOf(o, r, s) {
    const q = r.data || r.error ? r : r.old || {};
    if (q.error) return [el('span', { className: 'err' }, q.error)];
    if (!q.data || r.wait) return [el('span', { className: 'soft', textContent: '…' })];
    const d = q.data;
    const why = q.why
      ? el('span', { className: 'y' }, String(q.why).replace(/ (\\subsetneq|\\cup|\\cap) /g, '\\) \\($1 '))
      : '';
    const go = x => () => {
      C.sel = x;
      marks();
      see([x]);
      return x;
    };
    const live = r.data;
    if (d.t === 'bool') return [C.answer(d, o, r), why];
    if (r.is && r.is !== o && C.objs.includes(r.is))
      return [chip(r.is.kind, partOf(r.is), math(nameTex(r.is.name)), s.h, go(r.is), true)];
    if (r.names)
      return r.names
        .map(n => C.objs.find(x => x.name === n))
        .filter(Boolean)
        .map(x => chip(x.kind, partOf(x), math(nameTex(x.name)), s.h, go(x), true));
    const names = had(o, r)
      .split(',')
      .filter(Boolean)
      .map(n => C.objs.find(x => x.name === n));
    const one = (x, i) => {
      const k = C.keepKind(o, r, x);
      const old = names.find(y => i === undefined || y.def.startsWith(`(${r.code})#${i}`));
      return chip(
        k,
        r.op.inside ? 'sub' : partOfKind(k, x),
        old ? math(nameTex(old.name)) : math(shortTex(k, x, o, r)),
        s.h,
        old ? go(old) : () => live && C.keep(o, r, x, i),
        !!old
      );
    };
    if (d.t === 'groups')
      return d.l
        .slice(0, 30)
        .map((g, i) =>
          chip(
            'group',
            partOfKind('group', { g }),
            math(C.tex({ t: 'group', g }, o).replace('\\text{a semidirect product } ', '')),
            s.h,
            () => C.keep(o, r, { t: 'group', g }, i)
          )
        );
    if (r.op.show) return [C.answer(d, o, r)];
    if (d.t === 'list' && d.l.length && d.l.every(x => C.keepKind(o, r, x)))
      return d.l.slice(0, 24).map((x, i) => one(x, i));
    if (!['list', 'rows'].includes(d.t) && C.keepKind(o, r, d)) return [one(d), why];
    return [C.answer(d, o, r), why];
  }

  // the table of a bubble
  function rowsOf(o, s) {
    const L = o.error ? [] : [...o.results].reverse().filter(r => !(o.kind === 'complex' && isHomology(r)));
    s.vals = {};
    s.body.replaceChildren(
      L.length
        ? el(
            'table',
            { className: 't' },
            ...L.map(r => {
              const x = el('button', { textContent: '×', ariaLabel: 'Remove this row' });
              const l = el('td', { className: 'l' }, r.label);
              const c = el(
                'div',
                { className: 'c' + (r.data || r.error || !r.old ? '' : ' stale') },
                ...valueOf(o, r, s)
              );
              const t = el('tr', {}, l, el('td', { className: 'v' }, c), el('td', { className: 'z' }, x));
              s.vals[r.label] = r.data ? JSON.stringify(r.data) + (r.data.g ? C.tex(r.data, o) : '') : '';
              if (r.auto) t.className = 'auto';
              t.r = r;
              t.k = r.label;
              x.onpointerdown = e => e.stopPropagation();
              x.onclick = () => {
                o.results = o.results.filter(q => q !== r);
                sync();
              };
              l.onpointerdown = e => {
                e.stopPropagation();
                C.sel = o;
                marks();
                let on = false;
                track(
                  e,
                  v => {
                    if (!on && Math.abs(v.clientY - e.clientY) < 8) {
                      return;
                    }
                    on = true;
                    for (const q of s.body.querySelectorAll('tr')) {
                      const b = q.getBoundingClientRect();
                      if (q.r && q.r !== r && v.clientY > b.top && v.clientY < b.bottom) {
                        const R = o.results;
                        const a = R.indexOf(r);
                        const z = R.indexOf(q.r);
                        R.splice(a, 1);
                        R.splice(z, 0, r);
                        s.sigB = '';
                        build(o);
                        pairs();
                        break;
                      }
                    }
                  },
                  () => {}
                );
              };
              return t;
            })
          )
        : ''
    );
  }

  // ---------- the picture inside a bubble ----------
  const xy = (o, t) => {
    const V = o.ring.vars.map(v => v.replace('_', ''));
    return plain(t)
      .replace(new RegExp(`${V[0]}|${V[1]}`, 'g'), m => (m === V[0] ? '\u0001' : '\u0002'))
      .replace(/\u0001/g, 'x')
      .replace(/\u0002/g, 'y');
  };

  // the polynomial of a plane curve, when the object is one
  const planeCurve = o => {
    const R = o.ring;
    if (
      !R ||
      !R.vars ||
      R.vars.length !== 2 ||
      !R.coef ||
      !['Q', 'Z'].includes(R.coef.type) ||
      o.proj ||
      !['poly', 'polyZ'].includes(R.type)
    )
      return null;
    const t =
      o.kind === 'polynomial' ? o.data.v : o.kind === 'variety' && o.data.g.length === 1 ? o.data.g[0] : null;
    if (!t) return null;
    try {
      const p = Curve.parse(xy(o, t));
      return Curve.deg(p) > 0 && Curve.deg(p) < 13 ? p : null;
    } catch (e) {
      return null;
    }
  };
  const own = o => !derived(o) && !!TYPED[o.kind];

  // the pictures that fit in a bubble
  function pictures(o) {
    if (!o.data || o.error) return [];
    const L = C.viewsOf(o).filter(v => !(v.key === 'inside' && v.few && !['group', 'ring'].includes(o.kind)));
    const c = ['variety', 'polynomial'].includes(o.kind) && planeCurve(o);
    const E = o.kind === 'ideal' && C.exponents(o);
    const A = o.kind === 'matrix' && C.numbers(o);
    const rest = L.filter(v => !(c && o.kind === 'variety' && v.key === 'primes'));
    const D =
      o.kind === 'variety' &&
      o.ring &&
      o.ring.coef &&
      ['Q', 'Z'].includes(o.ring.coef.type) &&
      Curve.homogeneous(o);
    return [
      D && { key: 'disc', label: 'Projective plane', own: (o, s) => Curve.disc(o, s, D, api) },
      c && {
        key: 'zoom',
        label: o.kind === 'variety' ? 'Graph' : `Curve ${o.name} = 0`,
        own: (o, s) => Curve.draw(o, s, c, api)
      },
      E && o.ring.vars.length === 2 && { key: 'cells', label: 'Monomials', own: (o, s) => monomials(o, E) },
      A &&
        A.length === 2 && { key: 'square', label: 'Image of the unit square', own: (o, s) => square(o, s, A) }
    ]
      .filter(Boolean)
      .concat(rest);
  }

  // draws the chosen picture when something in it changed
  function picture(o, s) {
    if (!s.pic || !o.data || o.error) {
      if (s.sigP !== '') {
        s.sigP = '';
        s.pics.replaceChildren();
        s.cv = null;
      }
      return;
    }
    const inside = ['inside', 'primes', 'map'].includes(s.pic);
    const sig = [
      s.pic,
      o.v,
      o.name,
      own(o),
      inside ? C.objs.map(x => x.v + x.name + !!x.data).join() + C.objs.length : '',
      JSON.stringify([
        o.view3n,
        o.spec && [!!o.spec.p, o.spec.error, o.spec.p && o.spec.p.indexOf(o.spec.on), o.spec.spot],
        o.chain,
        o.chart,
        o.gal && [o.gal.on, !!o.gal.a],
        o.gx && [o.gx.on, o.gx.g, !!o.gx.x, o.gx.error],
        o.chains && Object.values(o.chains).map(c => !!c.t + (c.error || '')),
        o.pics && Object.values(o.pics).map(p => (p.v ? 1 : p.error || 0))
      ]),
      full && inside ? Math.random() : ''
    ].join('|');
    if (sig === s.sigP) return;
    const V = pictures(o).find(v => v.key === s.pic);
    if (!V) {
      s.pics.replaceChildren();
      s.sigP = '';
      return;
    }
    s.sigP = sig;
    const box = el('div', { className: 'pic' + (V.own ? '' : ' big') + (s.pic === 'corr' ? ' wide' : '') });
    s.pics.replaceChildren(box);
    if (V.own) {
      box.append(V.own(o, s));
      C.typeset(box);
    } else {
      box.onpointerdown = e => {
        if (e.target.closest('button, canvas, input, svg')) e.stopPropagation();
      };
      const f = V.draw(box);
      C.typeset(box);
      if (typeof f === 'function') {
        f();
        C.idle().then(() => box.isConnected && f());
      }
    }
  }

  // the grid of monomials of an ideal. Clicking one changes the generators
  function monomials(o, E) {
    const V = o.ring.vars.map(v => v.replace('_', ''));
    const A = Math.max(...E.map(m => m[0]), 2) + 2;
    const B = Math.max(...E.map(m => m[1]), 2) + 2;
    const c = Math.min(38, Math.max(17, 240 / Math.max(A, B)));
    const H = B * c;
    const Sv = svgNode('svg', { width: A * c + 2, height: H + 2 });
    const mine = own(o);
    const inI = (a, b) => E.some(m => m[0] <= a && m[1] <= b);
    const name = (a, b) =>
      [
        [a, V[0]],
        [b, V[1]]
      ]
        .map(([e, v]) => (e ? v + (e > 1 ? '^' + e : '') : ''))
        .join('') || '1';
    for (let a = 0; a < A; a++)
      for (let b = 0; b < B; b++) {
        const g = E.some(m => m[0] === a && m[1] === b);
        const r = svgNode('rect', {
          x: a * c + 1,
          y: H - (b + 1) * c + 1,
          width: c - 1.5,
          height: c - 1.5,
          rx: 3,
          style: `fill:${g ? 'var(--line)' : inI(a, b) ? 'var(--mid)' : '#fff'};stroke:var(--soft);${mine ? 'cursor:pointer' : ''}`
        });
        const t = svgNode('text', {
          x: a * c + c / 2,
          y: H - b * c - c / 2 + 4,
          'text-anchor': 'middle',
          'font-size': c > 25 ? 12 : 0,
          style: `fill:${g ? '#fff' : '#4d534f'};pointer-events:none`
        });
        const part = (e, v) =>
          e
            ? [
                svgNode('tspan', { 'font-style': 'italic' }, v),
                ...(e > 1 ? [svgNode('tspan', { dy: -4, 'font-size': 9 }, String(e))] : [])
              ]
            : [];
        const T = [...part(a, V[0])];
        if (a > 1 && b) T.push(svgNode('tspan', { dy: 4 }, '\u200b'));
        T.push(...part(b, V[1]));
        t.append(...(T.length ? T : ['1']));
        if (mine) {
          r.onpointerdown = e => e.stopPropagation();
          r.onclick = () => {
            const L = g
              ? E.filter(m => m[0] !== a || m[1] !== b)
              : [...E.filter(m => !(m[0] >= a && m[1] >= b)), [a, b]];
            if (L.length)
              change(
                o,
                L.sort((p, q) => q[0] - p[0])
                  .map(m => name(...m))
                  .join(', ')
              );
          };
        }
        Sv.append(r, t);
      }
    const Q = [];
    for (const p of [...E].sort((a, b) => a[0] - b[0])) {
      while (Q.length > 1) {
        const [a, b] = Q.slice(-2);
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) <= 0) Q.pop();
        else break;
      }
      Q.push(p);
    }
    if (Q.length > 1)
      Sv.append(
        svgNode('polyline', {
          points: Q.map(([a, b]) => `${a * c + c / 2},${H - b * c - c / 2 + 1}`).join(' '),
          fill: 'none',
          style: 'stroke:var(--ink);pointer-events:none',
          'stroke-width': 1.6,
          'stroke-dasharray': '5 4'
        })
      );
    return Sv;
  }

  // the image of the unit square under a 2 by 2 matrix. The columns can be dragged
  function square(o, st, A) {
    const s = 220;
    const mine = own(o) && A.flat().every(Number.isInteger);
    const R = Math.max(3, ...A.flat().map(x => Math.abs(x) + 1), ...A.map(r => Math.abs(r[0] + r[1]) + 0.5));
    const u = s / 2 / R;
    const p = ([x, y]) => [s / 2 + x * u, s / 2 - y * u];
    const a = [A[0][0], A[1][0]];
    const b = [A[0][1], A[1][1]];
    const V = svgNode('svg', {
      width: s,
      height: s,
      style: 'overflow:hidden;border-radius:8px;background:#fff'
    });
    const ln = (q, r, t) => V.append(svgNode('line', { x1: q[0], y1: q[1], x2: r[0], y2: r[1], ...t }));
    const step = Math.max(1, Math.ceil(R / 14));
    for (let i = -Math.floor(R / step) * step; i <= R; i += step) {
      ln(p([i, -R]), p([i, R]), { stroke: i ? '#eceae5' : '#cfcdc8' });
      ln(p([-R, i]), p([R, i]), { stroke: i ? '#eceae5' : '#cfcdc8' });
    }
    V.append(
      svgNode('polygon', {
        points: [[0, 0], a, [a[0] + b[0], a[1] + b[1]], b].map(v => p(v).join()).join(' '),
        style: 'fill:var(--mid);fill-opacity:.75'
      })
    );
    for (const e of Pictures.eigen(A)) {
      let v = [A[0][1], e.l - A[0][0]];
      if (Math.hypot(...v) < 1e-6) v = [e.l - A[1][1], A[1][0]];
      const k = Math.hypot(...v);
      if (k > 1e-6)
        ln(p([(-3 * R * v[0]) / k, (-3 * R * v[1]) / k]), p([(3 * R * v[0]) / k, (3 * R * v[1]) / k]), {
          style: 'stroke:var(--line)',
          'stroke-dasharray': '4 4',
          'stroke-width': 1.3
        });
    }
    [a, b].forEach((v, j) => {
      const q = p(v);
      ln(p([0, 0]), q, { style: 'stroke:var(--ink)', 'stroke-width': 2.4 });
      const h = svgNode('circle', {
        cx: q[0],
        cy: q[1],
        r: 7,
        style: `fill:var(--line);stroke:#fff;cursor:${mine ? 'move' : 'default'}`,
        'stroke-width': 2
      });
      if (mine)
        h.onpointerdown = e => {
          e.stopPropagation();
          close();
          let w0 = v.join();
          const M = A.map(r => [...r]);
          track(
            e,
            w => {
              const x = v[0] + Math.round((w.clientX - e.clientX) / u / view.k);
              const y = v[1] - Math.round((w.clientY - e.clientY) / u / view.k);
              if (w0 !== [x, y].join()) {
                w0 = [x, y].join();
                M[0][j] = x;
                M[1][j] = y;
                change(o, M.map(r => r.join(', ')).join('\n'));
              }
            },
            () => {}
          );
        };
      V.append(h);
    });
    return V;
  }

  // ---------- size and shape ----------
  // where the arrow of a map points
  function direction(o) {
    if (!isMap(o)) return 'r';
    const [a, b] = ends(o).map(x => S(x));
    if (!a || !b || a === b) return 'r';
    const dx = b.x + b.w / 2 - a.x - a.w / 2;
    const dy = b.y + b.hh / 2 - a.y - a.hh / 2;
    return Math.abs(dx) >= Math.abs(dy) * 0.8 ? (dx < 0 ? 'l' : 'r') : dy < 0 ? 'u' : 'd';
  }

  // gives a bubble its shape and size
  function dress(o, H) {
    const s = S(o);
    const f = FAM[o.kind];
    const half = s.part !== 'whole';
    const dir = (s.dir = direction(o));
    let w = s.core.offsetWidth;
    let h = s.core.offsetHeight;
    let c = 0;
    let pt = 14;
    let pb = 12;
    let k = 2;
    if (!w) return;
    if (isArrow(o)) return dressLabel(o, w, h);
    if (f === 'hex') {
      w = Math.max(w + 44, 132);
      c = Math.min(90, Math.max(24, w * 0.2));
      pt = c * 0.55 + 6;
      pb = c * 0.45 + 8;
    } else if (f === 'round') {
      w = Math.max(w + 48, half ? 150 : 140);
      c = Math.min(w / 2, Math.max(46, w * 0.3), 120);
      pt = c * 0.36 + 4;
      pb = c * 0.3 + 8;
    } else if (f === 'hump') {
      k = 2;
      w = Math.max(w + 44, inDiagram(o) ? 96 : 140);
      c = Math.min(26, (w / k) * 0.22);
      pt = c + 4;
      pb = c + 4;
    } else if (f === 'strand') {
      c = 34;
      w = Math.max(w + 44, 170);
      pt = 12;
      pb = 12;
    } else if (f === 'port') {
      w = Math.max(w + 40, 200);
      const r = w / 2;
      c = Math.min(70, w * 0.27);
      pt = ['zoom', 'disc'].includes(s.pic) ? 13 : r * 0.5;
      pb = c * 0.35 + 6;
      if (['zoom', 'disc'].includes(s.pic)) w = Math.max(266, w);
    } else if (f === 'tri') {
      c = Math.min(46, w * 0.16);
      w = Math.max(w + 2 * c + 14, 150);
      pb = 10;
    } else if (f === 'seed') {
      w = Math.max(w + 48, 130);
      pt = 12;
      pb = 10;
    } else if (f === 'arrow') {
      if ('lr'.includes(dir)) {
        c = Math.min(34, (h + 22) * 0.3);
        w = Math.max(w + 2 * c + 22, 120);
      } else {
        c = Math.min(24, w * 0.12);
        pt = c * (dir === 'd' ? 1 : 0.8) + 8;
        pb = c * (dir === 'd' ? 0.8 : 1) + 6;
        w = Math.max(w + 32, 110);
      }
    } else w += 36;
    if (s.part === 'sub') pb = 13;
    if (s.part === 'quo') pt = 13;
    let hh = h + pt + pb;
    if (f === 'round' && !half && hh < w) {
      pt += (w - hh) / 2;
      hh = w;
      c = w / 2;
    }
    if (H && H > hh) hh = H;
    const sig = [w, hh, pt, dir, s.part, k, s.h].join();
    if (sig === s.sigD) return;
    s.sigD = sig;
    if (s.put && !s.beside && !s.lead) {
      s.x += (s.w - w) / 2;
      if (inDiagram(o)) s.y += (s.hh - hh) / 2;
    }
    s.w = w;
    s.hh = hh;
    s.inn.style.cssText = `width:${w}px;height:${hh}px;padding-top:${pt}px`;
    s.el.style.width = w + 'px';
    s.el.style.height = hh + 'px';
    if (s.put) seatAt(o);
    const g = 'g' + (s.id = s.id || Math.random().toString(36).slice(2));
    const line = { style: 'stroke:var(--line)', 'stroke-width': 2.2, 'stroke-linejoin': 'round' };
    s.sh.setAttribute('width', w);
    s.sh.setAttribute('height', hh);
    s.sh.replaceChildren(
      svgNode(
        'defs',
        {},
        svgNode(
          'linearGradient',
          { id: g, x1: 0, y1: 0, x2: 0.35, y2: 1 },
          svgNode('stop', { offset: 0, style: 'stop-color:var(--top)' }),
          svgNode('stop', { offset: 0.55, style: 'stop-color:var(--fill)' }),
          svgNode('stop', { offset: 1, style: 'stop-color:var(--mid)' })
        )
      ),
      svgNode('path', { d: outline(f, s.part, w, hh, c, k, dir), fill: `url(#${g})`, ...line })
    );
    {
      const q = s.sh.querySelector('path');
      const n = q.getTotalLength();
      let b = null;
      for (let i = 0; i < 60; i++) {
        const z = q.getPointAtLength((n * i) / 60);
        if (!b || z.x - z.y > b.x - b.y) b = z;
      }
      s.del.style.left = b.x - 11 + 'px';
      s.del.style.top = b.y - 15 + 'px';
    } // the button that deletes sits on the outline
    if (['field', 'vec'].includes(o.kind)) {
      const e = 5;
      s.sh.append(
        svgNode('path', {
          d: outline(f, 'whole', w - 2 * e, hh - 2 * e, Math.max(8, c - e), k),
          transform: `translate(${e},${e})`,
          fill: 'none',
          ...line,
          'stroke-width': 1.3
        })
      );
    }
  }

  // ---------- maps ----------
  // A map is an arrow between its source and its target with a small label. When it is selected the label opens into a card with the table.
  // The tail has a hook when the map is injective, and the head is doubled when it is surjective.
  // s.bend moves the middle of the arrow away from the straight line. s.x and s.y follow from the ends.
  const isArrow = o => isMap(o) && ends(o).every(x => x && S(x));
  // whether a module or complex is the source or target of a map. Then its bubble is small
  const inDiagram = o =>
    ['module', 'vec'].includes(o.kind) &&
    C.objs.some(f => (isMap(f) && ends(f).includes(o)) || ((f.inside === o || f.onto === o) && linked(f)));
  const linked = o => C.objs.some(f => isMap(f) && ends(f).includes(o));
  const mid = o => {
    const c = seat(o);
    return [c.cx, c.cy];
  };

  // the size of a label, or of the open card
  function dressLabel(o, w, h) {
    const s = S(o);
    const open = s.el.classList.contains('open');
    s.w = w + (open ? 32 : 4);
    s.hh = h + (open ? 22 : 2);
    const sig = [s.w, s.hh, open].join();
    if (sig === s.sigD) return;
    s.sigD = sig;
    s.sh.replaceChildren();
    s.inn.style.cssText = `width:${s.w}px;height:${s.hh}px;padding-top:${open ? 10 : 1}px`;
    s.el.style.width = s.w + 'px';
    s.el.style.height = s.hh + 'px';
    s.del.style.left = s.w - 15 + 'px';
    s.del.style.top = '-11px';
    if (s.put) wires();
  }
  // how far apart the two ends of an arrow have to be, so that its label fits: [side by side, one above the other]
  function linkRoom(units) {
    const M = new Map();
    const link = (a, b, r) => {
      a = units.get(a);
      b = units.get(b);
      if (!a || !b || a === b) return;
      for (const k of [a.L[0].v + ' ' + b.L[0].v, b.L[0].v + ' ' + a.L[0].v]) {
        const old = M.get(k) || [0, 0];
        M.set(k, [Math.max(old[0], r[0]), Math.max(old[1], r[1])]);
      }
    };
    for (const f of all())
      if (isArrow(f)) {
        const s = S(f);
        const w = s.el.classList.contains('open') ? 60 : Math.min(200, s.w);
        link(...ends(f), [Math.max(92, w + 46), 72]);
      } else if (inDiagram(f) && (f.inside || f.onto) && S(f.inside || f.onto))
        link(f, f.inside || f.onto, [60, 52]);
    return M;
  }
  // the bend of an arrow after its label was dragged by (dx, dy). Only the part across the arrow counts
  function bendTo(o, from, dx, dy) {
    const [a, b] = ends(o).map(mid);
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = l ? [(a[1] - b[1]) / l, (b[0] - a[0]) / l] : [0, 1];
    const t = dx * n[0] + dy * n[1];
    S(o).bend = [from[0] + t * n[0], from[1] + t * n[1]];
  }
  // whether a computed yes or no is true for a map
  const holds = (o, name) => {
    const r = o.results.find(r => r.data && r.data.t === 'bool' && C.rowName(C.call(r.op.label, o)) === name);
    return !!r && r.data.v;
  };

  // the lines of a map, after its label is put next to it
  function arrow(o, maps) {
    const s = S(o);
    const [a, b] = ends(o);
    const [A, B] = [mid(a), mid(b)];
    const color = ok(0.52, 0.13, s.h);
    const style = { hook: holds(o, 'Injective'), two: holds(o, 'Surjective') };
    const put = (x, y) => {
      s.x = x - s.w / 2;
      s.y = y - s.hh / 2;
      seatAt(o);
    };
    if (a === b) {
      // a loop above the bubble
      const q = S(a);
      const twin = maps.filter(f => ends(f)[0] === a && ends(f)[1] === a).indexOf(o);
      const h = 58 + 44 * twin;
      const w = 20 + 9 * twin;
      const y = q.y - 4;
      put(A[0], y - h * 0.75 - s.hh / 2 - 7);
      return drawArrow(
        { p: [A[0] - w, y], q: [A[0] + w, y], c: [A[0] - w * 3, y - h], d: [A[0] + w * 3, y - h] },
        color,
        style
      );
    }
    if (o.snake) return snake(o, put, color, style);
    // maps between the same two objects spread out
    const twins = maps.filter(f => ends(f).includes(a) && ends(f).includes(b));
    const l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
    const n = [(A[1] - B[1]) / l, (B[0] - A[0]) / l];
    const side = a.v < b.v ? 1 : -1;
    const step = (twins.indexOf(o) - (twins.length - 1) / 2) * 46 * side;
    const bend = s.bend || [0, 0];
    const m = [(A[0] + B[0]) / 2 + bend[0] + n[0] * step, (A[1] + B[1]) / 2 + bend[1] + n[1] * step];
    const straight = Math.hypot(m[0] - (A[0] + B[0]) / 2, m[1] - (A[1] + B[1]) / 2) < 3;
    const c = straight ? null : [2 * m[0] - (A[0] + B[0]) / 2, 2 * m[1] - (A[1] + B[1]) / 2];
    const p = edge(a, ...(c || B));
    const q = edge(b, ...(c || A));
    const on = [0, 1].map(i => (c ? p[i] + 2 * c[i] + q[i] : 2 * (p[i] + q[i])) / 4); // the middle of the curve
    // the label is above a horizontal arrow and to the right of a vertical one, or outside of a bend
    const u = [q[0] - p[0], q[1] - p[1]];
    const v = Math.hypot(...u) || 1;
    let k = [u[1] / v, -u[0] / v];
    if (
      straight
        ? k[1] > 0.3 || (Math.abs(k[1]) <= 0.3 && k[0] < 0)
        : k[0] * (m[0] - (A[0] + B[0]) / 2) + k[1] * (m[1] - (A[1] + B[1]) / 2) < 0
    )
      k = [-k[0], -k[1]];
    if (s.el.classList.contains('open')) {
      // the card is below or to the right, so that both ends stay visible
      const [P, Q] = [S(a), S(b)];
      if (Math.abs(u[0]) > Math.abs(u[1]))
        put(on[0], Math.max(P.y + P.hh, Q.y + Q.hh, on[1]) + 12 + s.hh / 2);
      else put(Math.max(P.x + P.w, Q.x + Q.w, on[0]) + 14 + s.w / 2, on[1]);
    } else {
      const d = (Math.abs(k[0]) * s.w) / 2 + (Math.abs(k[1]) * s.hh) / 2 + 7;
      put(on[0] + k[0] * d, on[1] + k[1] * d);
    }
    const lines = drawArrow({ p, q, c }, color, style);
    return o.kind === 'chainmap' ? [...rungs(a, b, color), ...lines] : lines;
  }
  // the parts f_i of a map of complexes, from module to module
  function rungs(a, b, color) {
    const [X, Y] = [S(a).beads, S(b).beads];
    const [top, low] = S(a).y < S(b).y ? [S(a), S(b)] : [S(b), S(a)];
    const gap = [top.y + top.hh + 4, low.y - 4];
    if (!X || !Y || gap[1] - gap[0] < 24) return [];
    const down = top === S(a);
    const at = (o, e) => {
      let x = S(o).x + e.offsetWidth / 2;
      let y = S(o).y;
      for (let n = e; n && n !== S(o).el; n = n.offsetParent) {
        x += n.offsetLeft;
        y += n.offsetTop;
      }
      return [x, y + e.offsetHeight / 2];
    };
    const out = [];
    for (const [i, e] of X) {
      if (!Y.has(i)) continue;
      const p = at(a, e);
      const q = at(b, Y.get(i));
      // the part of the line between the two bubbles
      const on = y => p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]);
      const [y0, y1] = down ? gap : [gap[1], gap[0]];
      out.push(...drawArrow({ p: [on(y0), y0], q: [on(y1), y1], c: null }, color, {}, 1.5, 0.6));
    }
    return out;
  }
  // the connecting map of the snake lemma winds from the right end of the first row to the left end of the last row
  function snake(o, put, color, style) {
    const [a, b] = ends(o).map(x => S(x));
    const D = window.diagramOf(o).filter(x => S(x) && !isMap(x));
    const right = Math.max(...D.map(x => S(x).x + S(x).w)) + 46;
    const left = Math.min(...D.map(x => S(x).x)) - 46;
    const p = [a.x + a.w + (style.hook ? 11 : 3), a.y + a.hh / 2];
    const q = [b.x - 4, b.y + b.hh / 2];
    const y = (p[1] + q[1]) / 2 + 30 + (S(o).bend || [0, 0])[1]; // below the labels of the vertical maps
    const r = 34;
    const d =
      `M${p}H${right - r}Q${right} ${p[1]} ${right} ${p[1] + r}V${y - r}Q${right} ${y} ${right - r} ${y}` +
      `H${left + r}Q${left} ${y} ${left} ${y + r}V${q[1] - r}Q${left} ${q[1]} ${left + r} ${q[1]}H${q[0] - 1}`;
    // near the right end, away from the vertical maps
    const X = D.map(x => S(x).x + S(x).w / 2).sort((s, t) => t - s);
    const x = X.length > 1 ? (X[0] + X.find(t => t < X[0] - 40)) / 2 : (left + right) / 2;
    if (S(o).el.classList.contains('open')) put(right + 14 + S(o).w / 2, (p[1] + y) / 2);
    else put(x, y - S(o).hh / 2 - 6);
    return [
      svgNode('path', { d, fill: 'none', stroke: color, 'stroke-width': 2.6 }),
      ...tips(p, [1, 0], q, [1, 0], color, style, 2.6)
    ];
  }
  // a line from p to q with control points c and d: straight, quadratic or cubic
  function drawArrow({ p, q, c, d }, color, style, width = 2.4, opacity = 1) {
    const unit = (a, b) => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    };
    if (style.hook) {
      const u = unit(p, c || q); // room for the hook
      p = [p[0] + 8 * u[0], p[1] + 8 * u[1]];
    }
    const path = d ? `M${p}C${c} ${d} ${q}` : c ? `M${p}Q${c} ${q}` : `M${p}L${q}`;
    return [
      svgNode('path', {
        d: path,
        fill: 'none',
        stroke: color,
        'stroke-width': width,
        'stroke-opacity': opacity
      }),
      ...tips(p, unit(p, c || q), q, unit(d || c || p, q), color, style, width, opacity)
    ];
  }
  // the hook at p and the head at q. u and v are the directions of the line there
  function tips(p, u, q, v, color, { hook, two }, width, opacity = 1) {
    const look = {
      fill: 'none',
      stroke: color,
      'stroke-width': width,
      'stroke-opacity': opacity,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round'
    };
    const z = 5 + 2.4 * width;
    const head = back => {
      const t = [q[0] - v[0] * back, q[1] - v[1] * back];
      const w = s => [t[0] - v[0] * z - s * v[1] * z * 0.58, t[1] - v[1] * z + s * v[0] * z * 0.58];
      return svgNode('path', { d: `M${w(1)}L${t}L${w(-1)}`, ...look });
    };
    const out = [head(0)];
    if (two) out.push(head(z * 0.72));
    if (hook) {
      const n = u[1] > 0.7 || u[1] < -0.7 ? [Math.sign(u[1]) * u[1], -Math.sign(u[1]) * u[0]] : [u[1], -u[0]];
      const e = [p[0] + n[0] * 9, p[1] + n[1] * 9];
      const back = t => [t[0] - u[0] * 10, t[1] - u[1] * 10];
      out.push(svgNode('path', { d: `M${p}C${back(p)} ${back(e)} ${e}`, ...look }));
    }
    return out;
  }

  // ---------- complexes ----------
  const isHomology = r => r.op.show === 'homology' && !r.other;
  // a complex is a row of modules with their maps. The homology is under each module, and a click on a map shows its whole matrix
  function strand(o, s) {
    const R = nameTex(o.ring ? o.ring.name : 'R');
    const lo = o.data.lo || 0;
    const r = o.results.find(isHomology);
    const H = new Map(r && r.data ? r.data.l.map((x, i) => [+x.l[0].v, [x.l[1], i]]) : []);
    const grid = el('div', { className: 'cx' });
    const cell = (e, row, column) => {
      e.style.gridRow = row;
      e.style.gridColumn = column;
      grid.append(e);
      return e;
    };
    s.beads = new Map();
    const free = m =>
      m.t !== 'free' ? '\\cdot' : m.d.length ? `${R}${m.d.length > 1 ? `^{${m.d.length}}` : ''}` : '0';
    const isZero = d => d.t === 'free' && !d.d.length;
    if (H.size) cell(el('span', { className: 'hm' }, math(`H_{${lo}}`)), 3, 1);
    o.data.mods.forEach((m, i) => {
      const column = 2 * i + 2;
      if (i) {
        const A = o.data.maps[i - 1];
        const zero = !A || !A.r || !A.c;
        const small = !zero && A.m && A.r <= 3 && A.c <= 5 && A.m.flat().every(x => plain(x).length < 7);
        cell(el('span', { className: 'ln' }), 2, column - 1);
        if (small) cell(el('span', { className: 'mt' }, math(C.matrixTex(A))), 1, column - 1);
        else if (!zero) {
          const b = el(
            'button',
            { className: 'mt', ariaLabel: `Matrix ${lo + i}` },
            math(`${A.r} \\times ${A.c}`)
          );
          tap(b, o, () => {
            s.mat = s.mat === i ? 0 : i;
            header(o, s);
            C.typeset(s.top);
          });
          cell(b, 1, column - 1);
        }
      }
      // the arrows go on to the module when its column is wide
      const bead = el('span', { className: 'bead' }, math(free(m)));
      const line = on => el('span', { className: on ? 'ln' : 'ln no' });
      const last = i === o.data.mods.length - 1;
      cell(
        el('span', { className: 'cxn' }, line(i), bead, el('span', { className: last ? 'ln no' : 'ln end' })),
        2,
        column
      );
      s.beads.set(lo + i, bead);
      const h = H.get(lo + i);
      if (!h) return;
      const keep = () => C.keep(o, r, h[0], h[1], 1);
      const value = isZero(h[0]) ? math('0') : chip('module', 'whole', math(C.tex(h[0], o)), s.h, keep);
      cell(el('span', { className: 'hm' }, value), 3, column);
    });
    const A = s.mat && o.data.maps[s.mat - 1];
    return el(
      'div',
      {},
      grid,
      A ? el('div', { className: 'whole' }, math(`\\partial_{${lo + s.mat}} = ${C.matrixTex(A)}`)) : ''
    );
  }

  // ---------- threads and arrows ----------
  // where the line from the center of o to (x, y) leaves its bubble
  function edge(o, x, y) {
    const s = S(o);
    const c = seat(o);
    const dx = x - c.cx;
    const dy = y - c.cy;
    const k = Math.min((s.w / 2 + 3) / Math.abs(dx || 1e-9), (s.hh / 2 + 3) / Math.abs(dy || 1e-9), 1);
    return [c.cx + dx * k, c.cy + dy * k];
  }

  // the threads to the parents and the arrows of the maps
  function wires() {
    if (!wiresSvg) return;
    const out = [];
    const maps = all().filter(isArrow);
    const joined = new Set(maps.map(f => ends(f)[0].v + ' ' + ends(f)[1].v));
    const linked = new Set(maps.flatMap(ends));
    for (const f of maps) out.push(...arrow(f, maps));
    for (const o of all()) {
      if (isArrow(o)) continue;
      const c = seat(o);
      const P = parents(o);
      // a kernel is included in the source, and the target goes onto a cokernel
      const M = o.inside || o.onto;
      const natural = inDiagram(o) && M && S(M);
      if (natural && !joined.has(o.inside ? `${o.v} ${M.v}` : `${M.v} ${o.v}`)) {
        const [a, b] = o.inside ? [o, M] : [M, o];
        const line = { p: edge(a, ...mid(b)), q: edge(b, ...mid(a)), c: null };
        out.push(...drawArrow(line, ok(0.7, 0.07, S(o).h), { hook: !!o.inside, two: !o.inside }, 1.9));
      }
      for (const q of P) {
        if (!S(q) || natural || (q === o.ring && inDiagram(o))) continue;
        if (linked.has(o) && (isArrow(q) || q.kind === 'functor' || o.below)) continue;
        if (joined.has(`${o.v} ${q.v}`) || joined.has(`${q.v} ${o.v}`)) continue;
        const a = seat(q);
        const dy = Math.abs(c.cy - a.cy) > Math.abs(c.cx - a.cx);
        out.push(
          svgNode('path', {
            d: dy
              ? `M${a.cx} ${a.cy}C${a.cx} ${(a.cy + c.cy) / 2} ${c.cx} ${(a.cy + c.cy) / 2} ${c.cx} ${c.cy}`
              : `M${a.cx} ${a.cy}C${(a.cx + c.cx) / 2} ${a.cy} ${(a.cx + c.cx) / 2} ${c.cy} ${c.cx} ${c.cy}`,
            fill: 'none',
            stroke: ok(0.72, 0.1, S(q).h),
            'stroke-width': 2.6,
            'stroke-linecap': 'round',
            ...(o.image
              ? { 'stroke-dasharray': '2 8' }
              : q === o.ring && o.kind === 'module'
                ? { 'stroke-opacity': 0.35 }
                : {})
          })
        );
      }
    }
    wiresSvg.replaceChildren(...out);
  }
  // is the sequence exact at a module with a map in and a map out
  const exact = new Map();

  // marks where two maps in a row are exact
  function badges() {
    const M = C.objs.filter(x => x.kind === 'modmap' && x.data && !x.error);
    const ask = [];
    for (const B of C.objs) {
      if (B.kind !== 'module') continue;
      const s = S(B);
      const P = M.filter(f => f.tgt === B && f.src !== B)
        .flatMap(f => M.filter(g => g.src === B && g.tgt !== B).map(g => [f, g]))
        .slice(0, 9);
      for (const [f, g] of P) {
        const k = f.v + '>' + g.v;
        if (!exact.has(k)) {
          exact.set(k, null);
          ask.push([k, f, g]);
        }
      }
      const R = P.map(([f, g]) => [f, g, exact.get(f.v + '>' + g.v)])
        .filter(r => r[2] && r[2] !== 'no')
        .filter((r, i, L) => r[2] === 'exact' || !L.some(q => q[1] === r[1] && q[2] === 'exact'));
      const sig = R.map(r => r[0].name + r[1].name + (r[2] === 'exact' ? '' : r[0].v + r[1].v)).join();
      if (s.sigE === sig + s.h) continue;
      s.sigE = sig + s.h;
      if (s.badge) s.badge.remove();
      s.badge = null;
      if (!R.length) continue;
      const bad = R.filter(r => r[2] !== 'exact');
      const L = bad.length ? bad : R.slice(0, 1);
      s.badge = el(
        'div',
        { className: 'badge' + (bad.length ? ' not' : '') },
        ...(bad.length
          ? L.map(([f, g, H]) => {
              const b = el(
                'span',
                { className: 'bd', tabIndex: 0 },
                math(`\\ker ${nameTex(g.name)} / \\operatorname{im} ${nameTex(f.name)} \\cong ${C.tex(H, B)}`)
              );
              b.onpointerdown = e =>
                pull(
                  e,
                  'module',
                  async () => {
                    const op = KINDS.modmap.groups
                      .flatMap(g => g.ops)
                      .find(o => o.label === 'Homology there');
                    const r = C.run(f, op, { other: g, quiet: true });
                    await r.ready;
                    f.results = f.results.filter(q => q !== r);
                    if (r.data) return C.keep(f, r, r.data);
                  },
                  b
                );
              return b;
            })
          : ['exact'])
      );
      s.el.append(s.badge);
      C.typeset(s.badge);
    }
    if (ask.length)
      C.askM2(`{${ask.map(([k, f, g]) => middle(f, g)).join(', ')}}`).then(a => {
        ask.forEach(([k], i) => {
          const d = a.data && a.data.l[i];
          exact.set(k, !d ? 'no' : d.t === 'str' ? d.v : d);
        });
        sync();
      });
  }

  // ---------- side by side: one table for objects of one kind ----------
  const chain = o => {
    const L = [o];
    for (let m; (m = all().find(x => S(x).beside === L.at(-1) && !L.includes(x)));) L.push(m);
    return L;
  };
  const lead = o => {
    while (S(o).beside && S(S(o).beside)) o = S(o).beside;
    return o;
  };

  // lines up the rows of objects that stand side by side
  function pairs() {
    for (const o of all()) {
      const s = S(o);
      s.lead = false;
      if (s.was) {
        s.was = false;
        s.el.classList.remove('beside', 'pair');
        s.top.style.height = s.pics.style.height = '';
        for (const t of s.body.querySelectorAll('tr')) {
          t.style.height = '';
          t.querySelectorAll('.d').forEach(d => d.classList.remove('d'));
        }
        s.sigD = '';
        dress(o);
      }
    }
    for (const a of all().filter(o => !S(o).beside && all().some(x => S(x).beside === o))) {
      const L = chain(a);
      L.forEach((o, i) => {
        const s = S(o);
        s.was = true;
        s.lead = true;
        s.el.classList.add(i ? 'beside' : 'pair');
      });
      for (const p of ['top', 'pics']) {
        const h = Math.max(...L.map(o => S(o)[p].scrollHeight));
        L.forEach(o => {
          S(o)[p].style.height = h ? h + 'px' : '';
        });
      }
      const T = L.map(o => [...S(o).body.querySelectorAll('table.t > tr')]);
      const n = Math.max(...T.map(t => t.length));
      for (let i = 0; i < n; i++) {
        const r = T.map(t => t[i]).filter(Boolean);
        const h = Math.max(...r.map(x => x.offsetHeight));
        r.forEach(x => {
          x.style.height = h + 'px';
        });
        if (
          r.length === L.length &&
          L.every(o => S(o).vals[r[0].k]) &&
          new Set(L.map(o => S(o).vals[r[0].k])).size > 1
        )
          r.forEach(x => x.querySelector('.v').classList.add('d'));
      }
      L.forEach(o => {
        S(o).sigD = '';
        dress(o);
      });
      const H = Math.max(...L.map(o => S(o).hh));
      L.forEach((o, i) => {
        const s = S(o);
        s.sigD = '';
        dress(o, H);
        if (i) {
          const q = S(L[i - 1]);
          s.x = q.x + q.w - 1;
          s.y = S(a).y;
        }
        seatAt(o);
      });
    }
  }
  function together(a, b) {
    // the same rows in both
    S(b).beside = a;
    const L = chain(lead(a));
    const ops = [];
    for (const o of L)
      for (const r of [...o.results].reverse())
        if (!r.other && r.args.raw === undefined && !ops.some(q => q.op === r.op && q.args.n === r.args.n))
          ops.push(r);
    if (L.some(o => S(o).pic)) {
      const p = L.map(o => S(o).pic).find(Boolean);
      L.forEach(o => {
        if (pictures(o).some(v => v.key === p)) S(o).pic = p;
      });
    }
    for (const o of L) {
      for (const q of ops)
        if (!o.results.some(r => r.op === q.op && !r.other)) {
          const x = C.options(o).find(x => x.op === q.op);
          if (x && !x.why) C.run(o, x.op, { ...q.args, quiet: true });
        }
      o.results = [...ops]
        .reverse()
        .map(q => o.results.find(r => r.op === q.op && !r.other))
        .filter(Boolean)
        .concat(o.results.filter(r => !ops.some(q => q.op === r.op) || r.other));
    }
    sync();
  }

  // ---------- making room ----------
  // pushes overlapping bubbles apart. The object fix stays
  function relax(fix, quiet) {
    const U = all()
      .filter(o => S(o).put && !S(o).beside && !isArrow(o))
      .map(o => {
        const L = chain(o);
        return {
          L,
          m: isMap(o),
          x: S(o).x,
          y: S(o).y,
          w: L.reduce((t, q) => t + S(q).w, 0),
          h: Math.max(...L.map(q => S(q).hh)),
          f: fix && L.includes(lead(fix))
        };
      });
    const at = new Map(U.flatMap(u => u.L.map(o => [o, u])));
    const g = 18;
    const room = linkRoom(at);
    const lines = all()
      .filter(isArrow)
      .map(f => [f, ...ends(f).map(e => at.get(e))])
      .filter(([, a, b]) => a && b && a !== b);
    for (let t = 0; t < 220; t++) {
      let hit = 0;
      for (let i = 0; i < U.length; i++)
        for (let j = 0; j < i; j++) {
          const a = U[i];
          const b = U[j];
          const r = room.get(a.L[0].v + ' ' + b.L[0].v);
          const flat = r && Math.abs(a.x + a.w / 2 - b.x - b.w / 2) > Math.abs(a.y + a.h / 2 - b.y - b.h / 2);
          const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + (flat ? r[0] : g);
          const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + (r && !flat ? r[1] : g);
          if (ox <= 0.5 || oy <= 0.5) continue;
          hit = 1;
          let X = r ? flat : ox < oy;
          const mp = a.m ? a : b.m ? b : null;
          const ot = mp === a ? b : a;
          if (mp && !mp.f && !ot.m) {
            const [p, q] = ends(mp.L[0]).map(e => at.get(e));
            if (p && q && p !== q && (ot === p || ot === q))
              X = Math.abs(p.x + p.w / 2 - q.x - q.w / 2) > Math.abs(p.y + p.h / 2 - q.y - q.h / 2);
          }
          const s = X ? (a.x + a.w / 2 < b.x + b.w / 2 ? -1 : 1) : a.y + a.h / 2 < b.y + b.h / 2 ? -1 : 1;
          const d = (X ? ox : oy) * s;
          const k = X ? 'x' : 'y';
          const ka = a.f ? 0 : b.f ? 1 : a.m && !b.m ? 0.35 : b.m && !a.m ? 0.65 : 0.5;
          a[k] += d * ka;
          b[k] -= d * (1 - ka);
        }
      // what does not belong to a diagram moves off its arrows
      for (const [f, a, b] of lines) {
        const A = [a.x + a.w / 2, a.y + a.h / 2];
        const d = [b.x + b.w / 2 - A[0], b.y + b.h / 2 - A[1]];
        const l = Math.hypot(...d) || 1;
        const n = [-d[1] / l, d[0] / l];
        for (const c of U) {
          if (c === a || c === b || inDiagram(c.L[0])) continue;
          const v = [c.x + c.w / 2 - A[0], c.y + c.h / 2 - A[1]];
          const along = (v[0] * d[0] + v[1] * d[1]) / l;
          const reach = (Math.abs(d[0]) * c.w + Math.abs(d[1]) * c.h) / l / 2;
          if (along < -reach || along > l + reach) continue;
          const off = v[0] * n[0] + v[1] * n[1];
          const need = (Math.abs(n[0]) * (c.w + S(f).w) + Math.abs(n[1]) * (c.h + S(f).hh)) / 2 + 24;
          if (Math.abs(off) >= need - 0.5) continue;
          hit = 1;
          const t = (need - Math.abs(off)) * (off > 0 ? 1 : -1);
          c.x += t * n[0];
          c.y += t * n[1];
        }
      }
      if (!hit) break;
    }
    const M = [];
    for (const u of U) {
      const s = S(u.L[0]);
      const dx = u.x - s.x;
      const dy = u.y - s.y;
      if (Math.abs(dx) + Math.abs(dy) > 0.5)
        u.L.forEach(o => {
          S(o).x += dx;
          S(o).y += dy;
          M.push(o);
        });
    }
    glide(M, quiet);
  }

  // moves bubbles to their new places with an animation
  function glide(L) {
    L.forEach(o => {
      S(o).el.classList.add('glide');
      seatAt(o);
    });
    wires();
    setTimeout(() => L.forEach(o => S(o) && S(o).el.classList.remove('glide')), 430);
  }

  // ---------- hands ----------
  const off = () => stage.getBoundingClientRect();
  const pt = e => {
    const r = off();
    return [(e.clientX - r.left - view.x) / view.k, (e.clientY - r.top - view.y) / view.k];
  };

  // follows the pointer until it is released
  function track(e, move, up) {
    const u = v => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', u);
      removeEventListener('pointercancel', u);
      up(v);
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', u);
    addEventListener('pointercancel', u);
  }
  // what can be made from two objects
  function combos(a, b) {
    if (!a.data || !b.data || a.error || b.error) return [];
    const out = [];
    const add = (o, p, back) => {
      for (const g of KINDS[o.kind].groups)
        if (g.other && (!g.when || g.when(o)) && C.partners(o, g).includes(p))
          for (const op of g.ops) {
            const why = C.missing(o, op, g, p);
            if (why === null) continue;
            const nm = op.alias ? op.alias(o) : nameTex(o.name);
            const t = op.tex
              ? C.call(op.tex, o)
                  .replace(/\\,\?$/, '')
                  .replace(/\$/g, () => nm)
                  .replace(/#/g, () => nameTex(p.name))
                  .replace(/%/g, () => (o.ring ? nameTex(o.ring.name) : ''))
              : '';
            const label = t && !/\\cong$/.test(t) ? t : '';
            if (
              out.some(
                x =>
                  (label && x.label === label) ||
                  (back &&
                    x.op === op &&
                    (/^(Sum|Intersection|Equal|Union|GCD|Direct sum|Tensor product|Direct product|Join|Commutator|Resultant|Common multiple|GCD as|Euclid|Pullback|Pushout|Equalizer|Is it iso|Intersection degree|Contained in it and)/.test(
                      C.call(op.label, o)
                    ) ||
                      (C.call(op.label, o) === 'Product' && o.kind !== 'matrix')))
              )
            )
              continue;
            out.push({ o, p, g, op, why, label, text: C.rowName(C.call(op.label, o)) });
          }
    };
    add(a, b);
    add(b, a, true);
    return out;
  }
  let picking = null,
    pickNote = '';

  // the formula of an option, with sq in place of the second object
  const texOf = (o, op, sq) =>
    op.tex
      ? C.call(op.tex, o)
          .replace(/\\,\?$/, '')
          .replace(/\$/g, () => (op.alias ? op.alias(o) : nameTex(o.name)))
          .replace(/#/g, () => sq)
          .replace(/@/g, 'n')
          .replace(/%/g, () => (o.ring ? nameTex(o.ring.name) : ''))
      : '';

  // waits for a click on the second object of an option
  function pick(o, g, op, n) {
    close();
    pickNote = '';
    picking = { o, g, op, n };
    world.classList.add('picking');
    for (const q of all()) S(q).el.classList.toggle('dim', !C.partners(o, g).includes(q));
    drawFoot();
  }
  const unpick = () => {
    if (!picking) return;
    picking = null;
    world.classList.remove('picking');
    for (const q of all()) S(q).el.classList.remove('dim');
    drawFoot();
  };

  // that click
  function picked(q) {
    const { o, g, op, n } = picking;
    if (!C.partners(o, g).includes(q)) {
      pickNote =
        q === o && !g.other.self
          ? 'Choose another object.'
          : o.ring && q.ring && q.ring !== o.ring && q.kind === g.other.kinds[0]
            ? `\\(${nameTex(q.name)}\\) is over \\(${nameTex(q.ring.name)}\\), but \\(${nameTex(o.name)}\\) is over \\(${nameTex(o.ring.name)}\\).`
            : `\\(${nameTex(q.name)}\\) does not fit here.`;
      return drawFoot();
    }
    const why = C.missing(o, op, g, q);
    unpick();
    if (why) return tell(why);
    combine({ o, p: q, g, op }, n);
  }

  // runs an option on two objects
  async function combine(x, n) {
    const a = { other: x.p, ...(n !== undefined ? { n } : {}) };
    if (x.op.make) {
      await guard(() => x.op.make(x.o, C.add, C.askM2, a));
      return;
    }
    const r = C.run(x.o, x.op, a);
    await r.ready;
    if (
      r.data &&
      !r.op.show &&
      !['list', 'rows', 'bool', 'groups'].includes(r.data.t) &&
      C.keepKind(x.o, r, r.data)
    ) {
      x.o.results = x.o.results.filter(q => q !== r);
      await C.keep(x.o, r, r.data);
    } else {
      C.sel = x.o;
      sync();
    }
  }
  const cache = new Map();
  const can = (a, b) => {
    const k = a.v + '|' + b.v;
    if (!cache.has(k)) cache.set(k, combos(a, b).length > 0);
    return cache.get(k);
  };

  // what is under the point (x, y): an object, or the free place beside one
  function spot(o, [x, y]) {
    const L = all().filter(q => q !== o && !chain(o).includes(q));
    const into = (q, m = 0) => {
      const s = S(q);
      return x > s.x - m && x < s.x + s.w + m && y > s.y - m && y < s.y + s.hh + m;
    };
    const near = L.find(q => {
      const s = S(q);
      return (
        !inDiagram(q) &&
        q.kind === o.kind &&
        !isMap(o) &&
        !all().some(z => S(z).beside === q && z !== o) &&
        x >= s.x + s.w - 14 &&
        x < s.x + s.w + 110 &&
        y > s.y - 40 &&
        y < s.y + s.hh
      );
    });
    if (near) return { near };
    const over = L.find(q => into(q, isArrow(q) ? 12 : 0));
    return over ? { over } : {};
  }

  // dragging a bubble, dropping it on another one, or a simple click
  function carry(e, o, tapped) {
    if (e.target.closest('input, textarea') || e.button) return;
    e.stopPropagation();
    e.preventDefault();
    if (picking) return picked(o);
    if (document.activeElement) document.activeElement.blur();
    close();
    // the first click on an arrow only opens its card
    const shut = isArrow(o) && C.sel !== o;
    if (!shut) C.sel = o;
    else if (C.sel && isArrow(C.sel)) C.sel = null;
    marks();
    cache.clear();
    const s = S(o);
    const p = pt(e);
    const x0 = s.x;
    const y0 = s.y;
    const b0 = s.beside;
    const bend0 = s.bend || [0, 0];
    const T = chain(o)
      .slice(1)
      .map(q => [q, S(q).x - s.x]);
    let on = false;
    track(
      e,
      v => {
        const q = pt(v);
        if (!on && Math.hypot(v.clientX - e.clientX, v.clientY - e.clientY) < 5) return;
        if (!on) {
          on = true;
          s.el.classList.add('up');
          if (s.beside) {
            s.beside = null;
            pairs();
          }
        }
        if (isArrow(o)) bendTo(o, bend0, q[0] - p[0], q[1] - p[1]);
        else {
          s.x = x0 + q[0] - p[0];
          s.y = y0 + q[1] - p[1];
          seatAt(o);
        }
        for (const [m, d] of T) {
          S(m).x = s.x + d;
          S(m).y = s.y;
          seatAt(m);
        }
        wires();
        const t = spot(o, q);
        const h = t.near || (t.over && can(t.over, o) && t.over);
        for (const m of all()) S(m).el.classList.toggle('dim', !!h && m !== h && m !== o);
      },
      v => {
        for (const m of all()) S(m).el.classList.remove('dim');
        s.el.classList.remove('up');
        if (!on && shut) {
          C.sel = o;
          marks();
          setTimeout(() => C.sel === o && reveal(o), 60);
          return;
        }
        if (!on) {
          if (tapped) tapped();
          return;
        }
        const t = spot(o, pt(v));
        if (t.near && !T.length) {
          together(t.near, o);
          return;
        }
        if (t.over) {
          const K = combos(t.over, o);
          if (K.length) {
            s.x = x0;
            s.y = y0;
            s.beside = b0;
            s.bend = bend0;
            T.forEach(([m, d]) => {
              S(m).x = s.x + d;
              S(m).y = s.y;
            });
            glide([o, ...T.map(t => t[0])]);
            pairs();
            withMenu(t.over, o, K);
            return;
          }
        }
        pairs();
        relax(o);
      }
    );
  }

  // dragging an answer out of a table
  function pull(e, kind, act, w) {
    if (e.button) return;
    e.stopPropagation();
    e.preventDefault();
    close();
    let g = null;
    track(
      e,
      v => {
        if (!g && Math.hypot(v.clientX - e.clientX, v.clientY - e.clientY) < 6) return;
        if (!g) {
          g = w.cloneNode(true);
          g.classList.add('dragged');
          stage.parentNode.append(g);
        }
        g.style.left = v.clientX - 14 + 'px';
        g.style.top = v.clientY - 16 + 'px';
      },
      v => {
        if (g) {
          g.remove();
          const [x, y] = pt(v);
          next = { kind, x: x - 70, y: y - 30 };
        }
        guard(async () => {
          const n = C.objs.length;
          const x = await act();
          if (g && x && S(x) && S(x).put && C.objs.length === n) {
            S(x).x = pt(v)[0] - 70;
            S(x).y = pt(v)[1] - 30;
            next = null;
            pairs();
            relax(x);
          }
        });
      }
    );
  }

  // ---------- menus ----------
  const close = () => {
    document.querySelectorAll('#plane .menu').forEach(m => m.remove());
  };

  // a message at the bottom that goes away by itself
  const tell = m => {
    note = m;
    drawFoot();
    clearTimeout(tell.t);
    tell.t = setTimeout(() => {
      if (note === m) {
        note = null;
        drawFoot();
      }
    }, 9000);
  };
  function pop(items, x, y, by) {
    // by: the bubble that the menu belongs to, or null for a menu under the bar
    close();
    const m = el('div', { className: 'menu' }, ...items);
    m.onpointerdown = e => e.stopPropagation();
    m.onwheel = e => e.stopPropagation();
    m.onkeydown = e => {
      if (e.key === 'Escape') close();
    };
    stage.parentNode.append(m);
    C.typeset(m);
    const fit = () => {
      if (!m.isConnected) return;
      const low = off().top + 6;
      const w = m.offsetWidth;
      m.style.maxHeight = 'none';
      const top =
        by === null ? y : Math.max(low, Math.min(y, innerHeight - Math.min(m.scrollHeight, 380) - 10));
      m.style.top = top + 'px';
      m.style.maxHeight = Math.max(120, innerHeight - top - 10) + 'px';
      m.style.left =
        Math.max(
          8,
          x + w > innerWidth - 8 && by && by.left - w - 10 > 8
            ? by.left - w - 10
            : Math.min(x, innerWidth - w - 8)
        ) + 'px';
    };
    fit();
    C.idle().then(fit);
    return m;
  }
  const it = (left, f, ...more) => {
    const b = el('button', { className: 'i' }, ...[].concat(left), ...more);
    b.onclick = f;
    return b;
  };
  const head = t => el('div', { className: 'hd', textContent: t });

  // a gray option that shows its reason
  const soft = (b, why, m) => {
    b.classList.add('no');
    b.onclick = () => {
      const n = b.nextSibling;
      if (n && n.classList && n.classList.contains('wy')) return n.remove();
      const w = el('div', { className: 'wy' }, ...rich(why));
      b.after(w);
      C.typeset(w);
    };
    b.title = plain(why).replace(/\\[()]/g, '');
    return b;
  };

  // the + menu: pictures, rows, new objects and options with another object
  function addMenu(o, keep, keepText = '') {
    const s = S(o);
    const r = s.plus.getBoundingClientRect();
    const box = s.el.getBoundingClientRect();
    const T = o.data && !o.error ? C.options(o) : [];
    const K = KINDS[o.kind];
    const find = el('input', {
      className: 'fd',
      placeholder: 'Find',
      ariaLabel: 'Find',
      value: keepText,
      spellcheck: false
    });
    const msg = el('div', { className: 'err small ms' });
    const body = el('div');
    const again = () => {
      const m = document.querySelector('#plane .menu');
      const t = m ? m.scrollTop : 0;
      update();
      if (!S(o)) return;
      addMenu(o, at, find.value);
      const q = document.querySelector('#plane .menu');
      if (q) q.scrollTop = t;
    };
    const V = pictures(o);
    const at = keep || { x: box.right + 12, y: Math.max(r.top - 8, box.top), left: box.left };
    const link = (x, t) => {
      const on = o.results.some(r => r.op === x.op && !r.other);
      const ask = x.g.input || C.asksNumber(o, x.op, x.g);
      const k = x.op.open
        ? x.op.open.kind
        : x.op.as ||
          { matrix: 'matrix', ring: 'ring', ideal: 'ideal', module: 'module' }[
            (/(matrix|ring|ideal|module)/i.exec(C.call(x.op.label, o)) || [''])[0].toLowerCase()
          ];
      const news = x.op.make || x.op.open;
      const b = it(
        [
          el('span', { className: 'ck', textContent: !news && on && !ask ? '✓' : '' }),
          el('span', {}, t || x.label),
          ask
            ? el(
                'span',
                { className: 'r2' },
                C.asksNumber(o, x.op, x.g) && !x.g.input && x.op.tex ? math(texOf(o, x.op, '')) : '…'
              )
            : ''
        ],
        () => {
          if (ask) {
            const I = C.inputs(o, x.g, [x], null);
            const w = el(
              'div',
              { className: 'ask' },
              el('span', {}, t || x.label),
              ...I.box,
              el('button', { textContent: 'add', className: 'go' })
            );
            b.replaceWith(w);
            C.typeset(w);
            const go = () => {
              try {
                const a = I.args(x);
                if (x.op.make) {
                  close();
                  guard(() => C.go(o, x, a));
                  return;
                }
                C.run(o, x.op, a);
                again();
              } catch (e) {
                if (!(e instanceof Bad || e instanceof Groups.GroupError)) throw e;
                msg.replaceChildren(...rich(e.message));
                C.typeset(msg);
              }
            };
            w.lastChild.onclick = go;
            w.querySelectorAll('input').forEach(i => {
              i.onkeydown = e => {
                if (e.key === 'Enter') go();
              };
            });
            w.querySelector('input').focus();
            return;
          }
          if (news) {
            close();
            if (x.op.open && TYPED[x.op.open.kind] && !x.op.open.way) return create(x.op.open.kind, o);
            return guard(() => C.go(o, x));
          }
          if (on) o.results = o.results.filter(r => r.op !== x.op || r.other);
          else C.run(o, x.op, { quiet: true });
          again();
        }
      );
      if (news && k && FAM[k]) {
        b.append(el('span', { className: 'r2' }, icon(k, k === 'ideal' ? 'sub' : 'whole')));
        b.lastChild.style.color = ok(0.55, 0.13, s.h);
      }
      return x.why ? soft(b, x.why, () => msg) : b;
    };
    const fill = () => {
      const q = find.value.trim().toLowerCase();
      const has = x => !q || (x.label || x).toLowerCase().includes(q);
      const L = T.filter(x => !x.g.other);
      const news = L.filter(x => x.op.make || x.op.open);
      const rows = L.filter(x => !news.includes(x));
      const top = (K.top || [])
        .map(l => rows.find(x => x.label === l))
        .filter(x => x && !x.g.input && !C.asksNumber(o, x.op, x.g));
      const rest = rows.filter(x => !top.includes(x));
      const out = [];
      msg.textContent = '';
      if (V.some(v => has(v)))
        out.push(
          head('Pictures'),
          ...V.filter(has).map(v =>
            it([el('span', { className: 'ck', textContent: s.pic === v.key ? '✓' : '' }), v.label], () => {
              s.chose = true;
              s.pic = s.pic === v.key ? null : v.key;
              again();
            })
          )
        );
      if (top.some(has)) out.push(head('Data'), ...top.filter(has).map(x => link(x)));
      for (const t of new Set(rest.map(x => x.g.title))) {
        const R = rest.filter(x => x.g.title === t && has(x));
        if (R.length) out.push(head(t === 'Compute' ? 'More' : t), ...R.map(x => link(x)));
      }
      if (news.some(has))
        out.push(head('New'), ...news.filter(has).map(x => link(x, x.label.replace(/^New /, ''))));
      const W = K.groups
        .filter(g => g.other && o.data && !o.error && (!g.when || g.when(o)))
        .flatMap(g =>
          g.ops.map(op => ({ g, op, why: C.missing(o, op, g), label: C.rowName(C.call(op.label, o)) }))
        )
        .filter(x => x.why !== null && has(x));
      if (W.length) out.push(head('With another'), ...W.map(x => withRow(o, x, msg)));
      if (!out.length) out.push(el('div', { className: 'hd', textContent: 'Nothing found' }));
      body.replaceChildren(...out);
      C.typeset(body);
    };
    find.oninput = fill;
    fill();
    const del = el('button', { className: 'dl', textContent: 'Delete ' + o.name, onclick: () => kill([o]) });
    pop([el('div', { className: 'mt' }, find, del), msg, body], at.x, at.y, at);
    if (keepText) find.focus();
  }
  function withRow(o, x, msg) {
    // an option that needs a second object: we click it next
    const t = texOf(o, x.op, '\\square');
    const num = C.asksNumber(o, x.op, x.g);
    const b = it(
      [
        el('span', { className: 'ck' }),
        t ? math(t) : x.label,
        el('span', { className: 'r2', textContent: t ? x.label : x.g.title })
      ],
      () => {
        if (!num) return pick(o, x.g, x.op);
        const i = el('input', { value: x.g.num || '1', size: 2, ariaLabel: 'n' });
        const w = el(
          'div',
          { className: 'ask' },
          math(t || x.label),
          math('n ='),
          i,
          el('button', { className: 'go', textContent: 'next' })
        );
        const go = () =>
          /^\d{1,4}$/.test(i.value.trim())
            ? pick(o, x.g, x.op, i.value.trim())
            : (msg.textContent = 'Enter a whole number.');
        b.replaceWith(w);
        C.typeset(w);
        w.lastChild.onclick = go;
        i.onkeydown = e => {
          if (e.key === 'Enter') go();
        };
        i.focus();
        i.select();
      }
    );
    return x.why ? soft(b, x.why, () => msg) : b;
  }

  // what can be made from two objects, after one is dropped on the other
  function withMenu(a, b, L) {
    const s = S(a);
    const r = s.el.getBoundingClientRect();
    const msg = el('div', { className: 'err small ms' });
    const num = L.some(x => C.asksNumber(x.o, x.op, x.g));
    const n = el('input', {
      value: (L.find(x => x.g.num) || { g: {} }).g.num || '1',
      size: 2,
      ariaLabel: 'n'
    });
    pop(
      [
        msg,
        num ? el('div', { className: 'ask' }, math('n ='), n) : '',
        ...L.map(x => {
          const q = C.asksNumber(x.o, x.op, x.g);
          const t = x.label ? math(x.label.replace(/@/g, 'n')) : x.text;
          const b = it(
            [
              t,
              (x.label && !/\\otimes|\\oplus|\\times|\\cap|\\cup|\+|Hom|Ext|Tor|\^|\(/.test(x.label)) ||
              !x.label
                ? el('span', { className: 'r2', textContent: x.label ? x.text : '' })
                : ''
            ],
            () => {
              if (q && !/^\d{1,4}$/.test(n.value.trim())) {
                msg.textContent = 'Enter a whole number.';
                return;
              }
              close();
              combine(x, q ? n.value.trim() : undefined);
            }
          );
          return x.why ? soft(b, x.why, () => msg) : b;
        })
      ],
      r.right + 10,
      r.top + 10
    );
  }

  // a ring to put a new object in
  function ringFor(kind) {
    const good = R =>
      R &&
      R.data &&
      !R.error &&
      (usableRing(R) || (kind === 'ideal' && R.local)) &&
      (kind !== 'variety' || isPoly(R)) &&
      (kind !== 'polynomial' || R.vars.length);
    const L = C.objs.filter(x => x.kind === 'ring');
    const s = C.sel && (C.sel.kind === 'ring' ? C.sel : C.sel.ring);
    if (kind === 'matrix' && s && (s.kind === 'field' || usableRing(s))) return s;
    return s && s.kind === 'ring' && good(s)
      ? s
      : [...L].reverse().find(good) ||
          (kind === 'matrix' && C.objs.find(x => x.kind === 'field')) ||
          C.register(C.create('ring', null, (kind === 'matrix' ? auto.Z : auto.Qxy).make()), true);
  }
  const SORTS = {
    variety: [
      ['Affine variety', null],
      ['Projective variety', 'P'],
      ['Parametrized variety', '(t^2 - 1, t^3 - t)'],
      ['Projective space', 'P^2']
    ],
    ring: [
      ['Ring', null],
      ['Power series ring', 'ℚ[[x, y]]']
    ]
  };

  // a new object with a first definition that is edited right away
  function create(kind, R, sort) {
    close();
    note = null;
    const T = TYPED[kind];
    if (!T) return C.openForm(kind);
    guard(() => {
      let ring = T.ring ? R || ringFor(kind) : null,
        pr = false;
      if (sort === 'P') {
        pr = true;
        if (ring.vars.length !== 3)
          ring =
            C.objs.find(x => x.kind === 'ring' && isPoly(x) && x.vars.length === 3) ||
            C.register(C.create('ring', null, auto.Qxyz.make()), true);
        const v = ring.vars.map(x => x.replace('_', ''));
        sort = `${v[1]}^2 ${v[2]} = ${v[0]}^3 + ${v[0]}^2 ${v[2]}`;
      }
      const t = sort || T.start(ring);
      const d = T.read(t, { ring, proj: pr });
      const o = C.register(C.create(kind, null, d), true);
      o.typed = t;
      C.sel = o;
      Plane.editNext = o;
    });
  }

  // the form in a floating box
  function formBox() {
    const b = el('div', { className: 'menu form' });
    b.onpointerdown = e => e.stopPropagation();
    b.onwheel = e => e.stopPropagation();
    close();
    Plane.box = b;
    const f = C.form;
    const a = document.activeElement && document.activeElement.id;
    stage.parentNode.append(b);
    C.drawForm(b);
    C.typeset(b);
    b.onkeydown = e => {
      if (e.key === 'Escape') {
        C.form = null;
        C.draw();
      }
    };
    const r =
      f.edit && S(f.edit)
        ? S(f.edit).el.getBoundingClientRect()
        : { right: innerWidth / 2 - 200, top: off().top + 70 };
    b.style.left = Math.max(8, Math.min(r.right + 12, innerWidth - 480)) + 'px';
    b.style.top = Math.max(off().top + 50, Math.min(r.top, innerHeight - b.offsetHeight - 10)) + 'px';
    const i = a && a.startsWith('f-') && document.getElementById(a);
    if (i) i.focus();
  }

  // the bar at the top
  function menuBar() {
    const L = AREAS.map(a => {
      const b = el('button', {
        textContent:
          a.label === 'Linear algebra and modules'
            ? 'Modules'
            : a.label === 'Rings and fields'
              ? 'Rings'
              : a.label
      });
      b.onclick = () => {
        const r = b.getBoundingClientRect();
        pop(
          a.kinds.flatMap(k =>
            (SORTS[k] || [[KINDS[k].label, null]]).map(([t, sort]) => {
              const i = it([icon(k, k === 'ideal' ? 'sub' : 'whole'), t], () => create(k, null, sort));
              i.firstChild.style.color = '#007A86';
              return i;
            })
          ),
          r.left,
          r.bottom + 4,
          null
        );
      };
      return b;
    });
    const ex = el('button', { textContent: 'Examples' });
    ex.onclick = () => {
      const r = ex.getBoundingClientRect();
      pop(
        EXAMPLES.map(x =>
          it([x.label], () => {
            close();
            C.example(x);
          })
        ),
        r.left,
        r.bottom + 4,
        null
      );
    };
    bar.replaceChildren(
      el('span', { className: 'soft', textContent: 'New:' }),
      ...L,
      ex,
      el('span', { className: 'r' }),
      ...[
        [
          'Delete all',
          () => {
            if (C.objs.length) kill([...C.objs]);
          }
        ],
        ['Tidy', tidy],
        ['Fit', () => fit(true)],
        ['−', () => zoom(0.8), 'Zoom out'],
        ['+', () => zoom(1.25), 'Zoom in'],
        ['Table', () => Plane.turn(false)]
      ].map(([t, f, l]) => {
        const b = el('button', { textContent: t, onclick: f });
        if (l) b.setAttribute('aria-label', l);
        return b;
      })
    );
  }
  // an empty plane shows the shapes
  let first = null;

  // the shapes on an empty plane
  function starts() {
    const e = !C.objs.length && !C.form;
    if (e === !!first) return;
    if (!e) {
      first.remove();
      first = null;
      return;
    }
    first = el(
      'div',
      { className: 'first' },
      ...AREAS.map(a =>
        el(
          'div',
          { className: 'fr' },
          ...a.kinds.map((k, i) => {
            const h = HUES[(AREAS.indexOf(a) * 2 + i * 3) % 8] + i * 9;
            const b = el(
              'button',
              { className: 'fs' },
              icon(k, k === 'ideal' ? 'sub' : 'whole'),
              el('span', { textContent: KINDS[k].label })
            );
            b.style.color = ok(0.5, 0.13, h);
            b.onclick = () => create(k);
            b.onpointerdown = e => e.stopPropagation();
            return b;
          })
        )
      ),
      el(
        'div',
        { className: 'fe' },
        ...EXAMPLES.map(x => {
          const b = el('button', { textContent: x.label, onclick: () => C.example(x) });
          b.onpointerdown = e => e.stopPropagation();
          return b;
        })
      )
    );
    stage.append(first);
  }

  // the line at the bottom: a message, Undo, or what to click next
  function drawFoot() {
    const u = C.undo;
    if (picking) {
      const { o, g, op } = picking;
      const k = g.other.kinds.find(k => k === o.kind) || g.other.kinds[0];
      const none = !C.partners(o, g).length;
      const mk =
        !/ of | the | from | to |around/.test(g.title) || g.title === 'diagram around'
          ? el('button', {
              textContent: 'New ' + KINDS[k].label.toLowerCase(),
              onclick: () => {
                unpick();
                create(k, o.ring);
              }
            })
          : '';
      foot.replaceChildren(
        el(
          'span',
          {},
          math(texOf(o, op, '\\square') || nameTex(o.name)),
          none ? `  needs ${/^[aeiou]/.test(g.title) ? 'an' : 'a'} ${g.title}. ` : `  Click the ${g.title}. `
        ),
        pickNote ? el('span', { className: 'err' }, pickNote + ' ') : '',
        mk,
        el('button', { textContent: 'Cancel', onclick: unpick })
      );
      C.typeset(foot);
      return;
    }
    foot.replaceChildren(
      note
        ? el('span', { className: 'err' }, note)
        : u
          ? el(
              'span',
              { className: 'soft' },
              `Deleted ${u.D.length > 4 ? u.D.length + ' objects' : u.D.map(o => o.name).join(', ')}. `
            )
          : '',
      u && !note ? el('button', { textContent: 'Undo', onclick: () => C.back() }) : ''
    );
    C.typeset(foot);
    const c = document.getElementById('code');
    if (!c.hidden) c.value = C.script();
  }

  // ---------- the plane ----------
  function cam() {
    world.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.k})`;
    world.style.setProperty('--k', view.k);
    world.classList.toggle('far', view.k < 0.42);
  }

  // zooms by the factor f around the point (x, y)
  function zoom(f, x = stage.clientWidth / 2, y = stage.clientHeight / 2) {
    const k = Math.min(2.2, Math.max(0.12, view.k * f));
    view.x = x - ((x - view.x) * k) / view.k;
    view.y = y - ((y - view.y) * k) / view.k;
    view.k = k;
    cam();
    close();
  }

  // moves the view with an animation
  const slowly = f => {
    world.style.transition = 'transform .45s';
    f();
    cam();
    setTimeout(() => {
      world.style.transition = '';
    }, 470);
  };

  // shows all objects
  function fit(anim) {
    const L = all();
    if (!L.length) return;
    const R = L.map(o => S(o));
    const a = Math.min(...R.map(r => r.x));
    const b = Math.min(...R.map(r => r.y));
    const c = Math.max(...R.map(r => r.x + r.w));
    const d = Math.max(...R.map(r => r.y + r.hh));
    const W = stage.clientWidth;
    const H = stage.clientHeight;
    const k = Math.min(1.1, (W - 50) / (c - a), (H - 60) / (d - b));
    const f = () => {
      view = { k, x: (W - (c - a) * k) / 2 - a * k, y: 16 + (H - 52 - (d - b) * k) / 2 - b * k };
    };
    if (anim) slowly(f);
    else {
      f();
      cam();
    }
  }

  // centers the view on o with scale k
  function goTo(o, k) {
    const s = S(o);
    const W = stage.clientWidth;
    const H = stage.clientHeight;
    slowly(() => {
      view.k = k;
      view.x = W / 2 - (s.x + s.w / 2) * k;
      view.y = Math.max(14, H / 2 - (s.hh * k) / 2) - s.y * k;
    });
  }

  // moves the view just enough to show the whole bubble of o
  function reveal(o) {
    const s = S(o);
    if (!s) return;
    const step = (a, l, size) => Math.max(14 - a, Math.min(0, size - 40 - a - l));
    const dx = step(s.x * view.k + view.x, s.w * view.k, stage.clientWidth);
    const dy = step(s.y * view.k + view.y, s.hh * view.k, stage.clientHeight);
    if (dx || dy)
      slowly(() => {
        view.x += dx;
        view.y += dy;
      });
  }

  // moves the view only when the objects of L are not visible
  function see(L) {
    L = L.filter(o => o && S(o));
    if (!L.length) return;
    const W = stage.clientWidth;
    const H = stage.clientHeight;
    const out = L.some(o => {
      const s = S(o);
      const x = s.x * view.k + view.x;
      const y = s.y * view.k + view.y;
      return x < 4 || y < 4 || x + s.w * view.k > W - 4 || y + s.hh * view.k > H - 30;
    });
    if (L.length === 1 && (Plane.editNext === L[0] || out)) {
      const R = all().map(o => S(o));
      const k = Math.min(
        (W - 50) / (Math.max(...R.map(r => r.x + r.w)) - Math.min(...R.map(r => r.x))),
        (H - 100) / (Math.max(...R.map(r => r.y + r.hh)) - Math.min(...R.map(r => r.y)))
      );
      if (W < 700 || k < 0.62) {
        if (out || view.k < 0.62) goTo(L[0], Math.max(0.85, view.k));
        return;
      }
    }
    if (out) fit(true);
  }
  function show(o) {
    C.sel = o;
    note = null;
    marks();
    if (S(o) && S(o).put) see([o]);
    sync(true);
  }

  // puts objects that belong together next to each other
  function tidy() {
    const L = all().filter(o => !S(o).beside);
    const maps = L.filter(isMap);
    const linked = new Set(maps.flatMap(m => window.diagramOf(m)));
    const base = L.filter(o => !linked.has(o));
    const par = o =>
      parents(o)
        .map(lead)
        .find(p => base.includes(p) && p !== o);
    const kids = o => base.filter(x => par(x) === o);
    const W = o => chain(o).reduce((t, q) => t + S(q).w, 0);
    const H = o => Math.max(...chain(o).map(q => S(q).hh));
    const seen = new Set();
    const span = o =>
      Math.max(
        W(o),
        kids(o).reduce((t, x) => t + span(x) + 34, -34)
      );
    const lay = (o, x, y) => {
      if (seen.has(o)) return;
      seen.add(o);
      const s = span(o);
      S(o).x = x + (s - W(o)) / 2;
      S(o).y = y;
      let u = x + Math.max(0, (s - kids(o).reduce((t, q) => t + span(q) + 34, -34)) / 2);
      for (const q of kids(o)) {
        lay(q, u, y + H(o) + 44);
        u += span(q) + 34;
      }
    };
    const tall = o => H(o) + Math.max(0, ...kids(o).map(q => tall(q) + 44));
    const roots = base.filter(o => !par(o));
    const area = roots.reduce((t, o) => t + (span(o) + 60) * (tall(o) + 60), 0);
    const wide = Math.max(
      ...roots.map(span),
      Math.sqrt((area * stage.clientWidth) / stage.clientHeight) * 1.05
    );
    let x = 0,
      y0 = 0,
      row = 0,
      low = 0;
    for (const o of roots) {
      if (x && x + span(o) > wide) {
        x = 0;
        y0 += row + 60;
        row = 0;
      }
      lay(o, x, y0);
      x += span(o) + 60;
      row = Math.max(row, tall(o));
    }
    for (const o of seen) low = Math.max(low, S(o).y + H(o));
    if (linked.size) {
      const D = [...linked].filter(o => S(o));
      const a = Math.min(...D.map(o => S(o).x));
      const b = Math.min(...D.map(o => S(o).y));
      D.forEach(o => {
        S(o).x -= a;
        S(o).y += low + (low ? 70 : 0) - b;
      });
    }
    pairs();
    glide(all());
    relax();
    setTimeout(() => {
      fit(true);
      wires();
    }, 440);
  }
  const api = {
    track: (...a) => track(...a),
    get k() {
      return view.k;
    },
    ok,
    close: () => close(),
    pick: o => {
      C.sel = o;
      marks();
    }
  };

  // builds the page and connects mouse, touch and keyboard
  function begin() {
    C = window.Calc;
    ({ el, math, rich } = C);
    const app = document.getElementById('app');
    const root = el('div', { id: 'plane' });
    stage = el('div', { className: 'stage' });
    world = el('div', { className: 'world' });
    wiresSvg = svgNode('svg', { class: 'wires' });
    bar = el('div', { className: 'pbar' });
    foot = el('div', { className: 'pmsg' });
    foot.setAttribute('aria-live', 'polite');
    const low = el('div', { className: 'pfoot' }, foot);
    world.append(wiresSvg);
    stage.append(world);
    root.append(stage, bar, low);
    app.append(root);
    menuBar();
    const old = document.querySelector('#app .bar');
    const code = document.getElementById('code');
    const sw = el('button', { id: 'toplane', textContent: 'Plane', onclick: () => Plane.turn(true) });
    document.querySelector('.page-content h1').after(sw);
    const cb = el('button', {
      textContent: 'Code',
      onclick: () => {
        code.hidden = !code.hidden;
        drawFoot();
      }
    });
    Plane.turn = on => {
      Plane.on = on;
      try {
        localStorage.setItem('algebra-view', on ? 'plane' : 'table');
      } catch (e) {}
      document.body.classList.toggle('onplane', on);
      const st = document.getElementById('status');
      const b = document.getElementById('stop');
      if (on) {
        low.append(st, b, cb, code);
        for (const s of St.values()) s.sigP = s.sigB = s.sigT = '';
      } else {
        old.append(st, b);
        document.querySelector('#app .foot').append(code);
        code.hidden = true;
      }
      if (on) {
        measure();
        C.form = null;
        sync(true);
        requestAnimationFrame(() => requestAnimationFrame(() => fit()));
      } else {
        close();
        C.form = null;
        C.draw();
      }
    };
    const measure = () => {
      const n = document.getElementById('myTopnav');
      root.style.top = (n ? n.offsetHeight : 0) + 'px';
      stage.style.top = bar.offsetHeight + 'px';
    };
    addEventListener('resize', () => {
      if (Plane.on) {
        measure();
        wires();
      }
    });
    const fingers = new Map();
    stage.onpointerdown = e => {
      if (e.button) return;
      unpick();
      if (document.activeElement) document.activeElement.blur();
      close();
      C.sel = null;
      marks();
      if (note) {
        note = null;
        drawFoot();
      }
      if (C.form) {
        C.form = null;
        sync(true);
      }
      const r = off();
      fingers.set(e.pointerId, [e.clientX - r.left, e.clientY - r.top]);
      track(
        e,
        v => {
          const p = fingers.get(v.pointerId);
          if (!p) return;
          const q = [v.clientX - r.left, v.clientY - r.top];
          const o = [...fingers].find(([i]) => i !== v.pointerId);
          if (o) {
            const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
            zoom(d(q, o[1]) / d(p, o[1]), ...o[1]);
          } else {
            view.x += q[0] - p[0];
            view.y += q[1] - p[1];
            cam();
          }
          fingers.set(v.pointerId, q);
        },
        () => fingers.delete(e.pointerId)
      );
    };
    stage.addEventListener(
      'wheel',
      e => {
        e.preventDefault();
        const r = off();
        zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.003), e.clientX - r.left, e.clientY - r.top);
      },
      { passive: false }
    );
    addEventListener('keydown', e => {
      if (!Plane.on) return;
      if (e.key === 'Escape') {
        const m = document.querySelector('#plane .menu');
        const c = document.getElementById('code');
        if (C.form) {
          C.form = null;
          sync(true);
        } else if (m) close();
        else if (picking) unpick();
        else if (!c.hidden) {
          c.hidden = true;
          drawFoot();
        }
        return;
      }
      if (/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName)) return;
      if (e.key === 'Delete' && C.sel) {
        e.preventDefault();
        kill([C.sel]);
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && C.undo) {
        e.preventDefault();
        C.back();
      }
    });
    cam();
    let v = null;
    try {
      v = localStorage.getItem('algebra-view');
    } catch (e) {}
    if (v ? v === 'plane' : innerWidth > 900) Plane.turn(true);
  }
  Object.assign(Plane, {
    tell,
    state: S,
    combos,
    combine,
    create,
    edit,
    addMenu,
    together,
    pictures,
    tidy,
    fit
  });
})();
