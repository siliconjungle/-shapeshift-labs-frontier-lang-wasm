import { createWasmSemanticMergeEvidence } from '../dist/index.js';

const source = `(module ${Array.from({ length: 1000 }, (_, index) => `(func $f${index} (param i32) (result i32) local.get 0 i32.const ${index} i32.add)`).join('\n')})`;
const start = performance.now();
const evidence = createWasmSemanticMergeEvidence(source);
const elapsedMs = performance.now() - start;

console.log(JSON.stringify({ functions: evidence.summary.functions, instructions: evidence.summary.instructions, proofGaps: evidence.summary.proofGaps, elapsedMs: Number(elapsedMs.toFixed(3)) }));
