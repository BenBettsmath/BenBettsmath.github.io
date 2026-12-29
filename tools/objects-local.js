// Power series, power series rings, valuation rings, primes in number fields, Frobenius and symbolic powers.
(() => {
  const big = BigInt;

  // ---------- coefficients: fractions, or numbers mod p ----------
  const Q = {
    zero: [0n, 1n],
    one: [1n, 1n],
    from: (n, d = 1) => Q.fix(big(n), big(d)),
    fix: (n, d) => {
      if (d < 0n) {
        n = -n;
        d = -d;
      }
      const g = bigGcd(n, d) || 1n;
      return [n / g, d / g];
    },
    add: (a, b) => Q.fix(a[0] * b[1] + b[0] * a[1], a[1] * b[1]),
    mul: (a, b) => Q.fix(a[0] * b[0], a[1] * b[1]),
    neg: a => [-a[0], a[1]],
    inv: a => Q.fix(a[1], a[0]),
    is0: a => a[0] === 0n,
    tex: a => (a[1] === 1n ? String(a[0]) : `${a[0] < 0n ? '-' : ''}\\frac{${bigAbs(a[0])}}{${a[1]}}`),
    one1: a => a[0] === 1n && a[1] === 1n,
    neg1: a => a[0] === -1n && a[1] === 1n
  };

  // arithmetic mod p, with the same functions as Q
  const Fp = p => {
    const P = big(p);
    const m = x => ((x % P) + P) % P;
    const inv = a => {
      let r = 1n,
        b = a,
        e = P - 2n;
      while (e) {
        if (e & 1n) r = (r * b) % P;
        b = (b * b) % P;
        e >>= 1n;
      }
      return r;
    };
    return {
      p,
      zero: 0n,
      one: 1n,
      from: (n, d = 1) => {
        const y = m(big(d));
        if (!y) throw new Bad(`We cannot divide by \\(${p}\\) in characteristic \\(${p}\\).`);
        return m(m(big(n)) * inv(y));
      },
      add: (a, b) => (a + b) % P,
      mul: (a, b) => (a * b) % P,
      neg: a => m(-a),
      inv,
      is0: a => a === 0n,
      tex: a => String(a),
      one1: a => a === 1n,
      neg1: () => false
    };
  };

  // the rational n-th root of a fraction, or null
  const root = (c, n) => {
    const r = x => {
      if (x < 0n) return n % 2 ? (y => (y === null ? null : -y))(r(-x)) : null;
      let y = big(Math.round(Number(x) ** (1 / n)));
      for (const d of [-1n, 0n, 1n]) if (y + d >= 0n && (y + d) ** big(n) === x) return y + d;
      return null;
    };
    const a = r(c[0]);
    const b = r(c[1]);
    return a === null || b === null ? null : [a, b];
  };
  // ---------- truncated power series in one or two variables: Map from "i,j" to a coefficient, with i + j <= N ----------
  // power series over K in n variables, computed up to degree N
  const S = (K, N, n) => {
    const get = (f, k) => f.get(k) || K.zero;
    const put = (f, k, c) => {
      if (K.is0(c)) f.delete(k);
      else f.set(k, c);
    };
    const ex = k => k.split(',').map(Number);
    const konst = c => {
      const f = new Map();
      put(f, '0,0', c);
      return f;
    };
    const one = konst(K.one);
    const add = (f, g) => {
      const h = new Map(f);
      for (const [k, c] of g) put(h, k, K.add(get(h, k), c));
      return h;
    };
    const scale = (f, c) => {
      const h = new Map();
      for (const [k, x] of f) put(h, k, K.mul(x, c));
      return h;
    };
    const neg = f => scale(f, K.neg(K.one));
    const sub = (f, g) => add(f, neg(g));
    const mul = (f, g) => {
      const h = new Map();
      for (const [k, c] of f) {
        const [i, j] = ex(k);
        for (const [l, d] of g) {
          const [a, b] = ex(l);
          if (i + j + a + b > N) continue;
          const m = `${i + a},${j + b}`;
          put(h, m, K.add(get(h, m), K.mul(c, d)));
        }
      }
      return h;
    };
    const ord = f => {
      let m = Infinity;
      for (const k of f.keys()) {
        const [i, j] = ex(k);
        m = Math.min(m, i + j);
      }
      return m;
    };
    const c0 = f => get(f, '0,0');
    const sum = (g, coef) => {
      let r = new Map(),
        p = one;
      for (let k = 0; k <= N; k++) {
        r = add(r, scale(p, coef(k)));
        p = mul(p, g);
        if (!p.size) break;
      }
      return r;
    };
    const small = (g, what) => {
      if (!K.is0(c0(g))) throw new Bad(`${what} needs a power series with constant term \\(0\\).`);
    };
    const inv = f => {
      const c = c0(f);
      if (K.is0(c)) throw new Bad('Only a power series with nonzero constant term has an inverse.');
      const u = K.inv(c);
      const g = sub(one, scale(f, u));
      return scale(
        sum(g, () => K.one),
        u
      );
    };
    const down = (f, a) => {
      const h = new Map();
      for (const [k, c] of f) {
        const [i, j] = ex(k);
        if (i < a) return null;
        h.set(`${i - a},${j}`, c);
      }
      return h;
    };
    const div = (f, g) => {
      if (!g.size) throw new Bad('We cannot divide by \\(0\\).');
      if (!K.is0(c0(g))) return mul(f, inv(g));
      const a = n === 1 ? ord(g) : 0;
      if (!a) throw new Bad('The denominator should have a nonzero constant term.');
      const F = down(f, a);
      const H = down(g, a);
      if (!F)
        throw new Bad('This quotient has negative powers of the variable, so it is not a power series.');
      return mul(F, inv(H));
    };
    const pow = (f, a, b = 1) => {
      if (b === 1 && a >= 0) {
        let r = one,
          p = f,
          e = a;
        while (e) {
          if (e & 1) r = mul(r, p);
          p = mul(p, p);
          e >>= 1;
        }
        return r;
      }
      if (b === 1) return pow(inv(f), -a);
      if (K.p) {
        if (b % K.p === 0)
          throw new Bad(`This root does not exist as a power series in characteristic \\(${K.p}\\).`);
        if (!K.one1(c0(f)))
          throw new Bad(
            'In characteristic \\(p\\) we take roots of power series with constant term \\(1\\).'
          );
      }
      const c = c0(f);
      if (K.is0(c)) throw new Bad('We take roots of power series with nonzero constant term.');
      const r = K.p ? K.one : root(c, b);
      if (r === null) throw new Bad(`The constant term has no rational root of order \\(${b}\\).`);
      const g = sub(scale(f, K.inv(c)), one);
      const L = [K.one];
      let t = [1n, 1n];
      for (let k = 1; k <= N; k++) {
        t = Q.mul(t, Q.mul(Q.add(Q.from(a, b), Q.from(1 - k)), Q.from(1, k)));
        L.push(K.p ? K.from(t[0], t[1]) : t);
      }
      const h = sum(g, k => L[k]);
      let rr = K.one;
      for (let i = 0; i < Math.abs(a); i++) rr = K.mul(rr, r);
      return scale(h, a < 0 ? K.inv(rr) : rr);
    };
    const fact = k => {
      let r = 1n;
      for (let i = 2n; i <= big(k); i++) r *= i;
      return r;
    };
    const char0 = w => {
      if (K.p)
        throw new Bad(`${w} needs characteristic \\(0\\), because of the factorials in the denominators.`);
    };
    const fun = {
      exp: g => {
        char0('exp');
        small(g, 'exp');
        return sum(g, k => K.from(1, fact(k)));
      },
      log: f => {
        char0('log');
        if (!K.one1(c0(f))) throw new Bad('log needs a power series with constant term \\(1\\).');
        return sum(sub(f, one), k => (k ? K.from(k % 2 ? 1 : -1, k) : K.zero));
      },
      sin: g => {
        char0('sin');
        small(g, 'sin');
        return sum(g, k => (k % 2 ? K.from(k % 4 === 1 ? 1 : -1, fact(k)) : K.zero));
      },
      cos: g => {
        char0('cos');
        small(g, 'cos');
        return sum(g, k => (k % 2 ? K.zero : K.from(k % 4 ? -1 : 1, fact(k))));
      },
      atan: g => {
        char0('atan');
        small(g, 'atan');
        return sum(g, k => (k % 2 ? K.from(k % 4 === 1 ? 1 : -1, k) : K.zero));
      },
      sqrt: f => pow(f, 1, 2)
    };
    fun.ln = fun.log;
    fun.tan = g => div(fun.sin(g), fun.cos(g));
    fun.arctan = fun.atan;
    const deriv = (f, v) => {
      const h = new Map();
      for (const [k, c] of f) {
        const e = ex(k);
        if (e[v]) {
          const m = K.from(e[v]);
          e[v]--;
          put(h, e.join(), K.mul(c, m));
        }
      }
      return h;
    };
    const integ = f => {
      const h = new Map();
      for (const [k, c] of f) {
        const [i, j] = ex(k);
        if (i + j < N) put(h, `${i + 1},${j}`, K.mul(c, K.from(1, i + 1)));
      }
      return h;
    };
    const compose = (f, g) => {
      small(g, 'A composite');
      let r = new Map(),
        p = one;
      for (let k = 0; k <= N; k++) {
        r = add(r, scale(p, get(f, `${k},0`)));
        p = mul(p, g);
      }
      return r;
    };
    const reverse = f => {
      const a = get(f, '1,0');
      if (!K.is0(c0(f)) || K.is0(a))
        throw new Bad(
          'A compositional inverse needs constant term \\(0\\) and a nonzero coefficient of \\(x\\).'
        );
      const x = new Map([['1,0', K.one]]);
      const u = K.inv(a);
      let g = scale(x, u);
      for (let i = 0; i < N; i++) {
        const e = sub(compose(f, g), x);
        if (!e.size) break;
        g = sub(g, scale(e, u));
      }
      return g;
    };
    // f = u W with u a unit and W = y^d + a_1(x) y^(d-1) + ... , when y^d is the lowest power of y in f(0, y)
    const weier = f => {
      let d = -1;
      for (let j = 0; j <= N; j++)
        if (!K.is0(get(f, `0,${j}`))) {
          d = j;
          break;
        }
      if (d < 0)
        throw new Bad('Here \\(f(0, y) = 0\\). Change coordinates first, for example \\(x \\to x + y\\).');
      const up = h => {
        const r = new Map();
        for (const [k, c] of h) {
          const [i, j] = ex(k);
          if (j >= d) r.set(`${i},${j - d}`, c);
        }
        return r;
      };
      const low = new Map([...f].filter(([k]) => ex(k)[1] < d));
      const U = inv(up(f));
      let q = U;
      for (let i = 0; i <= N; i++) q = mul(U, sub(one, up(mul(q, low))));
      return { d, u: inv(q), W: mul(q, f) };
    };
    return {
      K,
      N,
      n,
      get,
      ex,
      add,
      sub,
      mul,
      inv,
      div,
      pow,
      fun,
      neg,
      scale,
      ord,
      c0,
      konst,
      deriv,
      integ,
      compose,
      reverse,
      weier,
      one,
      v: i => new Map([[i ? '0,1' : '1,0', K.one]])
    };
  };

  // reads a power series like exp(x)/(1-x) mod 5
  function read(text, N0) {
    // "exp(x)/(1-x) mod 5"
    let s = text
      .replace(/[−–]/g, '-')
      .replace(/[⁰¹²³⁴-⁹]+/g, m => '^' + [...m].map(c => '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)).join(''))
      .replace(/√/g, 'sqrt')
      .replace(/·/g, '*');
    let p = 0;
    const m = /\s+(?:mod|over F_?)\s*(\d+)\s*$/i.exec(s);
    if (m) {
      p = +m[1];
      if (!isPrimeNo(p) || p > 32749) throw new Bad('After mod we need a prime at most \\(32749\\).');
      s = s.slice(0, m.index);
    }
    s = s.replace(/\s/g, '');
    const names = /(exp|log|ln|sin|cos|tan|atan|arctan|sqrt)(?=\()/g;
    const V = [...new Set(s.replace(names, '').match(/[a-z]/gi) || [])].sort();
    if (V.length > 2) throw new Bad('At most two variables here, for example 1/(1 - x - y).');
    if (!V.length) V.push('x');
    const N = N0 || (V.length > 1 ? 9 : 16);
    const A = S(p ? Fp(p) : Q, N, V.length);
    let i = 0;
    const E = () => {
      let r = s[i] === '-' ? (i++, A.neg(M())) : (s[i] === '+' && i++, M());
      while (s[i] === '+' || s[i] === '-') {
        const c = s[i++];
        r = c === '+' ? A.add(r, M()) : A.sub(r, M());
      }
      return r;
    };
    const M = () => {
      let r = P();
      for (;;) {
        if (s[i] === '*') {
          i++;
          r = A.mul(r, P());
        } else if (s[i] === '/') {
          i++;
          r = A.div(r, P());
        } else if (i < s.length && /[A-Za-z0-9(]/.test(s[i])) r = A.mul(r, P());
        else return r;
      }
    };
    const P = () => {
      let r = At();
      if (s[i] === '^') {
        i++;
        let e = /^(-?\d+)/.exec(s.slice(i));
        if (e) {
          i += e[0].length;
          r = A.pow(r, small(e[1]));
        } else if ((e = /^\((-?\d+)(?:\/(\d+))?\)/.exec(s.slice(i)))) {
          i += e[0].length;
          r = A.pow(r, small(e[1]), +(e[2] || 1));
        } else throw new Bad('Write a power like \\(x^2\\) or \\((1+x)^{(1/2)}\\).');
      }
      return r;
    };
    const small = e => {
      if (Math.abs(+e) > 200) throw new Bad('This power is too large here.');
      return +e;
    };
    const At = () => {
      const f = /^(exp|log|ln|sin|cos|tan|atan|arctan|sqrt)\(/.exec(s.slice(i));
      if (f) {
        i += f[0].length;
        const r = E();
        shut();
        return A.fun[f[1]](r);
      }
      if (s[i] === '(') {
        i++;
        const r = E();
        shut();
        return r;
      }
      const d = /^\d+/.exec(s.slice(i));
      if (d) {
        i += d[0].length;
        return A.konst(A.K.from(d[0]));
      }
      const v = V.indexOf(s[i]);
      if (v >= 0) {
        i++;
        return A.v(v);
      }
      throw new Bad(s[i] ? `We cannot read ${s[i]}.` : 'Something is missing at the end.');
    };
    const shut = () => {
      if (s[i++] !== ')') throw new Bad('A parenthesis is not closed.');
    };
    if (!s) throw new Bad('Write a power series like 1/(1-x), exp(x) or sqrt(1+x).');
    const f = E();
    if (i < s.length) throw new Bad(`We cannot read ${s[i]}.`);
    return { A, f, V, p };
  }
  const mono = (e, V) => e.map((k, i) => (k ? V[i] + (k > 1 ? `^{${k}}` : '') : '')).join('');

  // a power series in LaTeX, with at most `most` terms
  function sTex(A, f, V, most = 8, exact) {
    const L = [...f]
      .map(([k, c]) => [A.ex(k), c])
      .sort((a, b) => a[0][0] + a[0][1] - b[0][0] - b[0][1] || b[0][0] - a[0][0]);
    if (!L.length) return '0';
    const show = L.slice(0, most);
    return (
      show
        .map(([e, c], i) => {
          const m = mono(e.slice(0, V.length), V);
          const t = A.K.one1(c) && m ? '' : A.K.neg1(c) && m ? '-' : A.K.tex(c);
          return (i && !/^-/.test(t) ? '+' : '') + t + m;
        })
        .join('') +
      (exact || (L.length <= most && Math.max(...L.map(l => l[0][0] + l[0][1])) < A.N - 2) ? '' : '+\\cdots')
    );
  }

  // the definition of a power series object
  const seriesD = (x, text) => ({
    data: { t: 'series' },
    sr: x,
    vars: [],
    ring: null,
    stext: text,
    ftex: sTex(x.A, x.f, x.V)
  });
  const sr = (o, f, more = '') =>
    objectAnswer('series', sTex(o.sr.A, f, o.sr.V) + more, () => seriesD({ ...o.sr, f }, ''));
  const uni = need(o => o.sr.V.length === 1, 'This needs one variable.');

  // two power series with common variables and precision
  const pair = (o, x) => {
    const a = o.sr;
    const b = x.sr;
    if (a.p !== b.p) throw new Bad('The two power series have coefficients in different fields.');
    const V = [...new Set([...a.V, ...b.V])].sort();
    if (V.length > 2) throw new Bad('Together they have more than two variables.');
    const N = Math.min(a.A.N, b.A.N);
    const A = S(a.A.K, N, V.length);
    const mv = q => {
      const h = new Map();
      for (const [k, c] of q.f) {
        const e = q.A.ex(k);
        if (e[0] + e[1] > N) continue;
        const w = [0, 0];
        q.V.forEach((v, i) => {
          w[V.indexOf(v)] = e[i];
        });
        h.set(w.join(), c);
      }
      return h;
    };
    return { A, V, f: mv(a), g: mv(b), p: a.p };
  };
  const two =
    (F, tex) =>
    (o, { other: x }) => {
      const q = pair(o, x);
      const f = F(q.A, q.f, q.g, q);
      return objectAnswer('series', sTex(q.A, f, q.V), () => seriesD({ A: q.A, V: q.V, p: q.p, f }, ''));
    };
  KINDS.series = {
    label: 'Power series',
    names: 'fghuv',
    top: [
      'Coefficients',
      'Order',
      'Unit',
      'Inverse',
      'Derivative',
      'Integral',
      'Square root',
      'Inverse for composition',
      'Weierstrass preparation'
    ],
    auto: ['Order', 'Unit'],
    tex: o => o.ftex,
    detail: o =>
      o.stext && !/^\s*$/.test(o.stext)
        ? `\\text{in } ${o.sr.p ? `\\mathbb{F}_{${o.sr.p}}` : '\\mathbb{Q}'}[[${o.sr.V.join(', ')}]]`
        : '',
    ways: [
      {
        label: 'Power series',
        fields: [text('f', 'f', '1/(1-x)', 'exp(x), sqrt(1+x), 1/(1-x-y), 1/(1-x) mod 5')],
        make: f => seriesD(read(f.f), f.f)
      }
    ],
    groups: [
      {
        title: 'Compute',
        ops: [
          {
            label: 'Order',
            run: o => {
              const k = o.sr.A.ord(o.sr.f);
              return texAnswer(k === Infinity ? '\\infty' : k);
            },
            tex: '\\operatorname{ord}($)',
            say: 'The lowest degree of a term. For one variable this is the valuation of the discrete valuation ring of power series.'
          },
          {
            label: 'a unit?',
            run: o => boolAnswer(!o.sr.A.K.is0(o.sr.A.c0(o.sr.f))),
            why: (y, q, o) => `constant term \\(${o.sr.A.K.tex(o.sr.A.c0(o.sr.f))}\\)`,
            say: 'A power series is a unit exactly when its constant term is not \\(0\\).'
          },
          { label: 'Inverse', tex: '1/$', run: o => sr(o, o.sr.A.inv(o.sr.f)), say: '' },
          { label: 'Derivative', when: uni, tex: "$'", run: o => sr(o, o.sr.A.deriv(o.sr.f, 0)), say: '' },
          { label: 'Integral', when: uni, tex: '\\int $', run: o => sr(o, o.sr.A.integ(o.sr.f)), say: '' },
          { label: 'Square root', tex: '\\sqrt{$}', run: o => sr(o, o.sr.A.pow(o.sr.f, 1, 2)), say: '' },
          {
            label: 'Inverse for composition',
            when: uni,
            tex: '$^{\\langle -1 \\rangle}',
            run: o => sr(o, o.sr.A.reverse(o.sr.f)),
            say: 'The \\(g\\) with \\($(g(x)) = x\\).'
          },
          {
            label: 'Weierstrass preparation',
            when: need(o => o.sr.V.length === 2, 'This needs two variables.'),
            run: o => {
              const { A, f, V } = o.sr;
              const w = A.weier(f);
              const cut = (h, k) =>
                new Map(
                  [...h].filter(([m]) => {
                    const [i, j] = A.ex(m);
                    return i + j <= k;
                  })
                );
              const B = { ...A, N: A.N - w.d };
              return {
                t: 'steps',
                l: [
                  `${nameOf(o)} = u \\cdot W`,
                  `W = ${sTex(B, cut(w.W, A.N - w.d), V, 10)}`,
                  `u = ${sTex(B, cut(w.u, A.N - w.d), V, 7)}`
                ]
              };
            },
            say: 'With \\(u\\) a unit and \\(W\\) a monic polynomial in the second variable whose other coefficients vanish at \\(0\\).'
          }
        ]
      },
      {
        title: 'Terms',
        num: '20',
        ops: [
          {
            label: 'Coefficients',
            tex: '$ \\text{ up to degree } @',
            when: need(o => !!o.stext, 'This works for a power series that was typed.'),
            run: (o, { n }) => {
              const x = read(o.stext, whole(n, 1, o.sr.V.length > 1 ? 20 : 60, 'The degree'));
              return texAnswer(sTex(x.A, x.f, x.V, 500));
            },
            say: ''
          }
        ]
      },
      {
        title: 'power series',
        other: { kinds: ['series'], self: true, match: () => true },
        ops: [
          { label: 'Sum', tex: '$ + #', run: two((A, f, g) => A.add(f, g)) },
          { label: 'Product', tex: '$ \\cdot #', run: two((A, f, g) => A.mul(f, g)) },
          { label: 'Quotient', tex: '$ / #', run: two((A, f, g) => A.div(f, g)) },
          {
            label: 'Composite',
            tex: '$(#)',
            run: two((A, f, g, q) => {
              if (q.V.length > 1) throw new Bad('We compose power series in one variable.');
              return A.compose(f, g);
            })
          },
          {
            label: 'Equal?',
            tex: '$ = #\\,?',
            run: (o, { other: x }) => {
              const q = pair(o, x);
              return boolAnswer(!q.A.sub(q.f, q.g).size);
            },
            say: 'As far as we have computed them.'
          }
        ].map(x => ({ say: '', ...x }))
      }
    ]
  };
  KINDS.polynomial.groups.splice(-1, 0, {
    title: 'Power series',
    ops: [
      {
        label: 'As a power series',
        when: need(
          o =>
            isPoly(o) &&
            o.ring.vars.length < 3 &&
            ['Q', 'Fp'].includes(o.ring.coef.type) &&
            o.ring.vars.every(v => v.length === 1),
          'This needs at most two variables, over \\(\\mathbb{Q}\\) or \\(\\mathbb{Z}/p\\).'
        ),
        make: (o, add) => {
          const t =
            o.data.v
              .replace(/\\,/g, '')
              .replace(/\\frac\{(\d+)\}\{(\d+)\}/g, '$1/$2')
              .replace(/\^\{(\d+)\}/g, '^$1') + (o.ring.coef.p ? ' mod ' + o.ring.coef.p : '');
          return add('series', seriesD(read(t), t));
        }
      }
    ]
  });

  // ---------- power series rings K[[x, y]] and local rings K[x, y]_(x, y): ideals generated by polynomials ----------
  // An ideal is the intersection of its primary components through the origin, so we compute with that ideal of K[x, y].
  // Q[x, y]_P for another prime P works the same way, with the components inside P. at holds the generators of P
  window.localRing = (vars, coef, loc, at) => ({
    ...polyRing(vars, coef),
    type: 'local',
    local: true,
    loc,
    ...(at
      ? {
          at,
          post: `use o@; if not isPrime ideal(${at.join(', ')}) then error "we localize at a prime ideal"`
        }
      : {})
  });
  const R0 = KINDS.ring;
  const oldTex = R0.tex;
  const ptOf = R => `ideal(${R.at.map(g => `(${g})_${R.v}`).join(', ')})`;
  const L = o => (o.ring.at ? `(use ${o.ring.v}; localAt(${o.v}, ${ptOf(o.ring)}))` : `localPart(${o.v})`);
  const L0 = o =>
    o.ring.at ? `(use ${o.ring.v}; localPart toOrigin(${o.v}, ${ptOf(o.ring)}))` : `localPart(${o.v})`;
  const Lo = o => (o.ring.at ? `localAt(#, ${ptOf(o.ring)})` : 'localPart(#)');
  const atTex = R => R.at.map(g => shown(g)).join(',\\,');
  const shown = g =>
    g
      .replace(/\*/g, '')
      .replace(/_(\d+)/g, '_{$1}')
      .replace(/\^(\d+)/g, '^{$1}');
  R0.tex = o =>
    o.local
      ? (k =>
          o.loc
            ? `${k}[${varsTex(o.vars)}]_{(${o.at ? atTex(o) : varsTex(o.vars)})}`
            : `${k}[[${varsTex(o.vars)}]]`)(o.coef.field ? nameOf(o.coef.field) : o.coef.tex)
      : oldTex(o);
  R0.groups.push(
    {
      title: 'Local ring',
      local: true,
      when: o => !!o.local,
      ops: [
        {
          label: 'Dimension',
          run: async (o, { ask }) => {
            if (!o.at) return texAnswer(o.vars.length);
            const a = await ask(`(use ${o.v}; codim ${ptOf(o)})`);
            if (a.error) throw new Bad(a.error);
            return a.data;
          },
          say: 'The height of the prime ideal.'
        },
        {
          label: 'Residue field',
          run: o =>
            texAnswer(
              o.at &&
                !(
                  o.at.length === o.vars.length &&
                  o.at.every(g => /^\(?[A-Za-z](_\d+)?([+-]\(?\d+(\/\d+)?\)?)?\)?$/.test(g))
                )
                ? `\\operatorname{Frac}(${o.coef.tex}[${varsTex(o.vars)}]/(${atTex(o)}))`
                : o.coef.tex
            ),
          tex: '$/\\mathfrak{m}',
          say: ''
        },
        {
          label: 'a discrete valuation ring?',
          run: async (o, { ask }) => {
            if (!o.at) return boolAnswer(o.vars.length === 1);
            const a = await ask(`(use ${o.v}; codim ${ptOf(o)} == 1)`);
            if (a.error) throw new Bad(a.error);
            return a.data;
          },
          say: 'A regular local ring of dimension \\(1\\) is a discrete valuation ring.'
        }
      ]
    },
    {
      title: 'Make a new object',
      local: true,
      when: o => !!o.local,
      ops: [
        { label: 'New ideal', open: { kind: 'ideal', field: 'ring' } },
        {
          label: 'Maximal ideal',
          make: (o, add) =>
            add('ideal', { def: o.at ? `(use ${o.v}; ${ptOf(o)})` : `ideal vars ${o.v}`, ring: o })
        }
      ]
    }
  );
  KINDS.ideal.groups.push(
    {
      title: 'In the local ring',
      local: true,
      when: inLocal,
      ops: [
        {
          label: 'Dimension',
          code: o =>
            o.ring.at
              ? `(use ${o.ring.v}; localDim(${o.v}, ${ptOf(o.ring)}))`
              : `(J := ${L(o)}; if J == 1 then -1 else dim J)`,
          say: 'The dimension of the local ring modulo \\($\\).'
        },
        {
          label: 'Length',
          code: o =>
            o.ring.at
              ? `(use ${o.ring.v}; localLength(comodule ${o.v}, ${ptOf(o.ring)}))`
              : `(J := ${L(o)}; if J == 1 then 0 else if dim J > 0 then infinity else degree J)`,
          tex: o => `\\ell(${nameOf(o.ring)}/$)`,
          say: 'The dimension of the quotient as a vector space over the residue field. For two plane curves this is their intersection multiplicity at the origin.'
        },
        {
          label: 'Multiplicity',
          code: o => `(J := ${L0(o)}; if J == 1 then 0 else degree tangentCone J)`,
          tex: o => `e(${nameOf(o.ring)}/$)`,
          say: 'The degree of the tangent cone.'
        },
        {
          label: 'Tangent cone',
          code: o => `(J := ${L0(o)}; tangentCone J)`,
          say: 'The ideal of the lowest degree forms of the elements of \\($\\).'
        },
        {
          label: 'Hilbert–Samuel function',
          code: o => `(J := ${L0(o)}; m := ideal vars ring J; apply(7, k -> degree(J + m^(k+1))))`,
          tex: o => `\\ell(${nameOf(o.ring)}/($ + \\mathfrak{m}^{k})),\\ k = 1, 2, \\dots`,
          say: ''
        },
        {
          label: o => (o.ring.at ? 'Part at the prime' : 'Part at the origin'),
          code: o => L(o),
          say: 'The intersection of the primary components at this point. It generates the same ideal of the local ring.'
        },
        { label: 'the whole ring?', code: o => `${L(o)} == 1`, say: '' }
      ]
    },
    {
      title: 'An element',
      local: true,
      when: inLocal,
      input: input(
        o => 'like ' + o.ring.vars[0],
        (o, s) => elementOf(o.ring, s)
      ),
      ops: [{ label: 'Is it in the ideal?', code: o => `(~) % ${L(o)} == 0`, tex: '~ \\in $\\,?', say: '' }]
    },
    {
      title: 'ideal',
      local: true,
      when: inLocal,
      other: { kinds: ['ideal'], match: (x, o) => x.ring === o.ring },
      ops: [
        { label: 'Sum', code: '$ + #', tex: '$ + #' },
        { label: 'Intersection', code: o => `intersect(${L(o)}, ${Lo(o)})`, tex: '$ \\cap #' },
        { label: 'Product', code: '$ * #', tex: '$#' },
        { label: 'Contained in it?', code: o => `isSubset(${L(o)}, ${Lo(o)})`, tex: '$ \\subseteq #\\,?' },
        { label: 'Equal?', code: o => `${L(o)} == ${Lo(o)}`, tex: '$ = #\\,?' }
      ].map(x => ({ say: '', ...x }))
    }
  );
  KINDS.ideal.ways[0].fields[0].ok = R => usableRing(R) || !!R.local;

  // ---------- polynomials mod a prime ----------
  // polynomials mod p, lowest coefficient first, with factorization
  const Mp = p => {
    const md = x => ((x % p) + p) % p;
    const inv = a => {
      let r = 1,
        b = md(a),
        e = p - 2;
      while (e > 0) {
        if (e & 1) r = (r * b) % p;
        b = (b * b) % p;
        e = Math.floor(e / 2);
      }
      return r;
    };
    const trim = a => {
      a = [...a];
      while (a.length && !a[a.length - 1]) a.pop();
      return a;
    };
    const monic = a => {
      const i = inv(a[a.length - 1]);
      return a.map(x => (x * i) % p);
    };
    const sub = (a, b) =>
      trim(Array.from({ length: Math.max(a.length, b.length) }, (_, i) => md((a[i] || 0) - (b[i] || 0))));
    const mul = (a, b) => {
      const c = Array(Math.max(0, a.length + b.length - 1)).fill(0);
      a.forEach((x, i) =>
        b.forEach((y, j) => {
          c[i + j] = (c[i + j] + x * y) % p;
        })
      );
      return trim(c);
    };
    const dm = (a, b) => {
      a = trim(a);
      const i = inv(b[b.length - 1]);
      const q = [];
      while (a.length >= b.length) {
        const c = (a[a.length - 1] * i) % p;
        const s = a.length - b.length;
        q[s] = c;
        b.forEach((x, j) => {
          a[s + j] = md(a[s + j] - c * x);
        });
        a = trim(a);
      }
      return [Array.from(q, x => x || 0), a];
    };
    const gcdp = (a, b) => {
      while (b.length) [a, b] = [b, dm(a, b)[1]];
      return a.length ? monic(a) : a;
    };
    const pw = (a, e, m) => {
      let r = [1],
        b = dm(a, m)[1];
      while (e > 0n) {
        if (e & 1n) r = dm(mul(r, b), m)[1];
        b = dm(mul(b, b), m)[1];
        e >>= 1n;
      }
      return r;
    };
    const split = (f, d) => {
      if (f.length - 1 === d) return [f];
      for (let t = 0; t < 200; t++) {
        const a = trim(Array.from({ length: f.length - 1 }, () => Math.floor(Math.random() * p)));
        if (a.length < 2) continue;
        let h;
        if (p === 2) {
          h = a;
          let b = a;
          for (let i = 1; i < d; i++) {
            b = dm(mul(b, b), f)[1];
            h = sub(h, b);
          }
        } else h = sub(pw(a, (big(p) ** big(d) - 1n) / 2n, f), [1]);
        const g = h.length ? gcdp(f, h) : [];
        if (g.length > 1 && g.length < f.length) return [...split(g, d), ...split(dm(f, g)[0], d)];
      }
      throw new Bad('Factoring mod p failed. Try again.');
    };
    const free = f => {
      const out = [];
      let x = [0, 1],
        h = f,
        k = 0;
      while (h.length > 1) {
        k++;
        if (2 * k > h.length - 1) {
          out.push(h);
          break;
        }
        x = pw(x, big(p), h);
        const g = gcdp(h, sub(x, [0, 1]));
        if (g.length > 1) {
          out.push(...split(g, k));
          h = dm(h, g)[0];
          x = h.length > 1 ? dm(x, h)[1] : x;
        }
      }
      return out;
    };
    const factor = f => {
      f = monic(trim(f));
      if (f.length < 2) return [];
      const d = trim(f.map((c, i) => (c * i) % p).slice(1));
      if (!d.length) return factor(f.filter((_, i) => i % p === 0)).map(([g, e]) => [g, e * p]);
      let c = gcdp(f, d),
        w = dm(f, c)[0],
        i = 1;
      const out = [];
      while (w.length > 1) {
        const y = gcdp(w, c);
        const z = dm(w, y)[0];
        if (z.length > 1) out.push(...free(z).map(g => [g, i]));
        w = y;
        c = dm(c, y)[0];
        i++;
      }
      if (c.length > 1) out.push(...factor(c.filter((_, j) => j % p === 0)).map(([g, e]) => [g, e * p]));
      return out;
    };
    return { md, trim, mul, dm, gcd: gcdp, factor, sub };
  };
  const prime = s => {
    const p = whole(s, 2, 1000000, 'The prime');
    if (!isPrimeNo(p)) throw new Bad(`\\(${p}\\) is not prime.`);
    return p;
  };
  // how p factors in Z[a]/(f), and whether p divides the index of Z[a] in the ring of integers (Dedekind)
  function dedekind(f, p) {
    const M = Mp(p);
    const P = big(p);
    const red = c => M.trim(c.map(x => Number(((x % P) + P) % P)));
    const F = M.factor(red(f));
    const h = F.reduce((a, [g]) => M.mul(a, g), [1]);
    const q = M.dm(red(f), h)[0];
    const H = h.map(big);
    const K = q.map(big);
    const pr = Array(H.length + K.length - 1).fill(0n);
    H.forEach((x, i) =>
      K.forEach((y, j) => {
        pr[i + j] += x * y;
      })
    );
    const D = f.map((x, i) => (pr[i] || 0n) - x);
    const T = red(D.map(x => x / P));
    const g = T.length ? M.gcd(M.gcd(T, h), q.length ? q : h) : M.gcd(h, q);
    return { F, good: g.length < 2 };
  }
  const index = (E, p) =>
    new Bad(
      `For the generators we tried, \\(${p}\\) divides the index, so factoring mod \\(${p}\\) does not decide this.`
    );
  const quadratic = ([c, b]) => {
    let q = b * b - 4n * c;
    for (let k = 2n; k * k <= bigAbs(q) && k < 100000n; k++) while (q % (k * k) === 0n) q /= k * k;
    return ((q % 4n) + 4n) % 4n === 1n ? [(1n - q) / 4n, -1n, 1n] : [-q, 0n, 1n];
  }; // a generator of the ring of integers
  function direct(E, H, p) {
    // Dedekind: factor the minimal polynomial of a generator whose index is prime to p. The answer lists [e, f]
    const G = E.G;
    if (G.n === H.length) return [[1, 1]];
    const f0 = FieldExt.fixed(E, H);
    const out = r => r.F.map(([g, e]) => [e, g.length - 1]);
    let r = dedekind(G.n === 2 * H.length ? quadratic(f0.poly) : f0.poly, p);
    if (r.good) return out(r);
    const reps = [];
    const seen = new Set();
    for (const g of Groups.all(G))
      if (!seen.has(g)) {
        reps.push(g);
        H.forEach(h => seen.add(G.mul(g, h)));
      }
    const T = modType(E, p);
    if (T) {
      // p does not divide the discriminant: the cycles of a Frobenius element on the cosets of H
      const K = Groups.classes(G)
        .filter(c => type(G.perms[c[0]]).join() === T.join())
        .map(c => {
          const key = g => Math.min(...H.map(h => G.mul(g, h)));
          const left = new Set(reps.map(key));
          const L = [];
          for (const x of [...left]) {
            if (!left.has(x)) continue;
            let k = 0,
              y = x;
            do {
              left.delete(y);
              y = key(G.mul(c[0], y));
              k++;
            } while (y !== x);
            L.push(k);
          }
          return L.sort((a, b) => a - b);
        });
      if (K.length && K.every(L => L.join() === K[0].join())) return K[0].map(f => [1, f]);
    }
    const V = FieldExt.conj(E, f0.terms, reps);
    for (const c of [
      [0, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
      [0, 1, 0, 1],
      [0, 1, 1, 1],
      [0, 0, 1, 1]
    ]) {
      const q = FieldExt.minpoly(V, c);
      if (q && (r = dedekind(q, p)).good) return out(r);
    }
    if (G.n / H.length <= 12)
      for (const q of FieldExt.others(E, H, reps)) if ((r = dedekind(q, p)).good) return out(r);
    throw index(E, p);
  }
  function primesOver(E, H, p) {
    // for an abelian extension the largest subfields where p is unramified, or splits completely, give e and f
    try {
      return direct(E, H, p);
    } catch (x) {
      if (!(x instanceof Bad)) throw x;
      const G = E.G;
      if (!Groups.isNormal(G, H)) throw x;
      const Q = H.length === 1 ? G : Groups.quotient(G, H, '', '');
      if (!Groups.isAbelian(Q)) throw x;
      let I = Groups.all(G),
        D = I;
      for (const S of FieldExt.over(E, H)) {
        if (S.length === H.length || !Groups.isCyclic(Groups.quotient(G, S, '', ''))) continue;
        const L = direct(E, S, p);
        if (L[0][0] === 1) {
          I = FieldExt.meet(I, S);
          if (L[0][1] === 1) D = FieldExt.meet(D, S);
        }
      }
      const e = I.length / H.length;
      const f = D.length / I.length;
      return Array(G.n / D.length).fill([e, f]);
    }
  }
  const splitting = async (o, p) => {
    const { E, H } = o.ext || (await fieldData(o));
    return primesOver(E, H, p);
  };
  const fieldData = o => FieldExt.of(o, Calc.askM2);
  const sTexP = (p, F, K) => {
    const L = [...F].sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    const same = L.every(x => x[0] === L[0][0] && x[1] === L[0][1]);
    return `${p}\\,\\mathcal{O}_{${K}} = ${L.map(([e], i) => `\\mathfrak{p}_{${i + 1}}${e > 1 ? `^{${e}}` : ''}`).join('')}${same ? `,\\ e = ${L[0][0]},\\ f = ${L[0][1]}` : `,\\ (e, f) = ${L.map(x => `(${x})`).join(',')}`}`;
  };

  KINDS.field.groups.splice(
    -1,
    0,
    {
      title: 'Primes',
      num: '5',
      when: o => !!o.number,
      ops: [
        {
          label: 'Factor a prime number',
          tex: '@\\,\\mathcal{O}_{$}',
          run: async (o, { n }) => {
            const p = prime(n);
            return texAnswer(sTexP(p, await splitting(o, p), nameOf(o)));
          },
          say: 'In the ring of integers. Here \\(e\\) is the ramification index and \\(f\\) is the degree of the residue field over \\(\\mathbb{F}_p\\).'
        }
      ]
    },
    {
      title: 'Primes',
      when: o => !!o.number,
      ops: [
        {
          label: 'Ramified primes',
          run: async o => {
            const { E, H } = await fieldData(o);
            const f = FieldExt.fixed(E, H).poly;
            let D = Galois.disc(f.map(c => [c, 1n]))[0];
            D = bigAbs(D);
            const L = [];
            for (let p = 2n; p < 100000n && D > 1n; p++)
              if (D % p === 0n) {
                while (D % p === 0n) D /= p;
                const F = await splitting(o, Number(p));
                if (F.some(x => x[0] > 1)) L.push(p);
              }
            if (D > 1000000n) throw new Bad('The discriminant of the generator is too large to factor here.');
            if (D > 1n) {
              const F = await splitting(o, Number(D));
              if (F.some(x => x[0] > 1)) L.push(D);
            }
            return texAnswer(L.length ? L.join(',\\ ') : '\\varnothing');
          },
          say: 'The primes with a ramification index larger than \\(1\\). They divide the discriminant.'
        }
      ]
    }
  );

  // ---------- Frobenius elements of a polynomial over Q ----------
  // the lengths of the cycles of a permutation
  const type = p => {
    const seen = new Set();
    const L = [];
    p.forEach((_, i) => {
      if (seen.has(i)) return;
      let k = 0;
      for (let j = i; !seen.has(j); j = p[j]) {
        seen.add(j);
        k++;
      }
      L.push(k);
    });
    return L.sort((a, b) => b - a);
  };
  const overQ = need(
    o => o.ring && isPoly(o) && o.ring.vars.length === 1 && o.ring.coef.type === 'Q',
    'This needs a polynomial in one variable over \\(\\mathbb{Q}\\).'
  );

  // the degrees of the factors mod p, or null when p divides the discriminant
  const modType = (E, p) => {
    const L = [];
    for (const f of E.fs) {
      const d = Galois.degreesMod(f, p);
      if (!d) return null;
      L.push(...d);
    }
    return L.sort((a, b) => b - a);
  };
  KINDS.polynomial.groups.splice(
    -1,
    0,
    {
      title: 'Frobenius',
      num: '7',
      when: overQ,
      ops: [
        {
          label: 'Frobenius element at a prime',
          tex: '\\operatorname{Frob}_{@}',
          run: async (o, { n }) => {
            const p = prime(n);
            const { E } = await fieldData(o);
            const t = modType(E, p);
            if (!t)
              throw new Bad(
                `\\(${p}\\) divides the discriminant, so there is no Frobenius class from factoring mod \\(${p}\\).`
              );
            const C = Groups.classes(E.G).filter(c => type(E.G.perms[c[0]]).join() === t.join());
            return texAnswer(
              C.length === 1
                ? `\\text{the class of } ${E.G.label(C[0][0])},\\ \\text{degrees mod } ${p}:\\ ${t.join(',\\,')}`
                : `\\text{one of } ${C.map(c => E.G.label(c[0])).join(',\\ ')},\\ \\text{degrees mod } ${p}:\\ ${t.join(',\\,')}`
            );
          },
          say: 'By Dedekind, the degrees of the factors mod \\(p\\) are the lengths of the cycles of the Frobenius element, which is determined up to conjugacy.'
        }
      ]
    },
    {
      title: 'Frobenius',
      when: overQ,
      ops: [
        {
          label: 'Primes by their Frobenius',
          run: async o => {
            const { E } = await fieldData(o);
            const G = E.G;
            const T = new Map();
            for (const c of Groups.classes(G)) {
              const k = type(G.perms[c[0]]).join();
              T.set(k, { n: (T.get(k) || { n: 0 }).n + c.length, x: (T.get(k) || { x: c[0] }).x, p: [] });
            }
            let all = 0;
            for (let p = 2; p < 2000; p++)
              if (isPrimeNo(p)) {
                const t = modType(E, p);
                if (!t) continue;
                all++;
                const r = T.get(t.join());
                if (r) r.p.push(p);
              }
            return {
              t: 'rows',
              table: false,
              head: ['cycle type', 'share of the group', 'share of primes to 2000', 'first primes'],
              rows: [...T].map(([k, r]) => [
                `(${k.split(',').join(',\\,')})`,
                `${r.n}/${G.n}`,
                (r.p.length / all).toFixed(3),
                r.p.slice(0, 6).join(',\\ ') || '-'
              ])
            };
          },
          say: 'By the Chebotarev density theorem, each class of the Galois group is the Frobenius class of the matching share of all primes.'
        }
      ]
    }
  );

  // ---------- Frobenius in characteristic p ----------
  const cp = o => {
    const R = o.ring || o;
    return R.coef && R.coef.type === 'Fp' ? R.coef.p : 0;
  };
  const charp = need(o => overField(o) && !!cp(o), 'This needs coefficients in \\(\\mathbb{Z}/p\\).');
  const TI = 'needsPackage "TestIdeals"';
  const polyp = need(o => charp(o) && isPoly(o), 'This needs a polynomial ring over \\(\\mathbb{Z}/p\\).');
  KINDS.ideal.groups.splice(-1, 0, {
    title: 'Frobenius',
    num: '1',
    when: charp,
    ops: [
      {
        label: 'Frobenius power',
        code: o => `ideal apply(flatten entries generators $, f -> f^(${cp(o)}^@))`,
        tex: o => `$^{[${cp(o)}^{@}]}`,
        say: 'Generated by the powers \\(f^{p^e}\\) of the elements \\(f \\in $\\).'
      },
      {
        label: 'Frobenius root',
        when: polyp,
        pre: TI,
        code: 'frobeniusRoot(@, $)',
        tex: o => `$^{[1/${cp(o)}^{@}]}`,
        say: 'The smallest ideal \\(J\\) with \\($ \\subseteq J^{[p^e]}\\).'
      }
    ]
  });
  R0.groups.splice(-3, 0, {
    title: 'Frobenius',
    when: o => !o.local && overField(o) && !!cp(o),
    ops: [
      {
        label: 'Frobenius map',
        make: (o, add) => {
          const p = cp(o);
          return add('ringmap', {
            def: `map(${o.v}, ${o.v}, apply(gens ${o.v}, x -> x^${p}))`,
            ring: o,
            to: o,
            from: `f \\mapsto f^{${p}}`
          });
        }
      },
      ...['F-pure', 'F-regular', 'F-injective', 'F-rational'].map((l, i) => ({
        label: `${l}?`,
        when: need(o => o.type === 'quot', 'A polynomial ring has this property.'),
        pre: TI,
        code: `is${['FPure', 'FRegular', 'FInjective', 'FRational'][i]} $`,
        say: ''
      })),
      {
        label: 'Test ideal',
        when: need(o => o.type === 'quot', 'For a polynomial ring this is the whole ring.'),
        pre: TI,
        code: 'testIdeal $',
        as: 'ideal',
        into: o => o,
        tex: '\\tau($)',
        say: 'The ring is F-regular exactly when this is the whole ring, for a \\(\\mathbb{Q}\\)-Gorenstein ring.'
      }
    ]
  });
  KINDS.polynomial.groups.splice(-1, 0, {
    title: 'F-singularities',
    when: polyp,
    ops: [
      {
        label: 'F-pure threshold',
        pre: 'needsPackage "FrobeniusThresholds"',
        code: '(t := fpt $; if instance(t, List) then error("we only know that it is between " | toString first t | " and " | toString last t) else t)',
        tex: '\\operatorname{fpt}($)',
        say: 'The supremum of the \\(t \\ge 0\\) for which the pair \\((R, $^t)\\) is F-pure.'
      }
    ]
  });

  // ---------- symbolic powers ----------
  const SP = 'needsPackage "SymbolicPowers"';
  const G0 = KINDS.ideal.groups;
  const pI = G0.findIndex(g => g.title === 'Powers');
  G0.splice(pI + 1, 0, {
    title: 'Symbolic powers',
    num: '2',
    when: isPoly,
    ops: [
      {
        label: 'Symbolic power',
        pre: SP,
        code: 'ideal symbolicPower($, @)',
        tex: '$^{(@)}',
        say: 'The elements that are in \\($^{@}\\) after localizing at each associated prime of \\($\\). For a radical ideal over an algebraically closed field of characteristic \\(0\\), these are the polynomials that vanish to order \\(@\\) on the variety.'
      }
    ]
  });
  KINDS.ideal.chains.push({
    label: 'Symbolic powers',
    when: isPoly,
    kind: 'ideal',
    code: o => `(needsPackage "SymbolicPowers"; value "apply(4, i -> ideal symbolicPower(${o.v}, i+1))")`,
    term: (d, i, o) => ({ tex: nameOf(o) + (i ? `^{(${i + 1})}` : ''), small: gensTex(d.g), on: !i })
  });

  // ---------- valuation rings ----------
  // how often p divides n
  const val = (n, p) => {
    if (n === 0n) return Infinity;
    let k = 0;
    const P = big(p);
    while (n % P === 0n) {
      n /= P;
      k++;
    }
    return k;
  };
  const frac = s => {
    const m = /^\s*\(?\s*(-?\d+)\s*(?:\/\s*(\d+))?\s*\)?\s*$/.exec(s);
    if (!m || (m[2] && !+m[2])) throw new Bad('Enter a rational number like 50/3.');
    return Q.fix(big(m[1]), big(m[2] || 1));
  };
  const tP = (c, v) => FieldExt.polyTex(c, v);
  // rational functions with integer coefficients, as [numerator, denominator]
  const zp = {
    mul: (a, b) => {
      const c = Array(Math.max(0, a.length + b.length - 1)).fill(0n);
      a.forEach((x, i) =>
        b.forEach((y, j) => {
          c[i + j] += x * y;
        })
      );
      return c;
    },
    add: (a, b) => {
      const c = Array.from({ length: Math.max(a.length, b.length) }, (_, i) => (a[i] || 0n) + (b[i] || 0n));
      while (c.length && !c[c.length - 1]) c.pop();
      return c;
    }
  };

  // reads a fraction of polynomials in v
  function ratio(s, v) {
    s = s.replace(/\s/g, '').replace(/[−–]/g, '-');
    let i = 0;
    const R = {
      add: (a, b) => [zp.add(zp.mul(a[0], b[1]), zp.mul(b[0], a[1])), zp.mul(a[1], b[1])],
      mul: (a, b) => [zp.mul(a[0], b[0]), zp.mul(a[1], b[1])],
      neg: a => [a[0].map(x => -x), a[1]]
    };
    const E = () => {
      let r = s[i] === '-' ? (i++, R.neg(M())) : M();
      while (s[i] === '+' || s[i] === '-') {
        const c = s[i++];
        r = R.add(r, c === '+' ? M() : R.neg(M()));
      }
      return r;
    };
    const M = () => {
      let r = P();
      for (;;) {
        if (s[i] === '*') {
          i++;
          r = R.mul(r, P());
        } else if (s[i] === '/') {
          i++;
          const q = P();
          if (!q[0].length) throw new Bad('We cannot divide by \\(0\\).');
          r = R.mul(r, [q[1], q[0]]);
        } else if (i < s.length && (s[i] === '(' || s[i] === v || /\d/.test(s[i]))) r = R.mul(r, P());
        else return r;
      }
    };
    const P = () => {
      let r;
      if (s[i] === '(') {
        i++;
        r = E();
        if (s[i++] !== ')') throw new Bad('A parenthesis is not closed.');
      } else if (s[i] === v) {
        i++;
        r = [[0n, 1n], [1n]];
      } else {
        const m = /^\d+/.exec(s.slice(i));
        if (!m) throw new Bad(`Enter a fraction of polynomials in ${v}.`);
        i += m[0].length;
        r = [m[0] === '0' ? [] : [big(m[0])], [1n]];
      }
      const e = /^\^\(?(-?\d+)\)?/.exec(s.slice(i));
      if (e) {
        i += e[0].length;
        const k = +e[1];
        if (Math.abs(k) > 60) throw new Bad('This power is too large here.');
        const b = k < 0 ? [r[1], r[0]] : r;
        r = [[1n], [1n]];
        for (let j = 0; j < Math.abs(k); j++) r = R.mul(r, b);
      }
      return r;
    };
    const r = E();
    if (i < s.length) throw new Bad(`We cannot read ${s[i]}.`);
    return r;
  }

  // quotient and remainder with rational coefficients
  const fdiv = (a, f) => {
    a = a.map(x => [x, 1n]);
    const n = f.length - 1;
    const l = Q.inv([f[n], 1n]);
    const q = [];
    for (let k = a.length - 1; k >= n; k--) {
      const c = Q.mul(a[k], l);
      q[k - n] = c;
      f.forEach((x, j) => {
        a[k - n + j] = Q.add(a[k - n + j], Q.neg(Q.mul(c, [x, 1n])));
      });
    }
    return [Array.from(q, x => x || Q.zero), a.slice(0, n)];
  };
  const clear = a => {
    let L = 1n;
    a.forEach(c => {
      L = (L * c[1]) / bigGcd(L, c[1]);
    });
    return a.map(c => (c[0] * L) / c[1]);
  };

  // how often f divides a
  const ordP = (a, f) => {
    if (!a.length) return Infinity;
    let k = 0;
    for (;;) {
      const [q, r] = fdiv(a, f);
      if (r.some(c => c[0] !== 0n) || !q.length) return k;
      a = clear(q);
      k++;
    }
  };
  const VR = {
    p: o => o.val.k === 'p',
    name: v =>
      v.k === 'm'
        ? `\\{f \\in \\mathbb{Q}(${v.x.join(', ')}) : v(f) \\ge 0\\}`
        : v.k === 'p'
          ? v.hat
            ? `\\mathbb{Z}_{${v.p}}`
            : `\\mathbb{Z}_{(${v.p})}`
          : v.hat
            ? `\\mathbb{Q}[[${v.inf ? '1/' + v.x : v.f.length === 2 && v.f[0] === 0n ? v.x : tP(v.f, v.x)}]]`
            : `\\mathbb{Q}[${v.inf ? `1/${v.x}` : v.x}]_{(${v.inf ? `1/${v.x}` : tP(v.f, v.x)})}`,
    pi: v => (v.k === 'p' ? String(v.p) : v.inf ? `1/${v.x}` : tP(v.f, v.x)),
    v: (v, s) => {
      if (v.k === 'p') {
        const a = frac(s);
        return a[0] === 0n ? Infinity : val(a[0], v.p) - val(a[1], v.p);
      }
      const [a, b] = ratio(s, v.x);
      if (!a.length) return Infinity;
      return v.inf ? b.length - a.length : ordP(a, v.f) - ordP(b, v.f);
    }
  };
  const MV = {
    // valuations on K(x, y) with v of a polynomial the minimum over its terms. A weight is a list: lexicographic entries, or [a, b] for a + b sqrt n
    num: (v, w) =>
      v.n ? Number(w[0][0]) / Number(w[0][1]) + (Number(w[1][0]) / Number(w[1][1])) * Math.sqrt(v.n) : 0,
    cmp: (v, a, b) => {
      if (a.every((x, i) => x[0] * b[i][1] === b[i][0] * x[1])) return 0;
      if (v.n) return MV.num(v, a) - MV.num(v, b);
      for (let i = 0; i < a.length; i++) {
        const d = a[i][0] * b[i][1] - b[i][0] * a[i][1];
        if (d) return d > 0n ? 1 : -1;
      }
      return 0;
    },
    at: (v, e) => v.w[0].map((_, k) => v.w.reduce((s, w, i) => Q.add(s, Q.mul(w[k], Q.from(e[i]))), Q.zero)),
    tex: (v, w) =>
      v.n
        ? w[1][0] === 0n
          ? Q.tex(w[0])
          : `${w[0][0] === 0n ? '' : Q.tex(w[0]) + (w[1][0] > 0n ? '+' : '')}${Q.one1(w[1]) ? '' : Q.neg1(w[1]) ? '-' : Q.tex(w[1])}\\sqrt{${v.n}}`
        : w.length > 1
          ? `(${w.map(Q.tex).join(',\\,')})`
          : Q.tex(w[0]),
    val: (v, s) => {
      const { f, g } = MV.read(v, s);
      if (!f.length) return null;
      const m = L => L.map(e => MV.at(v, e)).reduce((a, b) => (MV.cmp(v, b, a) < 0 ? b : a));
      const a = m(f);
      const b = m(g);
      return a.map((x, i) => Q.add(x, Q.neg(b[i])));
    },
    sign: (v, w) =>
      MV.cmp(
        v,
        w,
        w.map(() => Q.zero)
      ),
    read: (v, s) => {
      const A = S(Q, 60, 2);
      s = s.replace(/\s/g, '').replace(/[−–]/g, '-');
      let i = 0;
      const mul = (a, b) => [A.mul(a[0], b[0]), A.mul(a[1], b[1])];
      const add = (a, b) => [A.add(A.mul(a[0], b[1]), A.mul(b[0], a[1])), A.mul(a[1], b[1])];
      const neg = a => [A.neg(a[0]), a[1]];
      const E = () => {
        let r = s[i] === '-' ? (i++, neg(M())) : M();
        while (s[i] === '+' || s[i] === '-') {
          const c = s[i++];
          r = add(r, c === '+' ? M() : neg(M()));
        }
        return r;
      };
      const M = () => {
        let r = P();
        for (;;) {
          if (s[i] === '*') {
            i++;
            r = mul(r, P());
          } else if (s[i] === '/') {
            i++;
            const q = P();
            if (!q[0].size) throw new Bad('We cannot divide by \\(0\\).');
            r = mul(r, [q[1], q[0]]);
          } else if (i < s.length && /[\w(]/.test(s[i])) r = mul(r, P());
          else return r;
        }
      };
      const P = () => {
        let r;
        const k = v.x.indexOf(s[i]);
        const d = /^\d+/.exec(s.slice(i));
        if (s[i] === '(') {
          i++;
          r = E();
          if (s[i++] !== ')') throw new Bad('A parenthesis is not closed.');
        } else if (k >= 0) {
          i++;
          r = [A.v(k), A.one];
        } else if (d) {
          i += d[0].length;
          r = [A.konst(Q.from(d[0])), A.one];
        } else throw new Bad(`Enter a fraction of polynomials in ${v.x.join(', ')}.`);
        const e = /^\^\(?(-?\d+)\)?/.exec(s.slice(i));
        if (e) {
          i += e[0].length;
          const n = +e[1];
          if (Math.abs(n) > 30) throw new Bad('This power is too large here.');
          const b = n < 0 ? [r[1], r[0]] : r;
          r = [A.one, A.one];
          for (let j = 0; j < Math.abs(n); j++) r = mul(r, b);
        }
        return r;
      };
      const r = E();
      if (i < s.length) throw new Bad(`We cannot read ${s[i]}.`);
      const ex = f => [...f.keys()].map(k => k.split(',').map(Number));
      return { f: ex(r[0]), g: ex(r[1]) };
    },
    group: v => {
      if (v.w[0].length === 1) {
        const a = v.w[0][0];
        const b = v.w[1][0];
        const g = Q.fix(bigGcd(a[0] * b[1], b[0] * a[1]), a[1] * b[1]);
        return Q.one1(g) ? '\\mathbb{Z}' : `\\mathbb{Z}\\,${Q.tex(g)}`;
      }
      const t = v.w
        .filter(w => w.some(x => x[0] !== 0n))
        .map(w => {
          const x = MV.tex(v, w);
          return `\\mathbb{Z}${x === '1' ? '' : v.n && /.[+-]/.test(x) ? `(${x})` : `\\,${x}`}`;
        })
        .join(' + ');
      return t + (MV.free(v) ? '' : ' \\cong \\mathbb{Z}');
    },
    rank: v => (MV.free(v) && !v.n ? 2 : 1),
    free: v =>
      v.w[0].length > 1 &&
      v.w[0][0][0] * v.w[1][1][0] * v.w[0][1][1] * v.w[1][0][1] !==
        v.w[0][1][0] * v.w[1][0][0] * v.w[0][0][1] * v.w[1][1][1]
  };
  function monoVal(t) {
    // v(x)=1, v(y)=sqrt2 or v(x)=(1,0), v(y)=(0,1)
    const L = [...t.matchAll(/v\(([a-z])\)=(\([^()]*\)|[^,]*)/g)];
    if (L.length !== 2 || L.map(m => m[0]).join(',') !== t) return null;
    let n = 0;
    const x = L.map(m => m[1]);
    if (x[0] === x[1]) throw new Bad('We need the values of two variables.');
    const raw = L.map(m => m[2]);
    const tup = raw.some(r => r[0] === '(');
    const one = r => {
      const m = /^(?:(-?\d+(?:\/\d+)?)(?=[+-]|$))?(?:([+-]?)(\d+(?:\/\d+)?)?\*?(?:sqrt|√)\(?(\d+)\)?)?$/.exec(
        r
      );
      if (!r || !m) throw new Bad('A value is a number like 2, 1/2, sqrt2 or 1+sqrt2, or a pair like (1,0).');
      if (m[4]) {
        if (n && n !== +m[4]) throw new Bad('Use one square root.');
        n = +m[4];
        if (Number.isInteger(Math.sqrt(n))) throw new Bad(`\\(\\sqrt{${n}}\\) is a whole number.`);
      }
      const b = m[4] ? frac(m[3] || '1') : Q.zero;
      return [m[1] ? frac(m[1]) : Q.zero, m[2] === '-' ? Q.neg(b) : b];
    };
    const w = raw.map(r => (tup ? (r[0] === '(' ? r.slice(1, -1) : r + ',0').split(',').map(frac) : one(r)));
    if (tup && w.some(a => a.length !== 2)) throw new Bad('Give a pair for each variable, like (1,0).');
    if (w.every(a => a.every(c => c[0] === 0n))) throw new Bad('One of the values should not be \\(0\\).');
    return valD({ k: 'm', x, n, w: tup || n ? w : w.map(a => [a[0]]) });
  }
  const disc = need(o => o.val.k !== 'm' || !MV.free(o.val), 'This is not a discrete valuation ring.');
  const dvr = need(
    o => o.val.k !== 'm',
    'This needs a valuation ring of one of the types \\(\\mathbb{Z}_{(p)}\\), \\(\\mathbb{Z}_p\\) or \\(\\mathbb{Q}[x]_{(f)}\\).'
  );
  const isM = o => o.val.k === 'm';
  const valD = v => ({ data: { t: 'val' }, val: v, ftex: VR.name(v), vars: [] });
  const elt = input(
    o =>
      isM(o)
        ? `like (${o.val.x[0]}^2 + ${o.val.x[1]})/${o.val.x[1]}^3`
        : VR.p(o)
          ? 'like 50/3'
          : `like ${o.val.x}^2/(${o.val.x}+1)`,
    (o, s) => {
      if (isM(o)) MV.read(o.val, s);
      else VR.v(o.val, s);
      return s;
    }
  );
  const infv = k => (k === Infinity ? '\\infty' : k);
  const vT = (o, s) => {
    if (!isM(o)) return String(infv(VR.v(o.val, s)));
    const w = MV.val(o.val, s);
    return w ? MV.tex(o.val, w) : '\\infty';
  };
  const vS = (o, s) => {
    if (!isM(o)) return Math.sign(VR.v(o.val, s));
    const w = MV.val(o.val, s);
    return w ? Math.sign(MV.sign(o.val, w)) : 1;
  };
  window.valuationRing = s => {
    const t = s
      .replace(/ℤ/g, 'Z')
      .replace(/ℚ/g, 'Q')
      .replace(/[₀-₉]/g, c => c.charCodeAt(0) - 8320)
      .replace(/\s/g, '');
    let m;
    const mv = monoVal(t.replace(/√/g, 'sqrt'));
    if (mv) return mv;
    if ((m = /^Z_?\((\d+)\)$/.exec(t))) return valD({ k: 'p', p: prime(m[1]) });
    if ((m = /^Z_?(\d+)$/.exec(t))) return valD({ k: 'p', p: prime(m[1]), hat: true });
    if ((m = /^Q\[\[([a-z])\]\]$/.exec(t))) return valD({ k: 'x', x: m[1], f: [0n, 1n], hat: true });
    if ((m = /^Q\[([a-z])\]_?\((.*)\)$/.exec(t) || /^Q\[1\/([a-z])\]_?\((.*)\)$/.exec(t))) {
      const x = m[1];
      if (m[2].replace(/[()]/g, '') === `1/${x}`) return valD({ k: 'x', x, inf: true, f: [0n, 1n] });
      const [a, b] = ratio(m[2], x);
      if (b.length !== 1 || a.length < 2)
        throw new Bad('We localize at an irreducible polynomial, or at \\(1/x\\).');
      if (a.length > 2) {
        if (a.length === 3) {
          const D = a[1] * a[1] - 4n * a[0] * a[2];
          const r = D >= 0n ? big(Math.round(Math.sqrt(Number(D)))) : -1n;
          if (D >= 0n && r * r === D)
            throw new Bad('This polynomial is reducible, so its ideal is not prime.');
        }
      }
      return valD({ k: 'x', x, f: a });
    }
    throw new Bad(
      'Write a valuation ring like Z_(5), Z_5 for the p-adic integers, Q[x]_(x), Q[x]_(x^2+1), Q[x]_(1/x) or Q[[x]], or give the values of two variables, like v(x) = 1, v(y) = sqrt2.'
    );
  };
  KINDS.valuation = {
    label: 'Valuation ring',
    names: 'VOWAB',
    top: ['Uniformizer', 'Residue field', 'Fraction field', 'Value group', 'Rank', 'Completion'],
    auto: ['Uniformizer', 'Residue field'],
    tex: o => o.ftex,
    detail: o =>
      isM(o)
        ? o.val.x.map((x, i) => `v(${x}) = ${MV.tex(o.val, o.val.w[i])}`).join(',\\ ')
        : o.val.k === 'p'
          ? o.val.hat
            ? '\\text{the } p\\text{-adic integers}'
            : `\\{a/b : ${o.val.p} \\nmid b\\}`
          : o.val.inf
            ? '\\text{degree of the denominator minus degree of the numerator}'
            : '',
    chains: [
      {
        label: 'Ideals',
        when: o => !isM(o),
        run: o => {
          const t = VR.pi(o.val);
          const w = /^[0-9a-z]+$/.test(t) ? t : `(${t})`;
          return [0, 1, 2, 3, 4]
            .map(k => ({
              tex: k ? `(${w}${k > 1 ? `^{${k}}` : ''})` : nameOf(o),
              fixed: true,
              gap: k < 4 ? resTex(o.val) : ''
            }))
            .concat([{ tex: '(0)', fixed: true }]);
        }
      }
    ],
    ways: [
      {
        label: 'Valuation ring',
        fields: [text('t', 'Ring', 'Z_(5)', 'Z_(5), Z_5, Q[x]_(x), Q[x]_(1/x), or v(x) = 1, v(y) = sqrt2')],
        make: f => valuationRing(f.t)
      }
    ],
    groups: [
      {
        title: 'Compute',
        ops: [
          {
            label: 'Uniformizer',
            when: dvr,
            run: o => texAnswer(VR.pi(o.val)),
            say: 'A generator of the maximal ideal. Every nonzero ideal is generated by one of its powers.'
          },
          {
            label: 'Residue field',
            run: o =>
              isM(o)
                ? texAnswer(MV.free(o.val) ? '\\mathbb{Q}' : '\\mathbb{Q}(t)')
                : o.val.k === 'p'
                  ? objectAnswer('field', `\\mathbb{F}_{${o.val.p}}`, () =>
                      KINDS.field.ways[1].make({ p: String(o.val.p), n: '1', a: 'a' })
                    )
                  : o.val.inf || o.val.f.length === 2
                    ? texAnswer('\\mathbb{Q}')
                    : objectAnswer('field', resTex(o.val), () =>
                        numberField(FieldExt.polyCode(o.val.f, 'a'), 'a')
                      ),
            tex: '$/\\mathfrak{m}',
            say: ''
          },
          {
            label: 'Fraction field',
            run: o =>
              texAnswer(
                isM(o)
                  ? `\\mathbb{Q}(${o.val.x.join(', ')})`
                  : o.val.k === 'p'
                    ? o.val.hat
                      ? `\\mathbb{Q}_{${o.val.p}}`
                      : '\\mathbb{Q}'
                    : o.val.hat
                      ? `\\mathbb{Q}((${VR.pi(o.val)}))`
                      : `\\mathbb{Q}(${o.val.x})`
              ),
            say: ''
          },
          {
            label: 'Value group',
            run: o =>
              texAnswer(
                !isM(o)
                  ? '\\mathbb{Z}'
                  : MV.group(o.val) +
                      (o.val.n && MV.free(o.val)
                        ? ' \\subseteq \\mathbb{R}'
                        : !o.val.n && o.val.w[0].length > 1
                          ? ',\\ \\text{lexicographic order}'
                          : '')
              ),
            say: 'The values of the nonzero elements of the fraction field.'
          },
          {
            label: 'Rank',
            run: o => texAnswer(isM(o) ? MV.rank(o.val) : 1),
            say: 'The dimension of the ring. This is the number of nonzero prime ideals, which form a chain.'
          },
          {
            label: 'Noetherian?',
            run: o => boolAnswer(disc(o)),
            say: 'A valuation ring that is not a field is Noetherian exactly when its value group is \\(\\mathbb{Z}\\).'
          },
          {
            label: 'Completion',
            when: need(
              o => !isM(o) && !o.val.hat && (o.val.k === 'p' || o.val.f.length === 2),
              'This is complete already, or its completion is over a larger residue field.'
            ),
            run: o => {
              const v = { ...o.val, hat: true };
              return objectAnswer('valuation', VR.name(v), () => valD(v));
            },
            tex: '\\widehat{$}',
            say: ''
          }
        ]
      },
      {
        title: 'An element of the fraction field',
        input: elt,
        ops: [
          { label: 'Value', tex: 'v(~)', run: (o, { text: s }) => texAnswer(vT(o, s)), say: '' },
          {
            label: 'Is it in the ring?',
            tex: '~ \\in $\\,?',
            run: (o, { text: s }) => boolAnswer(vS(o, s) >= 0),
            why: (y, q, o, { text: s }) => `\\(v = ${vT(o, s)}\\)`,
            say: ''
          },
          {
            label: 'Is it a unit?',
            tex: '~ \\in $^{\\times}\\,?',
            run: (o, { text: s }) => boolAnswer(vS(o, s) === 0),
            why: (y, q, o, { text: s }) => `\\(v = ${vT(o, s)}\\)`,
            say: ''
          },
          {
            label: 'Unit times a power',
            when: dvr,
            run: (o, { text: s }) => {
              const v = VR.v(o.val, s);
              if (v === Infinity) throw new Bad('Enter a nonzero element.');
              const P = VR.pi(o.val);
              const w = /^[0-9a-z]+$/.test(P) ? P : `(${P})`;
              if (o.val.k !== 'p') return texAnswer(`u \\cdot ${w}^{${v}},\\ v(u) = 0`);
              const a = frac(s);
              const u = Q.mul(a, v < 0 ? [big(o.val.p) ** big(-v), 1n] : Q.fix(1n, big(o.val.p) ** big(v)));
              return texAnswer(`${Q.tex(u)} \\cdot ${w}^{${v}}`);
            },
            say: ''
          },
          {
            label: 'Expansion',
            when: need(
              o => o.val.k === 'p' || (!isM(o) && !o.val.inf && o.val.f.length === 2),
              'This needs a prime number or a linear polynomial.'
            ),
            run: (o, { text: s }) => {
              const n = VR.v(o.val, s);
              if (n === Infinity) return texAnswer(0);
              if (o.val.k === 'p') {
                const p = big(o.val.p);
                let a = frac(s);
                let u = Q.mul(a, n < 0 ? [p ** big(-n), 1n] : Q.fix(1n, p ** big(n)));
                const D = [];
                const K = Fp(o.val.p);
                for (let k = 0; k < 14; k++) {
                  const d = K.from(u[0], u[1]);
                  D.push(d);
                  u = Q.mul(Q.add(u, [-d, 1n]), Q.fix(1n, p));
                  if (u[0] === 0n) break;
                }
                const t = D.map((d, k) => [d, k + n]).filter(x => x[0]);
                return texAnswer(
                  t
                    .slice(0, 9)
                    .map(([d, k]) =>
                      k ? `${d === 1n ? '' : d + ' \\cdot '}${o.val.p}${k === 1 ? '' : `^{${k}}`}` : String(d)
                    )
                    .join(' + ') + (D.length === 14 ? ' + \\cdots' : '')
                );
              }
              const c = Q.fix(-o.val.f[0], o.val.f[1]);
              const A = S(Q, 12, 1);
              const x = A.add(A.v(0), A.konst(c));
              const ev = P => P.reduceRight((s, k) => A.add(A.mul(s, x), A.konst(Q.from(k))), new Map());
              const [a, b] = ratio(s, o.val.x);
              const down = f => {
                const k = A.ord(f);
                const h = new Map();
                for (const [m, z] of f) h.set(`${A.ex(m)[0] - k},0`, z);
                return h;
              };
              const f = A.div(down(ev(a)), down(ev(b)));
              const t =
                c[0] === 0n ? o.val.x : `(${o.val.x}${c[0] < 0n ? '+' : '-'}${Q.tex([bigAbs(c[0]), c[1]])})`;
              return texAnswer(
                [...f]
                  .sort((p, q) => A.ex(p[0])[0] - A.ex(q[0])[0])
                  .slice(0, 8)
                  .map(([m, z], i) => {
                    const k = A.ex(m)[0] + n;
                    const C = Q.tex(z);
                    return (
                      (i && !/^-/.test(C) ? '+' : '') +
                      (k ? (C === '1' ? '' : C === '-1' ? '-' : C) + t + (k === 1 ? '' : `^{${k}}`) : C)
                    );
                  })
                  .join('') + '+\\cdots'
              );
            },
            say: 'In powers of the uniformizer.'
          }
        ]
      },
      {
        title: 'polynomial',
        other: {
          kinds: ['polynomial'],
          match: (x, o) =>
            VR.p(o) && x.ring.type === 'poly' && x.ring.vars.length === 1 && x.ring.coef.type === 'Q'
        },
        ops: [
          {
            label: 'Newton polygon',
            tex: '\\text{Newton polygon of } #',
            show: 'newton',
            run: async (o, { other: f, ask }) => {
              const a = await ask(
                `demark(",", apply(1 + first degree ${f.v}, i -> toString coefficient((ring ${f.v})_0^i, ${f.v})))`
              );
              if (a.error) throw new Bad(a.error);
              const P = a.data.v
                .split(',')
                .map(frac)
                .map((c, i) => [i, c[0] === 0n ? Infinity : val(c[0], o.val.p) - val(c[1], o.val.p)])
                .filter(x => x[1] < Infinity);
              const H = [];
              for (const p of P) {
                while (H.length > 1) {
                  const [a, b] = H.slice(-2);
                  if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) <= 0) H.pop();
                  else break;
                }
                H.push(p);
              }
              return { t: 'newton', P, H, zero: P[0][0] };
            },
            say: 'A side of slope \\(-s\\) and length \\(n\\) means that \\(n\\) roots have value \\(s\\).'
          }
        ]
      },
      {
        title: 'Quotient',
        num: '2',
        when: o => VR.p(o),
        ops: [
          {
            label: 'Quotient by a power of the maximal ideal',
            tex: '$/\\mathfrak{m}^{@}',
            run: (o, { n }) => {
              const q = o.val.p ** whole(n, 1, 40, 'The power');
              if (q > 1e6) throw new Bad('This quotient is too large here.');
              return objectAnswer('ring', `\\mathbb{Z}/${q}`, () =>
                KINDS.ring.ways.find(w => w.label === 'ℤ/n').make({ n: String(q) })
              );
            },
            say: ''
          }
        ]
      },
      {
        title: 'An element of the fraction field',
        when: o => VR.p(o),
        input: elt,
        ops: [
          {
            label: 'Is it a square p-adically?',
            tex: o => `~ \\text{ a square in } \\mathbb{Q}_{${o.val.p}}?`,
            run: (o, { text: s }) =>
              boolAnswer(!!padicRoots([Q.neg(frac(s)), Q.zero, Q.one], o.val.p, 3).length),
            why: (y, q, o, { text: s }) =>
              y && frac(s)[0] !== 0n
                ? padicRoots([Q.neg(frac(s)), Q.zero, Q.one], o.val.p, 7)
                    .slice(0, 1)
                    .map(r => `\\(\\sqrt{~} = ${r}\\)`.replace('~', Q.tex(frac(s))))
                    .join('')
                : '',
            say: ''
          }
        ]
      },
      {
        title: 'polynomial',
        other: {
          kinds: ['polynomial'],
          match: (x, o) =>
            VR.p(o) && x.ring.type === 'poly' && x.ring.vars.length === 1 && x.ring.coef.type === 'Q'
        },
        ops: [
          {
            label: 'Roots in the p-adic numbers',
            tex: o => `# = 0 \\text{ in } \\mathbb{Q}_{${o.val.p}}`,
            run: async (o, { other: f, ask }) => {
              const c = await coefQ(f, ask, true);
              const R = padicRoots(c, o.val.p, 8);
              return R.length ? { t: 'steps', l: R } : texAnswer('\\varnothing');
            },
            say: 'By Hensel’s lemma, a simple root mod \\(p\\) lifts to exactly one root in \\(\\mathbb{Z}_p\\). When it is not simple we look at it mod higher powers.'
          },
          {
            label: 'Eisenstein?',
            tex: '# \\text{ Eisenstein at } $?',
            run: async (o, { other: f, ask }) => {
              const v = (await coefQ(f, ask)).map(c =>
                c[0] === 0n ? Infinity : val(c[0], o.val.p) - val(c[1], o.val.p)
              );
              const n = v.length - 1;
              o.eis = v;
              return boolAnswer(n > 0 && v[n] === 0 && v[0] === 1 && v.every((x, i) => i === n || x >= 1));
            },
            why: (y, q, o) => `values of the coefficients: \\(${o.eis.map(infv).join(',\\ ')}\\)`,
            say: 'The leading coefficient has value \\(0\\), the others have value at least \\(1\\), and the constant term has value exactly \\(1\\). Then the polynomial is irreducible, and a root generates a totally ramified extension.'
          }
        ]
      },
      {
        title: 'number field',
        other: { kinds: ['field'], match: (x, o) => VR.p(o) && !!x.number },
        ops: [
          {
            label: 'Extensions to the field',
            tex: '\\text{extensions of } v \\text{ to } #',
            run: async (o, { other: K }) => texAnswer(sTexP(o.val.p, await splitting(K, o.val.p), nameOf(K))),
            say: 'One valuation for each prime over \\(p\\), with ramification index \\(e\\) and residue degree \\(f\\), and \\(\\sum e f = [# : \\mathbb{Q}]\\).'
          }
        ]
      }
    ]
  };

  // the coefficients of a polynomial as fractions. With free we first divide out repeated factors
  const coefQ = async (f, ask, free) => {
    const a = await ask(
      free
        ? `(g := ${f.v} // gcd(${f.v}, diff((ring ${f.v})_0, ${f.v})); demark(",", apply(1 + first degree g, i -> toString coefficient((ring g)_0^i, g))))`
        : `demark(",", apply(1 + first degree ${f.v}, i -> toString coefficient((ring ${f.v})_0^i, ${f.v})))`
    );
    if (a.error) throw new Bad(a.error);
    return a.data.v.split(',').map(frac);
  };
  // the roots in Q_p of a squarefree polynomial, as expansions. Roots outside Z_p come from the reversed polynomial
  function padicRoots(c, p, digits) {
    const P = big(p);
    if (p > 5000) throw new Bad('A prime at most \\(5000\\) here.');
    const clearP = a => {
      let k = Infinity;
      a.forEach(x => {
        if (x !== 0n) k = Math.min(k, val(x, p));
      });
      const q = P ** big(k);
      return a.map(x => x / q);
    };
    const ev = (a, x, m) => a.reduceRight((s, y) => (((s * x + y) % m) + m) % m, 0n);
    const D = a => a.slice(1).map((x, i) => x * big(i + 1));
    const shift = (a, r) => {
      const b = [...a];
      for (let i = 0; i < b.length; i++) for (let j = b.length - 2; j >= i; j--) b[j] += r * b[j + 1];
      return b.map((x, i) => x * P ** big(i));
    };
    const T = digits + 6;
    const solve = (a, depth, only0) => {
      a = clearP(a);
      const d = D(a);
      const out = [];
      for (let r = 0n; r < (only0 ? 1n : P); r++) {
        if (ev(a, r, P) !== 0n) continue;
        if (ev(d, r, P) !== 0n) {
          let x = r,
            m = P;
          for (let i = 0; i < 7 && m < P ** big(T + 2); i++) {
            m = m * m;
            let u = 1n;
            let b = ev(d, x, m);
            let e = (m / P) * (P - 1n) - 1n;
            while (e) {
              if (e & 1n) u = (u * b) % m;
              b = (b * b) % m;
              e >>= 1n;
            }
            x = (((x - ev(a, x, m) * u) % m) + m) % m;
          }
          out.push(x % P ** big(T));
        } else {
          if (depth > 40) throw new Bad('Two roots are too close together here.');
          if (a.length > 1 && shift(a, r).every(x => x === 0n)) continue;
          for (const y of solve(shift(a, r), depth + 1)) out.push(r + P * y);
        }
      }
      return out;
    };
    const a = clear(c);
    const tex = (x, k) => {
      const L = [];
      for (let i = 0; L.length < digits && i < T; i++) {
        const d = x % P;
        x /= P;
        if (d) L.push([d, i + k]);
      }
      return L.length
        ? L.map(([d, i]) =>
            i ? `${d === 1n ? '' : d + ' \\cdot '}${p}${i === 1 ? '' : `^{${i}}`}` : String(d)
          ).join(' + ') + (x ? ' + \\cdots' : '')
        : '0';
    };
    const R = solve(a, 0).map(x => tex(x, 0));
    if (a[a.length - 1] % P === 0n) {
      const b = [...a].reverse();
      while (b.length && b[b.length - 1] === 0n) b.pop();
      for (const y of solve(b, 0, true)) {
        if (y === 0n) continue;
        const k = val(y, p);
        const M = P ** big(T - k);
        const u = (y / P ** big(k)) % M;
        let inv = 1n,
          e = (M / P) * (P - 1n) - 1n,
          z = u;
        while (e) {
          if (e & 1n) inv = (inv * z) % M;
          z = (z * z) % M;
          e >>= 1n;
        }
        R.push(tex(inv, -k));
      }
    }
    return R;
  }
  const resTex = v =>
    v.k === 'p'
      ? `\\mathbb{F}_{${v.p}}`
      : v.inf || v.f.length === 2
        ? '\\mathbb{Q}'
        : `\\mathbb{Q}[${v.x}]/(${tP(v.f, v.x)})`;
  window.DRAW = window.DRAW || {};
  window.DRAW.newton = {
    newton: (d, o) => {
      const el = Calc.el;

      const P = d.P;
      const mx = Math.max(...P.map(p => p[0]), 1);
      const lo = Math.min(0, ...P.map(p => p[1]));
      const hi = Math.max(1, ...P.map(p => p[1]));
      const u = Math.min(34, 220 / mx);
      const w = Math.min(26, 130 / (hi - lo));
      const X = i => 26 + i * u;
      const Y = k => 14 + (hi - k) * w;
      const V = svgNode('svg', {
        width: X(mx) + 20,
        height: Y(lo) + 24,
        role: 'img',
        'aria-label': 'Newton polygon'
      });
      for (let i = 0; i <= mx; i++)
        V.append(
          svgNode('line', { x1: X(i), x2: X(i), y1: Y(hi), y2: Y(lo), stroke: '#e6e4df' }),
          svgNode(
            'text',
            { x: X(i), y: Y(lo) + 17, 'text-anchor': 'middle', 'font-size': 11, fill: '#5b625c' },
            String(i)
          )
        );
      for (let k = lo; k <= hi; k++)
        V.append(
          svgNode('line', { x1: X(0), x2: X(mx), y1: Y(k), y2: Y(k), stroke: '#e6e4df' }),
          svgNode(
            'text',
            { x: 16, y: Y(k) + 4, 'text-anchor': 'end', 'font-size': 11, fill: '#5b625c' },
            String(k)
          )
        );
      V.append(
        svgNode('polyline', {
          points: d.H.map(p => `${X(p[0])},${Y(p[1])}`).join(' '),
          fill: 'none',
          stroke: '#007A86',
          'stroke-width': 2.4
        }),
        ...P.map(p => svgNode('circle', { cx: X(p[0]), cy: Y(p[1]), r: 4, fill: '#BA0C2F' }))
      );
      const sl = d.H.slice(1).map((q, i) => {
        const p = d.H[i];
        const n = q[0] - p[0];
        const s = Q.fix(big(p[1] - q[1]), big(n));
        return `${n} \\text{ root${n > 1 ? 's' : ''} with } v = ${Q.tex(s)}`;
      });
      if (d.zero) sl.unshift(`${d.zero} \\text{ root${d.zero > 1 ? 's' : ''} equal to } 0`);
      return el('div', {}, V, ...sl.map(s => el('div', {}, Calc.math(s))));
    }
  }.newton;
  const A = AREAS.find(a => a.label === 'Rings and fields');
  A.kinds.splice(3, 0, 'series');
  A.kinds.splice(5, 0, 'valuation');
  EXAMPLES.push(
    {
      label: 'Symbolic square',
      make: (add, run) => {
        const r = add('ring', auto.Qxyz.make());
        const i = add('ideal', KINDS.ideal.ways[0].make({ ring: r, gens: 'xy, yz, xz' }));
        run(i, 'Power', { n: '2' });
        run(i, 'Symbolic power', { n: '2' });
      }
    },
    {
      label: 'F-purity of a cubic',
      make: (add, run) => {
        for (const p of ['5', '7']) {
          const r = add('ring', polyRing(['x', 'y', 'z'], primeField(p)));
          const i = add('ideal', KINDS.ideal.ways[0].make({ ring: r, gens: 'x^3 + y^3 + z^3' }));
          const q = add('ring', quotientRing(i));
          run(q, 'F-pure?', {});
        }
      }
    },
    {
      label: 'Intersection multiplicity in ℚ[[x, y]]',
      make: (add, run) => {
        const r = add('ring', localRing(['x', 'y'], QQ));
        const i = add('ideal', KINDS.ideal.ways[0].make({ ring: r, gens: 'y^2 - x^3, y - x^2' }));
        for (const l of ['Multiplicity', 'Length']) run(i, l, {});
      }
    },
    {
      label: 'Newton polygon at 5',
      make: (add, run) => {
        const r = add('ring', auto.Qx.make());
        const f = add('polynomial', { def: `use ${r.v}; x^4+5*x^3+25*x+125`, ring: r });
        const v = add('valuation', valuationRing('Z_(5)'));
        run(v, 'Newton polygon', { other: f });
      }
    }
  );
  window.FIELDS = { Q, Fp };
  Object.assign(window, { readSeries: s => seriesD(read(s), s) });
})();
