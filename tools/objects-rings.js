// Rings, ideals, polynomials, fields and ring maps.
(() => {
  const R = o => o.ring || o;
  // ---------- ring ----------
  const zn = f => (o, x) => f(o.n, x);
  const res = (n, p) => {
    const L = [];
    for (let x = 0; x < n; x++) if (p(x)) L.push(x);
    return L;
  };
  const setOf = L => ({
    t: 'tex',
    v: L.length > 120 ? `\\text{${L.length} elements}` : `\\{${L.join(',\\ ')}\\}`
  });
  const isQuot = need(o => o.type === 'quot', 'This needs a quotient ring \\(R/I\\) over a field.');
  const isZn = o => o.type === 'Zn';
  const m2 = o => o.type !== 'Zn';
  const I = o => o.quot.v;
  KINDS.ring = {
    label: 'Ring',
    names: 'RSTABW',
    top: [
      'Dimension',
      'Domain',
      'Field',
      'Reduced',
      'Normal',
      'Zero divisors',
      'Nilradical',
      'Nonzerodivisor',
      'Minimal primes',
      'Cohen–Macaulay',
      'Gorenstein',
      'Hilbert series',
      'Units',
      'Nilpotents',
      'Idempotents',
      'Ideals',
      'Chinese remainder theorem',
      'Group of units'
    ],
    auto: ['Dimension', 'Domain', 'Reduced', 'Field', 'Units'],
    chains: [
      {
        label: 'Primes',
        when: o => overField(o) || o.type === 'Z',
        kind: 'ideal',
        code: o => `reverse primeChain ideal(0_${o.v})`,
        term: d => ({ tex: gensTex(d.g) })
      },
      {
        label: 'Ideals',
        when: isZn,
        run: o => {
          let d = 1;
          const L = [];
          const T = () => ({ tex: d === 1 ? nameTex(o.name) : `(${d % o.n})`, fixed: true });
          for (const [p, k] of Groups.primeFactors(o.n))
            for (let i = 0; i < k; i++) {
              L.push({ ...T(), gap: `\\mathbb{Z}/${p}` });
              d *= p;
            }
          return [...L, T()];
        }
      }
    ],
    tex: o =>
      o.type === 'Zn'
        ? `\\mathbb{Z}/${o.n}`
        : o.type === 'Z'
          ? '\\mathbb{Z}'
          : o.quot
            ? `${nameTex(o.quot.ring.name)}/${nameTex(o.quot.name)}`
            : `${o.coef.field ? nameTex(o.coef.field.name) : o.coef.tex}[${varsTex(o.vars)}]`,
    ways: [
      {
        label: 'Polynomial ring',
        fields: [
          text('vars', 'Variables', 'x, y, z', 'x, y, z or x1..x5'),
          COEF,
          choice('order', 'Monomial order', [
            ['GRevLex', 'graded reverse lexicographic'],
            ['Lex', 'lexicographic'],
            ['GLex', 'graded lexicographic']
          ])
        ],
        make: f => {
          const v = readVars(f.vars);
          if (f.coef.field)
            for (const x of v)
              if (f.coef.field.vars.includes(x.split('_')[0]))
                throw new Bad(`${x} is already the generator of ${f.coef.field.name}.`);
          return polyRing(v, f.coef, f.order);
        }
      },
      { label: 'Quotient R/I', fields: [object('I', 'Ideal', 'ideal')], make: f => quotientRing(f.I) },
      { label: 'Integers ℤ', fields: [], make: auto.Z.make },
      {
        label: 'ℤ/n',
        fields: [text('n', 'n', '12')],
        make: f => ({ data: { t: 'ring' }, type: 'Zn', n: whole(f.n, 1, 5000, 'n'), vars: [], coef: null })
      }
    ],
    groups: [
      {
        title: 'Compute',
        when: isZn,
        ops: [
          {
            label: 'Units',
            run: zn(n => setOf(res(n, x => Groups.gcd(x, n) === 1))),
            say: 'The elements with a multiplicative inverse. They are the classes of numbers prime to \\(n\\) in \\(\\mathbb{Z}/n\\).'
          },
          {
            label: 'Zero divisors',
            run: zn(n => setOf(res(n, x => x && Groups.gcd(x, n) > 1))),
            say: 'The nonzero \\(a\\) with \\(ab = 0\\) for some \\(b \\neq 0\\).'
          },
          {
            label: 'Nilpotents',
            run: zn(n => {
              const r = Groups.primeFactors(n).reduce((a, p) => a * p[0], 1);
              return setOf(res(n, x => x % r === 0));
            }),
            say: 'The \\(a\\) with \\(a^k = 0\\) for some \\(k\\).'
          },
          {
            label: 'Idempotents',
            run: zn(n => setOf(res(n, x => (x * x) % n === x))),
            say: 'The \\(e\\) with \\(e^2 = e\\).'
          },
          {
            label: 'Ideals',
            run: zn(n => ({
              t: 'tex',
              v: res(n + 1, d => d && n % d === 0)
                .map(d => `(${d % n})`)
                .join(',\\ ')
            })),
            say: 'One ideal \\((d)\\) for each divisor \\(d\\) of \\(n\\), with \\((n) = (0)\\).'
          },
          {
            label: 'Chinese remainder theorem',
            run: zn(n => ({
              t: 'tex',
              v:
                Groups.primeFactors(n)
                  .map(([p, k]) => `\\mathbb{Z}/${p ** k}`)
                  .join(' \\times ') || '0'
            })),
            say: 'A product of rings \\(\\mathbb{Z}/p^k\\) isomorphic to \\($\\).'
          },
          {
            label: 'Is it a field?',
            why: (yes, q, o) => {
              if (yes) return `\\(${o.n}\\) prime`;
              if (o.n === 1) return '\\(1 = 0\\)';
              const [p] = Groups.primeFactors(o.n)[0];
              return `\\(${p} \\cdot ${o.n / p} = 0\\)`;
            },
            run: zn(n => ({ t: 'bool', v: isPrimeNo(n) })),
            say: '\\(\\mathbb{Z}/n\\) is a field exactly when \\(n\\) is prime.'
          },
          {
            label: 'Group of units',
            when: o => o.n <= 3000,
            run: zn(n => ({ t: 'group', g: Groups.units(n) })),
            tex: '$^{\\times}',
            say: 'The units under multiplication.'
          }
        ]
      },
      {
        title: 'Compute',
        when: m2,
        ops: [
          {
            label: 'Dimension',
            when: need(o => o.type !== 'quotZ', 'Macaulay2 computes this for quotients over a field.'),
            why: async (d, q, o) =>
              overField(o) || o.type === 'Z' ? chainWhy(d, await q('primeChain ideal(0_$)')) : '',
            code: 'dim $',
            say: 'The largest \\(n\\) with a chain of primes \\(P_0 \\subsetneq P_1 \\subsetneq \\cdots \\subsetneq P_n\\) in \\($\\).'
          },
          {
            label: 'Hilbert series',
            when: overField,
            code: 'hilbertSeries($, Reduce => true)',
            homog: true,
            say: 'The sum of \\((\\dim $_d)\\,T^d\\) over all degrees \\(d\\), where \\($_d\\) is the vector space of elements of degree \\(d\\).'
          },
          {
            label: 'Nilradical',
            when: isQuot,
            code: 'radical ideal(0_$)',
            as: 'ideal',
            into: o => o,
            say: 'All nilpotent elements of \\($\\).'
          },
          {
            label: 'Zero divisors',
            when: isQuot,
            code: o => `associatedPrimes ${I(o)}`,
            as: 'ideal',
            into: o => o.quot.ring,
            say: o =>
              `An element is a zero divisor in \\($\\) exactly when it is in one of these primes, the associated primes of \\(${nameTex(o.quot.name)}\\).`
          },
          {
            label: 'Nonzerodivisor',
            when: isQuot,
            code: 'nonzerodivisor $',
            as: 'polynomial',
            into: o => o,
            say: 'An element without an inverse whose product with any nonzero element is not \\(0\\).'
          },
          {
            label: 'Minimal primes',
            when: isQuot,
            code: o => `minimalPrimes ${I(o)}`,
            as: 'ideal',
            into: o => o.quot.ring,
            say: o =>
              `The primes of \\(${nameTex(o.quot.ring.name)}\\) minimal over \\(${nameTex(o.quot.name)}\\). They correspond to the minimal primes of \\($\\).`
          }
        ]
      },
      {
        title: 'Properties',
        when: isQuot,
        ops: [
          {
            label: 'a domain?',
            why: async (yes, q, o) => (yes ? `\\(${nameTex(o.quot.name)}\\) prime` : domainWhy(q, I(o))),
            code: o => `isPrime ${I(o)}`,
            say: 'In a domain, a product of nonzero elements is nonzero.'
          },
          {
            label: 'a field?',
            why: async (yes, q, o) => {
              if (yes) return `\\(${nameTex(o.quot.name)}\\) prime, \\(\\dim = 0\\)`;
              const [p] = await q(`{toString isPrime ${I(o)}}`);
              if (p === 'false') return await domainWhy(q, I(o));
              const [f] = await q(`elementOfLargerIdeal ${I(o)}`);
              return f ? `\\(${f}\\) has no inverse` : '\\(\\dim > 0\\)';
            },
            code: o => `isPrime ${I(o)} and dim ${I(o)} == 0`,
            say: 'A quotient by \\(I\\) is a field exactly when \\(I\\) is maximal. Here that means prime of dimension \\(0\\).'
          },
          {
            label: 'reduced?',
            why: async (yes, q, o) => {
              if (yes) return `\\(${nameTex(o.quot.name)} = \\sqrt{${nameTex(o.quot.name)}}\\)`;
              const [f, n] = await q(`nilpotentElement ${I(o)}`);
              return `\\(${pow(f, n)} = 0,\\ ${f} \\neq 0\\)`;
            },
            code: o => `radical ${I(o)} == ${I(o)}`,
            say: 'A ring is reduced if \\(0\\) is its only nilpotent element.'
          },
          {
            label: 'normal?',
            why: async (yes, q, o) => {
              if (yes) return '';
              const [p] = await q(`{toString isPrime ${I(o)}}`);
              if (p === 'false') {
                const [r] = await q(`{toString(radical ${I(o)} == ${I(o)})}`);
                if (r === 'true') return '';
                const [f, n] = await q(`nilpotentElement ${I(o)}`);
                return `\\(${pow(f, n)} = 0,\\ ${f} \\neq 0\\)`;
              }
              const L = await q(
                'select(icFractions $, f -> denominator f != 1 and numerator f % ideal denominator f != 0)'
              );
              return L.length ? `\\(${L[0]}\\) integral over \\($\\), \\(\\notin $\\)` : '';
            },
            code: 'isNormal $',
            say: 'A domain is normal if it contains every element of its fraction field that is a root of a monic polynomial over it. Other rings are tested at their primes.'
          },
          {
            label: 'Cohen–Macaulay?',
            why: async (yes, q, o) => {
              const [a, b] = await q(`{pdim comodule ${I(o)}, codim ${I(o)}}`);
              return `\\(\\operatorname{pd} = ${a},\\ \\operatorname{codim} = ${b}\\)`;
            },
            homog: true,
            code: o => `pdim comodule ${I(o)} == codim ${I(o)}`,
            say: 'For a graded quotient of a polynomial ring, this means that the projective dimension equals the codimension.'
          },
          {
            label: 'Gorenstein?',
            why: async (yes, q, o) => {
              const [a, b, c] = await q(
                `(C -> {length C, codim ${I(o)}, numgens C_(length C)}) freeResolution comodule ${I(o)}`
              );
              return `\\(\\operatorname{pd} = ${a},\\ \\operatorname{codim} = ${b},\\ \\operatorname{rank} F_{${a}} = ${c}\\)`;
            },
            homog: true,
            code: o =>
              `pdim comodule ${I(o)} == codim ${I(o)} and numgens (freeResolution comodule ${I(o)})_(codim ${I(o)}) == 1`,
            say: 'For a graded quotient of a polynomial ring, this means Cohen–Macaulay with a last free module of rank \\(1\\) in the minimal resolution.'
          }
        ]
      },
      {
        title: 'Degree',
        num: '2',
        when: overField,
        ops: [
          {
            label: 'Basis',
            homog: true,
            code: o =>
              o.quot ? `flatten entries basis(@, comodule ${I(o)})` : 'flatten entries basis(@, $)',
            tex: '$_{@}',
            say: 'Monomials that form a basis of the part of \\($\\) in degree \\(@\\).'
          }
        ]
      },
      {
        title: 'Make a new object',
        when: m2,
        ops: [
          { label: 'New ideal', open: { kind: 'ideal', field: 'ring' } },
          {
            label: 'New polynomial',
            when: o => o.vars.length,
            need: 'This ring has no variables.',
            open: { kind: 'polynomial', field: 'ring' }
          },
          { label: 'New matrix', open: { kind: 'matrix', field: 'ring' } },
          { label: 'New module', open: { kind: 'module', field: 'ring', way: 1 } },
          {
            label: 'Its ideal',
            also: o => `\\(${nameTex(o.quot.name)}\\)`,
            when: isQuot,
            make: o => restored(o.quot)
          },
          {
            label: 'Affine variety',
            also: o => `\\(V(${nameTex(o.quot.name)})\\)`,
            when: o => isQuot(o) && isPoly(o.quot),
            make: (o, add) =>
              add('variety', { def: `ideal generators ${o.quot.v}`, ring: o.quot.ring, proj: false })
          },
          {
            label: o => (o.quot ? `As a module over ${o.quot.ring.name}` : 'As a module over R'),
            also: o => `\\(${nameTex(o.name)}\\) as a module`,
            when: isQuot,
            make: (o, add) => add('module', { def: `comodule ${o.quot.v}`, ring: o.quot.ring })
          },
          { label: 'New variety', when: isPoly, open: { kind: 'variety', field: 'ring' } },
          {
            label: 'New ring map from it',
            when: o => o.vars.length,
            need: 'This ring has no variables.',
            open: { kind: 'ringmap', field: 'R' }
          }
        ]
      }
    ]
  };
  // reasons used more than once. I is the ideal, and what names the element or product
  const ONE = I => `if ${I} == ideal(1_(ring ${I})) then {"1"} else `;
  const pairWhy = (f, g, inside) => {
    const p = f === g ? pow(f, 2) : times(f, g);
    return inside ? `\\(${p} \\in $,\\ ${f}${f === g ? '' : `,\\ ${g}`} \\notin $\\)` : `\\(${p} = 0\\)`;
  };

  // a sum of coefficients times generators
  const plusWhy = L =>
    L.map(
      ([c, g]) =>
        `${/^[-+]?[^+\-]*$/.test(c) ? c.replace(/^-/, '-') : `(${c})`} ${c === '1' ? '' : '\\cdot '}`.replace(
          /^1 $/,
          ''
        ) + `(${g})`
    )
      .join(' + ')
      .replace(/\+ -/g, '- ');
  const domainWhy = async (q, I) => {
    const [f, g] = await q(ONE(I) + `zeroDivisorPair ${I}`);
    return f === '1' ? '\\(1 = 0\\)' : pairWhy(f, g);
  };
  const chainWhy = (d, L) => (L.length === +d.v + 1 ? `\\(${L.join(' \\subsetneq ')}\\)` : '');
  Object.assign(window, { plusWhy });
  const pow = (f, n) => (/^[A-Za-z](_\{\d+\})?$/.test(f) ? `${f}^{${n}}` : `(${f})^{${n}}`);

  // a product in LaTeX, without needless parentheses
  const times = (f, g) => {
    if (/^[a-z](_\{\d+\})?$/i.test(f) && /^[a-z](_\{\d+\})?$/i.test(g) && g < f) [f, g] = [g, f];
    const w = s => (/^[^+\-]*$/.test(s.replace(/^-/, '')) ? s : `(${s})`);
    return (
      w(f) +
      (/^[A-Za-z(]/.test(w(g)) && (/\)$/.test(w(f)) || /^\(/.test(w(g)) || f.length + g.length < 3)
        ? ''
        : ' \\cdot ') +
      w(g)
    );
  };
  const varsTex = v => {
    const t = v.map(x => x.replace(/_(\d+)/, '_{$1}'));
    return (t.length > 8 ? [t[0], t[1], '\\dots', t[t.length - 1]] : t).join(', ');
  };
  const quotientRing = J => ({
    def: `${J.ring.v}/${J.v}`,
    type: /Z/.test(J.ring.type) ? 'quotZ' : 'quot',
    vars: J.ring.vars,
    coef: J.ring.coef,
    quot: J
  });
  Object.assign(window, { varsTex, quotientRing, times, pow });

  // ---------- ideal ----------
  const res5 = (o, M) => `freeResolution(${M}${R(o).quot ? ', LengthLimit => 5' : ''})`;
  window.resolution = res5;
  const F = 'where \\(F_0 \\leftarrow F_1 \\leftarrow \\cdots\\) is its free resolution';
  const order = o =>
    ({ GRevLex: 'graded reverse lexicographic', Lex: 'lexicographic', GLex: 'graded lexicographic' })[
      (/MonomialOrder => (\w+)/.exec(R(o).def) || [])[1] || 'GRevLex'
    ];
  KINDS.ideal = {
    label: 'Ideal',
    names: 'IJKLPQ',
    top: [
      'Generator',
      'Height',
      'Dimension',
      'Degree',
      'Prime',
      'Radical ideal',
      'Associated primes',
      'Free resolution',
      'Betti table',
      'Regularity',
      'Gröbner basis'
    ],
    auto: ['Generator', 'Height', 'Dimension', 'Prime', 'Radical ideal'],
    chains: [
      {
        label: 'Primes',
        when: o => overField(o) || o.ring.type === 'Z',
        kind: 'ideal',
        code: o => `reverse primeChain ${o.v}`,
        term: d => ({ tex: gensTex(d.g) })
      },
      {
        label: 'Powers',
        when: overField,
        kind: 'ideal',
        code: o => `{${o.v}, ${o.v}^2, ${o.v}^3, ${o.v}^4}`,
        term: (d, i, o) => ({ tex: nameTex(o.name) + (i ? `^{${i + 1}}` : ''), small: gensTex(d.g), on: !i })
      }
    ],
    ways: [
      {
        label: 'Generators',
        fields: [
          RING(),
          text('gens', 'Generators', '', f =>
            f.ring && f.ring.vars.length === 0
              ? '6, 10'
              : f.ring && !letters(f.ring).includes('y')
                ? 'like ' + (f.ring.vars[0] || 'x').replace('_', '') + '^2 - 1'
                : 'xy, yz, x^2 - 3z^2'
          )
        ],
        make: f => ({ def: `${use(f.ring)}ideal(${listIn(f.ring, f.gens).join(', ')})`, ring: f.ring })
      },
      {
        label: 'Minors of a matrix',
        fields: [
          object('A', 'Matrix', 'matrix', { ok: o => o.ring.kind === 'ring' }),
          text('n', 'Size', '2')
        ],
        make: f => ({ def: `minors(${whole(f.n, 1, 20, 'The size')}, ${f.A.v})`, ring: f.A.ring })
      },
      {
        label: 'Power of the variables',
        fields: [RING({ autos: [auto.Qxyz], ok: R => R.vars && R.vars.length }), text('n', 'Power', '2')],
        make: f => ({ def: `(ideal vars ${f.ring.v})^${whole(f.n, 1, 12, 'The power')}`, ring: f.ring })
      }
    ],
    groups: [
      {
        title: 'Primes and radicals',
        when: overField,
        ops: [
          {
            label: 'Associated primes',
            place: true,
            meet: true,
            code: 'inOrder associatedPrimes $',
            say: 'The primes of \\(%\\) that are the annihilator of an element of \\(%/$\\).'
          },
          {
            label: 'Minimal primes',
            place: true,
            meet: true,
            code: 'inOrder minimalPrimes $',
            say: 'The primes containing \\($\\) that contain no smaller such prime.'
          },
          {
            label: 'Primary decomposition',
            code: 'primaryDecomposition $',
            say: 'Primary ideals whose intersection is \\($\\). An ideal \\(Q \\neq %\\) is primary if \\(fg \\in Q\\) implies \\(f \\in Q\\) or \\(g^n \\in Q\\) for some \\(n\\).'
          },
          { label: 'Radical', code: 'radical $', say: 'All \\(f\\) with \\(f^n \\in $\\) for some \\(n\\).' }
        ]
      },
      {
        title: 'Factor',
        when: o => o.ring.type === 'Z',
        ops: [
          {
            label: 'Generator',
            code: 'ideal generators gb $',
            say: 'Every ideal of \\(\\mathbb{Z}\\) is generated by one element, the greatest common divisor of its elements.'
          },
          { label: 'Radical', code: 'radical $', say: 'All \\(f\\) with \\(f^n \\in $\\) for some \\(n\\).' },
          {
            label: 'Is it prime?',
            why: async (yes, q) => {
              const [n] = await q('{(generators gb $)_(0,0)}').catch(() => ['0']);
              if (yes) return n === '0' || !n ? '\\($ = (0)\\)' : `\\($ = (${n})\\)`;
              const m = Number(n.replace(/\\,/g, ''));
              if (m === 1) return '\\($ = (1)\\)';
              const [p] = Groups.primeFactors(m)[0];
              return `\\(${m} = ${p} \\cdot ${m / p}\\)`;
            },
            code: 'isPrime $',
            say: '\\($\\) is prime if \\(%/$\\) is a domain.'
          }
        ]
      },
      {
        title: 'Properties',
        when: overField,
        ops: [
          {
            label: 'prime?',
            why: async (yes, q) => {
              if (yes) return '';
              const [f, g] = await q(ONE('$') + 'zeroDivisorPair $');
              return f === '1' ? '\\($ = (1)\\)' : pairWhy(f, g, true);
            },
            code: 'isPrime $',
            say: '\\($\\) is prime if \\(%/$\\) is a domain.'
          },
          {
            label: 'maximal?',
            why: async (yes, q) => {
              if (yes) return '\\(\\dim %/$ = 0\\)';
              const [p] = await q('{toString isPrime $}');
              if (p === 'false') {
                const [f, g] = await q(ONE('$') + 'zeroDivisorPair $');
                return f === '1' ? '\\($ = (1)\\)' : pairWhy(f, g, true);
              }
              const [f] = await q('elementOfLargerIdeal $');
              return f ? `\\($ \\subsetneq $ + (${f}) \\neq %\\)` : '\\(\\dim %/$ > 0\\)';
            },
            code: 'isPrime $ and dim $ == 0',
            say: '\\($\\) is maximal if \\(%/$\\) is a field.'
          },
          {
            label: 'primary?',
            why: async (yes, q) => {
              if (yes) {
                const L = await q('associatedPrimes $');
                return `\\(\\sqrt{$} = ${L[0]}\\)`;
              }
              const [f, g] = await q(ONE('$') + 'notPrimaryPair $');
              return f === '1'
                ? '\\($ = (1)\\)'
                : `\\(${times(f, g)} \\in $,\\ ${f} \\notin $,\\ ${pow(g, 'n')} \\notin $\\)`;
            },
            code: 'isPrimary $',
            say: '\\($ \\neq %\\) is primary if \\(fg \\in $\\) implies \\(f \\in $\\) or \\(g^n \\in $\\) for some \\(n\\).'
          },
          {
            label: 'radical ideal?',
            why: async (yes, q) => {
              if (yes) return '';
              const [f, n] = await q('nilpotentElement $');
              return `\\(${pow(f, n)} \\in $,\\ ${f} \\notin $\\)`;
            },
            code: '$ == radical $',
            say: '\\($\\) is radical if \\(f^n \\in $\\) implies \\(f \\in $\\).'
          }
        ]
      },
      {
        title: 'Resolutions',
        when: overField,
        ops: [
          {
            label: 'Free resolution',
            code: o => res5(o, 'comodule $'),
            say: 'Free modules and maps \\(F_0 \\leftarrow F_1 \\leftarrow \\cdots\\) with \\(\\operatorname{coker} \\partial_1 = %/$\\) and \\(\\ker \\partial_i = \\operatorname{im} \\partial_{i+1}\\).'
          },
          {
            label: 'Betti table',
            code: o => 'betti ' + res5(o, 'comodule $'),
            homog: true,
            say: `The entry in row \\(j\\) and column \\(i\\) is the number of generators of \\(F_i\\) in degree \\(i+j\\) for \\(%/$\\), ${F}.`
          },
          {
            label: 'Projective dimension',
            when: isPoly,
            code: 'pdim comodule $',
            homog: true,
            say: 'The length of the minimal free resolution of \\(%/$\\).'
          },
          {
            label: 'Regularity',
            when: isPoly,
            code: 'regularity comodule $',
            homog: true,
            say: 'The number of the last row in the Betti table of \\(%/$\\).'
          }
        ]
      },
      {
        title: 'Invariants',
        when: overField,
        ops: [
          {
            label: 'Dimension',
            why: async (d, q) => chainWhy(d, await q('(L -> select(L, P -> isSubset($, P))) primeChain $')),
            code: 'dim $',
            say: 'The Krull dimension of \\(%/$\\).'
          },
          {
            label: 'Height',
            when: isPoly,
            code: 'codim $',
            say: 'The smallest height of a prime containing \\($\\), also called the codimension of \\($\\).'
          },
          {
            label: 'Regular sequence',
            code: 'maximalRegularSequence $',
            as: 'polynomial',
            say: 'A longest possible sequence \\(f_1, \\dots, f_r\\) in \\($\\) where each \\(f_i\\) is a nonzerodivisor on \\(%/(f_1, \\dots, f_{i-1})\\). All maximal ones in \\($\\) have the same length.'
          },
          {
            label: 'Grade',
            code: 'grade $',
            say: 'The length of a maximal regular sequence in \\($\\). It is at most the height of \\($\\), with equality when \\(%\\) is Cohen–Macaulay. We find it as the smallest \\(i\\) with \\(\\operatorname{Ext}^i(%/$, %) \\neq 0\\).'
          },
          {
            label: 'Degree',
            code: 'degree $',
            homog: true,
            say: 'The multiplicity of \\(%/$\\). When \\(%/$\\) has dimension \\(0\\), this is its dimension as a vector space.'
          }
        ]
      },
      {
        title: 'Generators',
        when: o => o.ring.type !== 'Z',
        ops: [
          {
            label: 'Gröbner basis',
            when: o => !o.ring.quot,
            need: 'This needs a polynomial ring, not a quotient.',
            code: 'ideal gens gb $',
            say: o =>
              `Generators of \\($\\) whose leading terms generate the ideal of all leading terms of \\($\\). The order is ${order(o)}.`
          },
          {
            label: 'Initial ideal',
            when: isPoly,
            code: 'ideal monomialIdeal leadTerm $',
            say: o => `The ideal of all leading terms of \\($\\). The order is ${order(o)}.`
          },
          {
            label: 'Trimmed generators',
            code: 'trim $',
            say: 'Generators of \\($\\) with the unneeded ones removed. When \\($\\) is homogeneous, no smaller number of generators is possible.'
          }
        ]
      },
      {
        title: 'An element',
        input: elementInput(
          o =>
            'like ' +
            (letters(o.ring).slice(-1)[0] || '4').replace('_', '') +
            (o.ring.vars.length ? '^2' : '')
        ),
        ops: [
          {
            label: 'Is it in the ideal?',
            why: async (yes, q) => {
              if (yes) {
                const L = await q('combination(~, $)');
                return L.length ? `\\(= ${plusWhy(L)}\\)` : '\\(= 0\\)';
              }
              const [r] = await q('{(~) % $}');
              return `\\(\\equiv ${r} \\bmod $\\)`;
            },
            code: '(~) % $ == 0',
            tex: '~ \\in $\\,?',
            say: 'We divide by a Gröbner basis of \\($\\). The element is in \\($\\) exactly when the remainder is \\(0\\).'
          },
          {
            label: 'Normal form',
            code: '(~) % $',
            as: 'polynomial',
            tex: '(~) \\bmod $',
            say: 'The standard form of the element in \\(%/$\\).'
          },
          {
            label: 'Coefficients on the generators',
            code: '(~) // generators $',
            tex: '~ = \\sum c_i g_i',
            say: 'The \\(c_i\\), where \\(g_i\\) are the generators of \\($\\) in the order shown. If the element is not in \\($\\), this gives it up to its remainder.'
          },
          {
            label: 'Colon',
            code: '$ : ideal(~)',
            tex: '$ : (~)',
            say: 'All \\(f\\) whose product with this element is in \\($\\).'
          }
        ]
      },
      {
        title: 'Eliminate the variables',
        when: o => isPoly(o) && o.ring.vars.length > 1,
        need: 'This needs a polynomial ring in at least two variables over a field.',
        input: input(
          o => 'like ' + o.ring.vars[0].replace('_', ''),
          (o, s) =>
            `{${readVars(s)
              .map(x => {
                if (!o.ring.vars.includes(x)) throw new Bad(`${x} is not a variable of ${o.ring.name}.`);
                return x;
              })
              .join(', ')}}`
        ),
        ops: [
          {
            label: 'Eliminate',
            code: 'eliminate(~, $)',
            tex: '\\text{Eliminate } ~',
            say: 'The elements of \\($\\) that do not involve these variables, as generators. Geometrically this is the closure of a projection.'
          }
        ]
      },
      {
        title: 'Powers',
        num: '2',
        ops: [
          {
            label: 'Power',
            code: '$^@',
            tex: '$^{@}',
            say: 'Generated by all products of \\(@\\) elements of \\($\\).'
          }
        ]
      },
      {
        title: 'ideal',
        other: { kinds: ['ideal'] },
        ops: [
          {
            label: 'Sum',
            quick: true,
            code: '$ + #',
            tex: '$ + #',
            say: 'All \\(f + g\\) with \\(f \\in $\\) and \\(g \\in #\\).'
          },
          {
            label: 'Intersection',
            quick: true,
            code: 'intersect($, #)',
            tex: '$ \\cap #',
            say: 'All \\(f\\) in both \\($\\) and \\(#\\).'
          },
          {
            label: 'Product',
            quick: true,
            code: '$ * #',
            tex: '$ #',
            say: 'Generated by all \\(fg\\) with \\(f \\in $\\) and \\(g \\in #\\).'
          },
          {
            label: 'Quotient',
            code: '$ : #',
            tex: '$ : #',
            say: 'All \\(f\\) with \\(f\\,# \\subseteq $\\).'
          },
          {
            label: 'Saturation',
            code: 'saturate($, #)',
            tex: '$ : #^{\\infty}',
            say: 'All \\(f\\) with \\(f\\,#^n \\subseteq $\\) for some \\(n\\).'
          },
          {
            label: 'Contained in it?',
            why: async (yes, q) => {
              if (yes) return '';
              const [f, r] = await q('notContained($, #)');
              return `\\(${f} \\in $,\\ \\notin #\\)`;
            },
            code: 'isSubset($, #)',
            tex: '$ \\subseteq #\\,?',
            say: 'Every element of \\($\\) is in \\(#\\).'
          },
          {
            label: 'Equal?',
            why: async (yes, q) => {
              if (yes) return '';
              const [w, f] = await q(
                'if isSubset($, #) then {"a"} | notContained(#, $) else {"b"} | notContained($, #)'
              );
              return w === 'a' ? `\\(${f} \\in #,\\ \\notin $\\)` : `\\(${f} \\in $,\\ \\notin #\\)`;
            },
            code: '$ == #',
            tex: '$ = #\\,?',
            say: 'The two ideals have the same elements.'
          }
        ]
      },
      {
        title: 'Make a new object',
        ops: [
          {
            label: 'Ring R/I',
            also: o => `\\(${nameTex(o.ring.name)}/${nameTex(o.name)}\\) as a ring`,
            when: o => o.ring.type !== 'Z',
            need: 'For \\(\\mathbb{Z}/n\\), make a new ring.',
            make: (o, add) => add('ring', quotientRing(o))
          },
          {
            label: 'Module R/I',
            also: o => `\\(${nameTex(o.ring.name)}/${nameTex(o.name)}\\) as a module`,
            make: (o, add) => add('module', { def: `comodule ${o.v}`, ring: o.ring })
          },
          {
            label: 'Affine variety',
            also: o => `\\(V(${nameTex(o.name)}) \\subseteq \\mathbb{A}^{${o.ring.vars.length}}\\)`,
            when: isPoly,
            make: (o, add) => add('variety', { def: `ideal generators ${o.v}`, ring: o.ring, proj: false })
          },
          {
            label: 'Projective variety',
            also: o => `\\(V(${nameTex(o.name)}) \\subseteq \\mathbb{P}^{${o.ring.vars.length - 1}}\\)`,
            homog: true,
            when: isPoly,
            make: async (o, add, ask) => {
              const a = await ask(`isHomogeneous ${o.v}`);
              if (!a.data || !a.data.v)
                throw new Bad('This needs generators whose terms all have the same degree.');
              return add('variety', { def: `ideal generators ${o.v}`, ring: o.ring, proj: true });
            }
          },
          {
            label: 'Taylor complex',
            when: isPoly,
            make: (o, add) => add('complex', { def: `taylorComplex ${o.v}`, ring: o.ring })
          }
        ]
      }
    ]
  };

  // ---------- polynomial ----------
  const coefs = async (ask, code) => {
    const r = await ask(`demark(",", ${code})`);
    if (r.error) throw new Bad(r.error);
    return r.data.v;
  };
  const coefList = 'apply(1 + first degree $, i -> toString coefficient((ring $)_0^i, $))';
  const isQ = need(
    o => oneVar(o) && o.ring.coef.type === 'Q',
    'This needs one variable and coefficients in \\(\\mathbb{Q}\\).'
  );
  const fieldy = need(
    o => oneVar(o) && o.ring.coef.type !== 'Z',
    'This needs one variable and coefficients in a field.'
  );
  const factorsQ = async (o, ask) => {
    const r = await ask(
      `demark(";", apply(select(toList factor ${o.v}, q -> first degree q#0 > 0), q -> demark(",", apply(1 + first degree q#0, i -> toString coefficient((ring ${o.v})_0^i, q#0)))))`
    );
    if (r.error) throw new Bad(r.error);
    return r.data.v ? r.data.v.split(';').map(s => s.split(',').map(Galois.read)) : [];
  };

  // a group answer
  const toGroup = g => {
    const p = g.sym
      ? Groups.symmetric(g.sym)
      : g.alt
        ? Groups.alternating(g.alt)
        : Groups.fromPerms(g.gens.length ? g.gens.map(x => Groups.readCycles(x)) : [[0]]);
    return p;
  };

  // the Galois group of a polynomial from its factors
  async function galois(o, ask) {
    try {
      const g = Galois.group(await factorsQ(o, ask));
      if (g.sym > 7 || g.alt > 7) return { t: 'tex', v: g.tex };
      return { t: 'group', g: toGroup(g) };
    } catch (e) {
      throw e instanceof Bad ? e : new Bad(e.message);
    }
  }
  window.decimal = (x, y) => {
    const r = v => (Math.abs(v) < 5e-9 ? 0 : +v.toFixed(5));
    const a = r(x);
    const b = r(y);
    return b === 0
      ? String(a)
      : `${a || ''}${b < 0 ? '-' : a ? '+' : ''}${Math.abs(b) === 1 ? '' : Math.abs(b)}i`;
  };
  window.galoisOf = galois;
  KINDS.polynomial = {
    label: 'Polynomial',
    names: 'fghpqu',
    top: [
      'Factor',
      'Irreducible',
      'Rational roots',
      'Roots',
      'Complex roots',
      'Discriminant',
      'Galois group',
      'Leading term',
      'Homogeneous'
    ],
    auto: ['Factor', 'Irreducible'],
    tex: o => (o.data ? o.data.v : '\\cdots'),
    ways: [
      {
        label: 'In a ring',
        fields: [
          RING({ autos: [auto.Qx, auto.Qxyz], ok: R => R.vars && R.vars.length > 0 }),
          text('f', 'Polynomial', '', f =>
            f.ring && letters(f.ring).includes('y') ? 'like x^2y - y^3' : 'like x^4 - 2'
          )
        ],
        make: f => ({ def: `${use(f.ring)}${elementOf(f.ring, f.f)}`, ring: f.ring })
      }
    ],
    groups: [
      {
        title: 'Compute',
        ops: [
          {
            label: 'Factor',
            when: o => isPoly(o) || o.ring.type === 'polyZ',
            code: 'factor $',
            say: 'Irreducible polynomials whose product is \\($\\).'
          },
          {
            label: 'Is it irreducible?',
            why: async (yes, q, o) => {
              if (!yes) {
                const [f] = await q('{factor $}');
                return `\\(${f}\\)`;
              }
              if (!isQ(o)) return '';
              const [s] = await q(`{demark(",", ${coefList})}`);
              return Galois.irreducibleBecause(s.split(',').map(Galois.read)) || '';
            },
            when: isPoly,
            code: '(L -> #L == 1 and L#0#1 == 1) select(toList factor $, q -> first degree q#0 > 0)',
            say: '\\($\\) is irreducible if it is not a unit and not a product of two non-units.'
          },
          {
            label: o => (o.ring.coef && o.ring.coef.type === 'Q' ? 'Rational roots' : 'Roots'),
            when: fieldy,
            code: 'apply(select(toList factor $, q -> first degree q#0 == 1), q -> -coefficient(1_(ring $), q#0) / leadCoefficient q#0)',
            say: o =>
              `The roots of \\($\\) in \\(${o.ring.coef.field ? nameTex(o.ring.coef.field.name) : o.ring.coef.tex}\\).`
          },
          {
            label: 'Complex roots',
            when: isQ,
            run: async (o, { ask }) => {
              const c = (await coefs(ask, coefList.replace(/\$/g, o.v))).split(',').map(s => {
                const [n, d] = Galois.read(s);
                return Number(n) / Number(d);
              });
              if (c.length < 2) throw new Bad('A constant has no roots.');
              const f = decimal;
              return {
                t: 'values',
                v: Galois.complexRoots(c)
                  .sort(byAngle)
                  .map((z, i) => `r_{${i + 1}} = ${f(...z)}`)
              };
            },
            say: 'Decimal approximations of the roots of \\($\\) in \\(\\mathbb{C}\\), repeated roots listed more than once.'
          },
          {
            label: 'Discriminant',
            when: fieldy,
            code: 'polynomialDiscriminant $',
            say: '\\(a^{2n-2} \\prod_{i<j} (r_i - r_j)^2\\), where \\(n\\) is the degree, \\(a\\) the leading coefficient and \\(r_1, \\dots, r_n\\) the roots. It is \\(0\\) exactly when \\($\\) has a repeated root.'
          },
          {
            label: 'Leading term',
            code: 'leadTerm $',
            as: 'polynomial',
            say: o => `The order is ${order(o)}.`
          },
          {
            label: 'Is it homogeneous?',
            why: async (yes, q) => {
              const L = await q('(L -> {first L, last L}) sort(terms $, f -> first degree f)').catch(
                () => []
              );
              const D = await q('(L -> {min L, max L}) apply(terms $, f -> first degree f)');
              return yes ? `degree \\(${D[0]}\\)` : `degrees \\(${D[0]}\\) and \\(${D[1]}\\)`;
            },
            when: o => o.ring.vars.length > 1,
            code: 'isHomogeneous $',
            say: 'All its terms have the same degree.'
          }
        ]
      },
      {
        title: 'Galois theory',
        when: isQ,
        ops: [
          {
            label: 'Galois group',
            run: (o, { ask }) => galois(o, ask),
            tex: '\\operatorname{Gal}($)',
            say: 'The automorphisms of the splitting field of \\($\\) over \\(\\mathbb{Q}\\), as permutations of the roots. Up to degree \\(4\\) we use the discriminant and the cubic resolvent. From degree \\(5\\) on we factor mod \\(p\\) and answer when that proves the group.'
          }
        ]
      },
      {
        title: 'Factor mod p',
        num: '5',
        when: isQ,
        ops: [
          {
            label: 'Factor',
            code: '(h -> factor((map(polynomialRing(ZZ/@), ring h, {(polynomialRing(ZZ/@))_0})) h)) $',
            pre: o => `if not isPrime(@) then error "p should be prime"`,
            tex: '$ \\bmod @',
            say: 'The factorization of \\($\\) with coefficients in \\(\\mathbb{Z}/@\\). If the leading coefficient and the discriminant are not \\(0\\) mod \\(@\\), the degrees are the cycle type of an element of the Galois group.'
          }
        ]
      },
      {
        title: 'Derivative in',
        when: o => o.ring.vars.length > 1 && isPoly(o),
        input: input(
          o => 'like ' + o.ring.vars[0].replace('_', ''),
          (o, s) => {
            const v = readVars(s);
            if (v.length !== 1 || !o.ring.vars.includes(v[0])) throw new Bad('Enter one variable.');
            return v[0];
          }
        ),
        ops: [
          {
            label: 'Differentiate',
            code: 'diff(~, $)',
            as: 'polynomial',
            tex: '\\partial $ / \\partial ~',
            say: 'The partial derivative.'
          }
        ]
      },
      {
        title: 'Derivative',
        when: fieldy,
        ops: [
          {
            label: 'Differentiate',
            code: 'diff((ring $)_0, $)',
            as: 'polynomial',
            tex: "$'",
            say: 'The derivative of \\($\\).'
          }
        ]
      },
      {
        title: 'polynomial',
        other: { kinds: ['polynomial'] },
        ops: [
          { label: 'Sum', code: '$ + #', as: 'polynomial', tex: '$ + #', say: '' },
          { label: 'Product', code: '$ * #', as: 'polynomial', tex: '$ #', say: '' },
          {
            label: 'GCD',
            when: isPoly,
            code: o => (fieldy(o) ? 'euclideanGCD($, #)' : 'gcd($, #)'),
            as: 'polynomial',
            tex: '\\gcd($, #)',
            say: 'A polynomial of largest degree dividing both, unique up to a constant factor.'
          },
          {
            label: 'Quotient',
            when: fieldy,
            code: '$ // #',
            as: 'polynomial',
            tex: '$ \\div #',
            say: 'The \\(q\\) with \\($ = q\\,# + r\\), where \\(r = 0\\) or \\(r\\) has smaller degree than \\(#\\).'
          },
          {
            label: 'Remainder',
            when: fieldy,
            code: '$ % #',
            as: 'polynomial',
            tex: '$ \\bmod #',
            say: 'The \\(r\\) with \\($ = q\\,# + r\\), where \\(r = 0\\) or \\(r\\) has smaller degree than \\(#\\).'
          },
          {
            label: 'Resultant',
            when: fieldy,
            code: 'polynomialResultant($, #)',
            tex: '\\operatorname{Res}($, #)',
            say: 'It is \\(0\\) exactly when \\($\\) and \\(#\\) have a common root in some larger field.'
          }
        ]
      },
      {
        title: 'Make a new object',
        ops: [
          {
            label: 'Ideal it generates',
            also: o => `\\((${nameTex(o.name)})\\)`,
            make: o => oneIdeal(o.ring, `ideal ${o.v}`)
          },
          {
            label: 'Field ℚ[a]/(f)',
            when: isQ,
            make: async (o, add, ask) =>
              add(
                'field',
                numberField(
                  (await coefs(ask, coefList.replace(/\$/g, o.v)))
                    .split(',')
                    .map((c, i) => `(${c})*a^${i}`)
                    .join('+'),
                  'a'
                )
              )
          },
          {
            label: 'Companion matrix',
            when: isQ,
            make: (o, add) => add('matrix', { def: `companionMatrix ${o.v}`, ring: add.auto(auto.Q) })
          },
          {
            label: 'Hypersurface',
            also: o => `\\(V(${nameTex(o.name)})\\)`,
            when: isPoly,
            make: (o, add) => add('variety', { def: `ideal ${o.v}`, ring: o.ring, proj: false })
          }
        ]
      }
    ]
  };

  // ---------- field ----------
  // q names the plain quotient ring (letter q in place of o), where we compute with elements
  const numberField = (f, a) => ({
    def: `toField o@q`,
    pre: `o@q = QQ[symbol ${a}]/ideal(${f}); if not isPrime ideal o@q then error "the polynomial is reducible over QQ, so the quotient is not a field"`,
    type: 'field',
    number: true,
    vars: [a],
    coef: QQ,
    put: 'putField o@q',
    shown: `toField(QQ[${a}]/ideal(${f}))`,
    script: [`o@q = QQ[${a}]/ideal(${f})`, 'o@ = toField o@q']
  });
  window.numberField = numberField;
  const inField = input(
    o => 'like ' + o.vars[0] + ' + 1',
    (o, s) => {
      const e = poly(s, o.vars);
      return /[A-Za-z]/.test(e) ? e : `(${e})_${o.v}q`;
    }
  );
  const finite = o => o.q;
  const ext = o => o.vars.length > 0;
  KINDS.field = {
    label: 'Field',
    names: 'KFLEMk',
    top: ['Degree', 'Galois', 'Multiplicative group', 'Subfields', 'Galois group'],
    auto: ['Degree', 'Galois', 'Multiplicative group', 'Subfields', 'Galois group'],
    chains: [
      {
        label: 'Subfields',
        when: o => o.q && o.n > 1,
        run: o => {
          const L = [];
          let n = o.n;
          for (const [p, k] of Groups.primeFactors(o.n))
            for (let i = 0; i < k; i++) {
              L.push({ tex: `\\mathbb{F}_{${o.p ** n}}`, fixed: true, gap: `\\text{degree } ${p}` });
              n /= p;
            }
          return [...L, { tex: `\\mathbb{F}_{${o.p}}`, fixed: true }];
        }
      }
    ],
    tex: o =>
      o.self
        ? o.self.tex
        : o.q
          ? `\\mathbb{F}_{${o.q}}` + (o.data && o.data.m ? `\\ \\text{with } ${o.data.m} = 0` : '')
          : o.data && o.data.m
            ? `\\mathbb{Q}[${o.vars[0]}]/(${o.data.m})`
            : `\\mathbb{Q}[${o.vars[0]}]/(\\cdots)`,
    short: o => (o.self ? o.self.tex : o.q ? `\\mathbb{F}_{${o.q}}` : KINDS.field.tex(o)),
    ways: [
      {
        label: 'ℚ[a]/(f)',
        fields: [text('f', 'f, an irreducible polynomial in a', 'a^2 - 2'), text('a', 'Generator', 'a')],
        make: f => {
          const a = readVars(f.a);
          if (a.length > 1 || a[0].includes('_')) throw new Bad('Use one letter for the generator.');
          const e = poly(f.f, a);
          if (!e.includes(a[0])) throw new Bad(`f should involve ${a[0]}.`);
          return numberField(e, a[0]);
        }
      },
      {
        label: 'Finite field',
        fields: [
          text('p', 'p, a prime', '3'),
          text('n', 'n, for pⁿ elements', '2'),
          text('a', 'Generator', 'a')
        ],
        make: f => {
          const p = primeField(f.p).p;
          const n = whole(f.n, 1, 12, 'n');
          const q = p ** n;
          if (n === 1)
            return { def: `ZZ/${p}`, type: 'field', vars: [], coef: null, self: primeField(p), q: p, p, n };
          if (q > 10000) throw new Bad('At most 10000 elements.');
          const a = readVars(f.a);
          if (a.length > 1 || a[0].includes('_')) throw new Bad('Use one letter for the generator.');
          return {
            def: `GF(${q}, Variable => symbol ${a[0]})`,
            post: 'o@q = ambient o@',
            put: 'putField o@q',
            script: [`o@ = GF(${q}, Variable => symbol ${a[0]})`, 'o@q = ambient o@'],
            type: 'field',
            q,
            p,
            n,
            vars: a,
            coef: primeField(p)
          };
        }
      },
      { label: 'Rational numbers ℚ', fields: [], make: auto.Q.make }
    ],
    groups: [
      {
        title: 'Compute',
        when: finite,
        ops: [
          {
            label: 'Multiplicative group',
            when: o => o.q - 1 <= 5040,
            run: o => ({ t: 'group', g: Groups.cyclic(o.q - 1) }),
            tex: '$^{\\times}',
            say: 'The nonzero elements under multiplication. For a finite field this group is always cyclic.'
          },
          {
            label: 'Subfields',
            run: o => ({
              t: 'tex',
              v: res(o.n + 1, d => d && o.n % d === 0)
                .map(d => `\\mathbb{F}_{${o.p ** d}}`)
                .join(',\\ ')
            }),
            say: o => `One subfield with \\(${o.p}^d\\) elements for each divisor \\(d\\) of \\(${o.n}\\).`
          },
          {
            label: 'Galois group',
            run: o => ({ t: 'group', g: Groups.cyclic(o.n) }),
            tex: o => `\\operatorname{Gal}($/\\mathbb{F}_{${o.p}})`,
            say: o => `Generated by the Frobenius map \\(x \\mapsto x^{${o.p}}\\).`
          }
        ]
      },
      {
        title: 'Compute',
        when: o => o.number,
        ops: [
          {
            label: 'Degree',
            code: 'first degree (ideal $q)_0',
            tex: '[$ : \\mathbb{Q}]',
            say: 'The dimension of \\($\\) as a vector space over \\(\\mathbb{Q}\\).'
          },
          {
            label: 'Is it Galois?',
            why: async (yes, q, o) => {
              const [f] = await q(
                `{factor (map(polynomialRing ${o.v}, ambient ${o.v}q, {(polynomialRing ${o.v})_0})) (ideal ${o.v}q)_0}`
              );
              return `\\(${f}\\)`;
            },
            code: o =>
              `(f -> all(toList factor f, q -> first degree q#0 <= 1)) (map(polynomialRing ${o.v}, ambient ${o.v}q, {(polynomialRing ${o.v})_0})) (ideal ${o.v}q)_0`,
            say: 'It is Galois over \\(\\mathbb{Q}\\) exactly when the polynomial that defines it splits into linear factors over \\($\\).'
          }
        ]
      },
      {
        title: 'An element',
        when: ext,
        input: inField,
        ops: [
          {
            label: 'Minimal polynomial',
            code: 'last similarityFactors multiplicationMatrix (~)',
            use: 'q',
            as: 'polynomial',
            into: (o, add) => add.oneVar(o.coef),
            tex: '\\text{Minimal polynomial of } ~',
            say: 'The monic polynomial of smallest degree with this element as a root. Its coefficients are in the prime field.'
          },
          {
            label: 'Norm',
            code: 'det multiplicationMatrix (~)',
            use: 'q',
            tex: 'N(~)',
            say: 'The determinant of multiplication by this element, as a linear map over the prime field.'
          },
          {
            label: 'Trace',
            code: 'trace multiplicationMatrix (~)',
            use: 'q',
            tex: '\\operatorname{Tr}(~)',
            say: 'The trace of multiplication by this element, as a linear map over the prime field.'
          },
          {
            label: 'Inverse',
            code: o => `(e -> if e == 0 then error "0 has no inverse" else (1_(ring e)) // e) (~)`,
            use: 'q',
            tex: '(~)^{-1}',
            say: ''
          },
          {
            label: 'Simplify',
            code: '(~)',
            use: 'q',
            tex: '~',
            say: o => `Written with powers of \\(${o.vars[0]}\\) below the degree of \\($\\).`
          }
        ]
      },
      {
        title: 'Make a new object',
        ops: [
          { label: 'Polynomial ring over it', open: { kind: 'ring', field: 'coef' } },
          { label: 'New matrix', open: { kind: 'matrix', field: 'ring' } },
          { label: 'Vector space', open: { kind: 'vec', field: 'ring' } }
        ]
      }
    ]
  };

  // ---------- ring map ----------
  KINDS.ringmap = {
    label: 'Ring map',
    names: 'fghpqu',
    top: ['Injective', 'Kernel'],
    auto: ['Injective', 'Kernel'],
    map: (o, ask) => {
      const S = ask('ker', `kernel ${o.v}`);
      if (S.error) return S;
      if (!S.v) return { wait: true };
      const R = nameTex(o.ring.name);
      const f = nameTex(o.name);
      const g = gensTex(S.v.g);
      return {
        A: { tex: R },
        B: { tex: nameTex(o.to.name) },
        K: { tex: g === '(0)' ? '0' : `\\ker ${f}`, small: g === '(0)' ? '' : g },
        I: { tex: `\\operatorname{im} ${f}`, small: g === '(0)' ? `\\cong ${R}` : `\\cong ${R}/\\ker ${f}` }
      };
    },
    sep: ':',
    tex: o => `${nameTex(o.ring.name)} \\to ${nameTex(o.to.name)}`,
    detail: o =>
      o.data && o.data.g
        ? o.ring.vars.map((x, i) => `${varsTex([x])} \\mapsto ${o.data.g[i]}`).join(',\\ ')
        : '',
    ways: [
      {
        label: 'Images of variables',
        fields: [
          object('R', 'From', 'ring', { ok: R => R.vars && R.vars.length > 0 }),
          object('S', 'To', 'ring', { ok: R => R.vars && R.vars.length > 0, autos: [auto.Qx, auto.Qxy] }),
          text(
            'im',
            f =>
              f.R
                ? `Images of ${f.R.vars.map(x => x.replace('_', '')).join(', ')}`
                : 'Images of the variables',
            '',
            'like x^2, x^3'
          )
        ],
        make: f => {
          const L = listIn(f.S, f.im);
          if (L.length !== f.R.vars.length)
            throw new Bad(
              `Enter ${plural(f.R.vars.length, 'image')}, one for each variable, separated by commas.`
            );
          return {
            def: `${use(f.S)}map(${f.S.v}, ${f.R.v}, {${L.join(', ')}})`,
            ring: f.R,
            to: f.S,
            post: 'if not isWellDefined o@ then error "no ring map has these images, because a relation in the first ring is not sent to 0"'
          };
        }
      }
    ],
    groups: [
      {
        title: 'Compute',
        ops: [
          {
            label: 'Kernel',
            code: 'kernel $',
            tex: '\\ker $',
            say: 'All \\(f\\) sent to \\(0\\). In geometry, it is the ideal of the closure of the image of the map of varieties.'
          },
          {
            label: 'Is it injective?',
            why: async (yes, q) => {
              if (yes) return '';
              const [f] = await q('{simplest flatten entries generators kernel $}');
              return `\\(${f} \\mapsto 0\\)`;
            },
            code: 'kernel $ == 0',
            say: '\\($\\) is injective exactly when its kernel is \\(0\\).'
          }
        ]
      },
      {
        title: 'Values',
        input: input(
          o => 'like ' + o.ring.vars[0].replace('_', '') + '^2',
          (o, s) => elementOf(o.ring, s)
        ),
        ops: [
          {
            label: 'Evaluate',
            code: '$(~)',
            as: 'polynomial',
            into: o => o.to,
            tex: '$(~)',
            say: 'The image of this element.'
          }
        ]
      },
      {
        title: 'ideal of the first ring',
        other: { kinds: ['ideal'], match: (x, o) => x.ring === o.ring },
        ops: [
          {
            label: 'Extension',
            code: '$(#)',
            into: o => o.to,
            tex: '$(#)\\,S',
            say: 'The ideal of the second ring generated by the image of \\(#\\).'
          }
        ]
      },
      {
        title: 'ideal of the second ring',
        other: { kinds: ['ideal'], match: (x, o) => x.ring === o.to },
        ops: [
          {
            label: 'Preimage',
            code: 'preimage($, #)',
            tex: '$^{-1}(#)',
            say: 'All \\(f\\) sent into \\(#\\). The preimage of a prime is prime.'
          }
        ]
      },
      {
        title: 'Make a new object',
        ops: [
          {
            label: 'Closure of the image',
            when: o => isPoly(o.ring) && o.to.type !== 'polyZ',
            make: (o, add) => add('variety', { def: `kernel ${o.v}`, ring: o.ring, proj: false })
          }
        ]
      }
    ]
  };
  AREAS.push({ label: 'Rings and fields', kinds: ['ring', 'ideal', 'polynomial', 'field', 'ringmap'] });
  EXAMPLES.push(
    {
      label: 'Galois group of x⁴ − 2',
      make: (add, run, views) => {
        views.polynomial = 'galois';
        const r = add('ring', auto.Qx.make());
        const f = add('polynomial', { def: `use ${r.v}; x^4-2`, ring: r });
        for (const l of ['Galois group', 'Discriminant', 'Complex roots']) run(f, l);
      }
    },
    {
      label: 'Primes of ℚ[x, y]/(xy)',
      make: (add, run, views) => {
        views.ring = 'primes';
        const r = add('ring', auto.Qxy.make());
        const i = add('ideal', KINDS.ideal.ways[0].make({ ring: r, gens: 'xy' }));
        const s = add('ring', quotientRing(i));
        run(s, '');
      }
    },
    {
      label: 'Edge ideal of a 4-cycle',
      make: (add, run) => {
        const r = add('ring', auto.Qxyzw.make());
        const i = add('ideal', KINDS.ideal.ways[0].make({ ring: r, gens: 'xy, yz, zw, xw' }));
        run(i, 'Associated primes');
      }
    }
  );
})();
