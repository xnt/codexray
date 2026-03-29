/**
 * Tests for symbol discovery.
 *
 * Uses in-memory ts-morph projects so tests are fast and deterministic.
 */

import { describe, it, expect } from 'vitest';
import { Project } from 'ts-morph';
import { discoverFileSymbols } from '../../src/symbols/discovery.js';
import { buildSymbolId } from '../../src/symbols/types.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createSourceFile(code: string, filename = 'test.ts') {
  const project = new Project({ useInMemoryFileSystem: true });
  return project.createSourceFile(filename, code);
}

// ---------------------------------------------------------------------------
// Function declarations
// ---------------------------------------------------------------------------

describe('discoverFileSymbols — functions', () => {
  it('discovers a top-level function declaration', () => {
    const sf = createSourceFile(`
      function processData(input: string): string {
        return input.trim();
      }
    `);

    const symbols = discoverFileSymbols(sf, 'src/processor.ts');

    expect(symbols).toHaveLength(1);
    expect(symbols[0].kind).toBe('function');
    expect(symbols[0].name).toBe('processData');
    expect(symbols[0].qualifiedName).toBe('processData');
    expect(symbols[0].filePath).toBe('src/processor.ts');
    expect(symbols[0].isExported).toBe(false);
  });

  it('detects exported functions', () => {
    const sf = createSourceFile(`
      export function publicFn(): void {}
      function privateFn(): void {}
    `);

    const symbols = discoverFileSymbols(sf, 'src/api.ts');
    const pub = symbols.find((s) => s.name === 'publicFn');
    const priv = symbols.find((s) => s.name === 'privateFn');

    expect(pub?.isExported).toBe(true);
    expect(priv?.isExported).toBe(false);
  });

  it('skips anonymous function declarations', () => {
    const sf = createSourceFile(`
      export default function() { return 42; }
    `);

    const symbols = discoverFileSymbols(sf, 'src/anon.ts');
    expect(symbols).toHaveLength(0);
  });

  it('discovers multiple functions', () => {
    const sf = createSourceFile(`
      function a() {}
      function b() {}
      function c() {}
    `);

    const symbols = discoverFileSymbols(sf, 'src/multi.ts');
    expect(symbols).toHaveLength(3);
    expect(symbols.map((s) => s.name)).toEqual(['a', 'b', 'c']);
  });
});

// ---------------------------------------------------------------------------
// Arrow functions / function expressions
// ---------------------------------------------------------------------------

