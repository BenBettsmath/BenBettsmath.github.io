// A plane curve f = 0 in a round window. Scrolling zooms in to the tangent lines at the center and out to the directions at infinity,
// and the terms of f fade when they stop mattering at that scale.
(() => {
  const T = p => Object.keys(p).map(k => [...k.split(',').map(Number), p[k]]);

  // p + c q, for polynomials in x and y stored as { "i,j": coefficient }
  const add = (p, q, c = 1) => {
    const r = { ...p };
    for (const k in q) {
      r[k] = (r[k] || 0) + c * q[k];
      if (Math.abs(r[k]) < 1e-12) delete r[k];
    }
    return r;
  };

  // the product of two such polynomials
  const mul = (p, q) => {
    const r = {};
    for (const a in p)
      for (const b in q) {
        const [i, j] = a.split(',').map(Number);
        const [k, l] = b.split(',').map(Number);
        const m = i + k + ',' + (j + l);
        r[m] = (r[m] || 0) + p[a] * q[b];
        if (!r[m]) delete r[m];
      }
    return r;
  };

  // the partial derivative, v = 0 for x and v = 1 for y
  const d = (p, v) => {
    const r = {};
    for (const [i, j, c] of T(p)) {
      const e = v ? j : i;
      if (e) r[v ? i + ',' + (j - 1) : i - 1 + ',' + j] = c * e;
    }
    return r;
  };
  const at = (p, x, y) => T(p).reduce((s, [i, j, c]) => s + c * x ** i * y ** j, 0);
  const deg = p => Math.max(0, ...T(p).map(t => t[0] + t[1]));

  // the polynomial moved so that the point (a, b) is the origin
  function shift(p, a, b) {
    if (!a && !b) return p;

    const r = {};
    let mx = 0;
    for (const [i, j, c] of T(p))
      for (let k = 0; k <= i; k++)
        for (let l = 0; l <= j; l++) {
          const m = k + ',' + l;
          r[m] = (r[m] || 0) + c * binomial(i, k) * binomial(j, l) * a ** (i - k) * b ** (j - l);
        }
    for (const k in r) mx = Math.max(mx, Math.abs(r[k]));
    for (const k in r) if (Math.abs(r[k]) < 1e-9 * mx) delete r[k];
    return r;
  }

  // reads a polynomial from its LaTeX text
  function parse(s) {
    s = s.replace(/[−–]/g, '-').replace(/\s/g, '');
    let i = 0;
    const E = () => {
      let r = s[i] === '-' ? (i++, add({}, M(), -1)) : (s[i] === '+' && i++, M());
      while (s[i] === '+' || s[i] === '-') {
        const c = s[i++] === '+' ? 1 : -1;
        r = add(r, M(), c);
      }
      return r;
    };
    const M = () => {
      let r = F();
      while (i < s.length && /[*xy(\d]/.test(s[i])) {
        if (s[i] === '*') i++;
        r = mul(r, F());
      }
      return r;
    };
    const F = () => {
      let r;
      if (s[i] === '(') {
        i++;
        r = E();
        if (s[i++] !== ')') throw 0;
      } else if (/[xy]/.test(s[i] || '')) r = s[i++] === 'x' ? { '1,0': 1 } : { '0,1': 1 };
      else {
        const m = /^\d+(\/\d+)?/.exec(s.slice(i));
        if (!m) throw 0;
        i += m[0].length;
        const [a, b] = m[0].split('/');
        r = +a ? { '0,0': b ? a / b : +a } : {};
      }
      if (s[i] === '^') {
        i++;
        const m = /^\d+/.exec(s.slice(i));
        if (!m || +m[0] > 14) throw 0;
        i += m[0].length;
        let q = { '0,0': 1 };
        for (let k = 0; k < +m[0]; k++) q = mul(q, r);
        r = q;
      }
      return r;
    };
    const r = E();
    if (i < s.length) throw 0;
    return r;
  }
  const num = (x, p = 2) => {
    const r = Math.abs(x) > 1e-12 && Math.abs(x) < 0.01 ? +x.toPrecision(2) : +x.toFixed(p);
    return String(Object.is(r, -0) ? 0 : r);
  };
  const mono = (i, j, u, v) =>
    (i ? u + (i > 1 ? `^{${i}}` : '') : '') + (j ? v + (j > 1 ? `^{${j}}` : '') : '');

  // the terms of p in LaTeX, highest degree first, as [text, degree, coefficient]. u and v name the coordinates
  const terms = (p, u, v) => {
    let L = T(p).sort((a, b) => b[0] + b[1] - a[0] - a[1] || b[0] - a[0]);
    const s = L.length && L[0][2] < 0 ? -1 : 1;
    return L.map(([i, j, c], n) => {
      c *= s;
      const m = mono(i, j, u, v);
      const a = num(Math.abs(c));
      return [(c < 0 ? '-' : n ? '+' : '') + (a === '1' && m ? '' : a) + m, i + j, c];
    });
  };
  // the real lines in a form of degree m, with how often each occurs, and the number of the others
  function lines(L, u, v) {
    const m = Math.max(...L.map(t => t[0] + t[1]));
    const c = Array(m + 1).fill(0);
    if (!m) return '';
    L.forEach(([, j, k]) => {
      c[m - j] = k;
    });
    let up = 0;
    while (c.length && Math.abs(c[0]) < 1e-9) {
      c.shift();
      up++;
    }
    const out = up ? [[`${u} = 0`, up]] : [];
    const re = [];
    let im = 0;
    for (const [a, b] of c.length > 1 ? Pictures.rootsOf([...c].reverse().map(String)) : []) {
      if (Math.abs(b) > 0.012 * (1 + Math.abs(a))) {
        im++;
        continue;
      }
      const q = re.find(r => Math.abs(r[0] - a) < 0.02 * (1 + Math.abs(a)));
      if (q) q[1]++;
      else re.push([a, 1]);
    }
    re.sort((a, b) => a[0] - b[0]).forEach(([a, k]) =>
      out.push([
        Math.abs(a) < 2e-3
          ? `${v} = 0`
          : `${v} = ${num(a) === '1' ? '' : num(a) === '-1' ? '-' : num(a)}${u}`,
        k
      ])
    );
    return out
      .map(([t, k]) => t + (k > 1 ? `\\ (${k}\\times)` : ''))
      .concat(im ? [`${im}\\text{ complex}`] : [])
      .join(',\\ ');
  }

  // where to center when (x, y) is clicked: a simple rational point or a singular point of the curve nearby, or else its closest point
  function nearest(f, x, y, s) {
    const fx = d(f, 0);
    const fy = d(f, 1);
    const X = d(fx, 0);
    const Y = d(fx, 1);
    const Z = d(fy, 1);
    const snap = v => {
      for (let q = 1; q < 13; q++) {
        const r = Math.round(v * q) / q;
        if (Math.abs(v - r) < 1e-3) return r;
      }
      return v;
    };
    let a = x,
      b = y;
    for (let q = 1; q < 5; q++) {
      const r = [Math.round(x * q) / q, Math.round(y * q) / q];
      if (
        Math.hypot(r[0] - x, r[1] - y) < 0.1 * s &&
        Math.abs(at(f, ...r)) < 1e-9 &&
        (Math.abs(at(fx, ...r)) + Math.abs(at(fy, ...r)) < 1e-9 || Math.hypot(r[0] - x, r[1] - y) < 0.05 * s)
      )
        return r;
    }
    for (let i = 0; i < 40; i++) {
      const g = [at(fx, a, b), at(fy, a, b)];
      const H = [at(X, a, b), at(Y, a, b), at(Z, a, b)];
      const D = H[0] * H[2] - H[1] ** 2;
      if (Math.abs(D) < 1e-14) break;
      a -= (H[2] * g[0] - H[1] * g[1]) / D;
      b -= (H[0] * g[1] - H[1] * g[0]) / D;
    }
    if (isFinite(a + b) && Math.hypot(a - x, b - y) < 0.12 * s) {
      const q = [snap(a), snap(b)];
      if (Math.abs(at(f, ...q)) < 1e-6) return q;
    }
    a = x;
    b = y;
    for (let i = 0; i < 60; i++) {
      const g = [at(fx, a, b), at(fy, a, b)];
      const q = g[0] ** 2 + g[1] ** 2;
      const v = at(f, a, b);
      if (q < 1e-24) break;
      a -= (v * g[0]) / q;
      b -= (v * g[1]) / q;
    }
    return isFinite(a + b) && Math.hypot(a - x, b - y) < 0.35 * s ? [a, b] : [x, y];
  }
  const pixel = {};
  const rgb = s =>
    pixel[s] ||
    (pixel[s] = (e => {
      e.fillStyle = s;
      e.fillRect(0, 0, 1, 1);
      return e.getImageData(0, 0, 1, 1).data;
    })(document.createElement('canvas').getContext('2d', { willReadFrequently: true })));

  // colors each pixel by its distance to the curve, which is about |f| / |grad f|
  function plot(q, st, cv, ok) {
    const N = cv.width;
    const c = cv.getContext('2d');
    const im = c.createImageData(N, N);
    const L = T(q);
    const mx = Math.max(...L.map(([i, j, k]) => Math.abs(k) * st.s ** (i + j)));
    const Q = L.map(([i, j, k]) => [i, j, (k * st.s ** (i + j)) / mx]).filter(t => Math.abs(t[2]) > 1e-9);
    const D = Math.max(...Q.map(t => Math.max(t[0], t[1]))) + 1;
    const A = rgb(ok(0.5, 0.15, st.h));
    const B = rgb(ok(0.93, 0.05, st.h));
    const X = new Float64Array(D + 1);
    const Y = new Float64Array(D + 1);
    const px = 2 / N;
    const wd = N / 190;
    X[0] = Y[0] = 1;
    for (let r = 0; r < N; r++) {
      const y = 1 - (r + 0.5) * px;
      for (let k = 1; k <= D; k++) Y[k] = Y[k - 1] * y;
      for (let s = 0; s < N; s++) {
        const x = (s + 0.5) * px - 1;
        for (let k = 1; k <= D; k++) X[k] = X[k - 1] * x;
        let f = 0,
          fx = 0,
          fy = 0;
        for (const [i, j, k] of Q) {
          f += k * X[i] * Y[j];
          if (i) fx += k * i * X[i - 1] * Y[j];
          if (j) fy += k * j * X[i] * Y[j - 1];
        }
        const t = Math.max(0, Math.min(1, wd + 0.5 - Math.abs(f) / (Math.hypot(fx, fy) + 1e-300) / px));
        const o = (r * N + s) * 4;
        const b = f > 0 ? B : [255, 255, 255];
        for (let e = 0; e < 3; e++) im.data[o + e] = b[e] + (A[e] - b[e]) * t;
        im.data[o + 3] = 255;
      }
    }
    c.putImageData(im, 0, 0);
    c.strokeStyle = '#0000002b';
    c.lineWidth = 1;
    const ox = ((1 - st.p[0] / st.s) * N) / 2;
    const oy = ((1 + st.p[1] / st.s) * N) / 2;
    c.beginPath();
    c.moveTo(ox, 0);
    c.lineTo(ox, N);
    c.moveTo(0, oy);
    c.lineTo(N, oy);
    c.stroke();
    const u = 10 ** Math.floor(Math.log10(st.s));
    const tx = ox + ((u / st.s) * N) / 2;
    if (tx > 30 && tx < N - 30 && oy > 0 && oy < N - 26) {
      c.fillStyle = '#5b625c';
      c.font = N / 19 + 'px serif';
      c.textAlign = 'center';
      c.beginPath();
      c.moveTo(tx, oy - 5);
      c.lineTo(tx, oy + 5);
      c.stroke();
      c.fillText(
        u >= 0.01 && u <= 100
          ? String(+u.toPrecision(3))
          : '10' +
              [...String(Math.round(Math.log10(u)))].map(d => (d === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[d])).join(''),
        tx,
        oy + N / 17
      );
    }
    if (!('0,0' in q)) {
      c.fillStyle = '#fff';
      c.strokeStyle = ok(0.42, 0.14, st.h);
      c.lineWidth = N / 110;
      c.beginPath();
      c.arc(N / 2, N / 2, N / 58, 0, 7);
      c.fill();
      c.stroke();
    }
  }

  // the round window of a plane curve, with zooming and dragging
  function draw(o, s, f, api) {
    const C = Calc;
    const el = C.el;
    const V = o.ring.vars.map(v => v.replace(/_(\d+)/, '_{$1}'));
    const key = JSON.stringify(f);
    const st = (s.cv = s.cv && s.cv.key === key ? s.cv : { key, p: [0, 0], s: s.cv ? s.cv.s : 2.4 });
    st.h = s.h;
    const cv = el('canvas', { width: 480, height: 480, className: 'curve' });
    const eq = el('div', { className: 'ceq' });
    const tab = el('div', { className: 'ctab' });
    const box = el('div', {}, cv, eq, tab);
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', `The curve ${o.name}`);
    const again = () => {
      const q = shift(f, ...st.p);
      const here = !st.p[0] && !st.p[1];
      const [u, v] = here ? V : ['u', 'v'];
      const E = T(q);
      const lo = Math.min(...E.map(t => t[0] + t[1]));
      const hi = Math.max(...E.map(t => t[0] + t[1]));
      const L = terms(q, u, v);
      const mx = Math.max(...L.map(t => Math.abs(t[2]) * st.s ** t[1]));
      plot(q, st, cv, api.ok);
      eq.replaceChildren(
        ...L.flatMap(([t, d, c]) => {
          const e = el('span', {}, C.math(t));
          const r = (Math.abs(c) * st.s ** d) / mx;
          e.style.opacity = Math.max(0.13, Math.min(1, 1 + Math.log10(r) / 2.2));
          return [e, ' '];
        }),
        ...C.rich(C.math('= 0'))
      );
      eq.hidden = here && L.every(t => (Math.abs(t[2]) * st.s ** t[1]) / mx > 0.02);
      const a = `(${st.p.map(x => num(x)).join(',\\ ')})`;
      const far = st.s > 60;
      const R = far
        ? [
            [
              'at infinity',
              lines(
                E.filter(t => t[0] + t[1] === hi),
                u,
                v
              )
            ]
          ]
        : lo
          ? [
              [
                `tangent at \\(${a}\\)`,
                lines(
                  E.filter(t => t[0] + t[1] === lo),
                  u,
                  v
                )
              ],
              ...(lo > 1 ? [['multiplicity', String(lo)]] : [])
            ]
          : [['center', a]];
      if (!here)
        R.push([
          '',
          `u = ${V[0]} ${st.p[0] > 0 ? '-' : '+'} ${num(Math.abs(st.p[0]))},\\ v = ${V[1]} ${st.p[1] > 0 ? '-' : '+'} ${num(Math.abs(st.p[1]))}`
        ]);
      const moved = st.p[0] || st.p[1] || Math.abs(Math.log(st.s / 2.4)) > 0.2;
      const back = moved
        ? el('button', {
            className: 'rs',
            textContent: 'reset view',
            onclick: () => {
              st.p = [0, 0];
              st.s = 2.4;
              again();
            }
          })
        : '';
      if (back) back.onpointerdown = e => e.stopPropagation();
      tab.replaceChildren(
        el(
          'table',
          { className: 't' },
          ...R.map(([l, x]) =>
            el('tr', {}, el('td', { className: 'l' }, l), el('td', { className: 'v' }, C.math(x || '0')))
          )
        ),
        back
      );
      C.typeset(box);
    };
    cv.addEventListener(
      'wheel',
      e => {
        e.preventDefault();
        e.stopPropagation();
        st.s = Math.min(2e3, Math.max(4e-4, st.s * Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.004)));
        again();
      },
      { passive: false }
    );
    cv.onpointerdown = e => {
      if (e.button) return;
      e.stopPropagation();
      e.preventDefault();
      api.close();
      api.pick(o);
      const p0 = [...st.p];
      const k = st.s / (120 * api.k);
      const r = cv.getBoundingClientRect();
      let on = false;
      api.track(
        e,
        v => {
          if (!on && Math.hypot(v.clientX - e.clientX, v.clientY - e.clientY) < 4) return;
          on = true;
          st.p = [p0[0] - (v.clientX - e.clientX) * k, p0[1] + (v.clientY - e.clientY) * k];
          again();
        },
        () => {
          if (!on) {
            st.p = nearest(
              f,
              st.p[0] + (e.clientX - r.left - r.width / 2) * k,
              st.p[1] - (e.clientY - r.top - r.height / 2) * k,
              st.s
            );
            again();
          }
        }
      );
    };
    again();
    if (o.param && o.param.at) {
      const i = el('input', { type: 'range', min: -300, max: 300, value: (st.t ?? 0.6) * 100 });
      const lab = el('span', {});
      const dot = el('span', { className: 'dot' });
      const put = () => {
        st.t = i.value / 100;
        const p = o.param.at(st.t);
        lab.textContent = `${o.param.vars[0]} = ${num(st.t)}`;
        const x = p && 50 + (50 * (p[0] - st.p[0])) / st.s;
        const y = p && 50 - (50 * (p[1] - st.p[1])) / st.s;
        dot.hidden = !p || Math.hypot(x - 50, y - 50) > 49;
        if (p) {
          dot.style.left = x + '%';
          dot.style.top = y + '%';
        }
      };
      const w = el('div', { className: 'cw' });
      cv.replaceWith(w);
      w.append(cv, dot);
      i.setAttribute('aria-label', o.param.vars[0]);
      i.oninput = put;
      i.onpointerdown = e => e.stopPropagation();
      eq.before(
        Object.assign(el('div', { className: 'par' }, lab, i), { onpointerdown: e => e.stopPropagation() })
      );
      put();
      cv.addEventListener('wheel', () => put());
      cv.addEventListener('pointerdown', () => {
        const f = () => {
          put();
        };
        const u = () => {
          removeEventListener('pointermove', f);
          removeEventListener('pointerup', u);
          setTimeout(put);
        };
        addEventListener('pointermove', f);
        addEventListener('pointerup', u);
      });
    }
    return box;
  }
  // ---------- the whole real projective plane: half a sphere seen from above, where opposite points of the edge are the same point ----------

  function homogeneous(o) {
    // the equation as a form in three variables, for a projective curve or the closure of an affine one: [i, j, k, coefficient]
    const V = o.ring.vars.map(v => v.replace('_', ''));
    const t =
      o.data.g.length === 1
        ? o.data.g[0]
            .replace(/\\,/g, '')
            .replace(/\\frac\{(-?\d+)\}\{(\d+)\}/g, '$1/$2')
            .replace(/\^\{(\d+)\}/g, '^$1')
            .replace(/_\{(\d+)\}/g, '$1')
            .replace(/[{}]/g, '')
        : null;
    if (o.proj && V.length === 3 && t === '0') return { F: [], n: 0 };
    if (!t || t === '0' || t === '1' || V.length !== (o.proj ? 3 : 2)) return null;
    const put = L => t.replace(new RegExp(V.join('|'), 'g'), m => `(${L[V.indexOf(m)]})`);
    try {
      const p = parse(put(['x', 'y', '1']));
      const n = o.proj ? deg(parse(put(['3x', '7x', '11x']))) : deg(p);
      return n > 0 && n < 13 ? { F: T(p).map(([i, j, c]) => [i, j, n - i - j, c]), n } : null;
    } catch (e) {
      return null;
    }
  }

  // rotation by t about the y-axis (a true) or the x-axis
  const about = (a, t) => {
    const c = Math.cos(t);
    const s = Math.sin(t);
    return a
      ? [
          [c, 0, s],
          [0, 1, 0],
          [-s, 0, c]
        ]
      : [
          [1, 0, 0],
          [0, c, -s],
          [0, s, c]
        ];
  };
  const UP = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1]
  ];
  const n0 = L => (L.length ? L[0][3] : 1);

  // the projective plane as a disc whose opposite boundary points are the same, with a projective curve in it
  function disc(o, s, D, api) {
    const C = Calc;
    const el = C.el;
    const V = o.ring.vars
      .map(v => v.replace(/_(\d+)/, '_{$1}'))
      .concat(o.proj ? [] : [['z', 'w', 'h', 't'].find(x => !o.ring.vars.some(v => v[0] === x))]);
    const key = JSON.stringify(D.F);
    const st = (s.disc = s.disc && s.disc.key === key ? s.disc : { key, M: UP });
    const cv = el('canvas', { width: 480, height: 480, className: 'curve' });
    const N = 480;
    const c = cv.getContext('2d');
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', `The projective curve ${o.name}`); // M takes the screen to the coordinates
    const paint = () => {
      const im = c.createImageData(N, N);
      const A = rgb(api.ok(0.5, 0.15, s.h));
      const B = rgb(api.ok(0.94, 0.045, s.h));
      const n = D.n;
      const M = st.M;
      const X = [[1], [1], [1]];
      const px = 2 / N;
      const near = (d, w) => Math.max(0, Math.min(1, w + 0.5 - d / px));
      const mix = (o, C, t) => {
        for (let e = 0; e < 3; e++) im.data[o + e] += (C[e] - im.data[o + e]) * t;
      };
      for (let r = 0; r < N; r++)
        for (let q = 0; q < N; q++) {
          const x = (q + 0.5) * px - 1;
          const y = 1 - (r + 0.5) * px;
          const h = x * x + y * y;
          const i4 = (r * N + q) * 4;
          if (h > 1) continue;
          const z = Math.sqrt(Math.max(1 - h, 1e-9));
          const Z = Math.max(z, 0.06);
          const w = [0, 1, 2].map(i => M[i][0] * x + M[i][1] * y + M[i][2] * z);
          for (let i = 0; i < 3; i++) for (let k = 1; k <= n; k++) X[i][k] = X[i][k - 1] * w[i];
          let f = 0;
          let g0 = 0;
          let g1 = 0;
          let g2 = 0;
          for (const [i, j, k, a] of D.F) {
            f += a * X[0][i] * X[1][j] * X[2][k];
            if (i) g0 += a * i * X[0][i - 1] * X[1][j] * X[2][k];
            if (j) g1 += a * j * X[0][i] * X[1][j - 1] * X[2][k];
            if (k) g2 += a * k * X[0][i] * X[1][j] * X[2][k - 1];
          }
          const gz = g0 * M[0][2] + g1 * M[1][2] + g2 * M[2][2];
          const gx = g0 * M[0][0] + g1 * M[1][0] + g2 * M[2][0] - (x / Z) * gz;
          const gy = g0 * M[0][1] + g1 * M[1][1] + g2 * M[2][1] - (y / Z) * gz;
          const base = n % 2 === 0 && f > 0 ? B : [255, 255, 255];
          for (let e = 0; e < 3; e++) im.data[i4 + e] = base[e] * (1 - 0.13 * h * h);
          im.data[i4 + 3] = 255;
          for (let i = 0; i < 3; i++) {
            const u = M[i][0] - (x / Z) * M[i][2];
            const v = M[i][1] - (y / Z) * M[i][2];
            const d = Math.abs(w[i]) / (Math.hypot(u, v) + 1e-12);
            if (i < 2) mix(i4, [150, 156, 160], 0.5 * near(d, 0.6));
            else mix(i4, [186, 12, 47], 0.85 * near(d, 1.3));
          }
          if (n) mix(i4, A, near(Math.abs(f) / (Math.hypot(gx, gy) + 1e-300), 2.5));
        }
      c.putImageData(im, 0, 0);
      // the three coordinate points, on whichever side we see
      c.font = 'italic 24px serif';
      c.textAlign = 'center';
      for (let i = 0; i < 3; i++) {
        const p = M[i];
        const s = p[2] < 0 ? -1 : 1;
        const x = N / 2 + ((s * p[0] * N) / 2) * 0.93;
        const y = N / 2 - ((s * p[1] * N) / 2) * 0.93;
        c.fillStyle = '#5b625c';
        c.beginPath();
        c.arc(x, y, 4, 0, 7);
        c.fill();
        c.fillText(V[i].replace(/[_{}]/g, '') + ' = 1', x + (x > N - 60 ? -34 : 34), y - 12);
      }
    };
    const turnTo = i => {
      st.M =
        i === 2
          ? UP
          : i === 1
            ? [
                [0, 1, 0],
                [0, 0, 1],
                [1, 0, 0]
              ]
            : [
                [0, 0, 1],
                [1, 0, 0],
                [0, 1, 0]
              ];
      paint();
    };
    cv.style.cursor = 'grab';
    cv.onpointerdown = e => {
      if (e.button) return;
      e.stopPropagation();
      e.preventDefault();
      api.close();
      api.pick(o);
      let p = [e.clientX, e.clientY],
        wait = 0;
      api.track(
        e,
        v => {
          const k = 1 / (120 * api.k);
          const a = (v.clientX - p[0]) * k;
          const b = (v.clientY - p[1]) * k;
          p = [v.clientX, v.clientY];
          st.M = multiply3(multiply3(st.M, about(1, -a)), about(0, -b));
          if (!wait)
            wait = requestAnimationFrame(() => {
              wait = 0;
              paint();
            });
        },
        () => {}
      );
    };
    const terms3 = [...D.F].sort((a, b) => b[0] - a[0] || b[1] - a[1]);
    const sg = n0(terms3) < 0 ? -1 : 1;
    const eq = terms3
      .map(([i, j, k, c], n) => {
        c *= sg;
        const m = [
          [V[0], i],
          [V[1], j],
          [V[2], k]
        ]
          .map(([v, e]) => (e ? v + (e > 1 ? `^{${e}}` : '') : ''))
          .join('');
        const a = num(Math.abs(c));
        return (c < 0 ? '-' : n ? '+' : '') + (a === '1' && m ? '' : a) + m;
      })
      .join(' ');
    const box = el(
      'div',
      {},
      cv,
      o.proj ? '' : el('div', { className: 'ceq' }, ...C.rich(C.math(eq + ' = 0'))),
      el(
        'div',
        { className: 'charts' },
        ...V.map((v, i) => {
          const b = el('button', {}, C.math(`${v} = 1`));
          b.onclick = () => turnTo(i);
          b.onpointerdown = e => e.stopPropagation();
          return b;
        }),
        el('span', { className: 'inf' }, C.math(`${V[2]} = 0`))
      )
    );
    paint();
    return box;
  }
  window.Curve = { parse, deg, draw, disc, homogeneous };
})();
