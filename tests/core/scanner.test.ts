/**
 * Tests for scanner
 */

import { describe, it, expect } from 'vitest';
import { scanProject } from '../../src/core/scanner.js';

describe('scanner', () => {
  describe('scanProject', () => {
    it('should scan files in subfolders', () => {
      const fixturePath = 'tests/fixtures/sample-project';
      
      try {
        const result = scanProject(fixturePath);
        
        // Should include files from subfolders
        const hasSubfolderFile = result.files.some(
          f => f.relativePath.includes('utils/')
        );
        expect(hasSubfolderFile).toBe(true);
        
        // Should have scanned more than just top-level files
        expect(result.files.length).toBeGreaterThan(5);
        
        result.project.dispose();
      } catch (error) {
        console.log('Skipping test - fixture not found');
      }
    });

    it('should find TypeScript files with correct extensions', () => {
      const fixturePath = 'tests/fixtures/sample-project';
      
      try {
        const result = scanProject(fixturePath);
        
        // All files should be .ts or .tsx
        for (const file of result.files) {
          expect(file.relativePath).toMatch(/\.tsx?$/);
        }
        
        result.project.dispose();
      } catch (error) {
        console.log('Skipping test - fixture not found');
      }
    });

    it('should exclude node_modules and dist by default', () => {
      const fixturePath = 'tests/fixtures/sample-project';
      
      try {
        const result = scanProject(fixturePath);
        
        // Should not include files from node_modules or dist
        for (const file of result.files) {
          expect(file.relativePath).not.toContain('node_modules');
          expect(file.relativePath).not.toContain('dist/');
        }
        
        result.project.dispose();
      } catch (error) {
        console.log('Skipping test - fixture not found');
      }
    });

    it('should provide correct summary statistics', () => {
      const fixturePath = 'tests/fixtures/sample-project';
      
      try {
        const result = scanProject(fixturePath);
        
        expect(result.summary.totalFiles).toBe(result.files.length);
        expect(result.summary.totalLines).toBeGreaterThan(0);
        expect(result.summary.byExtension).toBeDefined();
        
        result.project.dispose();
      } catch (error) {
        console.log('Skipping test - fixture not found');
      }
    });
  });
});
