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
    importScripts(B + 'fzstd.js');
    const r = await fetch(B + 'M2.data.zst');
    if (!r.ok) throw new Error('could not download ' + B + 'M2.data.zst');
    const size = +r.headers.get('content-length') || 19e6, rd = r.body.getReader(), parts = [];
    let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; post('load', Math.min(1, got / size)); }
    const c = new Uint8Array(got); let o = 0; for (const x of parts) { c.set(x, o); o += x.length; }
    const d = fzstd.decompress(c), data = d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength);
    self.Module = {
      thisProgram: '/m2/bin/M2-binary', noInitialRun: true, locateFile: f => B + f, getPreloadedPackage: () => data,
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
    importScripts(B + 'M2.data.js'); importScripts(B + 'M2-binary.js');
  })().catch(x => post('dead', String(x)));
}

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
    this.cur = this.jobs.shift() || null; this.out = []; this.err = [];
    this.onstatus(this.cur ? 'busy' : 'idle');
    if (this.cur) this.w.postMessage(this.cur.line);
  }
  // one line of Macaulay2 code; resolves to { out, err }
  send(line, front) {
    return new Promise(done => { this.jobs[front ? 'unshift' : 'push']({ line: line.replace(/\s*\n\s*/g, ' '), done }); this.next(); });
  }
  fail(msg) { const all = this.cur ? [this.cur] : []; this.cur = null; all.forEach(j => j.done({ out: [], err: ['error: ' + msg] })); }
  dead(msg) {
    this.w.terminate(); this.ready = false;
    this.fail(/memory/i.test(msg + this.err.join(' ')) ? 'out of memory' : msg); this.onstatus('dead', msg);
  }
  restart() { this.w.terminate(); this.ready = false; this.fail('stopped'); this.start(); }
}
