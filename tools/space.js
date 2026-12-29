// 3D pictures: surfaces, curves and points of polynomials in three variables, fibers of a module over the plane,
// and the staircase of a monomial ideal. One WebGL canvas is used for all of them. Drag to turn it.
const Space = (() => {
  let canvas;
  let gl;
  let prog;
  let wrap;
  let over;
  let view = { a: -0.65, b: 0.42 };
  let scene = null;
  const VS =
    'attribute vec3 p,n;attribute vec4 c;uniform mat3 r;uniform float s;uniform vec3 o;varying vec3 vn;varying vec4 vc;void main(){vec3 q=r*(p-o)*s;float w=1.0+q.z*-0.16;gl_Position=vec4(q.x,q.y,-q.z*0.4,w);vn=r*n;vc=c;}';
  const FS =
    'precision mediump float;varying vec3 vn;varying vec4 vc;void main(){float l=length(vn)>0.1?0.45+0.55*abs(dot(normalize(vn),normalize(vec3(0.35,0.55,0.75)))):1.0;gl_FragColor=vec4(vc.rgb*l*vc.a,vc.a);}';
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

  // makes the canvas and the shaders once
  function setup() {
    if (canvas) return !!gl;
    canvas = document.createElement('canvas');
    gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
      preserveDrawingBuffer: true
    });
    if (!gl) return false;
    const sh = (t, s) => {
      const x = gl.createShader(t);
      gl.shaderSource(x, s);
      gl.compileShader(x);
      return x;
    };
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    gl.b = gl.createBuffer();
    wrap = document.createElement('div');
    wrap.className = 'space';
    over = document.createElement('div');
    wrap.append(canvas, over);
    wrap.tabIndex = 0;
    wrap.setAttribute('role', 'img');
    let from = null;
    canvas.addEventListener('pointerdown', e => {
      from = [e.clientX, e.clientY];
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', e => {
      if (!from) return;
      turn((e.clientX - from[0]) * 0.009, (e.clientY - from[1]) * 0.009);
      from = [e.clientX, e.clientY];
    });
    for (const t of ['pointerup', 'pointercancel'])
      canvas.addEventListener(t, () => {
        from = null;
      });
    wrap.addEventListener('keydown', e => {
      const d = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] }[
        e.key
      ];
      if (d) {
        e.preventDefault();
        turn(...d);
      }
    });
    return true;
  }
  const turn = (a, b) => {
    view.a += a;
    view.b = Math.max(-1.55, Math.min(1.55, view.b + b));
    render();
  };
  // rows of the rotation: z points up on the screen when view.b = 0
  const axes = () => {
    const [c, s, d, t] = [Math.cos(view.a), Math.sin(view.a), Math.cos(view.b), Math.sin(view.b)];
    return [
      [c, -s, 0],
      [s * t, c * t, d],
      [-s * d, -c * d, t]
    ];
  };
  const see = P => {
    const p = P.map((x, i) => x - scene.mid[i]);
    const M = axes();
    const q = M.map(r => (r[0] * p[0] + r[1] * p[1] + r[2] * p[2]) * scene.scale);
    const w = 1 - 0.16 * q[2];
    return [q[0] / w, q[1] / w];
  };

  // draws the scene from the current view
  function render() {
    if (!scene || !canvas.isConnected) return;
    const W = canvas.clientWidth;
    const D = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(W * D)) canvas.width = canvas.height = Math.round(W * D);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const M = axes();
    const u = n => gl.getUniformLocation(prog, n);
    gl.uniformMatrix3fv(
      u('r'),
      false,
      [0, 1, 2].flatMap(j => M.map(r => r[j]))
    );
    gl.uniform1f(u('s'), scene.scale);
    gl.uniform3fv(u('o'), scene.mid);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.b);
    if (scene.fresh) {
      gl.bufferData(gl.ARRAY_BUFFER, scene.data, gl.STATIC_DRAW);
      scene.fresh = false;
    }
    for (const [n, k, o] of [
      ['p', 3, 0],
      ['n', 3, 12],
      ['c', 4, 24]
    ]) {
      const l = gl.getAttribLocation(prog, n);
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, k, gl.FLOAT, false, 40, o);
    }
    gl.depthMask(true);
    gl.drawArrays(gl.TRIANGLES, 0, scene.solid);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, scene.solid, scene.total - scene.solid);
    gl.depthMask(true);
    over.replaceChildren(
      ...scene.labels.map(l => {
        const [x, y] = see(l.at);
        const e = document.createElement('span');
        e.textContent = l.text;
        if (l.color) e.style.color = l.color;
        if (l.italic) e.style.fontStyle = 'italic';
        if (l.off) e.className = 'off';
        if (l.side) e.className = 'side';
        e.style.left = 50 + x * 50 + '%';
        e.style.top = 50 - y * 50 + '%';
        return e;
      })
    );
  }

  // ---------- building a scene ----------
  const sub = (a, b) => a.map((x, i) => x - b[i]);
  const len = a => Math.hypot(...a);
  const unit = a => {
    const l = len(a) || 1;
    return a.map(x => x / l);
  };

  class Scene {
    constructor(scale) {
      this.scale = scale;
      this.mid = [0, 0, 0];
      this.a = [];
      this.b = [];
      this.labels = [];
    }
    tri(p, n, c, alpha = 1) {
      const T = alpha < 1 ? this.b : this.a;
      p.forEach((q, i) => T.push(...q, ...(n ? (Array.isArray(n[0]) ? n[i] : n) : [0, 0, 0]), ...c, alpha));
    }
    quad(p, n, c, alpha) {
      this.tri([p[0], p[1], p[2]], n, c, alpha);
      this.tri([p[0], p[2], p[3]], n, c, alpha);
    }
    tube(p, q, r, c, k = 6) {
      const d = unit(sub(q, p));
      const e = unit(cross3(d, Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
      const f = cross3(d, e);
      const at = i => {
        const t = (2 * Math.PI * i) / k;
        return e.map((x, j) => x * Math.cos(t) + f[j] * Math.sin(t));
      };
      for (let i = 0; i < k; i++) {
        const u = at(i);
        const v = at(i + 1);
        const o = (m, w) => m.map((x, j) => x + r * w[j]);
        this.tri([o(p, u), o(q, u), o(q, v)], [u, u, v], c);
        this.tri([o(p, u), o(q, v), o(p, v)], [u, v, v], c);
      }
    }
    ball(p, r, c, k = 10) {
      const at = (i, j) => {
        const s = (Math.PI * i) / k;
        const t = (2 * Math.PI * j) / k;
        return [Math.sin(s) * Math.cos(t), Math.sin(s) * Math.sin(t), Math.cos(s)];
      };
      const o = u => p.map((x, i) => x + r * u[i]);
      for (let i = 0; i < k; i++)
        for (let j = 0; j < k; j++) {
          const Q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
          this.tri([o(Q[0]), o(Q[1]), o(Q[2])], [Q[0], Q[1], Q[2]], c);
          this.tri([o(Q[0]), o(Q[2]), o(Q[3])], [Q[0], Q[2], Q[3]], c);
        }
    }
    text(at, text, o = {}) {
      this.labels.push({ at, text, ...o });
    }
    axes(R, names, lo = -R) {
      const g = rgb('#9aa1a6');
      [0, 1, 2].forEach(i => {
        if (!names[i]) return;
        const p = [0, 0, 0];
        const q = [0, 0, 0];
        p[i] = lo;
        q[i] = R;
        this.tube(p, q, R * 0.006, g, 4);
        q[i] = R * 1.09;
        this.text(q, names[i], { italic: true });
      });
    }
    show(label) {
      if (!setup()) return null;
      scene = this;
      this.solid = this.a.length / 10;
      this.total = this.solid + this.b.length / 10;
      this.data = new Float32Array(this.a.concat(this.b));
      this.a = this.b = null;
      this.fresh = true;
      wrap.setAttribute('aria-label', label);
      requestAnimationFrame(render);
      return wrap;
    }
  }

  // ---------- f = 0 in a cube, by marching tetrahedra ----------
  const TETS = [
    [0, 5, 1, 6],
    [0, 1, 2, 6],
    [0, 2, 3, 6],
    [0, 3, 7, 6],
    [0, 7, 4, 6],
    [0, 4, 5, 6]
  ];
  const CORNER = [
    [0, 0, 0],
    [1, 0, 0],
    [1, 1, 0],
    [0, 1, 0],
    [0, 0, 1],
    [1, 0, 1],
    [1, 1, 1],
    [0, 1, 1]
  ];

  // the surface f = 0 in a cube, by marching tetrahedra
  function surface(f, R, N) {
    const at = i => -R + (2 * R * (i + 0.0137 * (i > 0 && i < N))) / N;
    const X = Array.from({ length: N + 1 }, (_, i) => at(i));
    const V = new Float64Array((N + 1) ** 3);
    const id = (i, j, k) => (i * (N + 1) + j) * (N + 1) + k;
    const out = [];
    for (let i = 0; i <= N; i++)
      for (let j = 0; j <= N; j++) for (let k = 0; k <= N; k++) V[id(i, j, k)] = f(X[i], X[j], X[k]) || 1e-12;
    const P = new Array(8);
    const v = new Array(8);
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++)
        for (let k = 0; k < N; k++) {
          let pos = 0;
          for (let c = 0; c < 8; c++) {
            const [a, b, d] = CORNER[c];
            v[c] = V[id(i + a, j + b, k + d)];
            if (v[c] > 0) pos++;
          }
          if (pos === 0 || pos === 8) continue;
          for (let c = 0; c < 8; c++) {
            const [a, b, d] = CORNER[c];
            P[c] = [X[i + a], X[j + b], X[k + d]];
          }
          for (const t of TETS) {
            const A = t.filter(c => v[c] > 0);
            const B = t.filter(c => v[c] <= 0);
            if (!A.length || !B.length) continue;
            const m = (a, b) => {
              const s = v[a] / (v[a] - v[b]);
              return P[a].map((x, l) => x + (P[b][l] - x) * s);
            };
            if (A.length === 1) out.push([m(A[0], B[0]), m(A[0], B[1]), m(A[0], B[2])]);
            else if (B.length === 1) out.push([m(A[0], B[0]), m(A[1], B[0]), m(A[2], B[0])]);
            else {
              const q = [m(A[0], B[0]), m(A[0], B[1]), m(A[1], B[1]), m(A[1], B[0])];
              out.push([q[0], q[1], q[2]], [q[0], q[2], q[3]]);
            }
          }
        }
    return out;
  }

  // the gradient of f, by differences
  const grad = (f, p, h) =>
    [0, 1, 2].map(i => {
      const a = [...p];
      const b = [...p];
      a[i] += h;
      b[i] -= h;
      return (f(...a) - f(...b)) / (2 * h);
    });
  // where all of F vanish, as segments: the zeros of a second function on the surface of the first
  function curve(F, R, N) {
    const cell = (2 * R) / N;
    // Newton's method for all of F at once, with the smallest step each time. null when p is not near a common zero
    const onto = p => {
      let q = p;
      for (let t = 0; t < 12; t++) {
        const v = F.map(f => f(...q));
        const J = F.map(f => grad(f, q, 1e-5));
        const s = J.map(g => len(g) || 1);
        const M = [0, 1, 2].map(i =>
          [0, 1, 2].map(j => J.reduce((a, g, k) => a + (g[i] * g[j]) / s[k] ** 2, i === j ? 1e-7 : 0))
        );
        const b = [0, 1, 2].map(i => -J.reduce((a, g, k) => a + (g[i] * v[k]) / s[k] ** 2, 0));
        const c = [cross3(M[1], M[2]), cross3(M[2], M[0]), cross3(M[0], M[1])];
        const D = M[0].reduce((a, x, i) => a + x * c[0][i], 0);
        if (!D) return null;
        const d = [0, 1, 2].map(i => (c[0][i] * b[0] + c[1][i] * b[1] + c[2][i] * b[2]) / D);
        const l = len(d);
        q = q.map((x, i) => x + d[i] * Math.min(1, cell / (l || 1)));
        if (l < 1e-9) break;
      }
      return len(sub(q, p)) < 2.5 * cell &&
        F.every(f => Math.abs(f(...q)) < 1e-7 * (1 + len(grad(f, q, 1e-5))))
        ? q
        : null;
    };
    const near = (f, p) => Math.abs(f(...p)) <= 0.6 * ((2 * R) / N) * (len(grad(f, p, 1e-4)) + cell) + 1e-9;
    for (let a = 0; a < F.length; a++)
      for (let b = 0; b < F.length; b++) {
        if (a === b) continue;
        const out = [];
        const rest = F.filter((_, i) => i !== a && i !== b);
        for (const T of surface(F[a], R, N)) {
          const v = T.map(p => F[b](...p) || 1e-13);
          const S = [];
          for (let i = 0; i < 3; i++) {
            const j = (i + 1) % 3;
            if (v[i] > 0 !== v[j] > 0) {
              const s = v[i] / (v[i] - v[j]);
              S.push(T[i].map((x, l) => x + (T[j][l] - x) * s));
            }
          }
          if (
            S.length === 2 &&
            rest.every(f =>
              near(
                f,
                S[0].map((x, l) => (x + S[1][l]) / 2)
              )
            )
          )
            out.push(S);
        }
        const good = out
          .map(S => S.map(onto))
          .filter(S => S[0] && S[1] && len(sub(S[0], S[1])) < 2.5 * cell && len(sub(S[0], S[1])) > 1e-7);
        if (good.length > 3) return good;
      }
    return [];
  }

  // spec as in pictures.js, for three variables. reader and points come from there
  function primes(spec, { vars, on, reader, points, color, names = vars.map(v => v.replace('_', '')) }) {
    const pts = spec.p.filter(p => p.h === 3).map(p => [p, (p.pts = p.pts || points(p, vars))]);
    const R = Math.min(
      40,
      Math.max(
        2.4,
        1.3 *
          Math.max(
            0,
            ...pts
              .flatMap(x => x[1])
              .flat()
              .map(Math.abs)
          )
      )
    );
    const S = new Scene(0.66 / R);
    const shown = spec.p.filter(p => p.h === 1);
    const many = spec.p.some(p => p.h > 1) || shown.length > 1;
    S.axes(R, names);
    for (const p of shown) {
      const f = reader(p.s[0], vars);
      const key = 'm' + R;
      p[key] = p[key] || surface(f, R, 34).map(T => [T, T.map(q => unit(grad(f, q, 1e-3)))]);
      const c = rgb(color(p.d));
      for (const [T, n] of p[key]) S.tri(T, n, c, on ? (p === on ? 0.85 : 0.16) : many ? 0.5 : 1);
    }
    for (const p of spec.p.filter(p => p.h === 2)) {
      const F = p.s.map(s => reader(s, vars));
      const key = 'm' + R;
      p[key] = p[key] || curve(F, R, 30);
      p.none = !p[key].length;
      const c = rgb(color(p.d));
      for (const [a, b] of p[key]) S.tube(a, b, R * (p === on ? 0.028 : 0.017), c, 5);
    }
    for (const [p, L] of pts) for (const q of L) S.ball(q, R * (p === on ? 0.06 : 0.042), rgb(color(p.d)));
    return S.show('The real points of the primes, in three dimensions');
  }
  // over each point of the plane, the height is the dimension of the fiber
  function fibers(spec, { vars, on, segments, R, color }) {
    const H = R * 0.55;
    const S = new Scene(0.61 / R);
    const zero = spec.p.find(p => p.h === 0 && p.s.every(s => s === '0'));
    const g = rgb('#c9ced2');
    const fl = (x, y) => [x, y, 0];
    const names = vars.map(v => v.replace('_', ''));
    const base = zero ? zero.d : 0;
    S.axes(R, names);
    const lift = 0;
    const top = Math.max(1, ...spec.p.map(p => p.d));
    S.mid = [0, 0, H * top * 0.42];
    S.tube([0, 0, 0], [0, 0, H * top * 1.12], R * 0.005, rgb('#9aa1a6'), 4);
    for (let d = 1; d <= top; d++) S.text([0, 0, H * d], String(d), { color: '#5b625c', side: true });
    S.text([0, 0, H * top * 1.2], 'dim', { color: '#5b625c' });
    S.quad([fl(-R, -R), fl(R, -R), fl(R, R), fl(-R, R)], [0, 0, 1], g, 0.3);
    if (base)
      S.quad(
        [
          [-R, -R, H * base],
          [R, -R, H * base],
          [R, R, H * base],
          [-R, R, H * base]
        ],
        [0, 0, 1],
        rgb(color(base)),
        0.45
      );
    for (const p of spec.p.filter(p => p.h === 1)) {
      const c = rgb(color(p.d));
      for (const [a, b] of segments(p)) {
        S.tube([...a, lift], [...b, lift], R * (p === on ? 0.022 : 0.012), c, 5);
        if (p.d > base) {
          const n = unit([b[1] - a[1], a[0] - b[0], 0]);
          S.quad(
            [
              [...a, H * base],
              [...b, H * base],
              [...b, H * p.d],
              [...a, H * p.d]
            ],
            n,
            c,
            0.5
          );
          S.tube([...a, H * p.d], [...b, H * p.d], R * 0.009, c, 4);
        }
      }
    }
    for (const p of spec.p.filter(p => p.h === 2))
      for (const [x, y] of p.pts || []) {
        const c = rgb(color(p.d));
        S.ball([x, y, lift], R * 0.032, c);
        if (p.d) {
          S.tube([x, y, 0], [x, y, H * p.d], R * (p === on ? 0.034 : 0.022), c, 8);
          S.ball([x, y, H * p.d], R * 0.04, c);
        }
      }
    return S.show('The dimension of the fiber as a height over the plane');
  }
  // the monomials not in a monomial ideal in three variables, as unit cubes
  function staircase(gens, names, shown, B, colors) {
    const D = Math.min(12, Math.max(...gens.flat()) + 1);
    const S = new Scene(1.12 / D);
    const out = (a, b, c) =>
      a >= 0 &&
      b >= 0 &&
      c >= 0 &&
      a < D &&
      b < D &&
      c < D &&
      !gens.some(g => g[0] <= a && g[1] <= b && g[2] <= c);
    const C = ['#8fd0d6', '#2f9ba6', '#c9e8ea'].map(rgb);
    const m = D * 0.42;
    const q = (a, b, c) => [a - m, b - m, c - m];
    const edge = (p, r) => S.tube(p, r, D * 0.0035, rgb('#1f6a72'), 4);
    for (let a = 0; a < D; a++)
      for (let b = 0; b < D; b++)
        for (let c = 0; c < D; c++) {
          if (!out(a, b, c)) continue;
          const F = [
            [[1, 0, 0], [q(a + 1, b, c), q(a + 1, b + 1, c), q(a + 1, b + 1, c + 1), q(a + 1, b, c + 1)], 0],
            [[0, 1, 0], [q(a, b + 1, c), q(a + 1, b + 1, c), q(a + 1, b + 1, c + 1), q(a, b + 1, c + 1)], 1],
            [[0, 0, 1], [q(a, b, c + 1), q(a + 1, b, c + 1), q(a + 1, b + 1, c + 1), q(a, b + 1, c + 1)], 2]
          ];
          for (const [n, P, k] of F)
            if (!out(a + n[0], b + n[1], c + n[2])) {
              S.quad(P, [0, 0, 0], C[k]);
              for (let i = 0; i < 4; i++) edge(P[i], P[(i + 1) % 4]);
            }
        }
    [0, 1, 2].forEach(i => {
      const p = [0, 0, 0];
      const r = [0, 0, 0];
      r[i] = D + 0.5;
      S.tube(q(...p), q(...r), D * 0.005, rgb('#7d858a'), 4);
      r[i] = D + 0.95;
      S.text(q(...r), names[i], { italic: true });
    });
    if (B) for (const i of [2, 3]) for (const [b] of B[i] || []) S.ball(q(...b), D * 0.021, rgb(colors[i]));
    gens.forEach((g, i) => {
      S.ball(q(...g), D * 0.021, rgb('#BA0C2F'));
      if (gens.length < 9) S.text(q(...g), shown[i], { color: '#BA0C2F', off: true });
    });
    if (view.stairs !== true) {
      view = { a: Math.PI + 0.78, b: 0.6, stairs: true };
    }
    return S.show('The staircase of the ideal: a cube for each monomial that is not in it');
  }
  // z = f(x, y)
  function graph(f, { R, names, zero }) {
    const N = 72;
    const V = [];
    const all = [];
    for (let i = 0; i <= N; i++) {
      V.push([]);
      for (let j = 0; j <= N; j++) {
        const z = f(-R + (2 * R * i) / N, -R + (2 * R * j) / N);
        V[i].push(z);
        all.push(Math.abs(z));
      }
    }
    all.sort((a, b) => a - b);
    const top = all[Math.floor(all.length * 0.85)] || 1;
    const k = (R * 0.8) / top;
    const S = new Scene(0.62 / R);
    const P = (i, j) => [-R + (2 * R * i) / N, -R + (2 * R * j) / N, V[i][j] * k];
    const lim = R * 1.02;
    const nor = (i, j) => {
      const h = (2 * R) / N;
      const a = V[Math.min(N, i + 1)][j] - V[Math.max(0, i - 1)][j];
      const b = V[i][Math.min(N, j + 1)] - V[i][Math.max(0, j - 1)];
      return unit([(-a * k) / (2 * h), (-b * k) / (2 * h), 1]);
    };
    const c = rgb('#1295a3');
    const clip = T => {
      // the part of a triangle with |z| at most lim
      let Q = T;
      for (const s of [1, -1]) {
        const out = [];
        Q.forEach((p, i) => {
          const q = Q[(i + 1) % Q.length];
          const a = lim - s * p[0][2];
          const b = lim - s * q[0][2];
          if (a >= 0) out.push(p);
          if (a * b < 0) {
            const t = a / (a - b);
            out.push([p[0].map((x, l) => x + (q[0][l] - x) * t), p[1].map((x, l) => x + (q[1][l] - x) * t)]);
          }
        });
        Q = out;
        if (Q.length < 3) return;
      }
      for (let i = 1; i + 1 < Q.length; i++)
        S.tri([Q[0][0], Q[i][0], Q[i + 1][0]], [Q[0][1], Q[i][1], Q[i + 1][1]], c);
    };
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        const q = [
          [i, j],
          [i + 1, j],
          [i + 1, j + 1],
          [i, j + 1]
        ].map(([a, b]) => [P(a, b), nor(a, b)]);
        clip([q[0], q[1], q[2]]);
        clip([q[0], q[2], q[3]]);
      }
    S.axes(R, [...names, 'f']);
    const g = rgb('#9aa1a6');
    S.quad(
      [
        [-R, -R, 0],
        [R, -R, 0],
        [R, R, 0],
        [-R, R, 0]
      ],
      [0, 0, 1],
      g,
      0.25
    );
    for (const [a, b] of zero) S.tube([...a, 0], [...b, 0], R * 0.014, rgb('#BA0C2F'), 5);
    const v = (() => {
      const p = 10 ** Math.floor(Math.log10(top));
      const m = top / p;
      return (m >= 5 ? 5 : m >= 2 ? 2 : 1) * p;
    })();
    for (const s of [v, -v])
      S.text([0, 0, s * k], String(+s.toPrecision(2)).replace('-', '−'), { color: '#5b625c', side: true });
    return S.show('The graph of the polynomial over the plane, with its zeros marked');
  }
  // the unit cube and its image, with the real eigenlines and eigenplanes
  function matrix3(A, E) {
    const at = v => A.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
    const C = [0, 1].flatMap(a => [0, 1].flatMap(b => [0, 1].map(c => [a, b, c])));
    const R = Math.max(1.6, 1.15 * Math.max(...C.map(at).flat().map(Math.abs)));
    const S = new Scene(0.72 / R);
    const W = [
      [0, 1, 3, 2],
      [4, 5, 7, 6],
      [0, 1, 5, 4],
      [2, 3, 7, 6],
      [0, 2, 6, 4],
      [1, 3, 7, 5]
    ];
    S.axes(R, ['', '', '']);
    const P = C.map(at);
    for (const w of W) {
      const Q = w.map(i => P[i]);
      const n = cross3(sub(Q[1], Q[0]), sub(Q[3], Q[0]));
      if (len(n) > 1e-9) S.quad(Q, unit(n), rgb('#1295a3'), 0.35);
      for (let i = 0; i < 4; i++) {
        const a = w[i];
        const b = w[(i + 1) % 4];
        if (len(sub(P[a], P[b])) > 1e-9) S.tube(P[a], P[b], R * 0.006, rgb('#005f68'), 4);
        S.tube(C[a], C[b], R * 0.004, rgb('#9aa1a6'), 4);
      }
    }
    [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1]
    ].forEach(e => {
      const q = at(e);
      if (len(q) > 1e-9) {
        S.tube([0, 0, 0], q, R * 0.014, rgb('#005f68'), 6);
        S.ball(q, R * 0.03, rgb('#005f68'));
      }
    });
    for (const e of E)
      if (e.v) {
        const m = e.v.map(x => x * R);
        S.tube(
          m.map(x => -x),
          m,
          R * 0.011,
          rgb('#BA0C2F'),
          5
        );
      } else plate(S, e.normal, R * 0.9, '#BA0C2F', 0.22);
    return S.show('The unit cube and its image under the matrix');
  }
  function plate(S, n, R, c, alpha) {
    const u = unit(cross3(n, Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
    const v = cross3(n, u);
    const p = (a, b) => u.map((x, i) => R * (a * x + b * v[i]));
    S.quad([p(-1, -1), p(1, -1), p(1, 1), p(-1, 1)], unit(n), rgb(c), alpha);
  }

  // lines and planes through the origin
  function subspaces(L) {
    const R = 1;
    const S = new Scene(0.72);
    S.axes(R, ['', '', '']);
    for (const s of L) {
      const c = s.on ? '#1295a3' : '#aab0b4';
      if (s.b.length === 1) {
        const v = unit(s.b[0]);
        S.tube(
          v.map(x => -x),
          v,
          0.016,
          rgb(c)
        );
      }
      if (s.b.length === 2) plate(S, unit(cross3(s.b[0], s.b[1])), R, c, s.on ? 0.5 : 0.3);
      if (s.b.length === 3 && s.on)
        for (const n of [
          [1, 0, 0],
          [0, 1, 0],
          [0, 0, 1]
        ])
          for (const t of [-0.8, 0.8]) {
            const u = n.map(x => (x ? 0 : 0.8));
            const a = u.findIndex(x => x);
            const b = u.findIndex((x, i) => x && i !== a);
            const p = (x, y) => {
              const q = n.map(z => z * t);
              q[a] = x * 0.8;
              q[b] = y * 0.8;
              return q;
            };
            S.quad([p(-1, -1), p(1, -1), p(1, 1), p(-1, 1)], n, rgb(c), 0.15);
          }
    }
    S.ball([0, 0, 0], 0.035, rgb('#5b625c'));
    return S.show('The subspaces of three dimensional space');
  }
  // A point of the projective plane is a line through the origin. It meets the plane z = 1 in one point, or lies in z = 0 and is a point at infinity.
  // We draw the upper half of the sphere, the plane, the curve on both, and some of the lines
  function sphere(cone, { vars, reader }) {
    const W = 1.75;
    const S = new Scene(0.42);
    const c = rgb('#1295a3');
    const flat = rgb('#1f5fbf');
    const g = rgb('#aab0b4');
    const red = rgb('#BA0C2F');
    const names = vars.map(v => v.replace('_', ''));
    const k = 32;
    S.mid = [0, 0, 0.5];
    if (!view.ball) view = { a: -0.65, b: 0.3, ball: true };
    const at = (i, j) => {
      const s = ((Math.PI / 2) * i) / k;
      const t = (2 * Math.PI * j) / k;
      return [Math.sin(s) * Math.cos(t), Math.sin(s) * Math.sin(t), Math.cos(s)];
    };
    for (let i = 0; i < k; i++)
      for (let j = 0; j < k; j++) {
        const Q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
        S.tri([Q[0], Q[1], Q[2]], [Q[0], Q[1], Q[2]], g, 0.3);
        S.tri([Q[0], Q[2], Q[3]], [Q[0], Q[2], Q[3]], g, 0.3);
      }
    for (let j = 0; j < 72; j++) {
      const a = (j * Math.PI) / 36;
      const b = ((j + 1) * Math.PI) / 36;
      S.tube([Math.cos(a), Math.sin(a), 0], [Math.cos(b), Math.sin(b), 0], 0.008, rgb('#5b625c'), 5);
    }
    S.quad(
      [
        [-W, -W, 1],
        [W, -W, 1],
        [W, W, 1],
        [-W, W, 1]
      ],
      [0, 0, 1],
      rgb('#7a9fd0'),
      0.16
    );
    for (const [a, b] of [
      [
        [-W, -W, 1],
        [W, -W, 1]
      ],
      [
        [W, -W, 1],
        [W, W, 1]
      ],
      [
        [W, W, 1],
        [-W, W, 1]
      ],
      [
        [-W, W, 1],
        [-W, -W, 1]
      ]
    ])
      S.tube(a, b, 0.005, rgb('#7a9fd0'), 4);
    S.ball([0, 0, 0], 0.03, rgb('#5b625c'));
    const up = p => (p[2] < 0 ? p.map(x => -x) : p);
    const on = p => [p[0] / p[2], p[1] / p[2], 1];
    const inside = p => p[2] > 0.05 && Math.abs(p[0] / p[2]) < W && Math.abs(p[1] / p[2]) < W;
    const ball = (x, y, z) => x * x + y * y + z * z - 1;
    const seen = [];
    const ray = p => S.tube([0, 0, 0], on(p), 0.004, rgb('#5b625c'), 4);
    const far = [];
    for (const P of cone) {
      const F = P.s.map(s => reader(s, vars));
      if (P.h === 1) {
        P.arc = P.arc || curve([ball, F[0]], 1.06, 46);
        const L = P.arc.filter(([a, b]) => a[2] > -1e-6 && b[2] > -1e-6);
        for (const [a, b] of L) {
          S.tube(a, b, 0.016, c, 5);
          if (inside(a) && inside(b)) S.tube(on(a), on(b), 0.016, flat, 5);
          if (inside(a) && !seen.some(q => len(sub(q, a)) < 0.33)) {
            seen.push(a);
            ray(a);
          }
        }
        // zeros of the equation at z = 0, also where it does not change sign
        const h = t => F[0](Math.cos(t), Math.sin(t), 0);
        const N = 1440;
        const v = Array.from({ length: N + 2 }, (_, i) => h((Math.PI * i) / N));
        const top = Math.max(...v.map(Math.abs));
        if (top > 1e-12)
          for (let i = 0; i < N; i++) {
            let a = (Math.PI * i) / N,
              b = (Math.PI * (i + 1)) / N;
            if (Math.abs(v[i]) < 1e-13 * top) far.push(a);
            else if (v[i] * v[i + 1] < 0) {
              for (let t = 0; t < 50; t++) {
                const m = (a + b) / 2;
                if (h(m) * v[i] > 0) a = m;
                else b = m;
              }
              far.push(a);
            } else {
              const w = v[i ? i - 1 : N - 1];
              if (
                Math.abs(v[i]) < Math.abs(w) &&
                Math.abs(v[i]) <= Math.abs(v[i + 1]) &&
                Math.abs(v[i]) < 2e-5 * top
              )
                far.push(a);
            }
          }
      }
      if (P.h === 2) {
        P.ray =
          P.ray ||
          curve(F, 1.06, 24)
            .filter(([a, b]) => (len(a) - 1) * (len(b) - 1) <= 0)
            .map(([a]) => up(unit(a)));
        for (const q of P.ray) {
          S.ball(q, 0.035, c);
          if (q[2] > 1e-6 && inside(q)) {
            S.ball(on(q), 0.035, flat);
            ray(q);
          } else if (Math.abs(q[2]) < 1e-3)
            S.ball(
              q.map(x => -x),
              0.035,
              red
            );
        }
      }
    }
    const pts = [];
    for (const t of far)
      if (!pts.some(s => Math.min(Math.abs(s - t), Math.PI - Math.abs(s - t)) < 0.01)) pts.push(t);
    for (const t of pts) for (const e of [1, -1]) S.ball([e * Math.cos(t), e * Math.sin(t), 0], 0.045, red);
    S.text([-W, W, 1.12], `${names[2]} = 1`, { color: '#1f5fbf' });
    S.text([0.8, -0.8, -0.08], `${names[2]} = 0`, {});
    return S.show(
      'The projective plane: the upper half of a sphere, the plane where the last coordinate is 1, and the curve on both'
    );
  }

  // the points over Z/p as balls
  function lattice(L, p, names, color) {
    const m = (p - 1) / 2;
    const S = new Scene(1.05 / p);
    const P = v => v.map(x => x - m);
    for (const [v, d] of L)
      S.ball(P(v), d > 0 ? 0.2 : 0.06, rgb(d > 0 ? color(d) : '#b9bfc3'), d > 0 ? 8 : 4);
    [0, 1, 2].forEach(i => {
      const q = [0, 0, 0];
      q[i] = p - 0.3;
      S.tube(P([0, 0, 0]), P(q), 0.025, rgb('#9aa1a6'), 4);
      q[i] = p;
      S.text(P(q), names[i], { italic: true });
    });
    return S.show('All points with coordinates in the field');
  }
  const usual = () => {
    if (view.stairs) view = { a: -0.65, b: 0.42 };
  };
  return {
    primes: (...a) => {
      usual();
      return primes(...a);
    },
    fibers: (...a) => {
      usual();
      return fibers(...a);
    },
    staircase,
    render,
    ...Object.fromEntries(
      Object.entries({ graph, matrix3, subspaces, sphere, lattice }).map(([k, f]) => [
        k,
        (...a) => {
          usual();
          return f(...a);
        }
      ])
    )
  };
})();
