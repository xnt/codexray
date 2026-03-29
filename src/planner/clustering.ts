/**
 * Finding clustering strategies for the refactor planner.
 *
 * Each strategy groups findings into clusters that will later
 * become plan items.  Strategies are composable — the planner
 * picks the best (most specific) cluster for each finding.
 */

import type { RuleCategory } from '../rules/types.js';
import type { ISymbolIndex } from '../symbols/types.js';
import type {
  ClusteringStrategy,
  FindingCluster,
  FindingEntry,
} from './types.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const SEVERITY_RANK: Record<string, number> = {
  error: 3,
  warning: 2,
  info: 1,
  hint: 0,
};

type SeverityKey = 'error' | 'warning' | 'info' | 'hint';

function maxSeverity(entries: FindingEntry[]): SeverityKey {
  let max: SeverityKey = 'hint';
  for (const e of entries) {
    if (SEVERITY_RANK[e.severity] > SEVERITY_RANK[max]) {
      max = e.severity;
    }
  }
  return max;
}

function uniqueStrings(arr: string[]): string[] {
  return [...new Set(arr)];
}

function uniqueCategories(arr: RuleCategory[]): RuleCategory[] {
  return [...new Set(arr)];
}

function buildCluster(
  key: string,
  scope: FindingCluster['scope'],
  entries: FindingEntry[],
): FindingCluster {
  return {
    key,
    scope,
    findingIds: entries.map((e) => e.id),
    ruleIds: uniqueStrings(entries.map((e) => e.ruleId)),
    categories: uniqueCategories(entries.map((e) => e.category)),
    maxSeverity: maxSeverity(entries),
    metadata: {},
  };
}

// ---------------------------------------------------------------------------
// File clustering
// ---------------------------------------------------------------------------

export class FileClusteringStrategy implements ClusteringStrategy {
  readonly name = 'file';

  cluster(entries: FindingEntry[]): FindingCluster[] {
    const byFile = new Map<string, FindingEntry[]>();
    for (const entry of entries) {
      const list = byFile.get(entry.filePath) ?? [];
      list.push(entry);
      byFile.set(entry.filePath, list);
    }

    const clusters: FindingCluster[] = [];
    for (const [filePath, fileEntries] of byFile) {
      clusters.push(
        buildCluster(`file:${filePath}`, { type: 'file', identifier: filePath }, fileEntries),
      );
    }
    return clusters;
  }
}

// ---------------------------------------------------------------------------
// Symbol clustering  (sub-file granularity when symbolName is available)
// ---------------------------------------------------------------------------

export class SymbolClusteringStrategy implements ClusteringStrategy {
  readonly name = 'symbol';

  cluster(entries: FindingEntry[]): FindingCluster[] {
    // Only consider entries that have a symbolName
    const withSymbol = entries.filter((e) => e.symbolName);

    const byFileAndSymbol = new Map<string, FindingEntry[]>();
    for (const entry of withSymbol) {
      const key = `${entry.filePath}::${entry.symbolName}`;
      const list = byFileAndSymbol.get(key) ?? [];
      list.push(entry);
      byFileAndSymbol.set(key, list);
    }

    const clusters: FindingCluster[] = [];
    for (const [compositeKey, symbolEntries] of byFileAndSymbol) {
      // Only emit a symbol cluster when there are ≥ 2 findings
      // (single-finding symbols are better handled at file level)
      if (symbolEntries.length < 2) continue;

      const symbolName = symbolEntries[0].symbolName!;
      clusters.push(
        buildCluster(
          `symbol:${compositeKey}`,
          { type: 'symbol', identifier: `${symbolName} (${symbolEntries[0].filePath})` },
          symbolEntries,
        ),
      );
    }
    return clusters;
  }
}

// ---------------------------------------------------------------------------
// Category clustering  (cross-file, repository-level patterns)
// ---------------------------------------------------------------------------

/** Minimum findings per category to emit a cross-file cluster */
const MIN_CROSS_FILE_FINDINGS = 3;
/** Minimum distinct files to qualify as a cross-file pattern */
const MIN_DISTINCT_FILES = 2;

export class CategoryClusteringStrategy implements ClusteringStrategy {
  readonly name = 'category';

