import {
  createWasmBinaryPreservationEvidence,
  createWasmSemanticMergeEvidence,
  queryWasmModuleSurface,
  queryWasmSymbols,
  scanWasmSource,
  summarizeWasmScan,
  type WasmBinaryPreservationEvidence,
  type WasmFunctionRecord,
  type WasmInstructionRecord,
  type WasmProofGap,
  type WasmScanSummary,
  type WasmSemanticMergeEvidence,
  type WasmSemanticScan,
  type WasmSymbolQueryResult
} from '../dist/index.js';

const scan: WasmSemanticScan = scanWasmSource('(module (func $add (param i32 i32) (result i32) i32.add))', {
  sourcePath: 'api.wat'
});
const evidence: WasmSemanticMergeEvidence = createWasmSemanticMergeEvidence('(module (memory 1))');
const binary: WasmBinaryPreservationEvidence = createWasmBinaryPreservationEvidence(new Uint8Array([0, 97, 115, 109]));
const summary: WasmScanSummary = summarizeWasmScan(scan);
const symbols: WasmSymbolQueryResult = queryWasmSymbols(scan);
const surface: WasmSymbolQueryResult = queryWasmModuleSurface(scan);
const fn: WasmFunctionRecord | undefined = scan.functions[0];
const op: WasmInstructionRecord | undefined = scan.instructions[0];
const gap: WasmProofGap | undefined = evidence.proofGaps[0];

summary.functions.toFixed();
symbols.functions.map((item) => item.id).join(',');
surface.exports.map((item) => item.name).join(',');
fn?.params?.[0]?.types?.[0]?.toUpperCase();
op?.op.toUpperCase();
gap?.failClosed satisfies true | undefined;
evidence.autoMergeClaim satisfies false;
evidence.semanticEquivalenceClaim satisfies false;
evidence.binaryEquivalenceClaim satisfies false;
evidence.runtimeEquivalenceClaim satisfies false;
binary.sourcePreservationClaim satisfies false;
binary.validationStatus satisfies string;
