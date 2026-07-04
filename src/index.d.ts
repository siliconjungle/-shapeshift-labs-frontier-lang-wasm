export interface SourceSpan {
  readonly startOffset?: number;
  readonly endOffset?: number;
  readonly startLine?: number;
  readonly startColumn?: number;
  readonly endLine?: number;
  readonly endColumn?: number;
}

export interface WasmProofGap {
  readonly code: string;
  readonly status: 'not-claimed';
  readonly summary: string;
  readonly failClosed: true;
  readonly semanticEquivalenceClaim: false;
  readonly binaryEquivalenceClaim: false;
  readonly runtimeEquivalenceClaim: false;
  readonly sourceSpan?: SourceSpan;
}

export interface WasmDeclarationPart {
  readonly name?: string;
  readonly types: readonly string[];
}

export interface WasmBaseRecord {
  readonly kind: string;
  readonly id?: string;
  readonly sourceSpan?: SourceSpan;
}

export interface WasmModuleRecord extends WasmBaseRecord {
  readonly kind: 'module';
  readonly id: string;
}

export interface WasmTypeRecord extends WasmBaseRecord {
  readonly kind: 'type';
  readonly id: string;
  readonly signature?: string;
}

export interface WasmFunctionRecord extends WasmBaseRecord {
  readonly kind: 'function';
  readonly id: string;
  readonly imported?: boolean;
  readonly exportNames?: readonly string[];
  readonly params?: readonly WasmDeclarationPart[];
  readonly results?: readonly WasmDeclarationPart[];
  readonly locals?: readonly WasmDeclarationPart[];
  readonly typeRef?: string;
  readonly hostImportId?: string;
}

export interface WasmImportRecord extends WasmBaseRecord {
  readonly kind: 'import';
  readonly id: string;
  readonly module?: string;
  readonly name?: string;
  readonly importKind?: 'func' | 'memory' | 'table' | 'global' | string;
  readonly targetId?: string;
}

export interface WasmExportRecord extends WasmBaseRecord {
  readonly kind: 'export';
  readonly name?: string;
  readonly exportKind?: 'func' | 'memory' | 'table' | 'global' | string;
  readonly targetId?: string;
}

export interface WasmMemoryRecord extends WasmBaseRecord {
  readonly kind: 'memory';
  readonly id: string;
  readonly imported?: boolean;
  readonly limits?: readonly string[];
  readonly exportNames?: readonly string[];
  readonly hostImportId?: string;
}

export interface WasmTableRecord extends WasmBaseRecord {
  readonly kind: 'table';
  readonly id: string;
  readonly imported?: boolean;
  readonly limits?: readonly string[];
  readonly elementType?: string;
  readonly exportNames?: readonly string[];
  readonly hostImportId?: string;
}

export interface WasmGlobalRecord extends WasmBaseRecord {
  readonly kind: 'global';
  readonly id: string;
  readonly imported?: boolean;
  readonly valueType?: string;
  readonly mutable?: boolean;
  readonly exportNames?: readonly string[];
  readonly hostImportId?: string;
}

export interface WasmInstructionRecord extends WasmBaseRecord {
  readonly kind: 'instruction';
  readonly op: string;
  readonly functionId?: string;
  readonly controlFlow?: 'call' | 'branch';
  readonly target?: string;
  readonly effectKind?: 'memory' | 'table' | 'global';
  readonly valueType?: string;
}

export interface WasmCommentRecord {
  readonly kind: 'comment';
  readonly text: string;
  readonly sourceSpan?: SourceSpan;
}

export type WasmRecord =
  | WasmModuleRecord | WasmTypeRecord | WasmFunctionRecord | WasmImportRecord
  | WasmExportRecord | WasmMemoryRecord | WasmTableRecord | WasmGlobalRecord
  | WasmInstructionRecord | WasmBaseRecord;

export interface WasmScanSummary {
  readonly modules: number;
  readonly types: number;
  readonly functions: number;
  readonly imports: number;
  readonly exports: number;
  readonly memories: number;
  readonly tables: number;
  readonly globals: number;
  readonly starts: number;
  readonly dataSegments: number;
  readonly elementSegments: number;
  readonly instructions: number;
  readonly calls: number;
  readonly branches: number;
  readonly memoryEffects: number;
  readonly tableEffects: number;
  readonly comments: number;
  readonly proofGaps: number;
}

