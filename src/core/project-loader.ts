/**
 * TypeScript project loader for Codexray
 * 
 * Handles loading and parsing TypeScript projects using ts-morph.
 */

import { Project, SourceFile } from 'ts-morph';
import * as path from 'path';
import * as fs from 'fs';
import type { CodexrayConfig } from '../config/types.js';

export interface ProjectLoaderOptions {
  /** Root path to analyze */
  rootPath: string;
  
  /** Optional tsconfig.json path */
  tsConfigPath?: string;
  
  /** Configuration */
  config?: CodexrayConfig;
}

export interface LoadedProject {
  /** ts-morph Project instance */
  project: Project;
  
  /** All source files to analyze */
  sourceFiles: SourceFile[];
  
  /** Root path */
  rootPath: string;
  
  /** Dispose of the project when done */
  dispose: () => void;
}

/**
 * Load a TypeScript project for analysis
 */
export function loadProject(options: ProjectLoaderOptions): LoadedProject {
  const { rootPath, tsConfigPath, config } = options;
  
  // Resolve the root path
  const absoluteRoot = path.resolve(rootPath);
  
  // Check if the path is a file or directory
  const stats = fs.statSync(absoluteRoot);
  const isFile = stats.isFile();
  
  // Find tsconfig.json if not specified (only for directories)
  let tsConfig = tsConfigPath;
  if (!isFile && !tsConfig) {
    tsConfig = findTsConfig(absoluteRoot);
  }
  
  // Create ts-morph project
  const project = new Project({
    tsConfigFilePath: tsConfig,
    skipAddingFilesFromTsConfig: !tsConfig || isFile,
    compilerOptions: {
      // Ensure we can parse even if there are type errors
      noEmit: true,
      strict: false,
      // Allow JS files too for mixed projects
      allowJs: true,
    }
  });
  
  // If it's a single file, add just that file
  if (isFile) {
    project.addSourceFileAtPath(absoluteRoot);
  } else {
    // Always add source files using glob patterns
    // This ensures we scan all TS files even if tsconfig has restrictive patterns
    addSourceFiles(project, absoluteRoot, config);
  }
  
  // Get all source files
  const sourceFiles = project.getSourceFiles();
  
  return {
    project,
    sourceFiles,
    rootPath: absoluteRoot,
    dispose: () => { project.getSourceFiles().forEach(f => f.forget()); }
  };
}

/**
 * Find tsconfig.json in the given directory or parent directories
 */
function findTsConfig(dir: string): string | undefined {
  let currentDir = dir;
  
  while (currentDir !== path.dirname(currentDir)) {
    const tsConfigPath = path.join(currentDir, 'tsconfig.json');
    if (fs.existsSync(tsConfigPath)) {
      return tsConfigPath;
    }
    currentDir = path.dirname(currentDir);
  }
  
  // Check root directory too
  const rootTsConfig = path.join(dir, 'tsconfig.json');
  if (fs.existsSync(rootTsConfig)) {
    return rootTsConfig;
  }
  
  return undefined;
}

/**
 * Add source files to the project based on config patterns
 */
function addSourceFiles(project: Project, rootPath: string, config?: CodexrayConfig): void {
  const includePatterns = config?.include ?? ['**/*.ts', '**/*.tsx'];
  const excludePatterns = config?.exclude ?? ['node_modules/**', 'dist/**', '**/*.d.ts'];
  
  project.addSourceFilesAtPaths(
    includePatterns.map(p => path.join(rootPath, p))
  );
  
  // Remove excluded files
  for (const pattern of excludePatterns) {
    const excludedFiles = project.getSourceFiles(path.join(rootPath, pattern));
    for (const file of excludedFiles) {
      project.removeSourceFile(file);
    }
  }
}

/**
 * Get a single source file by path
 */
export function loadSourceFile(filePath: string): SourceFile | undefined {
  const project = new Project({
    skipAddingFilesFromTsConfig: true,
    compilerOptions: {
      noEmit: true,
    }
  });
  
  const absolutePath = path.resolve(filePath);
  
  if (!fs.existsSync(absolutePath)) {
    return undefined;
  }
  
  return project.addSourceFileAtPath(absolutePath);
}

/**
 * Check if a path is a TypeScript project
 */
export function isTypeScriptProject(dirPath: string): boolean {
  const absolutePath = path.resolve(dirPath);
  
  // Check for tsconfig.json
  if (fs.existsSync(path.join(absolutePath, 'tsconfig.json'))) {
    return true;
  }
  
  // Check for TypeScript files
  const files = fs.readdirSync(absolutePath);
  return files.some(file => file.endsWith('.ts') || file.endsWith('.tsx'));
}

/**
 * Get relative path from root
 */
export function getRelativePath(absolutePath: string, rootPath: string): string {
  return path.relative(rootPath, absolutePath);
}
