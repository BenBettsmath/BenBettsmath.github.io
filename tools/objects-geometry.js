// Affine and projective varieties over a field. A variety is stored as the ideal of its equations.
(() => {
  const proj = need(o => o.proj, 'This needs a projective variety.');
  const aff = need(o => !o.proj, 'This needs an affine variety.');
  const n = o => o.ring.vars.length - (o.proj ? 1 : 0);
  const fp = need(o => o.ring.coef.type === 'Fp', 'This needs coefficients in \\(\\mathbb{Z}/p\\).');
  const space = o => `\\mathbb{${o.proj ? 'P' : 'A'}}^{${n(o)}}`;
  const point = input(
    o => 'like ' + (o.proj ? '1, ' + Array(n(o)).fill(0).join(', ') : Array(n(o)).fill(0).join(', ')),
    (o, s) => {
      const L = s
        .replace(/[()]/g, '')
        .split(/[,:]/)
        .map(t => poly(t, o.ring.coef.field ? o.ring.coef.field.vars : []));
      if (L.length !== o.ring.vars.length)
        throw new Bad(`Enter ${o.ring.vars.length} coordinates, separated by commas.`);
      return `{${L.join(', ')}}`;
    }
  );

  // a form for equations in a chosen ring
  const eqs = (label, autos, isProj) => ({
    label,
    fields: [
      object('ring', isProj ? 'Homogeneous coordinates in' : 'Coordinates in', 'ring', { ok: isPoly, autos }),
      text('f', 'Equations', '', f =>
        isProj
          ? f.ring && letters(f.ring).includes('w')
            ? 'like xw - yz'
            : 'like y^2z - x^3'
          : 'like y^2 - x^3'
      )
    ],
    make: f => ({
      def: `${use(f.ring)}ideal(${listIn(f.ring, f.f).join(', ')})`,
      ring: f.ring,
      proj: isProj,
      post: isProj ? 'homog o@' : undefined
    })
  });
  const rel = o => (o.proj ? `saturate(~, ideal vars §)` : '~');
  const clean = (o, code) => rel(o).replace('~', code);
  // (x_0, ..., x_n) has no points in projective space, so it does not count as a component
  const comps = o => (o.proj ? 'inOrder select(minimalPrimes $, P -> dim P > 0)' : 'inOrder minimalPrimes $');
  KINDS.variety = {
    label: 'Variety',
    names: 'XYZVWC',
    top: [
      'Dimension',
      'Degree',
      'Irreducible',
      'Components',
      'Smooth',
      'Singular locus',
      'Arithmetic genus',
      'Hilbert polynomial',
      'Ideal of the variety'
    ],
    auto: ['Dimension', 'Degree', 'Irreducible', 'Smooth'],
    tex: o => (o.data ? varietyTex(o.data, o) : '\\cdots'),
    ways: [
      eqs('Affine', [auto.Qxyz, auto.Qxy], false),
      eqs('Projective', [auto.Qxyzw, auto.Qxyz], true),
      {
        label: 'Closure of an image',
        fields: [object('f', 'Ring map', 'ringmap', { ok: o => isPoly(o.ring) })],
        make: f => ({ def: `kernel ${f.f.v}`, ring: f.f.ring, proj: false })
      }
    ],
    groups: [
      {
        title: 'Compute',
        ops: [
          {
            label: 'Dimension',
            code: o => (proj(o) ? 'dim $ - 1' : 'dim $'),
            say: 'The largest dimension of a component. The empty set has dimension \\(-1\\).'
          },
          {
            label: 'Degree',
            when: proj,
            code: 'degree $',
            say: 'For a variety of dimension \\(d\\) with the ideal shown, the number of points in which it meets \\(d\\) general hyperplanes over an algebraically closed field, counted with multiplicity.'
          },
          {
            label: 'Components',
            place: true,
            code: o => comps(o),
            as: 'variety',
            say: o =>
              `The irreducible components over \\(${o.ring.coef.field ? nameTex(o.ring.coef.field.name) : o.ring.coef.tex}\\). They can split further over a larger field.`
          },
          {
            label: 'Ideal of the variety',
            code: 'radical $',
            tex: 'I($)',
            say: 'By the Nullstellensatz, the polynomials that vanish on \\($\\) over an algebraic closure form the radical of the ideal of the equations.'
          },
          {
            label: 'Hilbert polynomial',
            when: proj,
            code: 'hilbertPolynomial(comodule $, Projective => false)',
            say: 'For large \\(i\\), its value at \\(i\\) is the dimension of the part of the coordinate ring in degree \\(i\\).'
          },
          {
            label: 'Arithmetic genus',
            when: proj,
            code: 'genus $',
            say: '\\((-1)^d (P(0) - 1)\\), where \\(d\\) is the dimension and \\(P\\) is the Hilbert polynomial. For a smooth curve that is connected over an algebraic closure this is the genus.'
          }
        ]
      },
      {
        title: 'Properties',
        ops: [
          {
            label: 'irreducible?',
            why: async (yes, q, o) => {
              const L = await q(comps(o));
              return yes
                ? ''
                : L.length
                  ? `\\(${L.map(x => 'V' + x).join(' \\cup ')}\\)`
                  : '\\(\\varnothing\\)';
            },
            code: o => `#(${comps(o)}) == 1`,
            say: 'It is not a union of two smaller varieties over this field.'
          },
          {
            label: 'smooth?',
            why: async (yes, q, o) => {
              const [J] = await q(clean(o, 'singularIdeal $'));
              return yes ? '' : `\\(\\operatorname{Sing} = V${J}\\)`;
            },
            code: o => (proj(o) ? 'dim singularIdeal $ <= 0' : 'singularIdeal $ == ideal(1_§)'),
            say: 'It has no singular points, also over larger fields.'
          },
          {
            label: 'empty?',
            why: async (yes, q, o) => {
              if (!yes) return '';
              if (!proj(o)) {
                const L = await q('combination(1_§, $)');
                return `\\(1 = ${plusWhy(L)}\\)`;
              }
              const [n] = await q('(n := 1; while not isSubset((ideal vars §)^n, $) do n = n+1; {n})').catch(
                () => []
              );
              return n ? `\\((${varsTex(o.ring.vars)})^{${n}} \\subseteq I\\)` : '';
            },
            code: o => (proj(o) ? 'dim $ <= 0' : '$ == ideal(1_§)'),
            say: 'The equations have no common solution, also over larger fields.'
          }
        ]
      },
      {
        title: 'Singular points',
        ops: [
          {
            label: 'Singular locus',
            code: o => clean(o, 'singularIdeal $'),
            as: 'variety',
            tex: '\\operatorname{Sing} $',
            say: 'The points where two components meet, and the points of a component where the Jacobian matrix has rank less than the codimension of that component.'
          }
        ]
      },
      {
        title: 'A point',
        input: point,
        ops: [
          {
            label: 'Tangent space',
            code: o => `tangentSpace($, ~, ${proj(o)})`,
            show: 'tangent',
            tex: 'T_{p} $',
            say: 'The kernel of the Jacobian matrix at the point. The point is smooth when its dimension equals the dimension of \\($\\) there, and otherwise it is singular.'
          }
        ]
      },
      {
        title: 'Points',
        when: fp,
        ops: [
          {
            label: 'Points over the field',
            code: o =>
              `apply(rationalPoints($, ${proj(o)}), v -> demark(${proj(o) ? '" : "' : '", "'}, apply(v, toString)))`,
            show: 'points',
            say: 'The solutions with coordinates in this field, found by trying every point.'
          }
        ]
      },
      {
        title: 'Project away variables',
        when: o => aff(o) && o.ring.vars.length > 1,
        need: 'This needs an affine variety in at least two variables.',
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
            label: 'Project',
            code: 'eliminate(~, $)',
            as: 'ideal',
            tex: '\\text{Eliminate } ~',
            say: 'Equations in the other variables for the closure of the projection.'
          }
        ]
      },
      {
        title: 'variety',
        other: { kinds: ['variety'], match: (x, o) => x.ring === o.ring && x.proj === o.proj },
        ops: [
          {
            label: 'Union',
            quick: true,
            code: 'intersect($, #)',
            as: 'variety',
            tex: '$ \\cup #',
            say: 'Its ideal is the intersection of the ideals.'
          },
          {
            label: 'Intersection',
            quick: true,
            code: o => clean(o, '($ + #)'),
            as: 'variety',
            tex: '$ \\cap #',
            say: 'Its equations are those of both varieties.'
          },
          {
            label: 'Intersection degree',
            when: proj,
            code: '(J -> if dim J <= 0 then 0 else degree J) ($ + #)',
            tex: '\\deg ($ \\cap #)',
            say: 'Counted with multiplicity. For two plane curves with no common component, Bézout’s theorem says that this is the product of the degrees.'
          },
          {
            label: 'Contained in it?',
            why: async (yes, q) => {
              if (yes) return '';
              const [f] = await q('notContained(#, radical $)');
              return `\\(${f} = 0\\) on \\(#\\), not on \\($\\)`;
            },
            code: 'isSubset(#, radical $)',
            tex: '$ \\subseteq #\\,?',
            say: 'Every equation of \\(#\\) vanishes on \\($\\).'
          },
          {
            label: 'Remove it',
            code: o => clean(o, 'saturate($, #)'),
            as: 'variety',
            tex: '\\overline{$ \\setminus #}',
            say: 'The closure of the points of \\($\\) that are not in \\(#\\).'
          }
        ]
      },
      {
        title: 'Make a new object',
        ops: [
          {
            label: 'Its ideal',
            also: o => `\\(I(${nameTex(o.name)})\\)`,
            make: o => oneIdeal(o.ring, `radical ${o.v}`)
          },
          {
            label: 'Coordinate ring',
            also: 'coordinate ring',
            make: async (o, add) => add('ring', quotientRing(await oneIdeal(o.ring, `radical ${o.v}`)))
          },
          {
            label: 'Projective closure',
            when: aff,
            make: (o, add) => {
              const v = o.ring.vars.map(x => x.split('_')[0]);
              const h = [...'whtuvzsabc'].find(
                c => !v.includes(c) && !(o.ring.coef.field && o.ring.coef.field.vars.includes(c))
              );
              const S = add('ring', polyRing([...o.ring.vars, h], o.ring.coef));
              return add('variety', { def: `projectiveClosure(${o.v}, ${S.v})`, ring: S, proj: true });
            }
          }
        ]
      }
    ]
  };
  // what we can do with the ideal of the equations, without going to it first
  window.varietyTex = (d, o) =>
    d.g.some(x => x === '1') ? '\\varnothing' : `V${gensTex(d.g)} \\subseteq ${space(o)}`;
  AREAS.push({ label: 'Geometry', kinds: ['variety'] });
  EXAMPLES.push(
    {
      label: 'Twisted cubic',
      make: (add, run) => {
        const r = add('ring', auto.Qxyzw.make());
        const x = add('variety', {
          def: `use ${r.v}; ideal(x*z-y^2, x*w-y*z, y*w-z^2)`,
          ring: r,
          proj: true
        });
        run(x, 'Degree');
        run(x, 'Arithmetic genus');
        run(x, 'smooth?');
      }
    },
    {
      label: 'Cuspidal cubic',
      make: (add, run) => {
        const r = add('ring', auto.Qxy.make());
        const x = add('variety', { def: `use ${r.v}; ideal(y^2-x^3)`, ring: r, proj: false });
        run(x, 'Singular locus');
      }
    }
  );
})();
