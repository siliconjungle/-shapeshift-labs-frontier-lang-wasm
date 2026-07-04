import { hashSemanticValue } from '@shapeshift-labs/frontier-lang-kernel';

const DeclarationHeads = new Set(['type', 'param', 'result', 'local', 'export']);
const ModuleHeads = new Set(['module', 'type', 'func', 'import', 'export', 'memory', 'table', 'global', 'start', 'data', 'elem']);
const BranchOps = new Set(['br', 'br_if', 'br_table', 'if', 'else', 'block', 'loop', 'return', 'unreachable']);
const HostFeatureTokens = /externref|anyref|eqref|i31ref|struct\.|array\.|v128|atomic|shared|memory64|exception|try|catch|throw|delegate/;

export function scanWasmSource(sourceText, options = {}) {
  const sourceHash = options.sourceHash ?? hashSemanticValue({ kind: 'frontier.lang.wasm.source.v1', sourceText });
  const lineStarts = computeLineStarts(sourceText);
  const tokens = tokenizeWat(sourceText, lineStarts);
  const comments = tokens.filter((token) => token.kind === 'comment').map((token) => ({ kind: 'comment', text: token.text, sourceSpan: span(token.start, token.end, lineStarts) }));
  const expressions = parseExpressions(tokens.filter((token) => token.kind !== 'comment'));
  const ctx = emptyScanContext({ sourcePath: options.sourcePath, sourceHash, lineStarts, comments });

  for (const expression of expressions) scanExpression(expression, ctx, undefined);
  const summary = summarizeWasmScan(ctx);
  return {
    kind: 'frontier.lang.wasmSemanticScan',
    version: 1,
    sourcePath: options.sourcePath,
    sourceHash,
    scanHash: hashSemanticValue({
      kind: 'frontier.lang.wasm.scan.v1',
      records: ctx.records.map(hashableRecord),
      proofGaps: ctx.proofGaps.map((gap) => gap.code)
    }),
    parser: { status: ctx.parserErrors.length ? 'needs-review' : 'ok', errors: ctx.parserErrors },
    ...ctx,
    summary
  };
}

export function createWasmSemanticMergeEvidence(sourceText, options = {}) {
  const scan = scanWasmSource(sourceText, options);
  return {
    kind: 'frontier.lang.wasmSemanticMergeEvidence',
    version: 1,
    status: scan.proofGaps.length || scan.parser.errors.length ? 'needs-review' : 'ready',
    sourcePath: options.sourcePath,
    sourceHash: scan.sourceHash,
    scanHash: scan.scanHash,
    records: scan.records,
    proofGaps: scan.proofGaps,
    summary: scan.summary,
    autoMergeClaim: false,
    semanticEquivalenceClaim: false,
    binaryEquivalenceClaim: false,
    runtimeEquivalenceClaim: false
  };
}

export function createWasmBinaryPreservationEvidence(bytes, options = {}) {
  const data = toBytes(bytes);
  const binaryHash = options.binaryHash ?? hashBytes(data);
  const proofGaps = [];
  if (options.validationStatus !== 'passed') proofGaps.push(binaryGap('wasm-binary-validation-boundary', 'Binary Wasm input requires validator evidence before semantic admission.'));
  if (options.watRoundtripStatus !== 'passed') proofGaps.push(binaryGap('wasm-binary-wat-roundtrip-boundary', 'Wasm binary/text roundtrip requires wabt or wasm-tools evidence.'));
  if (!options.sourceMapHash && !options.debugNameHash) proofGaps.push(binaryGap('wasm-source-map-debug-boundary', 'Binary Wasm needs source-map, debug-name, or custom-section evidence for source-bound review.'));
  return {
    kind: 'frontier.lang.wasmBinaryPreservationEvidence',
    version: 1,
    status: proofGaps.length ? 'needs-review' : 'ready',
    sourcePath: options.sourcePath,
    byteLength: data.byteLength,
    binaryHash,
    sourceMapHash: options.sourceMapHash,
    debugNameHash: options.debugNameHash,
    validationStatus: options.validationStatus ?? 'missing',
    watRoundtripStatus: options.watRoundtripStatus ?? 'missing',
    proofGaps,
    sourcePreservationClaim: false,
    semanticEquivalenceClaim: false,
    binaryEquivalenceClaim: false,
    runtimeEquivalenceClaim: false
  };
}

