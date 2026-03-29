/**
 * Tests for config/types.ts — verifies DEFAULT_CONFIG shape and values.
 */

import { describe, it, expect } from 'vitest';
import { DEFAULT_CONFIG } from '../../src/config/types.js';
import type { CodexrayConfig } from '../../src/config/types.js';

describe('config/types', () => {
  describe('DEFAULT_CONFIG', () => {
    it('exports a valid CodexrayConfig object', () => {
      const cfg: CodexrayConfig = DEFAULT_CONFIG;
      expect(cfg).toBeDefined();
      expect(cfg.version).toBe('1.0.0');
    });

    it('has sensible include patterns', () => {
      expect(DEFAULT_CONFIG.include).toContain('**/*.ts');
      expect(DEFAULT_CONFIG.include).toContain('**/*.tsx');
    });

    it('excludes node_modules and dist by default', () => {
      expect(DEFAULT_CONFIG.exclude).toContain('node_modules/**');
      expect(DEFAULT_CONFIG.exclude).toContain('dist/**');
      expect(DEFAULT_CONFIG.exclude).toContain('**/*.d.ts');
    });

    it('has output defaults', () => {
      expect(DEFAULT_CONFIG.output).toBeDefined();
      expect(DEFAULT_CONFIG.output!.format).toBe('terminal');
      expect(DEFAULT_CONFIG.output!.includeCodeSnippets).toBe(true);
    });

    it('has fix defaults', () => {
      expect(DEFAULT_CONFIG.fix).toBeDefined();
      expect(DEFAULT_CONFIG.fix!.enabled).toBe(true);
      expect(DEFAULT_CONFIG.fix!.safeOnly).toBe(true);
      expect(DEFAULT_CONFIG.fix!.createBackup).toBe(false);
    });

    it('starts with empty rules', () => {
      expect(DEFAULT_CONFIG.rules).toEqual({});
    });
  });
});
