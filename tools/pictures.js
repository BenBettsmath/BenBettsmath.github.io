// Pictures: a Hasse diagram (higher contains lower), and the primes of a ring in one or two variables drawn as points and curves.
const Pictures = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = (t, a, p, text) => {
    const e = document.createElementNS(NS, t);
    for (const k in a) e.setAttribute(k, a[k]);
    if (text !== undefined) e.textContent = text;
    if (p) p.append(e);
    return e;
  };
  const COLOR = ['#aab0b4', '#1295a3', '#7a3fa0', '#BA0C2F'];
  const color = d => COLOR[Math.min(d, 3)]; // by the dimension of the fiber

  // nodes: { el, lev } with el a DOM element. le(a, b): a is contained in b. lev is optional, 0 at the top.
  // Gives a div and place(), which positions everything once the formulas have their size.
  function hasse(nodes, le) {
    const lt = (a, b) => a !== b && le(a, b);
    const lev = new Map();
    const up = n => {
      if (!lev.has(n)) lev.set(n, n.lev ?? Math.max(-1, ...nodes.filter(m => lt(n, m)).map(up)) + 1);
      return lev.get(n);
    };
    nodes.forEach(up);
    const E = nodes.flatMap(a => {
      const ab = nodes.filter(m => lt(a, m));
      return ab.filter(b => !ab.some(m => lt(m, b))).map(b => [a, b]);
    });
    const rows = [];
    nodes.forEach(n => (rows[lev.get(n)] = rows[lev.get(n)] || []).push(n));
    const C = Array.from(rows, c => c || []).filter(c => c.length);
    C.forEach((c, i) => c.forEach(n => lev.set(n, i)));
    // swap neighbors in a row while that gives fewer crossings and shorter lines
    const at = new Map();
    const put = c => c.forEach((n, i) => at.set(n, i - (c.length - 1) / 2));
    C.forEach(put);
    const cost = () =>
      E.reduce((k, [a, b], i) => {
        const d = (at.get(a) - at.get(b)) / Math.max(1, lev.get(a) - lev.get(b));
        k += d * d;
        for (let j = i + 1; j < E.length; j++) {
          const [c, f] = E[j];
          if (
            lev.get(a) === lev.get(c) &&
            lev.get(b) === lev.get(f) &&
            (at.get(a) - at.get(c)) * (at.get(b) - at.get(f)) < 0
          )
            k += 6;
        }
        return k;
      }, 0);
    for (let t = 0, best = cost(), go = true; go && t < 10; t++) {
      go = false;
      for (const c of C)
        for (let i = 0; i < c.length; i++)
          for (let j = i + 1; j < c.length; j++) {
            [c[i], c[j]] = [c[j], c[i]];
            put(c);
            const k = cost();
            if (k < best - 1e-9) {
              best = k;
              go = true;
            } else {
              [c[i], c[j]] = [c[j], c[i]];
              put(c);
            }
          }
    }
    const box = Object.assign(document.createElement('div'), { className: 'hasse' });
    const S = svg('svg', { 'aria-hidden': 'true' }, box);
    C.flat().forEach(n => box.append(n.el));
    const place = () => {
      if (!box.isConnected) return;
      const w = new Map(nodes.map(n => [n, n.el.offsetWidth]));
      const h = new Map(nodes.map(n => [n, n.el.offsetHeight]));
      const room = box.parentNode.clientWidth;
      const even = Math.max(...nodes.map(n => w.get(n))) + 22;
      const many = Math.max(...C.map(c => c.length));
      let x = new Map();
      if (even * many <= room)
        nodes.forEach(n => x.set(n, at.get(n) * even)); // the same distance everywhere, or each row as tight as it can be
      else
        C.forEach(c => {
          const s = c.reduce((a, n) => a + w.get(n) + 18, 0);
          let p = -s / 2;
          c.forEach(n => {
            x.set(n, p + w.get(n) / 2 + 9);
            p += w.get(n) + 18;
          });
        });
      const lo = Math.min(...nodes.map(n => x.get(n) - w.get(n) / 2));
      const hi = Math.max(...nodes.map(n => x.get(n) + w.get(n) / 2));
      const W = Math.max(room, 2 * Math.max(-lo, hi) + 4);
      const y = [];
      let t = 0;
      C.forEach((c, i) => {
        y[i] = t;
        t += Math.max(...c.map(n => h.get(n))) + 38;
      });
      box.style.width = W + 'px';
      box.style.height = t - 34 + 'px';
      S.setAttribute('width', W);
      S.setAttribute('height', t - 34);
      S.textContent = '';
      nodes.forEach(n => {
        n.el.style.left = W / 2 + x.get(n) - w.get(n) / 2 + 'px';
        n.el.style.top = y[lev.get(n)] + 'px';
      });
      for (const [a, b] of E) {
        const off = a.el.classList.contains('dim') || b.el.classList.contains('dim');
        svg(
          'line',
          {
            x1: W / 2 + x.get(a),
            y1: y[lev.get(a)] - 3,
            x2: W / 2 + x.get(b),
            y2: y[lev.get(b)] + h.get(b) + 2,
            stroke: '#8b9298',
            'stroke-width': 1.3,
            opacity: off ? 0.3 : 1
          },
          S
        );
      }
      box.style.visibility = 'visible';
    };
    return { box, place };
  }

  // ---------- the primes ----------
  // s is a polynomial as Macaulay2 prints it. vars are its variables, and the answer is a function of their values
  function reader(s, vars) {
    if (!/^[\w\s+\-*^/().]*$/.test(s) || (s.match(/[A-Za-z]\w*/g) || []).some(v => !vars.includes(v)))
      return () => NaN;
    return new Function(...vars, 'return ' + s.replace(/\^/g, '**').replace(/(^|[(+*/])-/g, '$1(-1)*') + ';');
  }
  const near0 = v => Math.abs(v) < 1e-6;
  function rootsOf(cs) {
    const c = cs.map(s => {
      const [n, d] = Galois.read(s);
      return Number(n) / Number(d);
    });
    return c.length < 2 ? [] : Galois.complexRoots(c);
  }
  // the points of a maximal ideal of Q[x, y]: roots of the two eliminants, tried in pairs
  function realPoints(p, vars) {
    const F = p.s.map(s => reader(s, vars));
    const out = [];
    let L = [[]];
    for (const c of p.e) {
      const r = rootsOf(c)
        .filter(z => Math.abs(z[1]) < 1e-7)
        .map(z => z[0]);
      L = L.flatMap(q => r.map(x => [...q, x]));
    }
    for (const q of L)
      if (
        q.length === vars.length &&
        F.every(f => Math.abs(f(...q)) < 1e-5 * (1 + q.reduce((s, x) => s + x * x, 0)) ** 2) &&
        !out.some(o => o.every((x, i) => near0(x - q[i])))
      )
        out.push(q);
    return out;
  }
  // the curve f = 0 in the square, by marching squares
  function curve(f, R, N = 150) {
    const at = i => -R + (2 * R * (i + 0.137)) / N;
    const V = [];
    let d = '',
      any = 0;
    for (let i = 0; i <= N; i++) {
      V.push([]);
      for (let j = 0; j <= N; j++) V[i].push(f(at(i), at(j)));
    }
    const px = (x, y) => [210 + (x * 200) / R, 210 - (y * 200) / R];
    const cut = (a, b, u, v) => {
      const t = u / (u - v);
      return px(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
    };
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        const c = [
          [i, j],
          [i + 1, j],
          [i + 1, j + 1],
          [i, j + 1]
        ];
        const v = c.map(([a, b]) => V[a][b]);
        const P = [];
        for (let k = 0; k < 4; k++) {
          const l = (k + 1) % 4;
          if (v[k] > 0 !== v[l] > 0 && isFinite(v[k]) && isFinite(v[l]))
            P.push(cut(c[k].map(at), c[l].map(at), v[k], v[l]));
        }
        for (let k = 0; k + 1 < P.length; k += 2) {
          d += `M${P[k].map(n => n.toFixed(1))}L${P[k + 1].map(n => n.toFixed(1))}`;
          any++;
        }
      }
    return any ? d : '';
  }
  const step = R => (R <= 6 ? 1 : R <= 12 ? 2 : R <= 30 ? 5 : R <= 60 ? 10 : Math.ceil(R / 50) * 10);
  const nice = v => {
    const p = 10 ** Math.floor(Math.log10(v));
    const m = v / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  };

  // axes on a square from -R to R
  function frame(R, names, label) {
    const S = svg('svg', { viewBox: '0 0 420 420', role: 'img', class: 'plane', 'aria-label': label });
    const px = v => 210 + (v * 200) / R;
    const s = step(R);
    svg('rect', { x: 10, y: 10, width: 400, height: 400, fill: '#fff' }, S);
    const back = svg('g', {}, S);
    const ax = svg('g', { stroke: '#d5d9dc', 'stroke-width': 1 }, S);
    svg('path', { d: 'M10 210H410M210 10V410', fill: 'none' }, ax);
    for (let v = s; v < R; v += s)
      for (const w of [v, -v]) {
        svg('path', { d: `M${px(w)} 206V214M206 ${px(w)}H214`, fill: 'none' }, ax);
        const a = { 'font-size': 12, fill: '#7d858a' };
        svg('text', { x: px(w), y: 227, 'text-anchor': 'middle', ...a }, S, String(w).replace('-', '−'));
        svg(
          'text',
          { x: 201, y: 420 - px(w) + 4, 'text-anchor': 'end', ...a },
          S,
          String(w).replace('-', '−')
        );
      }
    svg(
      'text',
      {
        x: 404,
        y: 202,
        'font-size': 15,
        'text-anchor': 'end',
        fill: '#5b625c',
        'font-style': /^[a-z]/.test(names[0]) ? 'italic' : 'normal'
      },
      S,
      names[0]
    );
    svg(
      'text',
      {
        x: 218,
        y: 25,
        'font-size': 15,
        fill: '#5b625c',
        'font-style': /^[a-z]/.test(names[1]) ? 'italic' : 'normal'
      },
      S,
      names[1]
    );
    return { S, back, px, py: v => 420 - px(v) };
  }
  const dot = (S, x, y, d, on, count) => {
    const g = svg('g', { class: 'pt' }, S);
    if (on) svg('circle', { cx: x, cy: y, r: 11, fill: 'none', stroke: '#1E1E1E', 'stroke-width': 1.5 }, g);
    svg('circle', { cx: x, cy: y, r: 6, fill: color(d), stroke: '#fff', 'stroke-width': 1.5 }, g);
    if (count) label(S, x + 10, y - 9, d);
  };

  // a name next to a point
  const label = (S, x, y, d) => {
    for (const h of [1, 0])
      svg(
        'text',
        {
          x,
          y,
          'font-size': 17,
          'font-weight': 600,
          fill: color(d),
          ...(h ? { stroke: '#fff', 'stroke-width': 5, 'stroke-linejoin': 'round' } : {})
        },
        S,
        d
      );
  };
  const size = L => Math.min(60, Math.max(3.2, 1.25 * Math.max(0, ...L.flat().map(Math.abs))));

  // spec: { p: primes, c: chain of ideals, b: generators of the ideal of the ring }, as primePicture gives it.
  // opts: { vars, on: the chosen prime, spot: the chosen point, count: write the dimensions, click(point) }
  function plane(spec, { vars, on, spot, count, click, names = vars.map(v => v.replace(/_/, '')) }) {
    const pts = spec.p.filter(p => p.h === 2).map(p => [p, (p.pts = p.pts || realPoints(p, vars))]);
    const R = size(pts.flatMap(x => x[1]).concat(spot ? [spot] : []));
    const { S, back, px, py } = frame(
      R,
      names,
      'The real points of the primes. The diagram below lists the primes.'
    );
    const zero = spec.p.find(p => p.s.every(s => s === '0'));
    if (zero && (zero.d || zero === on))
      svg(
        'rect',
        {
          x: 10,
          y: 10,
          width: 400,
          height: 400,
          fill: zero.d ? color(zero.d) : '#8b9298',
          opacity: zero === on ? 0.3 : 0.16
        },
        back
      );
    if (zero && count) label(S, 22, 396, zero.d);
    spec.p
      .filter(p => p.h === 1)
      .sort((a, b) => a.d - b.d)
      .forEach((p, i) => {
        p.path = p.path && p.path.R === R ? p.path : { R, d: curve(reader(p.s[0], vars), R) };
        const d = p.path.d;
        if (!d) return;
        if (p === on)
          svg(
            'path',
            {
              d,
              stroke: '#1E1E1E',
              'stroke-width': 8,
              'stroke-linecap': 'round',
              fill: 'none',
              opacity: 0.25
            },
            S
          );
        svg('path', { d, stroke: color(p.d), 'stroke-width': 3, 'stroke-linecap': 'round', fill: 'none' }, S);
        if (count && p.d) {
          const q = d
            .split('M')
            .filter(Boolean)
            .map(s => s.split('L')[0].split(',').map(Number))
            .filter(q => q[0] > 25 && q[0] < 390 && q[1] > 35 && q[1] < 395);
          const far = q.sort(
            (a, b) => Math.hypot(b[0] - 210, b[1] - 210) - Math.hypot(a[0] - 210, a[1] - 210)
          )[0];
          if (far) label(S, far[0] + 9, far[1] - 7, p.d);
        }
      });
    for (const [p, L] of pts)
      for (const [x, y] of L)
        if (Math.abs(x) < R && Math.abs(y) < R) dot(S, px(x), py(y), p.d, p === on, count);
    if (spot) {
      svg(
        'path',
        {
          d: `M${px(spot[0]) - 8} ${py(spot[1])}h16m-8 -8v16`,
          stroke: '#1E1E1E',
          'stroke-width': 2,
          fill: 'none'
        },
        S
      );
    }
    if (click) {
      S.style.cursor = 'crosshair';
      S.addEventListener('click', e => {
        const r = S.getBoundingClientRect();
        const g = step(R) / 2;
        const v = [((e.clientX - r.left) * 420) / r.width, ((e.clientY - r.top) * 420) / r.height].map(
          (c, i) => Math.round(((i ? 210 - c : c - 210) * R) / 200 / g) * g + 0
        );
        if (v.every(c => Math.abs(c) < R)) click(v);
      });
    }
    return S;
  }
  // the curve of a prime as segments in the coordinates of the plane, for the 3D picture
  const segments = (p, vars, R) =>
    (p.s.length === 1 ? curve(reader(p.s[0], vars), R, 70) : '')
      .split('M')
      .filter(Boolean)
      .map(s =>
        s.split('L').map(q => {
          const [x, y] = q.split(',').map(Number);
          return [((x - 210) * R) / 200, ((210 - y) * R) / 200];
        })
      );
  const space = (spec, vars, on, names) =>
    Space.primes(spec, { vars, on, names, reader, points: realPoints, color });
  // y = f(x), with the real roots marked
  function graph(text, x0, roots) {
    const f = reader(text, [x0]);
    const real = roots.filter(z => Math.abs(z[1]) < 1e-6 * (1 + Math.abs(z[0]))).map(z => z[0]);
    const X = Math.max(1.6, 1.4 * Math.max(0, ...roots.map(z => Math.abs(z[0]))));
    const S = svg('svg', {
      viewBox: '0 0 420 420',
      role: 'img',
      class: 'plane',
      'aria-label': 'The graph of the polynomial'
    });
    const px = x => 210 + (x * 200) / X;
    const V = Array.from({ length: 401 }, (_, i) => {
      const x = -X + (X * i) / 200;
      return [x, f(x)];
    });
    const Y = 1.2 * Math.max(1e-9, ...V.filter(p => Math.abs(p[0]) <= 0.82 * X).map(p => Math.abs(p[1])));
    const py = y => 210 - (y * 200) / Y;
    svg('rect', { x: 10, y: 10, width: 400, height: 400, fill: '#fff' }, S);
    svg('path', { d: 'M10 210H410M210 10V410', stroke: '#c5cacf', fill: 'none' }, S);
    const t = { 'font-size': 12, fill: '#7d858a' };
    const n = v => String(+v.toPrecision(3)).replace('-', '−');
    const sx = nice(X / 3.5);
    const sy = nice(Y / 3.5);
    for (let k = 1; k * sx < X * 0.97; k++)
      for (const v of [k * sx, -k * sx]) {
        svg('path', { d: `M${px(v)} 206V214`, stroke: '#c5cacf' }, S);
        svg('text', { x: px(v), y: 228, 'text-anchor': 'middle', ...t }, S, n(v));
      }
    for (let k = 1; k * sy < Y * 0.97; k++)
      for (const v of [k * sy, -k * sy]) {
        svg('path', { d: `M206 ${py(v)}H214`, stroke: '#c5cacf' }, S);
        svg('text', { x: 200, y: py(v) + 4, 'text-anchor': 'end', ...t }, S, n(v));
      }
    let d = '',
      pen = false;
    for (const [x, y] of V) {
      if (Math.abs(y) > 1.05 * Y) {
        if (pen) d += `L${px(x).toFixed(1)} ${y > 0 ? 0 : 420}`;
        pen = false;
        continue;
      }
      d += `${pen ? 'L' : 'M'}${px(x).toFixed(1)} ${py(y).toFixed(1)}`;
      pen = true;
    }
    const id = 'g' + Math.random().toString(36).slice(2);
    const c = svg('clipPath', { id }, S);
    svg('rect', { x: 10, y: 10, width: 400, height: 400 }, c);
    svg(
      'path',
      {
        d,
        fill: 'none',
        stroke: '#1295a3',
        'stroke-width': 3,
        'stroke-linejoin': 'round',
        'clip-path': `url(#${id})`
      },
      S
    );
    svg(
      'text',
      { x: 404, y: 202, 'font-size': 15, 'text-anchor': 'end', fill: '#5b625c', 'font-style': 'italic' },
      S,
      x0.replace('_', '')
    );
    real.forEach(r => dot(S, px(r), 210, 3, false));
    return S;
  }
  // the roots in the complex plane, numbered, with an arrow from each root to its image under a permutation
  function roots(Z, p) {
    const R = Math.max(1e-6, 1.45 * Math.max(...Z.map(z => Math.hypot(...z))));
    const { S, px, py } = frame(R > 0.1 ? R : 1, ['Re', 'Im'], 'The roots in the complex plane');
    const at = Z.map(z => [px(z[0]), py(z[1])]);
    const C = ['#BA0C2F', '#1f5fbf', '#c77e1f', '#7a3fa0', '#1295a3'];
    const cyc = [];
    if (p)
      p.forEach((_, i) => {
        if (cyc[i] === undefined) {
          const k = Math.max(-1, ...cyc.filter(x => x !== undefined)) + 1;
          for (let j = i; cyc[j] === undefined; j = p[j]) cyc[j] = k;
        }
      });
    if (p)
      p.forEach((j, i) => {
        if (i === j) return;
        const [a, b] = [at[i], at[j]];
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const u = [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
        const n = [-u[1], u[0]];
        const w = Math.min(34, d * 0.22);
        const c = [(a[0] + b[0]) / 2 + n[0] * w, (a[1] + b[1]) / 2 + n[1] * w];
        const e = t => {
          const s = [t[0] - c[0], t[1] - c[1]];
          const l = Math.hypot(...s);
          return [t[0] - (s[0] / l) * 11, t[1] - (s[1] / l) * 11];
        };
        const s = e(a);
        const t = e(b);
        const g = Math.atan2(t[1] - c[1], t[0] - c[0]);
        const k = C[cyc[i] % 5];
        svg(
          'path',
          {
            d: `M${s}Q${c} ${t}M${t[0] - 9 * Math.cos(g - 0.45)} ${t[1] - 9 * Math.sin(g - 0.45)}L${t}L${t[0] - 9 * Math.cos(g + 0.45)} ${t[1] - 9 * Math.sin(g + 0.45)}`,
            fill: 'none',
            stroke: k,
            'stroke-width': 2.2,
            'stroke-linejoin': 'round'
          },
          S
        );
      });
    at.forEach(([x, y], i) => {
      dot(S, x, y, 1, false);
      const v = [x - 210, y - 210];
      const l = Math.hypot(...v) || 1;
      for (const h of [1, 0]) {
        const t = svg(
          'text',
          {
            x: x + (l > 1 ? v[0] / l : 0.7) * 20,
            y: y + (l > 1 ? v[1] / l : -0.7) * 20 + 6,
            'text-anchor': 'middle',
            'font-size': 17,
            'font-style': 'italic',
            fill: '#1E1E1E',
            ...(h ? { stroke: '#fff', 'stroke-width': 5 } : {})
          },
          S,
          'r'
        );
        const u = svg('tspan', { dy: 4, 'font-size': 12, 'font-style': 'normal' }, t, i + 1);
      }
    });
    return S;
  }
  // z = f(x, y), with the curve f = 0 on it
  const surface = (text, vars) => {
    const f = reader(text, vars);
    const R = 2.4;
    const p = { s: [text] };
    return Space.graph(f, {
      R,
      names: vars.map(v => v.replace('_', '')),
      zero: /[A-Za-z]/.test(text) ? segments(p, vars, R) : []
    });
  };
  // a 2 by 2 matrix: the image of the grid, of the unit square, and the real eigenlines
  function matrix2(A) {
    const R = Math.min(
      60,
      Math.max(
        2.4,
        1.35 * Math.max(...A.flat().map(Math.abs), Math.abs(A[0][0] + A[0][1]), Math.abs(A[1][0] + A[1][1]))
      )
    );
    const { S, back, px, py } = frame(
      R,
      ['', ''],
      'The image of the unit square and of the grid under the matrix'
    );
    const at = (x, y) => [px(A[0][0] * x + A[0][1] * y), py(A[1][0] * x + A[1][1] * y)];
    const K = Math.ceil(2 * R) + 2;
    const id = 'm' + Math.random().toString(36).slice(2);
    svg('rect', { x: 10, y: 10, width: 400, height: 400 }, svg('clipPath', { id }, S));
    const G = svg('g', { 'clip-path': `url(#${id})` }, S);
    const far = Math.min(K, 14);
    for (let k = -far; k <= far; k++)
      for (const [p, q] of [
        [at(k, -far), at(k, far)],
        [at(-far, k), at(far, k)]
      ])
        svg('path', { d: `M${p}L${q}`, stroke: '#1295a3', 'stroke-width': k ? 0.7 : 1.4, opacity: 0.5 }, G);
    svg('path', { d: `M${px(0)} ${py(0)}H${px(1)}V${py(1)}H${px(0)}Z`, fill: '#9aa1a6', opacity: 0.35 }, G);
    svg(
      'path',
      { d: `M${at(0, 0)}L${at(1, 0)}L${at(1, 1)}L${at(0, 1)}Z`, fill: '#1295a3', opacity: 0.35 },
      G
    );
    for (const e of eigen(A))
      svg(
        'path',
        {
          d: `M${px(-9 * R * e.v[0])} ${py(-9 * R * e.v[1])}L${px(9 * R * e.v[0])} ${py(9 * R * e.v[1])}`,
          stroke: '#BA0C2F',
          'stroke-width': 2,
          'stroke-dasharray': '7 5'
        },
        G
      );
    [
      [1, 0],
      [0, 1]
    ].forEach(e => {
      const [x, y] = at(...e);
      const a = Math.atan2(y - py(0), x - px(0));
      if (Math.hypot(x - px(0), y - py(0)) < 2) return;
      svg(
        'path',
        {
          d: `M${px(0)} ${py(0)}L${x} ${y}M${x - 11 * Math.cos(a - 0.4)} ${y - 11 * Math.sin(a - 0.4)}L${x} ${y}L${x - 11 * Math.cos(a + 0.4)} ${y - 11 * Math.sin(a + 0.4)}`,
          stroke: '#005f68',
          'stroke-width': 2.6,
          fill: 'none'
        },
        G
      );
    });
    return S;
  }
  // real eigenvectors, one for each real eigenvalue with a one dimensional eigenspace, and a normal vector when it is a plane
  function eigen(A) {
    const n = A.length;
    const tr = A.reduce((s, r, i) => s + r[i], 0);
    const det2 = (a, b, c, d) => a * d - b * c;
    const c =
      n === 2
        ? [det2(A[0][0], A[0][1], A[1][0], A[1][1]), -tr, 1]
        : [
            -(
              A[0][0] * det2(A[1][1], A[1][2], A[2][1], A[2][2]) -
              A[0][1] * det2(A[1][0], A[1][2], A[2][0], A[2][2]) +
              A[0][2] * det2(A[1][0], A[1][1], A[2][0], A[2][1])
            ),
            det2(A[0][0], A[0][1], A[1][0], A[1][1]) +
              det2(A[0][0], A[0][2], A[2][0], A[2][2]) +
              det2(A[1][1], A[1][2], A[2][1], A[2][2]),
            -tr,
            1
          ];
    const size = 1 + Math.max(...A.flat().map(Math.abs));
    const out = [];
    const L = [];
    for (const z of Galois.complexRoots(c))
      if (Math.abs(z[1]) < 1e-3 * size && !L.some(l => Math.abs(l - z[0]) < 1e-3 * size))
        L.push(Math.abs(z[0] - Math.round(z[0])) < 1e-3 ? Math.round(z[0]) : z[0]);
    for (const l of L) {
      const B = A.map((r, i) => r.map((x, j) => x - (i === j ? l : 0)));
      const len = v => Math.hypot(...v);
      const eps = 4e-3 * size;
      if (n === 2) {
        const r = B.sort((a, b) => len(b) - len(a))[0];
        if (len(r) > eps) out.push({ l, v: [-r[1] / len(r), r[0] / len(r)] });
      } else {
        const X = [
          [0, 1],
          [0, 2],
          [1, 2]
        ]
          .map(([i, j]) => {
            const [a, b] = [B[i], B[j]];
            return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
          })
          .sort((a, b) => len(b) - len(a))[0];
        if (len(X) > eps * size) out.push({ l, v: X.map(x => x / len(X)) });
        else {
          const r = B.sort((a, b) => len(b) - len(a))[0];
          if (len(r) > eps) out.push({ l, normal: r.map(x => x / len(r)) });
        }
      }
    }
    return out;
  }
  // subspaces of the plane or of space. L: [{ b: basis vectors, on }]
  function subspaces(L, n) {
    if (n === 3) return Space.subspaces(L);
    const { S, px, py } = frame(3.2, ['', ''], 'The subspaces of the plane');
    for (const s of [...L].sort((a, b) => a.on - b.on)) {
      const c = s.on ? '#1295a3' : '#aab0b4';
      if (s.b.length === 2) svg('rect', { x: 10, y: 10, width: 400, height: 400, fill: c, opacity: 0.2 }, S);
      else if (s.b.length === 1) {
        const v = s.b[0];
        const m = 3.2 / Math.max(...v.map(Math.abs));
        svg(
          'path',
          {
            d: `M${px(-v[0] * m)} ${py(-v[1] * m)}L${px(v[0] * m)} ${py(v[1] * m)}`,
            stroke: c,
            'stroke-width': 3
          },
          S
        );
      }
    }
    svg(
      'circle',
      { cx: 210, cy: 210, r: 5, fill: L.some(s => s.on && !s.b.length) ? '#1295a3' : '#5b625c' },
      S
    );
    return S;
  }
  // ---------- coordinates in Z/p: every point is drawn ----------
  // a polynomial as a function on the points mod p
  function readerMod(s, vars, p) {
    if (!/^[\w\s+\-*^().]*$/.test(s) || (s.match(/[A-Za-z]\w*/g) || []).some(v => !vars.includes(v)))
      return () => 1;
    const f = new Function(
      'P',
      ...vars,
      'return ' + s.replace(/([A-Za-z]\w*)\^(\d+)/g, 'P($1,$2)').replace(/(^|[(+*])-/g, '$1(-1)*') + ';'
    );
    const P = (x, k) => {
      let r = 1;
      while (k--) r = (r * x) % p;
      return r;
    };
    return (...v) => ((f(P, ...v) % p) + p) % p;
  }

  // the points mod p of each prime
  function modPoints(spec, vars, p, whole) {
    const n = vars.length;
    const C = spec.c.map(g => g.map(s => readerMod(s, vars, p)));
    const B = spec.b.map(s => readerMod(s, vars, p));
    const out = [];
    for (let i = 0; i < p ** n; i++) {
      const v = [];
      for (let k = 0, j = i; k < n; k++, j = Math.floor(j / p)) v.push(j % p);
      if (!B.every(f => !f(...v))) {
        out.push([v, -1]);
        continue;
      }
      out.push([v, whole ? 1 : C.filter(g => g.every(f => !f(...v))).length]);
    }
    return out;
  }

  // all points of the plane over Z/p, with the primes in color
  function modPlane(spec, vars, p, whole) {
    const L = modPoints(spec, vars, p, whole);
    const names = vars.map(v => v.replace('_', ''));
    if (vars.length === 3) return Space.lattice(L, p, names, color);
    const n = vars.length;
    const u = 350 / Math.max(p - 1, 1);
    const H = n === 1 ? 90 : 420;
    const S = svg('svg', {
      viewBox: `0 0 420 ${H}`,
      role: 'img',
      class: 'plane',
      'aria-label': 'All points with coordinates in the field'
    });
    const y0 = n === 1 ? 35 : 385;
    for (const [v, d] of L)
      svg(
        'circle',
        {
          cx: 45 + v[0] * u,
          cy: y0 - (v[1] || 0) * u,
          r: d > 0 ? Math.min(8, u * 0.36) : Math.min(3, u * 0.2),
          fill: d > 0 ? color(d) : d < 0 ? '#e3e6e8' : '#b9bfc3'
        },
        S
      );
    const t = { 'font-size': 12, fill: '#7d858a' };
    const e = Math.max(1, Math.ceil(p / 12));
    for (let i = 0; i < p; i += e) {
      svg('text', { x: 45 + i * u, y: y0 + 24, 'text-anchor': 'middle', ...t }, S, i);
      if (n > 1) svg('text', { x: 28, y: y0 - i * u + 4, 'text-anchor': 'end', ...t }, S, i);
    }
    svg(
      'text',
      { x: 412, y: y0 + 5, 'font-size': 15, 'font-style': 'italic', 'text-anchor': 'end', fill: '#5b625c' },
      S,
      names[0]
    );
    if (n > 1)
      svg('text', { x: 41, y: 16, 'font-size': 15, 'font-style': 'italic', fill: '#5b625c' }, S, names[1]);
    return S;
  }
  // ---------- multigraded Betti numbers of a monomial ideal, by the lcm lattice: { i: [[degree, number], ...] } ----------
  // the multigraded Betti numbers of a monomial ideal: in degree b, the homology of the sets of generators whose lcm divides b properly
  function multiBetti(E) {
    if (E.length > 10) return null;
    const n = E.length;

    const L = [E[0].map(() => 0)];
    const bits = s => {
      let c = 0;
      while (s) {
        c += s & 1;
        s >>= 1;
      }
      return c;
    };
    const out = {};
    for (let s = 1; s < 1 << n; s++) {
      const i = 31 - Math.clz32(s);
      L[s] = exponentLcm(L[s ^ (1 << i)], E[i]);
    }
    for (const b of new Map(L.slice(1).map(m => [m.join(), m])).values()) {
      const F = [];
      const ix = new Map();
      for (let s = 0; s < 1 << n; s++)
        if (exponentDivides(L[s], b) && L[s].join() !== b.join()) {
          const k = bits(s);
          F[k] = F[k] || [];
          ix.set(s, F[k].length);
          F[k].push(s);
        }
      const r = F.map((f, k) =>
        k
          ? rank(
              f.map(s => {
                const o = new Map();
                let g = 1;
                for (let i = 0; i < n; i++)
                  if ((s >> i) & 1) {
                    o.set(ix.get(s ^ (1 << i)), g);
                    g = -g;
                  }
                return o;
              })
            )
          : 0
      );
      F.forEach((f, k) => {
        const h = f.length - r[k] - (r[k + 1] || 0);
        if (h) (out[k + 1] = out[k + 1] || []).push([b, h]);
      });
    }
    return out;
  }

  // the rank mod 32003
  function rank(rows) {
    const p = 32003;
    const inv = a => {
      let r = 1,
        e = p - 2;
      a = ((a % p) + p) % p;
      while (e) {
        if (e & 1) r = (r * a) % p;
        a = (a * a) % p;
        e >>= 1;
      }
      return r;
    };
    const piv = new Map();
    for (const r0 of rows) {
      const r = new Map([...r0].map(([k, v]) => [k, (v + p) % p]));
      for (;;) {
        let k = Infinity;
        for (const j of r.keys()) if (j < k) k = j;
        if (k === Infinity) break;
        if (!piv.has(k)) {
          piv.set(k, r);
          break;
        }
        const q = piv.get(k);
        const c = (r.get(k) * inv(q.get(k))) % p;
        for (const [j, v] of q) {
          const x = ((((r.get(j) || 0) - c * v) % p) + p) % p;
          if (x) r.set(j, x);
          else r.delete(j);
        }
      }
    }
    return piv.size;
  }
  const STEP = ['', '#BA0C2F', '#1f5fbf', '#c77e1f']; // the color of each step of the resolution
  const fibers3 = (spec, vars, on) => {
    const L = spec.p.filter(p => p.h === 2).flatMap(p => (p.pts = p.pts || realPoints(p, vars)));
    const R = Math.max(2.4, size(L) * 0.8);
    return Space.fibers(spec, { vars, on, R, color, segments: p => (p.seg = p.seg || segments(p, vars, R)) });
  };
  // the monomials of a monomial ideal in two variables
  function staircase(gens, names, shown, B) {
    const D = Math.min(14, Math.max(...gens.flat()) + 2);
    const u = 360 / D;
    const S = svg('svg', {
      viewBox: '0 0 420 420',
      role: 'img',
      class: 'plane',
      'aria-label': 'The monomials in the ideal are the shaded region'
    });
    const x = a => 30 + a * u;
    const y = b => 390 - b * u;
    const inI = (a, b) => gens.some(g => g[0] <= a && g[1] <= b);
    for (const g of gens)
      svg(
        'rect',
        { x: x(g[0]), y: y(D), width: x(D) - x(g[0]), height: y(g[1]) - y(D), fill: '#1295a3', opacity: 1 },
        svg('g', {}, S)
      );
    S.style.setProperty('--o', 1);
    S.querySelectorAll('rect').forEach(r => r.setAttribute('fill', '#cfeaec'));
    let d = '',
      L = [...gens].sort((a, b) => a[0] - b[0]);
    L.forEach((g, i) => {
      d += (i ? `V${y(g[1])}` : `M${x(g[0])} ${y(D)}V${y(g[1])}`) + `H${x(L[i + 1] ? L[i + 1][0] : D)}`;
    });
    svg('path', { d, fill: 'none', stroke: '#1295a3', 'stroke-width': 2 }, S);
    svg('path', { d: `M30 ${y(D)}V390H${x(D)}`, fill: 'none', stroke: '#7d858a', 'stroke-width': 1.2 }, S);
    for (let a = 0; a < D; a++)
      for (let b = 0; b < D; b++)
        svg('circle', { cx: x(a), cy: y(b), r: 2.6, fill: inI(a, b) ? '#1295a3' : '#9aa1a6' }, S);
    if (B && B[2])
      for (const [b] of B[2]) svg('circle', { cx: x(b[0]), cy: y(b[1]), r: 5, fill: STEP[2] }, S);
    names.forEach((n, i) =>
      svg(
        'text',
        {
          x: i ? 14 : x(D) + 6,
          y: i ? y(D) - 4 : 395,
          'font-size': 16,
          'font-style': 'italic',
          fill: '#5b625c'
        },
        S,
        n
      )
    );
    L.forEach(g => {
      svg('circle', { cx: x(g[0]), cy: y(g[1]), r: 5, fill: '#BA0C2F' }, S);
      if (L.length < 10)
        for (const h of [1, 0])
          svg(
            'text',
            {
              x: x(g[0]) + 9,
              y: y(g[1]) - 9,
              'font-size': 15,
              'font-style': 'italic',
              fill: '#BA0C2F',
              ...(h ? { stroke: '#cfeaec', 'stroke-width': 4 } : {})
            },
            S,
            shown[gens.indexOf(g)]
          );
    });
    return S;
  }
  // how many ideals of the chain are zero at the point, or null when the point is not in Spec of the ring
  const fiberAt = (spec, vars, pt) => {
    const z = g => g.every(s => Math.abs(reader(s, vars)(...pt)) < 1e-9);
    return z(spec.b) ? spec.c.filter(z).length : null;
  };
  // one variable over Q: a prime (f) is the set of roots of f in the complex plane
  function complexPlane(spec, { on, count }) {
    const L = spec.p.filter(p => p.h === 1).map(p => [p, (p.pts = p.pts || rootsOf(p.e[0]))]);
    const R = size(L.flatMap(x => x[1]));
    const { S, back, px, py } = frame(
      R,
      ['Re', 'Im'],
      'The roots in the complex plane of each prime. The diagram below lists the primes.'
    );
    const zero = spec.p.find(p => p.h === 0 && p.s.every(s => s === '0'));
    if (zero && (zero.d || zero === on))
      svg(
        'rect',
        {
          x: 10,
          y: 10,
          width: 400,
          height: 400,
          fill: zero.d ? color(zero.d) : '#8b9298',
          opacity: zero === on ? 0.3 : 0.16
        },
        back
      );
    if (zero && count) label(S, 22, 396, zero.d);
    for (const [p, Z] of L) Z.forEach(([x, y]) => dot(S, px(x), py(y), p.d, p === on, count));
    return S;
  }
  // the integers: one point for each prime number, and the line for (0)
  function primeLine(spec, { on, count }) {
    const val = p => Math.abs(+p.s[0]);
    const N = [...new Set([2, 3, 5, 7, 11, 13, ...spec.p.map(val).filter(Boolean)])].sort((a, b) => a - b);
    const W = 560;
    const S = svg('svg', {
      viewBox: `0 0 ${W} 110`,
      role: 'img',
      class: 'plane',
      'aria-label': 'The prime numbers as points on a line'
    });
    const x = i => 40 + (i * (W - 90)) / N.length;
    const zero = spec.p.find(p => !val(p));
    if (zero === on && on)
      svg(
        'line',
        { x1: 20, y1: 55, x2: W - 20, y2: 55, stroke: '#1E1E1E', 'stroke-width': 11, opacity: 0.2 },
        S
      );
    svg(
      'line',
      { x1: 20, y1: 55, x2: W - 20, y2: 55, stroke: color(zero ? zero.d : 0), 'stroke-width': 3 },
      S
    );
    if (zero && zero.d && count) label(S, W - 34, 44, zero.d);
    N.forEach((n, i) => {
      const p = spec.p.find(p => val(p) === n);
      const d = p ? p.d : zero ? zero.d : 0;
      dot(S, x(i), 55, d, p && p === on, count && p && d);
      svg('text', { x: x(i), y: 88, 'text-anchor': 'middle', 'font-size': 15, fill: '#5b625c' }, S, n);
    });
    svg('text', { x: x(N.length), y: 88, 'font-size': 15, 'text-anchor': 'middle', fill: '#5b625c' }, S, '…');
    return S;
  }
  return {
    hasse,
    plane,
    complexPlane,
    primeLine,
    fiberAt,
    color,
    space,
    fibers3,
    staircase,
    graph,
    surface,
    matrix2,
    eigen,
    subspaces,
    modPlane,
    roots,
    multiBetti,
    STEP,
    rootsOf,
    reader
  };
})();
