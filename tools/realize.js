// A group as the rotations of a shape: C_n and D_2n with a polygon, A_4 with a tetrahedron, S_4 with a cube, A_5 with an icosahedron.
// We build the rotation group from matrices, find an isomorphism with the group on the page, and move the shape by the element that is clicked.
// Realize.of(g) lists the pictures of a group, and draw(o, box) draws one. The Cayley graph is there for every small group.
(() => {
  const G = Groups;

  const mv = (A, v) => A.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
  const I = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1]
  ];
  const len = v => Math.hypot(...v);
  const unit = v => v.map(x => x / len(v));
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  // the rotation about the axis u by the angle t
  const rot = (u, t) => {
    const [x, y, z] = unit(u);
    const c = Math.cos(t);
    const s = Math.sin(t);
    const d = 1 - c;
    return [
      [c + x * x * d, x * y * d - z * s, x * z * d + y * s],
      [y * x * d + z * s, c + y * y * d, y * z * d - x * s],
      [z * x * d - y * s, z * y * d + x * s, c + z * z * d]
    ];
  };
  // axis and angle of a rotation, with the angle from 0 to pi
  function axis(M) {
    const c = Math.max(-1, Math.min(1, (M[0][0] + M[1][1] + M[2][2] - 1) / 2));
    const t = Math.acos(c);
    if (t < 1e-6) return { t: 0, u: [0, 0, 1] };
    if (Math.PI - t > 1e-4) return { t, u: unit([M[2][1] - M[1][2], M[0][2] - M[2][0], M[1][0] - M[0][1]]) };
    const k = [0, 1, 2].sort((a, b) => M[b][b] - M[a][a])[0];
    const v = [0, 1, 2].map(i => M[i][k] + (i === k ? 1 : 0));
    const u = unit(v);
    const j = u.findIndex(x => Math.abs(x) > 1e-6);
    return { t: Math.PI, u: u[j] < 0 ? u.map(x => -x) : u };
  }

  // all products of the given rotations
  function closure(gens) {
    const key = M =>
      M.flat()
        .map(x => Math.round(x * 1000) || 0)
        .join();
    const L = [I];
    const at = new Map([[key(I), 0]]);
    for (let i = 0; i < L.length; i++)
      for (const g of gens) {
        const M = multiply3(g, L[i]);
        const k = key(M);
        if (!at.has(k)) {
          at.set(k, L.length);
          L.push(M);
        }
        if (L.length > 120) return null;
      }
    const g = new G.Group(L.length, (i, j) => at.get(key(multiply3(L[i], L[j]))), { lab: String });
    g.M = L;
    return g;
  }
  const phi = (1 + Math.sqrt(5)) / 2;
  const cyc = v => [v, [v[2], v[0], v[1]], [v[1], v[2], v[0]]];
  const signs = v => {
    let L = [v];
    for (let i = 0; i < 3; i++) if (v[i]) L = L.flatMap(w => [w, w.map((x, j) => (j === i ? -x : x))]);
    return L;
  };
  const TET = [
    [1, 1, 1],
    [1, -1, -1],
    [-1, 1, -1],
    [-1, -1, 1]
  ];
  const CUBE = signs([1, 1, 1]);
  const OCT = cyc([1, 0, 0]).flatMap(signs);
  const ICO = cyc([0, 1, phi]).flatMap(signs);
  const DOD = [...CUBE, ...cyc([0, 1 / phi, phi]).flatMap(signs)];

  // the faces of the convex hull of the points V
  function faces(V) {
    const out = new Map();
    for (let i = 0; i < V.length; i++)
      for (let j = 0; j < i; j++)
        for (let k = 0; k < j; k++) {
          let n = cross3(
            V[j].map((x, a) => x - V[i][a]),
            V[k].map((x, a) => x - V[i][a])
          );
          if (len(n) < 1e-6) continue;
          n = unit(n);
          let d = dot(n, V[i]);
          if (d < 0) {
            n = n.map(x => -x);
            d = -d;
          }
          if (V.some(v => dot(n, v) > d + 1e-6)) continue;
          const F = V.map((v, a) => a).filter(a => Math.abs(dot(n, V[a]) - d) < 1e-6);
          const key = F.join();
          if (out.has(key)) continue;
          const c = [0, 1, 2].map(a => F.reduce((s, f) => s + V[f][a], 0) / F.length);
          const e = unit(V[F[0]].map((x, a) => x - c[a]));
          const f = cross3(n, e);
          const ang = a => {
            const w = V[a].map((x, b) => x - c[b]);
            return Math.atan2(dot(w, f), dot(w, e));
          };
          out.set(
            key,
            F.sort((a, b) => ang(a) - ang(b))
          );
        }
    return [...out.values()];
  }
  const SHAPES = {
    T: { V: TET, gens: [rot([1, 1, 1], (2 * Math.PI) / 3), rot([0, 0, 1], Math.PI)] },
    O: { gens: [rot([0, 0, 1], Math.PI / 2), rot([1, 0, 0], Math.PI / 2)] },
    Y: { gens: [rot([0, 1, phi], (2 * Math.PI) / 5), rot([1, 1, 1], (2 * Math.PI) / 3)] }
  };
  const gon = [
    '',
    '',
    '',
    'triangle',
    'square',
    'pentagon',
    'hexagon',
    'heptagon',
    'octagon',
    'nonagon',
    'decagon'
  ];
  const name = n => gon[n] || `${n}-gon`;

  // the rotations of a regular n-gon, with flip also the half turns about its axes
  function polygon(n, flip) {
    const V =
      n === 2
        ? [
            [1, 0.62, 0],
            [-1, 0.62, 0],
            [-1, -0.62, 0],
            [1, -0.62, 0]
          ]
        : Array.from({ length: n }, (_, i) => {
            const t = Math.PI / 2 + (2 * Math.PI * i) / n + (n === 4 ? Math.PI / 4 : 0);
            return [Math.cos(t), Math.sin(t), 0];
          });
    const u = n === 2 ? [1, 0, 0] : n === 4 ? [0, 1, 0] : [0, 1, 0];
    return {
      V,
      flat: true,
      turn: !flip,
      gens: [rot([0, 0, 1], (2 * Math.PI) / n), ...(flip ? [rot(u, Math.PI)] : [])]
    };
  }
  const cache = new WeakMap();
  function of(g) {
    // the shapes whose rotation group is isomorphic to g
    if (cache.has(g)) return cache.get(g);
    const out = [];
    cache.set(g, out);
    const n = g.n;
    if (n < 2 || n > 60) return out;
    const cy = G.isCyclic(g);
    const add = (key, label, X) => {
      const R = closure(X.gens);
      if (R && R.n === n && G.isomorphic(g, R)) out.push({ key, label, X: { ...X, R } });
    };
    if (cy && n > 2 && n <= 24) add('gon', `Rotations of a ${name(n)}`, polygon(n, false));
    if (n === 2)
      add('gon', 'Half turn', {
        V: [
          [1, 0.62, 0],
          [-0.4, 0.62, 0],
          [-1, -0.62, 0],
          [0.4, -0.62, 0]
        ],
        flat: true,
        turn: true,
        gens: [rot([0, 0, 1], Math.PI)]
      });
    if (n % 2 === 0 && n > 2 && n <= 48 && !cy)
      add(
        'gon',
        n === 4 ? 'Symmetries of a rectangle' : `Symmetries of a ${name(n / 2)}`,
        polygon(n / 2, true)
      );
    if (n === 12 && !out.length) add('solid', 'Rotations of a tetrahedron', { V: TET, gens: SHAPES.T.gens });
    if (n === 24) {
      add('solid', 'Rotations of a cube', { V: CUBE, gens: SHAPES.O.gens, diag: true });
      add('solid2', 'Rotations of an octahedron', { V: OCT, gens: SHAPES.O.gens });
    }
    if (n === 60) {
      add('solid', 'Rotations of an icosahedron', { V: ICO, gens: SHAPES.Y.gens });
      add('solid2', 'Rotations of a dodecahedron', { V: DOD, gens: SHAPES.Y.gens });
    }
    return out;
  }
  function fitIso(g, X) {
    // an isomorphism to the rotations. For a polygon we want the first generator to be the smallest turn
    if (X.iso) return X.iso;
    const R = X.R;
    let L = X.flat ? G.homs(g, R, { iso: true, cap: 200000 }) : G.homs(g, R, { iso: true, first: true });
    if (X.flat && L.length > 1) {
      const a = g.gens[0];
      const good = f => {
        const { t, u } = axis(R.M[f[a]]);
        return u[2] > 0.9 ? t : u[2] < -0.9 ? 9 - t : 20 + (Math.abs(u[1]) > 0.99 ? 0 : 1);
      };
      const b = g.gens[1];
      const flat = f => (b === undefined ? 0 : Math.abs(axis(R.M[f[b]]).u[1]) > 0.99 ? 0 : 1);
      L = L.sort((p, q) => good(p) - good(q) || flat(p) - flat(q));
    }
    X.iso = Array.from(L[0], i => R.M[i]);
    // number the corners so that the permutation in the name of an element is what it does to them
    const V = X.V;
    const near = (a, b) => len(a.map((x, i) => x - b[i])) < 1e-4;
    const same = (a, b) =>
      near(a, b) ||
      (X.diag &&
        near(
          a,
          b.map(x => -x)
        ));
    X.num = V.map((v, i) => i + 1);
    if (X.diag) {
      let k = 0;
      const N = [];
      V.forEach((v, i) => {
        const j = V.findIndex(w => same(v, w));
        N[i] = j < i ? N[j] : ++k;
      });
      X.num = N;
    }
    const d = X.diag ? 4 : V.length;
    if (g.perms && g.perms[0].length === d) {
      const num = V.map(v => {
        for (let k = 0; k < d; k++)
          if (g.perms.every((p, x) => p[k] !== k || same(mv(X.iso[x], v), v))) return k + 1;
        return 0;
      });
      if (num.every(Boolean) && new Set(num).size === d) X.num = num;
    }
    return X.iso;
  }
  const NAMES = (t, u, X) => {
    if (X.flat && !X.turn && Math.abs(u[2]) < 0.5) return 'reflection';
    const d = Math.round((t * 1800) / Math.PI) / 10;
    return d === 180 ? 'half turn' : `turn by ${d}°`;
  };

  // the turning shape with a button for each element
  function draw(o, box, S) {
    const { el, math, typeset } = Calc;
    const X = S.X;
    const g = o.g;
    const iso = fitIso(g, X);
    const F = X.flat ? [X.V.map((_, i) => i)] : (X.F = X.F || faces(X.V));
    const D = (o.geo = o.geo || {});
    const W = 280;
    const st = (D[S.key] = D[S.key] || {
      at: 0,
      view: X.flat ? rot([1, 0, 0], -0.0) : multiply3(rot([1, 0, 0], -1.15), rot([0, 0, 1], 0.5)),
      last: null
    });
    const R = Math.max(...X.V.map(len));
    const k = (W * 0.37) / R;
    const V = svgNode('svg', { width: W, height: W, class: 'solid', role: 'img', 'aria-label': S.label });
    const note = el('div', { className: 'mv' });
    const list = el('div', { className: 'els' });
    V.style.touchAction = 'none';
    V.style.cursor = X.flat ? 'default' : 'grab';
    note.setAttribute('aria-live', 'polite');
    const P = v => {
      const [x, y, z] = mv(st.view, v);
      const s = 1 / (1 - z / (R * 7));
      return [W / 2 + x * k * s, W / 2 - y * k * s, z];
    };
    const col = i => `oklch(.86 .085 ${((i * 360) / Math.max(F.length, 1) + 40) % 360})`;
    const paint = (M, ax) => {
      const Q = X.V.map(v => mv(M, v));
      const p = Q.map(P);
      const out = [];
      if (X.flat)
        out.push(
          svgNode('polygon', {
            points: X.V.map(v => P(v).slice(0, 2).join()).join(' '),
            fill: 'none',
            stroke: '#c9cdd0',
            'stroke-width': 1.5,
            'stroke-dasharray': '4 4'
          })
        );
      if (ax) {
        const a = P(ax.map(x => x * R * 1.28));
        const b = P(ax.map(x => -x * R * 1.28));
        if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 8)
          out.push(
            svgNode('line', {
              x1: a[0],
              y1: a[1],
              x2: b[0],
              y2: b[1],
              stroke: '#BA0C2F',
              'stroke-width': 1.7,
              'stroke-dasharray': '6 5'
            })
          );
        else out.push(svgNode('circle', { cx: a[0], cy: a[1], r: 4, fill: '#BA0C2F' }));
      }
      const L = F.map((f, i) => {
        const n = cross3(
          p[f[1]].map((x, a) => x - p[f[0]][a]),
          p[f[2]].map((x, a) => x - p[f[0]][a])
        );
        return { f, i, z: f.reduce((s, v) => s + p[v][2], 0) / f.length, front: n[2] < 0 };
      }).sort((a, b) => a.z - b.z);
      for (const { f, i, front } of L) {
        if (!X.flat && !front) continue;
        out.push(
          svgNode('polygon', {
            points: f.map(v => p[v].slice(0, 2).join()).join(' '),
            fill: X.flat ? (front ? 'var(--mid, #bfe3e6)' : 'oklch(.86 .09 75)') : col(i),
            'fill-opacity': X.flat ? 0.92 : 0.95,
            stroke: '#3a4a50',
            'stroke-width': 1.6,
            'stroke-linejoin': 'round'
          })
        );
        if (X.turn)
          f.forEach((v, j) => {
            const a = p[v];
            const b = p[f[(j + 1) % f.length]];
            const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
            const t = Math.atan2(b[1] - a[1], b[0] - a[0]);
            const q = e => `${m[0] + 9 * Math.cos(t + e)},${m[1] + 9 * Math.sin(t + e)}`;
            out.push(
              svgNode('polyline', {
                points: `${q(2.6)} ${m} ${q(-2.6)}`,
                fill: 'none',
                stroke: '#3a4a50',
                'stroke-width': 1.8
              })
            );
          });
      }
      const seen = new Set(X.flat ? X.V.keys() : L.filter(x => x.front).flatMap(x => x.f));
      if (X.V.length <= 24)
        for (const v of seen) {
          const [x, y] = p[v];
          out.push(
            svgNode('circle', { cx: x, cy: y, r: 11, fill: '#fff', stroke: '#3a4a50', 'stroke-width': 1.3 })
          );
          const t = svgNode('text', {
            x,
            y: y + 5,
            'text-anchor': 'middle',
            'font-size': 14,
            fill: '#1E1E1E'
          });
          t.textContent = X.num[v];
          out.push(t);
        }
      V.replaceChildren(...out);
    };
    let anim = 0;
    const show = () => {
      for (const b of list.children)
        b.classList.toggle('on', b.cls ? b.cls.includes(st.x || 0) : +b.dataset.x === (st.x || 0));
      note.replaceChildren(
        ...(st.last
          ? [Calc.math(st.last.t)].flatMap(Calc.rich)
          : [el('span', { className: 'soft', textContent: '\u00a0' })])
      );
      typeset(note);
    };
    const go = x => {
      cancelAnimationFrame(anim);
      const M0 = iso[st.at];
      const { t, u } = axis(iso[x]);
      const t0 = performance.now();
      const T = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 350 + 260 * t;
      const from = st.at;
      const to = g.mul(x, from);
      const lab = i => {
        const l = g.label(i);
        return /^[^+ ]*$/.test(l) || /^\(.*\)$/.test(l) ? l : `(${l})`;
      };
      st.at = to;
      st.x = x;
      st.last = {
        t:
          from && x
            ? `${lab(x)} \\cdot ${lab(from)} = ${g.label(to)}`
            : x
              ? `${g.label(x)}:\\ \\text{${NAMES(t, u, X).replace('°', '')}${/by/.test(NAMES(t, u, X)) ? '}^\\circ' : '}'}`
              : '1'
      };
      show();
      const f = now => {
        const a = Math.min(1, (now - t0) / T);
        const e = a * a * (3 - 2 * a);
        paint(a < 1 ? multiply3(rot(u, t * e), M0) : iso[to], a < 1 && t ? u : null);
        if (a < 1 && V.isConnected) anim = requestAnimationFrame(f);
      };
      anim = requestAnimationFrame(f);
    };
    const home = () => {
      cancelAnimationFrame(anim);
      st.at = 0;
      st.x = 0;
      st.last = null;
      paint(I);
      show();
    };
    if (!X.flat)
      V.onpointerdown = e => {
        e.stopPropagation();
        e.preventDefault();
        let p = [e.clientX, e.clientY];
        const mvf = v => {
          const dx = v.clientX - p[0];
          const dy = v.clientY - p[1];
          p = [v.clientX, v.clientY];
          st.view = multiply3(multiply3(rot([0, 1, 0], dx * 0.011), rot([1, 0, 0], dy * 0.011)), st.view);
          paint(iso[st.at]);
        };
        const up = () => {
          removeEventListener('pointermove', mvf);
          removeEventListener('pointerup', up);
        };
        addEventListener('pointermove', mvf);
        addEventListener('pointerup', up);
      };
    const many = g.n > 24;
    const L = many ? G.classes(g).map(c => [c[0], c.length, c]) : G.all(g).map(x => [x, 1]);
    for (const [x, c, all] of L) {
      const b = el(
        'button',
        {},
        Calc.math(x ? g.label(x) : '1'),
        many && c > 1 ? el('span', { className: 'soft', textContent: ` ×${c}` }) : ''
      );
      b.dataset.x = x;
      b.cls = all;
      b.onclick = () => (x ? go(all && c > 1 ? all[Math.floor(Math.random() * c)] : x) : home());
      b.onpointerdown = e => e.stopPropagation();
      list.append(b);
    }
    box.append(el('div', { className: 'title', textContent: S.label }), V, note, list);
    paint(iso[st.at]);
    show();
  }
  // ---------- the Cayley graph: an arrow from x to xs for each generator s ----------
  // the Cayley graph, with an arrow color for each generator
  function cayley(o, box) {
    const { el, math } = Calc;
    const g = o.g;
    const W = 300;
    const gens = [...g.gens].sort((a, b) => g.ord[b] - g.ord[a]).slice(0, 4);
    const a = gens[0] || 0;
    const orbit = x => {
      const L = [x];
      for (let y = g.mul(x, a); y !== x; y = g.mul(y, a)) L.push(y);
      return L;
    };
    const seen = new Set();
    const C = [];
    const pos = [];
    for (const x of G.all(g))
      if (!seen.has(x)) {
        const L = orbit(x);
        L.forEach(y => seen.add(y));
        C.push(L);
      }
    const m = C[0].length;
    const c = C.length;
    const turn = i => Math.PI / 2 - (2 * Math.PI * i) / m;
    if (gens[1] !== undefined && c === 2) {
      const L = C[1];
      const s = g.mul(0, gens[1]);
      const k = L.indexOf(s);
      const back = g.mul(g.mul(a, gens[1]), 0);
      const dir = L[(k + 1) % m] === back ? 1 : -1;
      C[1] = L.map((_, i) => L[(((k + dir * i) % m) + m) % m]);
    }
    C.forEach((L, j) =>
      L.forEach((x, i) => {
        const t = turn(i);
        if (c === 1) pos[x] = [W / 2 + 118 * Math.cos(t), W / 2 - 118 * Math.sin(t)];
        else if (c === 2) {
          const r = j ? 60 : 124;
          pos[x] = [W / 2 + r * Math.cos(t), W / 2 - r * Math.sin(t)];
        } else {
          const u = Math.PI / 2 - (2 * Math.PI * j) / c;
          const R = 122 - Math.min(46, 260 / c);
          const r = m === 1 ? 0 : Math.min(40, R * Math.sin(Math.PI / c) * 0.74);
          pos[x] = [W / 2 + R * Math.cos(u) + r * Math.cos(t), W / 2 - R * Math.sin(u) - r * Math.sin(t)];
        }
      })
    );
    const V = svgNode('svg', {
      width: W,
      height: W,
      class: 'solid',
      role: 'img',
      'aria-label': 'Cayley graph'
    });
    const col = ['#007A86', '#BA0C2F', '#8a5a00', '#6a3fa0'];
    const small = g.n > 24 ? 4 : g.n > 12 ? 8 : 13;
    gens.forEach((s, k) => {
      for (const x of G.all(g)) {
        const y = g.mul(x, s);
        const two = g.ord[s] === 2;
        if (two && y < x) continue;
        const [p, q] = [pos[x], pos[y]];
        const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
        const u = [(q[0] - p[0]) / d, (q[1] - p[1]) / d];
        const e = [q[0] - u[0] * (small + 2), q[1] - u[1] * (small + 2)];
        const n = [-u[1], u[0]];
        V.append(
          svgNode('line', {
            x1: p[0],
            y1: p[1],
            x2: e[0],
            y2: e[1],
            stroke: col[k],
            'stroke-width': 1.6,
            'stroke-opacity': 0.8
          })
        );
        if (!two && d > 2 * small + 8)
          V.append(
            svgNode('polygon', {
              points: [
                e,
                [e[0] - u[0] * 8 + n[0] * 4, e[1] - u[1] * 8 + n[1] * 4],
                [e[0] - u[0] * 8 - n[0] * 4, e[1] - u[1] * 8 - n[1] * 4]
              ]
                .map(v => v.join())
                .join(' '),
              fill: col[k]
            })
          );
      }
    });
    const uni = t =>
      t
        .replace(/\^\{([^}]*)\}/g, (_, e) => [...e].map(d => (d === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[d])).join(''))
        .replace(/\\,/g, '')
        .replace(/[{}]/g, '')
        .replace(/-/g, '−');
    for (const x of G.all(g)) {
      const [p, q] = pos[x];
      const l = uni(g.label(x));
      V.append(
        svgNode('circle', { cx: p, cy: q, r: small, fill: x ? '#fff' : '#e3f4f5', stroke: '#3a4a50' })
      );
      if (small > 9 && l.length < 5) {
        const t = svgNode('text', {
          x: p,
          y: q + 4,
          'text-anchor': 'middle',
          'font-size': l.length > 3 ? 9 : 12,
          'font-style': 'italic',
          fill: '#1E1E1E'
        });
        t.textContent = l;
        V.append(t);
      }
    }
    const key = el(
      'div',
      { className: 'ckey' },
      ...gens.map((s, k) => {
        const e = el('span', {}, math(g.label(s)));
        e.style.color = col[k];
        return e;
      })
    );
    box.append(el('div', { className: 'title', textContent: 'Cayley graph' }), V, key);
  }
  window.Realize = { of: g => of(g), draw, cayley };
})();
