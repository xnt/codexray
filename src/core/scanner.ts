/**
 * Scanner for Codexray
 * 
 * Scans a project and collects all source files.
 */

import type { SourceFile } from 'ts-morph';
import type { CodexrayConfig } from '../config/types.js';
import { loadProject, getRelativePath, type LoadedProject } from './project-loader.js';

export interface ScannedFile {
  /** Source file from ts-morph */
  sourceFile: SourceFile;
  
  /** Relative path from root */
  relativePath: string;
  
  /** Absolute path */
  absolutePath: string;
  
  /** Line count */
  lineCount: number;
}

export interface ScanResult {
  /** All scanned files */
  files: ScannedFile[];
  
  /** Root path */
  rootPath: string;
  
  /** Loaded project (for disposal) */
  project: LoadedProject;
  
  /** Summary */
  summary: {
    totalFiles: number;
    totalLines: number;
    byExtension: Record<string, number>;
  };
}

/**
 * Scan a TypeScript project
 */
export function scanProject(
  rootPath: string,
  config?: CodexrayConfig
): ScanResult {
  const loadedProject = loadProject({ rootPath, config });
  const { sourceFiles, rootPath: absoluteRoot } = loadedProject;
  
  const files: ScannedFile[] = [];
  const byExtension: Record<string, number> = {};
  let totalLines = 0;
  
  for (const sourceFile of sourceFiles) {
    const filePath = sourceFile.getFilePath();
    const relativePath = getRelativePath(filePath, absoluteRoot);
    const lineCount = sourceFile.getEndLineNumber();
    
    // Get extension
    const ext = filePath.endsWith('.tsx') ? '.tsx' : '.ts';
    byExtension[ext] = (byExtension[ext] ?? 0) + 1;
    
    files.push({
      sourceFile,
      relativePath,
      absolutePath: filePath,
      lineCount
    });
    
    totalLines += lineCount;
  }
  
  return {
    files,
    rootPath: absoluteRoot,
    project: loadedProject,
    summary: {
      totalFiles: files.length,
      totalLines,
      byExtension
    }
  };
}
