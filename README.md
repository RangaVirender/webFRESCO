# FRESCO in the browser

Coupled-channels calculation of **p + ¹⁰B** scattering running fully in the
browser: Ian J. Thompson's [FRESCO](https://github.com/I-Thompson/fresco)
(FRES 3.4) compiled to WebAssembly with LLVM Flang
([flang-wasm](https://github.com/r-wasm/flang-wasm)) and Emscripten.

**Live page:** `https://<your-username>.github.io/<repo-name>/`

Adjust lab energy, J_tmax, radial step, matching radius, number of coupled
states and angular range with sliders — or edit the raw FRESCO namelist input
directly — then re-run. Differential cross sections for the elastic channel
and the five inelastic ¹⁰B states are parsed from FRESCO's `fort.16` and
plotted on a log scale. Everything computes locally; no server involved.

## Layout

- `docs/` — the static site served by GitHub Pages
  (`index.html`, `app.js`, `worker.js` plus the compiled `fresco.js` / `fresco.wasm`)

## Rebuilding the WASM binary

Built from the upstream FRESCO source with one portability patch in
`source/frxx3.f` (guard a `mod(i-is,norto)` whose divisor is 0 when `hort=0`;
gfortran short-circuits the enclosing `.and.`, WebAssembly traps):

```
mod(i-is,norto) -> mod(i-is,max(norto,1))     (two occurrences)
```

Toolchain: LLVM Flang 21 targeting `wasm32-unknown-emscripten` from
[r-wasm/flang-wasm](https://github.com/r-wasm/flang-wasm), linked with
Emscripten. Two extra pieces are needed:

1. **COMMON blocks** — flang emits them as undefined symbols that `wasm-ld`
   cannot allocate; a generated `commons.c` defines the six COMMON block
   symbols with sizes taken from a native gfortran build.
2. **Runtime ABI shim** — `_FortranAioInquireLogical` / `_FortranAioSetRec`
   are declared with an i32 argument by flang's codegen but defined with i64
   in `libFortranRuntime.a`; the archive's symbols are renamed and a small C
   adapter widens the argument.

Link flags: `-sMODULARIZE -sEXPORT_NAME=createFresco -sALLOW_MEMORY_GROWTH
-sSTACK_SIZE=16MB -sINVOKE_RUN=0 -sEXPORTED_RUNTIME_METHODS=FS,callMain
-sENVIRONMENT=web,worker`.

WASM output verified against a native gfortran build: maximum relative
difference 2×10⁻⁴ across all 880 cross-section points of the default input.

## License

FRESCO is distributed under the GPL (see the
[upstream repository](https://github.com/I-Thompson/fresco) for the full
source and license). This repository redistributes a compiled WebAssembly
binary of FRESCO; the corresponding source is the upstream repository plus
the one-line patch documented above. The web frontend (HTML/JS) is MIT.
