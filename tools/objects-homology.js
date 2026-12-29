// Maps of complexes and mapping cones, localization of modules, local cohomology and the cohomology of O(d).
(() => {
  const el = (...a) => Calc.el(...a);
  const math = t => Calc.math(t);

  const data = async (ask, c) => {
    const a = await ask(c);
    if (a.error) throw new Bad(a.error);
    return a.data;
  };
  const der = (add, kind, uses, f, more = {}) => {
    const x = add(kind, { ...f(), uses, ...more });
    x.remake = async () => ({ ...f(), uses });
    return x;
  };
  const alg = need(o => overField(o), 'This needs a ring over a field.');
  const plainPoly = need(o => isPoly(o), 'This needs a polynomial ring over a field.');
  const shownTex = f => Calc.shownTex(f);

  // ---------- maps of complexes ----------
  const cmap = (C, D, def, more = {}) => ({ def, ring: C.ring, src: C, tgt: D, uses: [C, D], ...more });
  const Cplx = l => object('C', l, 'complex');
  const arrowT = (o, a, b) => `${a} \\to ${b}`;
  const res = (M, add, more = {}) =>
    objects().find(x => x.kind === 'complex' && x.resOf === M && !x.error) ||
    der(add, 'complex', [M], () => ({ def: resolution(M, M.v), ring: M.ring, resOf: M }), {
      from: `\\text{resolution of } ${nameOf(M)}`,
      ...more
    });

  // the map of free resolutions that a module map gives
  const lift = (o, add) => {
    const F = res(o.src, add);
    const G = res(o.tgt, add, { below: F });
    return der(
      add,
      'chainmap',
      [o, F, G],
      () => cmap(F, G, `chainMapOf(${resolution(o, o.v)}, ${F.v}, ${G.v})`),
      { from: `\\text{lift of } ${nameOf(o)}` }
    );
  };

  // multiplication by f on a complex. The source is shifted so that the map has degree 0
  const multBy = (C, f, add) => {
    const g = `(${elementOf(C.ring, f)})`;
    const gr = `(isHomogeneous ${C.v} and isHomogeneous ${g})`;
    const T = add('complex', {
      def: `(use ${C.ring.v}; if ${gr} then ${C.v} ** (ring ${C.v})^{-degree ${g}} else ${C.v})`,
      ring: C.ring,
      uses: [C],
      above: C,
      from: `${nameOf(C)} \\text{, shifted by } \\deg(${shownTex(f)})`
    });
    return add('chainmap', {
      ...cmap(
        T,
        C,
        `(use ${C.ring.v}; map(${C.v}, ${T.v}, i -> map((${C.v})_i, (${T.v})_i, ${g} * id_((${C.v})_i))))`
      ),
      from: `\\text{multiplication by } ${shownTex(f)}`
    });
  };
  KINDS.chainmap = {
    label: 'Map of complexes',
    names: 'fghuv',
    sep: ':',
    top: [
      'Matrices',
      'Mapping cone',
      'Maps on homology',
      'Quasi-isomorphism',
      'Null-homotopic',
      'Long exact sequence of the cone'
    ],
    auto: ['Quasi-isomorphism'],
    tex: o => arrowT(o, nameOf(o.src), nameOf(o.tgt)),
    detail: o =>
      o.data && o.data.maps.length < 5 && o.data.maps.every(m => m.r * m.c < 13)
        ? o.data.maps
            .map((m, i) => (m.r && m.c ? `f_{${o.data.lo + i}} = ${matTex(m)}` : ''))
            .filter(Boolean)
            .join(',\\ ')
        : '',
    ways: [
      {
        label: 'Lift of a module map',
        fields: [object('f', 'Module map', 'modmap')],
        make: v => {
          const f = v.f;
          const F = res(f.src, Calc.add);
          const G = res(f.tgt, Calc.add);
          return cmap(F, G, `chainMapOf(${resolution(f, f.v)}, ${F.v}, ${G.v})`, { uses: [f, F, G] });
        }
      },
      {
        label: 'Matrices',
        fields: [
          Cplx('From'),
          object('D', 'To', 'complex'),
          area('m', 'A matrix for each degree, separated by empty lines', '1')
        ],
        make: v => {
          if (v.C.ring !== v.D.ring) throw new Bad('The two complexes should be over the same ring.');
          const L = v.m
            .trim()
            .split(/\n\s*\n/)
            .map(t => matrixIn(v.C.ring, t));
          return cmap(v.C, v.D, `${use(v.C.ring)}chainMapFrom(${v.C.v}, ${v.D.v}, {${L.join(', ')}})`);
        }
      },
      { label: 'Identity', fields: [Cplx('Of')], make: v => cmap(v.C, v.C, `id_(${v.C.v})`) }
    ],
    groups: [
      {
        title: 'Compute',
        ops: [
          {
            label: 'Matrices',
            code: '((lo, hi) := concentration source $; apply(toList(lo..hi), i -> matrix ($)_i))',
            show: 'liftmap',
            say: ''
          },
          {
            label: 'Mapping cone',
            code: 'cone $',
            tex: '\\operatorname{cone}($)',
            say: 'In degree \\(i\\) it is \\(C_{i-1} \\oplus D_i\\) with \\(\\partial(c, d) = (-\\partial c, $(c) + \\partial d)\\), for \\($ : C \\to D\\).'
          },
          {
            label: 'Mapping cylinder',
            code: 'cylinder $',
            tex: '\\operatorname{cyl}($)',
            say: 'It is homotopy equivalent to the target, and the source is a subcomplex of it.'
          },
          {
            label: 'Maps on homology',
            code: '((lo, hi) := concentration source $; apply(toList(lo..hi), i -> (i, matrix prune HH_i $)))',
            show: 'hommaps',
            say: 'On the generators of the pruned homology modules.'
          },
          { label: 'Kernel', code: 'prune kernel $', tex: '\\ker $', say: '' },
          { label: 'Cokernel', code: 'prune coker $', tex: '\\operatorname{coker} $', say: '' }
        ]
      },
      {
        title: 'Properties',
        ops: [
          {
            label: 'Quasi-isomorphism?',
            code: '(K := cone $; (lo, hi) := concentration K; all(toList(lo..hi), i -> HH_i K == 0))',
            why: async (y, q) => {
              if (y) return '';
              const [L] = await q(
                '{demark(", ", apply(select(toList((concentration cone $)#0 .. (concentration cone $)#1), i -> prune HH_i cone $ != 0), toString))}'
              );
              return `\\(H_i(\\operatorname{cone}) \\neq 0 \\text{ for } i = ${String(L).replace(/\\,/g, ' ')}\\)`;
            },
            say: 'It gives isomorphisms on homology. This is the same as the cone being exact.'
          },
          {
            label: 'Null-homotopic?',
            code: 'isNullHomotopic $',
            say: 'There are maps \\(h_i : C_i \\to D_{i+1}\\) with \\($ = \\partial h + h \\partial\\).'
          },
          { label: 'injective?', code: 'prune kernel $ == 0', say: '' },
          { label: 'surjective?', code: 'prune coker $ == 0', say: '' }
        ]
      },
      {
        title: 'Exact sequences',
        ops: [
          {
            label: 'Long exact sequence of the cone',
            code: 'coneSequence $',
            show: 'conesequence',
            tex: '\\cdots \\to H_i(C) \\to H_i(D) \\to H_i(\\operatorname{cone}) \\to H_{i-1}(C) \\to \\cdots',
            say: 'The connecting map of the cone is the map that \\($\\) gives on homology.'
          },
          {
            label: 'Maps to and from the cone',
            make: (o, add) => {
              const K = der(add, 'complex', [o], () => ({ def: `cone ${o.v}`, ring: o.ring }), {
                from: `\\operatorname{cone}(${nameOf(o)})`,
                below: o.tgt
              });
              const T = der(add, 'complex', [o], () => ({ def: `(source ${o.v})[-1]`, ring: o.ring }), {
                from: `${nameOf(o.src)}[-1]`,
                below: K
              });
              der(add, 'chainmap', [o.tgt, K, T], () =>
                cmap(o.tgt, K, `chainMapOf(canonicalMap(cone ${o.v}, target ${o.v}), ${o.tgt.v}, ${K.v})`)
              );
              return der(add, 'chainmap', [o.tgt, K, T], () =>
                cmap(K, T, `chainMapOf(canonicalMap((source ${o.v})[-1], cone ${o.v}), ${K.v}, ${T.v})`)
              );
            }
          }
        ]
      },
      {
        title: 'map out of the target',
        other: { kinds: ['chainmap'], match: (x, o) => x.src === o.tgt },
        ops: [
          {
            label: 'Composite',
            tex: '# \\circ $',
            make: (o, add, ask, { other: g }) =>
              der(add, 'chainmap', [o, g, o.src, g.tgt], () => cmap(o.src, g.tgt, `${g.v} * ${o.v}`), {
                from: `${nameOf(g)} \\circ ${nameOf(o)}`
              })
          }
        ]
      },
      {
        title: 'parallel map',
        other: { kinds: ['chainmap'], match: (x, o) => x.src === o.src && x.tgt === o.tgt },
        ops: [{ label: 'Homotopic?', tex: '$ \\simeq #\\,?', code: 'isNullHomotopic($ - #)', say: '' }]
      }
    ]
  };
  const matTex = m => Calc.matrixTex(m);
  const HL = L => Calc.el('div', { className: 'steps' }, ...L.map(t => Calc.el('div', {}, Calc.math(t))));
  const X = (window.DRAW = window.DRAW || {});
  X.hommaps = (d, o) => HL(d.l.map(x => `H_{${x.l[0].v}}: ${matTex(x.l[1])}`));
  X.conesequence = (d, o, r) => {
    const T = x => Calc.tex(x, o, r);
    const L = d.l.map(x => x.l);
    const K = `\\operatorname{cone}`;
    return el(
      'div',
      {},
      el(
        'table',
        { className: 'rows' },
        el(
          'tr',
          {},
          el('th', {}, math('i')),
          el('th', {}, math(`H_i(${nameOf(o.src)})`)),
          el('th', {}, math(`H_i(${nameOf(o.tgt)})`)),
          el('th', {}, math(`H_i(${K})`))
        ),
        ...L.map(x =>
          el('tr', {}, ...x.map((y, i) => el('td', {}, math(i ? (i > 1 ? '\\to ' : '') + T(y) : y.v))))
        )
      )
    );
  };
  {
    // new options of complexes, module maps and ideals
    const g = KINDS.complex.groups;
    const k = g.findIndex(x => x.title === 'One homology module');
    g.splice(
      k + 1,
      0,
      {
        title: 'Shift',
        num: '1',
        ops: [
          {
            label: 'Shift',
            code: '$[-@]',
            tex: '$[-@]',
            say: 'The module in degree \\(i\\) is \\($_{i-n}\\) for \\(n = @\\), and the differential gets the sign \\((-1)^n\\).'
          }
        ]
      },
      {
        title: 'Multiplication by an element',
        input: input(
          o => 'like ' + ((o.ring.vars || [])[0] || '2'),
          (o, s) => {
            elementOf(o.ring, s);
            return s;
          }
        ),
        ops: [
          {
            label: 'Multiplication by an element',
            tex: '~ : $ \\to $',
            make: (o, add, ask, { text: f }) => multBy(o, f, add),
            say: ''
          }
        ]
      },
      {
        title: 'Make a new object',
        ops: [
          {
            label: 'Identity map',
            make: (o, add) =>
              der(add, 'chainmap', [o], () => cmap(o, o, `id_(${o.v})`), { from: '\\operatorname{id}' })
          }
        ]
      }
    );
    g.find(x => x.title === 'complex').ops.push({
      label: 'Hom complex',
      code: 'Hom($, #)',
      tex: '\\operatorname{Hom}($, #)',
      when: (o, x) => !x || x.ring === o.ring,
      say: ''
    });
    const M = KINDS.modmap.groups.find(x => x.title === 'Resolutions');
    M.ops[0] = { label: 'Map of free resolutions', when: alg, make: (o, add) => lift(o, add) };
  }
  KINDS.ideal.groups.splice(-1, 0, {
    title: 'One more generator',
    when: plainPoly,
    input: input(
      o => 'like ' + (o.ring.vars || ['x'])[0],
      (o, s) => {
        elementOf(o.ring, s);
        return s;
      }
    ),
    ops: [
      {
        label: 'Resolution as a mapping cone',
        tex: '%/($ + (~)) \\text{ as a cone}',
        make: (o, add, ask, { text: f }) => {
          const g = `(${elementOf(o.ring, f)})`;
          const R = o.ring;
          const sh = shownTex(f);
          const sum = `(use ${R.v}; comodule (${o.v} : ${g}) ** (if isHomogeneous ${o.v} and isHomogeneous ${g} then ${R.v}^{-degree ${g}} else ${R.v}^1))`;
          const A = add('module', {
            def: sum,
            ring: R,
            uses: [o],
            from: `${nameOf(R)}/(${nameOf(o)} : ${sh})`
          });
          const B = add('module', {
            def: `comodule ${o.v}`,
            ring: R,
            uses: [o],
            from: `${nameOf(R)}/${nameOf(o)}`
          });
          const F = res(A, add);
          const G = res(B, add);
          const h = add('chainmap', {
            ...cmap(
              F,
              G,
              `(use ${R.v}; chainMapOf(${resolution(o, `map(${B.v}, ${A.v}, matrix(${R.v}, {{${g}}}))`)}, ${F.v}, ${G.v}))`,
              { uses: [F, G, A, B] }
            ),
            from: `\\text{multiplication by } ${sh}`
          });
          return add('complex', {
            def: `cone ${h.v}`,
            ring: R,
            uses: [h],
            from: `\\operatorname{cone}(${nameOf(h)})`
          });
        },
        say: 'From the exact sequence \\(0 \\to R/($ : f) \\to R/$ \\to R/($ + (f)) \\to 0\\). The cone is a free resolution of the last module. It need not be minimal.'
      }
    ]
  });
  AREAS.find(a => a.label === 'Linear algebra and modules').kinds.push('chainmap');

  // ---------- localization ----------
  const fx = input(
    o => 'like ' + ((o.vars || (o.ring && o.ring.vars) || [])[0] || '2'),
    (o, s) => {
      elementOf(o.ring || o, s);
      return s;
    }
  );
  KINDS.ring.groups.splice(-2, 0, {
    title: 'Localization',
    when: o => !o.local && ['poly', 'quot'].includes(o.type),
    input: fx,
    ops: [
      {
        label: 'Invert an element',
        tex: '$[1/~]',
        make: (o, add, ask, { text: f }) => {
          const B = o.quot ? o.quot.ring : o;
          const t = ['t', 's', 'u', 'w', 'q'].find(
            x => !B.vars.some(v => v[0] === x) && !objects().some(y => y.name === x)
          );
          if (!t) throw new Bad('There is no free letter for the inverse.');
          const P = add('ring', polyRing([...B.vars, t], B.coef));
          const g = elementOf(P, f);
          const J = add('ideal', {
            def: `(use ${P.v}; ideal(${t} * (${g}) - 1)${o.quot ? ` + (map(${P.v}, ${B.v}, apply(numgens ${B.v}, i -> ${P.v}_i))) ${o.quot.v}` : ''})`,
            ring: P,
            uses: [o]
          });
          const S = add('ring', quotientRing(J));
          S.from = `${nameOf(o)}[1/(${shownTex(f)})],\\ ${t} = 1/(${shownTex(f)})`;
          return S;
        }
      }
    ]
  });
  const prime = { kinds: ['ideal'], match: (x, o) => isPoly(o) && x.ring === o.ring };
  const chk = 'if not isPrime # then error "this ideal is not prime"';
  KINDS.module.groups.push({
    title: 'prime ideal',
    other: prime,
    ops: [
      {
        label: 'Number of generators of the localization',
        tex: '\\mu($_{#})',
        pre: chk,
        code: 'rank($ ** ((ring $)/#))',
        say: 'By Nakayama’s lemma, the dimension of \\($_{#}/#$_{#}\\) over the residue field.'
      },
      {
        label: 'Localization free?',
        tex: '$_{#} \\text{ free}?',
        pre: chk,
        code: '(r := rank($ ** ((ring $)/#)); r == 0 or fittingIdeal(r-1, $) == 0)',
        say: 'With \\(r\\) the number of generators at the prime, it is free exactly when the Fitting ideal \\(\\operatorname{Fitt}_{r-1}($)\\) is \\(0\\).'
      },
      {
        label: 'Dimension of the localization',
        tex: '\\dim $_{#}',
        pre: chk,
        code: 'localDim(annihilator $, #)',
        say: ''
      },
      {
        label: 'Depth of the localization',
        tex: '\\operatorname{depth} $_{#}',
        pre: chk,
        code: 'localDepth($, #)',
        say: 'The smallest \\(i\\) with \\(\\operatorname{Ext}^i(%/#, $)_{#} \\neq 0\\).'
      },
      {
        label: 'Projective dimension of the localization',
        tex: '\\operatorname{pd} $_{#}',
        pre: chk,
        code: '(if isSubset(annihilator $, #) then codim # - localDepth($, #) else -infinity)',
        say: 'By the Auslander–Buchsbaum formula this is \\(\\operatorname{depth} %_{#} - \\operatorname{depth} $_{#}\\).'
      },
      {
        label: 'Length of the localization',
        tex: '\\ell($_{#})',
        pre: chk,
        code: 'localLength($, #)',
        say: ''
      }
    ]
  });

  // how often p divides n
  const facP = (n, p) => {
    let k = 0;
    while (n % p === 0n) {
      n /= p;
      k++;
    }
    return k;
  };
  KINDS.module.groups.push({
    title: 'Localization at a prime',
    num: '2',
    when: o => o.ring.type === 'Z',
    ops: [
      {
        label: 'Localization',
        tex: '$_{(@)}',
        run: async (o, { n, ask }) => {
          const p = +n;
          if (!isPrimeNo(p)) throw new Bad(`\\(${n}\\) is not prime.`);
          const L = (await data(ask, `invariantFactors ${o.v}`)).l.map(x => BigInt(x.v.replace(/\\,/g, '')));
          const z = L.filter(x => x === 0n).length;
          const t = L.filter(x => x !== 0n)
            .map(x => facP(x, BigInt(p)))
            .filter(k => k);
          return texAnswer(
            [z ? `\\mathbb{Z}_{(${p})}${z > 1 ? `^{${z}}` : ''}` : '', ...t.map(k => `\\mathbb{Z}/${p ** k}`)]
              .filter(Boolean)
              .join(' \\oplus ') || '0'
          );
        },
        say: 'We keep the \\(@\\)-power torsion, and all other primes become units.'
      },
      {
        label: 'Local cohomology at a prime number',
        tex: 'H^i_{(@)}($)',
        run: async (o, { n, ask }) => {
          const p = +n;
          if (!isPrimeNo(p)) throw new Bad(`\\(${n}\\) is not prime.`);
          const L = (await data(ask, `invariantFactors ${o.v}`)).l.map(x => BigInt(x.v.replace(/\\,/g, '')));
          const z = L.filter(x => x === 0n).length;
          const t = L.filter(x => x !== 0n)
            .map(x => facP(x, BigInt(p)))
            .filter(k => k);
          return {
            t: 'steps',
            l: [
              `H^0 = ${t.map(k => `\\mathbb{Z}/${p ** k}`).join(' \\oplus ') || '0'}`,
              `H^1 = ${z ? `(\\mathbb{Z}[1/${p}]/\\mathbb{Z})${z > 1 ? `^{${z}}` : ''}` : '0'}`
            ]
          };
        },
        say: 'From the complex \\(0 \\to $ \\to $[1/@] \\to 0\\).'
      }
    ]
  });

  // ---------- local cohomology ----------
  function lcTable(d, o) {
    // a row for each i with H^i not 0, a column for each degree
    const [[lo, hi], L] = [d.l[0].l.map(x => +x.v), d.l[1].l.map(x => x.l)];
    if (!L.length) return el('div', {}, math('0'));
    const W = range(hi - lo + 1).map(i => lo + i);
    const big = Math.max(1, ...L.flatMap(x => x[2].l.map(y => +y.v)));
    return el(
      'div',
      {},
      el(
        'table',
        { className: 'rows lc' },
        el(
          'tr',
          {},
          el('th', {}, math('d')),
          ...W.map(w => el('th', {}, math(String(w)))),
          el('th', {}, math('a_i'))
        ),
        ...L.map(x =>
          el(
            'tr',
            {},
            el('th', {}, math(`H^{${x[0].v}}_{\\mathfrak{m}}`)),
            ...x[2].l.map(y => {
              const c = el('td', {}, +y.v ? math(y.v) : '');
              if (+y.v) c.style.background = `rgba(18,149,163,${0.12 + 0.4 * Math.sqrt(+y.v / big)})`;
              return c;
            }),
            el('td', {}, math(x[1].v))
          )
        )
      ),
      ...L.map(x =>
        el(
          'div',
          {},
          math(
            `H^{${x[0].v}}_{\\mathfrak{m}} \\cong \\operatorname{Hom}_k(${Calc.tex(x[3], o, { op: {} }).split('\\quad \\text{with')[0]}, k)`
          )
        )
      )
    );
  }
  X.lctable = lcTable;
  X.odtable = (d, o) => {
    const W = range(9).map(i => i - 4);
    return el(
      'table',
      { className: 'rows lc' },
      el('tr', {}, el('th', {}, math('d')), ...W.map(w => el('th', {}, math(String(w))))),
      ...d.l
        .map((x, i) =>
          el(
            'tr',
            {},
            el('th', {}, math(`h^{${i}}`)),
            ...x.l.map(y => {
              const c = el('td', {}, math(y.v));
              if (+y.v) c.style.background = 'rgba(18,149,163,.18)';
              return c;
            })
          )
        )
        .reverse()
    );
  };
  const sayM =
    'The dimension of \\(H^i_{\\mathfrak{m}}\\) in each degree \\(d\\), where \\(\\mathfrak{m}\\) is generated by the variables. By graded local duality \\(H^i_{\\mathfrak{m}}(M)\\) is the graded dual of \\(\\operatorname{Ext}^{n-i}(M, R(-n))\\). The first nonzero one is at the depth and the last at the dimension, and \\(a_i\\) is the top degree.';

  // the option for local cohomology at the ideal of the variables
  const lcM = (tex, code) => ({
    label: 'Local cohomology at the variables',
    homog: true,
    when: plainPoly,
    tex,
    code,
    show: 'lctable',
    say: sayM
  });
  KINDS.module.groups.splice(
    KINDS.module.groups.findIndex(g => g.other),
    0,
    { title: 'Local cohomology', ops: [lcM('H^i_{\\mathfrak{m}}($)', 'localCohomologyDims $')] }
  );
  KINDS.module.groups.push({
    title: 'ideal',
    other: { kinds: ['ideal'], match: (x, o) => overField(o) && x.ring === o.ring },
    ops: [
      {
        label: 'Torsion submodule at the ideal',
        tex: '\\Gamma_{#}($) = H^0_{#}($)',
        inside: true,
        code: '(M := $; saturate(image map(M, (ring M)^0, 0), #))',
        say: 'The elements killed by a power of \\(#\\).'
      },
      {
        label: 'Grade on the module',
        tex: '\\operatorname{grade}(#, $)',
        code: '(M := $; if M == # * M then infinity else (i := 0; while Ext^i(comodule #, M) == 0 do i = i+1; i))',
        say: 'The smallest \\(i\\) with \\(H^i_{#}($) \\neq 0\\).'
      }
    ]
  });
  const cech = need(
    o => overField(o) && o.data && o.data.g.length < 6,
    'This needs at most five generators and a ring over a field.'
  );
  KINDS.ideal.groups.splice(-1, 0, {
    title: 'Local cohomology',
    ops: [
      {
        label: 'Nonzero local cohomology of the ring',
        when: plainPoly,
        tex: '\\{i : H^i_{$}(%) \\neq 0\\}',
        run: async (o, { ask }) => {
          const L = (await data(ask, `localCohomologySupport ${o.v}`)).l.map(x => x.v);
          return texAnswer(L.length ? `\\{${L.join(', ')}\\}` : '\\varnothing');
        },
        say: 'The smallest one is the grade of \\($\\) and the largest is its cohomological dimension. For a monomial ideal we use that \\(H^i_{I}(R) \\neq 0\\) exactly when \\(\\operatorname{Ext}^i(R/\\sqrt{I}, R) \\neq 0\\). It is never \\(0\\) at the height of a minimal prime. At \\(i = n\\), the number of variables, it is \\(0\\) unless the variety has an isolated point (Hartshorne and Lichtenbaum). For homogeneous ideals it is \\(0\\) at \\(i = n - 1\\) exactly when the projective variety is connected over the algebraic closure and has no isolated points.'
      },
      {
        label: 'Čech complex',
        when: cech,
        tex: 'C^{\\bullet}($; %)',
        run: o => {
          const g = o.data.g.filter(x => x !== '0');
          const n = g.length;
          const R = nameOf(o.ring);
          const T = range(n + 1).map(k => {
            const L = [];
            const go = (i, c) => {
              if (c.length === k) return L.push(c);
              for (let j = i; j < n; j++) go(j + 1, [...c, j]);
            };
            go(0, []);
            return L;
          });
          const nameF = i =>
            n < 4 && g[i].length < 9 ? (/[+-]/.test(g[i]) ? `(${g[i]})` : g[i]) : `f_{${i + 1}}`;
          return {
            t: 'steps',
            l: [
              ...(n < 4 && g.every(x => x.length < 9)
                ? []
                : [g.map((x, i) => `f_{${i + 1}} = ${x}`).join(',\\ ')]),
              ...T.map(
                (L, k) =>
                  `C^{${k}} = ${k ? L.map(c => `${R}_{${c.map(nameF).join('\\,')}}`).join(' \\oplus ') : R}`
              )
            ]
          };
        },
        say: 'Its cohomology is \\(H^i_{$}(%)\\).'
      }
    ]
  });
  KINDS.variety.groups.splice(-1, 0, {
    title: 'Sheaf cohomology',
    ops: [
      {
        label: 'Cohomology of O(d)',
        when: need(o => o.proj && isPoly(o), 'This needs a projective variety.'),
        tex: '\\dim H^i($, \\mathcal{O}(d))',
        code: 'sheafCohomologyDims(comodule $, -4, 4)',
        show: 'odtable',
        say: 'For \\(i \\ge 1\\) this is \\(H^{i+1}_{\\mathfrak{m}}\\) of the homogeneous coordinate ring in degree \\(d\\).'
      }
    ]
  });
  EXAMPLES.push(
    {
      label: 'Mapping cone',
      make: (add, run) => {
        const r = add('ring', auto.Qxyz.make());
        const c = add('complex', { def: `(use ${r.v}; koszulComplex matrix(${r.v}, {{x, y}}))`, ring: r });
        const f = multBy(c, 'z', add);
        run(f, 'Maps to and from the cone', {});
      }
    },
    {
      label: 'Local cohomology of two skew lines',
      make: (add, run) => {
        const r = add('ring', auto.Qxyzw.make());
        const i = add('ideal', KINDS.ideal.ways[0].make({ ring: r, gens: 'xz, xw, yz, yw' }));
        const m = add('module', { def: `comodule ${i.v}`, ring: r });
        run(i, 'Nonzero local cohomology of the ring', {});
        run(m, 'Local cohomology at the variables', {});
      }
    }
  );
})();