export function summarizeWasmScan(scan) {
  return {
    modules: scan.modules?.length ?? 0,
    types: scan.types?.length ?? 0,
    functions: scan.functions?.length ?? 0,
    imports: scan.imports?.length ?? 0,
    exports: scan.exports?.length ?? 0,
    memories: scan.memories?.length ?? 0,
    tables: scan.tables?.length ?? 0,
    globals: scan.globals?.length ?? 0,
    starts: scan.starts?.length ?? 0,
    dataSegments: scan.dataSegments?.length ?? 0,
    elementSegments: scan.elementSegments?.length ?? 0,
    instructions: scan.instructions?.length ?? 0,
    calls: (scan.instructions ?? []).filter((item) => item.controlFlow === 'call').length,
    branches: (scan.instructions ?? []).filter((item) => item.controlFlow === 'branch').length,
    memoryEffects: (scan.instructions ?? []).filter((item) => item.effectKind === 'memory').length,
    tableEffects: (scan.instructions ?? []).filter((item) => item.effectKind === 'table').length,
    comments: scan.comments?.length ?? 0,
    proofGaps: scan.proofGaps?.length ?? 0
  };
}

export function queryWasmSymbols(scan) {
  return {
    functions: scan.functions ?? [],
    imports: scan.imports ?? [],
    exports: scan.exports ?? [],
    memories: scan.memories ?? [],
    tables: scan.tables ?? [],
    globals: scan.globals ?? [],
    calls: (scan.instructions ?? []).filter((item) => item.controlFlow === 'call'),
    branches: (scan.instructions ?? []).filter((item) => item.controlFlow === 'branch')
  };
}

export const queryWasmModuleSurface = queryWasmSymbols;

function scanExpression(expr, ctx, parentKind) {
  const head = expr.head;
  if (!head) return;
  if (head === 'module') pushRecord(ctx, 'modules', record('module', expr, { id: readName(expr) ?? 'wasm_module' }));
  else if (head === 'type') pushRecord(ctx, 'types', record('type', expr, { id: readName(expr) ?? fallbackId('type', ctx.types.length), signature: signatureOf(expr) }));
  else if (head === 'func') scanFunc(expr, ctx, false);
  else if (head === 'import') scanImport(expr, ctx);
  else if (head === 'export') scanExport(expr, ctx, undefined);
  else if (head === 'memory') scanMemory(expr, ctx, false);
  else if (head === 'table') scanTable(expr, ctx, false);
  else if (head === 'global') scanGlobal(expr, ctx, false);
  else if (head === 'start') pushStart(expr, ctx);
  else if (head === 'data') pushSegment(expr, ctx, 'dataSegments', 'data-segment');
  else if (head === 'elem') pushSegment(expr, ctx, 'elementSegments', 'element-segment');

  for (const child of expr.children.filter(isExpr)) {
    if (head === 'type') continue;
    if (head === 'func') {
      if (child.head === 'export') scanExport(child, ctx, ctx.functions.at(-1)?.id);
      continue;
    }
    if (head === 'import' && ['func', 'memory', 'table', 'global'].includes(child.head)) continue;
    if (head === 'memory' && child.head === 'export') scanExport(child, ctx, ctx.memories.at(-1)?.id);
    else if (head === 'table' && child.head === 'export') scanExport(child, ctx, ctx.tables.at(-1)?.id);
    else if (head === 'global' && child.head === 'export') scanExport(child, ctx, ctx.globals.at(-1)?.id);
    else if (ModuleHeads.has(child.head)) scanExpression(child, ctx, head);
  }
  if (!ModuleHeads.has(head) && parentKind === 'module') {
    ctx.parserErrors.push(`Unsupported module expression "${head}" requires parser support before admission.`);
  }
}

function scanImport(expr, ctx) {
  const strings = atomTokens(expr).filter((token) => token.kind === 'string').map((token) => unquote(token.text));
  const desc = expr.children.find((child) => isExpr(child) && ['func', 'memory', 'table', 'global'].includes(child.head));
  const importRecord = record('import', expr, {
    id: readName(desc) ?? fallbackId(`import_${desc?.head ?? 'item'}`, ctx.imports.length),
    module: strings[0],
    name: strings[1],
    importKind: desc?.head,
    targetId: readName(desc)
  });
  pushRecord(ctx, 'imports', importRecord);
  pushGap(ctx, 'wasm-host-import-boundary', 'Imported WebAssembly values require host binding and runtime receipt evidence.', expr);
  if (desc?.head === 'func') scanFunc(desc, ctx, true, importRecord);
  if (desc?.head === 'memory') scanMemory(desc, ctx, true, importRecord);
  if (desc?.head === 'table') scanTable(desc, ctx, true, importRecord);
  if (desc?.head === 'global') scanGlobal(desc, ctx, true, importRecord);
}

