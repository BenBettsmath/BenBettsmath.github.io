// Runs Macaulay2 (WebAssembly build by Yanshu Wang) in a web worker and keeps it running between commands.
// M2 reads its commands from stdin. We replace that read by one that waits for the next message (JSPI).
// The files are in the folder m2 next to this one. See m2/README.txt. A page opened from disk cannot read them there, so it takes them from the site.
const M2_FILES =
  location.protocol === 'file:'
    ? 'https://benbettsmath.github.io/tools/m2/'
    : new URL('m2/', document.currentScript.src).href;

// the code of the worker. It is turned into text and started from a Blob
function m2Worker(B) {
  const post = (k, v) => postMessage({ k, v });
  const enc = new TextEncoder();
  let q = [],
    wake = null,
    main;
  onmessage = e => {
    q.push(...enc.encode(e.data + '\n'));
    if (wake) {
      const w = wake;
      wake = null;
      w();
    }
  };
  const stdin = async (iov, n, p) => {
    while (!q.length) {
      post('idle');
      await new Promise(r => (wake = r));
    }
    iov >>>= 0;
    p >>>= 0;
    let tot = 0;
    for (let i = 0; i < n && q.length; i++) {
      const ptr = HEAPU32[(iov + 8 * i) >>> 2];
      const len = HEAPU32[(iov + 8 * i + 4) >>> 2];
      const part = q.splice(0, len);
      HEAPU8.set(part, ptr);
      tot += part.length;
    }
    HEAPU32[p >>> 2] = tot;
    return 0;
  };
  // ---------- the files of Macaulay2 ----------
  // M2.data.zst holds the files of all packages, 141 MB. We unpack it in pieces and keep only what we use, so it never
  // sits in memory as a whole. The result is stored in the browser, so this happens on the first visit only.
  // js is M2.data.js, which creates the files, with the new positions.
  const DROP =
    /\/Macaulay2\/(MatrixSchubert|SchurVeronese|Matroids|SimplicialComplexes|NormalToricVarieties|Visualize|Style|Macaulay2Doc|CotangentSchubert|CoincidentRootLoci|ReflexivePolytopesDB|Cremona|MonomialAlgebras|NumericalSchubertCalculus|SpecialFanoFourfolds|DGAlgebras|NumericalAlgebraicGeometry|MatrixFactorizations|SubalgebraBases|LieAlgebraRepresentations)\/|\/emacs\/|\/man\//;
  const EMPTY = /\/tests\/|\/Polyhedra\/documentation\//;
  const STORE = 'm2-1.26.06-files-1'; // change the last number when DROP, EMPTY or the patch below change

  async function readFiles() {
    let store = null;
    try {
      for (const name of await caches.keys()) if (name.startsWith('m2-') && name !== STORE) caches.delete(name);
      store = await caches.open(STORE);
      const [data, js] = await Promise.all([store.match(B + 'files'), store.match(B + 'files.js')]);
      if (data && js) return { data: await data.arrayBuffer(), js: await js.text() };
    } catch (e) {
      store = null; // private windows and pages opened from disk have no storage
    }
    const files = await unpackFiles();
    if (store)
      Promise.all([
        store.put(B + 'files', new Response(files.data.slice(0))),
        store.put(B + 'files.js', new Response(files.js))
      ]).catch(() => {});
    return files;
  }

  async function unpackFiles() {
    importScripts(B + 'fzstd.js');
    const js = await (await fetch(B + 'M2.data.js')).text();
    const start = js.indexOf('[', js.indexOf('"files"'));
    const end = js.indexOf(']', start) + 1;
    const keep = []; // from, to: the position in the unpacked data, at: the position in ours
    let size = 0;
    for (const x of JSON.parse(js.slice(start, end)))
      if (!DROP.test(x.filename)) {
        const to = EMPTY.test(x.filename) ? x.start : x.end;
        keep.push({ name: x.filename, from: x.start, to, at: size });
        size += to - x.start;
      }
    keep.sort((a, b) => a.from - b.from);

    const box = new Uint8Array(size);
    let pos = 0; // how much is unpacked
    let next = 0; // the first file of keep that is not complete
    const unpacker = new fzstd.Decompress(chunk => {
      const stop = pos + chunk.length;
      while (next < keep.length && keep[next].from < stop) {
        const f = keep[next];
        const s = Math.max(f.from, pos);
        const t = Math.min(f.to, stop);
        if (t > s) box.set(chunk.subarray(s - pos, t - pos), f.at + s - f.from);
        if (f.to > stop) break;
        next++;
      }
      pos = stop;
    });
    const response = await fetch(B + 'M2.data.zst');
    if (!response.ok) throw new Error('could not download ' + B + 'M2.data.zst');
    const total = +response.headers.get('content-length') || 19e6;
    const reader = response.body.getReader();
    for (let got = 0; ;) {
      const { done, value } = await reader.read();
      if (done) break;
      unpacker.push(value);
      got += value.length;
      post('load', Math.min(0.99, got / total));
    }
    unpacker.push(new Uint8Array(0), true);
    post('load', 1);

    // This build has no index of the documentation, so every package would read all of its documentation. We skip that.
    const core = keep.find(f => f.name.endsWith('/Core/packages.m2'));
    if (core) {
      const bytes = box.subarray(core.at, core.at + core.to - core.from);
      const test =
        /if loadPackageOptions#\?pkgname and not loadPackageOptions#pkgname\.LoadDocumentation\s+and currentPackage#\?rawKeyDB and isOpen currentPackage#rawKeyDB then/.exec(
          new TextDecoder('latin1').decode(bytes)
        );
      if (test) bytes.set(enc.encode('if true then'.padEnd(test[0].length)), test.index);
    }
    const list = keep.map(f => ({ filename: f.name, start: f.at, end: f.at + f.to - f.from }));
    return { data: box.buffer, js: js.slice(0, start) + JSON.stringify(list) + js.slice(end) };
  }

  (async () => {
    const files = await readFiles();
    let data = files.data;
    self.Module = {
      thisProgram: '/m2/bin/M2-binary',
      noInitialRun: true,
      locateFile: f => B + f,
      getPreloadedPackage: () => {
        const d = data;
        data = null;
        return d;
      },
      print: s => post('out', s),
      printErr: s => post('err', s),
      onAbort: w => post('dead', String(w)),
      instantiateWasm: (info, cb) => {
        const read = info.env.fd_read;
        info.env.fd_read = new WebAssembly.Suspending((fd, iov, n, p) =>
          fd === 0 ? stdin(iov, n, p) : read(fd, iov, n, p)
        );
        WebAssembly.instantiateStreaming(fetch(B + 'M2-binary.wasm'), info).then(
          s => {
            main = s.instance.exports.main;
            cb(s.instance, s.module);
          },
          x => post('dead', String(x))
        );
        return {};
      },
      onRuntimeInitialized: () =>
        setTimeout(() => {
          const a = ['/m2/bin/M2-binary', '--silent', '--no-readline'];
          const argv = stackAlloc((a.length + 1) * 4) >>> 0;
          a.forEach((s, i) => (HEAPU32[(argv + 4 * i) >>> 2] = stringToUTF8OnStack(s)));
          HEAPU32[(argv + 4 * a.length) >>> 2] = 0;
          WebAssembly.promising(main)(a.length, argv).then(
            () => post('dead', 'Macaulay2 exited'),
            x => post('dead', String(x))
          );
        }, 0)
    };
    importScripts(URL.createObjectURL(new Blob([files.js], { type: 'text/javascript' })));
    importScripts(B + 'M2-binary.js');
  })().catch(x => post('dead', String(x)));
}

