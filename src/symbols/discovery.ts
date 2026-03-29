/**
 * Symbol discovery for Codexray.
 *
 * Walks a ts-morph SourceFile and extracts SymbolInfo records for:
 *   - top-level function declarations
 *   - variable declarations initialised with arrow / function expressions
 *   - class declarations (and their methods, constructors, accessors)
 *
 * Each discoverer is a small, focused function. They are composed in
 * `discoverFileSymbols` so new kinds can be added without touching
 * existing code.
 */

import { Node, type SourceFile } from 'ts-morph';
import type { SymbolInfo, SymbolKind } from './types.js';
import { buildSymbolId } from './types.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeRange(node: Node): { startLine: number; endLine: number } {
  return {
    startLine: node.getStartLineNumber(),
    endLine: node.getEndLineNumber(),
  };
}

// ---------------------------------------------------------------------------
// Function declarations
// ---------------------------------------------------------------------------

function discoverFunctionDeclarations(
  sourceFile: SourceFile,
  filePath: string,
): SymbolInfo[] {
  const results: SymbolInfo[] = [];

  for (const fn of sourceFile.getFunctions()) {
    const name = fn.getName();
    if (!name) continue; // skip anonymous function declarations

    const kind: SymbolKind = 'function';
    const qualifiedName = name;
    results.push({
      id: buildSymbolId(filePath, kind, qualifiedName),
      name,
      qualifiedName,
      kind,
      filePath,
      range: makeRange(fn),
      isExported: fn.isExported(),
    });
  }

  return results;
}

// ---------------------------------------------------------------------------
// Arrow functions / function expressions assigned to variables
// ---------------------------------------------------------------------------

function discoverArrowFunctions(
  sourceFile: SourceFile,
  filePath: string,
): SymbolInfo[] {
  const results: SymbolInfo[] = [];

  for (const stmt of sourceFile.getVariableStatements()) {
    for (const decl of stmt.getDeclarations()) {
      const init = decl.getInitializer();
      if (!init) continue;

      if (Node.isArrowFunction(init) || Node.isFunctionExpression(init)) {
        const name = decl.getName();
        const kind: SymbolKind = 'arrow-function';
        const qualifiedName = name;
        results.push({
          id: buildSymbolId(filePath, kind, qualifiedName),
          name,
          qualifiedName,
          kind,
          filePath,
          range: makeRange(decl),
          isExported: stmt.isExported(),
        });
      }
    }
  }

  return results;
}

// ---------------------------------------------------------------------------
// Classes (and their members)
// ---------------------------------------------------------------------------

function discoverClasses(
  sourceFile: SourceFile,
  filePath: string,
): SymbolInfo[] {
  const results: SymbolInfo[] = [];

  for (const cls of sourceFile.getClasses()) {
    const className = cls.getName();
    if (!className) continue;

    const classKind: SymbolKind = 'class';
    const classId = buildSymbolId(filePath, classKind, className);

    results.push({
      id: classId,
      name: className,
      qualifiedName: className,
      kind: classKind,
      filePath,
      range: makeRange(cls),
      isExported: cls.isExported(),
    });

    // --- Methods ---
    for (const method of cls.getMethods()) {
      const methodName = method.getName();
      const qualifiedName = `${className}.${methodName}`;
      const kind: SymbolKind = 'method';
      results.push({
        id: buildSymbolId(filePath, kind, qualifiedName),
        name: methodName,
        qualifiedName,
        kind,
        filePath,
        range: makeRange(method),
        isExported: cls.isExported(), // public if class is exported
        containerId: classId,
      });
    }

    // --- Constructors ---
    for (const ctor of cls.getConstructors()) {
      const qualifiedName = `${className}.constructor`;
      const kind: SymbolKind = 'constructor';
      results.push({
        id: buildSymbolId(filePath, kind, qualifiedName),
        name: 'constructor',
        qualifiedName,
        kind,
        filePath,
        range: makeRange(ctor),
        isExported: cls.isExported(),
        containerId: classId,
      });
    }

    // --- Get/Set accessors ---
    for (const acc of [...cls.getGetAccessors(), ...cls.getSetAccessors()]) {
      const accName = acc.getName();
      const prefix = Node.isGetAccessorDeclaration(acc) ? 'get' : 'set';
      const qualifiedName = `${className}.${prefix} ${accName}`;
      const kind: SymbolKind = 'accessor';
      results.push({
        id: buildSymbolId(filePath, kind, qualifiedName),
        name: `${prefix} ${accName}`,
        qualifiedName,
        kind,
        filePath,
        range: makeRange(acc),
        isExported: cls.isExported(),
        containerId: classId,
      });
    }
  }

  return results;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Discover all symbols in a single source file.
 * Returns a flat array of SymbolInfo — containment is expressed
 * via the `containerId` field, not nesting.
 */
export function discoverFileSymbols(
  sourceFile: SourceFile,
  filePath: string,
): SymbolInfo[] {
  return [
    ...discoverFunctionDeclarations(sourceFile, filePath),
    ...discoverArrowFunctions(sourceFile, filePath),
    ...discoverClasses(sourceFile, filePath),
  ];
}
