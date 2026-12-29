// Runs Macaulay2 (WebAssembly build by Yanshu Wang) in a web worker and keeps it running between commands.
// M2 reads its commands from stdin. We replace that read by one that waits for the next message (JSPI).
// The files are in the folder m2 next to this one. See m2/README.txt. A page opened from disk cannot read them there, so it takes them from the site.
const M2_FILES = location.protocol === 'file:' ? 'https://benbettsmath.github.io/tools/m2/' : new URL('m2/', document.currentScript.src).href;

function m2Worker(B) {
  const post = (k, v) => postMessage({ k, v });
  const enc = new TextEncoder();
  let q = [], wake = null, main;
  onmessage = e => { q.push(...enc.encode(e.data + '\n')); if (wake) { const w = wake; wake = null; w(); } };
  const stdin = async (iov, n, p) => {
    while (!q.length) { post('idle'); await new Promise(r => wake = r); }
    iov >>>= 0; p >>>= 0;
    let tot = 0;
    for (let i = 0; i < n && q.length; i++) {
      const ptr = HEAPU32[(iov + 8 * i) >>> 2], len = HEAPU32[(iov + 8 * i + 4) >>> 2];
      const part = q.splice(0, len);
      HEAPU8.set(part, ptr); tot += part.length;
    }
    HEAPU32[p >>> 2] = tot;
    return 0;
  };
  (async () => {
    // The data holds the files of all packages, 141 MB. We unpack it in pieces and keep only what we use, so it never sits in memory as a whole.
    importScripts(B + 'fzstd.js');
    const DROP = /\/Macaulay2\/(MatrixSchubert|SchurVeronese|Matroids|SimplicialComplexes|NormalToricVarieties|Visualize|Style|Macaulay2Doc|CotangentSchubert|CoincidentRootLoci|ReflexivePolytopesDB|Cremona|MonomialAlgebras|NumericalSchubertCalculus|SpecialFanoFourfolds|DGAlgebras|NumericalAlgebraicGeometry|MatrixFactorizations|SubalgebraBases|LieAlgebraRepresentations)\/|\/emacs\/|\/man\//, EMPTY = /\/tests\/|\/Polyhedra\/documentation\//;
    const js = await (await fetch(B + 'M2.data.js')).text(), f0 = js.indexOf('"files"'), a0 = js.indexOf('[', f0), a1 = js.indexOf(']', a0), all = JSON.parse(js.slice(a0, a1 + 1)), keep = []; let size = 0;
    for (const x of all) if (!DROP.test(x.filename)) { const to = EMPTY.test(x.filename) ? x.start : x.end; keep.push({ from: x.start, to, at: size, x }); size += to - x.start; }
    keep.sort((a, b) => a.from - b.from); const box = new Uint8Array(size); let pos = 0, k = 0;
    const un = new fzstd.Decompress(c => { const end = pos + c.length; while (k < keep.length && keep[k].from < end) { const x = keep[k], s = Math.max(x.from, pos), t = Math.min(x.to, end); if (t > s) box.set(c.subarray(s - pos, t - pos), x.at + s - x.from); if (x.to <= end) k++; else break; } pos = end; });
    const r = await fetch(B + 'M2.data.zst'); if (!r.ok) throw new Error('could not download ' + B + 'M2.data.zst');
    const total = +r.headers.get('content-length') || 19e6, rd = r.body.getReader(); let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; un.push(value); got += value.length; post('load', Math.min(.99, got / total)); } un.push(new Uint8Array(0), true); post('load', 1);
    // this build has no index of the documentation, so each package would read all of its documentation: we skip that
    const doc = keep.find(x => x.x.filename.endsWith('/Core/packages.m2')); if (doc) { const p = box.subarray(doc.at, doc.at + doc.to - doc.from), t = new TextDecoder('latin1').decode(p), m = /if loadPackageOptions#\?pkgname and not loadPackageOptions#pkgname\.LoadDocumentation\s+and currentPackage#\?rawKeyDB and isOpen currentPackage#rawKeyDB then/.exec(t); if (m) p.set(enc.encode('if true then'.padEnd(m[0].length)), m.index); }
    let data = box.buffer; const list = JSON.stringify(keep.map(x => ({ filename: x.x.filename, start: x.at, end: x.at + x.to - x.from })));
    self.Module = {
      thisProgram: '/m2/bin/M2-binary', noInitialRun: true, locateFile: f => B + f, getPreloadedPackage: () => { const d = data; data = null; return d; },
      print: s => post('out', s), printErr: s => post('err', s), onAbort: w => post('dead', String(w)),
      instantiateWasm: (info, cb) => {
        const read = info.env.fd_read;
        info.env.fd_read = new WebAssembly.Suspending((fd, iov, n, p) => fd === 0 ? stdin(iov, n, p) : read(fd, iov, n, p));
        WebAssembly.instantiateStreaming(fetch(B + 'M2-binary.wasm'), info)
          .then(s => { main = s.instance.exports.main; cb(s.instance, s.module); }, x => post('dead', String(x)));
        return {};
      },
      onRuntimeInitialized: () => setTimeout(() => {
        const a = ['/m2/bin/M2-binary', '--silent', '--no-readline'], argv = stackAlloc((a.length + 1) * 4) >>> 0;
        a.forEach((s, i) => HEAPU32[(argv + 4 * i) >>> 2] = stringToUTF8OnStack(s));
        HEAPU32[(argv + 4 * a.length) >>> 2] = 0;
        WebAssembly.promising(main)(a.length, argv).then(() => post('dead', 'Macaulay2 exited'), x => post('dead', String(x)));
      }, 0)
    };
    importScripts(URL.createObjectURL(new Blob([js.slice(0, a0) + list + js.slice(a1 + 1)], { type: 'text/javascript' }))); importScripts(B + 'M2-binary.js');
  })().catch(x => post('dead', String(x)));
}