function scanFunc(expr, ctx, imported = false, importRecord) {
  const params = childRecords(expr, 'param');
  const results = childRecords(expr, 'result');
  const locals = childRecords(expr, 'local');
  const fn = record('function', expr, {
    id: readName(expr) ?? importRecord?.id ?? fallbackId('func', ctx.functions.length),
    imported,
    exportNames: inlineExports(expr),
    params,
    results,
    locals,
    typeRef: atomAfter(expr, 'type'),
    hostImportId: importRecord?.id
  });
  pushRecord(ctx, 'functions', fn);
  if (!imported) scanInstructions(expr, ctx, fn.id);
}

function scanMemory(expr, ctx, imported, importRecord) {
  const memory = record('memory', expr, { id: readName(expr) ?? importRecord?.id ?? fallbackId('memory', ctx.memories.length), imported, limits: numericAtoms(expr), exportNames: inlineExports(expr), hostImportId: importRecord?.id });
  pushRecord(ctx, 'memories', memory);
  pushGap(ctx, imported ? 'wasm-imported-memory-boundary' : 'wasm-linear-memory-boundary', 'Linear memory changes require alias, initialization, and runtime memory evidence.', expr);
}

function scanTable(expr, ctx, imported, importRecord) {
  const table = record('table', expr, { id: readName(expr) ?? importRecord?.id ?? fallbackId('table', ctx.tables.length), imported, limits: numericAtoms(expr), elementType: atomTokens(expr).map((token) => token.text).find((text) => /funcref|externref/.test(text)), exportNames: inlineExports(expr), hostImportId: importRecord?.id });
  pushRecord(ctx, 'tables', table);
  pushGap(ctx, 'wasm-table-indirect-call-boundary', 'Tables and indirect calls require table initialization and runtime target evidence.', expr);
}

function scanGlobal(expr, ctx, imported, importRecord) {
  const global = record('global', expr, { id: readName(expr) ?? importRecord?.id ?? fallbackId('global', ctx.globals.length), imported, valueType: atomTokens(expr).map((token) => token.text).find(isValueType), mutable: atomTokens(expr).some((token) => token.text === 'mut'), exportNames: inlineExports(expr), hostImportId: importRecord?.id });
  pushRecord(ctx, 'globals', global);
  if (imported || global.mutable) pushGap(ctx, 'wasm-global-state-boundary', 'Mutable or imported globals require runtime state evidence.', expr);
}

function scanExport(expr, ctx, targetId) {
  const strings = atomTokens(expr).filter((token) => token.kind === 'string').map((token) => unquote(token.text));
  const desc = expr.children.find((child) => isExpr(child) && ['func', 'memory', 'table', 'global'].includes(child.head));
  pushRecord(ctx, 'exports', record('export', expr, { id: fallbackId('export', ctx.exports.length), name: strings[0], exportKind: desc?.head, targetId: targetId ?? readName(desc) ?? atomTokens(desc ?? expr).find((token) => /^\d+$/.test(token.text))?.text }));
}

function pushStart(expr, ctx) {
  pushRecord(ctx, 'starts', record('start', expr, { id: fallbackId('start', ctx.starts.length), targetId: readName(expr) ?? atomTokens(expr).find((token) => token !== expr.headToken)?.text }));
  pushGap(ctx, 'wasm-start-function-boundary', 'Start functions require module instantiation order and runtime trace evidence.', expr);
}

function pushSegment(expr, ctx, bucket, kind) {
  pushRecord(ctx, bucket, record(kind, expr, { id: fallbackId(kind, ctx[bucket].length), memoryRef: atomAfter(expr, 'memory'), tableRef: atomAfter(expr, 'table') }));
  pushGap(ctx, kind === 'data-segment' ? 'wasm-data-segment-boundary' : 'wasm-element-segment-boundary', `${kind} initialization requires binary/source preservation and runtime initialization evidence.`, expr);
}

function scanInstructions(funcExpr, ctx, functionId) {
  walkInstructionChildren(funcExpr.children.slice(1), ctx, functionId, new Set());
}

function walkInstructionChildren(children, ctx, functionId, skipped) {
  for (let index = 0; index < children.length; index += 1) {
    const child = children[index];
    if (isExpr(child)) {
      if (DeclarationHeads.has(child.head)) continue;
      pushInstruction(child.headToken, ctx, functionId, atomTarget(child), child);
      walkInstructionChildren(child.children.slice(1), ctx, functionId, skipped);
    } else if (child.kind === 'atom' && !skipped.has(index) && looksLikeInstruction(child.text)) {
      const next = children[index + 1];
      pushInstruction(child, ctx, functionId, next?.kind === 'atom' ? next.text : undefined);
    }
  }
}