export interface WasmSemanticScan {
  readonly kind: 'frontier.lang.wasmSemanticScan';
  readonly version: 1;
  readonly sourcePath?: string;
  readonly sourceHash: string;
  readonly scanHash: string;
  readonly parser: { readonly status: 'ok' | 'needs-review'; readonly errors: readonly string[] };
  readonly records: readonly WasmRecord[];
  readonly modules: readonly WasmModuleRecord[];
  readonly types: readonly WasmTypeRecord[];
  readonly functions: readonly WasmFunctionRecord[];
  readonly imports: readonly WasmImportRecord[];
  readonly exports: readonly WasmExportRecord[];
  readonly memories: readonly WasmMemoryRecord[];
  readonly tables: readonly WasmTableRecord[];
  readonly globals: readonly WasmGlobalRecord[];
  readonly starts: readonly WasmBaseRecord[];
  readonly dataSegments: readonly WasmBaseRecord[];
  readonly elementSegments: readonly WasmBaseRecord[];
  readonly instructions: readonly WasmInstructionRecord[];
  readonly comments: readonly WasmCommentRecord[];
  readonly proofGaps: readonly WasmProofGap[];
  readonly summary: WasmScanSummary;
}

export interface WasmSemanticMergeEvidence {
  readonly kind: 'frontier.lang.wasmSemanticMergeEvidence';
  readonly version: 1;
  readonly status: 'ready' | 'needs-review';
  readonly sourcePath?: string;
  readonly sourceHash: string;
  readonly scanHash: string;
  readonly records: readonly WasmRecord[];
  readonly proofGaps: readonly WasmProofGap[];
  readonly summary: WasmScanSummary;
  readonly autoMergeClaim: false;
  readonly semanticEquivalenceClaim: false;
  readonly binaryEquivalenceClaim: false;
  readonly runtimeEquivalenceClaim: false;
}

export interface WasmBinaryPreservationEvidence {
  readonly kind: 'frontier.lang.wasmBinaryPreservationEvidence';
  readonly version: 1;
  readonly status: 'ready' | 'needs-review';
  readonly sourcePath?: string;
  readonly byteLength: number;
  readonly binaryHash: string;
  readonly sourceMapHash?: string;
  readonly debugNameHash?: string;
  readonly validationStatus: 'passed' | 'missing' | 'failed' | string;
  readonly watRoundtripStatus: 'passed' | 'missing' | 'failed' | string;
  readonly proofGaps: readonly WasmProofGap[];
  readonly sourcePreservationClaim: false;
  readonly semanticEquivalenceClaim: false;
  readonly binaryEquivalenceClaim: false;
  readonly runtimeEquivalenceClaim: false;
}

export interface WasmSymbolQueryResult {
  readonly functions: readonly WasmFunctionRecord[];
  readonly imports: readonly WasmImportRecord[];
  readonly exports: readonly WasmExportRecord[];
  readonly memories: readonly WasmMemoryRecord[];
  readonly tables: readonly WasmTableRecord[];
  readonly globals: readonly WasmGlobalRecord[];
  readonly calls: readonly WasmInstructionRecord[];
  readonly branches: readonly WasmInstructionRecord[];
}

export function scanWasmSource(sourceText: string, options?: { readonly sourcePath?: string; readonly sourceHash?: string }): WasmSemanticScan;
export function createWasmSemanticMergeEvidence(sourceText: string, options?: { readonly sourcePath?: string; readonly sourceHash?: string }): WasmSemanticMergeEvidence;
export function createWasmBinaryPreservationEvidence(bytes: string | ArrayBuffer | ArrayBufferView | Iterable<number>, options?: { readonly sourcePath?: string; readonly binaryHash?: string; readonly sourceMapHash?: string; readonly debugNameHash?: string; readonly validationStatus?: 'passed' | 'missing' | 'failed' | string; readonly watRoundtripStatus?: 'passed' | 'missing' | 'failed' | string }): WasmBinaryPreservationEvidence;
export function summarizeWasmScan(scan: Pick<WasmSemanticScan, 'modules' | 'types' | 'functions' | 'imports' | 'exports' | 'memories' | 'tables' | 'globals' | 'starts' | 'dataSegments' | 'elementSegments' | 'instructions' | 'comments' | 'proofGaps'>): WasmScanSummary;
export function queryWasmSymbols(scan: Pick<WasmSemanticScan, 'functions' | 'imports' | 'exports' | 'memories' | 'tables' | 'globals' | 'instructions'>): WasmSymbolQueryResult;
export const queryWasmModuleSurface: typeof queryWasmSymbols;