const HEAP = '<< "@@H" << (GCstats())#"heapSize" << endl;', heapOf = r => { const m = /@@H(-?\d+)/.exec(r.out.join(' ')); return m ? (+m[1] < 0 ? +m[1] + 2 ** 32 : +m[1]) / 2 ** 20 : 0; }; // in MB
class M2Engine {
  constructor(onstatus) { this.onstatus = onstatus; this.jobs = []; this.cur = null; this.start(); }
  start() {
    this.ready = false; this.out = []; this.err = [];
    const url = URL.createObjectURL(new Blob(['(' + m2Worker + ')(' + JSON.stringify(M2_FILES) + ')'], { type: 'text/javascript' }));
    this.w = new Worker(url);
    this.w.onerror = e => this.dead(e.message);
    this.w.onmessage = e => {
      const { k, v } = e.data;
      if (k === 'load') this.onstatus('load', v);
      else if (k === 'out') this.out.push(v);
      else if (k === 'err') this.err.push(v);
      else if (k === 'dead') this.dead(v);
      else if (k === 'idle') {
        if (!this.ready) { this.ready = true; this.onstatus('ready'); }
        else if (this.cur) { const c = this.cur; this.cur = null; c.done({ out: this.out, err: this.err }); }
        this.next();
      }
    };
  }
  next() {
    if (!this.ready || this.cur) return;
    if (this.onfull && this.jobs.length && (this.ran > 25 || Date.now() - this.t0 > 400 && this.ran)) { this.ran = -1; this.jobs.unshift({ line: HEAP, done: r => { if (heapOf(r) > Math.max(480, 2 * (this.base || 0))) this.onfull(); } }); } // in a long run of commands
    this.cur = this.jobs.shift() || null; this.ran = (this.ran || 0) + 1; this.t0 = Date.now(); this.out = []; this.err = [];
    this.onstatus(this.cur ? 'busy' : 'idle');
    if (this.cur) this.w.postMessage(this.cur.line);
  }
  ask(line) { const n = this.count; return this.send(line).finally(() => { this.count = n; }); }
  // one line of Macaulay2 code; resolves to { out, err }
  send(line, front) {
    this.count = (this.count || 0) + 1;
    return new Promise(done => { this.jobs[front ? 'unshift' : 'push']({ line: line.replace(/\s*\n\s*/g, ' '), done }); this.next(); });
  }
  fail(msg) { const all = this.cur ? [this.cur] : []; this.cur = null; all.forEach(j => j.done({ out: [], err: ['error: ' + msg] })); }
  dead(msg) {
    this.w.terminate(); this.ready = false;
    this.fail(/memory/i.test(msg + this.err.join(' ')) ? 'out of memory' : msg); this.onstatus('dead', msg);
  }
  // This build of Macaulay2 never gives memory back. So when nothing is running we end it, and the page starts it again when it needs it.
  sleep() { if (!this.ready || this.cur || this.jobs.length) return false; this.w.terminate(); this.w = null; this.ready = false; this.asleep = true; return true; }
  wake() { this.asleep = false; this.start(); }
  restart() { if (this.w) this.w.terminate(); this.asleep = false; this.ready = false; this.fail('stopped'); this.start(); }
}
