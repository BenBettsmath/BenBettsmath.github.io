// The Galois group over Q of a polynomial, from its irreducible factors with rational coefficients (lowest degree first).
// Degree at most 4 uses the discriminant and the cubic resolvent. From degree 5 on we factor mod p: by Dedekind, the degrees
// are the cycle type of an element of the group. We answer only when those types prove what the group is.
const Galois = (() => {
  const big = BigInt;

  // a fraction [numerator, denominator] in lowest terms
  const frac = (n, d = 1n) => {
    if (d < 0n) {
      n = -n;
      d = -d;
    }
    const g = bigGcd(n, d) || 1n;
    return [n / g, d / g];
  };
  const read = s => {
    const [n, d] = s.trim().replace(/[()]/g, '').split('/');
    return frac(big(n), big(d || 1));
  };
  const add = (a, b) => frac(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
  const mul = (a, b) => frac(a[0] * b[0], a[1] * b[1]);
  const q = n => [big(n), 1n];
  const neg = a => [-a[0], a[1]];
  const sub = (a, b) => add(a, neg(b));

  // the integer square root of a BigInt, rounded
  const sqrt = n => {
    if (n < 2n) return n;
    let x = big(Math.floor(Math.sqrt(Number(n))));
    for (;;) {
      const y = (x + n / x) >> 1n;
      if (bigAbs(y - x) <= 1n) {
        for (const z of [y - 1n, y, y + 1n, x]) if (z * z === n) return z;
        return y;
      }
      x = y;
    }
  };
  const isSquare = a => {
    if (a[0] < 0n) return false;
    const n = a[0] * a[1];
    const r = sqrt(n);
    return r * r === n;
  };
  // the discriminant from the matrix of f'(C), C the companion matrix, for monic f
  function disc(f) {
    const n = f.length - 1;
    if (n < 2) return q(1);
    const lead = f[n];
    const m = f.map(c => mul(c, frac(lead[1], lead[0])));
    const mulx = v => {
      const t = v[n - 1];
      const w = [q(0), ...v.slice(0, n - 1)];
      return w.map((c, i) => sub(c, mul(t, m[i])));
    };
    let M = [];
    for (let j = 0; j < n; j++) {
      let v = Array.from({ length: n }, (_, i) => q(i === j ? 1 : 0));
      let s = Array(n).fill(q(0));
      for (let k = 1; k <= n; k++) {
        s = s.map((c, i) => add(c, mul(mul(q(k), m[k]), v[i])));
        v = mulx(v);
      }
      M.push(s);
    }
    let d = q(1);
    for (let i = 0; i < n; i++) {
      const p = M.findIndex((r, k) => k >= i && r[i][0] !== 0n);
      if (p < 0) return q(0);
      if (p !== i) {
        [M[i], M[p]] = [M[p], M[i]];
        d = neg(d);
      }
      d = mul(d, M[i][i]);
      for (let k = i + 1; k < n; k++) {
        const c = mul(M[k][i], frac(M[i][i][1], M[i][i][0]));
        if (c[0] !== 0n) M[k] = M[k].map((x, j) => sub(x, mul(c, M[i][j])));
      }
    }
    let l = q(1);
    for (let i = 0; i < 2 * n - 2; i++) l = mul(l, lead);
    d = mul(d, l);
    return ((n * (n - 1)) / 2) % 2 ? neg(d) : d;
  }

  function rationalRoots(f) {
    // f monic of degree 3
    let L = 1n;
    for (const c of f) L = (L * c[1]) / bigGcd(L, c[1]);
    const n = f.length - 1;
    const g = f.map((c, i) => (c[0] * L ** big(n - i)) / c[1]); // roots scaled by L are integers
    const ev = x => g.reduceRight((s, c) => s * x + c, 0n);
    const out = [];
    const num = realRoots(g.map(Number));
    for (const r of num)
      for (const d of [-2n, -1n, 0n, 1n, 2n]) {
        const x = big(Math.round(r)) + d;
        if (ev(x) === 0n && !out.some(y => y === x)) out.push(x);
      }
    return out.map(x => frac(x, L));
  }
  function complexRoots(c) {
    // Durand-Kerner
    const n = c.length - 1;
    const a = c.map(x => x / c[n]);
    const R = 1 + Math.max(...a.slice(0, n).map(Math.abs));
    let z = Array.from({ length: n }, (_, k) => [
      R * Math.cos((2 * Math.PI * k) / n + 0.4) * 0.7,
      R * Math.sin((2 * Math.PI * k) / n + 0.4) * 0.7
    ]);
    const M = (u, v) => [u[0] * v[0] - u[1] * v[1], u[0] * v[1] + u[1] * v[0]];
    for (let it = 0; it < 2000; it++) {
      let ch = 0;
      z = z.map((x, i) => {
        let p = [1, 0];
        for (let k = n - 1; k >= 0; k--) {
          p = M(p, x);
          p[0] += a[k];
        }
        let dn = [1, 0];
        z.forEach((y, j) => {
          if (j !== i) dn = M(dn, [x[0] - y[0], x[1] - y[1]]);
        });
        const m = dn[0] ** 2 + dn[1] ** 2 || 1e-300;
        const d = M(p, [dn[0] / m, -dn[1] / m]);
        ch = Math.max(ch, Math.hypot(...d) / (1 + Math.hypot(...x)));
        return [x[0] - d[0], x[1] - d[1]];
      });
      if (ch < 1e-14) break;
    }
    return z;
  }
  const realRoots = c =>
    complexRoots(c)
      .filter(z => Math.abs(z[1]) < 1e-5 * (1 + Math.abs(z[0])))
      .map(z => z[0]);
  // degrees of the factors of an integer polynomial mod p, or null when p is bad
  function degreesMod(f, p) {
    const md = x => ((x % p) + p) % p;
    const inv = x => {
      let r = 1,
        b = md(x),
        e = p - 2;
      while (e) {
        if (e & 1) r = (r * b) % p;
        b = (b * b) % p;
        e >>= 1;
      }
      return r;
    };
    const trim = a => {
      while (a.length && !a[a.length - 1]) a.pop();
      return a;
    };
    const monic = a => {
      const i = inv(a[a.length - 1]);
      return a.map(x => (x * i) % p);
    };
    const mod = (a, b) => {
      a = [...a];
      const i = inv(b[b.length - 1]);
      while (a.length >= b.length) {
        const c = (a[a.length - 1] * i) % p;
        const s = a.length - b.length;
        if (c) b.forEach((x, j) => (a[s + j] = md(a[s + j] - c * x)));
        a.pop();
      }
      return trim(a);
    };
    const quo = (a, b) => {
      a = [...a];
      const i = inv(b[b.length - 1]);
      const out = [];
      while (a.length >= b.length) {
        const c = (a[a.length - 1] * i) % p;
        const s = a.length - b.length;
        out[s] = c;
        b.forEach((x, j) => (a[s + j] = md(a[s + j] - c * x)));
        a.pop();
      }
      return out;
    };
    const g = (a, b) => {
      while (b.length) [a, b] = [b, mod(a, b)];
      return monic(a);
    };
    const times = (a, b, m) => {
      const c = Array(a.length + b.length - 1).fill(0);
      a.forEach((x, i) => b.forEach((y, j) => (c[i + j] = (c[i + j] + x * y) % p)));
      return mod(c, m);
    };
    let h = trim(f.map(c => Number(((c % big(p)) + big(p)) % big(p))));
    if (h.length !== f.length) return null;
    h = monic(h);
    const d = trim(h.map((c, i) => (c * i) % p).slice(1));
    if (!d.length || g(h, d).length > 1) return null;
    const out = [];
    let x = mod([0, 1], h),
      k = 0;
    while (h.length > 1) {
      k++;
      if (2 * k > h.length - 1) {
        out.push(h.length - 1);
        break;
      }
      let r = [1],
        b = x,
        e = p;
      while (e) {
        if (e & 1) r = r.length ? times(r, b, h) : r;
        b = b.length ? times(b, b, h) : b;
        e >>= 1;
      }
      x = r;
      const y = [...x];
      while (y.length < 2) y.push(0);
      y[1] = md(y[1] - 1);
      const u = trim(y);
      const w = u.length ? g(h, u) : h;
      if (w.length > 1) {
        for (let i = 0; i < (w.length - 1) / k; i++) out.push(k);
        h = quo(h, w);
        x = h.length > 1 ? mod(x, h) : x;
      }
    }
    return out.sort((a, b) => b - a);
  }
  const integral = f => {
    let L = 1n;
    for (const c of f) L = (L * c[1]) / bigGcd(L, c[1]);
    const g = f.map(c => (c[0] * L) / c[1]);
    const h = g.reduce(bigGcd, 0n);
    return g.map(c => c / h);
  };
  const primes = (() => {
    const s = [];
    const out = [];
    for (let i = 2; i < 4000; i++)
      if (!s[i]) {
        out.push(i);
        for (let j = i * i; j < 4000; j += i) s[j] = 1;
      }
    return out;
  })();
  const power = (t, k) =>
    t
      .flatMap(c => {
        const g = Number(bigGcd(big(c), big(k)));
        return Array(g).fill(c / g);
      })
      .sort((a, b) => b - a);
  const P = (gens, tex) => ({ gens, tex });

  // the Galois group of an irreducible polynomial with the reason, or null when our tests do not decide it
  function irreducible(f) {
    const n = f.length - 1;
    const D = disc(f);
    const sq = isSquare(D);
    if (n === 1) return P([], '1');
    if (n === 2) return P(['(1 2)'], 'C_{2}');
    if (n === 3) return sq ? P(['(1 2 3)'], 'C_{3}') : P(['(1 2 3)', '(1 2)'], 'S_{3}');
    if (n === 4) {
      const l = f[4];
      const [d, c, b, a] = f.slice(0, 4).map(x => mul(x, frac(l[1], l[0])));
      const R = [
        sub(mul(mul(q(4), b), d), add(mul(mul(a, a), d), mul(c, c))),
        sub(mul(a, c), mul(q(4), d)),
        neg(b),
        q(1)
      ];
      const r = rationalRoots(R);
      if (!r.length) return sq ? P(['(1 2 3)', '(2 3 4)'], 'A_{4}') : P(['(1 2 3 4)', '(1 2)'], 'S_{4}');
      if (r.length === 3) return P(['(1 2)(3 4)', '(1 3)(2 4)'], 'C_{2} \\times C_{2}');
      const t = r[0];
      const u = mul(sub(mul(a, a), mul(q(4), sub(b, t))), D);
      const v = mul(sub(mul(t, t), mul(q(4), d)), D);
      return isSquare(u) && isSquare(v) ? P(['(1 2 3 4)'], 'C_{4}') : P(['(1 2 3 4)', '(1 3)'], 'D_{8}');
    }
    const g = integral(f);
    const types = new Map();
    let used = 0;
    for (const p of primes) {
      const t = degreesMod(g, p);
      if (!t) continue;
      types.set(t.join(), t);
      if (++used > 400) break;
    }
    const T = [...types.values()];
    const has = k =>
      T.some(t => {
        const m = t.reduce((a, b) => (a * b) / Number(bigGcd(big(a), big(b))), 1);
        for (let e = 1; e <= m; e++)
          if (m % e === 0) {
            const u = power(t, e);
            if (u[0] === k && (u[1] || 1) === 1) return true;
          }
        return false;
      });
    const primitive = isPrime(n) || T.some(t => t[0] === n - 1);
    if (primitive && has(2)) return { sym: n, tex: `S_{${n}}` };
    if (primitive && has(3)) return sq ? { alt: n, tex: `A_{${n}}` } : { sym: n, tex: `S_{${n}}` };
    throw new Error(
      `We could not prove which group it is. It is ${sq ? '' : 'not '}contained in \\(A_{${n}}\\), and factoring mod p shows elements with cycle types ${T.sort(
        (a, b) => a[0] - b[0]
      )
        .map(t => '(' + t.join(',') + ')')
        .join(' ')}.`
    );
  }
  const isPrime = n => {
    for (let i = 2; i * i <= n; i++) if (n % i === 0) return false;
    return n > 1;
  };
  function group(factors) {
    // distinct irreducible factors
    const F = factors.filter(f => f.length > 2);
    if (!F.length) return P([], '1');
    if (F.length === 1) return irreducible(F[0]);
    const two = F.filter(f => f.length === 3);
    const rest = F.filter(f => f.length > 3);
    if (rest.length > 1 || (rest.length && rest[0].length !== 4))
      throw new Error(
        'For a reducible polynomial, this handles quadratic factors and at most one cubic factor.'
      );
    const reps = [];
    for (const f of two) {
      const d = disc(f);
      const m = reps.length;
      let dep = false;
      for (let s = 0; s < 1 << m && !dep; s++) {
        let x = d;
        for (let i = 0; i < m; i++) if ((s >> i) & 1) x = mul(x, reps[i]);
        dep = isSquare(x);
      }
      if (!dep) reps.push(d);
    }
    const shift = (i, o) => `(${o + 2 * i + 1} ${o + 2 * i + 2})`;
    if (!rest.length)
      return P(
        reps.map((_, i) => shift(i, 0)),
        reps.map(() => 'C_{2}').join(' \\times ')
      );
    const D = disc(rest[0]);
    const cyc = isSquare(D);
    let inside = false;
    if (!cyc)
      for (let s = 1; s < 1 << reps.length && !inside; s++) {
        let x = D;
        for (let i = 0; i < reps.length; i++) if ((s >> i) & 1) x = mul(x, reps[i]);
        inside = isSquare(x);
        if (inside) reps.splice(Math.log2(s & -s), 1);
      }
    return P([...(cyc ? ['(1 2 3)'] : ['(1 2 3)', '(1 2)']), ...reps.map((_, i) => shift(i, 3))], '');
  }
  // a reason, as text, why a polynomial that is irreducible over Q is irreducible, or '' when none of these tests shows it
  function irreducibleBecause(f) {
    const g = integral(f);
    const n = g.length - 1;
    if (n === 1) return 'degree \\(1\\)';
    const small = primes.filter(p => p < 200);
    const eisenstein = h =>
      small.find(p => {
        const q = big(p);
        return h[n] % q !== 0n && h.slice(0, n).every(c => c % q === 0n) && h[0] % (q * q) !== 0n;
      });
    const why = p => `Eisenstein at \\(${p}\\)`;
    let p = eisenstein(g);
    if (p) return why(p);
    if (n <= 3) return `degree \\(${n}\\), no root in \\(\\mathbb{Q}\\)`;
    p = small.find(p => {
      const d = degreesMod(g, p);
      return d && d.length === 1;
    });
    if (p) return `irreducible mod \\(${p}\\)`;
    for (const c of [1, -1, 2, -2, 3, -3]) {
      let h = [0n];
      for (let i = n; i >= 0; i--) {
        const s = Array(h.length + 1).fill(0n);
        h.forEach((x, j) => {
          s[j + 1] += x;
          s[j] += x * big(c);
        });
        s[0] += g[i];
        h = s;
      }
      h = h.slice(0, n + 1);
      p = eisenstein(h);
      if (p) return `\\(x \\mapsto x ${c < 0 ? '-' : '+'} ${Math.abs(c)}\\), ${why(p)}`;
    }
    return '';
  }
  return {
    read,
    irreducibleBecause,
    disc,
    group,
    complexRoots,
    degreesMod,
    integral,
    show: a => (a[1] === 1n ? String(a[0]) : `${a[0]}/${a[1]}`)
  };
})();
if (typeof module !== 'undefined') module.exports = Galois;
