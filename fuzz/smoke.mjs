import assert from 'node:assert/strict';
import { createWasmSemanticMergeEvidence } from '../dist/index.js';

const cases = [
  '',
  '(module)',
  '(module (func $id (param i32) (result i32) local.get 0))',
  '(module (import "env" "clock" (func $clock (result i64))))',
  '(module (memory 1) (func $load (param i32) (result i32) local.get 0 i32.load))',
  '(module (table 1 funcref) (func $call (param i32) local.get 0 call_indirect))',
  '(module (; nested (; block ;) comment ;) (func $noop))'
];

for (const source of cases) {
  const evidence = createWasmSemanticMergeEvidence(source, { sourcePath: 'fuzz.wat' });
  assert.equal(evidence.kind, 'frontier.lang.wasmSemanticMergeEvidence');
  assert.equal(typeof evidence.scanHash, 'string');
}
