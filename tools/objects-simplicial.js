// Simplicial complexes, Stanley–Reisner ideals, cellular resolutions, injective resolutions and spectral sequences.
// A complex is { V, F }: the names of the vertices, and its facets as increasing lists of positions in V. A vertex in V may lie in no facet.
(() => {
  const big = BigInt;

  const within = (a, b) => a.every(x => b.includes(x));
  const key = f => f.join();
  const vTex = v => (/^[A-Za-z]\d+$/.test(v) ? `${v[0]}_{${v.slice(1)}}` : v);
  const simple = v => /^([A-Za-z]\d*|\d)$/.test(v);
  const fTex = (S, f) =>
    f.length
      ? f.every(i => simple(S.V[i]))
        ? f.map(i => vTex(S.V[i])).join(f.some(i => S.V[i].length > 1) ? '\\,' : '')
        : `\\{${f.map(i => vTex(S.V[i])).join(', ')}\\}`
      : '\\varnothing';
  const MAX = 6000;
  const maximal = L => {
    const U = [...new Map(L.map(f => [key(f), f])).values()].sort((a, b) => b.length - a.length);
    const out = [];
    for (const f of U) if (!out.some(g => g.length > f.length && within(f, g))) out.push(f);
    return out.sort((a, b) => b.length - a.length || (a.join() < b.join() ? -1 : a.length ? cmp(a, b) : 0));
  };
  const cmp = (a, b) => {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
    return 0;
  };
  const mk = (V, L) => ({
    V,
    F: maximal(L.map(f => [...f].sort((a, b) => a - b))).sort((a, b) => b.length - a.length || cmp(a, b))
  });
  const trim = S => {
    const u = S.V.map((_, i) => i).filter(i => S.F.some(f => f.includes(i)));
    return { ...S, V: u.map(i => S.V[i]), F: S.F.map(f => f.map(i => u.indexOf(i))) };
  };
  function faces(S) {
    // by size: faces(S)[k] are the faces with k vertices
    if (S.all) return S.all;
    const T = [];
    let n = 0;
    for (const f of S.F) {
      if (f.length > 13) throw new Bad('A facet has at most 13 vertices here.');
      for (let m = 0; m < 1 << f.length; m++) {
        const s = f.filter((_, i) => (m >> i) & 1);
        const M = (T[s.length] = T[s.length] || new Map());
        const k = key(s);
        if (!M.has(k)) {
          M.set(k, s);
          if (++n > MAX) throw new Bad(`This complex has more than \\(${MAX}\\) faces.`);
        }
      }
    }
    return (S.all = Array.from(T, M => [...(M || new Map()).values()].sort(cmp)));
  }
  const dim = S => (S.F.length ? S.F[0].length - 1 : -Infinity);
  const has = (S, s) => {
    const A = faces(S);
    S.set = S.set || new Set(A.flat().map(key));
    return S.set.has(key(s));
  };
  const link = (S, s) => ({
    V: S.V,
    F: S.F.filter(f => within(s, f)).map(f => f.filter(i => !s.includes(i)))
  });
  const star = (S, s) => ({ V: S.V, F: S.F.filter(f => within(s, f)) });
  const restrict = (S, W) =>
    mk(
      S.V,
      S.F.map(f => f.filter(i => W.includes(i)))
    );
  const remove = (S, s) =>
    mk(
      S.V,
      S.F.flatMap(f => (within(s, f) && s.length ? s.map(i => f.filter(j => j !== i)) : [f]))
    );

  // ---------- homology ----------
  function smith(cols) {
    // sparse integer columns (Map row -> entry): the rank and the invariant factors that are not 1
    cols = cols.map(c => new Map(c));
    let rank = 0;
    const rows = new Map();
    cols.forEach((c, j) => {
      for (const r of c.keys()) {
        if (!rows.has(r)) rows.set(r, new Set());
        rows.get(r).add(j);
      }
    });
    const addTo = (j, c, f) => {
      const d = cols[j];
      for (const [r, x] of c) {
        const y = (d.get(r) || 0n) + f * x;
        if (y === 0n) {
          d.delete(r);
          rows.get(r).delete(j);
        } else {
          d.set(r, y);
          rows.get(r).add(j);
        }
      }
    };
    const live = new Set(cols.map((_, j) => j));
    for (let go = true; go;) {
      go = false;
      for (const j of [...live]) {
        const c = cols[j];
        if (!c.size) {
          live.delete(j);
          continue;
        }
        let p = null;
        for (const [r, x] of c)
          if (bigAbs(x) === 1n && (p === null || rows.get(r).size < rows.get(p).size)) p = r;
        if (p === null) continue;
        const u = c.get(p);
        for (const i of [...rows.get(p)]) if (i !== j) addTo(i, c, -cols[i].get(p) * u);
        for (const r of c.keys()) rows.get(r).delete(j);
        live.delete(j);
        rank++;
        go = true;
      }
    }
    const L = [...live].filter(j => cols[j].size);
    const R = [...new Set(L.flatMap(j => [...cols[j].keys()]))];
    const M = R.map(r => L.map(j => cols[j].get(r) || 0n));
    const D = []; // what is left is small
    for (let t = 0; t < Math.min(R.length, L.length); t++) {
      for (;;) {
        let b = null;
        for (let i = t; i < M.length; i++)
          for (let j = t; j < L.length; j++)
            if (M[i][j] !== 0n && (!b || bigAbs(M[i][j]) < bigAbs(M[b[0]][b[1]]))) b = [i, j];
        if (!b) break;
        [M[t], M[b[0]]] = [M[b[0]], M[t]];
        for (const r of M) [r[t], r[b[1]]] = [r[b[1]], r[t]];
        const p = M[t][t];
        let ok = true;
        for (let i = t + 1; i < M.length; i++) {
          const q = M[i][t] / p;
          for (let j = t; j < L.length; j++) M[i][j] -= q * M[t][j];
          if (M[i][t] !== 0n) ok = false;
        }
        for (let j = t + 1; j < L.length; j++) {
          const q = M[t][j] / p;
          for (let i = t; i < M.length; i++) M[i][j] -= q * M[i][t];
          if (M[t][j] !== 0n) ok = false;
        }
        if (!ok) continue;
        let bad = null;
        for (let i = t + 1; i < M.length; i++)
          for (let j = t + 1; j < L.length; j++) if (M[i][j] % p !== 0n) bad = i;
        if (bad === null) break;
        for (let j = t; j < L.length; j++) M[t][j] += M[bad][j];
      }
      if (!M[t] || M[t][t] === undefined || M[t][t] === 0n) break;
      rank++;
      D.push(bigAbs(M[t][t]));
    }
    return { rank, tors: D.filter(d => d !== 1n) };
  }
  const boundary = (A, k) => {
    const at = new Map(A[k - 1].map((f, i) => [key(f), i]));
    return A[k].map(
      f => new Map(f.map((_, i) => [at.get(key(f.filter((_, j) => j !== i))), i % 2 ? -1n : 1n]))
    );
  };
  function homology(S) {
    // reduced homology: H[k] belongs to dimension k - 1, as { b, tors }
    if (S.H) return S.H;
    const A = faces(S);
    const D = A.map((_, k) => (k ? smith(boundary(A, k)) : { rank: 0, tors: [] }));
    return (S.H = A.map((c, k) => ({
      b: c.length - D[k].rank - (D[k + 1] ? D[k + 1].rank : 0),
      tors: D[k + 1] ? D[k + 1].tors : []
    })));
  }

  // reduced Betti numbers over Q (p = 0) or over Z/p, by universal coefficients
  const betti = (S, p) => {
    const H = homology(S);
    return p
      ? H.map(
          (h, k) =>
            h.b +
            h.tors.filter(d => d % big(p) === 0n).length +
            (k ? H[k - 1].tors.filter(d => d % big(p) === 0n).length : 0)
        )
      : H.map(h => h.b);
  };
  const zero = h => !h.b && !h.tors.length;
  const groupT = h =>
    [h.b ? '\\mathbb{Z}' + (h.b > 1 ? `^{${h.b}}` : '') : '', ...h.tors.map(d => `\\mathbb{Z}/${d}`)]
      .filter(Boolean)
      .join(' \\oplus ') || '0';
  const sphere = (S, d) => {
    const H = homology(S);
    return dim(S) === d && H.every((h, k) => (k === d + 1 ? h.b === 1 && !h.tors.length : zero(h)));
  };

  // a face whose link has homology below its dimension, or null. This is Reisner's criterion
  function badLink(S, p) {
    const M = new Map();
    for (const s of faces(S).flat()) {
      const L = link(S, s);
      const k = L.F.map(key).sort().join(';');
      if (!M.has(k))
        M.set(
          k,
          betti(L, p).findIndex((b, i) => b && i <= dim(L))
        );
      if (M.get(k) >= 0) return [s, M.get(k) - 1];
    }
    return null;
  }
  const pure = S => S.F.every(f => f.length === S.F[0].length);
  const fvec = S => faces(S).map(c => c.length);

  // the h-vector from the f-vector
  const hvec = S => {
    const f = fvec(S);
    const d = f.length - 1;

    return Array.from({ length: d + 1 }, (_, k) =>
      f.slice(0, k + 1).reduce((s, x, i) => s + (-1) ** (k - i) * binomial(d - i, k - i) * x, 0)
    );
  };

  // the minimal sets of vertices that are not faces
  function nonfaces(S) {
    const n = S.V.length;
    const out = [];
    if (!S.F.length) return [[]];
    for (const s of faces(S).flat())
      for (let v = (s.length ? s[s.length - 1] : -1) + 1; v < n; v++) {
        const t = [...s, v];
        if (
          !has(S, t) &&
          t.every((_, i) =>
            has(
              S,
              t.filter((_, j) => j !== i)
            )
          )
        )
          out.push(t);
      }
    return out.sort((a, b) => a.length - b.length || cmp(a, b));
  }

  // searches for a shelling order of the facets, remembering sets of facets that cannot be extended
  function shelling(S) {
    const F = S.F;
    const n = F.length;
    if (n < 2) return F;
    const I = F.map(f => F.map(g => f.filter(x => g.includes(x))));
    const dead = new Set();
    let steps = 0;
    const good = (L, j) => {
      const ridge = L.filter(k => I[j][k].length === F[j].length - 1);
      return L.every(i => ridge.some(k => within(I[i][j], F[k])));
    };
    const go = L => {
      if (L.length === n) return L;
      if (++steps > 60000) throw new Bad('There are too many orders to try here.');
      const k = [...L].sort((a, b) => a - b).join();
      if (dead.has(k)) return null;
      const s = new Set(L);
      const size = Math.max(...F.map((f, i) => (s.has(i) ? 0 : f.length)));
      for (let j = 0; j < n; j++)
        if (!s.has(j) && F[j].length === size && good(L, j)) {
          const r = go([...L, j]);
          if (r) return r;
        }
      dead.add(k);
      return null;
    };
    for (let i = 0; i < n; i++)
      if (F[i].length === F[0].length) {
        const r = go([i]);
        if (r) return r.map(j => F[j]);
      }
    return null;
  }
  const memoShell = S => (S.sh === undefined ? (S.sh = shelling(S)) : S.sh);

  // ---------- typing ----------
  // triangles on an n by m grid with opposite sides glued, with a flip for the Klein bottle
  const grid = (n, m, flip) => {
    const at = (i, j) => {
      while (i >= n) {
        i -= n;
        if (flip) j = -j;
      }
      return i * m + (((j % m) + m) % m);
    };
    const L = [];
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++)
        L.push([at(i, j), at(i + 1, j), at(i + 1, j + 1)], [at(i, j), at(i, j + 1), at(i + 1, j + 1)]);
    return L;
  };

  const letters1 = n =>
    n <= 26 ? range(n).map(i => String.fromCharCode(97 + i)) : range(n).map(i => 'x' + (i + 1));
  const drop = L => L.map((_, i) => L.filter((_, j) => j !== i));
  const NAMED = [
    [
      /^(?:simplex|triangle|tetrahedron)\s*(\d*)$/,
      (m, s) => {
        const d = /^tri/.test(s) ? 2 : /^tet/.test(s) ? 3 : whole(m[1] || '2', 0, 10, 'The dimension');
        return [d + 1, [range(d + 1)]];
      }
    ],
    [
      /^(?:sphere|boundary(?: of)?(?: the)? simplex)\s*(\d+)$/,
      (m, s) => {
        const d = whole(m[1], 1, 8, 'The dimension') + (/^b/.test(s) ? 0 : 1);
        return [d + 1, drop(range(d + 1))];
      }
    ],
    [
      /^(?:cycle|c)\s*(\d+)$/,
      m => {
        const n = whole(m[1], 3, 60, 'The length');
        return [n, range(n).map(i => [i, (i + 1) % n])];
      }
    ],
    [
      /^(?:path|p)\s*(\d+)$/,
      m => {
        const n = whole(m[1], 2, 60, 'The number of vertices');
        return [n, range(n - 1).map(i => [i, i + 1])];
      }
    ],
    [
      /^(?:octahedron|cross ?polytope)\s*(\d*)$/,
      m => {
        const d = whole(m[1] || '3', 1, 7, 'The dimension');
        return [2 * d, range(2 ** d).map(b => range(d).map(i => 2 * i + ((b >> i) & 1)))];
      }
    ],
    [
      /^icosahedron$/,
      () => [
        12,
        [
          ...range(5).flatMap(i => {
            const a = 1 + i;
            const b = 1 + ((i + 1) % 5);
            const c = 6 + i;
            const d = 6 + ((i + 1) % 5);
            return [
              [0, a, b],
              [a, b, c],
              [b, c, d],
              [11, c, d]
            ];
          })
        ]
      ]
    ],
    [
      /^(?:rp\s*\^?2|projective plane)$/,
      () => [
        6,
        ['123', '124', '135', '146', '156', '236', '245', '256', '345', '346'].map(s =>
          [...s].map(c => c - 1)
        )
      ]
    ],
    [
      /^torus$/,
      () => [
        7,
        range(7).flatMap(i => [
          [i, (i + 1) % 7, (i + 3) % 7],
          [i, (i + 2) % 7, (i + 3) % 7]
        ])
      ]
    ],
    [/^klein ?bottle$/, () => [12, grid(4, 3, true)]],
    [/^m(?:ö|oe|o)bius(?: ?(?:strip|band))?$/, () => [5, range(5).map(i => [i, (i + 1) % 5, (i + 2) % 5])]],
    [
      /^(?:annulus|cylinder)$/,
      () => [
        6,
        [
          [0, 1, 3],
          [1, 3, 4],
          [1, 2, 4],
          [2, 4, 5],
          [0, 2, 5],
          [0, 3, 5]
        ]
      ]
    ]
  ];
  function parse(text, V0) {
    // facets like abc, bcd or 123, 134 or {x1, x2, x3}
    const s = String(text).replace(/₀/g, '0').trim();
    if (!s) throw new Bad('Write the facets, like abc, bcd, or a name like torus.');
    for (const [re, f] of NAMED) {
      const m = re.exec(s.toLowerCase());
      if (m) {
        const [n, F] = f(m, s.toLowerCase());
        return mk(letters1(n), F);
      }
    }
    const parts = [];
    let d = 0,
      cur = '';
    for (const c of s) {
      if (c === '{' || c === '(') d++;
      if (c === '}' || c === ')') {
        if (--d < 0) throw new Bad('A brace is missing.');
      }
      if (!d && /[,;\n]/.test(c)) {
        parts.push(cur);
        cur = '';
      } else cur += c;
    }
    if (d) throw new Bad('A brace is not closed.');
    parts.push(cur);
    const V = V0 ? [...V0] : [];
    const L = [];
    for (let t of parts.map(p => p.trim()).filter(Boolean)) {
      let v;
      const b = /^[{(](.*)[)}]$/s.exec(t);
      if (b) v = b[1].split(/[,\s]+/).filter(Boolean);
      else if (/\s/.test(t)) v = t.split(/\s+/);
      else {
        v = t.match(/[A-Za-z]\d*|\d/g) || [];
        if (v.join('') !== t) throw new Bad(`We cannot read ${t}. Write facets like abc, bcd.`);
      }
      if (v.some(x => !/^[A-Za-z0-9]+$/.test(x)))
        throw new Bad(`We cannot read ${t}. Write facets like abc, bcd.`);
      if (new Set(v).size < v.length) throw new Bad(`A vertex is repeated in ${t}.`);
      v.forEach(x => {
        if (!V.includes(x)) V.push(x);
      });
      L.push(v);
    }
    if (!L.length) throw new Bad('Write at least one facet.');
    if (V.length > 200) throw new Bad('At most 200 vertices.');
    if (!V0) V.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    return mk(
      V,
      L.map(v => v.map(x => V.indexOf(x)))
    );
  }
  const faceText = (S, f) =>
    f.every(i => simple(S.V[i])) && f.length
      ? f.map(i => S.V[i]).join('')
      : `{${f.map(i => S.V[i]).join(', ')}}`;
  const asText = S => S.F.map(f => faceText(S, f)).join(', ');
  const facetsTex = (S, most = 14) =>
    S.F.length
      ? S.F.slice(0, most)
          .map(f => fTex(S, f))
          .join(',\\,') + (S.F.length > most ? ',\\,\\dots' : '')
      : '\\text{no faces}';
  const D = (S, more = {}) => {
    faces(S);
    return { data: { t: 'scx' }, sc: S, ftex: facetsTex(S), vars: [], ...more };
  };
  const out = (S, more) => objectAnswer('simplicial', facetsTex(S, 8), () => D(S, more));

  // ---------- the ring with one variable for each vertex ----------
  // a new object that follows the objects it was made from when they are edited
  const der = (add, kind, uses, f) => {
    const x = add(kind, { ...f(), uses });
    x.remake = async () => ({ ...f(), uses });
    return x;
  };
  const okName = v => /^[A-Za-z]\d*$/.test(v);
  const varOf = v => (okName(v) ? v.replace(/^([A-Za-z])(\d+)$/, '$1_$2') : null);

  // a polynomial ring with one variable for each vertex, an old one when there is one
  function ringOf(S, add) {
    let v = S.V.map(varOf);
    const taken = n => objects().some(o => o.name === n);
    if (
      v.some(x => !x || taken(x.split('_')[0])) ||
      (new Set(v.map(x => x.split('_')[0])).size < v.length && v.some(x => !x.includes('_')))
    )
      v = S.V.map((_, i) => `x_${i + 1}`);
    if (!v.length) throw new Bad('This complex has no vertices.');
    if (v.length > 40) throw new Bad('At most 40 variables.');
    return (
      objects().find(
        o =>
          o.kind === 'ring' &&
          o.type === 'poly' &&
          o.coef.type === 'Q' &&
          o.vars.join() === v.join() &&
          !o.error
      ) || add('ring', polyRing(v, QQ))
    );
  }

  // a new ideal generated by products of the variables of the faces in L(S)
  const ideal = (o, L, add) =>
    der(add, 'ideal', [o], () => {
      const S = o.sc;
      const N = L(S);
      const R =
        S.ring && objects().includes(S.ring) && S.ring.vars.length === S.V.length ? S.ring : ringOf(S, add);
      return {
        def: `${use(R)}ideal(${N.length ? N.map(f => (f.length ? f.map(i => R.vars[i]).join('*') : `1_${R.v}`)).join(', ') : `0_${R.v}`})`,
        ring: R
      };
    });
  // the exponents of the generators of a monomial ideal, or null
  function monos(o) {
    if (o.kind !== 'ideal' || !isPoly(o) || !o.data || !o.data.g) return null;
    if (o.mx && o.mx.d === o.data) return o.mx.L;
    const V = o.ring.vars.map(v => v.replace(/_(\d+)/, '_{$1}'));
    const ord = V.map((v, i) => i).sort((a, b) => V[b].length - V[a].length);
    let L = [];
    for (const g of o.data.g) {
      let s = g.replace(/\\,/g, '');
      if (s === '0') continue;
      const e = V.map(() => 0);
      if (s !== '1')
        while (s) {
          const i = ord.find(i => s.startsWith(V[i]));
          if (i === undefined) {
            L = null;
            break;
          }
          s = s.slice(V[i].length);
          const m = /^\^\{(\d+)\}/.exec(s);
          e[i] += m ? +m[1] : 1;
          if (m) s = s.slice(m[0].length);
        }
      if (!L) break;
      L.push(e);
    }
    o.mx = { d: o.data, L };
    return L;
  }
  const mono = need(o => !!monos(o), 'This needs a monomial ideal.');
  const sqf = need(
    o =>
      !!monos(o) &&
      monos(o)
        .flat()
        .every(e => e < 2),
    'This needs a squarefree monomial ideal.'
  );
  const mTex = (o, e) =>
    e
      .map((k, i) => (k ? o.ring.vars[i].replace(/_(\d+)/, '_{$1}') + (k > 1 ? `^{${k}}` : '') : ''))
      .join('') || '1';

  const names = o => o.ring.vars.map(v => v.replace('_', ''));
  const minimalM = o => {
    const L = monos(o);
    return L.filter(
      (a, i) => !L.some((b, j) => j !== i && exponentDivides(b, a) && (!exponentDivides(a, b) || j < i))
    );
  };

  // the complex whose minimal nonfaces are the generators
  function fromNonfaces(o) {
    const n = o.ring.vars.length;
    const N = minimalM(o).map(e => e.map((k, i) => (k ? i : -1)).filter(i => i >= 0));
    if (N.some(s => !s.length)) throw new Bad('The unit ideal gives the complex without faces.');
    if (n > 16) throw new Bad('At most 16 variables here.'); // facets are the complements of the minimal vertex covers of the nonfaces
    let C = [[]];
    for (const s of N) {
      const out = [];
      for (const c of C)
        if (s.some(i => c.includes(i))) out.push(c);
        else for (const i of s) out.push([...c, i]);
      C = out
        .map(c => [...c].sort((a, b) => a - b))
        .filter((c, i, A) => A.findIndex(d => key(d) === key(c)) === i);
      C = C.filter(c => !C.some(d => d.length < c.length && within(d, c)));
    }
    return {
      ...mk(
        names(o),
        C.map(c => range(n).filter(i => !c.includes(i)))
      ),
      ring: o.ring
    };
  }

  // all least common multiples of the monomials in L
  function lcms(L) {
    const M = new Map();
    let A = [[L[0].map(() => 0), []]];
    M.set(A[0][0].join(), A[0]);
    L.forEach((e, i) => {
      for (const [m, s] of [...M.values()]) {
        const l = exponentLcm(m, e);
        const k = l.join();
        if (!M.has(k)) M.set(k, [l, [...s, i]]);
      }
      if (M.size > 4000) throw new Bad('There are too many least common multiples here.');
    });
    return [...M.values()].map(x => x[0]);
  }

  // the sets of generators whose least common multiple no other set has
  function scarf(L) {
    const seen = new Map();
    const n = L.length;
    if (n > 14) throw new Bad('At most 14 generators here.');
    for (let m = 1; m < 1 << n; m++) {
      let l = L[0].map(() => 0);
      for (let i = 0; i < n; i++) if ((m >> i) & 1) l = exponentLcm(l, L[i]);
      const k = l.join();
      seen.set(k, seen.has(k) ? 0 : m);
    }
    return mk(
      range(n).map(i => String(i + 1)),
      [...seen.values()].filter(Boolean).map(m => range(n).filter(i => (m >> i) & 1))
    );
  }

  // checks that the ideal has one generator for each vertex
  const labelled = (o, S) => {
    const L = monos(o);
    if (S.V.length !== L.length)
      throw new Bad(
        `\\(${nameOf(o)}\\) has \\(${L.length}\\) generators and the complex has \\(${S.V.length}\\) vertices. These numbers should agree.`
      );
    return L;
  };

  // ---------- pictures ----------

  function layout(S) {
    // positions in space: edges pull and all pairs push
    if (S.pos) return S.pos;
    const n = S.V.length;
    const A = faces(S);
    const E = A[2] || [];
    const flat = dim(S) < 2;
    const P = range(n).map(i => {
      const t = i * 2.399963;
      const z = flat ? 0 : 1 - (2 * (i + 0.5)) / n;
      const r = flat ? Math.sqrt((i + 0.5) / n) * 1.6 : Math.sqrt(1 - z * z);
      return [r * Math.cos(t), r * Math.sin(t), z];
    });
    const adj = range(n).map(() => new Set());
    E.forEach(([a, b]) => {
      adj[a].add(b);
      adj[b].add(a);
    });
    const G = range(n).map(i => {
      const d = Array(n).fill(4);
      const Q = [i];
      d[i] = 0;
      for (const q of Q)
        for (const r of adj[q])
          if (d[r] === 4 && r !== i && d[q] < 3) {
            d[r] = d[q] + 1;
            Q.push(r);
          }
      return d;
    });
    for (let t = 0; t < 420; t++) {
      const h = 0.09 * (1 - t / 440);
      for (let i = 0; i < n; i++) {
        const f = [0, 0, 0];
        for (let j = 0; j < n; j++)
          if (j !== i) {
            const d = P[i].map((x, k) => x - P[j][k]);
            const r = Math.hypot(...d) || 0.01;
            const w = G[i][j];
            const g = (w - r) / (w * w);
            for (let k = 0; k < 3; k++) f[k] += (d[k] / r) * g;
          }
        for (let k = 0; k < (flat ? 2 : 3); k++) P[i][k] += h * f[k] * 2;
      }
    }
    const c = [0, 1, 2].map(k => P.reduce((s, p) => s + p[k], 0) / n);
    const R = Math.max(0.6, ...P.map(p => Math.hypot(...p.map((x, k) => x - c[k]))));
    return (S.pos = P.map(p => p.map((x, k) => (x - c[k]) / R)));
  }
  function drawing(o, box) {
    // vertices, edges and triangles. Dragging turns it, and clicking vertices selects a face and shows its link
    const S = o.sc;
    const el = Calc.el;
    const n = S.V.length;
    if (n > 60)
      return void box.append(
        el('div', { className: 'soft', textContent: `${n} vertices, too many to draw` })
      );
    const A = faces(S);
    const P = layout(S);
    const flat = dim(S) < 2;
    const W = 340;
    const H = 290;
    const st = (o.view3 = o.view3 || { a: 0.5, b: -0.35, sel: [] });
    st.sel = st.sel.filter(i => i < n);
    const used = new Set(A[1] ? A[1].map(f => f[0]) : []);
    const Sv = svgNode('svg', {
      width: W,
      height: H,
      viewBox: `0 0 ${W} ${H}`,
      role: 'img',
      'aria-label': 'Drawing of the complex',
      style: 'display:block;margin:0 auto;touch-action:none;cursor:' + (flat ? 'default' : 'grab')
    });
    const isF = st.sel.length && has(S, st.sel);
    const Lk = isF
      ? new Set(
          faces(link(S, st.sel))
            .flat()
            .filter(f => f.length)
            .map(key)
        )
      : new Set();
    const marked = f => Lk.has(key(f));
    const base = f => isF && within(f, st.sel);
    const ca = [18, 149, 163];
    const side = Calc.el('div', { className: 'legend' });
    const draw = () => {
      const cA = Math.cos(st.a);
      const sA = Math.sin(st.a);
      const cB = Math.cos(st.b);
      const sB = Math.sin(st.b);
      const Q = P.map(([x, y, z]) => {
        if (flat) return [x, y, 0];
        const u = x * cA + z * sA;
        const w = -x * sA + z * cA;
        return [u, y * cB - w * sB, y * sB + w * cB];
      });
      const px = q => [W / 2 + q[0] * 118, H / 2 - q[1] * 118];
      const items = [];
      for (const f of A[3] || []) {
        const q = f.map(i => Q[i]);
        const u = q[1].map((x, k) => x - q[0][k]);
        const v = q[2].map((x, k) => x - q[0][k]);
        const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const l = 0.45 + (0.55 * Math.abs(c[2])) / (Math.hypot(...c) || 1);
        items.push([
          q.reduce((s, p) => s + p[2], 0) / 3,
          svgNode('polygon', {
            points: q.map(p => px(p).map(x => x.toFixed(1))).join(' '),
            fill: marked(f)
              ? '#BA0C2F'
              : base(f)
                ? '#e0a020'
                : `rgb(${ca.map(x => Math.round(255 - (255 - x) * l * 0.75))})`,
            'fill-opacity': marked(f) || base(f) ? 0.75 : 0.62,
            stroke: 'none'
          })
        ]);
      }
      for (const f of A[2] || []) {
        const [a, b] = f.map(i => px(Q[i]));
        items.push([
          (Q[f[0]][2] + Q[f[1]][2]) / 2 + 0.01,
          svgNode('line', {
            x1: a[0],
            y1: a[1],
            x2: b[0],
            y2: b[1],
            stroke: marked(f) ? '#BA0C2F' : base(f) ? '#b87a00' : '#24555c',
            'stroke-width': marked(f) || base(f) ? 3.4 : 1.7,
            'stroke-linecap': 'round'
          })
        ]);
      }
      Q.forEach((q, i) => {
        const [x, y] = px(q);
        const on = st.sel.includes(i);
        const g = svgNode('g', { style: 'cursor:pointer' });
        g.append(
          svgNode('circle', { cx: x, cy: y, r: 15, fill: 'transparent' }),
          svgNode('circle', {
            cx: x,
            cy: y,
            r: on ? 6.5 : 4.6,
            fill: on ? '#e0a020' : marked([i]) ? '#BA0C2F' : used.has(i) ? '#1b1b1b' : '#fff',
            stroke: used.has(i) ? 'none' : '#888'
          })
        );
        const [, u, d] = /^([A-Za-z]+|\d+|.*?)(\d*)$/.exec(S.V[i]) || [0, S.V[i], ''];
        const T = svgNode(
          'text',
          {
            x: x + 8,
            y: y - 7,
            'font-size': 16,
            'font-style': /[a-z]/i.test(u) ? 'italic' : 'normal',
            fill: '#1b1b1b',
            stroke: '#fff',
            'stroke-width': 3,
            'paint-order': 'stroke'
          },
          u
        );
        if (d) T.append(svgNode('tspan', { 'font-size': 11, dy: 4, 'font-style': 'normal' }, d));
        g.append(T);
        g.onclick = () => {
          if (Sv.moved) return;
          st.sel = on ? st.sel.filter(j => j !== i) : [...st.sel, i].sort((a, b) => a - b);
          o.view3n = (o.view3n || 0) + 1;
          Calc.draw();
        };
        items.push([q[2] + 0.05, g]);
      });
      Sv.replaceChildren(...items.sort((a, b) => a[0] - b[0]).map(x => x[1]));
    };
    draw();
    Sv.onpointerdown = e => {
      e.stopPropagation();
      Sv.moved = false;
      if (flat || e.button) return;
      const x0 = e.clientX;
      const y0 = e.clientY;
      const a0 = st.a;
      const b0 = st.b;
      const mv = v => {
        if (Math.hypot(v.clientX - x0, v.clientY - y0) > 4) Sv.moved = true;
        if (Sv.moved) {
          st.a = a0 + (v.clientX - x0) * 0.012;
          st.b = Math.max(-1.5, Math.min(1.5, b0 - (v.clientY - y0) * 0.012));
          draw();
        }
      };
      const up = () => {
        removeEventListener('pointermove', mv);
        removeEventListener('pointerup', up);
      };
      addEventListener('pointermove', mv);
      addEventListener('pointerup', up);
    };
    box.append(Sv);
    if (st.sel.length) {
      const s = [...st.sel];
      const b = (t, T) => {
        const q = el(
          'button',
          {
            onclick: () => {
              Calc.add('simplicial', D(T, { uses: [o] }));
            }
          },
          t
        );
        q.onpointerdown = e => e.stopPropagation();
        return q;
      };
      side.append(
        Calc.math(`\\sigma = ${fTex(S, s)}`),
        ...(isF
          ? [
              ' ',
              b('Link', trim(link(S, s))),
              ' ',
              b('Star', trim(star(S, s))),
              ' ',
              b('Delete it', trim(remove(S, s)))
            ]
          : ['  is not a face ']),
        ' ',
        b('Restrict to it', trim(restrict(S, s)))
      );
      box.append(side);
    }
  }

  // the diagram of all faces
  function poset(o, box) {
    const A = faces(o.sc).flat();
    if (A.length > 70)
      return void box.append(
        Calc.el('div', { className: 'soft', textContent: `${A.length} faces, too many to draw` })
      );
    const top = Math.max(...A.map(f => f.length));
    const N = A.map(f => ({
      f,
      lev: top - f.length,
      el: Calc.el('span', { className: 'node' }, Calc.math(fTex(o.sc, f)))
    }));
    const Q = Pictures.hasse(N, (a, b) => within(a.f, b.f));
    box.append(Q.box);
    return Q.place;
  }

  // the diagram of the least common multiples of the generators
  function lcmLattice(o, box) {
    const L = lcms(monos(o));
    if (L.length > 60)
      return void box.append(
        Calc.el('div', { className: 'soft', textContent: `${L.length} elements, too many to draw` })
      );
    const N = L.map(e => ({ e, el: Calc.el('span', { className: 'node' }, Calc.math(mTex(o, e))) }));
    const Q = Pictures.hasse(N, (a, b) => exponentDivides(a.e, b.e));
    box.append(Q.box);
    return Q.place;
  }

  // ---------- the object ----------
  const faceIn = input(
    o =>
      'a face like ' +
      (o.sc.F[0] || [])
        .slice(0, 2)
        .map(i => o.sc.V[i])
        .join(''),
    (o, s) => {
      const T = parse(s, o.sc.V);
      if (T.V.length > o.sc.V.length) throw new Bad(`${T.V[T.V.length - 1]} is not a vertex.`);
      if (T.F.length > 1) throw new Bad('Enter one face.');
      return T.F[0];
    }
  );
  const isFace = (o, f) => {
    if (!has(o.sc, f)) throw new Bad(`\\(${fTex(o.sc, f)}\\) is not a face.`);
    return f;
  };
  const someV = need(
    o => o.sc.V.length > 0 && o.sc.F.length > 0,
    'This needs a complex with at least one vertex.'
  );

  // calls f with the facets of both complexes on common vertices
  const merge = (o, x, f) => {
    const V = [...o.sc.V];
    const at = x.sc.V.map(v => {
      let i = V.indexOf(v);
      if (i < 0) {
        V.push(v);
        i = V.length - 1;
      }
      return i;
    });
    return f(
      V,
      o.sc.F,
      x.sc.F.map(g => g.map(i => at[i]).sort((a, b) => a - b))
    );
  };

  // the same with the vertices of the second complex renamed when names clash
  const apart = (o, x) => {
    const V = [...o.sc.V];
    const clash = x.sc.V.some(v => V.includes(v));
    const nw = x.sc.V.map(v => {
      if (!clash) return v;
      let w = v;
      if (/^[a-z]$/.test(v) && !V.includes(v.toUpperCase()) && x.sc.V.every(u => /^[a-z]$/.test(u)))
        return v.toUpperCase();
      for (let k = 1; V.includes(w) || x.sc.V.includes(w); k++)
        w = (/^[A-Za-z]/.test(v) ? v[0] : 'y') + (x.sc.V.indexOf(v) + 1 + (k - 1) * 100);
      return w;
    });
    const n = V.length;
    return [V.concat(nw), x.sc.F.map(f => f.map(i => i + n))];
  };

  // an isomorphism as a map of vertices, or null
  function iso(S, T) {
    const A = faces(S);
    const C = faces(T);
    if (A.map(x => x.length).join() !== C.map(x => x.length).join()) return null;
    const n = (A[1] || []).length;
    if (n > 24) throw new Bad('At most 24 vertices here.');
    const U = A[1] ? A[1].map(f => f[0]) : [];
    const W = C[1] ? C[1].map(f => f[0]) : [];
    const sig = (X, v) =>
      faces(link(X, [v]))
        .map(c => c.length)
        .join();
    const a = new Map(U.map(v => [v, sig(S, v)]));
    const b = new Map(W.map(v => [v, sig(T, v)]));
    let steps = 0;
    const m = new Map();
    const go = i => {
      if (i === U.length)
        return S.F.every(f =>
          has(
            T,
            f.map(v => m.get(v)).sort((x, y) => x - y)
          )
        );
      if (++steps > 2e5) throw new Bad('There are too many maps to try.');
      for (const w of W) {
        if ([...m.values()].includes(w) || a.get(U[i]) !== b.get(w)) continue;
        if (
          U.slice(0, i).some(
            u =>
              has(
                S,
                [u, U[i]].sort((x, y) => x - y)
              ) !==
              has(
                T,
                [m.get(u), w].sort((x, y) => x - y)
              )
          )
        )
          continue;
        m.set(U[i], w);
        if (go(i + 1)) return true;
        m.delete(U[i]);
      }
      return false;
    };
    return go(0) ? m : null;
  }
  const sub = need(
    (o, x) => !x || merge(o, x, (V, F, G) => G.every(g => F.some(f => within(g, f)))),
    'The second complex should be a subcomplex of the first.'
  );
  KINDS.simplicial = {
    label: 'Simplicial complex',
    names: 'KLTPQ',
    top: ['f-vector', 'h-vector', 'Euler characteristic', 'Homology', 'Pure', 'Cohen–Macaulay', 'Shellable'],
    auto: ['f-vector', 'Homology'],
    tex: o => o.ftex,
    detail: o => '',
    views: o => [
      o.sc.V.length && ['drawing', 'Drawing', box => drawing(o, box)],
      ['poset', 'Face poset', box => poset(o, box)]
    ],
    chains: [
      {
        label: 'Skeleta',
        when: o => dim(o.sc) > 0,
        run: o =>
          range(dim(o.sc) + 1)
            .reverse()
            .map(k => {
              const f = faces(o.sc)[k + 1];
              return k === dim(o.sc)
                ? { tex: nameOf(o), small: '', fixed: true }
                : {
                    tex: `${nameOf(o)}^{(${k})}`,
                    small: `${f.length} \\text{ of dimension } ${k}`,
                    fixed: true
                  };
            })
      }
    ],
    ways: [
      {
        label: 'Facets',
        fields: [text('f', 'Facets', 'abc, bcd, de', 'abc, bcd, or torus, RP2, sphere 2, cycle 5')],
        make: f => D(parse(f.f))
      }
    ],
    groups: [
      {
        title: 'Compute',
        ops: [
          {
            label: 'f-vector',
            run: o => texAnswer(`(${fvec(o.sc).join(',\\,')})`),
            say: 'The number of faces of each dimension, starting with the empty face.'
          },
          {
            label: 'h-vector',
            run: o => texAnswer(`(${hvec(o.sc).join(',\\,')})`),
            say: 'Defined by \\(\\sum_i f_{i-1} (t-1)^{d-i} = \\sum_i h_i t^{d-i}\\), where \\(d - 1\\) is the dimension.'
          },
          {
            label: 'Dimension',
            run: o => texAnswer(dim(o.sc) === -Infinity ? '-\\infty' : dim(o.sc)),
            say: ''
          },
          {
            label: 'Euler characteristic',
            run: o =>
              texAnswer(
                fvec(o.sc)
                  .slice(1)
                  .reduce((s, x, i) => s + (i % 2 ? -x : x), 0)
              ),
            tex: '\\chi($)',
            say: ''
          },
          {
            label: 'Homology',
            run: o => {
              const H = homology(o.sc);
              return {
                t: 'values',
                v: H.slice(1).map((h, k) => `H_{${k}} = ${groupT(k ? h : { ...h, b: h.b + 1 })}`)
              };
            },
            when: someV,
            say: 'With integer coefficients.'
          }
        ]
      },
      {
        title: 'Homology over a field',
        num: '2',
        ops: [
          {
            label: 'Betti numbers over a prime field',
            tex: '\\dim H_i($; \\mathbb{F}_{@})',
            when: someV,
            run: (o, { n }) => {
              const p = +n;
              if (!isPrimeNo(p)) throw new Bad(`\\(${n}\\) is not prime.`);
              return texAnswer(
                betti(o.sc, p)
                  .slice(1)
                  .map((b, k) => (k ? b : b + 1))
                  .join(',\\ ')
              );
            },
            say: ''
          },
          {
            label: 'Cohen–Macaulay over a prime field?',
            tex: '$ \\text{ Cohen–Macaulay over } \\mathbb{F}_{@}?',
            run: (o, { n }) => {
              if (!isPrimeNo(+n)) throw new Bad(`\\(${n}\\) is not prime.`);
              return boolAnswer(!badLink(o.sc, +n));
            },
            say: ''
          }
        ]
      },
      {
        title: 'Properties',
        ops: [
          {
            label: 'pure?',
            run: o => boolAnswer(pure(o.sc)),
            why: (y, q, o) =>
              y ? '' : `\\(${fTex(o.sc, o.sc.F[0])},\\ ${fTex(o.sc, o.sc.F[o.sc.F.length - 1])}\\)`,
            say: 'All facets have the same dimension.'
          },
          {
            label: 'Cohen–Macaulay?',
            run: o => boolAnswer(!badLink(o.sc, 0)),
            why: (y, q, o) => {
              if (y) return '';
              const [s, k] = badLink(o.sc, 0);
              return `\\(\\widetilde{H}_{${k}}(\\operatorname{link} ${fTex(o.sc, s)}; \\mathbb{Q}) \\neq 0\\)`;
            },
            say: 'Reisner’s criterion over \\(\\mathbb{Q}\\): the reduced homology of the link of each face is \\(0\\) below its dimension. This says that the Stanley–Reisner ring is Cohen–Macaulay.'
          },
          {
            label: 'shellable?',
            run: o => {
              if (pure(o.sc) && (badLink(o.sc, 0) || badLink(o.sc, 2))) return boolAnswer(false);
              return boolAnswer(!!memoShell(o.sc));
            },
            why: (y, q, o) => {
              if (!y)
                return pure(o.sc) && badLink(o.sc, 0)
                  ? 'not Cohen–Macaulay'
                  : pure(o.sc) && badLink(o.sc, 2)
                    ? '\\(\\text{not Cohen–Macaulay over } \\mathbb{F}_2\\)'
                    : '';
              const L = memoShell(o.sc);
              return L.length > 14 ? '' : `\\(${L.map(f => fTex(o.sc, f)).join(',\\,')}\\)`;
            },
            say: 'The facets have an order in which each facet meets the ones before it in a union of its codimension \\(1\\) faces.'
          },
          {
            label: 'flag?',
            run: o => boolAnswer(nonfaces(o.sc).every(f => f.length < 3)),
            why: (y, q, o) =>
              y
                ? ''
                : `\\(${fTex(
                    o.sc,
                    nonfaces(o.sc).find(f => f.length > 2)
                  )}\\)`,
            say: 'Every minimal nonface has at most two vertices.'
          },
          {
            label: 'a homology manifold?',
            run: o => boolAnswer(!manifold(o.sc)),
            why: (y, q, o) => {
              const s = manifold(o.sc);
              return s ? `\\(\\operatorname{link} ${fTex(o.sc, s)}\\)` : '';
            },
            say: 'The link of each nonempty face has the integer homology of a sphere of the right dimension.'
          },
          {
            label: 'a homology sphere?',
            run: o => boolAnswer(!manifold(o.sc) && sphere(o.sc, dim(o.sc))),
            say: 'A homology manifold with the integer homology of a sphere. Then the Stanley–Reisner ring is Gorenstein.'
          }
        ]
      },
      {
        title: 'A face',
        input: faceIn,
        ops: [
          {
            label: 'Link',
            tex: '\\operatorname{link}(~)',
            run: (o, { text: f }) => out(trim(link(o.sc, isFace(o, f)))),
            say: 'The faces disjoint from it whose union with it is a face.'
          },
          {
            label: 'Star',
            tex: '\\operatorname{star}(~)',
            run: (o, { text: f }) => out(trim(star(o.sc, isFace(o, f)))),
            say: ''
          },
          {
            label: 'Deletion',
            tex: '$ \\setminus ~',
            run: (o, { text: f }) => out(trim(remove(o.sc, isFace(o, f)))),
            say: 'The faces that do not contain it.'
          },
          {
            label: 'Restriction to these vertices',
            tex: '$|_{~}',
            run: (o, { text: f }) => out(trim(restrict(o.sc, f))),
            say: ''
          }
        ]
      },
      {
        title: 'New complexes',
        num: '1',
        ops: [
          {
            label: 'Skeleton',
            tex: '$^{(@)}',
            run: (o, { n }) =>
              out(
                mk(
                  o.sc.V,
                  faces(o.sc)
                    .slice(0, +n + 2)
                    .flat()
                )
              ),
            say: 'The faces of dimension at most \\(@\\).'
          }
        ]
      },
      {
        title: 'New complexes',
        ops: [
          {
            label: 'Alexander dual',
            tex: '$^{\\vee}',
            run: o => {
              const n = o.sc.V.length;
              return out({
                ...mk(
                  o.sc.V,
                  nonfaces(o.sc).map(f => range(n).filter(i => !f.includes(i)))
                ),
                ring: o.sc.ring
              });
            },
            say: 'The complements of the nonfaces.'
          },
          {
            label: 'Barycentric subdivision',
            run: o => {
              const A = faces(o.sc).slice(1).flat();
              if (A.length > 150) throw new Bad('At most 150 faces here.');
              const at = new Map(A.map((f, i) => [key(f), i]));
              const L = [];
              const go = (f, c) => {
                c = [at.get(key(f)), ...c];
                if (f.length === 1) return L.push(c);
                f.forEach((_, i) =>
                  go(
                    f.filter((_, j) => j !== i),
                    c
                  )
                );
              };
              if (o.sc.F.some(f => f.length > 5)) throw new Bad('Facets of dimension at most 4 here.');
              o.sc.F.forEach(f => go(f, []));
              return out(
                mk(
                  A.map(f => f.map(i => o.sc.V[i]).join('')),
                  L
                )
              );
            },
            when: someV,
            say: 'One vertex for each nonempty face, and one face for each chain of faces.'
          },
          {
            label: 'Cone',
            run: o => {
              const v = 'vwuzpqrst'.split('').find(x => !o.sc.V.includes(x)) || 'v0';
              return out(
                mk(
                  [...o.sc.V, v],
                  o.sc.F.map(f => [...f, o.sc.V.length])
                )
              );
            },
            say: ''
          },
          {
            label: 'Suspension',
            run: o => {
              const [a, b] = 'NSuvwzpqrst'.split('').filter(x => !o.sc.V.includes(x));
              const n = o.sc.V.length;
              return out(
                mk(
                  [...o.sc.V, a, b],
                  o.sc.F.flatMap(f => [
                    [...f, n],
                    [...f, n + 1]
                  ])
                )
              );
            },
            tex: '\\Sigma $',
            say: ''
          }
        ]
      },
      {
        title: 'Ideals and rings',
        ops: [
          { label: 'Stanley–Reisner ideal', make: (o, add) => ideal(o, nonfaces, add) },
          { label: 'Facet ideal', make: (o, add) => ideal(o, S => S.F, add) }
        ]
      },
      {
        title: 'Spectral sequences',
        ops: [
          { label: 'Spectral sequence of a filtration', open: { kind: 'spectral', field: 'K', way: 1 } },
          { label: 'Spectral sequence of a map', open: { kind: 'spectral', field: 'K', way: 2 } }
        ]
      },
      {
        title: 'simplicial complex',
        other: { kinds: ['simplicial'], self: true, match: () => true },
        ops: [
          {
            label: 'Join',
            tex: '$ * #',
            run: (o, { other: x }) => {
              const [V, G] = apart(o, x);
              return out(
                mk(
                  V,
                  o.sc.F.flatMap(f => G.map(g => [...f, ...g]))
                )
              );
            },
            say: ''
          },
          {
            label: 'Disjoint union',
            tex: '$ \\sqcup #',
            run: (o, { other: x }) => {
              const [V, G] = apart(o, x);
              return out(mk(V, [...o.sc.F, ...G]));
            },
            say: ''
          },
          {
            label: 'Union',
            tex: '$ \\cup #',
            run: (o, { other: x }) => out(merge(o, x, (V, F, G) => mk(V, [...F, ...G]))),
            say: 'Vertices with the same name are the same.'
          },
          {
            label: 'Intersection',
            tex: '$ \\cap #',
            run: (o, { other: x }) =>
              out(
                trim(
                  merge(o, x, (V, F, G) =>
                    mk(
                      V,
                      F.flatMap(f => G.map(g => f.filter(i => g.includes(i))))
                    )
                  )
                )
              ),
            say: ''
          },
          {
            label: 'Contained in it?',
            tex: '$ \\subseteq #\\,?',
            run: (o, { other: x }) =>
              boolAnswer(merge(o, x, (V, F, G) => F.every(f => G.some(g => within(f, g))))),
            say: ''
          },
          {
            label: 'Isomorphic?',
            tex: '$ \\cong #\\,?',
            run: (o, { other: x }) => {
              const m = iso(o.sc, x.sc);
              o.lastIso = m;
              return boolAnswer(!!m);
            },
            why: (y, q, o, { other: x }) =>
              y
                ? `\\(${[...o.lastIso].map(([a, b]) => `${vTex(o.sc.V[a])} \\mapsto ${vTex(x.sc.V[b])}`).join(',\\ ')}\\)`
                : '',
            say: 'There is a bijection of the vertices that gives a bijection of the faces.'
          },
          {
            label: 'Relative homology',
            when: sub,
            tex: 'H($, #)',
            run: (o, { other: x }) => {
              const [V, F, G] = merge(o, x, (V, F, G) => [V, F, G]);
              if (!G.every(g => F.some(f => within(g, f))))
                throw new Bad(`\\(${nameOf(x)}\\) is not a subcomplex of \\(${nameOf(o)}\\).`);
              const S = mk(V, F);
              const T = mk(V, G);
              const A = faces(S).map(c => c.filter(f => f.length && !has(T, f)));
              while (A.length < 2) A.push([]);
              const at = A.map(c => new Map(c.map((f, i) => [key(f), i])));
              const Bd = A.map((c, k) =>
                k < 2
                  ? { rank: 0, tors: [] }
                  : smith(
                      c.map(
                        f =>
                          new Map(
                            f
                              .map((_, i) => [
                                at[k - 1].get(key(f.filter((_, j) => j !== i))),
                                i % 2 ? -1n : 1n
                              ])
                              .filter(e => e[0] !== undefined)
                          )
                      )
                    )
              );
              return {
                t: 'values',
                v: A.slice(1).map(
                  (c, k) =>
                    `H_{${k}} = ${groupT({ b: c.length - Bd[k + 1].rank - (Bd[k + 2] ? Bd[k + 2].rank : 0), tors: Bd[k + 2] ? Bd[k + 2].tors : [] })}`
                )
              };
            },
            say: ''
          },
          {
            label: 'Spectral sequence of the pair',
            when: sub,
            tex: '\\text{spectral sequence of } # \\subseteq $',
            make: (o, add, ask, { other: x }) =>
              der(add, 'spectral', [o, x], () => {
                const [V, F, G] = merge(o, x, (V, F, G) => [V, F, G]);
                if (!G.every(g => F.some(f => within(g, f))))
                  throw new Bad(`\\(${nameOf(x)}\\) is not a subcomplex of \\(${nameOf(o)}\\).`);
                return filtered(mk(V, F), [mk(V, G), mk(V, F)], 0, [o, x], {
                  ftex: `${nameOf(x)} \\subseteq ${nameOf(o)}`
                });
              })
          }
        ]
      },
      {
        title: 'monomial ideal',
        other: { kinds: ['ideal'], match: x => mono(x) },
        ops: cellular(
          o => o,
          x => x,
          true
        )
      }
    ]
  };

  // a face whose link is not a homology sphere, or null
  function manifold(S) {
    if (S.mfd !== undefined) return S.mfd;
    if (!S.F.length || !pure(S)) return (S.mfd = S.F.length ? S.F[S.F.length - 1] : []);
    const d = dim(S);
    const M = new Map();
    for (const s of faces(S).slice(1).flat()) {
      const L = link(S, s);
      const k = L.F.map(key).sort().join(';');
      if (!M.has(k)) M.set(k, sphere(L, d - s.length));
      if (!M.get(k)) return (S.mfd = s);
    }
    return (S.mfd = null);
  }
  // a complex whose vertices are labelled by the generators of a monomial ideal, in order. Each face is labelled by the least common multiple
  function cellular(a, b, back) {
    const get = (o, x) => (back ? [x, o] : [o, x]);
    const fit = need((o, x) => {
      if (!x) return true;
      const [I, K] = get(o, x);
      const L = monos(I);
      return !L || L.length === K.sc.V.length;
    }, 'The complex needs one vertex for each generator of the ideal.');
    return [
      {
        label: 'Cellular complex',
        when: fit,
        make: (o, add, ask, { other }) => {
          const [I, K] = get(o, other);
          return der(add, 'complex', [K, I], () => {
            labelled(I, K.sc);
            const A = faces(K.sc);
            return {
              def: `cellularComplex(${I.v}, {${A.map(c => `{${c.map(f => `{${f.join(', ')}}`).join(', ')}}`).join(', ')}})`,
              ring: I.ring
            };
          });
        }
      }
    ];
  }

  // ---------- monomial ideals ----------
  const G = KINDS.ideal.groups;
  G.splice(
    -1,
    0,
    {
      title: 'Simplicial complexes',
      ops: [
        {
          label: 'Stanley–Reisner complex',
          when: sqf,
          make: (o, add) => der(add, 'simplicial', [o], () => D(fromNonfaces(o)))
        },
        {
          label: 'Facet complex',
          when: sqf,
          make: (o, add) =>
            der(add, 'simplicial', [o], () =>
              D({
                ...mk(
                  names(o),
                  minimalM(o).map(e => e.map((k, i) => (k ? i : -1)).filter(i => i >= 0))
                ),
                ring: o.ring
              })
            )
        },
        {
          label: 'Scarf complex',
          when: mono,
          make: (o, add) => der(add, 'simplicial', [o], () => D(scarf(monos(o))))
        },
        {
          label: 'Polarization',
          when: mono,
          make: (o, add) => {
            const L = minimalM(o);
            const V = o.ring.vars;
            const top = V.map((_, i) => Math.max(1, ...L.map(e => e[i])));
            const nv = [];
            const at = V.map((v, i) =>
              range(top[i]).map(k => {
                const w = v.includes('_') ? null : v;
                nv.push(w ? `${w}_${k + 1}` : `${'yzwuvst'[k]}_${v.split('_')[1]}`);
                return nv.length - 1;
              })
            );
            if (nv.length > 40) throw new Bad('At most 40 variables.');
            const R = add('ring', polyRing(nv, o.ring.coef));
            return add('ideal', {
              def: `${use(R)}ideal(${L.map(e => e.flatMap((k, i) => range(k).map(j => nv[at[i][j]])).join('*') || '1').join(', ')})`,
              ring: R
            });
          }
        }
      ]
    },
    {
      title: 'simplicial complex',
      other: { kinds: ['simplicial'], match: (x, o) => !!monos(o) },
      ops: cellular()
    }
  );
  KINDS.ideal.views = o => {
    const L = monos(o);
    return L && L.length > 1 && L.length < 13 ? [['lcm', 'Lcm lattice', box => lcmLattice(o, box)]] : [];
  };

  // ---------- injective resolutions ----------
  const txt = a => {
    if (a.error) throw new Bad(a.error);
    return a.data;
  };
  G.splice(-1, 0, {
    title: 'Injective resolution',
    ops: [
      {
        label: 'Injective resolution of R/I',
        when: need(
          o => !!monos(o) && o.ring.vars.length < 6,
          'This needs a monomial ideal in at most five variables.'
        ),
        tex: '0 \\to %/$ \\to E^0 \\to E^1 \\to \\cdots',
        run: async (o, { ask }) => {
          const n = o.ring.vars.length;
          const a = txt(
            await ask(
              `(R := ring ${o.v}; M := comodule ${o.v}; demark(";", apply(subsets gens R, s -> (P := if #s == 0 then ideal(0_R) else ideal s; if not isSubset(${o.v}, P) then "" else demark(",", apply(${n + 1}, i -> toString rank(Ext^i(comodule P, M) ** (R/P))))))))`
            )
          ).v.split(';');
          const order = txt(
            await ask(`demark(";", apply(subsets toList(0..${n - 1}), s -> demark(",", apply(s, toString))))`)
          ).v.split(';');
          const T = [];
          order.forEach((s, j) => {
            if (!a[j]) return;
            const P = s
              ? s
                  .split(',')
                  .map(i => o.ring.vars[+i].replace(/_(\d+)/, '_{$1}'))
                  .join(', ')
              : '0';
            a[j].split(',').forEach((m, i) => {
              if (+m) (T[i] = T[i] || []).push(`E(${baseR(o)}/(${P}))${+m > 1 ? `^{${m}}` : ''}`);
            });
          });
          return { t: 'steps', l: Array.from(T, (L, i) => `E^{${i}} = ${(L || ['0']).join(' \\oplus ')}`) };
        },
        say: 'The minimal one among modules graded by \\(\\mathbb{Z}^n\\), where \\(E(R/P)\\) is the injective hull of \\(R/P\\) there. The number of copies in step \\(i\\) is the rank of \\(\\operatorname{Ext}^i(R/P, R/I)\\) over \\(R/P\\).'
      }
    ]
  });
  const baseR = o => nameTex(o.ring.name);
  const MG = KINDS.module.groups;
  const cut = MG.findIndex(g => g.other);
  MG.splice(
    cut < 0 ? MG.length : cut,
    0,
    {
      title: 'Injective resolution',
      ops: [
        {
          label: 'Injective resolution',
          when: isPID,
          run: async (o, { ask }) => {
            const L = txt(await ask(`invariantFactors ${o.v}`)).l.map(x => x.v);
            const z = L.filter(x => x === '0').length;
            const t = L.length - z;
            const K =
              o.ring.type === 'Z'
                ? ['\\mathbb{Q}', '\\mathbb{Q}/\\mathbb{Z}']
                : (k => [k, `${k}/${baseR(o)}`])(`${o.ring.coef.tex}(${o.ring.vars[0]})`);
            const sum = (...a) =>
              a
                .filter(x => x[1])
                .map(([x, n]) => (n > 1 ? `(${x})^{${n}}` : x))
                .join(' \\oplus ') || '0';
            return {
              t: 'steps',
              l: [
                `0 \\to ${nameOf(o)} \\to ${sum([K[0], z], [K[1], t])} \\to ${sum([K[1], z + t])} \\to 0`,
                ...L.filter(x => x !== '0').map(d => `${K[1]} \\xrightarrow{\\ ${d}\\ } ${K[1]}`)
              ]
            };
          },
          say: 'Over a principal ideal domain a module is injective exactly when it is divisible. We embed each free summand in the fraction field \\(K\\), and each \\(R/(d)\\) in \\(K/R\\) as the kernel of multiplication by \\(d\\).'
        }
      ]
    },
    {
      title: 'prime ideal',
      other: { kinds: ['ideal'], match: (x, o) => isPoly(o) && x.ring === o.ring },
      ops: [
        {
          label: 'Bass numbers at it',
          tex: '\\mu_i(#, $)',
          pre: 'if not isPrime # then error "this ideal is not prime"',
          code: 'apply(1 + numgens ring $, i -> rank(Ext^i(comodule #, $) ** ((ring $)/#)))',
          say: 'The number of copies of \\(E(R/#)\\) in step \\(i\\) of the minimal injective resolution.'
        }
      ]
    }
  );
  {
    const M = KINDS.modmap.groups;
    const k = M.findIndex(g => g.title === 'Properties');
    M.splice(k + 1, 0, {
      title: 'Resolutions',
      ops: [
        {
          label: 'Map of free resolutions',
          when: need(o => overField(o), 'This needs a ring over a field.'),
          code: '(F := freeResolution $; (lo, hi) := concentration source F; apply(toList(lo..min(hi, 6)), i -> matrix F_i))',
          show: 'liftmap',
          say: 'Maps \\(F_i \\to G_i\\) of the free modules in the resolutions of the source and the target that commute with the differentials.'
        }
      ]
    });
  }
  {
    const g = KINDS.complex.groups;
    const k = g.findIndex(x => x.title === 'module');
    g[k].ops.push({
      label: 'Spectral sequence for Tor',
      tex: '\\operatorname{Tor}_p(H_q($), #) \\Rightarrow H_{p+q}($ \\otimes #)',
      code: o =>
        `((lo, hi) := concentration $; n := min(4, if isPolynomialRing ring $ then numgens ring $ else if ring $ === ZZ then 1 else 4); {flatten apply(toList(lo..hi), q -> (H := prune HH_q $; apply(n + 1, p -> {p, q, prune Tor_p(H, #)}))), apply(toList(lo..hi), i -> {i, prune HH_i($ ** #)})})`,
      show: 'torpage',
      say: 'The second page. The modules of \\($\\) should be free, and nonzero only in degrees \\(\\ge 0\\).'
    });
  }

  // ---------- spectral sequences of filtered simplicial complexes ----------
  // We reduce the boundary matrix with the faces ordered by the filtration. The face b that kills the class born at a gives one differential, on the page r = level(b) - level(a).
  const FQ = window.FIELDS.Q;
  const FP = window.FIELDS.Fp;
  function filtered(S, L, p, uses, extra = {}) {
    // L: subcomplexes L[0] in L[1] in ... in S on the same vertices
    const A = faces(S).slice(1).flat();
    if (A.length > 900) throw new Bad('At most 900 faces here.');
    const lev = new Map(
      A.map(f => [
        key(f),
        Math.max(
          0,
          L.findIndex(T => has(T, f))
        )
      ])
    );
    return spectral(S, lev, p, uses, extra);
  }

  // the spectral sequence, where lev gives the filtration level of each face
  function spectral(S, lev, p, uses, extra = {}) {
    const K = p ? FP(p) : FQ;
    const A = faces(S)
      .slice(1)
      .flat()
      .sort((a, b) => lev.get(key(a)) - lev.get(key(b)) || a.length - b.length || cmp(a, b));
    const at = new Map(A.map((f, i) => [key(f), i]));
    const low = new Map();
    const cols = [];
    const dead = new Set();
    const P = [];
    const one = K.from(1);
    const m1 = K.from(-1);
    A.forEach((f, j) => {
      let c = new Map();
      if (f.length > 1)
        f.forEach((_, i) => c.set(at.get(key(f.filter((_, k) => k !== i))), i % 2 ? m1 : one));
      for (;;) {
        let t = -1;
        for (const r of c.keys()) if (r > t) t = r;
        if (t < 0) break;
        if (!low.has(t)) {
          low.set(t, j);
          cols[j] = c;
          dead.add(j);
          dead.add(t);
          P.push([t, j]);
          break;
        }
        const d = cols[low.get(t)];
        const q = K.mul(K.neg(c.get(t)), K.inv(d.get(t)));
        for (const [r, x] of d) {
          const y = K.add(c.get(r) || K.zero, K.mul(q, x));
          if (K.is0(y)) c.delete(r);
          else c.set(r, y);
        }
      }
    });
    const l = i => lev.get(key(A[i]));
    const pt = i => [l(i), A[i].length - 1 - l(i)];
    const E = {
      p,
      all: A.map((_, i) => pt(i)),
      pairs: P.map(([a, b]) => ({ r: l(b) - l(a), from: pt(b), to: pt(a) })),
      free: A.map((_, i) => i)
        .filter(i => !dead.has(i))
        .map(pt)
    };
    E.last = Math.max(0, ...E.pairs.map(x => x.r)) + 1;
    return { data: { t: 'spec' }, sc: S, lev, E, vars: [], uses, ...extra };
  }

  // the dimensions on page r as a map from "p,q"
  const page = (E, r) => {
    const M = new Map();
    const add = ([p, q]) => {
      const k = p + ',' + q;
      M.set(k, (M.get(k) || 0) + 1);
    };
    if (r === 0) E.all.forEach(add);
    else {
      E.free.forEach(add);
      E.pairs.forEach(x => {
        if (x.r >= r) {
          add(x.from);
          add(x.to);
        }
      });
    }
    return M;
  };

  // the ranks of the nonzero differentials on page r
  const arrows = (E, r) => {
    const M = new Map();
    for (const x of E.pairs)
      if (x.r === r) {
        const k = x.from.join() + ';' + x.to.join();
        M.set(k, (M.get(k) || 0) + 1);
      }
    return M;
  };

  // splits off "mod p"
  function readFilt(s) {
    const m = /\s+(?:mod|over F_?)\s*(\d+)\s*$/i.exec(s);
    let p = 0;
    if (m) {
      p = +m[1];
      if (!isPrimeNo(p) || p > 32749) throw new Bad('After mod we need a prime.');
      s = s.slice(0, m.index);
    }
    return [s, p];
  }

  // reads a filtration, with the steps separated by |
  function fromText(s0) {
    const [s, p] = readFilt(s0);
    const parts = s.split('|').map(t => t.trim());
    if (parts.length < 2)
      throw new Bad('Separate the steps of the filtration with |, like a, b, c | ab, bc, ac | abc.');
    if (parts.some(t => !t)) throw new Bad('A step is empty.');
    const V = [];
    parts.forEach(t =>
      parse(t).V.forEach(v => {
        if (!V.includes(v)) V.push(v);
      })
    );
    V.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    let F = [];
    const L = parts.map(t => {
      const T = parse(t);
      F = [...F, ...T.F.map(f => f.map(i => V.indexOf(T.V[i])))];
      return mk(V, F);
    });
    return filtered(L[L.length - 1], L, p, [], {
      ftxt: s0.trim(),
      ftex: parts
        .map(t => parse(t))
        .map(T => `\\{${facetsTex(T, 5)}\\}`)
        .join(' \\mid ')
    });
  }

  // the filtration by the dimension of the image under a simplicial map
  function ofMap(o, B, images, p) {
    const S = o.sc;
    const T = B.sc;
    const L = images
      .trim()
      .split(/[,\s]+/)
      .filter(Boolean);
    if (L.length !== S.V.length)
      throw new Bad(
        `Enter the images of the \\(${S.V.length}\\) vertices \\(${S.V.map(vTex).join(', ')}\\), in this order.`
      );
    const im = L.map(v => {
      const i = T.V.indexOf(v);
      if (i < 0) throw new Bad(`${v} is not a vertex of \\(${nameOf(B)}\\).`);
      return i;
    });
    const img = f => [...new Set(f.map(i => im[i]))].sort((a, b) => a - b);
    for (const f of S.F)
      if (!has(T, img(f)))
        throw new Bad(`The image of \\(${fTex(S, f)}\\) is not a face, so this is not a simplicial map.`);
    const lev = new Map(
      faces(S)
        .slice(1)
        .flat()
        .map(f => [key(f), img(f).length - 1])
    );
    return spectral(S, lev, p, [o, B], { ftex: `${nameOf(o)} \\to ${nameOf(B)}` });
  }

  // one page as text
  const pageTex = (E, r) => {
    const M = page(E, r);
    return (
      [...M]
        .sort((a, b) => {
          const [p, q] = a[0].split(',').map(Number);
          const [s, t] = b[0].split(',').map(Number);
          return p + q - s - t || p - s;
        })
        .map(([k, n]) => `E^{${r}}_{${k}}: ${n}`)
        .join(',\\ ') || '0'
    );
  };

  // the picture with a tab for each page
  function pages(o, box) {
    const el = Calc.el;
    const E = o.E;
    const st = (o.gx = o.gx || {});
    if (st.on === undefined || st.on > E.last) st.on = Math.min(1, E.last);
    const r = st.on;
    const M = page(E, r);
    const Q = E.all;
    const px = Q.map(x => x[0]);
    const qx = Q.map(x => x[1]);
    const p0 = Math.min(0, ...px);
    const p1 = Math.max(...px);
    const q0 = Math.min(0, ...qx);
    const q1 = Math.max(...qx);
    const u = Math.min(74, 380 / (p1 - p0 + 1));
    const w = Math.min(50, 260 / (q1 - q0 + 1));
    const X = p => 34 + (p - p0 + 0.5) * u;
    const Y = q => 12 + (q1 - q + 0.5) * w;
    const W = X(p1 + 0.5) + 14;
    const H = Y(q0 - 0.5) + 26;
    box.append(
      el(
        'div',
        { className: 'tabs mid' },
        ...range(E.last + 1).map(k => {
          const b = el(
            'button',
            {
              className: 'link' + (k === r ? ' on' : ''),
              onclick: () => {
                st.on = k;
                Calc.draw();
              }
            },
            Calc.math(k === E.last ? 'E^{\\infty}' : `E^{${k}}`)
          );
          b.onpointerdown = e => e.stopPropagation();
          return b;
        })
      )
    );
    const Sv = svgNode(
      'svg',
      {
        width: W,
        height: H,
        viewBox: `0 0 ${W} ${H}`,
        role: 'img',
        'aria-label': `Page ${r}`,
        style: 'display:block;margin:.3em auto 0'
      },
      svgNode(
        'defs',
        {},
        svgNode(
          'marker',
          {
            id: 'spa' + o.v,
            viewBox: '0 0 8 8',
            refX: 7,
            refY: 4,
            markerWidth: 7,
            markerHeight: 7,
            orient: 'auto'
          },
          svgNode('path', { d: 'M0 0L8 4L0 8Z', fill: '#BA0C2F' })
        )
      )
    );
    for (let p = p0; p <= p1; p++)
      Sv.append(
        svgNode(
          'text',
          { x: X(p), y: H - 8, 'text-anchor': 'middle', 'font-size': 12, fill: '#5b625c' },
          String(p)
        )
      );
    for (let q = q0; q <= q1; q++)
      Sv.append(
        svgNode(
          'text',
          { x: 14, y: Y(q) + 4, 'text-anchor': 'middle', 'font-size': 12, fill: '#5b625c' },
          String(q)
        )
      );
    Sv.append(
      svgNode('path', { d: `M28 6V${H - 22}H${W - 4}`, fill: 'none', stroke: '#9aa1a6' }),
      svgNode(
        'text',
        { x: W - 8, y: H - 8, 'font-size': 13, 'font-style': 'italic', 'text-anchor': 'end' },
        'p'
      ),
      svgNode('text', { x: 10, y: 13, 'font-size': 13, 'font-style': 'italic' }, 'q')
    );
    for (let p = p0; p <= p1; p++)
      for (let q = q0; q <= q1; q++) {
        const n = M.get(p + ',' + q) || 0;
        Sv.append(
          n
            ? svgNode(
                'g',
                {},
                svgNode('circle', { cx: X(p), cy: Y(q), r: 13, fill: '#d9eef0' }),
                svgNode(
                  'text',
                  { x: X(p), y: Y(q) + 5, 'text-anchor': 'middle', 'font-size': 16, fill: '#14474d' },
                  String(n)
                )
              )
            : svgNode('circle', { cx: X(p), cy: Y(q), r: 1.6, fill: '#b9bfc3' })
        );
      }
    for (const [k, n] of arrows(E, r)) {
      const [a, b] = k.split(';').map(s => s.split(',').map(Number));
      const x1 = X(a[0]);
      const y1 = Y(a[1]);
      const x2 = X(b[0]);
      const y2 = Y(b[1]);
      const l = Math.hypot(x2 - x1, y2 - y1);
      const dx = (x2 - x1) / l;
      const dy = (y2 - y1) / l;
      Sv.append(
        svgNode('line', {
          x1: x1 + 15 * dx,
          y1: y1 + 15 * dy,
          x2: x2 - 15 * dx,
          y2: y2 - 15 * dy,
          stroke: '#BA0C2F',
          'stroke-width': 1.9,
          'marker-end': `url(#spa${o.v})`
        }),
        svgNode(
          'text',
          {
            x: (x1 + x2) / 2 - 9 * dy,
            y: (y1 + y2) / 2 + 9 * dx + 4,
            'font-size': 12.5,
            fill: '#BA0C2F',
            'text-anchor': 'middle'
          },
          String(n)
        )
      );
    }
    box.append(Sv);
  }
  const cplx = object('K', 'Complex', 'simplicial');
  const base = object('B', 'Map to', 'simplicial');
  const mod = text('p', 'Coefficients mod p, 0 for ℚ', '0');
  const pr = s => {
    const p = whole(s, 0, 32749, 'The characteristic');
    if (p && !isPrimeNo(p)) throw new Bad(`\\(${p}\\) is not prime.`);
    return p;
  };
  KINDS.spectral = {
    label: 'Spectral sequence',
    names: 'E',
    top: ['Limit', 'Degenerates at'],
    auto: ['Limit'],
    tex: o => o.ftex || '',
    detail: o => `\\text{over } ${o.E.p ? `\\mathbb{F}_{${o.E.p}}` : '\\mathbb{Q}'}`,
    views: o => [['pages', 'Pages', box => pages(o, box)]],
    ways: [
      {
        label: 'Filtered complex',
        fields: [area('t', 'Steps, separated by |', 'a, b, c | ab, bc, ac | abc')],
        make: f => fromText(f.t)
      },
      {
        label: 'Filtration by subcomplexes',
        fields: [
          cplx,
          choice('f', 'Filtration', [
            ['skel', 'by skeleta'],
            ['vert', 'by the order of the vertices']
          ]),
          mod
        ],
        make: f => {
          const S = f.K.sc;
          const p = pr(f.p);
          return f.f === 'skel'
            ? filtered(
                S,
                range(dim(S) + 1).map(k =>
                  mk(
                    S.V,
                    faces(S)
                      .slice(0, k + 2)
                      .flat()
                  )
                ),
                p,
                [f.K],
                { ftex: `\\text{skeleta of } ${nameOf(f.K)}` }
              )
            : filtered(
                S,
                S.V.map((_, i) => restrict(S, range(i + 1))),
                p,
                [f.K],
                { ftex: `\\text{vertices of } ${nameOf(f.K)}` }
              );
        }
      },
      {
        label: 'Map to a complex',
        fields: [cplx, base, text('m', 'Images of the vertices, in order', 'a a b b'), mod],
        make: f => ofMap(f.K, f.B, f.m, pr(f.p))
      }
    ],
    groups: [
      {
        title: 'Pages',
        ops: [
          {
            label: 'Degenerates at',
            run: o => texAnswer(`E^{${o.E.last}}`),
            say: 'The first page from which all differentials are \\(0\\).'
          },
          {
            label: 'Limit',
            run: o => {
              const n = [];
              o.E.free.forEach(([p, q]) => {
                n[p + q] = (n[p + q] || 0) + 1;
              });
              return { t: 'values', v: Array.from(n, (x, i) => `\\dim H_{${i}} = ${x || 0}`) };
            },
            tex: '\\dim H_n = \\sum_{p+q=n} \\dim E^{\\infty}_{p,q}',
            say: 'The homology of the whole complex.'
          },
          {
            label: 'Differentials',
            run: o => {
              const L = range(o.E.last).flatMap(r =>
                [...arrows(o.E, r)].map(([k, n]) => {
                  const [a, b] = k.split(';');
                  return [`d^{${r}}`, `E^{${r}}_{${a}} \\to E^{${r}}_{${b}}`, String(n)];
                })
              );
              return L.length ? { t: 'rows', head: ['', 'map', 'rank'], rows: L } : texAnswer(0);
            },
            say: ''
          }
        ]
      },
      {
        title: 'One page',
        num: '2',
        ops: [{ label: 'Page', tex: 'E^{@}', run: (o, { n }) => texAnswer(pageTex(o.E, +n)), say: '' }]
      },
      {
        title: 'Make a new object',
        ops: [
          {
            label: 'The whole complex',
            make: (o, add) => add('simplicial', D({ V: o.sc.V, F: o.sc.F }, { uses: [o] }))
          }
        ]
      }
    ]
  };
  AREAS.push({ label: 'Topology', kinds: ['simplicial', 'spectral'] });
  const X = (window.DRAW = window.DRAW || {});
  X.liftmap = (d, o, r) =>
    Calc.el(
      'div',
      { className: 'steps' },
      ...d.l.map((m, i) => Calc.el('div', {}, Calc.math(`f_{${i}} = ${Calc.tex(m, o, r)}`)))
    );
  X.torpage = (d, o, r) => {
    const [E, H] = d.l;
    const L = E.l.map(x => [+x.l[0].v, +x.l[1].v, Calc.tex(x.l[2], o, r)]);
    const P = [...new Set(L.map(x => x[0]))];
    const Q = [...new Set(L.map(x => x[1]))].sort((a, b) => b - a);
    const el = Calc.el;
    const m = Calc.math;
    return el(
      'div',
      {},
      el(
        'table',
        { className: 'rows' },
        el('tr', {}, el('th', {}, m('E^2_{p,q}')), ...P.map(p => el('th', {}, m(`p = ${p}`)))),
        ...Q.map(q =>
          el(
            'tr',
            {},
            el('th', {}, m(`q = ${q}`)),
            ...P.map(p => el('td', {}, m(L.find(x => x[0] === p && x[1] === q)[2])))
          )
        )
      ),
      ...H.l.map(x => el('div', {}, m(`H_{${x.l[0].v}} = ${Calc.tex(x.l[1], o, r)}`)))
    );
  };
  const facets = (l, t, add) => add('simplicial', D(parse(t)));
  EXAMPLES.push(
    {
      label: 'Reisner’s projective plane',
      make: (add, run) => {
        const k = facets('', 'RP2', add);
        run(k, 'Cohen–Macaulay?', {});
        run(k, 'Cohen–Macaulay over a prime field?', { n: '2' });
      }
    },
    {
      label: 'A cellular resolution',
      make: (add, run) => {
        const r = add('ring', auto.Qxyz.make());
        const i = add('ideal', KINDS.ideal.ways[0].make({ ring: r, gens: 'x^2, xy, y^2 z, z^3' }));
        const k = add('simplicial', D(parse('124, 234')));
        i.ready.then(() => {
          if (i.data) {
            KINDS.ideal.groups
              .flatMap(g => g.ops)
              .find(x => x.label === 'Cellular complex')
              .make(i, add, null, { other: k });
            Calc.draw();
          }
        });
      }
    },
    {
      label: 'Klein bottle over a circle',
      make: (add, run) => {
        const k = facets('', 'klein bottle', add);
        const c = facets('', 'cycle 4', add);
        add('spectral', ofMap(k, c, 'a a a b b b c c c d d d', 0));
      }
    }
  );
  Object.assign(window, {
    readComplex: s => D(parse(s)),
    complexText: S => asText(S),
    readSpectral: fromText,
    Simplicial: {
      parse,
      faces,
      homology,
      betti,
      mk,
      shelling,
      nonfaces,
      iso,
      spectral,
      filtered,
      page,
      manifold,
      sphere,
      badLink,
      monos
    }
  });
})();
