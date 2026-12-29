// Field extensions of Q inside the complex numbers. An extension is E = { fs, Z, z, G }: polynomials, their roots to about 600 digits (Z) and as
// decimals (z), and the Galois group G as permutations of the roots. A subfield is the fixed field of a subgroup H of G.
// We find G as the smallest subgroup H for which the sums over H of the powers of a generic combination of the roots are integers.
(() => {
  const Gp = Groups;
  const B = 2000n;
  const HALF = 1n << (B - 1n);
  const TINY = 1n << (B - 400n);
  const big = BigInt;

  const mul = (a, b) => [(a[0] * b[0] - a[1] * b[1]) >> B, (a[0] * b[1] + a[1] * b[0]) >> B];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const int = n => [big(n) << B, 0n];
  const times = (n, a) => [big(n) * a[0], big(n) * a[1]];
  const div = (a, b) => {
    const d = (b[0] * b[0] + b[1] * b[1]) >> B;
    return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
  };
  const near = a => {
    const n = (a[0] + HALF) >> B;
    return bigAbs(a[0] - (n << B)) < TINY && bigAbs(a[1]) < TINY ? n : null;
  };
  const same = (a, b) => bigAbs(a[0] - b[0]) < TINY && bigAbs(a[1] - b[1]) < TINY;
  const dbl = a => a.map(x => Number(x >> (B - 60n)) / 2 ** 60);
  const fix = x => {
    const e = big(Math.round(x * 2 ** 40));
    return e << (B - 40n);
  };
  const sci = c => {
    const m = c.reduce((a, x) => (bigAbs(x) > a ? bigAbs(x) : a), 1n);
    const k = Math.max(0, m.toString().length - 280);
    return c.map(x => Number(x / 10n ** big(k)));
  };
  // all complex roots of a squarefree integer polynomial c[0] + c[1] x + ..., numbered by their angle
  function roots(c) {
    const d = c.map((x, i) => x * big(i)).slice(1);
    const ev = (p, z) => p.reduceRight((s, x) => add(mul(s, z), int(x)), [0n, 0n]);
    const L = Galois.complexRoots(sci(c)).map(z => {
      let w = z.map(fix);
      for (let i = 0; i < 16; i++) {
        const e = div(ev(c, w), ev(d, w));
        w = sub(w, e);
        if (bigAbs(e[0]) + bigAbs(e[1]) < 1n << 60n) break;
      }
      return w;
    });
    if (L.some((a, i) => L.some((b, j) => j < i && same(a, b))))
      throw new Bad('The roots are too close together to tell apart here.');
    return L.sort((a, b) =>
      byAngle(
        dbl(a).map(x => (Math.abs(x) < 1e-12 ? 0 : x)),
        dbl(b).map(x => (Math.abs(x) < 1e-12 ? 0 : x))
      )
    );
  }
  const phiN = n => {
    let r = n;
    for (const [p] of Gp.primeFactors(n)) r -= r / p;
    return r;
  };
  const cyclo = (() => {
    const memo = {};
    return n => {
      if (memo[n]) return memo[n];
      let a = [-1n, ...Array(n - 1).fill(0n), 1n];
      for (let d = 1; d < n; d++)
        if (n % d === 0) {
          const b = cyclo(d);
          const q = [];
          a = [...a];
          while (a.length >= b.length) {
            const t = a[a.length - 1];
            const s = a.length - b.length;
            q[s] = t;
            b.forEach((x, i) => {
              a[s + i] -= t * x;
            });
            a.pop();
          }
          a = Array.from(q, x => x || 0n);
        }
      return (memo[n] = a);
    };
  })();

  // a monic integer polynomial that defines the same field: we scale the root by the leading coefficient
  const monic = c => {
    const l = c[c.length - 1];
    const n = c.length - 1;
    return l === 1n
      ? c
      : l === -1n
        ? c.map(x => -x)
        : c.map((x, i) => (i === n ? 1n : x * l ** big(n - 1 - i)));
  };
  // what we know about one polynomial before we look for its group
  function shape(c) {
    const n = c.length - 1;
    if (n > 2 && c.slice(1, n).every(x => x === 0n)) return { t: 'rad', n, a: -c[0] };
    for (let m = 5; m <= 60; m++)
      if (phiN(m) === n && cyclo(m).every((x, i) => x === c[i])) return { t: 'cyc', m, n };
    return { t: 'gen', n };
  }
  function bound(c, Z) {
    // a group of permutations that contains the Galois group
    const s = shape(c);
    const n = c.length - 1;
    const all = Array.from({ length: n }, (_, i) => i);
    const find = w => Z.findIndex(z => same(z, w));
    if (s.t === 'gen') {
      if (n > 5)
        throw new Bad(
          'We find Galois groups of irreducible polynomials up to degree \\(5\\), of \\(x^n - a\\), of cyclotomic polynomials and of products of these.'
        );
      return n < 2 ? [] : [all.map(i => (i + 1) % n), all.map(i => (i < 2 ? 1 - i : i))];
    }
    if (s.t === 'rad') {
      const q = Z.map(z => div(z, Z[0]));
      const at = w => q.findIndex(z => same(z, w));
      let g = null;
      for (const z of q) {
        let k = 1,
          p = z;
        while (!same(p, int(1))) {
          p = mul(p, z);
          k++;
        }
        if (k === n) {
          g = z;
          break;
        }
      }
      const pw = [int(1)];
      for (let i = 1; i < n; i++) pw.push(mul(pw[i - 1], g));
      const ix = pw.map(at);
      const ex = all.map(i => ix.indexOf(i));
      const perm = f => all.map(i => ix[((f(ex[i]) % n) + n) % n]);
      return [perm(e => e + 1), ...all.filter(u => u > 1 && Gp.gcd(u, n) === 1).map(u => perm(e => e * u))];
    }
    const m = s.m;
    const pow = (z, k) => {
      let r = int(1);
      while (k--) r = mul(r, z);
      return r;
    };
    return Array.from({ length: m }, (_, u) => u)
      .filter(u => u > 1 && Gp.gcd(u, m) === 1)
      .map(u => Z.map(z => find(pow(z, u))));
  }
  function search(W, Z) {
    // the smallest subgroup of W whose sums of powers are integers
    if (W.n > 200) throw new Bad('The possible Galois groups are too large to search here.');
    const C = Z.length < 5 ? [1, 3, 7, 12] : [1, 2, 4, 7, 11, 16, 22, 29, 37, 46, 56, 67, 79, 92];
    let im;
    for (let t = 0; ; t++) {
      im = W.perms.map(p =>
        p.reduce((s, j, i) => add(s, times((C[i] || i * i * 3 + 1) + t * i * i, Z[j])), [0n, 0n])
      );
      if (!im.some((a, i) => im.some((b, j) => j < i && same(a, b)))) break;
      if (t > 9) throw new Bad('We could not tell the roots apart.');
    }
    // the sums of the first |H| powers over H are integers exactly when the polynomial with these |H| roots has integer coefficients, that is when H contains the group
    const pw = [null, im];
    const power = k => {
      while (pw.length <= k) pw.push(pw[pw.length - 1].map((a, i) => mul(a, im[i])));
      return pw[k];
    };
    const ok = H => {
      for (let k = 1; k <= H.length; k++) {
        const P = power(k);
        if (near(H.reduce((s, h) => add(s, P[h]), [0n, 0n])) === null) return false;
      }
      return true;
    };
    for (const H of Gp.subgroups(W))
      if (H.length === W.n || ok(H))
        return Gp.fromPerms(H.length > 1 ? Gp.smallGensOf(W, H).map(h => W.perms[h]) : [Z.map((_, i) => i)]);
    throw new Bad('We could not find the Galois group.');
  }
  const memo = new Map();
  function extension(fs) {
    // fs: integer polynomials, squarefree and without common roots
    fs = fs.map(monic).filter((c, i, L) => L.findIndex(d => d.join() === c.join()) === i);
    const key = fs
      .map(c => c.join())
      .sort()
      .join(';');
    if (memo.has(key)) return memo.get(key);
    const parts = fs.map(c => {
      const Z = roots(c);
      const W = Gp.fromPerms([Z.map((_, i) => i), ...bound(c, Z)]);
      return { Z, g: Z.length === 1 ? W : search(W, Z) };
    });
    const Z = parts.flatMap(p => p.Z);
    let G;
    if (parts.length === 1) G = parts[0].g;
    else {
      let off = 0;
      const gens = parts.flatMap(p => {
        const o = off;
        off += p.Z.length;
        return p.g.gens.map(x => {
          const q = Z.map((_, i) => i);
          p.g.perms[x].forEach((j, i) => {
            q[o + i] = o + j;
          });
          return q;
        });
      });
      const size = parts.reduce((a, p) => a * p.g.n, 1);
      if (size > 200) throw new Bad('The possible Galois groups are too large to search here.');
      G = search(Gp.fromPerms(gens.length ? gens : [Z.map((_, i) => i)]), Z);
    }
    const E = { fs, Z, z: Z.map(dbl), G, key, fix: new Map() };
    let k = 0;
    E.part = parts.map(p => {
      const a = k;
      k += p.Z.length;
      return [a, k];
    });
    memo.set(key, E);
    return E;
  }
  // ---------- subfields ----------
  const keyH = H => [...H].sort((a, b) => a - b).join();
  const sq = n => {
    let s = n < 0n ? -1n : 1n,
      m = bigAbs(n);
    for (let p = 2n; p * p <= m && p < 100000n; p++) while (m % (p * p) === 0n) m /= p * p;
    return s * m;
  };

  // the complex number that a sum of monomials in the roots gives
  const valueOf = (E, T) =>
    T.reduce(
      (s, [c, e]) =>
        add(
          s,
          times(
            c,
            e.reduce((p, k, i) => {
              for (let j = 0; j < k; j++) p = p ? mul(p, E.Z[i]) : E.Z[i];
              return p;
            }, null) || int(1)
          )
        ),
      [0n, 0n]
    );

  // applies the automorphism g to a sum of monomials in the roots
  const move = (E, g, T) =>
    T.map(([c, e]) => {
      const f = e.map(() => 0);
      e.forEach((k, i) => {
        f[E.G.perms[g][i]] = k;
      });
      return [c, f];
    });

  // such a sum in LaTeX, where rt(i) names the root number i
  function termTex(T, rt) {
    const S = [...T].sort((a, b) => (b[1].join() < a[1].join() ? -1 : 1));
    return S.map(([c, e], n) => {
      const m = e.map((k, i) => (k ? rt(i) + (k > 1 ? `^{${k}}` : '') : '')).join('');
      const a = Math.abs(c);
      return (c < 0 ? '-' : n ? '+' : '') + (a === 1 && m ? '' : a) + m;
    }).join('');
  }

  // the polynomial with the given roots, or null when its coefficients are not integers
  function polyOf(vals) {
    let p = [int(1)];
    for (const v of vals) {
      const q = [[0n, 0n], ...p];
      p.forEach((x, i) => {
        q[i] = sub(q[i], mul(v, x));
      });
      p = q;
    }
    const c = p.map(near);
    return c.some(x => x === null) ? null : c;
  }
  const height = c => c.slice(0, -1).reduce((s, x) => s + bigAbs(x).toString(2).length, 0);

  // a generator of the field fixed by H with its minimal polynomial. We try sums of monomials over H and keep the simplest
  function fixed(E, H) {
    // { terms, val, poly }: a generator of the field fixed by H, a combination of the roots, and its minimal polynomial
    const k = keyH(H);
    if (E.fix.has(k)) return E.fix.get(k);
    const G = E.G;
    const n = E.Z.length;
    const d = G.n / H.length;
    const reps = [];
    {
      const seen = new Set();
      for (const g of Gp.all(G))
        if (!seen.has(g)) {
          reps.push(g);
          H.forEach(h => seen.add(G.mul(g, h)));
        }
    }
    if (d === 1) {
      const r = { terms: [[1, E.Z.map(() => 0)]], val: int(1), poly: [-1n, 1n], d };
      E.fix.set(k, r);
      return r;
    }
    const unit = L => {
      const e = E.Z.map(() => 0);
      L.forEach(i => {
        e[i]++;
      });
      return e;
    };
    const orbit = e => {
      const m = new Map();
      for (const h of H) {
        const f = move(E, h, [[1, e]])[0][1];
        m.set(f.join(), f);
      }
      return [...m.values()].map(f => [1, f]);
    };
    const M = [];
    const I = E.Z.map((_, i) => i).filter(i => near(E.Z[i]) === null);
    const had = new Set();
    const push = L => {
      const T = orbit(unit(L));
      const key = T.map(t => t[1].join())
        .sort()
        .join(';');
      if (!had.has(key)) {
        had.add(key);
        M.push(T);
      }
    };
    for (const i of I) push([i]);
    for (const i of I) for (const j of I) if (i < j) push([i, j]);
    for (const i of I) push([i, i]);
    if (n <= 8) {
      for (const i of I) for (const j of I) if (i !== j) push([i, i, j]);
      for (const i of I) for (const j of I) for (const l of I) if (i < j && j < l) push([i, j, l]);
    }
    if (n <= 8) {
      for (const i of I) for (const j of I) if (i !== j) push([i, i, i, j]);
    }
    {
      const van = p => p.flatMap((i, k) => Array(k).fill(i));
      const J = I.slice(0, 6);
      for (let t = 0; t < J.length; t++)
        for (const b of [1, -1]) {
          const p = J.map((_, k) => J[(((t + b * k) % J.length) + J.length) % J.length]);
          push(van(p));
          push(van([p[1], p[0], ...p.slice(2)]));
        }
    }
    let best = null,
      tries = 0;
    const test = T => {
      const V = reps.map(g => valueOf(E, move(E, g, T)));
      for (let a = 0; a < V.length; a++) for (let b = 0; b < a; b++) if (same(V[a], V[b])) return;
      let p = polyOf(V);
      if (!p) return;
      let val = V[0],
        S = T;
      const t = -p[d - 1];
      if (t % big(d) === 0n && t !== 0n && bigAbs(t) < 1n << 50n) {
        const s = t / big(d);
        p = polyOf(V.map(v => sub(v, int(s))));
        val = sub(val, int(s));
        S = [...T, [-Number(s), E.Z.map(() => 0)]];
      }
      const cost = height(p) + 1.5 * S.length;
      tries++;
      if (!best || cost < best.cost) best = { terms: S, val, poly: p, cost, d };
    };
    for (const T of M) {
      test(T);
      if (tries >= (G.n > 24 ? 4 : 14)) break;
    }
    if (!best)
      for (const c of [1, -1, 2, -2, 3]) {
        for (let i = 0; i < Math.min(M.length, 16) && tries < 6; i++)
          for (let j = 0; j < i && tries < 6; j++) test([...M[j], ...M[i].map(([a, e]) => [a * c, e])]);
        if (best) break;
      }
    if (!best)
      for (const c of [2, 3, 5, 7]) {
        test(I.flatMap((i, a) => orbit(unit([i])).map(([, e]) => [c ** a, e])));
        if (best) break;
      }
    if (!best) throw new Bad('We could not find a generator of this field.');
    E.fix.set(k, best);
    return best;
  }
  const radical = (n, a) => {
    const s = String(a);
    return n === 2 ? (a === '-1' || s === '-1' ? 'i' : `\\sqrt{${s}}`) : `\\sqrt[${n}]{${s}}`;
  };
  const stab = (E, L) => Gp.all(E.G).filter(g => L.every(i => E.G.perms[g][i] === i));
  const eq = (A, C) => A.length === C.length && keyH(A) === keyH(C);
  const meet = (A, C) => {
    const s = new Set(C);
    return A.filter(x => s.has(x));
  };

  // the quadratic subfields, each with the squarefree integer whose square root generates it
  function quads(E) {
    if (E.quads) return E.quads;
    const L = [];
    try {
      for (const H of Gp.normalSubgroups(E.G))
        if (E.G.n === 2 * H.length) {
          const p = fixed(E, H).poly;
          L.push([H, sq(p[1] * p[1] - 4n * p[0])]);
        }
    } catch (e) {
      if (!(e instanceof Bad || e instanceof Gp.GroupError)) throw e;
    }
    return (E.quads = L.sort((a, b) => Number(bigAbs(a[1]) - bigAbs(b[1])) || Number(b[1] - a[1])));
  }
  // a root of one of the polynomials, written as a radical when it is one
  function rootTex(E, i) {
    const k = E.part.findIndex(([a, b]) => i >= a && i < b);
    const c = E.fs[k];
    const n = c.length - 1;
    if (n === 1) return String(-c[0]);
    if (n === 2 && c[1] === 0n)
      return (E.z[i][0] < -1e-9 || E.z[i][1] < -1e-9 ? '-' : '') + (c[0] === 1n ? 'i' : `\\sqrt{${-c[0]}}`);
    if (n > 2 && c.slice(1, n).every(x => x === 0n) && Math.abs(E.z[i][1]) < 1e-12 && E.z[i][0] > 0)
      return radical(n, -c[0]);
    if (n > 2 && n % 2 && c.slice(1, n).every(x => x === 0n) && Math.abs(E.z[i][1]) < 1e-12)
      return `\\sqrt[${n}]{${-c[0]}}`;
    return `r_{${i + 1}}`;
  }
  function name(E, H) {
    // Q(sqrt 2, i) and so on
    E.names = E.names || new Map();
    const k = keyH(H);
    if (E.names.has(k)) return E.names.get(k);
    const G = E.G;
    const d = G.n / H.length;
    let t = null;
    const Q = quads(E);
    const put = L => `\\mathbb{Q}(${L.join(',\\,')})`;
    if (d === 1) t = '\\mathbb{Q}';
    if (!t && d === 2) {
      const q = Q.find(q => eq(q[0], H));
      if (q) t = put([radical(2, q[1])]);
    }
    const comp = (start, L) => {
      let I = Gp.all(G);
      const out = [];
      for (const [S, x] of [...start, ...L]) {
        if (!H.every(h => S.includes(h))) continue;
        const J = meet(I, S);
        if (J.length < I.length) {
          I = J;
          out.push(x);
        }
        if (I.length === H.length) return out;
      }
      return null;
    };
    if (!t) {
      const q = Q.map(([S, a]) => [S, radical(2, a)]);
      const c = comp([], q);
      if (c && c.length < 4) t = put(c);
      else {
        const R = E.Z.map((_, i) => [stab(E, [i]), rootTex(E, i), i]).filter(r => r[0].length < G.n);
        const nice = R.filter(r => !/r_/.test(r[1]));
        const a = comp(nice, q);
        const one = R.find(r => eq(r[0], H));
        if (nice.length && comp(nice, [])) t = put(comp(nice, []));
        else if (a && a.length < 4) t = put(a);
        else if (one) t = put([one[1]]);
        else {
          const b = comp([...nice, ...R], q);
          if (b && b.length < 4) t = put(b);
        }
      }
    }
    if (!t && E.fs.length === 1 && shape(E.fs[0]).t === 'cyc' && H.length === 1)
      t = `\\mathbb{Q}(\\zeta_{${shape(E.fs[0]).m}})`;
    if (!t) {
      const F = fixed(E, H);
      t =
        F.terms.length > 3 || F.terms.reduce((m, x) => m + x[1].reduce((p, k) => p + k, 0), 0) > 7
          ? null
          : put([
              termTex(
                F.terms.filter(x => x[1].some(k => k)),
                i => rootTex(E, i).replace(/^(-.*)$/, '($1)')
              )
            ]);
      if (!t) t = '\\mathbb{Q}(\\alpha)';
    }
    if (E.fs.length === 1 && shape(E.fs[0]).t === 'cyc' && H.length === 1)
      t = `\\mathbb{Q}(\\zeta_{${shape(E.fs[0]).m}})`;
    E.names.set(k, t);
    return t;
  }

  // an integer polynomial in LaTeX, lowest coefficient first in the list
  const polyTex = (c, v = 'x') =>
    c
      .map((a, i) => [a, i])
      .reverse()
      .filter(t => t[0] !== 0n)
      .map(
        ([a, i], n) =>
          (a < 0n ? '-' : n ? '+' : '') +
          (bigAbs(a) === 1n && i ? '' : bigAbs(a)) +
          (i ? v + (i > 1 ? `^{${i}}` : '') : '')
      )
      .join('');
  const polyCode = (c, v) =>
    c
      .map((a, i) => `(${a})*${v}^${i}`)
      .filter((_, i) => c[i] !== 0n)
      .join('+');
  // the field object for a subgroup, or for the field we want
  function fieldD(E, H, tex) {
    const d = E.G.n / H.length;
    if (d === 1) return auto.Q.make();
    if (d > 24)
      throw new Bad(
        `This field has degree \\(${d}\\) over \\(\\mathbb{Q}\\), which is too large to compute in here.`
      );
    const F = fixed(E, H);
    return { ...numberField(polyCode(F.poly, 'a'), 'a'), ext: { E, H }, ftex: tex || name(E, H), gen: F };
  }

  const field = (E, H) => objectAnswer('field', name(E, H), () => fieldD(E, H));

  // ---------- from the objects on the page ----------
  const need1 = need(
    o => o.ring && isPoly(o) && o.ring.vars.length === 1 && o.ring.coef.type === 'Q',
    'This needs a polynomial in one variable over \\(\\mathbb{Q}\\).'
  );
  const text = a => {
    if (a.error) throw new Bad(a.error);
    return a.data.l.map(x => Galois.integral(x.v.split(',').map(Galois.read)));
  };
  const coefs = q =>
    `demark(",", apply(1 + first degree ${q}, i -> toString coefficient((ring ${q})_0^i, ${q})))`;

  // the extension E and the subgroup H of an object of the page, computed once
  const of = async (o, ask) => {
    // { E, H }: for a polynomial H = 1, and for a field H is the subgroup that fixes it
    if (o.ext) return o.ext;
    if (o.extP) return o.extP;
    return (o.extP = (async () => {
      if (o.kind === 'polynomial') {
        const fs = text(
          await ask(`apply(select(toList factor ${o.v}, q -> first degree q#0 > 0), q -> ${coefs('q#0')})`)
        );
        if (!fs.length) throw new Bad('A constant has no roots.');
        const E = extension(fs);
        return (o.ext = { E, H: [0] });
      }
      const [f] = text(await ask(`{(f := (ideal ${o.v}q)_0; ${coefs('f')})}`));
      const n = f.length - 1;
      if (n <= 5 || shape(monic(f)).t !== 'gen') {
        const E = extension([f]);
        return (o.ext = { E, H: stab(E, [0]) });
      }
      // a larger degree: when the polynomial splits over the field, its roots are polynomials in one of them, and that gives the automorphisms
      const c = monic(f);
      const Z = roots(c);
      const a = await ask(
        `(K := ${o.v}; S := polynomialRing K; L := select(toList factor (map(S, ambient ${o.v}q, {S_0})) (ideal ${o.v}q)_0, q -> first degree q#0 == 1); if #L < ${n} then {} else apply(L, q -> (g := lift(-coefficient(1_S, q#0) / leadCoefficient q#0, ambient ${o.v}q); demark(",", apply(${n}, i -> toString coefficient((ring g)_0^i, g))))))`
      );
      if (a.error) throw new Bad(a.error);
      if (a.data.l.length < n || f[n] !== 1n)
        throw new Bad(
          'This field is not Galois over \\(\\mathbb{Q}\\) and its degree is larger than \\(5\\), so we do not compute its Galois closure.'
        );
      const perms = a.data.l.map(x => {
        const q = x.v.split(',').map(Galois.read);
        const L = q.reduce((l, r) => l * r[1], 1n);
        const p = q.map(r => (r[0] * L) / r[1]);
        return Z.map(z => {
          const v = p.reduceRight((s, x) => add(mul(s, z), int(x)), [0n, 0n]);
          const w = [v[0] / L, v[1] / L];
          return Z.findIndex(y => bigAbs(y[0] - w[0]) < TINY << 60n && bigAbs(y[1] - w[1]) < TINY << 60n);
        });
      });
      if (perms.some(p => p.includes(-1))) throw new Bad('We could not match the roots.');
      const E = {
        fs: [c],
        Z,
        z: Z.map(dbl),
        G: Gp.fromPerms(perms),
        key: c.join(),
        fix: new Map(),
        part: [[0, n]]
      };
      return (o.ext = { E, H: [0] });
    })().catch(e => {
      o.extP = null;
      throw e;
    }));
  };

  // puts two fields into one extension, so that we can compare their subgroups
  function both(x, y) {
    const A = x.E;
    const C = y.E;
    if (A === C) return { E: A, H: x.H, K: y.H };
    const fs = [...A.fs, ...C.fs.filter(c => !A.fs.some(d => d.join() === c.join()))];
    const E = extension(fs);
    const at = Q => Q.Z.map(z => E.Z.findIndex(w => same(z, w)));
    const lift = (Q, S) => {
      const p = at(Q);
      const set = new Set(S.map(h => Q.G.perms[h].join()));
      return Gp.all(E.G).filter(g => set.has(p.map(i => p.indexOf(E.G.perms[g][i])).join()));
    };
    return { E, H: lift(A, x.H), K: lift(C, y.H) };
  }
  const over = (E, H) => Gp.subgroups(E.G).filter(S => S.length >= H.length && H.every(h => S.includes(h)));

  // the automorphism group of the field fixed by H, which is N(H)/H
  const nq = (E, H) => {
    const N = Gp.normalizer(E.G, H);
    const S = Gp.sub(E.G, N);
    return H.length === 1
      ? S
      : Gp.quotient(
          S,
          H.map(h => S.at[h]),
          '',
          ''
        );
  };
  const list = (o, L) => ({ t: 'list', l: L });

  const F = KINDS.field;
  const oldTex = F.tex;
  F.tex = o => o.ftex || oldTex(o);
  F.short = (
    s => o =>
      o.ftex || s(o)
  )(F.short);
  F.detail = o => {
    if (o.self || !o.data || !o.data.m) return '';
    if (!o.gen) return '';
    const E = o.ext.E;
    const t =
      o.gen.terms.length > 6
        ? ''
        : `a = ${termTex(o.gen.terms, i => rootTex(E, i).replace(/^(-.*)$/, '($1)'))},\\ `;
    return `${t}${o.data.m} = 0`;
  };
  F.top.splice(1, 0, 'Galois group');
  F.top.push('Galois closure', 'Automorphisms');
  F.groups.splice(
    2,
    0,
    {
      title: 'Galois theory',
      when: o => !!o.number,
      ops: [
        {
          label: 'Galois group',
          run: async (o, { ask }) => {
            const { E, H } = await of(o, ask);
            if (!Gp.isNormal(E.G, H))
              throw new Bad(
                'This field is not Galois over \\(\\mathbb{Q}\\). Its Galois closure and its automorphisms are below.'
              );
            return { t: 'group', g: nq(E, H) };
          },
          tex: '\\operatorname{Gal}($/\\mathbb{Q})',
          say: ''
        },
        {
          label: 'Automorphism group',
          run: async (o, { ask }) => {
            const { E, H } = await of(o, ask);
            return { t: 'group', g: nq(E, H) };
          },
          tex: '\\operatorname{Aut}($/\\mathbb{Q})',
          say: 'With \\(H\\) the subgroup of the Galois group of the closure that fixes the field, this is \\(N(H)/H\\).'
        },
        {
          label: 'Subfields',
          run: async (o, { ask }) => {
            const { E, H } = await of(o, ask);
            const L = over(E, H).sort((a, b) => a.length - b.length);
            if (L.length > 40) throw new Bad(`There are \\(${L.length}\\) subfields. See the picture.`);
            return list(o, L.map(S => (S.length === H.length ? null : field(E, S))).filter(Boolean));
          },
          say: 'One for each subgroup of the Galois group of the closure that contains the subgroup of this field.'
        },
        {
          label: 'Galois closure',
          run: async (o, { ask }) => {
            const { E, H } = await of(o, ask);
            let N = H;
            for (const g of Gp.all(E.G)) {
              const s = new Set(H.map(h => E.G.conj(g, h)));
              N = N.filter(x => s.has(x));
            }
            return field(E, N);
          },
          say: 'The smallest Galois extension of \\(\\mathbb{Q}\\) that contains this field.'
        },
        {
          label: 'Automorphisms',
          code: o =>
            `apply(select(toList factor (map(polynomialRing ${o.v}, ambient ${o.v}q, {(polynomialRing ${o.v})_0})) (ideal ${o.v}q)_0, q -> first degree q#0 == 1), q -> -coefficient(1_(polynomialRing ${o.v}), q#0) / leadCoefficient q#0)`,
          tex: o => `${o.vars[0]} \\mapsto`,
          say: 'An automorphism is determined by the image of the generator, which is another root of its minimal polynomial.'
        }
      ]
    },
    {
      title: 'field',
      other: { kinds: ['field'], match: (x, o) => !!o.number && !!x.number },
      ops: [
        {
          label: 'Composite',
          tex: '$ \\cdot #',
          run: async (o, { other: L, ask }) => {
            const J = both(await of(o, ask), await of(L, ask));
            return field(J.E, meet(J.H, J.K));
          },
          say: 'The smallest field in \\(\\mathbb{C}\\) that contains both, for the roots that we chose.'
        },
        {
          label: 'Intersection',
          tex: '$ \\cap #',
          run: async (o, { other: L, ask }) => {
            const J = both(await of(o, ask), await of(L, ask));
            return field(J.E, Gp.closure(J.E.G, [...J.H, ...J.K]));
          },
          say: ''
        },
        {
          label: 'Contained in it?',
          tex: '$ \\subseteq #\\,?',
          run: async (o, { other: L, ask }) => {
            const J = both(await of(o, ask), await of(L, ask));
            return boolAnswer(J.K.every(k => J.H.includes(k)));
          },
          say: ''
        },
        {
          label: 'Degree over it',
          tex: '[$ : #]',
          run: async (o, { other: L, ask }) => {
            const J = both(await of(o, ask), await of(L, ask));
            if (!J.H.every(h => J.K.includes(h)))
              throw new Bad(`\\(${nameTex(o.name)}\\) does not contain \\(${nameTex(L.name)}\\).`);
            return texAnswer(J.K.length / J.H.length);
          },
          say: ''
        },
        {
          label: 'Isomorphic?',
          tex: '$ \\cong #\\,?',
          run: async (o, { other: L, ask }) => {
            const J = both(await of(o, ask), await of(L, ask));
            return boolAnswer(
              J.H.length === J.K.length &&
                Gp.all(J.E.G).some(g => {
                  const s = new Set(J.H.map(h => J.E.G.conj(g, h)));
                  return J.K.every(k => s.has(k));
                })
            );
          },
          say: 'Two number fields are isomorphic exactly when their subgroups are conjugate in the Galois group.'
        }
      ]
    },
    {
      title: 'polynomial',
      other: {
        kinds: ['polynomial'],
        match: (x, o) =>
          (!!o.number || !!o.q) &&
          x.ring.type === 'poly' &&
          x.ring.vars.length === 1 &&
          (o.number ? x.ring.coef.type === 'Q' : x.ring.coef.p === o.p)
      },
      ops: [
        {
          label: 'Factor over the field',
          code: o => `factor (map(polynomialRing ${o.v}, ring #, {(polynomialRing ${o.v})_0})) #`,
          tex: '# \\in $[x]',
          say: ''
        },
        {
          label: 'Roots in the field',
          code: o =>
            `apply(select(toList factor (map(polynomialRing ${o.v}, ring #, {(polynomialRing ${o.v})_0})) #, q -> first degree q#0 == 1), q -> -coefficient(1_(polynomialRing ${o.v}), q#0) / leadCoefficient q#0)`,
          tex: '# = 0 \\text{ in } $',
          say: ''
        }
      ]
    },
    {
      title: 'finite field',
      other: { kinds: ['field'], match: (x, o) => !!o.q && !!x.q && o.p === x.p },
      ops: ['Composite', 'Intersection']
        .map(l => ({
          label: l,
          tex: l === 'Composite' ? '$ \\cdot #' : '$ \\cap #',
          run: (o, { other: L }) => {
            const g = Gp.gcd(o.n, L.n);
            const n = l === 'Composite' ? (o.n * L.n) / g : g;
            return objectAnswer('field', `\\mathbb{F}_{${o.p ** n}}`, () =>
              F.ways[1].make({ p: String(o.p), n: String(n), a: 'a' })
            );
          },
          say: ''
        }))
        .concat([
          {
            label: 'Contained in it?',
            tex: '$ \\subseteq #\\,?',
            run: (o, { other: L }) => boolAnswer(L.n % o.n === 0),
            why: (y, q, o, { other: L }) => `\\(${o.n} ${y ? '\\mid' : '\\nmid'} ${L.n}\\)`,
            say: 'Up to isomorphism, one finite field is contained in another exactly when the degrees divide.'
          }
        ])
    },
    {
      title: 'Elements',
      when: o => !!o.q && o.q <= 128 && o.n > 1,
      ops: [
        {
          label: 'Powers of the generator',
          code: o => `apply(${o.q - 1}, i -> ${o.v}_0^i)`,
          tex: '$^{\\times} = \\langle a \\rangle',
          say: 'The generator \\(a\\) is primitive: its powers are all nonzero elements.'
        },
        {
          label: 'Frobenius on the generator',
          code: o => `apply(${o.n}, i -> ${o.v}_0^(${o.p}^i))`,
          tex: 'a,\\ a^p,\\ a^{p^2}, \\dots',
          say: 'The conjugates of \\(a\\), the roots of its minimal polynomial.'
        }
      ]
    }
  );
  const P = KINDS.polynomial;
  const G5 = P.groups.find(g => g.title === 'Galois theory');
  P.top.splice(P.top.indexOf('Galois group') + 1, 0, 'Splitting field');
  {
    const gg = G5.ops.find(x => x.label === 'Galois group');
    const old = gg.run;
    const run = async (o, a) => {
      try {
        const { E } = await of(o, a.ask);
        return { t: 'group', g: E.G };
      } catch (e) {
        if (!(e instanceof Bad || e instanceof Gp.GroupError)) throw e;
        return old(o, a);
      }
    };
    gg.run = run;
    gg.say =
      'The automorphisms of the splitting field of \\($\\) over \\(\\mathbb{Q}\\), as permutations of the roots, numbered as in the picture.';
  }
  G5.ops.push(
    {
      label: 'Splitting field',
      run: async (o, { ask }) => {
        const { E } = await of(o, ask);
        return field(E, [0]);
      },
      say: 'The field generated over \\(\\mathbb{Q}\\) by all roots of \\($\\).'
    },
    {
      label: 'Fields of the roots',
      run: async (o, { ask }) => {
        const { E } = await of(o, ask);
        const L = [];
        E.Z.forEach((_, i) => {
          const S = stab(E, [i]);
          if (S.length < E.G.n && !L.some(H => eq(H, S))) L.push(S);
        });
        return list(
          o,
          L.map(S => field(E, S))
        );
      },
      tex: '\\mathbb{Q}(r_i)',
      say: 'The field generated by one root, for each root. Roots of one irreducible factor give isomorphic fields.'
    },
    {
      label: 'solvable by radicals?',
      run: async (o, { ask }) => {
        const { E } = await of(o, ask);
        return boolAnswer(Gp.isSolvable(E.G));
      },
      why: async (y, q, o) => {
        const G = o.ext.E.G;
        const D = Gp.derivedSeries(G);
        return y
          ? `\\(${D.map(H => groupType(Gp.sub(G, H)) || H.length).join(' \\supseteq ')}\\)`
          : `\\(${groupType(G)}\\) is not solvable`;
      },
      say: 'The roots can be written with radicals exactly when the Galois group is solvable.'
    },
    {
      label: 'Resolvent cubic',
      when: need(o => {
        const m = /^[a-z](_\{\d+\})?\^\{4\}/.exec((o.data || {}).v || '');
        return !!m && !/\^\{([5-9]|\d\d)/.test(o.data.v);
      }, 'This needs a monic polynomial of degree \\(4\\).'),
      run: async (o, { ask }) => {
        const a = await ask(`{${coefs(o.v)}}`);
        const [d, c, b, e] = text(a)[0];
        return texAnswer(polyTex([4n * b * d - e * e * d - c * c, e * c - 4n * d, -b, 1n], 'y'));
      },
      say: 'Its roots are \\(r_1 r_2 + r_3 r_4\\), \\(r_1 r_3 + r_2 r_4\\) and \\(r_1 r_4 + r_2 r_3\\).'
    }
  );

  // ---------- pictures ----------
  // starts the computation for a picture and remembers what is selected in it
  function state(o) {
    const S = (o.gx = o.gx || {});
    if (!S.go) {
      S.go = 1;
      of(o, Calc.askM2)
        .then(
          x => {
            S.x = x;
          },
          e => {
            if (!(e instanceof Bad || e instanceof Gp.GroupError)) throw e;
            S.error = e.message;
          }
        )
        .then(() => Calc.draw());
    }
    return S;
  }
  const wait = (box, S) => {
    const el = Calc.el;
    if (S.error) box.append(el('div', { className: 'err' }, S.error));
    else if (!S.x) box.append(el('div', { className: 'soft', textContent: 'Computing' }));
    return !S.x;
  };
  const chipB = (t, f, on) => {
    const b = Calc.el('button', { className: on ? 'on' : '', onclick: f }, Calc.math(t));
    b.onpointerdown = e => e.stopPropagation();
    return b;
  };

  // a subgroup in LaTeX, by its generators
  const subTex = (E, H) =>
    H.length === 1
      ? '1'
      : H.length === E.G.n
        ? 'G'
        : `\\langle ${Gp.smallGensOf(E.G, H)
            .map(x => E.G.label(x))
            .join(', ')} \\rangle`;
  function lattice(o, box) {
    // subfields and the subgroups that fix them, in one diagram: larger fields are higher, and their subgroups are smaller
    const el = Calc.el;
    const math = Calc.math;
    const S = state(o);
    if (wait(box, S)) return;
    const { E, H } = S.x;
    const G = E.G;
    let L = over(E, H),
      cls = false;
    if (L.length > 32) {
      if (H.length > 1)
        return void box.append(
          el('div', { className: 'soft', textContent: `${L.length} subfields, too many to draw` })
        );
      L = Gp.subgroupClasses(G).map(c => c.H);
      cls = true;
    }
    if (L.length > 32)
      return void box.append(
        el('div', { className: 'soft', textContent: `${L.length} classes of subfields, too many to draw` })
      );
    const T = Gp.sub;
    const conj = (A, C) =>
      Gp.all(G).some(g => {
        const s = new Set(C.map(h => G.conj(g, h)));
        return A.every(a => s.has(a));
      });
    const le = (a, b) => (cls ? conj(b.S, a.S) : b.S.length <= a.S.length && b.S.every(h => a.S.includes(h)));
    if (!S.on || !L.some(X => keyH(X) === S.on)) S.on = keyH(L[0]);
    const N = L.map(X => {
      const b = el(
        'button',
        {
          className: 'node corr' + (keyH(X) === S.on ? ' on' : ''),
          onclick: () => {
            S.on = keyH(X);
            Calc.draw();
          }
        },
        el('span', { className: 'n' }, math(name(E, X))),
        el('span', { className: 's' }, math(subTex(E, X)))
      );
      return { el: b, S: X };
    });
    const lv = n => Gp.primeFactors(n).reduce((a, p) => a + p[1], 0);
    N.forEach(n => {
      n.lev = lv(n.S.length) - lv(H.length);
    });
    const D = Pictures.hasse(N, le);
    if (cls) box.append(el('div', { className: 'title', textContent: 'Subfields up to conjugacy' }));
    box.append(D.box);
    const X = L.find(X => keyH(X) === S.on);
    const F1 = X.length < G.n ? fixed(E, X) : null;
    const nor = Gp.isNormal(G, X);
    const row = (a, b) =>
      el('tr', {}, el('td', { className: 'l' }, a), el('td', { className: 'v' }, ...[].concat(b)));
    const type = groupType(T(G, X));
    const conjs = Gp.all(G).reduce((s, g) => s.add(keyH(X.map(h => G.conj(g, h)))), new Set()).size;
    box.append(
      el(
        'table',
        { className: 't corr' },
        row(math('L'), math(name(E, X))),
        row('fixed by', math(`${subTex(E, X)}${X.length > 1 && type ? ` \\cong ${type}` : ''}`)),
        row(math('[L : \\mathbb{Q}]'), math(String(G.n / X.length))),
        row(math(H.length > 1 ? '[K : L]' : '[K : L]'), math(String(X.length / H.length))),
        row(
          'Galois',
          nor
            ? [
                'yes ',
                X.length < G.n
                  ? math(`\\operatorname{Gal}(L/\\mathbb{Q}) \\cong ${groupType(Gp.quotient(G, X, '', ''))}`)
                  : ''
              ]
            : `no, ${conjs} conjugate fields`
        ),
        ...(F1
          ? [
              row('generated by', [
                math(
                  F1.terms.length > 5
                    ? '\\alpha'
                    : termTex(F1.terms, i => rootTex(E, i).replace(/^(-.*)$/, '($1)'))
                ),
                ', a root of ',
                math(polyTex(F1.poly))
              ])
            ]
          : [])
      ),
      el(
        'div',
        { className: 'els' },
        ...[
          ['field', 'New field', () => Calc.make('field', () => fieldD(E, X), o)],
          [
            'group',
            'New subgroup',
            () =>
              Calc.make(
                'group',
                () => {
                  const g = X.length === G.n ? G : T(G, X);
                  return { data: { t: 'group', g }, g };
                },
                o
              )
          ]
        ].map(([k, t, f]) => {
          const b = el('button', { textContent: t, onclick: f });
          b.onpointerdown = e => e.stopPropagation();
          return b;
        })
      )
    );
    return D.place;
  }
  function action(o, box) {
    // the roots, and what an element of the group does to them
    const el = Calc.el;
    const math = Calc.math;
    const S = state(o);
    if (wait(box, S)) return;
    const { E, H } = S.x;
    const G = E.G;
    const on = S.g || 0;
    box.append(Pictures.roots(E.z, on ? G.perms[on] : null));
    const cyc = Gp.closure(G, [on]);
    box.append(
      el(
        'div',
        { className: 'mv' },
        math(
          on
            ? `${G.label(on)}:\\ \\text{order } ${G.ord[on]},\\ \\text{fixes } ${name(E, cyc)}`
            : `\\operatorname{Gal} \\cong ${groupType(G)}`
        )
      )
    );
    const L = G.n > 24 ? Gp.classes(G).map(c => c[0]) : Gp.all(G);
    box.append(
      el(
        'div',
        { className: 'els' },
        ...L.map(x =>
          chipB(
            x ? G.label(x) : '1',
            () => {
              S.g = x;
              Calc.draw();
            },
            x === on
          )
        )
      )
    );
  }
  // used for primes: the conjugates of an element, the minimal polynomial of a combination of its powers, and other generators
  const conj = (E, T, reps) => reps.map(g => valueOf(E, move(E, g, T)));
  const minpoly = (V, c) => {
    const W = V.map(v => c.reduceRight((s, x) => add(mul(s, v), int(x)), [0n, 0n]));
    return W.some((a, i) => W.some((b, j) => j < i && same(a, b))) ? null : polyOf(W);
  };

  // more generators of the fixed field, for primes that divide the index of the first ones
  function others(E, H, reps) {
    const sum = e => {
      const m = new Map();
      for (const h of H) {
        const f = move(E, h, [[1, e]])[0][1];
        m.set(f.join(), f);
      }
      return [...m.values()].map(f => [1, f]);
    };
    const n = Math.min(E.Z.length, 6);
    const M = [];
    const out = [];
    for (let i = 0; i < n; i++)
      for (let j = i; j <= n; j++) {
        const e = E.Z.map(() => 0);
        e[i]++;
        if (j < n) e[j]++;
        M.push(conj(E, sum(e), reps));
      }
    for (let i = 0; i < M.length && out.length < 24; i++)
      for (let j = 0; j <= i && out.length < 24; j++)
        for (const c of [1, 2]) {
          const V = j === i ? M[i] : M[i].map((v, k) => add(v, times(c, M[j][k])));
          const p = V.some((a, x) => V.some((b, y) => y < x && same(a, b))) ? null : polyOf(V);
          if (p) out.push(p);
          if (j === i) break;
        }
    return out;
  }
  window.FieldExt = {
    of,
    conj,
    minpoly,
    others,
    over,
    meet,
    extension,
    fixed,
    name,
    fieldD,
    stab,
    lattice,
    action,
    polyTex,
    polyCode,
    radical,
    cyclo,
    big,
    can: o => (o.kind === 'field' ? !!o.number : o.kind === 'polynomial' && need1(o))
  };
})();