  cluster(entries: FindingEntry[]): FindingCluster[] {
    const byCategory = new Map<RuleCategory, FindingEntry[]>();
    for (const entry of entries) {
      const list = byCategory.get(entry.category) ?? [];
      list.push(entry);
      byCategory.set(entry.category, list);
    }

    const clusters: FindingCluster[] = [];
    for (const [category, catEntries] of byCategory) {
      const distinctFiles = new Set(catEntries.map((e) => e.filePath)).size;
      if (catEntries.length >= MIN_CROSS_FILE_FINDINGS && distinctFiles >= MIN_DISTINCT_FILES) {
        clusters.push(
          buildCluster(
            `category:${category}`,
            { type: 'repository', identifier: `cross-module ${category} issues` },
            catEntries,
          ),
        );
      }
    }
    return clusters;
  }
}

// ---------------------------------------------------------------------------
// Neighborhood clustering (symbol-graph-aware)
// ---------------------------------------------------------------------------

/**
 * Groups findings by symbol neighbourhoods using the SymbolIndex.
 *
 * For each file:
 *   1. Map each finding to a discovered symbol (via findSymbolForFinding)
 *   2. Group findings by their symbol
 *   3. Merge symbol-groups that are structurally related (calls, containment,
 *      siblings) into a single cluster
 *
 * This produces clusters that respect semantic boundaries rather than
 * purely textual ones.
 */
export class NeighborhoodClusteringStrategy implements ClusteringStrategy {
  readonly name = 'neighborhood';

  constructor(private readonly symbolIndex: ISymbolIndex) {}

  cluster(entries: FindingEntry[]): FindingCluster[] {
    // Group entries by file first
    const byFile = new Map<string, FindingEntry[]>();
    for (const e of entries) {
      const list = byFile.get(e.filePath) ?? [];
      list.push(e);
      byFile.set(e.filePath, list);
    }

    const clusters: FindingCluster[] = [];

    for (const [filePath, fileEntries] of byFile) {
      // Map each finding to a symbol ID
      const symbolGroups = new Map<string, FindingEntry[]>();
      const unmapped: FindingEntry[] = [];

      for (const entry of fileEntries) {
        const sym = this.symbolIndex.findSymbolForFinding(filePath, entry.symbolName);
        if (sym) {
          const list = symbolGroups.get(sym.id) ?? [];
          list.push(entry);
          symbolGroups.set(sym.id, list);
        } else {
          unmapped.push(entry);
        }
      }

      // Merge related symbol groups using union-find
      const symbolIds = [...symbolGroups.keys()];
      const parent = new Map<string, string>();
      for (const id of symbolIds) parent.set(id, id);

      const find = (x: string): string => {
        while (parent.get(x) !== x) {
          parent.set(x, parent.get(parent.get(x)!)!);
          x = parent.get(x)!;
        }
        return x;
      };

      const union = (a: string, b: string): void => {
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) parent.set(ra, rb);
      };

      // Check all pairs; for small per-file symbol counts this is fine
      for (let i = 0; i < symbolIds.length; i++) {
        for (let j = i + 1; j < symbolIds.length; j++) {
          if (this.areSymbolsRelated(symbolIds[i], symbolIds[j])) {
            union(symbolIds[i], symbolIds[j]);
          }
        }
      }

      // Build merged groups
      const merged = new Map<string, FindingEntry[]>();
      const mergedSymbolIds = new Map<string, string[]>();
      for (const symId of symbolIds) {
        const root = find(symId);
        const list = merged.get(root) ?? [];
        list.push(...(symbolGroups.get(symId) ?? []));
        merged.set(root, list);

        const ids = mergedSymbolIds.get(root) ?? [];
        ids.push(symId);
        mergedSymbolIds.set(root, ids);
      }

      // Emit a cluster for each merged group (only if >= 2 findings)
      for (const [rootSymId, groupEntries] of merged) {
        if (groupEntries.length < 2) continue;

        const memberSymIds = mergedSymbolIds.get(rootSymId) ?? [rootSymId];
        const memberNames = memberSymIds
          .map((id) => this.symbolIndex.getSymbol(id)?.name)
          .filter(Boolean);

        const label = memberNames.length > 1
          ? memberNames.join(', ')
          : memberNames[0] ?? 'unknown';

        // Collect relationship descriptions for metadata
        const relationships: string[] = [];
        for (let i = 0; i < memberSymIds.length; i++) {
          for (let j = i + 1; j < memberSymIds.length; j++) {
            const desc = this.describeRelationship(memberSymIds[i], memberSymIds[j]);
            if (desc) relationships.push(desc);
          }
        }

        clusters.push(
          buildCluster(
            `neighborhood:${filePath}::${rootSymId}`,
            { type: 'symbol', identifier: `${label} (${filePath})` },
            groupEntries,
          ),
        );

        // Attach relationship metadata so the generator can use it
        const last = clusters[clusters.length - 1];
        if (relationships.length > 0) {
          last.metadata['symbolRelationships'] = relationships;
        }
        last.metadata['symbolIds'] = memberSymIds;
      }
    }

