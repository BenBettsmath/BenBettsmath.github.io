// Groups. Everything here is computed in JavaScript by groups.js, so it needs no Macaulay2.
(() => {
  const G = Groups;
  const list = s => s.join(',\\ ');
  // how a group is named in an answer: its elements when there are few, and its isomorphism type
  const typeTex = g => {
    try {
      const n = G.identify(g);
      return n.tex ? (n.exact ? n.tex : '\\text{a semidirect product } ' + n.tex) : '';
    } catch (e) {
      return '';
    }
  };
  const setTex = (g, max = 8) => (g.n <= max ? `\\{${list(G.all(g).map(i => g.label(i)))}\\}` : '');
  function groupTex(g) {
    const s = g.parent ? setTex(g) : '';
    const t = typeTex(g);
    return s && g.n > 1 && t
      ? `${s} \\cong ${t}`
      : s || (t ? (g.parent ? '\\cong ' : '') + t : `\\text{a group of order } ${g.n}`);
  }
  const ans = (g, more) => ({ t: 'group', g, more });

  const subAns = (o, H, more) => ans(G.sub(o.g, H), more);
  const make = (g, tx) => ({ data: { t: 'group', g }, g, desc: tx || g.tex });

  // a relation like srs = r^-1 in LaTeX
  const relTex = s =>
    s
      .replace(
        /[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g,
        m => '^' + [...m].map(c => (c === '⁻' ? '-' : '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c))).join('')
      )
      .replace(/\^\s*(?:\((-?\d+)\)|(-?\d+))/g, (m, a, b) => `^{${a || b}}`)
      .replace(/\*/g, '')
      .replace(/\n/g, ', ');
  const num = (id, label, val) => text(id, label, val);
  const some = (o, s) => {
    const x = G.elements(o.g, s);
    if (!x.length) throw new Bad('Enter at least one element.');
    return x;
  };
  const el = input(
    o => 'like ' + o.g.plain(o.g.gens[o.g.gens.length - 1] || 0),
    (o, s) => some(o, s)
  );
  const one = input(
    o => 'like ' + o.g.plain(o.g.gens[0] || 0),
    (o, s) => {
      const x = some(o, s);
      if (x.length > 1) throw new Bad('Enter one element.');
      return x;
    }
  );
  // each property with a reason
  const props = g => g.props || (g.props = properties(g));

  // the rows with yes or no, each with its reason
  function properties(g) {
    const L = i => g.label(i);
    const row = (n, yes, why) => [n, !!yes, why];
    const pair = () => {
      for (const a of g.gens) for (const b of g.gens) if (g.mul(a, b) !== g.mul(b, a)) return [a, b];
    };
    const ab = G.isAbelian(g);
    const cy = G.isCyclic(g);
    const top = Math.max(...g.ord);
    const low = G.lowerCentral(g);
    const der = G.derivedSeries(g);
    const sizes = s => s.map(H => H.length).join(',\\ ');
    const p = ab || pair();
    const ns = g.n > 1 && G.normalSubgroups(g).filter(N => N.length > 1 && N.length < g.n);
    const si = ns && !ns.length;
    const mul = (a, b) =>
      /^\(/.test(L(a)) || (L(a).length === 1 && L(b).length === 1) ? L(a) + L(b) : `${L(a)} \\cdot ${L(b)}`;
    return [
      row('abelian', ab, ab ? '' : `${mul(p[0], p[1])} \\neq ${mul(p[1], p[0])}`),
      row('cyclic', cy, cy ? `${L(g.ord.indexOf(g.n))}` : `\\text{largest order } ${top}`),
      row('nilpotent', low[low.length - 1].length === 1, `\\text{orders } ${sizes(low)}`),
      row('solvable', der[der.length - 1].length === 1, `\\text{orders } ${sizes(der)}`),
      row('simple', si, g.n === 1 || si ? '' : `\\text{normal subgroup of order } ${ns[0].length}`)
    ];
  }
  const isSub = need(o => !!o.g.parent, 'This needs a subgroup of a larger group.');
  const small = n => need(o => o.g.n <= n, `This needs a group with at most \\(${n}\\) elements.`);
  const acts = need(o => !!o.g.perms, 'This needs a group given by permutations.');
  const samePar = (x, o) => x.g.parent && x.g.parent === o.g.parent;
  const inParent = (o, H) => ans(G.sub(o.g.parent, H));
  // chains of subgroups, from the top down, with the quotient beside each step
  const nameSub = (g, H) => (H.length === 1 ? '1' : typeTex(G.sub(g, H)) || `\\text{order } ${H.length}`);
  const genTex = (g, H) =>
    H.length === 1 ? '' : `\\langle ${list(G.smallGensOf(g, H).map(x => g.label(x)))} \\rangle`;

  // a chain of subgroups as terms for drawChain, with the quotients between them
  const steps = (o, L, normal = true, P = o.g, self) =>
    L.map((H, i) => {
      const N = L[i + 1];
      const S = G.sub(P, H);
      const whole = H.length === P.n;
      let gap = '';
      if (N) {
        const s = new Set(N);
        const n = normal ? N.map(x => S.emb.indexOf(x)) : null;
        gap = normal
          ? typeTex(G.quotient(S, n, '', '')) || `\\text{order } ${H.length / N.length}`
          : `\\text{index } ${H.length / N.length}`;
      }
      const T = objects().find(x => x.g === P);
      return {
        tex: self && H.length === o.g.n ? nameTex(o.name) : whole && T ? nameTex(T.name) : nameSub(P, H),
        small: whole && !self ? nameSub(P, H) : genTex(P, H),
        on: self ? H.length === o.g.n : whole,
        gap,
        fixed: H.length === 1,
        make: () =>
          whole && T
            ? T
            : objects().find(
                x => x.g && x.g.parent === P && x.g.n === H.length && H.every(h => x.g.emb.includes(h))
              ) || groupObject(S, T)
      };
    });

  // a composition series
  function composition(g) {
    const L = [G.all(g)];
    while (L[L.length - 1].length > 1) {
      const H = L[L.length - 1];
      const S = H.length === g.n ? g : G.sub(g, H);
      const N = G.normalSubgroups(S)
        .filter(N => N.length < H.length)
        .sort((a, b) => b.length - a.length)[0];
      L.push((S === g ? N : N.map(i => S.emb[i])).sort((a, b) => a - b));
    }
    return L;
  }

  // the upper central series
  function upperCentral(g) {
    const L = [[0]];
    for (;;) {
      const Z = new Set(L[0]);
      const N = G.all(g).filter(x => g.gens.every(y => Z.has(g.mul(g.conj(x, y), g.inv[y]))));
      if (N.length === L[0].length) return L;
      L.unshift(N);
    }
  }

  // a chain from the whole group to 1 that passes through this subgroup
  function through(o) {
    const P = o.g.parent;
    const all = G.subgroups(P);
    const inn = (A, B) => A.length < B.length && A.every(x => B.includes(x));
    const L = [[...o.g.emb].sort((a, b) => a - b)];
    for (;;) {
      const U = all.filter(H => inn(L[0], H)).sort((a, b) => a.length - b.length)[0];
      if (!U) break;
      L.unshift(U);
    }
    for (;;) {
      const D = all.filter(H => inn(H, L[L.length - 1])).sort((a, b) => b.length - a.length)[0];
      if (!D) break;
      L.push(D);
    }
    return steps(o, L, false, P, true);
  }

  KINDS.group = {
    label: 'Group',
    names: 'GHKNPQ',
    top: [
      'Order',
      'Isomorphism type',
      'Index',
      'Normal',
      'Abelian',
      'Cyclic',
      'Nilpotent',
      'Solvable',
      'Simple',
      'Center',
      'Derived subgroup',
      'Abelianization',
      'Composition factors',
      'Normalizer',
      'Quotient',
      'Conjugacy classes',
      'Automorphism group'
    ],
    auto: [
      'Order',
      'Isomorphism type',
      'Index',
      'Normal',
      'Abelian',
      'Cyclic',
      'Nilpotent',
      'Solvable',
      'Simple',
      'Center',
      'Derived subgroup'
    ],
    chains: [
      { label: 'Composition', run: o => steps(o, composition(o.g)) },
      { label: 'Derived', run: o => steps(o, G.derivedSeries(o.g)) },
      { label: 'Lower central', run: o => steps(o, G.lowerCentral(o.g)) },
      { label: 'Upper central', run: o => steps(o, upperCentral(o.g)) },
      { label: 'Through it', when: o => isSub(o) && o.g.parent.n <= 200, run: o => through(o) }
    ],
    tex: o => o.desc || groupTex(o.g),
    detail: o => (o.g.gens.length ? `\\text{generated by } ${list(o.g.gens.map(x => o.g.label(x)))}` : ''),
    ways: [
      {
        label: 'Generators and relations',
        fields: [
          text('g', 'Generators, one letter each', 'r, s'),
          area('r', 'Relations', 'r^4, s^2\nsrs = r^-1')
        ],
        make: f => {
          const g = f.g.split(/[,\s]+/).filter(Boolean);
          if (g.some(x => !/^[A-Za-z]$/.test(x))) throw new Bad('Each generator is one letter.');
          return make(
            G.presentation(g, f.r),
            `\\langle ${g.join(', ')} \\mid ${relTex(
              G.splitTop(f.r)
                .map(s => s.trim())
                .filter(Boolean)
                .join(',\\ ')
            )} \\rangle`
          );
        }
      },
      {
        label: 'Dihedral',
        fields: [num('n', 'Order (even)', '8')],
        make: f => make(G.dihedral(whole(f.n, 2, G.MAX, 'The order')))
      },
      {
        label: 'Symmetric',
        fields: [num('n', 'S on n letters, n at most 7', '4')],
        make: f => make(G.symmetric(whole(f.n, 1, 7, 'n')))
      },
      {
        label: 'Alternating',
        fields: [num('n', 'A on n letters, n at most 7', '4')],
        make: f => make(G.alternating(whole(f.n, 1, 7, 'n')))
      },
      {
        label: 'Cyclic',
        fields: [num('n', 'Order', '12')],
        make: f => make(G.cyclic(whole(f.n, 1, G.MAX, 'The order')))
      },
      {
        label: 'Abelian',
        fields: [text('d', 'ℤ/n₁ × ℤ/n₂ × …', '2, 6')],
        make: f =>
          make(
            G.abelian(
              f.d
                .split(/[,\s]+/)
                .filter(Boolean)
                .map(x => whole(x, 1, G.MAX, 'Each order'))
            )
          )
      },
      { label: 'Quaternion', fields: [], make: () => make(G.quaternion()) },
      {
        label: 'Matrices',
        fields: [
          choice('t', 'Group', [
            ['GL', 'GL₂(𝔽ₚ), invertible 2 × 2 matrices'],
            ['SL', 'SL₂(𝔽ₚ), determinant 1']
          ]),
          num('p', 'p = 2, 3, 5 or 7', '3')
        ],
        make: f => make(G[f.t + '2'](whole(f.p, 2, 7, 'p')))
      },
      {
        label: 'Units mod n',
        fields: [num('n', 'n', '24')],
        make: f => make(G.units(whole(f.n, 1, 3000, 'n')))
      },
      {
        label: 'Permutations',
        fields: [area('p', 'Generators, one per line', '(1 2 3 4 5)\n(1 2)(3 4)')],
        make: f => {
          const s = f.p.split(/\n|,(?=\s*\()/).filter(x => x.trim());
          if (!s.length) throw new Bad('Enter at least one permutation.');
          const p = s.map(x => G.readCycles(x));
          return make(G.fromPerms(p), `\\langle ${list(p.map(G.cycleTex))} \\rangle`);
        }
      },
      {
        label: 'Semidirect product',
        fields: [
          num('n', 'n, for ℤ/n = ⟨a⟩', '7'),
          num('m', 'm, for ℤ/m = ⟨b⟩', '3'),
          num('k', 'k, with bab⁻¹ = aᵏ', '2')
        ],
        make: f => {
          const n = whole(f.n, 1, 2000, 'n');
          const m = whole(f.m, 1, 2000, 'm');
          const k = whole(f.k, 0, 2000, 'k');
          const g = G.semidirect(n, m, k);
          return make(g, `\\langle a, b \\mid a^{${n}}, b^{${m}}, bab^{-1} = a^{${k}} \\rangle`);
        }
      },
      {
        label: 'Product G × H',
        fields: [object('G', 'G', 'group'), object('H', 'H', 'group')],
        make: f => make(G.product(f.G.g, f.H.g), `${f.G.name} \\times ${f.H.name}`)
      }
    ],
    groups: [
      {
        title: 'Structure',
        ops: [
          { label: 'Order', run: o => texAnswer(o.g.n), say: 'The number of elements of \\($\\).' },
          {
            label: 'Isomorphism type',
            run: o => {
              const n = G.identify(o.g);
              return n.tex
                ? texAnswer((n.exact ? '' : '\\text{a semidirect product } ') + n.tex)
                : { t: 'text', v: 'We have no short name for this group.' };
            },
            say: '\\(C_n\\) is cyclic of order \\(n\\), \\(D_{2n}\\) is dihedral of order \\(2n\\), and \\(N \\rtimes H\\) is a semidirect product, which also depends on how \\(H\\) acts on \\(N\\).'
          },
          ...['abelian', 'cyclic', 'nilpotent', 'solvable', 'simple'].map((n, i) => ({
            label: `Is it ${n}?`,
            run: o => boolAnswer(props(o.g)[i][1]),
            why: (yes, q, o) => (props(o.g)[i][2] ? `\\(${props(o.g)[i][2]}\\)` : '')
          })),
          {
            label: 'Center',
            run: o => subAns(o, G.center(o.g)),
            say: 'The elements that commute with every element of \\($\\).'
          },
          {
            label: 'Derived subgroup',
            run: o => subAns(o, G.derived(o.g)),
            say: 'Generated by all commutators \\(aba^{-1}b^{-1}\\). It is the smallest normal subgroup with an abelian quotient.'
          },
          {
            label: 'Abelianization',
            run: o => ans(G.quotient(o.g, G.derived(o.g), '', "$'")),
            say: "\\($/$'\\), where \\($'\\) is the derived subgroup.",
            quo: true
          }
        ]
      },
      {
        title: 'All elements',
        ops: [
          {
            label: 'List with orders',
            when: small(120),
            run: o => {
              const m = new Map();
              G.all(o.g).forEach(i => m.set(o.g.ord[i], [...(m.get(o.g.ord[i]) || []), o.g.label(i)]));
              return {
                t: 'rows',
                head: ['order', 'how many', 'elements'],
                rows: [...m].sort((a, b) => a[0] - b[0]).map(([k, v]) => [k, v.length, v])
              };
            },
            say: 'The order of \\(g\\) is the smallest \\(n \\geq 1\\) with \\(g^n = 1\\).'
          },
          {
            label: 'Conjugacy classes',
            run: o => {
              const c = G.classes(o.g);
              if (c.length > 80) throw new Bad(`There are ${c.length} classes, too many to list.`);
              return {
                t: 'rows',
                head: ['element', 'size of its class', 'order', 'order of its centralizer'],
                rows: c.map(x => [o.g.label(x[0]), x.length, o.g.ord[x[0]], o.g.n / x.length])
              };
            },
            say: 'The class of \\(x\\) is its orbit \\(\\{gxg^{-1}\\}\\) when \\($\\) acts on itself by conjugation. The stabilizer of \\(x\\) is its centralizer, so size times order of the centralizer is \\(|$|\\).'
          },
          {
            label: 'Multiplication table',
            when: small(16),
            run: o => ({
              t: 'rows',
              head: ['', ...G.all(o.g).map(i => o.g.label(i))],
              rows: G.all(o.g).map(i => [o.g.label(i), ...G.all(o.g).map(j => o.g.label(o.g.mul(i, j)))]),
              table: true
            }),
            say: 'Row \\(a\\), column \\(b\\) is \\(ab\\).'
          },
          {
            label: 'Orbits',
            when: acts,
            run: o => ({ t: 'tex', v: list(G.orbits(o.g).map(x => `\\{${x.join(',')}\\}`)) }),
            say: 'The orbits of \\($\\) on the points it permutes.'
          }
        ]
      },
      {
        title: 'Subgroups',
        ops: [
          {
            label: 'All subgroups',
            run: o => {
              const c = G.subgroupClasses(o.g);
              if (c.length > 150)
                throw new Bad(`There are ${c.length} classes of subgroups, too many to list.`);
              const L = c.map(x => G.sub(o.g, x.H));
              return {
                t: 'rows',
                head: ['subgroup', 'type', 'order', 'conjugates'],
                rows: L.map((h, i) => [
                  `\\langle ${list(G.smallGensOf(o.g, c[i].H).map(x => o.g.label(x)))} \\rangle`.replace(
                    '\\langle  \\rangle',
                    '1'
                  ),
                  typeTex(h) || '?',
                  h.n,
                  c[i].size
                ]),
                keep: L
              };
            },
            say: 'One subgroup from each conjugacy class. It is normal exactly when it has \\(1\\) conjugate, itself.'
          },
          {
            label: 'Normal subgroups',
            run: o => {
              const L = G.normalSubgroups(o.g);
              if (L.length > 150) throw new Bad(`There are ${L.length} normal subgroups, too many to list.`);
              const S = L.map(H => G.sub(o.g, H));
              return {
                t: 'rows',
                head: ['subgroup', 'type', 'order', 'index'],
                rows: S.map((h, i) => [
                  `\\langle ${list(G.smallGensOf(o.g, L[i]).map(x => o.g.label(x)))} \\rangle`.replace(
                    '\\langle  \\rangle',
                    '1'
                  ),
                  typeTex(h) || '?',
                  h.n,
                  o.g.n / h.n
                ]),
                keep: S
              };
            },
            say: 'The subgroups \\(N\\) with \\(gNg^{-1} = N\\) for all \\(g \\in $\\).'
          },
          {
            label: 'Composition factors',
            run: o => {
              const L = G.compositionFactors(o.g);
              return { t: 'tex', v: L.length ? list(L) : '\\text{none}' };
            },
            say: 'The simple quotients \\(N_{i+1}/N_i\\) in a chain \\(1 = N_0 \\lhd N_1 \\lhd \\cdots \\lhd N_r = $\\), from the top down. They do not depend on the chain.'
          },
          {
            label: 'Derived series',
            run: o => ({ t: 'groups', l: G.derivedSeries(o.g).map(H => G.sub(o.g, H)) }),
            say: 'Each group is the derived subgroup of the one before it.'
          }
        ]
      },
      {
        title: 'Sylow p-subgroups',
        num: '2',
        ops: [
          {
            label: 'Sylow',
            run: (o, { n }) => {
              if (!isPrimeNo(+n)) throw new Bad('p should be prime.');
              const H = G.sylow(o.g, +n);
              const k = o.g.n / G.normalizer(o.g, H).length;
              return subAns(o, H, `n_{${n}} = ${k}`);
            },
            tex: 'P \\in \\operatorname{Syl}_{@}($)',
            say: 'A subgroup whose order is the largest power of \\(@\\) dividing \\(|$|\\). The number of them is \\(n_{@}\\), the index of the normalizer of \\(P\\).'
          }
        ]
      },
      {
        title: 'Elements',
        input: el,
        ops: [
          {
            label: 'Subgroup generated',
            run: (o, { text: s }) => subAns(o, G.closure(o.g, s)),
            tex: '\\langle ~ \\rangle',
            say: 'The smallest subgroup of \\($\\) containing these elements.'
          },
          {
            label: 'Normal closure',
            run: (o, { text: s }) => subAns(o, G.normalClosure(o.g, s)),
            tex: '\\text{Normal closure of } ~',
            say: 'The smallest normal subgroup of \\($\\) containing these elements.'
          },
          {
            label: 'Centralizer',
            run: (o, { text: s }) => subAns(o, G.centralizer(o.g, s)),
            tex: 'C_{$}(~)',
            say: 'The elements of \\($\\) that commute with all of these.'
          },
          {
            label: 'Conjugacy class',
            run: (o, { text: s }) => {
              const c = G.classes(o.g).find(c => c.includes(s[0]));
              return {
                t: 'tex',
                v: c.length > 60 ? `\\text{${c.length} elements}` : `\\{${list(c.map(x => o.g.label(x)))}\\}`
              };
            },
            tex: '\\text{Class of } ~',
            say: 'All \\(gxg^{-1}\\) with \\(g \\in $\\), for the first element \\(x\\) entered.'
          },
          {
            label: 'Order',
            run: (o, { text: s }) => ({
              t: 'tex',
              v: list(s.map(x => `${o.g.label(x)}\\ (\\text{order } ${o.g.ord[x]})`))
            }),
            tex: '~',
            say: 'Each element in its standard form.'
          }
        ]
      },
      {
        title: 'Stabilizer of a point',
        num: '1',
        when: acts,
        ops: [
          {
            label: 'Stabilizer',
            run: (o, { n }) => {
              const d = o.g.perms[0].length;
              if (+n < 1 || +n > d) throw new Bad(`The points are 1 to ${d}.`);
              const H = G.all(o.g).filter(i => o.g.perms[i][n - 1] === n - 1);
              return subAns(o, H, `\\text{orbit of size } ${o.g.n / H.length}`);
            },
            tex: '$_{@}',
            say: 'The elements of \\($\\) that fix the point \\(@\\). Its order times the size of the orbit of \\(@\\) is \\(|$|\\).'
          }
        ]
      },
      {
        title: 'In the larger group',
        when: isSub,
        ops: [
          {
            label: 'Index',
            run: o => texAnswer(o.g.parent.n / o.g.n),
            say: 'The number of cosets of \\($\\).'
          },
          {
            label: 'Is it normal?',
            why: (yes, q, o) => {
              const P = o.g.parent;
              if (yes) return '';
              for (const g of P.gens)
                for (const h of o.g.emb) {
                  const c = P.conj(g, h);
                  if (!o.g.emb.includes(c))
                    return `\\(g = ${P.label(g)},\\ h = ${P.label(h)},\\ ghg^{-1} = ${P.label(c)} \\notin $\\)`;
                }
            },
            run: o => boolAnswer(G.isNormal(o.g.parent, o.g.emb)),
            say: 'It is normal when \\(g$g^{-1} = $\\) for every \\(g\\) in the larger group.'
          },
          {
            label: 'Normalizer',
            run: o => inParent(o, G.normalizer(o.g.parent, o.g.emb)),
            say: 'The elements \\(g\\) of the larger group with \\(g$g^{-1} = $\\).'
          },
          {
            label: 'Left cosets',
            when: o => o.g.parent.n <= 120,
            run: o => {
              const P = o.g.parent;
              const seen = new Set();
              const L = [];
              for (let g = 0; g < P.n; g++)
                if (!seen.has(g)) {
                  const c = o.g.emb.map(h => P.mul(g, h));
                  c.forEach(x => seen.add(x));
                  L.push([(g ? P.label(g) : '') + '$', c.map(x => P.label(x))]);
                }
              return { t: 'rows', head: ['coset', 'elements'], rows: L, fill: true };
            },
            say: 'The sets \\(g$ = \\{gh : h \\in $\\}\\).'
          },
          {
            label: 'Quotient',
            when: need(o => isSub(o) && G.isNormal(o.g.parent, o.g.emb), 'This needs a normal subgroup.'),
            run: o => ans(G.quotient(o.g.parent, o.g.emb, '', '$')),
            say: 'The group of cosets of \\($\\), which needs \\($\\) to be normal.',
            quo: true
          }
        ]
      },
      {
        title: 'subgroup',
        other: { kinds: ['group'], match: samePar },
        when: o => isSub(o) && objects().some(x => x !== o && x.kind === 'group' && samePar(x, o)),
        ops: [
          {
            label: 'Intersection',
            quick: true,
            run: (o, { other: h }) => {
              const s = new Set(h.g.emb);
              return inParent(
                o,
                o.g.emb.filter(x => s.has(x))
              );
            },
            tex: '$ \\cap #',
            say: 'The elements in both.'
          },
          {
            label: 'Join',
            quick: true,
            run: (o, { other: h }) => inParent(o, G.closure(o.g.parent, [...o.g.emb, ...h.g.emb])),
            tex: '\\langle $, # \\rangle',
            say: 'The smallest subgroup containing both.'
          },
          {
            label: 'Product set',
            run: (o, { other: h }) => {
              const s = new Set(h.g.emb);
              const m = o.g.emb.filter(x => s.has(x)).length;
              const k = (o.g.n * h.g.n) / m;
              const j = G.closure(o.g.parent, [...o.g.emb, ...h.g.emb]).length;
              return {
                t: 'text',
                v: `It has ${k} elements${j === k ? ', and it is a subgroup.' : ', and it is not a subgroup.'}`
              };
            },
            tex: '$#',
            say: 'All products \\(hk\\) with \\(h \\in $\\) and \\(k \\in #\\). It has \\(|$|\\,|#| / |$ \\cap #|\\) elements.'
          }
        ]
      },
      {
        title: 'group',
        other: { kinds: ['group'], self: true },
        ops: [
          {
            label: 'Is it isomorphic?',
            why: (yes, q, o, { other: h }) => {
              const a = o.g;
              const b = h.g;
              if (yes) {
                const g = G.smallGensOf(a, G.all(a));
                const f = G.homs(a, b, { iso: true, first: true })[0];
                return f && g.length
                  ? `\\(${list(g.map(x => `${a.label(x)} \\mapsto ${b.label(f[x])}`))}\\)`
                  : '';
              }
              if (a.n !== b.n) return `orders \\(${a.n},\\ ${b.n}\\)`;
              const c = (x, k) => x.ord.filter(y => y === k).length;
              for (let k = 2; k <= a.n; k++)
                if (c(a, k) !== c(b, k))
                  return `elements of order \\(${k}\\): \\(${c(a, k)},\\ ${c(b, k)}\\)`;
              const z = [G.center(a).length, G.center(b).length];
              const m = [G.classes(a).length, G.classes(b).length];
              if (z[0] !== z[1]) return `centers of order \\(${z[0]},\\ ${z[1]}\\)`;
              if (m[0] !== m[1]) return `conjugacy classes: \\(${m[0]},\\ ${m[1]}\\)`;
              return 'no isomorphism among all choices of images';
            },
            run: (o, { other: h }) => boolAnswer(G.isomorphic(o.g, h.g)),
            tex: '$ \\cong #\\,?',
            say: 'There is a bijective homomorphism \\($ \\to #\\).'
          },
          {
            label: 'Direct product',
            run: (o, { other: h }) => ans(G.product(o.g, h.g)),
            tex: '$ \\times #',
            say: 'Pairs \\((g, h)\\), multiplied one entry at a time.'
          },
          {
            label: 'Count homomorphisms',
            run: (o, { other: h }) => texAnswer(G.homs(o.g, h.g).length),
            tex: '|\\operatorname{Hom}($, #)|',
            say: 'The number of group homomorphisms \\($ \\to #\\).'
          }
        ]
      },
      {
        title: 'Symmetries',
        ops: [
          {
            label: 'Automorphism group',
            run: o => ans(G.automorphisms(o.g)),
            tex: '\\operatorname{Aut}($)',
            say: 'The isomorphisms \\($ \\to $\\), under composition.'
          }
        ]
      },
      {
        title: 'Make a new object',
        ops: [{ label: 'New homomorphism from it', open: { kind: 'hom', field: 'G' } }]
      }
    ]
  };

  const homTex = o => `${o.G.name} \\to ${o.H.name}`;
  KINDS.hom = {
    label: 'Group homomorphism',
    names: 'fghpqu',
    top: ['Injective', 'Surjective', 'Kernel', 'Image'],
    auto: ['Injective', 'Surjective', 'Kernel', 'Image'],
    map: o => {
      const f = nameTex(o.name);
      const K = G.sub(
        o.G.g,
        G.all(o.G.g).filter(x => o.map[x] === 0)
      );
      const I = G.sub(
        o.H.g,
        [...new Set(o.map)].sort((a, b) => a - b)
      );
      const T = objects();
      const go = (g, W) => () =>
        showObject(
          T.find(
            x => x.g && x.g.parent === g.parent && x.g.n === g.n && g.emb.every(h => x.g.emb.includes(h))
          ) || groupObject(g, W)
        );
      return {
        A: { tex: nameTex(o.G.name), small: typeTex(o.G.g), go: () => showObject(o.G) },
        B: { tex: nameTex(o.H.name), small: typeTex(o.H.g), go: () => showObject(o.H) },
        K: {
          tex: K.n === 1 ? '1' : `\\ker ${f}`,
          small: K.n === 1 ? '' : typeTex(K),
          go: K.n === 1 ? null : go(K, o.G)
        },
        I: { tex: `\\operatorname{im} ${f}`, small: typeTex(I), go: go(I, o.H) },
        coker: `\\text{index } ${o.H.g.n / I.n}`
      };
    },
    sep: ':',
    tex: homTex,
    ways: [
      {
        label: 'Images of generators',
        fields: [
          object('G', 'From', 'group'),
          object('H', 'To', 'group'),
          text(
            'im',
            f =>
              f.G
                ? `Images of ${f.G.g.gens.map(x => f.G.g.plain(x)).join(', ')}`
                : 'Images of the generators',
            '',
            f => (f.H ? 'elements like ' + f.H.g.plain(f.H.g.gens[0] || 0) : '')
          )
        ],
        make: f => {
          const im = G.elements(f.H.g, f.im);
          if (im.length !== f.G.g.gens.length)
            throw new Bad(
              `Enter ${plural(f.G.g.gens.length, 'image')}, one for each generator, separated by commas.`
            );
          const m = G.extend(f.G.g, f.H.g, f.G.g.gens, im);
          if (!m)
            throw new Bad('No homomorphism has these images. Some relation between the generators fails.');
          return {
            data: { t: 'hom' },
            G: f.G,
            H: f.H,
            map: m,
            uses: [f.G, f.H],
            desc2: f.G.g.gens.map((x, i) => `${f.G.g.label(x)} \\mapsto ${f.H.g.label(im[i])}`).join(',\\ ')
          };
        }
      }
    ],
    detail: o => o.desc2,
    groups: [
      {
        title: 'Compute',
        ops: [
          {
            label: 'Kernel',
            run: o =>
              ans(
                G.sub(
                  o.G.g,
                  G.all(o.G.g).filter(x => o.map[x] === 0)
                )
              ),
            tex: '\\ker $',
            say: 'The elements sent to \\(1\\). It is a normal subgroup.'
          },
          {
            label: 'Image',
            run: o =>
              ans(
                G.sub(
                  o.H.g,
                  [...new Set(o.map)].sort((a, b) => a - b)
                )
              ),
            tex: '\\operatorname{im} $',
            say: 'All values of \\($\\). It is isomorphic to the group we start from modulo the kernel.'
          },
          {
            label: 'Is it injective?',
            why: (yes, q, o) => {
              if (yes) return '';
              const x = o.map.indexOf(0, 1);
              return `\\(${o.G.g.label(x)} \\mapsto 1\\)`;
            },
            run: o => boolAnswer(new Set(o.map).size === o.G.g.n),
            say: '\\($\\) is injective exactly when its kernel is \\(1\\).'
          },
          {
            label: 'Is it surjective?',
            why: (yes, q, o) => {
              const s = new Set(o.map);
              return yes
                ? ''
                : `\\(${o.H.g.label(G.all(o.H.g).find(x => !s.has(x)))} \\notin \\operatorname{im} $\\)`;
            },
            run: o => boolAnswer(new Set(o.map).size === o.H.g.n),
            say: 'Every element is a value of \\($\\).'
          }
        ]
      },
      {
        title: 'subgroup of the source',
        other: { kinds: ['group'], match: (x, o) => x.g.parent === o.G.g },
        ops: [
          {
            label: 'Its image',
            quick: true,
            run: (o, { other: h }) =>
              ans(
                G.sub(
                  o.H.g,
                  [...new Set(h.g.emb.map(x => o.map[x]))].sort((a, b) => a - b)
                )
              ),
            tex: '$(#)',
            say: 'All values of \\($\\) on \\(#\\).'
          }
        ]
      },
      {
        title: 'subgroup of the target',
        other: { kinds: ['group'], match: (x, o) => x.g.parent === o.H.g },
        ops: [
          {
            label: 'Its preimage',
            quick: true,
            run: (o, { other: h }) => {
              const s = new Set(h.g.emb);
              return ans(
                G.sub(
                  o.G.g,
                  G.all(o.G.g).filter(x => s.has(o.map[x]))
                )
              );
            },
            tex: '$^{-1}(#)',
            say: 'The elements sent into \\(#\\). The preimage of a normal subgroup is normal.'
          }
        ]
      },
      {
        title: 'homomorphism out of the target',
        other: { kinds: ['hom'], match: (x, o) => x.G === o.H },
        ops: [
          {
            label: 'Composite',
            tex: '# \\circ $',
            make: (o, add, ask, { other: h }) => {
              const m = o.map.map(x => h.map[x]);
              return add('hom', {
                data: { t: 'hom' },
                G: o.G,
                H: h.H,
                map: m,
                uses: [o.G, h.H],
                from: `${nameTex(h.name)} \\circ ${nameTex(o.name)}`,
                desc2: o.G.g.gens.map(x => `${o.G.g.label(x)} \\mapsto ${h.H.g.label(m[x])}`).join(',\\ ')
              });
            }
          }
        ]
      },
      {
        title: 'Values',
        input: input(
          o => 'like ' + o.G.g.plain(o.G.g.gens[0] || 0),
          (o, s) => G.elements(o.G.g, s)
        ),
        ops: [
          {
            label: 'Evaluate',
            run: (o, { text: s }) => ({
              t: 'tex',
              v: list(s.map(x => `${o.G.g.label(x)} \\mapsto ${o.H.g.label(o.map[x])}`))
            }),
            tex: '$(~)',
            say: 'The images of these elements.'
          }
        ]
      }
    ]
  };
  const way = l => KINDS.group.ways.find(w => w.label === l);
  AREAS.push({ label: 'Groups', kinds: ['group', 'hom'] });
  EXAMPLES.push(
    {
      label: 'Subgroups of S₄',
      make: async (add, run) => {
        const g = add('group', way('Symmetric').make({ n: '4' }));
        run(g, 'Normal subgroups');
      }
    },
    {
      label: 'Quotient of D₈ by its center',
      make: (add, run) => {
        const g = add('group', way('Dihedral').make({ n: '8' }));
        const z = add('group', { data: { t: 'group', g: 0 }, g: G.sub(g.g, G.center(g.g)), uses: [g] }, 'Z');
        z.data.g = z.g;
        run(z, 'Left cosets');
        run(z, 'Quotient');
      }
    }
  );
  window.groupTex = groupTex;
  window.groupAnswer = make;
  window.groupType = typeTex;
})();