const HEAP = '<< "@@H" << (GCstats())#"heapSize" << endl;';
const heapOf = r => {
  const m = /@@H(-?\d+)/.exec(r.out.join(' '));
  return m ? (+m[1] < 0 ? +m[1] + 2 ** 32 : +m[1]) / 2 ** 20 : 0;
}; // in MB
class M2Engine {
  constructor(onstatus) {
    this.onstatus = onstatus;
    this.jobs = [];
    this.cur = null;
    this.start();
  }
  start() {
    this.ready = false;
    this.out = [];
    this.err = [];
    const url = URL.createObjectURL(
      new Blob(['(' + m2Worker + ')(' + JSON.stringify(M2_FILES) + ')'], { type: 'text/javascript' })
    );
    this.w = new Worker(url);
    this.w.onerror = e => this.dead(e.message);
    this.w.onmessage = e => {
      const { k, v } = e.data;
      if (k === 'load') this.onstatus('load', v);
      else if (k === 'out') this.out.push(v);
      else if (k === 'err') this.err.push(v);
      else if (k === 'dead') this.dead(v);
      else if (k === 'idle') {
        if (!this.ready) {
          this.ready = true;
          this.onstatus('ready');
        } else if (this.cur) {
          const c = this.cur;
          this.cur = null;
          c.done({ out: this.out, err: this.err });
        }
        this.next();
      }
    };
  }
  next() {
    if (!this.ready || this.cur) return;
    if (this.onfull && this.jobs.length && (this.ran > 25 || (Date.now() - this.t0 > 400 && this.ran))) {
      this.ran = -1;
      this.jobs.unshift({
        line: HEAP,
        done: r => {
          if (heapOf(r) > Math.max(480, 2 * (this.base || 0))) this.onfull();
        }
      });
    } // in a long run of commands
    this.cur = this.jobs.shift() || null;
    this.ran = (this.ran || 0) + 1;
    this.t0 = Date.now();
    this.out = [];
    this.err = [];
    this.onstatus(this.cur ? 'busy' : 'idle');
    if (this.cur) this.w.postMessage(this.cur.line);
  }
  ask(line) {
    const n = this.count;
    return this.send(line).finally(() => {
      this.count = n;
    });
  }
  // one line of Macaulay2 code; resolves to { out, err }
  send(line, front) {
    this.count = (this.count || 0) + 1;
    return new Promise(done => {
      this.jobs[front ? 'unshift' : 'push']({ line: line.replace(/\s*\n\s*/g, ' '), done });
      this.next();
    });
  }
  fail(msg) {
    const all = this.cur ? [this.cur] : [];
    this.cur = null;
    all.forEach(j => j.done({ out: [], err: ['error: ' + msg] }));
  }
  dead(msg) {
    this.w.terminate();
    this.ready = false;
    this.fail(/memory/i.test(msg + this.err.join(' ')) ? 'out of memory' : msg);
    this.onstatus('dead', msg);
  }
  // This build of Macaulay2 never gives memory back. So when nothing is running we end it, and the page starts it again when it needs it.
  sleep() {
    if (!this.ready || this.cur || this.jobs.length) return false;
    this.w.terminate();
    this.w = null;
    this.ready = false;
    this.asleep = true;
    return true;
  }
  wake() {
    this.asleep = false;
    this.start();
  }
  restart() {
    if (this.w) this.w.terminate();
    this.asleep = false;
    this.ready = false;
    this.fail('stopped');
    this.start();
  }
}