function pushInstruction(token, ctx, functionId, target, expr) {
  const op = token.text;
  const instruction = compact({
    kind: 'instruction',
    op,
    functionId,
    controlFlow: op === 'call' || op === 'call_indirect' ? 'call' : BranchOps.has(op) ? 'branch' : undefined,
    target: target && !looksLikeInstruction(target) ? target : undefined,
    effectKind: memoryOp(op) ? 'memory' : tableOp(op) ? 'table' : op.startsWith('global.') ? 'global' : undefined,
    valueType: valueTypeFromOp(op),
    sourceSpan: span(token.start, token.end, ctx.lineStarts)
  });
  pushRecord(ctx, 'instructions', instruction);
  if (op === 'call_indirect') pushGap(ctx, 'wasm-indirect-call-boundary', 'call_indirect requires table target and runtime trace evidence.', expr ?? token);
  if (memoryOp(op)) pushGap(ctx, 'wasm-memory-effect-boundary', 'Memory instructions require alias, bounds, and runtime memory evidence.', expr ?? token);
  if (tableOp(op)) pushGap(ctx, 'wasm-table-effect-boundary', 'Table instructions require table initialization and target evidence.', expr ?? token);
  if (HostFeatureTokens.test(op)) pushGap(ctx, 'wasm-feature-version-boundary', 'Advanced Wasm features require feature-set and runtime support evidence.', expr ?? token);
}

function tokenizeWat(text, lineStarts) {
  const tokens = [];
  for (let i = 0; i < text.length;) {
    const ch = text[i];
    if (/\s/.test(ch)) { i += 1; continue; }
    if (text.startsWith(';;', i)) { const end = text.indexOf('\n', i); const stop = end < 0 ? text.length : end; tokens.push(tok('comment', text.slice(i, stop), i, stop, lineStarts)); i = stop; continue; }
    if (text.startsWith('(;', i)) { const stop = blockCommentEnd(text, i); tokens.push(tok('comment', text.slice(i, stop), i, stop, lineStarts)); i = stop; continue; }
    if (ch === '(' || ch === ')') { tokens.push(tok(ch, ch, i, i + 1, lineStarts)); i += 1; continue; }
    if (ch === '"') { const stop = stringEnd(text, i); tokens.push(tok('string', text.slice(i, stop), i, stop, lineStarts)); i = stop; continue; }
    const start = i;
    while (i < text.length && !/\s|\(|\)/.test(text[i]) && !text.startsWith(';;', i) && !text.startsWith('(;', i)) i += 1;
    tokens.push(tok('atom', text.slice(start, i), start, i, lineStarts));
  }
  return tokens;
}

function parseExpressions(tokens) {
  const roots = [];
  for (let index = 0; index < tokens.length;) {
    if (tokens[index]?.kind !== '(') { index += 1; continue; }
    const [expr, next] = parseExpr(tokens, index);
    roots.push(expr); index = next;
  }
  return roots;
}

function parseExpr(tokens, index) {
  const open = tokens[index++]; const children = [];
  while (index < tokens.length && tokens[index].kind !== ')') {
    if (tokens[index].kind === '(') { const [child, next] = parseExpr(tokens, index); children.push(child); index = next; } else children.push(tokens[index++]);
  }
  const close = tokens[index]?.kind === ')' ? tokens[index++] : undefined;
  const headToken = children.find((child) => !isExpr(child));
  return [{ kind: 'expr', head: headToken?.text, headToken, children, sourceSpan: span(open.start, close?.end ?? open.end, open.lineStarts) }, index];
}

