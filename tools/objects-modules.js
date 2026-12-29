// Matrices, vector spaces, modules and complexes.
(() => {
  const sq = need(o => o.data && o.data.r === o.data.c && o.data.r > 0, 'This needs a square matrix.');
  const fieldish = need(o => isField(o), 'This needs entries in a field.');
  const spectral = need(
    o => sq(o) && (isField(o) || o.ring.type === 'Z'),
    'This needs a square matrix over a field or \\(\\mathbb{Z}\\).'
  );
  const kName = o => (o.ring.self ? o.ring.self.tex : nameTex(o.ring.name));
  const kx = (o, add) =>
    add.oneVar(
      o.ring.type === 'Z'
        ? QQ
        : o.ring.self || { code: o.ring.v, tex: nameTex(o.ring.name), type: 'field', field: o.ring }
    );
  const MATRIX_RING = object('ring', 'Entries in', ['field', 'ring'], {
    ok: usableRing,
    autos: [auto.Q, auto.Z, auto.Qx, auto.Qxyz]
  });
  KINDS.matrix = {
    label: 'Matrix',
    names: 'ABCDEM',
    top: [
      'Rank',
      'Determinant',
      'Trace',
      'Eigenvalues',
      'Characteristic polynomial',
      'Minimal polynomial',
      'Transpose',
      'Inverse',
      'Row reduce',
      'Kernel',
      'Image',
      'Cokernel',
      'Smith normal form'
    ],
    auto: ['Rank', 'Determinant', 'Eigenvalues'],
    chains: [
      {
        label: 'Kernels of powers',
        when: o => sq(o) && isField(o),
        kind: 'vec',
        code: o =>
          `(L := {ker ${o.v}}; n := 2; while rank ker(${o.v}^n) > rank last L do (L = append(L, ker(${o.v}^n)); n = n+1); reverse L)`,
        finish: (L, o) =>
          L.map((d, i) => {
            const k = L.length - i;
            const dim = x => (x.t === 'free' ? x.d.length : x.g ? x.g.c : 0);
            return {
              tex: `\\ker ${nameTex(o.name)}${k > 1 ? `^{${k}}` : ''}`,
              small: `\\text{dimension } ${dim(d)}`
            };
          })
      }
    ],
    ways: [
      {
        label: 'Entries',
        fields: [MATRIX_RING, grid('m', 'Entries')],
        make: f => ({ def: `${use(f.ring)}${matrixIn(f.ring, f.m)}`, ring: f.ring })
      },
      {
        label: 'Identity',
        fields: [MATRIX_RING, text('n', 'Size', '3')],
        make: f => ({ def: `id_(${f.ring.v}^${whole(f.n, 1, 30, 'The size')})`, ring: f.ring })
      },
      {
        label: 'Generators of an ideal',
        fields: [object('I', 'Ideal', 'ideal')],
        make: f => ({ def: `generators ${f.I.v}`, ring: f.I.ring })
      }
    ],
    groups: [
      {
        title: 'Compute',
        ops: [
          {
            label: 'Rank',
            code: 'rank $',
            say: 'The largest size of a nonzero minor when \\(%\\) is a domain. Over a field it is the dimension of the column space.'
          },
          { label: 'Determinant', when: sq, code: 'determinant $', tex: '\\det $', say: '' },
          {
            label: 'Trace',
            when: sq,
            code: 'trace $',
            tex: '\\operatorname{tr} $',
            say: 'The sum of the diagonal entries.'
          },
          { label: 'Transpose', code: 'transpose $', tex: '$^T', say: '' },
          {
            label: 'Inverse',
            when: sq,
            code: o =>
              `(A -> if not isUnit det A then error "the determinant is not a unit, so there is no inverse" else inverse A) $`,
            tex: '$^{-1}',
            say: 'It exists exactly when the determinant is a unit.'
          },
          {
            label: 'Row reduce',
            when: fieldish,
            code: o => (o.ring.self ? 'reducedRowEchelonForm $' : 'rowReduce $'),
            say: 'The reduced row echelon form.'
          }
        ]
      },
      {
        title: 'As a linear map',
        ops: [
          { label: 'Kernel', code: 'ker $', tex: '\\ker $', say: 'The vectors \\(v\\) with \\($ v = 0\\).' },
          {
            label: 'Image',
            code: 'image $',
            tex: '\\operatorname{im} $',
            say: 'The combinations of the columns.'
          },
          {
            label: 'Cokernel',
            code: 'coker $',
            tex: '\\operatorname{coker} $',
            say: 'One generator for each row, and one relation for each column.'
          }
        ]
      },
      {
        title: 'Similarity',
        when: spectral,
        ops: [
          {
            label: 'Characteristic polynomial',
            code: 'characteristicPolynomial $',
            as: 'polynomial',
            into: kx,
            tex: '\\det(x - $)',
            say: 'Its roots are the eigenvalues of \\($\\).'
          },
          {
            label: 'Eigenvalues',
            when: o => spectral(o) && (o.ring.type === 'Z' || (o.ring.self && o.ring.self.type === 'Q')),
            run: async (o, { ask }) => {
              const a = await ask(
                `(p := characteristicPolynomial ${o.v}; demark(",", apply(1 + first degree p, i -> toString coefficient((ring p)_0^i, p))))`
              );
              if (a.error) throw new Bad(a.error);
              return {
                t: 'values',
                v: Pictures.rootsOf(a.data.v.split(','))
                  .sort((x, y) => y[0] - x[0] || y[1] - x[1])
                  .map(z => decimal(...z))
              };
            },
            say: 'Decimal approximations of the roots of the characteristic polynomial, repeated ones listed more than once.'
          },
          {
            label: 'Minimal polynomial',
            code: 'last similarityFactors $',
            as: 'polynomial',
            into: kx,
            say: 'The monic polynomial \\(m\\) of smallest degree with \\(m($) = 0\\).'
          },
          {
            label: 'Invariant factors',
            code: 'similarityFactors $',
            as: 'polynomial',
            into: kx,
            say: 'Monic polynomials, each dividing the next. The last is the minimal polynomial and their product is the characteristic polynomial. Two matrices are similar exactly when these agree.'
          },
          {
            label: 'Rational canonical form',
            code: 'rationalCanonicalForm $',
            into: o => (o.ring.type === 'Z' ? null : o.ring),
            say: 'Similar to \\($\\), with one companion matrix for each invariant factor.'
          },
          {
            label: 'Jordan form',
            code: 'jordanForm $',
            into: o => (o.ring.type === 'Z' ? null : o.ring),
            say: 'Similar to \\($\\), with one block for each power \\((x - c)^k\\) of a linear polynomial that divides an invariant factor exactly. It needs all eigenvalues in the field.'
          },
          {
            label: 'Diagonalizable?',
            why: async (yes, q) => {
              const [f] = await q('{factor last similarityFactors $}');
              return `\\(m = ${f}\\)`;
            },
            code: '(m -> all(toList factor m, q -> first degree q#0 < 1 or (first degree q#0 == 1 and q#1 == 1))) last similarityFactors $',
            say: 'Over this field, that means the minimal polynomial is a product of different linear factors.'
          }
        ]
      },
      {
        title: 'Structure of the cokernel',
        when: isPID,
        ops: [
          {
            label: 'Smith normal form',
            code: 'smithForm $',
            show: 'smith',
            say: '\\(D = P$Q\\) with \\(P\\) and \\(Q\\) invertible, and each diagonal entry of \\(D\\) divides the next.'
          },
          {
            label: 'Invariant factors',
            code: 'invariantFactors coker $',
            show: 'sum',
            tex: '\\operatorname{coker} $ \\cong',
            say: 'Elements \\(d_1 \\mid d_2 \\mid \\cdots\\) with \\(\\operatorname{coker} $ \\cong \\bigoplus %/(d_i)\\). The nonzero ones are the diagonal of the Smith normal form, without the units.'
          }
        ]
      },
      {
        title: 'Minors',
        num: '2',
        ops: [
          {
            label: 'Ideal of minors',
            when: o => o.ring.kind === 'ring',
            need: 'This needs entries in a ring that is not a field.',
            code: 'minors(@, $)',
            tex: 'I_{@}($)',
            say: 'Generated by the determinants of the \\(@ \\times @\\) submatrices.'
          }
        ]
      },
      { title: 'Powers', when: sq, num: '2', ops: [{ label: 'Power', code: '$^@', tex: '$^{@}', say: '' }] },
      {
        title: 'Make a new object',
        when: o => o.ring.kind === 'ring',
        ops: [
          {
            label: 'Its cokernel',
            also: o => `\\(\\operatorname{coker} ${nameTex(o.name)}\\)`,
            make: (o, add) => add('module', { def: `coker ${o.v}`, ring: o.ring })
          },
          {
            label: 'Map of free modules',
            also: 'map of free modules',
            when: o => o.data && o.data.r > 0 && o.data.c > 0,
            make: (o, add) => {
              const M = add('module', { def: `${o.ring.v}^${o.data.c}`, ring: o.ring });
              const N = add('module', { def: `${o.ring.v}^${o.data.r}`, ring: o.ring });
              return add('modmap', mapOf(M, N, `map(${N.v}, ${M.v}, ${o.v})`));
            }
          }
        ]
      },
      {
        title: 'matrix',
        other: { kinds: ['matrix'], self: true },
        ops: [
          {
            label: 'Product',
            quick: true,
            when: (o, x) => !x || o.data.c === x.data.r,
            need: 'The number of columns of the first is not the number of rows of the second.',
            code: '$ * #',
            tex: '$ #',
            say: ''
          },
          {
            label: 'Sum',
            quick: true,
            when: (o, x) => !x || (o.data.r === x.data.r && o.data.c === x.data.c),
            need: 'The two matrices have different sizes.',
            code: '$ + #',
            tex: '$ + #',
            say: ''
          },
          {
            label: 'Kronecker product',
            quick: true,
            code: '$ ** #',
            tex: '$ \\otimes #',
            say: 'The block matrix whose block in row \\(i\\) and column \\(j\\) is \\($_{ij}\\,#\\). It is the matrix of the tensor product of the two maps.'
          },
          {
            label: 'Direct sum',
            quick: true,
            code: '$ ++ #',
            tex: '$ \\oplus #',
            say: 'The two matrices as diagonal blocks.'
          },
          {
            label: 'Commutator',
            when: (o, x) => sq(o) && (!x || (sq(x) && x.data.r === o.data.r)),
            need: 'This needs two square matrices of the same size.',
            code: '$ * # - # * $',
            tex: '$# - #$',
            say: ''
          },
          {
            label: 'Similar?',
            why: async (yes, q) => {
              const [a, b] = await q('{similarityFactors $, similarityFactors #}');
              return `\\($: ${a.join(',\\ ')}\\)` + (yes ? '' : `\\(\\quad #: ${b.join(',\\ ')}\\)`);
            },
            when: spectral,
            code: 'numRows $ == numRows # and numColumns # == numRows # and similarityFactors $ == similarityFactors #',
            tex: '$ \\sim #\\,?',
            say: '\\(P $ P^{-1} = #\\) for some invertible matrix \\(P\\). We compare invariant factors.'
          }
        ]
      }
    ]
  };

  KINDS.vec = {
    label: 'Vector space',
    names: 'VWUXYZ',
    top: ['Dimension', 'Basis', 'Orthogonal complement'],
    auto: ['Dimension'],
    tex: o => (o.data ? spaceTex(o.data, kName(o)) : '\\cdots'),
    ways: [
      {
        label: 'Span of vectors',
        fields: [object('ring', 'Over', 'field', { autos: [auto.Q] }), grid('m', 'Vectors, one in each row')],
        make: f => ({ def: `${use(f.ring)}image transpose ${matrixIn(f.ring, f.m)}`, ring: f.ring })
      },
      {
        label: 'All column vectors',
        fields: [object('ring', 'Over', 'field', { autos: [auto.Q] }), text('n', 'Dimension', '3')],
        make: f => ({ def: `${f.ring.v}^${whole(f.n, 0, 100, 'The dimension')}`, ring: f.ring })
      },
      {
        label: 'Null space of a matrix',
        fields: [object('A', 'Matrix', 'matrix', { ok: isField })],
        make: f => ({ def: `ker ${f.A.v}`, ring: f.A.ring })
      },
      {
        label: 'Column space of a matrix',
        fields: [object('A', 'Matrix', 'matrix', { ok: isField })],
        make: f => ({ def: `image ${f.A.v}`, ring: f.A.ring })
      }
    ],
    groups: [
      {
        title: 'Compute',
        ops: [
          { label: 'Dimension', code: 'rank $', say: 'The number of vectors in a basis.' },
          { label: 'Basis', code: 'mingens $', say: 'The columns form a basis.' },
          {
            label: 'Orthogonal complement',
            code: 'ker transpose generators $',
            tex: '$^{\\perp}',
            say: 'The vectors \\(w\\) with \\(w^T v = 0\\) for all \\(v \\in $\\).'
          }
        ]
      },
      {
        title: 'A vector',
        input: input('like 1, 2, 0', (o, s) => `transpose ${matrixIn(o.ring, s)}`),
        ops: [
          {
            label: 'Is it in the space?',
            why: async (yes, q) => {
              if (!yes) {
                const [a, b] = await q('{rank $, rank(image(~) + $)}');
                return `\\(\\dim ($ + v) = ${b} > ${a}\\)`;
              }
              const L = await q('(c -> flatten entries c) ((~) // generators $)');
              return `coefficients \\(${L.join(',\\ ')}\\)`;
            },
            code: 'isSubset(image (~), $)',
            tex: 'v \\in $\\,?',
            say: 'It is a combination of basis vectors of \\($\\).'
          }
        ]
      },
      {
        title: 'vector space',
        other: { kinds: ['vec'] },
        ops: [
          {
            label: 'Sum',
            quick: true,
            code: '$ + #',
            tex: '$ + #',
            say: 'All \\(v + w\\) with \\(v \\in $\\) and \\(w \\in #\\).'
          },
          {
            label: 'Intersection',
            quick: true,
            code: 'intersect($, #)',
            tex: '$ \\cap #',
            say: 'The vectors in both.'
          },
          {
            label: 'Contained in it?',
            why: async (yes, q) => {
              const [a, b] = await q('{rank #, rank($ + #)}');
              return `\\(\\dim ($ + #) = ${b},\\ \\dim # = ${a}\\)`;
            },
            code: 'isSubset($, #)',
            tex: '$ \\subseteq #\\,?',
            say: ''
          },
          {
            label: 'Dimension of the quotient',
            code: 'rank($ + #) - rank #',
            tex: '\\dim ($ + #)/#',
            say: 'If \\(# \\subseteq $\\), this is \\(\\dim $/#\\).'
          }
        ]
      }
    ]
  };
  window.spaceTex = (d, k) =>
    d.t === 'free'
      ? d.d.length
        ? `${k}^{${d.d.length}}`
        : '0'
      : d.g && d.g.m
        ? `\\operatorname{span}\\left\\{${d.g.m[0].map((_, j) => `\\begin{pmatrix}${d.g.m.map(r => r[j]).join(' \\\\ ')}\\end{pmatrix}`).join(',\\ ')}\\right\\}`
        : moduleTex(d, k);

  const Fr = 'where \\(F_0 \\leftarrow F_1 \\leftarrow \\cdots\\) is its free resolution';
  const alg = need(
    o => overField(o) || o.ring.type === 'Z',
    'This needs a ring over a field, or \\(\\mathbb{Z}\\).'
  );

  // reads vectors, one in each row
  const vectors = (o, s) => {
    const n = o.data.t === 'free' ? o.data.d.length : o.data.g ? o.data.g.c : o.data.r.r;
    const L = rows(s.replace(/;/g, '\n'), letters(o.ring));
    if (L[0].length !== n)
      throw new Bad(
        `\\(${nameTex(o.name)}\\) has ${plural(n, 'generator')}, so enter ${plural(n, 'coefficient')} for each element, separated by commas.`
      );
    return `transpose ${matrixIn(o.ring, s.replace(/;/g, '\n'))}`;
  };
  KINDS.module = {
    label: 'Module',
    names: 'MNPQEL',
    top: [
      'Dimension',
      'Rank',
      'Annihilator',
      'Invariant factors',
      'Pruned presentation',
      'Associated primes',
      'Cyclic',
      'Free',
      'Cohen–Macaulay',
      'Free resolution',
      'Betti table',
      'Projective dimension',
      'Depth',
      'Regularity'
    ],
    auto: ['Dimension', 'Annihilator', 'Invariant factors'],
    chains: [
      {
        label: 'Prime filtration',
        when: alg,
        kind: 'module',
        at: '#0',
        code: o => `primeFiltration ${o.v}`,
        term: (x, i, o) => {
          const M = x.l[0];
          const p = x.l[1];
          const zero = !p.g;
          return {
            tex: i ? (zero ? '0' : '') || `${nameTex(o.name)}_{(${i})}` : nameTex(o.name),
            fixed: zero,
            on: !i,
            gap: zero
              ? ''
              : p.g.every(g => g === '0')
                ? nameTex(o.ring.name)
                : `${nameTex(o.ring.name)}/${gensTex(p.g)}`,
            small: !zero && M.g && M.g.r === 1 && M.g.m ? gensTex(M.g.m[0]) : ''
          };
        }
      },
      {
        label: 'Powers of the variables',
        when: o => overField(o) && o.ring.vars.length > 0,
        kind: 'module',
        at: '#0',
        code: o => `powerFiltration(${o.v}, 5)`,
        term: (x, i, o) => ({
          tex: (i ? `\\mathfrak{m}${i > 1 ? `^{${i}}` : ''}` : '') + nameTex(o.name),
          on: !i,
          gap: `\\text{dimension } ${x.l[1].v}`
        })
      }
    ],
    ways: [
      {
        label: 'R/I',
        fields: [object('I', 'Ideal', 'ideal')],
        make: f => ({ def: `comodule ${f.I.v}`, ring: f.I.ring })
      },
      {
        label: 'Cokernel of a matrix',
        fields: [RING(), grid('m', 'Entries')],
        make: f => ({ def: `${use(f.ring)}coker ${matrixIn(f.ring, f.m)}`, ring: f.ring })
      },
      {
        label: 'Free module',
        fields: [RING(), text('n', 'Rank', '2')],
        make: f => ({ def: `${f.ring.v}^${whole(f.n, 0, 100, 'The rank')}`, ring: f.ring })
      },
      {
        label: 'Image of a matrix',
        fields: [RING(), grid('m', 'Entries')],
        make: f => ({ def: `${use(f.ring)}image ${matrixIn(f.ring, f.m)}`, ring: f.ring })
      },
      {
        label: 'Kernel of a matrix',
        fields: [RING(), grid('m', 'Entries')],
        make: f => ({ def: `${use(f.ring)}ker ${matrixIn(f.ring, f.m)}`, ring: f.ring })
      },
      {
        label: 'An ideal',
        fields: [object('I', 'Ideal', 'ideal')],
        make: f => ({ def: `module ${f.I.v}`, ring: f.I.ring })
      }
    ],
    groups: [
      {
        title: 'Structure',
        ops: [
          {
            label: 'Pruned presentation',
            code: 'prune $',
            say: 'A module isomorphic to \\($\\) with fewer generators and relations when possible.'
          },
          {
            label: 'Invariant factors',
            when: isPID,
            code: 'invariantFactors $',
            show: 'sum',
            tex: '$ \\cong',
            say: 'Every finitely generated module over a principal ideal domain is a direct sum \\(\\bigoplus %/(d_i)\\) with \\(d_1 \\mid d_2 \\mid \\cdots\\), where \\(d_i = 0\\) gives a free summand.'
          },
          {
            label: 'Annihilator',
            code: 'annihilator $',
            tex: '\\operatorname{ann} $',
            say: 'All \\(f \\in %\\) with \\(f$ = 0\\).'
          },
          {
            label: 'Associated primes',
            when: overField,
            code: 'inOrder associatedPrimes $',
            say: 'The primes of \\(%\\) that are the annihilator of an element of \\($\\).'
          },
          {
            label: 'Rank',
            when: isPoly,
            code: 'rank $',
            say: 'The largest number of elements of \\($\\) that are linearly independent over \\(%\\).'
          },
          {
            label: 'Dimension',
            code: 'dim $',
            say: 'The Krull dimension of \\(%/\\operatorname{ann}($)\\).'
          },
          {
            label: 'Torsion',
            when: o => isPoly(o) || o.ring.type === 'Z',
            code: 'prune ker map(Hom(Hom($, §^1), §^1), $, transpose generators Hom($, §^1))',
            tex: 'T($)',
            off: true,
            say: ''
          }
        ]
      },
      {
        title: 'Submodule generated by',
        input: input(
          o =>
            'like ' +
            [
              '1',
              ...Array(
                Math.max(0, (o.data.t === 'free' ? o.data.d.length : o.data.g ? o.data.g.c : o.data.r.r) - 1)
              ).fill('0')
            ].join(', '),
          vectors
        ),
        ops: [
          {
            label: 'Submodule',
            inside: true,
            code: 'subquotient(generators $ * (~), relations $)',
            tex: '\\langle ~ \\rangle',
            say: 'Each element is given by its coefficients on the generators of \\($\\). Separate two elements by a semicolon.'
          }
        ]
      },
      {
        title: 'Other submodules',
        ops: [
          {
            label: 'Torsion submodule',
            inside: true,
            when: need(
              o => isPoly(o) || o.ring.type === 'Z',
              'This needs a polynomial ring over a field, or \\(\\mathbb{Z}\\).'
            ),
            code: 'ker map(Hom(Hom($, §^1), §^1), $, transpose generators Hom($, §^1))',
            tex: 'T($)',
            say: 'The elements \\(m\\) with \\(fm = 0\\) for some \\(f \\neq 0\\).'
          }
        ]
      },
      {
        title: 'ideal',
        other: { kinds: ['ideal'] },
        ops: [
          {
            label: 'Product',
            quick: true,
            inside: true,
            code: '# * $',
            tex: '#$',
            say: 'Generated by all \\(fm\\) with \\(f \\in #\\) and \\(m \\in $\\).'
          },
          {
            label: 'Elements it kills',
            quick: true,
            inside: true,
            code: 'subquotient(generators((image map($, §^0, 0)) : #), relations $)',
            tex: '(0 :_{$} #)',
            say: 'The \\(m \\in $\\) with \\(fm = 0\\) for all \\(f \\in #\\).'
          }
        ]
      },
      {
        title: 'Resolutions',
        ops: [
          {
            label: 'Free resolution',
            when: alg,
            code: o => resolution(o, '$'),
            say: 'Free modules and maps \\(F_0 \\leftarrow F_1 \\leftarrow \\cdots\\) with \\(\\operatorname{coker} \\partial_1 \\cong $\\) and \\(\\ker \\partial_i = \\operatorname{im} \\partial_{i+1}\\).'
          },
          {
            label: 'Betti table',
            when: overField,
            code: o => 'betti ' + resolution(o, '$'),
            homog: true,
            say: `The entry in row \\(j\\) and column \\(i\\) is the number of generators of \\(F_i\\) in degree \\(i+j\\) for \\($\\), ${Fr}.`
          },
          {
            label: 'Projective dimension',
            when: isPoly,
            code: 'pdim $',
            homog: true,
            say: 'The length of the minimal free resolution of \\($\\).'
          },
          {
            label: 'Depth',
            when: isPoly,
            code: 'numgens § - pdim $',
            homog: true,
            say: 'The length of a maximal regular sequence on \\($\\) in the ideal of the variables. By the Auslander–Buchsbaum formula it is the number of variables minus the projective dimension.'
          },
          {
            label: 'Regularity',
            when: isPoly,
            code: 'regularity $',
            homog: true,
            say: 'The number of the last row in the Betti table of \\($\\).'
          }
        ]
      },
      {
        title: 'Properties',
        when: o => alg(o),
        ops: [
          {
            label: 'cyclic?',
            why: async (yes, q) => {
              const [a] = await q('{numgens prune $}');
              return `\\(${a}\\) generators`;
            },
            homog: true,
            when: overField,
            code: 'numgens prune $ <= 1',
            say: '\\($\\) is cyclic if one element \\(m\\) generates it. Then \\($ \\cong %/\\operatorname{ann}($)\\), and \\((am)(bm) = (ab)m\\) makes \\($\\) a ring with \\(1 = m\\).'
          },
          {
            label: 'cyclic?',
            why: async (yes, q) => {
              const L = await q('invariantFactors $');
              return L.length ? `invariant factors \\(${L.join(',\\ ')}\\)` : '\\(0\\)';
            },
            when: o => o.ring.type === 'Z',
            code: '#(invariantFactors $) <= 1',
            say: '\\($\\) is cyclic if one element \\(m\\) generates it. Then \\($ \\cong %/\\operatorname{ann}($)\\), and \\((am)(bm) = (ab)m\\) makes \\($\\) a ring with \\(1 = m\\).'
          },
          {
            label: 'free?',
            why: async (yes, q) => {
              const [a, b] = await q('{numgens prune $, numColumns presentation prune $}');
              return yes ? `rank \\(${a}\\)` : `\\(${a}\\) generators, \\(${b}\\) relations`;
            },
            when: isPoly,
            homog: true,
            code: 'isFreeModule prune $',
            say: 'It has a basis.'
          },
          {
            label: 'Cohen–Macaulay?',
            why: async (yes, q) => {
              const [a, b] = await q('{numgens § - pdim $, dim $}');
              return `\\(\\operatorname{depth} = ${a},\\ \\dim = ${b}\\)`;
            },
            when: isPoly,
            homog: true,
            code: 'numgens § - pdim $ == dim $',
            say: 'Its depth equals its dimension.'
          }
        ]
      },
      {
        title: 'Fitting ideals',
        num: '0',
        when: o => o.ring.type !== 'Z',
        ops: [
          {
            label: 'Fitting ideal',
            code: 'fittingIdeal(@, $)',
            tex: '\\operatorname{Fitt}_{@}($)',
            say: 'Generated by the minors of size \\(m - @\\) of a presentation matrix of \\($\\) with \\(m\\) rows. It does not depend on the presentation.'
          }
        ]
      },
      {
        title: 'module',
        other: { kinds: ['module'], self: true },
        num: '1',
        ops: [
          {
            label: 'Direct sum',
            code: '$ ++ #',
            tex: '$ \\oplus #',
            say: 'Pairs \\((a, b)\\) with \\(a \\in $\\) and \\(b \\in #\\).'
          },
          {
            label: 'Tensor product',
            code: 'prune($ ** #)',
            tex: '$ \\otimes #',
            say: 'Generated by \\(a \\otimes b\\) with \\(a \\in $\\) and \\(b \\in #\\), linear over \\(%\\) in each factor.'
          },
          {
            label: 'Hom',
            code: 'prune Hom($, #)',
            tex: '\\operatorname{Hom}($, #)',
            say: 'The \\(%\\)-linear maps \\($ \\to #\\).'
          },
          {
            label: 'Ext',
            code: 'prune Ext^@($, #)',
            tex: '\\operatorname{Ext}^{@}($, #)',
            say: 'The cohomology of \\(\\operatorname{Hom}(F, #)\\) in degree \\(@\\), where \\(F\\) is a free resolution of \\($\\).'
          },
          {
            label: 'Tor',
            code: 'prune Tor_@($, #)',
            tex: '\\operatorname{Tor}_{@}($, #)',
            say: 'The homology of \\(F \\otimes #\\) in degree \\(@\\), where \\(F\\) is a free resolution of \\($\\).'
          }
        ]
      },
      {
        title: 'Make a new object',
        ops: [
          {
            label: 'Presentation matrix',
            also: 'presentation matrix',
            make: (o, add) => add('matrix', { def: `presentation ${o.v}`, ring: o.ring })
          },
          {
            label: o => `Ring ${o.ring.name}/ann(${o.name})`,
            also: o => `\\(${nameTex(o.ring.name)}/\\operatorname{ann} ${nameTex(o.name)}\\)`,
            when: alg,
            make: async (o, add, ask) => {
              if (o.ring.type !== 'Z')
                return add('ring', quotientRing(await oneIdeal(o.ring, `annihilator ${o.v}`)));
              const a = await ask(`toString (generators gb annihilator ${o.v})_(0,0)`).catch(() => 0);
              const n = a && a.data ? Math.abs(Number(a.data.v)) : 0;
              if (n > 5000) throw new Bad('The annihilator is too large for this page.');
              return n ? add('ring', { data: { t: 'ring' }, type: 'Zn', n, vars: [], coef: null }) : o.ring;
            }
          }
        ]
      }
    ]
  };
  KINDS.module.groups[0].ops = KINDS.module.groups[0].ops.filter(x => !x.off);

  // a map of modules M -> N, from the images of the generators. src and tgt are the modules
  const gensOf = o => (o.data.t === 'free' ? o.data.d.length : o.data.g ? o.data.g.c : o.data.r.r);
  const within = (x, M) => {
    while (x.inside) {
      x = x.inside;
      if (x === M) return true;
    }
    return false;
  };

  // the definition of a module map, with a check that it respects the relations
  const mapOf = (M, N, def, more = {}) => ({
    def,
    ring: M.ring,
    src: M,
    tgt: N,
    uses: [M, N],
    post: 'if not isWellDefined o@ then error "no map has these images, because a relation of the first module is not sent to 0"',
    ...more
  });
  const sameRing = (M, N) => {
    if (M.ring !== N.ring) throw new Bad('The two modules should be over the same ring.');
  };
  KINDS.modmap = {
    label: 'Module map',
    names: 'fghpqu',
    sep: ':',
    tex: o => `${nameTex(o.src.name)} \\to ${nameTex(o.tgt.name)}`,
    detail: o => (o.data ? matrixTex(o.data) : ''),
    top: ['Injective', 'Surjective', 'Kernel', 'Image', 'Cokernel'],
    auto: ['Injective', 'Surjective'],
    map: (o, ask) => {
      const S = ask('seq', `{prune kernel ${o.v}, prune image ${o.v}, prune coker ${o.v}}`);
      if (S.error) return S;
      if (!S.v) return { wait: true };
      const f = nameTex(o.name);
      const R = nameTex(o.ring.name);
      const [k, i, c] = S.v.l;
      const zero = d => d.t === 'free' && !d.d.length;
      const t = d => (/pmatrix/.test(moduleTex(d, R)) ? '' : moduleTex(d, R));
      const iso = d => (t(d) ? '\\cong ' + t(d) : '');
      return {
        A: { tex: nameTex(o.src.name), go: () => showObject(o.src) },
        B: { tex: nameTex(o.tgt.name), go: () => showObject(o.tgt) },
        K: zero(k)
          ? { tex: '0' }
          : {
              tex: `\\ker ${f}`,
              small: iso(k),
              go: () => showObject(submodule(o.src, `kernel ${o.v}`, `\\ker ${f}`))
            },
        I: zero(i)
          ? { tex: '0' }
          : {
              tex: `\\operatorname{im} ${f}`,
              small: iso(i),
              go: () => showObject(submodule(o.tgt, `image ${o.v}`, `\\operatorname{im} ${f}`))
            },
        coker: zero(c) ? '0' : `\\operatorname{coker} ${f} ${iso(c)}`
      };
    },
    ways: [
      {
        label: 'Images of the generators',
        fields: [
          object('M', 'From', 'module', { ok: alg }),
          object('N', 'To', 'module', { ok: alg }),
          grid('im', 'Images of the generators, one in each row', f =>
            f.M && f.N && f.M.data && f.N.data ? [gensOf(f.M), gensOf(f.N)] : null
          )
        ],
        make: f => {
          sameRing(f.M, f.N);
          const L = rows(f.im, letters(f.M.ring));
          const m = gensOf(f.M);
          const n = gensOf(f.N);
          if (L.length !== m || L[0].length !== n)
            throw new Bad(
              `\\(${nameTex(f.M.name)}\\) has ${plural(m, 'generator')} and \\(${nameTex(f.N.name)}\\) has ${plural(n, 'generator')}, so enter ${plural(m, 'line')} with ${plural(n, 'coefficient')} each.`
            );
          return mapOf(
            f.M,
            f.N,
            `${use(f.M.ring)}map(${f.N.v}, ${f.M.v}, transpose ${matrixIn(f.M.ring, f.im)})`
          );
        }
      },
      {
        label: 'Multiplication by an element',
        fields: [object('M', 'On', 'module', { ok: alg }), text('a', 'Element', 'x')],
        make: f => mapOf(f.M, f.M, `${use(f.M.ring)}(${elementOf(f.M.ring, f.a)}) * id_(${f.M.v})`)
      },
      {
        label: 'A generator of Hom',
        fields: [
          object('M', 'From', 'module', { ok: alg }),
          object('N', 'To', 'module', { ok: alg }),
          text('n', 'Which generator', '1')
        ],
        make: f => {
          sameRing(f.M, f.N);
          const n = whole(f.n, 1, 500, 'The number');
          return mapOf(f.M, f.N, `homomorphism (Hom(${f.M.v}, ${f.N.v}))_{${n - 1}}`, {
            pre: `if numgens Hom(${f.M.v}, ${f.N.v}) < ${n} then error("Hom has only " | toString numgens Hom(${f.M.v}, ${f.N.v}) | " generators here")`
          });
        }
      }
    ],
    groups: [
      {
        title: 'Compute',
        ops: [
          {
            label: 'Kernel',
            inside: o => o.src,
            code: 'kernel $',
            tex: '\\ker $',
            say: 'The elements sent to \\(0\\).'
          },
          {
            label: 'Image',
            inside: o => o.tgt,
            code: 'image $',
            tex: '\\operatorname{im} $',
            say: 'All values of \\($\\).'
          },
          {
            label: 'Cokernel',
            code: 'prune coker $',
            tex: '\\operatorname{coker} $',
            say: 'The second module modulo the image.'
          }
        ]
      },
      {
        title: 'Properties',
        ops: [
          {
            label: 'injective?',
            why: async (yes, q) => {
              if (yes) return '';
              const L = await q('flatten entries (generators kernel $)_{0}');
              return `\\((${L.join(',\\ ')}) \\mapsto 0\\)`;
            },
            code: 'kernel $ == 0',
            say: 'It is injective exactly when its kernel is \\(0\\).'
          },
          {
            label: 'surjective?',
            why: async (yes, q) =>
              yes ? '' : `\\(\\operatorname{coker} \\cong ${(await q('{prune coker $}'))[0]}\\)`,
            code: 'coker $ == 0',
            say: 'It is surjective exactly when its cokernel is \\(0\\).'
          }
        ]
      },
      {
        title: 'Values',
        input: input(
          o => 'like ' + ['1', ...Array(Math.max(0, gensOf(o.src) - 1)).fill('0')].join(', '),
          (o, s) => {
            const L = rows(s, letters(o.ring));
            if (L.length !== 1 || L[0].length !== gensOf(o.src))
              throw new Bad(`Enter ${plural(gensOf(o.src), 'coefficient')}, separated by commas.`);
            return `transpose ${matrixIn(o.ring, s)}`;
          }
        ),
        ops: [
          {
            label: 'Evaluate',
            code: 'matrix $ * (~)',
            tex: '$(~)',
            say: 'Its coefficients on the generators of the second module.'
          }
        ]
      },
      {
        title: 'submodule of the source',
        other: { kinds: ['module'], match: (x, o) => within(x, o.src) },
        ops: [
          {
            label: 'Its image',
            quick: true,
            inside: o => o.tgt,
            code: 'imageOfSubmodule($, #)',
            tex: '$(#)',
            say: 'All values of \\($\\) on \\(#\\).'
          }
        ]
      },
      {
        title: 'submodule of the target',
        other: { kinds: ['module'], match: (x, o) => within(x, o.tgt) },
        ops: [
          {
            label: 'Its preimage',
            quick: true,
            inside: o => o.src,
            code: 'preimageOfSubmodule($, #)',
            tex: '$^{-1}(#)',
            say: 'The elements sent into \\(#\\).'
          }
        ]
      },
      {
        title: 'map out of the target',
        other: { kinds: ['modmap'], match: (x, o) => x.src === o.tgt },
        ops: [
          {
            label: 'Composite',
            tex: '# \\circ $',
            make: (o, add, ask, { other: g }) =>
              add(
                'modmap',
                mapOf(o.src, g.tgt, `${g.v} * ${o.v}`, {
                  from: `${nameTex(g.name)} \\circ ${nameTex(o.name)}`
                })
              )
          },
          {
            label: 'Exact there?',
            why: async (yes, q) => {
              const [z] = await q('{toString(# * $ == 0)}');
              if (z === 'false') return '\\(# \\circ $ \\neq 0\\)';
              return yes
                ? ''
                : `\\(\\ker # / \\operatorname{im} $ \\cong ${(await q('{prune homology(#, $)}'))[0]}\\)`;
            },
            code: '# * $ == 0 and homology(#, $) == 0',
            tex: '\\operatorname{im} $ = \\ker #\\,?',
            say: 'The sequence is exact there when the image of the first map is the kernel of the second.'
          }
        ]
      },
      {
        title: 'Make a new object',
        ops: [
          {
            label: 'Its matrix',
            also: 'matrix',
            make: (o, add) => add('matrix', { def: `matrix ${o.v}`, ring: o.ring })
          }
        ]
      },
      {
        title: 'module',
        other: { kinds: ['module'] },
        ops: [
          {
            label: 'Tensor',
            tex: '$ \\otimes #',
            make: (o, add, ask, { other: P }) =>
              functor(
                o,
                add,
                x => `${x} ** ${P.v}`,
                `${o.v} ** ${P.v}`,
                x => `${x} \\otimes ${nameTex(P.name)}`
              )
          },
          {
            label: 'Hom from',
            tex: '\\operatorname{Hom}(#, $)',
            make: (o, add, ask, { other: P }) =>
              functor(
                o,
                add,
                x => `Hom(${P.v}, ${x})`,
                `Hom(${P.v}, ${o.v})`,
                x => `\\operatorname{Hom}(${nameTex(P.name)}, ${x})`
              )
          },
          {
            label: 'Hom into',
            tex: '\\operatorname{Hom}($, #)',
            make: (o, add, ask, { other: P }) =>
              functor(
                o,
                add,
                x => `Hom(${x}, ${P.v})`,
                `Hom(${o.v}, ${P.v})`,
                x => `\\operatorname{Hom}(${x}, ${nameTex(P.name)})`,
                true
              )
          }
        ]
      }
    ]
  };
  // the two modules and the map after applying a functor. The modules are the source and target that Macaulay2 gives the new map
  const functor = (o, add, F, f, tex, contra) => {
    const old = d => objects().find(x => x.kind === 'module' && x.def === d && !x.error);
    const mod = (which, x) => {
      const d = `${which}(${f})`;
      return old(d) || add('module', { def: d, ring: o.ring, from: tex(nameTex(x.name)) });
    };
    const M = mod('source', contra ? o.tgt : o.src);
    const N = o.src === o.tgt && !contra ? mod('target', o.tgt) : mod('target', contra ? o.src : o.tgt);
    return add('modmap', mapOf(M, N, `map(${N.v}, ${M.v}, matrix(${f}))`, { from: tex(nameTex(o.name)) }));
  };
  const submodule = (M, def, from) =>
    objects().find(x => x.kind === 'module' && x.def === def && !x.error) || submoduleObject(M, def, from);

  KINDS.complex = {
    label: 'Complex',
    names: 'CDFGEK',
    top: ['Homology', 'Betti table', 'Minimal complex', 'Dual'],
    auto: [],
    view: true,
    short: o =>
      o.data && o.data.mods.length < 9 && o.data.maps.every(m => m)
        ? o.data.mods
            .map(m =>
              m.t === 'free' ? (m.d.length ? `${nameTex(o.ring.name)}^{${m.d.length}}` : '0') : '\\cdot'
            )
            .join(' \\leftarrow ')
        : '\\cdots',
    ways: [
      {
        label: 'Free resolution',
        fields: [object('M', 'Of', ['module', 'ideal'], { ok: alg })],
        make: f => ({
          def: resolution(f.M, f.M.kind === 'ideal' ? `comodule ${f.M.v}` : f.M.v),
          ring: f.M.ring
        })
      },
      {
        label: 'Koszul complex',
        fields: [RING({ autos: [auto.Qxyz] }), text('m', 'Elements', 'x, y, z')],
        make: f => ({
          def: `${use(f.ring)}koszulComplex matrix(${f.ring.v}, {{${listIn(f.ring, f.m).join(', ')}}})`,
          ring: f.ring
        })
      },
      {
        label: 'Taylor complex',
        fields: [object('I', 'Monomial ideal', 'ideal', { ok: isPoly })],
        make: f => ({ def: `taylorComplex ${f.I.v}`, ring: f.I.ring })
      },
      {
        label: 'Two maps',
        fields: [object('A', '∂₁', 'matrix'), object('B', '∂₂', 'matrix')],
        make: f => {
          if (f.A.ring !== f.B.ring) throw new Bad('The two matrices should have entries in the same ring.');
          return {
            def: `complex {${f.A.v}, map(source ${f.A.v}, , ${f.B.v})}`,
            pre: `if numColumns ${f.A.v} != numRows ${f.B.v} then error "the sizes do not match"; if ${f.A.v} * ${f.B.v} != 0 then error "the product of the two matrices is not 0, so this is not a complex"`,
            ring: f.A.ring
          };
        }
      }
    ],
    groups: [
      {
        title: 'Compute',
        ops: [
          {
            label: 'Homology',
            code: '(C -> apply(toList((concentration C)#0 .. (concentration C)#1), i -> (i, prune HH_i C))) $',
            show: 'homology',
            say: '\\(H_i = \\ker \\partial_i / \\operatorname{im} \\partial_{i+1}\\).'
          },
          {
            label: 'Betti table',
            homog: true,
            when: overField,
            code: 'betti $',
            say: 'The entry in row \\(j\\) and column \\(i\\) is the number of generators of degree \\(i+j\\) in homological degree \\(i\\).'
          },
          {
            label: 'Minimal complex',
            homog: true,
            when: overField,
            code: 'minimize $',
            say: 'A smaller complex, homotopy equivalent to \\($\\), whose maps have no nonzero constant entries.'
          },
          {
            label: 'Dual',
            code: 'dual $',
            tex: '\\operatorname{Hom}($, %)',
            say: 'The transposed maps, in degrees of opposite sign.'
          }
        ]
      },
      {
        title: 'One homology module',
        num: '1',
        ops: [
          {
            label: 'Homology',
            code: 'prune HH_@ $',
            tex: 'H_{@}($)',
            say: '\\(\\ker \\partial_{@}\\) modulo the image of the next map.'
          }
        ]
      },
      {
        title: 'complex',
        other: { kinds: ['complex'], self: true },
        ops: [
          {
            label: 'Tensor product',
            code: '$ ** #',
            tex: '$ \\otimes #',
            say: 'In degree \\(n\\) it is \\(\\bigoplus_{i+j=n} $_i \\otimes #_j\\).'
          },
          { label: 'Direct sum', code: '$ ++ #', tex: '$ \\oplus #', say: '' }
        ]
      },
      {
        title: 'module',
        other: { kinds: ['module'] },
        ops: [
          {
            label: 'Tensor with it',
            code: '(C -> apply(toList((concentration C)#0 .. (concentration C)#1), i -> (i, prune HH_i C))) ($ ** #)',
            show: 'homology',
            tex: 'H($ \\otimes #)',
            say: 'The homology after tensoring. When \\($\\) is a free resolution, this is \\(\\operatorname{Tor}\\).'
          }
        ]
      }
    ]
  };
  AREAS.push({
    label: 'Linear algebra and modules',
    kinds: ['matrix', 'vec', 'module', 'modmap', 'complex']
  });
  EXAMPLES.push(
    {
      label: 'Fibers of a module',
      make: (add, run, views) => {
        views.module = 'primes';
        const r = add('ring', auto.Qxy.make());
        const m = add('module', { def: `use ${r.v}; coker matrix(${r.v}, {{x, 0}, {0, y}})`, ring: r });
        run(m, '');
      }
    },
    {
      label: 'Kernel and image of a module map',
      make: (add, run) => {
        const r = add('ring', auto.Qxy.make());
        const m = add('module', { def: `${r.v}^2`, ring: r });
        const n = add('module', { def: `${r.v}^1`, ring: r });
        const f = add(
          'modmap',
          mapOf(m, n, `use ${r.v}; map(${n.v}, ${m.v}, transpose matrix(${r.v}, {{x}, {y}}))`)
        );
        run(f, '');
      }
    },
    {
      label: 'Abelian group from relations',
      make: (add, run) => {
        const z = add('ring', auto.Z.make());
        const m = add('module', { def: `coker matrix(${z.v}, {{4, 0, 2}, {0, 6, 2}, {0, 0, 0}})`, ring: z });
        run(m, 'Invariant factors');
      }
    },
    {
      label: 'Canonical forms of a matrix',
      make: (add, run) => {
        const q = add('field', auto.Q.make());
        const a = add('matrix', { def: `matrix(${q.v}, {{2, 1, 0}, {0, 2, 0}, {0, 0, 3}})`, ring: q });
        run.later(a, ['Jordan form', 'Rational canonical form', 'Invariant factors']);
      }
    }
  );
})();