describe('discoverFileSymbols — arrow functions', () => {
  it('discovers an arrow function assigned to a const', () => {
    const sf = createSourceFile(`
      const validate = (x: number): boolean => x > 0;
    `);

    const symbols = discoverFileSymbols(sf, 'src/validate.ts');

    expect(symbols).toHaveLength(1);
    expect(symbols[0].kind).toBe('arrow-function');
    expect(symbols[0].name).toBe('validate');
    expect(symbols[0].isExported).toBe(false);
  });

  it('discovers exported arrow functions', () => {
    const sf = createSourceFile(`
      export const helper = () => {};
    `);

    const symbols = discoverFileSymbols(sf, 'src/helper.ts');
    expect(symbols[0].isExported).toBe(true);
  });

  it('discovers a function expression assigned to a variable', () => {
    const sf = createSourceFile(`
      const handler = function doStuff(x: string) { return x; };
    `);

    const symbols = discoverFileSymbols(sf, 'src/handler.ts');
    expect(symbols).toHaveLength(1);
    expect(symbols[0].kind).toBe('arrow-function');
    expect(symbols[0].name).toBe('handler');
  });

  it('ignores variables with non-function initializers', () => {
    const sf = createSourceFile(`
      const count = 42;
      const name = "hello";
      const arr = [1, 2, 3];
    `);

    const symbols = discoverFileSymbols(sf, 'src/consts.ts');
    expect(symbols).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Classes and members
// ---------------------------------------------------------------------------

describe('discoverFileSymbols — classes', () => {
  it('discovers a class and its methods', () => {
    const sf = createSourceFile(`
      class UserService {
        validate(user: any): boolean { return true; }
        save(user: any): void {}
      }
    `);

    const symbols = discoverFileSymbols(sf, 'src/user-service.ts');

    const cls = symbols.find((s) => s.kind === 'class');
    expect(cls).toBeDefined();
    expect(cls!.name).toBe('UserService');
    expect(cls!.qualifiedName).toBe('UserService');

    const methods = symbols.filter((s) => s.kind === 'method');
    expect(methods).toHaveLength(2);
    expect(methods[0].qualifiedName).toBe('UserService.validate');
    expect(methods[0].containerId).toBe(cls!.id);
    expect(methods[1].qualifiedName).toBe('UserService.save');
    expect(methods[1].containerId).toBe(cls!.id);
  });

  it('discovers constructors', () => {
    const sf = createSourceFile(`
      class Db {
        constructor(private url: string) {}
        query() { return []; }
      }
    `);

    const symbols = discoverFileSymbols(sf, 'src/db.ts');

    const ctor = symbols.find((s) => s.kind === 'constructor');
    expect(ctor).toBeDefined();
    expect(ctor!.qualifiedName).toBe('Db.constructor');
    expect(ctor!.containerId).toBe(buildSymbolId('src/db.ts', 'class', 'Db'));
  });

  it('discovers accessors', () => {
    const sf = createSourceFile(`
      class Config {
        private _value = 0;
        get value() { return this._value; }
        set value(v: number) { this._value = v; }
      }
    `);

    const symbols = discoverFileSymbols(sf, 'src/config.ts');

    const accessors = symbols.filter((s) => s.kind === 'accessor');
    expect(accessors).toHaveLength(2);
    const names = accessors.map((a) => a.name).sort();
    expect(names).toEqual(['get value', 'set value']);
  });

  it('marks methods as exported when class is exported', () => {
    const sf = createSourceFile(`
      export class Api {
        fetch(): void {}
      }
    `);

    const symbols = discoverFileSymbols(sf, 'src/api.ts');

    const method = symbols.find((s) => s.kind === 'method');
    expect(method?.isExported).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Stable identity
// ---------------------------------------------------------------------------

describe('symbol identity stability', () => {
  it('produces the same ID for the same code analyzed twice', () => {
    const code = `
      export function processData(x: string): string { return x; }
      class Svc {
        handle(): void {}
      }
    `;

    const sf1 = createSourceFile(code, 'src/file.ts');
    const sf2 = createSourceFile(code, 'src/file.ts');

    const syms1 = discoverFileSymbols(sf1, 'src/file.ts');
    const syms2 = discoverFileSymbols(sf2, 'src/file.ts');

    expect(syms1.map((s) => s.id)).toEqual(syms2.map((s) => s.id));
  });

  it('produces different IDs for different file paths', () => {
    const code = `function foo() {}`;

    const sf1 = createSourceFile(code, 'a.ts');
    const sf2 = createSourceFile(code, 'b.ts');

    const syms1 = discoverFileSymbols(sf1, 'src/a.ts');
    const syms2 = discoverFileSymbols(sf2, 'src/b.ts');

    expect(syms1[0].id).not.toBe(syms2[0].id);
  });

  it('ID format is filePath::kind::qualifiedName', () => {
    const sf = createSourceFile(`
      class Svc {
        run(): void {}
      }
    `);

    const symbols = discoverFileSymbols(sf, 'src/svc.ts');
    const method = symbols.find((s) => s.kind === 'method');
    expect(method?.id).toBe('src/svc.ts::method::Svc.run');
  });
});

// ---------------------------------------------------------------------------
// Mixed file
// ---------------------------------------------------------------------------

describe('discoverFileSymbols — mixed file', () => {
  it('discovers all symbol types in a single file', () => {
    const sf = createSourceFile(`
      export function topLevel(): void {}
      const arrow = () => {};
      class MyClass {
        constructor() {}
        method1(): void {}
        method2(): void {}
        get prop() { return 1; }
      }
    `);

    const symbols = discoverFileSymbols(sf, 'src/mixed.ts');

    const kinds = symbols.map((s) => s.kind);
    expect(kinds).toContain('function');
    expect(kinds).toContain('arrow-function');
    expect(kinds).toContain('class');
    expect(kinds).toContain('method');
    expect(kinds).toContain('constructor');
    expect(kinds).toContain('accessor');
    // 1 function + 1 arrow + 1 class + 2 methods + 1 constructor + 1 accessor = 7
    expect(symbols).toHaveLength(7);
  });

  it('records correct line ranges', () => {
    const sf = createSourceFile(`function foo() {
  return 1;
}
function bar() {
  return 2;
}`);

    const symbols = discoverFileSymbols(sf, 'src/ranges.ts');

    const foo = symbols.find((s) => s.name === 'foo');
    expect(foo?.range.startLine).toBe(1);
    expect(foo?.range.endLine).toBe(3);

    const bar = symbols.find((s) => s.name === 'bar');
    expect(bar?.range.startLine).toBe(4);
    expect(bar?.range.endLine).toBe(6);
  });
});
