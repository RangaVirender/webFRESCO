/* Web worker: runs the FRESCO WASM module on a namelist input string. */
importScripts('fresco.js');

self.onmessage = async (e) => {
  const { input } = e.data;
  const t0 = performance.now();
  const lines = [];
  const bytes = new TextEncoder().encode(input);
  let p = 0;
  const cfg = {
    print: (s) => lines.push(s),
    printErr: (s) => lines.push(s),
    noInitialRun: true,
  };
  cfg.preRun = [() => {
    cfg.FS.init(() => (p < bytes.length ? bytes[p++] : null), null, null);
  }];
  try {
    const mod = await createFresco(cfg);
    try {
      mod.callMain([]);
    } catch (err) {
      // Fortran STOP raises ExitStatus; status 0 is a normal end.
      if (!(err && err.name === 'ExitStatus' && err.status === 0)) {
        if (!(err && err.name === 'ExitStatus')) throw err;
      }
    }
    let fort16 = '';
    try { fort16 = mod.FS.readFile('fort.16', { encoding: 'utf8' }); } catch (_) {}
    self.postMessage({
      ok: true,
      fort16,
      stdout: lines.join('\n'),
      ms: Math.round(performance.now() - t0),
    });
  } catch (err) {
    self.postMessage({
      ok: false,
      error: String(err),
      stdout: lines.join('\n'),
      ms: Math.round(performance.now() - t0),
    });
  }
};
