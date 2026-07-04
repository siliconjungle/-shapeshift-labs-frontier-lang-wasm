import assert from 'node:assert/strict';
import {
  createWasmBinaryPreservationEvidence,
  createWasmSemanticMergeEvidence,
  queryWasmModuleSurface,
  queryWasmSymbols,
  scanWasmSource,
  summarizeWasmScan
} from '../dist/index.js';

const source = `
(module
  ;; host logging boundary
  (type $binary_i32 (func (param i32 i32) (result i32)))
  (import "env" "log" (func $log (param i32)))
  (memory (export "memory") 1 2)
  (table $dispatch 1 funcref)
  (global $counter (mut i32) (i32.const 0))
  (func $add (export "add") (param $a i32) (param $b i32) (result i32)
    local.get $a
    local.get $b
    i32.add)
  (func $call_log (param $ptr i32)
    local.get $ptr
    call $log)
  (func $load (param $ptr i32) (result i32)
    local.get $ptr
    i32.load)
  (func $dispatch_call (param $index i32)
    local.get $index
    call_indirect (type $binary_i32))
  (start $call_log)
  (data (i32.const 0) "hello")
  (elem (i32.const 0) $add))
`;

const scan = scanWasmSource(source, { sourcePath: 'demo.wat' });
const symbols = queryWasmSymbols(scan);
const surface = queryWasmModuleSurface(scan);

assert.equal(scan.kind, 'frontier.lang.wasmSemanticScan');
assert.equal(scan.summary.modules, 1);
assert.equal(scan.summary.types, 1);
assert.equal(scan.summary.functions, 5);
assert.equal(scan.summary.imports, 1);
assert.equal(scan.summary.exports, 2);
assert.equal(scan.summary.memories, 1);
assert.equal(scan.summary.tables, 1);
assert.equal(scan.summary.globals, 1);
assert.equal(scan.summary.starts, 1);
assert.equal(scan.summary.dataSegments, 1);
assert.equal(scan.summary.elementSegments, 1);
assert.equal(scan.summary.calls, 2);
assert.equal(scan.summary.memoryEffects, 1);
assert.equal(symbols.functions.some((fn) => fn.id === '$add'), true);
assert.equal(surface.exports.some((entry) => entry.name === 'add'), true);
assert.equal(symbols.calls.some((call) => call.target === '$log'), true);
assert.equal(symbols.calls.some((call) => call.op === 'call_indirect'), true);
assert.equal(symbols.memories[0].exportNames[0], 'memory');
assert.equal(summarizeWasmScan(scan).proofGaps, scan.proofGaps.length);

const evidence = createWasmSemanticMergeEvidence(source, { sourcePath: 'demo.wat' });
assert.equal(evidence.kind, 'frontier.lang.wasmSemanticMergeEvidence');
assert.equal(evidence.status, 'needs-review');
assert.equal(evidence.autoMergeClaim, false);
assert.equal(evidence.binaryEquivalenceClaim, false);
assert.ok(evidence.proofGaps.some((gap) => gap.code === 'wasm-host-import-boundary'));
assert.ok(evidence.proofGaps.some((gap) => gap.code === 'wasm-linear-memory-boundary'));
assert.ok(evidence.proofGaps.some((gap) => gap.code === 'wasm-memory-effect-boundary'));
assert.ok(evidence.proofGaps.some((gap) => gap.code === 'wasm-indirect-call-boundary'));
assert.ok(evidence.proofGaps.some((gap) => gap.code === 'wasm-data-segment-boundary'));
assert.ok(evidence.proofGaps.some((gap) => gap.code === 'wasm-element-segment-boundary'));
assert.ok(evidence.proofGaps.some((gap) => gap.code === 'wasm-start-function-boundary'));

const pure = createWasmSemanticMergeEvidence('(module (func $id (param i32) (result i32) local.get 0))');
assert.equal(pure.status, 'ready');
assert.equal(pure.summary.functions, 1);

const binary = createWasmBinaryPreservationEvidence(new Uint8Array([0x00, 0x61, 0x73, 0x6d, 1, 0, 0, 0]), {
  sourcePath: 'demo.wasm'
});
assert.equal(binary.kind, 'frontier.lang.wasmBinaryPreservationEvidence');
assert.equal(binary.status, 'needs-review');
assert.equal(binary.byteLength, 8);
assert.match(binary.binaryHash, /^fnv1a32:/);
assert.equal(binary.binaryEquivalenceClaim, false);
assert.ok(binary.proofGaps.some((gap) => gap.code === 'wasm-binary-validation-boundary'));
assert.ok(binary.proofGaps.some((gap) => gap.code === 'wasm-binary-wat-roundtrip-boundary'));
assert.ok(binary.proofGaps.some((gap) => gap.code === 'wasm-source-map-debug-boundary'));

const validatedBinary = createWasmBinaryPreservationEvidence('asm', {
  validationStatus: 'passed',
  watRoundtripStatus: 'passed',
  debugNameHash: 'sha256:names'
});
assert.equal(validatedBinary.status, 'ready');
