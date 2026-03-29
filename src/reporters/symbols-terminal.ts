/**
 * Terminal reporter for the Symbol Index.
 *
 * Prints a colour-coded, tree-structured view of discovered symbols,
 * their relationships, and graph statistics.
 */

import type { SymbolInfo } from '../symbols/types.js';
import type { SymbolGraph } from '../symbols/graph.js';
import type { SymbolIndex } from '../symbols/symbol-index.js';

const chalk = require('chalk');

// ---------------------------------------------------------------------------
// Icons & colours
// ---------------------------------------------------------------------------

const KIND_ICON: Record<string, string> = {
  'class':          '◆',
  'function':       'ƒ',
  'arrow-function': '→',
  'method':         '∘',
  'constructor':    '⊕',
  'accessor':       '◇',
};

const KIND_COLOR: Record<string, (s: string) => string> = {
  'class':          chalk.magenta,
  'function':       chalk.cyan,
  'arrow-function': chalk.blue,
  'method':         chalk.green,
  'constructor':    chalk.yellow,
  'accessor':       chalk.gray,
};

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

export interface SymbolsTerminalOptions {
  /** Show call edges per symbol (default true) */
  showCalls?: boolean;
  /** Show exported badge (default true) */
  showExports?: boolean;
  /** Show line range for each symbol (default true) */
  showLines?: boolean;
  /** Show the graph-wide summary at the top (default true) */
  showSummary?: boolean;
}

// ---------------------------------------------------------------------------
// Formatters
// ---------------------------------------------------------------------------

/**
 * Format the full symbol index as a terminal string.
 */