    return clusters;
  }

  private areSymbolsRelated(idA: string, idB: string): boolean {
    // Check call edges
    const calleesA = this.symbolIndex.getCallees(idA);
    if (calleesA.some((s) => s.id === idB)) return true;
    const calleesB = this.symbolIndex.getCallees(idB);
    if (calleesB.some((s) => s.id === idA)) return true;

    // Check containment / siblings
    const symA = this.symbolIndex.getSymbol(idA);
    const symB = this.symbolIndex.getSymbol(idB);
    if (symA?.containerId && symA.containerId === symB?.containerId) return true;
    if (symA?.containerId === idB || symB?.containerId === idA) return true;

    return false;
  }

  private describeRelationship(idA: string, idB: string): string | null {
    const symA = this.symbolIndex.getSymbol(idA);
    const symB = this.symbolIndex.getSymbol(idB);
    if (!symA || !symB) return null;

    // Containment
    if (symA.containerId === idB) return `${symA.name} is contained in ${symB.name}`;
    if (symB.containerId === idA) return `${symB.name} is contained in ${symA.name}`;

    // Calls
    const aCallsB = this.symbolIndex.getCallees(idA).some((s) => s.id === idB);
    const bCallsA = this.symbolIndex.getCallees(idB).some((s) => s.id === idA);
    if (aCallsB && bCallsA) return `${symA.name} and ${symB.name} call each other`;
    if (aCallsB) return `${symA.name} calls ${symB.name}`;
    if (bCallsA) return `${symB.name} calls ${symA.name}`;

    // Siblings
    if (symA.containerId && symA.containerId === symB.containerId) {
      const parent = this.symbolIndex.getSymbol(symA.containerId);
      return `${symA.name} and ${symB.name} are siblings in ${parent?.name ?? 'the same class'}`;
    }

    return null;
  }
}

// ---------------------------------------------------------------------------
// Default strategy set
// ---------------------------------------------------------------------------

/**
 * Return the default ordered list of clustering strategies.
 * More specific strategies come first so the planner can prefer them.
 */
export function defaultStrategies(symbolIndex?: ISymbolIndex): ClusteringStrategy[] {
  const strategies: ClusteringStrategy[] = [];

  // If a symbol index is available, use neighborhood clustering
  // (which subsumes simple symbol clustering)
  if (symbolIndex) {
    strategies.push(new NeighborhoodClusteringStrategy(symbolIndex));
  } else {
    strategies.push(new SymbolClusteringStrategy());
  }

  strategies.push(new FileClusteringStrategy());
  strategies.push(new CategoryClusteringStrategy());

  return strategies;
}

// ---------------------------------------------------------------------------
// Cluster deduplication / merging
// ---------------------------------------------------------------------------

/**
 * Given clusters from multiple strategies, deduplicate so that each
 * finding is primarily represented in the most specific cluster.
 *
 * Strategy: symbol > file > category.
 * Category clusters are always kept (they represent cross-cutting concerns)
 * but their findingIds may overlap with file/symbol clusters — that's by design.
 *
 * File clusters that are fully subsumed by symbol clusters are dropped.
 */
export function deduplicateClusters(allClusters: FindingCluster[]): FindingCluster[] {
  // Separate by scope type
  const symbolClusters = allClusters.filter((c) => c.scope.type === 'symbol');
  const fileClusters = allClusters.filter((c) => c.scope.type === 'file');
  const categoryClusters = allClusters.filter(
    (c) => c.scope.type === 'repository' || c.scope.type === 'module',
  );

  // Collect finding IDs already covered by symbol clusters
  const coveredBySymbol = new Set<string>();
  for (const sc of symbolClusters) {
    for (const id of sc.findingIds) coveredBySymbol.add(id);
  }

  // For file clusters, remove findings already in symbol clusters
  // Keep the file cluster only if it still has uncovered findings
  const prunedFile: FindingCluster[] = [];
  for (const fc of fileClusters) {
    const remaining = fc.findingIds.filter((id) => !coveredBySymbol.has(id));
    if (remaining.length > 0) {
      prunedFile.push({
        ...fc,
        findingIds: remaining,
        // Recalculate ruleIds / categories from remaining
        // We keep the originals since they still provide context
      });
    }
  }

  return [...symbolClusters, ...prunedFile, ...categoryClusters];
}
