// What a visitor can type to define an object: Z[x,y,z], Q[x,y]/(x^2, xy), S4, D8 x C2, R/(x) + R^2, ...
// TYPED[kind] = { text(o): what we show in the box, read(s, o): the new definition, start(ring): the first text of a new object }
(() => {
  // LaTeX as it would be typed
  const plain = t =>
    String(t)
      .replace(/\\,/g, '')
      .replace(/\\frac\{(-?\d+)\}\{(\d+)\}/g, '$1/$2')
      .replace(/\^\{(\d+)\}/g, '^$1')
      .replace(/_\{(\d+)\}/g, '$1')
      .replace(/\\[ ;]/g, ' ')
      .replace(/[{}]/g, '');

  // replaces special characters by plain ones
  const norm = s =>
    s
      .replace(/ℚ/g, 'Q')
      .replace(/ℤ/g, 'Z')
      .replace(/𝔽/g, 'F')
      .replace(/×/g, ' x ')
      .replace(/⊕/g, '+')
      .replace(/[₀-₉]/g, c => c.charCodeAt(0) - 8320)
      .replace(/\s+/g, ' ')
      .trim();
  const named = (n, kinds, o) =>
    objects().find(x => x !== o && x.name === n && kinds.includes(x.kind) && !x.error);

  // splits at the characters seps outside of brackets
  const split = (s, seps) => {
    const out = [''];
    let d = 0;
    for (const c of s) {
      if ('([<'.includes(c)) d++;
      if (')]>'.includes(c)) d--;
      if (!d && seps.includes(c)) out.push('');
      else out[out.length - 1] += c;
    }
    return out.map(t => t.trim());
  };
  const first = R => R.vars.map(v => v.replace('_', ''));
  const make = (kind, d) => {
    const x = objects().find(x => x.kind === kind && x.def === d.def && !x.error && x.ring === d.ring);
    return x || Calc.register(Calc.create(kind, null, d), true);
  };
  const other = (kind, d, o) => {
    const x = objects().find(x => x !== o && x.kind === kind && x.def === d.def && !x.error);
    return x || Calc.register(Calc.create(kind, null, d), true);
  };

  // reads the coefficients of a ring: Q, Z, Z/p, F9 or the name of a field
  function coef(s, o) {
    if (/^QQ?$/.test(s)) return QQ;
    if (/^ZZ?$/.test(s)) return ZZ;
    let m = /^ZZ?\/\(?(\d+)\)?$/.exec(s);
    if (m) {
      if (!isPrimeNo(+m[1])) throw new Bad('Polynomials over \\(\\mathbb{Z}/n\\) need a prime \\(n\\) here.');
      return primeField(m[1]);
    }
    m = /^(?:F_?|GF)\(?(\d+)\)?$/.exec(s);
    if (m) {
      const q = +m[1];
      if (isPrimeNo(q)) return primeField(m[1]);
      const x = other('field', TYPED.field.read(s), o);
      return { code: x.v, tex: nameTex(x.name), type: 'field', field: x };
    }
    const K = named(s, ['field'], o);
    if (K) return K.self || { code: K.v, tex: nameTex(K.name), type: 'field', field: K };
    if (/^[RC]$|^[ℝℂ]$/.test(s))
      throw new Bad(
        'Computations are exact, so we use \\(\\mathbb{Q}\\) in place of \\(\\mathbb{R}\\) or \\(\\mathbb{C}\\).'
      );
    throw new Bad(
      `We cannot read the coefficients ${s || 'here'}. Use ℚ, ℤ, ℤ/p, F9, or the name of a field.`
    );
  }

  // reads a ring
  function ring(s, o) {
    s = norm(s);
    let m;
    if ((m = /^(.+?)\s*\[\[(.*)\]\]$/.exec(s) || /^(.+?)\s*\[([^\[\]]*)\]\s*_?\s*\((.*)\)$/.exec(s))) {
      // K[[x, y]], or K[x, y] localized at the origin
      const c = coef(m[1].replace(/^\((.*)\)$/, '$1').trim(), o);
      const v = readVars(m[2]);
      if (c.type === 'Z') throw new Bad('This needs coefficients in a field.');
      clash(v, o);
      if (m[3] === undefined) return localRing(v, c, false);
      const P = split(m[3], ',').map(t => poly(t, v));
      return localRing(v, c, true, P.length === v.length && P.every(t => v.includes(t)) ? null : P);
    }
    if (/^ZZ?$/.test(s)) return auto.Z.make();
    if (/^QQ?$/.test(s))
      throw new Bad('\\(\\mathbb{Q}\\) is a field. Choose field in the list of new objects.');
    if ((m = /^ZZ?\s*\/\s*\(?\s*(\d+)\s*\)?$/.exec(s)))
      return KINDS.ring.ways.find(w => w.label === 'ℤ/n').make({ n: m[1] });
    if ((m = /^(.*[\]A-Za-z\d])\s*\/\s*(\(.*\)|[A-Za-z]\d*)$/.exec(s))) {
      const B = named(m[1].trim(), ['ring'], o) || other('ring', ring(m[1], o), o);
      if (!usableRing(B)) throw new Bad('This needs a polynomial ring.');
      const J =
        m[2][0] !== '('
          ? named(m[2], ['ideal'])
          : make('ideal', { ...KINDS.ideal.ways[0].make({ ring: B, gens: m[2].slice(1, -1) }) });
      if (!J) throw new Bad(`There is no ideal ${m[2]}.`);
      if (J.ring !== B) throw new Bad(`${J.name} is not an ideal of ${B.name}.`);
      return quotientRing(J);
    }
    if ((m = /^(.+?)\s*\[(.*)\]$/.exec(s))) {
      const c = coef(m[1].replace(/^\((.*)\)$/, '$1').trim(), o);
      const v = readVars(m[2]);
      if (c.field)
        for (const x of v)
          if (c.field.vars.includes(x.split('_')[0]))
            throw new Bad(`${x} is already the generator of ${c.field.name}.`);
      clash(v, o);
      return polyRing(v, c);
    }
    throw new Bad('Write a ring like ℚ[x, y], ℤ[x, y, z], ℤ/7[t], ℤ/12, ℤ, ℚ[x, y]/(xy) or ℚ[[x, y]].');
  }
  const clash = (v, o) => {
    const x = objects().find(x => x !== o && v.some(y => y.split('_')[0] === x.name));
    if (x) throw new Bad(`${x.name} is the name of an object, so it cannot be a variable.`);
  };

  // reads a group
  function group(s, o) {
    s = norm(s);
    const parts = split(s.replace(/ x /g, '*'), '*');
    if (parts.length > 1) {
      const L = parts.map(p => group(p, o));
      return groupAnswer(
        L.map(d => d.g).reduce((a, b) => Groups.product(a, b)),
        L.map(d => d.desc).join(' \\times ')
      );
    }
    const W = l => KINDS.group.ways.find(w => w.label === l);
    let m;
    if ((m = /^S_?(\d+)$/.exec(s))) return W('Symmetric').make({ n: m[1] });
    if ((m = /^A_?(\d+)$/.exec(s))) return W('Alternating').make({ n: m[1] });
    if ((m = /^D_?(\d+)$/.exec(s))) return W('Dihedral').make({ n: m[1] });
    if ((m = /^(?:C_?|Z_?|Z\/)(\d+)$/.exec(s))) return W('Cyclic').make({ n: m[1] });
    if (/^Q_?8$/.test(s)) return W('Quaternion').make({});
    if (/^V_?4$/.test(s)) return W('Abelian').make({ d: '2, 2' });
    if (s === '1') return W('Cyclic').make({ n: '1' });
    if ((m = /^([GS]L)_?2?\s*\(\s*(?:2\s*,\s*)?F?_?(\d)\s*\)$/.exec(s)))
      return W('Matrices').make({ t: m[1], p: m[2] });
    if ((m = /^\(\s*Z\/(\d+)\s*\)\s*\^?\s*[*x×]$/.exec(s) || /^U\((\d+)\)$/.exec(s)))
      return W('Units mod n').make({ n: m[1] });
    if ((m = /^[<⟨](.*)\|(.*)[>⟩]$/s.exec(s)))
      return W('Generators and relations').make({ g: m[1], r: m[2] });
    if (/^\(\s*\d/.test(s)) return W('Permutations').make({ p: s });
    const H = named(s, ['group'], o);
    if (H) return groupAnswer(H.g, nameTex(H.name));
    throw new Bad(
      'Write a group like S4, A5, D8, C12, Q8, C2 x C4, GL2(3), (1 2 3), (1 2) or <r, s | r^4, s^2, srs = r^-1>.'
    );
  }

  // reads a sum of modules like R/(x) + R^2
  function module_(s, o) {
    const R = o.ring;
    const n = R.name;
    const base = R.type === 'Z' ? `(?:${n}|Z|ZZ)` : n;
    const T = split(norm(s).replace(/\s\+\s|\+/g, '+'), '+');
    if (!T[0]) throw new Bad('Write a module like ' + TYPED.module.start(R) + '.');
    const one = t => {
      let m;
      if (t === '0') return `${R.v}^0`;
      if ((m = new RegExp(`^${base}(?:\\^\\(?(\\d+)\\)?)?$`).exec(t))) return `${R.v}^${m[1] || 1}`;
      if (R.type === 'Z' && (m = /^[A-Z]*\/\(?(\d+)\)?$/.exec(t))) return `comodule ideal((${m[1]})_${R.v})`;
      if ((m = new RegExp(`^\\(?${base}\\s*/\\s*(\\(.*?\\)|[A-Za-z]\\d*)\\)?(?:\\^(\\d+))?$`).exec(t))) {
        let I;
        if (m[1][0] === '(') I = `ideal(${listIn(R, m[1].slice(1, -1)).join(', ')})`;
        else {
          const J = named(m[1], ['ideal']);
          if (!J || J.ring !== R) throw new Bad(`There is no ideal ${m[1]} of ${n}.`);
          I = J.v;
        }
        return m[2]
          ? `directSum toList(${whole(m[2], 1, 30, 'The power')} : comodule ${I})`
          : `comodule ${I}`;
      }
      if ((m = /^\((.*)\)$/.exec(t))) return `module ideal(${listIn(R, m[1]).join(', ')})`;
      const M = named(t, ['module'], o);
      if (M) {
        if (M.ring !== R) throw new Bad(`${t} is a module over another ring.`);
        return M.v;
      }
      const J = named(t, ['ideal']);
      if (J && J.ring === R) return `module ${J.v}`;
      throw new Bad(`We cannot read ${t}. Write a module like ${TYPED.module.start(R)}.`);
    };
    return { def: use(R) + T.map(t => (T.length > 1 ? `(${one(t)})` : one(t))).join(' ++ '), ring: R };
  }

  // moves both sides of the equations to one side
  const sides = s =>
    s
      .split(/[,\n]/)
      .map(e => {
        const p = e.split('=');
        if (p.length > 2) throw new Bad('One = in each equation.');
        return p.length === 2 && p[1].trim() !== '0' ? `(${p[0]}) - (${p[1]})` : p[0];
      })
      .join(', ');
  // P^2 or A^3: the whole space. The ring gets as many variables as we need
  const enough = (R, n) =>
    R && R.vars && R.vars.length === n
      ? R
      : other(
          'ring',
          polyRing(
            n < 5 ? ['x', 'y', 'z', 'w'].slice(0, n) : readVars(`x0..x${n - 1}`),
            R && R.coef && R.type === 'poly' ? R.coef : QQ
          )
        );

  // reads P^2 or A^3
  function space(s, o) {
    const m = /^([PA])\s*\^?\s*\(?(\d+)\)?$/.exec(norm(s).replace(/ℙ/g, 'P').replace(/𝔸/g, 'A'));
    if (!m) return null;
    const p = m[1] === 'P';
    const n = whole(m[2], p ? 1 : 1, 8, 'The dimension');
    const R = enough(o.ring, n + (p ? 1 : 0));
    return { def: `ideal(0_${R.v})`, ring: R, proj: p };
  }
  // (t^2, t^3) or (s^2 : st : t^2): the closure of the image of a map given by polynomials or fractions
  function image(s, o) {
    const m = /^\s*[({]\s*([^]*)\s*[)}]\s*$/.exec(s);
    if (!m) return null;
    const P = split(m[1], ',:');
    const proj = split(m[1], ':').length > 1;
    if (P.length < 2) return null;
    const L = [...new Set(m[1].match(/[A-Za-z]\d*/g) || [])].sort();
    if (!L.length) return null;
    const fn = /\b(sin|cos|tan|exp|log|sqrt)\b/i.exec(m[1]);
    if (fn)
      throw new Bad(
        `Only polynomials and fractions work here, so we cannot use ${fn[1]}. The circle is (2t/(1+t^2), (1-t^2)/(1+t^2)).`
      );
    if (L.length > 4) throw new Bad('At most four parameters.');
    const R = enough(o.ring, P.length);
    if (L.some(x => R.vars.some(v => v.replace('_', '') === x)))
      throw new Bad(`The parameters should not be variables of ${R.name}. Write a curve like (t^2, t^3).`);
    const pars = L.map(x => readVars(x)[0]);
    const frac = P.map(p => {
      const q = split(p, '/');
      let n = q[0],
        d = '1';
      for (const x of q.slice(1))
        if (/[A-Za-z]/.test(x)) d = d === '1' ? x : `(${d})*(${x})`;
        else n = `(${n})/${x.replace(/[()]/g, '')}`;
      return [poly(n, pars), poly(d, pars)];
    });
    const k = pars.length;
    const rat = frac.some(f => f[1] !== '1');
    if (proj && rat) throw new Bad('Multiply out the denominators in homogeneous coordinates.');
    const S = `${R.coef.code}[${pars.map(v => symbolOf(v)).join(', ')}]`;
    const def = rat
      ? `(A0 := ${R.coef.code}[${[...pars.map(v => symbolOf(v)), 'symbol zz0', ...P.map((_, i) => `symbol zz${i + 1}`)].join(', ')}]; use A0; J0 := ideal(${frac.map(([n, d], i) => `(${d})*A0_${k + 1 + i} - (${n})`).join(', ')}, 1 - A0_${k}*${frac.map(f => `(${f[1]})`).join('*')}); K0 := eliminate(toList apply(${k + 1}, i -> A0_i), J0); (map(${R.v}, A0, toList(${k + 1} : 0_${R.v}) | gens ${R.v})) K0)`
      : `(A0 := ${S}; use A0; kernel map(A0, ${R.v}, {${frac.map(f => `(${f[0]})*1_A0`).join(', ')}}))`;
    let at = null;
    if (k === 1 && !proj && P.length === 2) {
      try {
        const F = frac.map(f =>
          f.map(t => {
            const p = Curve.parse(t.replace(/\*/g, '').replace(new RegExp(pars[0], 'g'), 'x'));
            return x => Object.entries(p).reduce((a, [e, c]) => a + c * x ** +e.split(',')[0], 0);
          })
        );
        at = t => {
          const p = F.map(([n, d]) => n(t) / d(t));
          return p.every(isFinite) ? p : null;
        };
      } catch (e) {
        at = null;
      }
    }
    return { def, ring: R, proj, param: { vars: pars, text: s, at } };
  }
  const two = (R, a, b) => {
    const v = first(R);
    return v.length > 1 ? b(v[0], v[1]) : a(v[0] || 'x');
  };
  // Q(sqrt2, i), Q(cbrt 2), Q(2^(1/4)), Q(zeta5): inside the complex numbers, with the real root when there is one
  function adjoin(s) {
    const m = /^QQ?\((.*)\)$/.exec(s);
    if (!m) return null;
    const X = FieldExt;
    const big = BigInt;
    const fs = [];
    const want = [];
    const tex = [];
    const rad = (n, a) => {
      if (a === 0n) return;
      const neg = a < 0n;
      let v = neg ? -a : a,
        k = n;
      for (let d = n; d > 1; d--)
        if (k % d === 0 && (!neg || d % 2)) {
          const r = big(Math.round(Number(v) ** (1 / d)));
          if (r ** big(d) === v) {
            v = r;
            k /= d;
            d = k + 1;
          }
        }
      if (k === 1) return;
      const b = neg ? -v : v;
      if (k === 2) {
        let q = b,
          o = 1n;
        for (let p = 2n; p * p <= (q < 0n ? -q : q); p++)
          while (q % (p * p) === 0n) {
            q /= p * p;
            o *= p;
          }
        fs.push([-q, 0n, 1n]);
        tex.push(X.radical(2, q));
        want.push([fs.length - 1, z => (q > 0n ? z[0] > 0 : z[1] > 0)]);
        return;
      }
      fs.push([-b, ...Array(k - 1).fill(0n), 1n]);
      tex.push(X.radical(k, b));
      want.push([
        fs.length - 1,
        z => (Math.abs(z[1]) < 1e-9 && (z[0] > 0 || k % 2)) || (neg && k % 2 === 0 && z[0] > 0 && z[1] > 0)
      ]);
    };
    for (const t0 of split(m[1], ',')) {
      const t = t0.replace(/^\((.*)\)$/, '$1');
      let q;
      if (t === 'i') rad(2, -1n);
      else if ((q = /^(?:√|sqrt)\(?(-?\d+)\)?$/.exec(t))) rad(2, big(q[1]));
      else if ((q = /^(?:∛|cbrt)\(?(-?\d+)\)?$/.exec(t))) rad(3, big(q[1]));
      else if ((q = /^∜\(?(-?\d+)\)?$/.exec(t))) rad(4, big(q[1]));
      else if ((q = /^\(?(-?\d+)\)?\^\(1\/(\d+)\)$/.exec(t))) rad(whole(q[2], 1, 13, 'The root'), big(q[1]));
      else if ((q = /^(?:zeta|ζ)_?\(?(\d+)\)?$/.exec(t))) {
        const n = whole(q[1], 1, 60, 'The order');
        if (n > 2) {
          const c = X.cyclo(n);
          if (c.length > 25) throw new Bad('The degree of this cyclotomic field is larger than 24.');
          if (c.length === 3 && n === 4) rad(2, -1n);
          else {
            fs.push(c);
            tex.push(`\\zeta_{${n}}`);
            want.push([fs.length - 1, z => Math.abs(Math.atan2(z[1], z[0]) - (2 * Math.PI) / n) < 1e-9]);
          }
        }
      } else if (/^-?\d+(\/\d+)?$/.test(t)) continue;
      else
        throw new Bad(
          `We cannot read ${t0}. Write a field like ℚ(√2, i), ℚ(cbrt 2), ℚ(2^(1/4)) or ℚ(zeta5).`
        );
    }
    if (!fs.length) return auto.Q.make();
    const E = X.extension(fs);
    const key = c => c.join();
    const L = want.map(([k, good]) => {
      const j = E.fs.findIndex(c => key(c) === key(fs[k]));
      const [a, b] = E.part[j];
      for (let i = a; i < b; i++) if (good(E.z[i])) return i;
      return a;
    });
    return X.fieldD(E, X.stab(E, L), `\\mathbb{Q}(${[...new Set(tex)].join(',\\,')})`);
  }
  window.TYPED = {
    ring: {
      read: ring,
      text: o =>
        o.type === 'Zn'
          ? `ℤ/${o.n}`
          : o.type === 'Z'
            ? 'ℤ'
            : o.quot
              ? `${o.quot.ring.name}/${o.quot.name}`
              : `${o.coef.field ? o.coef.field.name : { QQ: 'ℚ', ZZ: 'ℤ' }[o.coef.code] || 'ℤ/' + o.coef.p}${o.local && !o.loc ? '[' : ''}[${first(o).join(', ')}]${!o.local ? '' : o.loc ? `_(${o.at ? o.at.join(', ').replace(/\*/g, '') : first(o).join(', ')})` : ']'}`,
      start: () => 'ℚ[x, y]'
    },
    ideal: {
      ring: true,
      read: (s, o) =>
        KINDS.ideal.ways[0].make({
          ring: o.ring,
          gens: s.replace(/^\s*\((.*)\)\s*$/s, (m, a) => {
            let d = 0;
            for (const c of a) {
              if (c === '(') d++;
              if (c === ')' && --d < 0) return m;
            }
            return a;
          })
        }),
      text: o => (o.data ? o.data.g.map(plain).join(', ') : ''),
      start: R =>
        R.vars.length
          ? two(
              R,
              x => `${x}^2 - 1`,
              (x, y) => `${x}^2, ${x}${y}`
            )
          : '6, 10'
    },
    polynomial: {
      ring: true,
      read: (s, o) => KINDS.polynomial.ways[0].make({ ring: o.ring, f: s }),
      text: o => (o.data ? plain(o.data.v) : ''),
      start: R =>
        two(
          R,
          x => `${x}^4 - 2`,
          (x, y) => `${x}^2 + ${y}`
        )
    },
    variety: {
      ring: true,
      read: (s, o) =>
        space(s, o) || image(s, o) || KINDS.variety.ways[o.proj ? 1 : 0].make({ ring: o.ring, f: sides(s) }),
      text: o => o.typed || (o.data ? o.data.g.map(g => plain(g) + ' = 0').join(', ') : ''),
      start: R =>
        two(
          R,
          x => `${x}^2 - 1`,
          (x, y) => `${y}^2 = ${x}^3 + ${x}^2`
        )
    },
    module: {
      ring: true,
      read: module_,
      text: o => o.typed || '',
      start: R =>
        R.type === 'Z'
          ? 'ℤ/4 + ℤ/6 + ℤ'
          : R.vars.length
            ? `${R.name}/(${first(R)[0]}) + ${R.name}`
            : `${R.name}^2`
    },
    matrix: {
      ring: true,
      read: (s, o) => KINDS.matrix.ways[0].make({ ring: o.ring, m: s }),
      text: o => (o.data && o.data.m ? o.data.m.map(r => r.map(plain).join(', ')).join('\n') : ''),
      start: () => '2, 1\n0, 3'
    },
    simplicial: {
      read: s => readComplex(s),
      text: o => o.typed || complexText(o.sc),
      start: () => 'abc, bcd'
    },
    spectral: {
      read: s => readSpectral(s),
      text: o => o.ftxt || '',
      start: () => 'a, b, c | ab, bc, ac | abc'
    },
    series: {
      read: s => readSeries(s),
      text: o => o.stext || plain(o.ftex.replace('+\\cdots', '')) + (o.sr.p ? ` mod ${o.sr.p}` : ''),
      start: () => '1/(1-x)'
    },
    valuation: { read: s => valuationRing(s), text: o => o.typed || '', start: () => 'Z_(5)' },
    group: { read: group, text: o => o.typed || '', start: () => 'D8' },
    field: {
      read: s => {
        s = norm(s).replace(/ /g, '');
        let m;
        const R = adjoin(s);
        if (R) return R;
        if (/^QQ?$/.test(s)) return auto.Q.make();
        if ((m = /^(?:F_?|GF|ZZ?\/)\(?(\d+)\)?$/.exec(s))) {
          const L = Groups.primeFactors(+m[1]);
          if (L.length !== 1)
            throw new Bad('The number of elements of a finite field is a power of a prime.');
          return KINDS.field.ways[1].make({ p: String(L[0][0]), n: String(L[0][1]), a: 'a' });
        }
        if ((m = /^QQ?\[([a-z])\]\/\((.*)\)$/.exec(s))) return KINDS.field.ways[0].make({ f: m[2], a: m[1] });
        if ((m = /^QQ?\(?(?:√|sqrt)\(?(-?\d+)\)?\)?$/.exec(s)))
          return KINDS.field.ways[0].make({ f: `a^2 - (${m[1]})`, a: 'a' });
        throw new Bad(
          'Write a field like ℚ, ℚ(√2, i), ℚ(cbrt 2), ℚ(2^(1/4)), ℚ(zeta5), F9 or ℚ[a]/(a^3 - a - 1).'
        );
      },
      text: o =>
        o.typed || (o.self && o.self.type === 'Q')
          ? 'ℚ'
          : o.q
            ? `F${o.q}`
            : o.data && o.data.m
              ? `ℚ[${o.vars[0]}]/(${plain(o.data.m)})`
              : '',
      start: () => 'ℚ'
    }
  };
})();