export function formatSymbolsTerminal(
  index: SymbolIndex,
  options: SymbolsTerminalOptions = {},
): string {
  const {
    showCalls = true,
    showExports = true,
    showLines = true,
    showSummary = true,
  } = options;

  const graph = index.getGraph();
  const lines: string[] = [];

  // ── Header ──────────────────────────────────────────────────────────
  lines.push('');
  lines.push(chalk.bold.cyan('╔═══════════════════════════════════════════════════════════════╗'));
  lines.push(chalk.bold.cyan('║') + chalk.bold.white('                  Codexray Symbol Explorer                     ') + chalk.bold.cyan('║'));
  lines.push(chalk.bold.cyan('╚═══════════════════════════════════════════════════════════════╝'));
  lines.push('');

  // ── Summary ─────────────────────────────────────────────────────────
  if (showSummary) {
    const allSymbols = index.getAllSymbols();
    const edges = graph.getAllEdges();
    const containmentEdges = edges.filter((e) => e.kind === 'contains').length;
    const callEdges = edges.filter((e) => e.kind === 'calls').length;

    const kindCounts = new Map<string, number>();
    for (const s of allSymbols) {
      kindCounts.set(s.kind, (kindCounts.get(s.kind) ?? 0) + 1);
    }
    const exportedCount = allSymbols.filter((s) => s.isExported).length;

    lines.push(chalk.bold('  Summary'));
    lines.push(chalk.gray('  ' + '─'.repeat(56)));
    lines.push(`  Files scanned:     ${chalk.white(index.fileCount.toString())}`);
    lines.push(`  Symbols found:     ${chalk.white(index.symbolCount.toString())}`);
    lines.push(`  Exported symbols:  ${chalk.green(exportedCount.toString())}`);
    lines.push(`  Containment edges: ${chalk.yellow(containmentEdges.toString())}`);
    lines.push(`  Call edges:        ${chalk.cyan(callEdges.toString())}`);
    lines.push('');

    // Kind breakdown
    lines.push(chalk.bold('  By kind'));
    lines.push(chalk.gray('  ' + '─'.repeat(56)));
    for (const [kind, count] of [...kindCounts.entries()].sort((a, b) => b[1] - a[1])) {
      const icon = KIND_ICON[kind] ?? '•';
      const colorFn = KIND_COLOR[kind] ?? chalk.white;
      lines.push(`    ${icon} ${colorFn(kind.padEnd(16))} ${chalk.white(count.toString())}`);
    }
    lines.push('');
  }

  // ── Per-file tree ───────────────────────────────────────────────────
  const filePaths = graph.getFilePaths().sort();

  lines.push(chalk.bold('  File Tree'));
  lines.push(chalk.gray('  ' + '─'.repeat(56)));

  for (const filePath of filePaths) {
    const fileSymbols = index.getSymbolsInFile(filePath);
    if (fileSymbols.length === 0) continue;

    // File header
    lines.push('');
    lines.push(`  ${chalk.bold.white('📄 ' + filePath)} ${chalk.gray(`(${fileSymbols.length} symbols)`)}`);

    // Separate top-level vs contained symbols
    const topLevel = fileSymbols.filter((s) => !s.containerId);
    const contained = fileSymbols.filter((s) => s.containerId);

    // Group contained symbols by container
    const byContainer = new Map<string, SymbolInfo[]>();
    for (const sym of contained) {
      const list = byContainer.get(sym.containerId!) ?? [];
      list.push(sym);
      byContainer.set(sym.containerId!, list);
    }

    // Render top-level symbols
    for (let i = 0; i < topLevel.length; i++) {
      const sym = topLevel[i];
      const isLast = i === topLevel.length - 1 && byContainer.size === 0;
      const prefix = isLast ? '  └─' : '  ├─';

      lines.push(formatSymbolLine(sym, prefix, graph, { showCalls, showExports, showLines }));

      // If this is a class, show its children
      const children = byContainer.get(sym.id);
      if (children) {
        const branchChar = isLast ? '    ' : '  │ ';
        for (let j = 0; j < children.length; j++) {
          const child = children[j];
          const childIsLast = j === children.length - 1;
          const childPrefix = branchChar + (childIsLast ? '└─' : '├─');

          lines.push(formatSymbolLine(child, childPrefix, graph, { showCalls, showExports, showLines }));

          // Show call edges for this child
          if (showCalls) {
            const callLines = formatCallEdges(child, graph);
            const callIndent = branchChar + (childIsLast ? '  ' : '│ ');
            for (const cl of callLines) {
              lines.push(`${callIndent}  ${cl}`);
            }
          }
        }
        byContainer.delete(sym.id);
      }

      // Show call edges for top-level symbols
      if (showCalls && sym.kind !== 'class') {
        const callLines = formatCallEdges(sym, graph);
        const callIndent = isLast ? '    ' : '  │ ';
        for (const cl of callLines) {
          lines.push(`${callIndent}  ${cl}`);
        }
      }
    }
  }

  // ── TLDR ─────────────────────────────────────────────────────────────
  lines.push('');
  lines.push(chalk.bold.cyan('  TLDR'));
  lines.push(chalk.gray('  ' + '─'.repeat(56)));
  lines.push(...buildTldr(index, graph));

  // ── Footer ──────────────────────────────────────────────────────────
  lines.push('');
  lines.push(chalk.gray('  ' + '─'.repeat(56)));
  lines.push(chalk.gray('  made with Grok & Codexray [https://github.com/xnt/codexray] by Vicente Plata [https://x.com/xnt]'));
  lines.push('');

  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatSymbolLine(
  sym: SymbolInfo,
  prefix: string,
  _graph: SymbolGraph,
  opts: { showCalls: boolean; showExports: boolean; showLines: boolean },
): string {
  const icon = KIND_ICON[sym.kind] ?? '•';
  const colorFn = KIND_COLOR[sym.kind] ?? chalk.white;
  const name = colorFn(sym.qualifiedName);

  const badges: string[] = [];

  if (opts.showExports && sym.isExported) {
    badges.push(chalk.green.bold('exported'));
  }

  badges.push(chalk.gray(sym.kind));

  if (opts.showLines) {
    badges.push(chalk.gray(`L${sym.range.startLine}–${sym.range.endLine}`));
  }

  const badgeStr = badges.length > 0 ? ' ' + chalk.gray('[') + badges.join(chalk.gray(', ')) + chalk.gray(']') : '';

  return `${prefix} ${icon} ${name}${badgeStr}`;
}

function formatCallEdges(sym: SymbolInfo, graph: SymbolGraph): string[] {
  const callees = graph.getCallees(sym.id);
  const callers = graph.getCallers(sym.id);
  const lines: string[] = [];

  if (callees.length > 0) {
    const names = callees.map((c) => chalk.cyan(c.name)).join(', ');
    lines.push(chalk.gray('calls → ') + names);
  }

  if (callers.length > 0) {
    const names = callers.map((c) => chalk.yellow(c.name)).join(', ');
    lines.push(chalk.gray('called by ← ') + names);
  }

  return lines;
}

// ---------------------------------------------------------------------------
// TLDR builder
// ---------------------------------------------------------------------------

function buildTldr(index: SymbolIndex, graph: SymbolGraph): string[] {
  const lines: string[] = [];
  const allSymbols = index.getAllSymbols();
  const filePaths = graph.getFilePaths();

  // ── Busiest files (by symbol count, top 5) ──
  const fileSymCounts = filePaths
    .map((fp) => ({ fp, count: index.getSymbolsInFile(fp).length }))
    .sort((a, b) => b.count - a.count);

  const topFiles = fileSymCounts.slice(0, 5);
  if (topFiles.length > 0) {
    lines.push('');
    lines.push(`  ${chalk.bold('Busiest files')}`);
    for (const { fp, count } of topFiles) {
      const bar = chalk.cyan('█'.repeat(Math.min(20, Math.round(count / 2))));
      lines.push(`    ${bar} ${chalk.white(count.toString().padStart(3))} symbols  ${chalk.gray(fp)}`);
    }
  }

  // ── Largest classes (by member count, top 5) ──
  const classes = allSymbols.filter((s) => s.kind === 'class');
  const classSizes = classes
    .map((cls) => ({
      cls,
      members: graph.getContainedSymbols(cls.id).length,
    }))
    .sort((a, b) => b.members - a.members);

  const topClasses = classSizes.slice(0, 5);
  if (topClasses.length > 0) {
    lines.push('');
    lines.push(`  ${chalk.bold('Largest classes')}`);
    for (const { cls, members } of topClasses) {
      const bar = chalk.magenta('█'.repeat(Math.min(20, members)));
      lines.push(`    ${bar} ${chalk.white(members.toString().padStart(3))} members  ${chalk.gray(cls.qualifiedName)} ${chalk.gray('(' + cls.filePath + ')')}`);
    }
  }

  // ── Most-connected symbols (by callees + callers, top 5) ──
  const callable = allSymbols.filter((s) => s.kind !== 'class');
  const connectivity = callable
    .map((sym) => ({
      sym,
      degree: graph.getCallees(sym.id).length + graph.getCallers(sym.id).length,
    }))
    .filter((e) => e.degree > 0)
    .sort((a, b) => b.degree - a.degree);

  const topConnected = connectivity.slice(0, 5);
  if (topConnected.length > 0) {
    lines.push('');
    lines.push(`  ${chalk.bold('Most-connected symbols')}`);
    for (const { sym, degree } of topConnected) {
      const out = graph.getCallees(sym.id).length;
      const inc = graph.getCallers(sym.id).length;
      const bar = chalk.yellow('█'.repeat(Math.min(20, degree)));
      lines.push(`    ${bar} ${chalk.cyan(out + '→')} ${chalk.yellow('←' + inc)}  ${chalk.white(sym.qualifiedName)} ${chalk.gray('(' + sym.filePath + ')')}`);
    }
  }

  // ── Exported surface area ──
  const exportedCount = allSymbols.filter((s) => s.isExported).length;
  const pct = allSymbols.length > 0 ? Math.round((exportedCount / allSymbols.length) * 100) : 0;
  lines.push('');
  lines.push(`  ${chalk.bold('Public surface:')} ${chalk.green(exportedCount.toString())}/${allSymbols.length} symbols exported (${pct}%)`);

  // ── One-liner verdict ──
  const edges = graph.getAllEdges();
  const callEdgeCount = edges.filter((e) => e.kind === 'calls').length;
  lines.push('');
  lines.push(`  ${chalk.bold('At a glance:')} ${chalk.white(filePaths.length.toString())} files, ${chalk.white(allSymbols.length.toString())} symbols, ${chalk.cyan(callEdgeCount.toString())} call edges across ${chalk.white(classes.length.toString())} classes and ${chalk.white(callable.filter((s) => !s.containerId).length.toString())} standalone functions.`);

  return lines;
}

/**
 * Print symbol index to console.
 */
export function printSymbolsTerminal(
  index: SymbolIndex,
  options: SymbolsTerminalOptions = {},
): void {
  console.log(formatSymbolsTerminal(index, options));
}
