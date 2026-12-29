// Division algorithms, powers, semidirect products, preimages, and submodules of one module. These add options to the objects of the other files.
(() => {
  const G = Groups;

  const steps = L => ({ t: 'steps', l: L });
  const fieldy = need(o => overField(o) && isPoly(o), 'This needs a polynomial ring over a field.');
  const only = o =>
    o.ring.vars.filter(v =>
      new RegExp(`(^|[^A-Za-z\\\\])${v.replace(/_(\d+)/, '_\\{$1\\}')}`).test((o.data || {}).v || '')
    );
  const one = need(
    (o, g) => isPoly(o) && new Set([...only(o), ...(g ? only(g) : [])]).size < 2,
    'This needs polynomials in the same single variable, over a field.'
  );
  const wrap = s => (/^[^+\-]*$/.test(s) ? s : `(${s})`);
  const find = (k, t) => KINDS[k].groups.find(g => g.title === t && (!g.other || g.other.kinds[0] === k));
  const join = L => L.filter(Boolean).join(' + ').replace(/\+ -/g, '- ') || '0';
  const dot = (a, b) =>
    a === '0' ? '' : a === '1' ? wrap(b) : a === '-1' ? '-' + wrap(b) : `${wrap(a)}\\,${wrap(b)}`;
  const listOf = a => {
    if (a.error) throw new Bad(a.error);
    return a.data.l.map(x => (x.l ? x.l.map(y => y.v) : x.v));
  };

  // ---------- division ----------
  find('polynomial', 'polynomial').ops.push(
    {
      label: 'Division with remainder',
      when: one,
      tex: '$ = q \\cdot # + r',
      run: async (o, { other: g, ask }) => {
        const [q, r] = listOf(
          await ask(
            `if ${g.v} == 0 then error "we cannot divide by 0" else {${o.v} // ${g.v}, ${o.v} % ${g.v}}`
          )
        );
        return texAnswer(
          `${nameTex(o.name)} = ${q === '0' ? '0 \\cdot ' : q === '1' ? '' : wrap(q) + '\\,'}${nameTex(g.name)} + ${wrap(r)}`
        );
      },
      say: 'With \\(r = 0\\) or \\(r\\) of smaller degree than \\(#\\).'
    },
    {
      label: 'Euclidean algorithm',
      when: one,
      tex: '\\gcd($, #) \\text{ step by step}',
      run: async (o, { other: g, ask }) => {
        const L = listOf(
          await ask(
            `(a := ${o.v}; b := ${g.v}; L := {}; while b != 0 do (L = append(L, {a, a // b, b, a % b}); (a, b) = (b, a % b)); append(L, {a, a, a, a}))`
          )
        );
        const d = L.pop()[0];
        return steps([
          ...L.map(
            ([a, q, b, r]) =>
              `${a} = ${q === '1' ? '' : wrap(q) + '\\cdot'} ${wrap(b)} ${r === '0' ? '+ 0' : /^-/.test(r) && wrap(r.slice(1)) === r.slice(1) ? r : '+ ' + r}`
          ),
          `\\gcd = ${d}\\ \\text{up to a constant}`
        ]);
      },
      say: 'We divide again and again. The last remainder that is not \\(0\\) is a greatest common divisor.'
    },
    {
      label: 'GCD as a combination',
      when: one,
      tex: '\\gcd($, #) = s\\,$ + t\\,#',
      run: async (o, { other: g, ask }) => {
        const [d, s, t] = listOf(
          await ask(
            `(A := matrix{{${o.v}, ${g.v}}}; d := (gens gb ideal A)_(0,0); c := (d * id_(target A)) // A; {d, c_(0,0), c_(1,0)})`
          )
        );
        return texAnswer(`${d} = ${join([dot(s, nameTex(o.name)), dot(t, nameTex(g.name))])}`);
      },
      say: 'By Bézout, the monic greatest common divisor is a combination of \\($\\) and \\(#\\).'
    },
    {
      label: 'Common multiple',
      when: fieldy,
      tex: '\\operatorname{lcm}($, #)',
      code: '(intersect(ideal $, ideal #))_0',
      as: 'polynomial',
      say: 'A generator of \\(($) \\cap (#)\\).'
    }
  );
  KINDS.polynomial.groups.splice(
    -1,
    0,
    {
      title: 'ideal',
      other: { kinds: ['ideal'], match: (x, o) => x.ring === o.ring },
      ops: [
        {
          label: 'Division by the ideal',
          when: fieldy,
          tex: '$ = \\sum q_i g_i + r,\\ g_i \\in #',
          run: async (o, { other: I, ask }) => {
            const [g, q, r] = listOf(
              await ask(
                `(B := gens gb ${I.v}; M := matrix{{${o.v}}}; {flatten entries B, flatten entries (M // B), {${o.v} % ${I.v}}})`
              )
            );
            return texAnswer(
              `${nameTex(o.name)} = ${join([...g.map((x, i) => (q[i] === '0' ? '' : dot(q[i], x))), r[0] === '0' && g.some((x, i) => q[i] !== '0') ? '' : wrap(r[0])])}`
            );
          },
          say: 'We divide by a Gröbner basis of \\(#\\), so the remainder does not depend on the choices. It is \\(0\\) exactly when \\($ \\in #\\).'
        },
        { label: 'Is it in the ideal?', code: '$ % # == 0', tex: '$ \\in #\\,?', say: '' }
      ]
    },
    {
      title: 'Powers',
      num: '2',
      ops: [{ label: 'Power', code: '$^@', as: 'polynomial', tex: '$^{@}', say: '' }]
    }
  );
  const ints = (s, k) => {
    const L = s.split(/[,\s]+/).filter(Boolean);
    if (L.length !== k || L.some(x => !/^-?\d{1,60}$/.test(x)))
      throw new Bad(`Enter ${k} whole numbers, separated by a comma.`);
    return L.map(BigInt);
  };
  KINDS.ring.groups.splice(-1, 0, {
    title: 'Two integers',
    when: o => o.type === 'Z',
    input: input('like 252, 198', (o, s) => ints(s, 2)),
    ops: [
      {
        label: 'Division with remainder',
        tex: '~: \\ a = qb + r',
        run: (o, { text: [a, b] }) => {
          if (!b) throw new Bad('We cannot divide by 0.');
          let r = a % b;
          if (r < 0n) r += b < 0n ? -b : b;
          return texAnswer(`${a} = ${(a - r) / b} \\cdot ${b < 0n ? `(${b})` : b} + ${r}`);
        },
        say: 'With \\(0 \\le r < |b|\\).'
      },
      {
        label: 'Euclidean algorithm',
        tex: '\\gcd(~)',
        run: (o, { text: [a, b] }) => {
          let [x, y] = [a < 0n ? -a : a, b < 0n ? -b : b];
          const [m, n] = [x, y];
          const L = [];
          let [s, t, u, v] = [1n, 0n, 0n, 1n];
          while (y) {
            const q = x / y;
            const r = x % y;
            L.push(`${x} = ${q} \\cdot ${y} + ${r}`);
            [x, y] = [y, r];
            [s, t, u, v] = [u, v, s - q * u, t - q * v];
          }
          const z = k => (k < 0n ? `(${k})` : k);
          return steps([...L, `${x} = ${z(s)} \\cdot ${m} + ${z(t)} \\cdot ${n}`]);
        },
        say: 'We divide again and again. The last remainder that is not \\(0\\) is the greatest common divisor, and going back gives it as a combination.'
      }
    ]
  });

  // ---------- notes on answers ----------
  for (const k in KINDS)
    for (const g of KINDS[k].groups)
      for (const op of g.ops) {
        if (op.label === 'Free resolution' && !op.why && op.code)
          op.why = async (d, q, o) =>
            (await q(`{toString isHomogeneous ${o.v}}`))[0] === 'false'
              ? 'not minimal, since the input is not homogeneous'
              : '';
        if (/^Taylor complex/.test(op.label) && !op.when) {
          op.when = need(
            o => o.kind !== 'ideal' || (!!o.data && (o.data.g || []).every(x => !/[+]|.-/.test(x))),
            'This needs generators that are monomials.'
          );
        }
      }
  // ---------- powers ----------
  KINDS.module.groups.push(
    {
      title: 'Powers',
      num: '2',
      ops: [
        { label: 'Direct sum of copies', code: 'directSum toList(@ : $)', tex: '$^{@}', say: '' },
        { label: 'Tensor power', code: 'prune fold(tensor, toList(@ : $))', tex: '$^{\\otimes @}', say: '' },
        {
          label: 'Exterior power',
          code: 'prune exteriorPower(@, $)',
          tex: '\\textstyle\\bigwedge^{@} $',
          say: ''
        },
        {
          label: 'Symmetric power',
          code: 'prune coker symmetricPowerRelations(@, presentation $)',
          tex: '\\operatorname{Sym}^{@} $',
          say: ''
        }
      ]
    },
    {
      title: 'submodule of the same module',
      other: { kinds: ['module'], match: (x, o) => !!o.inside && x.inside === o.inside },
      ops: [
        { label: 'Sum', inside: o => o.inside, code: '$ + #', tex: '$ + #', say: '' },
        { label: 'Intersection', inside: o => o.inside, code: 'intersect($, #)', tex: '$ \\cap #', say: '' },
        {
          label: 'Quotient',
          code: '$ : #',
          tex: '$ : #',
          say: 'All \\(f \\in %\\) with \\(f# \\subseteq $\\).'
        }
      ]
    }
  );

  // ---------- groups ----------
  // all semidirect products of N by H, up to isomorphism: one for each homomorphism from H to Aut(N)
  function semidirects(N, H) {
    if (N.n * H.n > 400) throw new Bad('At most \\(400\\) elements here.');
    const A = G.automorphisms(N);
    const S = G.homs(H, A, { cap: 60000 });
    const gens = N.gens;
    const img = A.n > 1 ? autos(N, A) : [G.all(N)];
    const out = [];
    const key = g =>
      `${G.classes(g).length},${G.center(g).length},${[...g.ord].sort((a, b) => a - b).join()}`;
    for (const f of S) {
      const K = new G.Group(
        N.n * H.n,
        (x, y) => {
          const a = x % N.n;
          const b = (x - a) / N.n;
          const c = y % N.n;
          const d = (y - c) / N.n;
          return N.mul(a, img[f[b]][c]) + N.n * H.mul(b, d);
        },
        {
          gens: [...gens, ...H.gens.map(h => h * N.n)],
          lab: x => {
            const a = x % N.n;
            const b = (x - a) / N.n;
            return `(${N.label(a)}, ${H.label(b)})`;
          }
        }
      );
      const k = key(K);
      if (!out.some(q => q.k === k && G.isomorphic(q.K, K))) out.push({ K, k });
      if (out.length > 24) break;
    }
    return out.map(q => q.K);
  }
  function autos(N, A) {
    // the automorphisms as maps, in the order of the group A
    const all = G.homs(N, N, { iso: true, cap: 400000 });
    const id = a => a.findIndex((x, i) => x !== i) < 0;
    all.sort((a, b) => (id(a) ? -1 : id(b) ? 1 : 0));
    return all;
  }
  find('group', 'group').ops.push({
    label: 'Semidirect products',
    tex: '$ \\rtimes #',
    run: (o, { other: h }) => ({ t: 'groups', l: semidirects(o.g, h.g) }),
    say: 'One for each action of \\(#\\) on \\($\\) by automorphisms, up to isomorphism.'
  });
  KINDS.group.groups.splice(
    -2,
    0,
    {
      title: 'subgroup of it',
      other: { kinds: ['group'], match: (x, o) => x.g.parent === o.g },
      ops: [
        {
          label: 'Quotient',
          tex: '$/#',
          when: (o, x) => !x || G.isNormal(o.g, x.g.emb),
          need: 'This needs a normal subgroup.',
          run: (o, { other: h }) => ({ t: 'group', g: G.quotient(o.g, h.g.emb, '', nameTex(h.name)) }),
          say: 'The cosets of \\(#\\).'
        },
        {
          label: 'Normalizer',
          tex: 'N_{$}(#)',
          run: (o, { other: h }) => ({ t: 'group', g: G.sub(o.g, G.normalizer(o.g, h.g.emb)) }),
          say: ''
        },
        {
          label: 'Centralizer',
          tex: 'C_{$}(#)',
          run: (o, { other: h }) => ({ t: 'group', g: G.sub(o.g, G.centralizer(o.g, h.g.emb)) }),
          say: ''
        }
      ]
    },
    {
      title: 'Powers',
      num: '2',
      ops: [
        {
          label: 'Direct power',
          tex: '$^{@}',
          run: (o, { n }) => {
            n = whole(n, 0, 12, 'The power');
            if (o.g.n ** n > 2000) throw new Bad('At most \\(2000\\) elements here.');
            let g = G.cyclic(1);
            for (let i = 0; i < n; i++) g = i ? G.product(g, o.g) : o.g;
            return { t: 'group', g };
          },
          say: ''
        }
      ]
    }
  );

  // ---------- projective space ----------
  const V = KINDS.variety.groups;
  const varIn = input(
    o => 'like ' + o.ring.vars[0].replace('_', ''),
    (o, s) => {
      const v = readVars(s);
      if (v.length !== 1 || !o.ring.vars.includes(v[0]))
        throw new Bad(`Enter one of ${o.ring.vars.map(x => x.replace('_', '')).join(', ')}.`);
      return v[0];
    }
  );
  const projective = need(o => o.proj && o.ring.vars.length > 1, 'This needs a projective variety.');
  const affine = need(o => !o.proj, 'This needs an affine variety.');
  V.splice(
    -1,
    0,
    {
      title: 'Affine chart',
      when: projective,
      input: varIn,
      ops: [
        {
          label: 'Chart where a variable is 1',
          tex: '$ \\cap \\{~ = 1\\}',
          make: (o, add, ask, { text: v }) => {
            const W = o.ring.vars;
            const S = add(
              'ring',
              polyRing(
                W.filter(x => x !== v),
                o.ring.coef
              )
            );
            let i = 0;
            return add('variety', {
              def: `(map(${S.v}, ${o.ring.v}, {${W.map(x => (x === v ? `1_${S.v}` : `${S.v}_${i++}`)).join(', ')}})) ${o.v}`,
              ring: S,
              proj: false
            });
          }
        }
      ]
    },
    {
      title: 'At infinity',
      ops: [
        {
          label: 'Points at infinity',
          when: affine,
          tex: '\\overline{$} \\setminus $',
          make: (o, add) => {
            const v = o.ring.vars.map(x => x.split('_')[0]);
            const h = [...'whtuvzsabc'].find(
              c => !v.includes(c) && !(o.ring.coef.field && o.ring.coef.field.vars.includes(c))
            );
            const S = add('ring', polyRing([...o.ring.vars, h], o.ring.coef));
            return add('variety', {
              def: `radical(projectiveClosure(${o.v}, ${S.v}) + ideal(${S.v}_${o.ring.vars.length}))`,
              ring: S,
              proj: true,
              from: `\\overline{${nameTex(o.name)}} \\cap \\{${h} = 0\\}`
            });
          },
          say: 'The points that the projective closure adds.'
        }
      ]
    }
  );
  // ---------- preimages ----------
  const list = L => L.join(',\\ ');
  KINDS.hom.groups.push({
    title: 'Preimage of elements',
    input: input(
      o => 'like ' + o.H.g.plain(o.H.g.gens[0] || 0),
      (o, s) => G.elements(o.H.g, s)
    ),
    ops: [
      {
        label: 'Preimage',
        tex: '$^{-1}(\\{~\\})',
        run: (o, { text: s }) => {
          const L = G.all(o.G.g).filter(x => s.includes(o.map[x]));
          return texAnswer(
            !L.length
              ? '\\varnothing'
              : L.length > 40
                ? `${L.length} \\text{ elements}`
                : `\\{${list(L.map(x => o.G.g.label(x)))}\\}`
          );
        },
        say: 'All elements sent to one of these. When it is not empty, the preimage of one element is a coset of the kernel.'
      }
    ]
  });
  KINDS.modmap.groups.push({
    title: 'Preimage of what these generate',
    input: input(
      o => {
        const d = o.tgt.data;
        const n = !d ? 1 : d.t === 'free' ? d.d.length : d.g ? d.g.c : d.r.r;
        return 'like ' + ['1', ...Array(Math.max(0, n - 1)).fill('0')].join(', ');
      },
      (o, s) => `transpose ${matrixIn(o.ring, s.replace(/;/g, '\n'))}`
    ),
    ops: [
      {
        label: 'Preimage',
        inside: o => o.src,
        code: o => `preimageOfSubmodule($, image map(${o.tgt.v}, , ~))`,
        tex: '$^{-1}(\\langle ~ \\rangle)',
        say: 'All elements sent into the submodule generated by these.'
      }
    ]
  });
  KINDS.ringmap.groups.push(
    {
      title: 'Preimage of the ideal generated by',
      input: input(
        o => 'like ' + ((o.to.vars || ['x'])[0] || '2').replace('_', ''),
        (o, s) => `ideal(${listIn(o.to, s).join(', ')})`
      ),
      ops: [
        {
          label: 'Preimage',
          code: o => `(${use(o.to).replace(/; $/, '') || 'null'}; I := ~; ${use(o.ring)}preimage($, I))`,
          tex: '$^{-1}((~))',
          say: 'All \\(f\\) sent into this ideal.'
        }
      ]
    },
    {
      title: 'variety over the second ring',
      other: { kinds: ['variety'], match: (x, o) => x.ring === o.to && !x.proj },
      ops: [
        {
          label: 'Closure of its image',
          code: 'preimage($, #)',
          as: 'variety',
          tex: '\\overline{$^{*}(#)}',
          say: 'A ring map gives a map of varieties in the other direction. This is the closure of the image of \\(#\\).'
        }
      ]
    },
    {
      title: 'variety over the first ring',
      other: { kinds: ['variety'], match: (x, o) => x.ring === o.ring && !x.proj },
      ops: [
        {
          label: 'Its preimage',
          code: '$(#)',
          as: 'variety',
          into: o => o.to,
          tex: '($^{*})^{-1}(#)',
          say: 'The points that the map of varieties sends into \\(#\\).'
        }
      ]
    }
  );

  // ---------- basic invariants and constructions ----------
  const more = (kind, title, ops, before) => {
    const L = KINDS[kind].groups;
    const at = L.find(g => g.title === title && !g.other && !g.input && !g.num);
    if (at) at.ops.push(...ops);
    else L.splice(before === undefined ? -1 : before, 0, { title, ops });
  };
  const quotR = need(o => o.type === 'quot' && isPoly(o.quot), 'This needs a quotient of a polynomial ring.');
  const plainP = need(o => isPoly(o), 'This needs a polynomial ring over a field.');
  const alone = letters =>
    ['t', 's', 'u', 'w', 'q'].find(
      x => !letters.some(v => v[0] === x) && !objects().some(y => y.name === x)
    ) || 't';
  // a ring given as a quotient of P = K[new variables, old variables]. code(P) is the ideal of P
  async function presented(B, k, code, add, from) {
    const v = alone(B.vars);
    const P = add(
      'ring',
      polyRing([...Array.from({ length: k }, (_, i) => `${v}_${i + 1}`), ...B.vars], B.coef)
    );
    const S = add('ring', quotientRing(add('ideal', { def: code(P), ring: P })));
    S.from = from;
    return S;
  }
  const numberFrom = async (ask, c) => {
    const a = await ask(c);
    if (a.error) throw new Bad(a.error);
    return +a.data.v;
  };

  more('ring', 'Properties', [
    {
      label: 'regular?',
      when: overField,
      code: o => (o.quot ? `singularIdeal ideal ${o.v} == 1` : '(ring 1_$; true)'),
      say: 'All local rings are regular. For a quotient of a polynomial ring this is the Jacobian criterion.'
    },
    {
      label: 'complete intersection?',
      homog: true,
      when: overField,
      code: o => (o.quot ? `(I := ideal ${o.v}; numgens trim I == codim I)` : '(ring 1_$; true)'),
      say: 'The defining ideal is generated by a regular sequence. Its length is the height of the ideal.'
    }
  ]);
  more(
    'ring',
    'Structure',
    [
      {
        label: 'Depth',
        homog: true,
        when: overField,
        code: o => (o.quot ? `(numgens ${o.v} - pdim comodule ideal ${o.v})` : 'numgens $'),
        say: 'The length of a longest regular sequence of elements without constant term.'
      },
      {
        label: 'Noether normalization',
        when: quotR,
        code: 'noetherParameters ideal $',
        say: 'Algebraically independent elements such that the ring is a finite module over the polynomial ring that they generate.'
      },
      {
        label: 'Normalization',
        when: quotR,
        make: async (o, add, ask) => {
          const k = await numberFrom(
            ask,
            `(B0 := (flattenRing target icMap ${o.v})#0; numgens B0 - numgens ${o.v})`
          );
          if (!k) throw new Bad(`\\(${nameOf(o)}\\) is normal already.`);
          return presented(
            o.quot.ring,
            k,
            P =>
              `(B0 := (flattenRing target icMap ${o.v})#0; (map(${P.v}, ambient B0, gens ${P.v})) ideal B0)`,
            add,
            `\\text{normalization of } ${nameOf(o)}`
          );
        },
        say: ''
      },
      {
        label: 'Kähler differentials',
        when: overField,
        make: (o, add) =>
          add('module', {
            def: o.quot ? `prune coker(${o.v} ** jacobian ideal ${o.v})` : `${o.v}^${o.vars.length}`,
            ring: o,
            uses: [o],
            from: `\\Omega_{${nameOf(o)}}`
          })
      },
      {
        label: 'Canonical module',
        when: quotR,
        make: (o, add) =>
          add('module', {
            def: `(I := ideal ${o.v}; S := ring I; prune(Ext^(codim I)(comodule I, if isHomogeneous I then S^{-sum(gens S, x -> first degree x)} else S^1) ** ${o.v}))`,
            ring: o,
            uses: [o],
            from: `\\omega_{${nameOf(o)}}`
          })
      }
    ],
    3
  );

  more('ideal', 'Integral closure and blow-ups', [
    {
      label: 'Integral closure',
      when: plainP,
      code: 'integralClosure $',
      tex: '\\overline{$}',
      say: 'The elements \\(f\\) with an equation \\(f^n + a_1 f^{n-1} + \\dots + a_n = 0\\) where \\(a_i \\in $^i\\).'
    },
    {
      label: 'Analytic spread',
      when: plainP,
      code: 'analyticSpread $',
      tex: '\\ell($)',
      say: 'The dimension of \\(\\bigoplus_n $^n/\\mathfrak{m}$^n\\), where \\(\\mathfrak{m}\\) is generated by the variables.'
    },
    ...[
      ['Rees algebra', '%[$t]', ''],
      ['Associated graded ring', '\\operatorname{gr}_{$}(%)', ' + J']
    ].map(([label, tex, plus]) => ({
      label,
      tex,
      when: plainP,
      make: async (o, add) => {
        const k = o.data.g.length;
        return presented(
          o.ring,
          k,
          P =>
            `(E := reesIdeal ${o.v}; F := flattenRing ring E; I0 := (map(${P.v}, F#0, gens ${P.v})) (F#1 E); J := (map(${P.v}, ${o.ring.v}, (gens ${P.v})_{${k}..${k + o.ring.vars.length - 1}})) ${o.v}; I0${plus})`,
          add,
          tex.replace(/%/g, () => nameOf(o.ring)).replace(/\$/g, () => nameOf(o))
        );
      }
    }))
  ]);

  KINDS.polynomial.groups.splice(-1, 0, {
    title: 'Value at a point',
    input: input(
      o => 'like ' + o.ring.vars.map((_, i) => i + 1).join(', '),
      (o, s) => {
        const L = s
          .replace(/[()]/g, '')
          .split(',')
          .map(t => t.trim())
          .filter(Boolean);
        if (L.length !== o.ring.vars.length)
          throw new Bad(`Enter ${plural(o.ring.vars.length, 'value')}, separated by commas.`);
        return L.map(t => elementOf(o.ring, t)).join(', ');
      }
    ),
    ops: [
      {
        label: 'Evaluate',
        when: o => o.ring.vars.length > 0,
        code: 'substitute($, matrix{{~}})',
        as: 'polynomial',
        tex: '$(~)',
        say: 'We put these values, in the order of the variables. They can be polynomials.'
      }
    ]
  });
  more('polynomial', 'Make a new object', [
    {
      label: 'Ideal of the partial derivatives',
      when: o => o.ring.vars.length > 0,
      make: (o, add) => add('ideal', { def: `ideal jacobian matrix{{${o.v}}}`, ring: o.ring })
    }
  ]);

  const kx = need(
    o => (isPoly(o.ring) && isPoly(o.to)) || (overField(o.ring) && overField(o.to)),
    'This needs rings over the same field.'
  );
  more('ringmap', 'Compute', [
    {
      label: 'surjective?',
      when: kx,
      code: 'isSurjectiveMap $',
      say: 'Each variable of the second ring is a polynomial in the images.'
    },
    {
      label: 'finite?',
      when: kx,
      code: 'isFiniteMap $',
      say: 'The second ring is a finitely generated module over the first. Equivalently, each of its variables satisfies a monic equation.'
    }
  ]);
  KINDS.ringmap.groups.push({
    title: 'ring map out of the second ring',
    other: { kinds: ['ringmap'], match: (x, o) => x.ring === o.to },
    ops: [
      {
        label: 'Composite',
        tex: '# \\circ $',
        make: (o, add, ask, { other: g }) =>
          add('ringmap', {
            def: `${g.v} * ${o.v}`,
            ring: o.ring,
            to: g.to,
            uses: [o, g],
            from: `${nameOf(g)} \\circ ${nameOf(o)}`
          })
      }
    ]
  });
  KINDS.ringmap.top.push('Surjective', 'Finite');

  more('modmap', 'Properties', [
    {
      label: 'splits?',
      code: '(if kernel $ == 0 then coker Hom($, source $) == 0 else if coker $ == 0 then coker Hom(target $, $) == 0 else error "this needs an injective or a surjective map")',
      say: 'There is a map back that gives the identity. We check that the identity is in the image of \\(\\operatorname{Hom}\\).'
    }
  ]);
  more('module', 'Structure', [
    {
      label: 'Length',
      when: need(o => isPoly(o), 'This needs a polynomial ring over a field.'),
      code: '(M := $; if M == 0 then 0 else if dim M > 0 then infinity else degree M)',
      tex: '\\ell($)',
      say: 'The dimension as a vector space over the field.'
    },
    {
      label: 'Hilbert series',
      homog: true,
      when: overField,
      code: 'hilbertSeries($, Reduce => true)',
      say: 'The sum of \\((\\dim $_d)\\,T^d\\) over all degrees \\(d\\).'
    }
  ]);
  KINDS.module.groups
    .find(g => g.other && g.other.kinds[0] === 'module' && g.ops.some(x => x.label === 'Tensor product'))
    .ops.push({
      label: 'Isomorphic?',
      when: o => overField(o),
      code: 'isIsomorphic($, #)',
      tex: '$ \\cong #\\,?',
      say: 'We look for an isomorphism among random combinations of the generators of \\(\\operatorname{Hom}($, #)\\).'
    });

  // ---------- linear systems and eigenspaces ----------
  const field = need(
    o => isPID(o) || isField(o),
    'This needs entries in a field, in \\(\\mathbb{Z}\\) or in a polynomial ring in one variable.'
  );
  KINDS.matrix.groups.splice(
    KINDS.matrix.groups.findIndex(g => g.other),
    0,
    {
      title: 'Right side b',
      when: field,
      input: input(
        o => 'like ' + Array.from({ length: Math.min(o.data ? o.data.r : 2, 6) }, (_, i) => i + 1).join(', '),
        (o, s) => {
          const L = s
            .replace(/[()]/g, '')
            .split(',')
            .map(t => t.trim())
            .filter(Boolean);
          if (o.data && L.length !== o.data.r)
            throw new Bad(
              `Enter ${plural(o.data.r, 'entry').replace('entrys', 'entries')}, separated by commas.`
            );
          return L.map(t => `{${elementOf(o.ring, t)}}`).join(', ');
        }
      ),
      ops: [
        {
          label: 'Solve Ax = b',
          tex: '$x = (~)^T',
          code: '(b := matrix(ring $, {~}); x := b // $; if $ * x != b then error "there is no solution"; x)',
          say: 'One solution. We get all of them by adding elements of the kernel.'
        }
      ]
    }
  );
  const S = KINDS.matrix.groups.find(g => g.title === 'Similarity');
  S.ops.splice(S.ops.findIndex(x => x.label === 'Eigenvalues') + 1, 0, {
    label: 'Eigenspaces',
    when: need(
      o => isField(o) && o.data && o.data.r === o.data.c,
      'This needs a square matrix with entries in a field.'
    ),
    code: '(p := characteristicPolynomial $; r := apply(select(toList factor p, q -> first degree q#0 == 1), q -> -coefficient(1_(ring p), q#0) / leadCoefficient q#0); apply(r, c -> (c, generators kernel($ - c * id_(target $)))))',
    show: 'eigenspaces',
    say: 'For each eigenvalue in the field, a basis of the vectors \\(v\\) with \\($v = \\lambda v\\).'
  });
  window.DRAW.eigenspaces = d =>
    d.l.length
      ? Calc.el(
          'div',
          { className: 'steps' },
          ...d.l.map(x =>
            Calc.el('div', {}, Calc.math(`\\lambda = ${x.l[0].v}:\\quad ${Calc.matrixTex(x.l[1])}`))
          )
        )
      : Calc.el('div', {}, 'No eigenvalues in the field');

  // ---------- groups ----------
  more('group', 'Structure', [
    {
      label: 'Exponent',
      run: o => texAnswer(o.g.ord.reduce((a, b) => (a / G.gcd(a, b)) * b, 1)),
      say: 'The smallest \\(n > 0\\) with \\(g^n = 1\\) for all \\(g\\).'
    },
    {
      label: 'Class equation',
      run: o => {
        const L = G.classes(o.g)
          .map(c => c.length)
          .sort((a, b) => a - b);
        return texAnswer(`${o.g.n} = ${L.join(' + ')}`);
      },
      say: 'The sizes of the conjugacy classes.'
    },
    {
      label: 'Frattini subgroup',
      tex: '\\Phi($)',
      run: o => {
        const L = G.subgroups(o.g).filter(H => H.length < o.g.n);
        const M = L.filter(H => !L.some(K => K.length > H.length && H.every(h => K.includes(h))));
        return {
          t: 'group',
          g: G.sub(o.g, M.length ? M.reduce((a, b) => a.filter(x => b.includes(x))) : G.all(o.g))
        };
      },
      say: 'The intersection of the maximal subgroups. It consists of the elements that can be left out of every generating set.'
    }
  ]);
})();
