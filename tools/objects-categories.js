// Functors on modules and groups, and constructions with diagrams of module maps.
// A functor has ob(code of M) and ar(code of f), which give Macaulay2 code, or for groups value(G) and map(f), and contra when it reverses arrows.
// like: the object that a new one is the image of, and corner: [A, B, C] puts a new object at A + B - C. The plane uses both to place things.
(() => {
  const alive = o => objects().includes(o);
  const maps = () => objects().filter(x => x.kind === 'modmap' && !x.error);
  const put = (kind, d, more = {}, name) =>
    Object.assign(Calc.register(Calc.create(kind, name, d), true), more);
  // an object with the same definition is used again
  const mk = (kind, d, more) => {
    const x = objects().find(x => x.kind === kind && x.def === d.def && x.ring === d.ring && !x.error);
    return x || put(kind, d, more);
  };
  const CHECK = 'if not isWellDefined o@ then error "this is not a well defined map"';

  // the definition of a module map between two objects
  const mapD = (M, N, def, more = {}) => ({
    def,
    ring: M.ring,
    src: M,
    tgt: N,
    uses: [M, N, ...(more.also || [])],
    post: CHECK,
    ...(more.from ? { from: more.from } : {})
  });
  const alg = need(
    o => overField(o) || o.ring.type === 'Z',
    'This needs a ring over a field, or \\(\\mathbb{Z}\\).'
  );
  const mod = object('N', 'N', 'module', { ok: alg });
  const deg = text('i', 'i', '1');
  const f0 = d => ({ data: { t: 'functor' }, ...d });
  const onModules = (N, o) => f0({ ring: N.ring, dom: N.ring, cod: N.ring, uses: [N], N, ...o });
  const F1 = {
    tensor: ({ N }) =>
      onModules(N, {
        ftex: `- \\otimes ${nameOf(N)}`,
        exact: 'right exact',
        ob: m => `(${m} ** ${N.v})`,
        ar: f => `(${f} ** ${N.v})`,
        proj: true
      }),
    from: ({ N }) =>
      onModules(N, {
        ftex: `\\operatorname{Hom}(${nameOf(N)}, -)`,
        exact: 'left exact',
        ob: m => `Hom(${N.v}, ${m})`,
        ar: f => `Hom(${N.v}, ${f})`,
        proj: true
      }),
    to: ({ N }) =>
      onModules(N, {
        ftex: `\\operatorname{Hom}(-, ${nameOf(N)})`,
        exact: 'left exact',
        contra: true,
        ob: m => `Hom(${m}, ${N.v})`,
        ar: f => `Hom(${f}, ${N.v})`
      }),
    tor: ({ N, i }) => {
      i = whole(i, 0, 20, 'i');
      return onModules(N, {
        ftex: `\\operatorname{Tor}_{${i}}(${nameOf(N)}, -)`,
        ob: m => `Tor_${i}(${N.v}, ${m})`,
        ar: f => `Tor_${i}(${N.v}, ${f})`
      });
    },
    extFrom: ({ N, i }) => {
      i = whole(i, 0, 20, 'i');
      return onModules(N, {
        ftex: `\\operatorname{Ext}^{${i}}(${nameOf(N)}, -)`,
        ob: m => `Ext^${i}(${N.v}, ${m})`,
        ar: f => `Ext^${i}(${N.v}, ${f})`
      });
    },
    extTo: ({ N, i }) => {
      i = whole(i, 0, 20, 'i');
      return onModules(N, {
        ftex: `\\operatorname{Ext}^{${i}}(-, ${nameOf(N)})`,
        contra: true,
        ob: m => `Ext^${i}(${m}, ${N.v})`,
        ar: f => `Ext^${i}(${f}, ${N.v})`
      });
    },
    scalars: ({ p }) =>
      f0({
        ring: p.ring,
        dom: p.ring,
        cod: p.to,
        uses: [p],
        ftex: `${nameOf(p.to)} \\otimes_{${nameOf(p.ring)}} -`,
        exact: 'right exact',
        ob: m => `extendModule(${p.v}, ${m})`,
        ar: f => `extendMap(${p.v}, ${f})`
      }),
    after: ({ G, F }) => {
      if (F.group || G.group || F.cod !== G.dom)
        throw new Bad(
          `The values of \\(${nameOf(F)}\\) should be modules over the ring where \\(${nameOf(G)}\\) is defined.`
        );
      return f0({
        ring: F.dom,
        dom: F.dom,
        cod: G.cod,
        uses: [F, G],
        ftex: `${nameOf(G)} \\circ ${nameOf(F)}`,
        contra: !!F.contra !== !!G.contra,
        ob: m => G.ob(F.ob(m)),
        ar: f => G.ar(F.ar(f))
      });
    },
    ab: () =>
      f0({
        group: true,
        ftex: 'G \\mapsto G/[G, G]',
        exact: 'right exact',
        value: g => {
          const D = Groups.derived(g);
          return Groups.quotient(g, D, '', '');
        }
      })
  };
  const FIELD = { N: mod, i: deg };
  const w = (label, k, ...fields) => ({
    label,
    k,
    fields: fields.map(f => FIELD[f] || f),
    make: v => F1[k](v)
  });
  const image = (F, x) => objects().find(y => y.image && y.image[0] === F && y.image[1] === x && !y.error);
  // the value at a module or a group
  const valueD = (F, M) =>
    F.group
      ? (g => ({ data: { t: 'group', g }, g, uses: [F, M] }))(F.value(M.g))
      : { def: `prune ${F.ob(M.v)}`, ring: F.cod, uses: [F, M] };

  // the value of a functor at an object
  const at = (F, M) =>
    image(F, M) ||
    put(F.group ? 'group' : 'module', valueD(F, M), {
      from: `${nameOf(F)}(${nameOf(M)})`,
      remake: () => valueD(F, M),
      image: [F, M],
      like: M
    });
  // the value at a map. Its source and target are the values at the two objects
  function arrowD(F, f, A, B) {
    if (F.group) {
      const p = A.g.proj;
      const q = B.g.proj;
      const m = Groups.all(A.g).map(i => q[f.map[p.indexOf(i)]]);
      return {
        data: { t: 'hom' },
        G: A,
        H: B,
        map: m,
        uses: [F, f, A, B],
        desc2: A.g.gens.map(x => `${A.g.label(x)} \\mapsto ${B.g.label(m[x])}`).join(',\\ ')
      };
    }
    return F.contra
      ? mapD(B, A, `applyMap(${F.ar(f.v)}, ${A.v}, ${B.v})`, { also: [F, f] })
      : mapD(A, B, `applyMap(${F.ar(f.v)}, ${B.v}, ${A.v})`, { also: [F, f] });
  }

  // the value of a functor at a map, together with the values at both ends
  const along = (F, f) => {
    const old = image(F, f);
    if (old) return old;
    const g = f.kind === 'hom';
    const A = at(F, g ? f.G : f.src);
    const B = at(F, g ? f.H : f.tgt);
    return put(f.kind, arrowD(F, f, A, B), {
      from: `${nameOf(F)}(${nameOf(f)})`,
      remake: () => arrowD(F, f, A, B),
      image: [F, f],
      like: f
    });
  };
  // everything connected to x by maps
  function diagram(x) {
    const S = new Set([x]);
    for (let n = 0; n < S.size;) {
      n = S.size;
      for (const f of objects().filter(y => ['modmap', 'hom'].includes(y.kind) && !y.error)) {
        const E = f.kind === 'hom' ? [f.G, f.H] : [f.src, f.tgt];
        if (S.has(f) || E.some(e => S.has(e))) [f, ...E].forEach(e => alive(e) && S.add(e));
      }
    }
    return [...S];
  }
  const inDomain = (x, F) =>
    F.group ? ['group', 'hom'].includes(x.kind) : ['module', 'modmap'].includes(x.kind) && x.ring === F.dom;
  KINDS.functor = {
    label: 'Functor',
    names: 'FGTUVW',
    top: ['Exact'],
    auto: [],
    tex: o => o.ftex,
    detail: o =>
      (o.group
        ? '\\text{groups} \\to \\text{abelian groups}'
        : `${nameOf(o.dom)}\\text{-modules} \\to ${nameOf(o.cod)}\\text{-modules}`) +
      (o.contra ? ',\\ \\text{contravariant}' : '') +
      (o.exact ? `,\\ \\text{${o.exact}}` : ''),
    ways: [
      w('− ⊗ N', 'tensor', 'N'),
      w('Hom(N, −)', 'from', 'N'),
      w('Hom(−, N)', 'to', 'N'),
      w('Torᵢ(N, −)', 'tor', 'N', 'i'),
      w('Extⁱ(N, −)', 'extFrom', 'N', 'i'),
      w('Extⁱ(−, N)', 'extTo', 'N', 'i'),
      w('Extension of scalars', 'scalars', object('p', 'Ring map', 'ringmap', { ok: alg })),
      w(
        'Composite',
        'after',
        object('F', 'First', 'functor', { ok: o => !o.group }),
        object('G', 'Then', 'functor', { ok: o => !o.group })
      ),
      w('Abelianization', 'ab')
    ],
    groups: [
      {
        title: 'Properties',
        ops: [
          {
            label: 'exact?',
            when: o => !!o.proj,
            code: o => `Ext^1(${o.N.v}, image presentation ${o.N.v}) == 0`,
            why: (yes, q, o) => `\\(${nameOf(o.N)}\\) ${yes ? '' : 'not '}projective`,
            say: 'Exact functors send exact sequences to exact sequences. For a finitely generated module \\(N\\), both \\(- \\otimes N\\) and \\(\\operatorname{Hom}(N, -)\\) are exact exactly when \\(N\\) is projective.'
          }
        ]
      },
      {
        title: 'object',
        other: { kinds: ['module', 'group'], match: (x, o) => inDomain(x, o) },
        ops: [{ label: 'Value', tex: '$(#)', make: (o, add, ask, { other: M }) => at(o, M) }]
      },
      {
        title: 'map',
        other: { kinds: ['modmap', 'hom'], match: (x, o) => inDomain(x, o) },
        ops: [{ label: 'Value', tex: '$(#)', make: (o, add, ask, { other: f }) => along(o, f) }]
      },
      {
        title: 'diagram around',
        other: {
          kinds: ['module', 'modmap', 'group', 'hom'],
          match: (x, o) => inDomain(x, o) && diagram(x).length > (/map|hom/.test(x.kind) ? 3 : 1)
        },
        ops: [
          {
            label: 'Whole diagram',
            tex: '$ \\text{ of the whole diagram}',
            make: (o, add, ask, { other: x }) => {
              const D = diagram(x).filter(y => inDomain(y, o));
              let last = null;
              for (const y of D) if (!/map|hom/.test(y.kind)) last = at(o, y);
              for (const y of D) if (/map|hom/.test(y.kind)) last = along(o, y);
              return last;
            }
          }
        ]
      },
      {
        title: 'functor',
        other: { kinds: ['functor'], match: (x, o) => !x.group && !o.group && x.dom === o.cod },
        ops: [
          {
            label: 'Composite',
            tex: '# \\circ $',
            make: (o, add, ask, { other: G }) =>
              put('functor', F1.after({ F: o, G }), { made: { way: 7, vals: { F: o, G } } })
          }
        ]
      }
    ]
  };

  // ---------- diagrams of module maps ----------
  const M1 = KINDS.modmap.groups;
  const sub = (M, def, from) => ({ def, ring: M.ring, inside: M, from, uses: [M] });

  // the composites of maps from A to B
  const paths = (A, B, L = maps()) => {
    const out = [];
    const go = (x, p) => {
      if (p.length && x === B) out.push(p);
      if (p.length < 5) for (const f of L) if (f.src === x && !p.includes(f)) go(f.tgt, [...p, f]);
    };
    go(A, []);
    return out;
  };
  const comp = p =>
    [...p]
      .reverse()
      .map(f => f.v)
      .join(' * ');
  const compTex = p => [...p].reverse().map(nameOf).join(' \\circ ');
  function rowsAround(b) {
    // two rows A -> B -> C and A1 -> B1 -> C1 with vertical maps a, b, c
    const L = maps();
    for (const f of L.filter(x => x.tgt === b.src))
      for (const g of L.filter(x => x.src === b.src && x !== b))
        for (const f1 of L.filter(x => x.tgt === b.tgt && x !== b))
          for (const g1 of L.filter(x => x.src === b.tgt)) {
            const a = L.find(x => x.src === f.src && x.tgt === f1.src && x !== f);
            const c = L.find(x => x.src === g.tgt && x.tgt === g1.tgt && x !== g1);
            if (a && c && new Set([f, g, f1, g1, a, b, c]).size === 7) return { f, g, f1, g1, a, b, c };
          }
    return null;
  }
  const sq = need(
    o => !!rowsAround(o),
    "This needs two rows \\(A \\to B \\to C\\) and \\(A' \\to B' \\to C'\\), and this map in the middle of three vertical maps between them."
  );
  M1.push(
    {
      title: 'Diagrams',
      ops: [
        {
          label: 'Sequence with kernel and cokernel',
          tex: '0 \\to \\ker $ \\to \\cdot \\to \\cdot \\to \\operatorname{coker} $ \\to 0',
          make: o => {
            const A = o.src;
            const B = o.tgt;
            const K = mk('module', sub(A, `kernel ${o.v}`, `\\ker ${nameOf(o)}`), { corner: [A, A, B] });
            const C = mk(
              'module',
              { def: `coker ${o.v}`, ring: o.ring, from: `\\operatorname{coker} ${nameOf(o)}` },
              { corner: [B, B, A] }
            );
            put('modmap', mapD(K, A, `inducedMap(${A.v}, ${K.v})`));
            return put('modmap', mapD(B, C, `inducedMap(${C.v}, ${B.v})`)) && o;
          }
        },
        {
          label: 'commutes?',
          when: need(
            o => paths(o.src, o.tgt).length > 1,
            'This needs another path of maps from its source to its target.'
          ),
          run: async (o, { ask }) => {
            const P = paths(o.src, o.tgt).filter(p => p.length > 1 || p[0] !== o);
            const a = await ask(`{${P.map(p => `${comp(p)} == ${o.v}`).join(', ')}}`);
            if (a.error) throw new Bad(a.error);
            return {
              t: 'tex',
              v: P.map((p, i) => `${nameOf(o)} ${a.data.l[i].v ? '=' : '\\neq'} ${compTex(p)}`).join(',\\ ')
            };
          },
          say: 'We compare \\($\\) with every other path of maps from its source to its target.'
        },
        {
          label: 'Square commutes',
          when: need(
            o =>
              maps().some(
                g =>
                  g.src === o.src &&
                  g !== o &&
                  g.tgt !== o.tgt &&
                  maps().some(h => h.src === o.tgt && maps().some(k => k.src === g.tgt && k.tgt === h.tgt))
              ),
            'This needs a square of maps with this one at its start.'
          ),
          run: async (o, { ask }) => {
            const S = [];
            for (const g of maps())
              if (g.src === o.src && g !== o)
                for (const h of maps())
                  if (h.src === o.tgt)
                    for (const k of maps())
                      if (k.src === g.tgt && k.tgt === h.tgt && k !== h)
                        S.push([
                          [o, h],
                          [g, k]
                        ]);
            const a = await ask(`{${S.map(([p, q]) => `${comp(p)} == ${comp(q)}`).join(', ')}}`);
            if (a.error) throw new Bad(a.error);
            return {
              t: 'tex',
              v: S.map(([p, q], i) => `${compTex(p)} ${a.data.l[i].v ? '=' : '\\neq'} ${compTex(q)}`).join(
                ',\\ '
              )
            };
          },
          say: 'We compare the two ways around each square that starts with \\($\\).'
        },
        {
          label: 'Snake sequence',
          when: sq,
          make: o => {
            const { f, g, f1, g1, a, b, c } = rowsAround(o);
            const ker = x =>
              mk('module', sub(x.src, `kernel ${x.v}`, `\\ker ${nameOf(x)}`), {
                corner: [x.src, x.src, x.tgt]
              });
            const cok = x =>
              mk(
                'module',
                { def: `coker ${x.v}`, ring: x.ring, from: `\\operatorname{coker} ${nameOf(x)}` },
                { corner: [x.tgt, x.tgt, x.src], onto: x.tgt }
              );
            const K = [a, b, c].map(ker);
            const C = [a, b, c].map(cok);
            const ind = (M, N, h) =>
              put('modmap', mapD(M, N, `inducedMap(${N.v}, ${M.v}, ${h.v})`, { also: [h] }));
            ind(K[0], K[1], f);
            ind(K[1], K[2], g);
            const d = put('modmap', {
              ...mapD(K[2], C[0], `snakeMap(${f1.v}, ${g.v}, ${b.v}, ${K[2].v}, ${C[0].v})`, {
                also: [f1, g, b]
              }),
              pre: `snakeRows(${[f, g, f1, g1, a, b, c].map(x => x.v).join(', ')})`,
              from: '\\delta',
              snake: true
            });
            ind(C[0], C[1], f1);
            ind(C[1], C[2], g1);
            return d;
          },
          say: ''
        }
      ]
    },
    {
      title: 'map to the same target',
      other: { kinds: ['modmap'], match: (x, o) => x.tgt === o.tgt && x.ring === o.ring },
      ops: [
        {
          label: 'Pullback',
          tex: () => '\\text{pullback of } $, #',
          make: (f, add, ask, { other: g }) => {
            const A = f.src;
            const B = g.src;
            const X = `(${A.v} ++ ${B.v})`;
            const p = mk(
              'module',
              {
                def: `pullbackOf(${f.v}, ${g.v})`,
                ring: f.ring,
                from: `${nameOf(A)} \\times_{${nameOf(f.tgt)}} ${nameOf(B)}`
              },
              { corner: [A, B, f.tgt] }
            );
            const pr = (M, i) =>
              put('modmap', mapD(p, M, `map(${M.v}, ${p.v}, ${X}^[${i}] * inducedMap(${X}, ${p.v}))`));
            pr(A, 0);
            pr(B, 1);
            return p;
          }
        }
      ]
    },
    {
      title: 'map from the same source',
      other: { kinds: ['modmap'], match: (x, o) => x.src === o.src && x.ring === o.ring },
      ops: [
        {
          label: 'Pushout',
          tex: () => '\\text{pushout of } $, #',
          make: (f, add, ask, { other: g }) => {
            const B = f.tgt;
            const C = g.tgt;
            const X = `(${B.v} ++ ${C.v})`;
            const q = mk(
              'module',
              {
                def: `pushoutOf(${f.v}, ${g.v})`,
                ring: f.ring,
                from: `${nameOf(B)} \\sqcup_{${nameOf(f.src)}} ${nameOf(C)}`
              },
              { corner: [B, C, f.src] }
            );
            const i = (M, k) =>
              put('modmap', mapD(M, q, `map(${q.v}, ${M.v}, inducedMap(${q.v}, ${X}) * ${X}_[${k}])`));
            i(B, 0);
            i(C, 1);
            return q;
          }
        }
      ]
    },
    {
      title: 'parallel map',
      other: { kinds: ['modmap'], match: (x, o) => x.src === o.src && x.tgt === o.tgt },
      ops: [
        {
          label: 'Sum',
          tex: '$ + #',
          make: (f, add, ask, { other: g }) =>
            put('modmap', mapD(f.src, f.tgt, `${f.v} + ${g.v}`, { from: `${nameOf(f)} + ${nameOf(g)}` }))
        },
        {
          label: 'Difference',
          tex: '$ - #',
          make: (f, add, ask, { other: g }) =>
            put('modmap', mapD(f.src, f.tgt, `${f.v} - ${g.v}`, { from: `${nameOf(f)} - ${nameOf(g)}` }))
        },
        {
          label: 'Equalizer',
          tex: '\\ker($ - #)',
          make: (f, add, ask, { other: g }) => {
            const E = put(
              'module',
              sub(f.src, `kernel(${f.v} - ${g.v})`, `\\ker(${nameOf(f)} - ${nameOf(g)})`),
              { corner: [f.src, f.src, f.tgt] }
            );
            put('modmap', mapD(E, f.src, `inducedMap(${f.src.v}, ${E.v})`));
            return E;
          }
        }
      ]
    }
  );
  M1.find(g => g.title === 'map out of the target').ops.push({
    label: 'Homology there',
    code: 'prune homology(#, $)',
    tex: '\\ker # / \\operatorname{im} $',
    say: 'It is \\(0\\) exactly when the sequence is exact there.'
  });
  KINDS.module.groups.push({
    title: 'submodule for a sequence',
    other: {
      kinds: ['module'],
      match: (x, o) => {
        while (x.inside) {
          x = x.inside;
          if (x === o) return true;
        }
        return false;
      }
    },
    ops: [
      {
        label: 'Short exact sequence',
        tex: '0 \\to # \\to $ \\to $/# \\to 0',
        make: (M, add, ask, { other: K }) => {
          const Q = mk(
            'module',
            { def: `${M.v}/${K.v}`, ring: M.ring, from: `${nameOf(M)}/${nameOf(K)}`, uses: [M, K] },
            { corner: [M, M, K] }
          );
          put('modmap', mapD(K, M, `inducedMap(${M.v}, ${K.v})`));
          put('modmap', mapD(M, Q, `inducedMap(${Q.v}, ${M.v})`));
          return Q;
        }
      }
    ]
  });

  // where one map ends and another begins: is the sequence exact there. The plane asks this for every module between two maps
  window.middle = (f, g) =>
    `if ${g.v} * ${f.v} != 0 then "no" else (h := prune homology(${g.v}, ${f.v}); if h == 0 then "exact" else h)`;
  AREAS.push({ label: 'Categories', kinds: ['functor'] });
  const free = (add, r, n) => add('module', { def: `${r.v}^${n}`, ring: r });
  const R2 = add => add('ring', auto.Qxy.make());
  const C1 = (add, r, x) => add('module', { def: `use ${r.v}; comodule ideal(${x}_${r.v})`, ring: r });
  EXAMPLES.push(
    {
      label: 'A functor on an exact sequence',
      make: (add, run) => {
        const r = R2(add);
        const a = free(add, r, 1);
        const b = put('module', { def: `${r.v}^1`, ring: r });
        const c = C1(add, r, 'x');
        const n = put('module', { def: `use ${r.v}; comodule ideal(x*y)`, ring: r });
        r.at = [-300, 0];
        a.at = [0, 0];
        b.at = [220, 0];
        c.at = [440, 0];
        n.at = [70, -250];
        put('modmap', mapD(a, b, `use ${r.v}; map(${b.v}, ${a.v}, {{x}})`));
        put('modmap', mapD(b, c, `map(${c.v}, ${b.v}, {{1}})`));
        const F = put('functor', F1.tensor({ N: n }), { made: { way: 0, vals: { N: n } }, at: [380, -250] });
        run(F, '');
      }
    },
    {
      label: 'Snake lemma',
      make: (add, run) => {
        const r = Object.assign(R2(add), { at: [-330, 95] });
        const S = '1';
        const m = (d, x, y) => Object.assign(put('module', { def: d, ring: r }), { at: [x, y] });
        const a = m(`${r.v}^1`, 0, 0);
        const b = m(`${r.v}^1`, 220, 0);
        const c = m(`use ${r.v}; comodule ideal(x_${r.v})`, 440, 0);
        const a1 = m(`${r.v}^1`, 0, 190);
        const b1 = m(`${r.v}^1`, 220, 190);
        const c1 = m(`use ${r.v}; comodule ideal(x_${r.v})`, 440, 190);
        const f = (M, N, x) => put('modmap', mapD(M, N, `use ${r.v}; map(${N.v}, ${M.v}, {{${x}}})`));
        f(a, b, 'x');
        f(b, c, S);
        f(a1, b1, 'x');
        f(b1, c1, S);
        f(a, a1, 'x*y');
        const v = f(b, b1, 'x*y');
        f(c, c1, 'x*y');
        run(v, '');
      }
    }
  );
  Object.assign(window, { diagramOf: diagram });
})();