function emptyScanContext(input) {
  return { ...input, records: [], modules: [], types: [], functions: [], imports: [], exports: [], memories: [], tables: [], globals: [], starts: [], dataSegments: [], elementSegments: [], instructions: [], comments: input.comments, proofGaps: [], parserErrors: [] };
}
function record(kind, expr, extra = {}) { return compact({ kind, sourceSpan: expr.sourceSpan, ...extra }); }
function pushRecord(ctx, bucket, value) { ctx[bucket].push(value); ctx.records.push(value); return value; }
function pushGap(ctx, code, summary, source) { ctx.proofGaps.push(compact({ code, status: 'not-claimed', summary, failClosed: true, semanticEquivalenceClaim: false, binaryEquivalenceClaim: false, runtimeEquivalenceClaim: false, sourceSpan: source.sourceSpan ?? span(source.start, source.end, ctx.lineStarts) })); }
function binaryGap(code, summary) { return { code, status: 'not-claimed', summary, failClosed: true, semanticEquivalenceClaim: false, binaryEquivalenceClaim: false, runtimeEquivalenceClaim: false }; }
function isExpr(value) { return value?.kind === 'expr'; }
function atomTokens(expr) { return expr?.children?.filter((child) => !isExpr(child)) ?? []; }
function childRecords(expr, head) { return expr.children.filter((child) => isExpr(child) && child.head === head).map((child) => ({ name: readName(child), types: atomTokens(child).slice(1).map((token) => token.text).filter((text) => !text.startsWith('$')) })); }
function readName(expr) { return atomTokens(expr).slice(1).find((token) => token.text?.startsWith('$'))?.text; }
function inlineExports(expr) { return expr.children.filter((child) => isExpr(child) && child.head === 'export').map((child) => atomTokens(child).find((token) => token.kind === 'string')).filter(Boolean).map((token) => unquote(token.text)); }
function signatureOf(expr) { return expr.children.filter((child) => isExpr(child) && ['func', 'param', 'result'].includes(child.head)).map((child) => child.head).join('|') || undefined; }
function atomAfter(expr, word) { const tokens = atomTokens(expr); const index = tokens.findIndex((token) => token.text === word); return index >= 0 ? tokens[index + 1]?.text : undefined; }
function atomTarget(expr) { return atomTokens(expr).slice(1).find((token) => token.text.startsWith('$') || /^\d+$/.test(token.text))?.text; }
function numericAtoms(expr) { return atomTokens(expr).map((token) => token.text).filter((text) => /^\d+$/.test(text)); }
function looksLikeInstruction(text) { return Boolean(text && (/^[a-z][\w.]+$/.test(text) && !ModuleHeads.has(text) && !DeclarationHeads.has(text) && !isValueType(text) && !/^\d+$/.test(text))); }
function valueTypeFromOp(op) { return /^(i32|i64|f32|f64|v128)\./.exec(op)?.[1]; }
function isValueType(text) { return ['i32', 'i64', 'f32', 'f64', 'v128', 'funcref', 'externref'].includes(text); }
function memoryOp(op) { return /\.load|\.store|^memory\./.test(op); }
function tableOp(op) { return op === 'call_indirect' || op.startsWith('table.'); }
function fallbackId(prefix, index) { return `${prefix}_${index + 1}`.replace(/-/g, '_'); }
function unquote(text) { return String(text ?? '').replace(/^"|"$/g, ''); }
function compact(value) { return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined && (!Array.isArray(item) || item.length > 0))); }
function hashableRecord(item) { return compact({ kind: item.kind, id: item.id, name: item.name, op: item.op, functionId: item.functionId, sourceSpan: item.sourceSpan }); }
function tok(kind, text, start, end, lineStarts) { return { kind, text, start, end, lineStarts, sourceSpan: span(start, end, lineStarts) }; }
function span(start, end, lineStarts) { const from = positionAt(start, lineStarts); const to = positionAt(end, lineStarts); return { startOffset: start, endOffset: end, startLine: from.line, startColumn: from.column, endLine: to.line, endColumn: to.column }; }
function positionAt(offset, lineStarts) { let line = 0; while (line + 1 < lineStarts.length && lineStarts[line + 1] <= offset) line += 1; return { line: line + 1, column: offset - lineStarts[line] + 1 }; }
function computeLineStarts(text) { const starts = [0]; for (let index = 0; index < text.length; index += 1) if (text[index] === '\n') starts.push(index + 1); return starts; }
function stringEnd(text, start) { let index = start + 1; while (index < text.length) { if (text[index] === '"' && text[index - 1] !== '\\') return index + 1; index += 1; } return text.length; }
function blockCommentEnd(text, start) { let index = start + 2; let depth = 1; while (index < text.length && depth > 0) { if (text.startsWith('(;', index)) { depth += 1; index += 2; } else if (text.startsWith(';)', index)) { depth -= 1; index += 2; } else index += 1; } return index; }
function toBytes(value) { if (typeof value === 'string') return new TextEncoder().encode(value); if (value instanceof ArrayBuffer) return new Uint8Array(value); if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength); return new Uint8Array(value ?? []); }
function hashBytes(bytes) { let hash = 2166136261; for (const byte of bytes) { hash ^= byte; hash = Math.imul(hash, 16777619); } return `fnv1a32:${(hash >>> 0).toString(16).padStart(8, '0')}`; }
