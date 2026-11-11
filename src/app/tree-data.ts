export interface TreeNodeData {
  name: string;
  children: TreeNodeData[];
}

/** The measured tree. "App" (the stage component) sits above Root. */
export const TREE: TreeNodeData = {
  name: 'Root',
  children: [
    { name: 'A', children: [{ name: 'A1', children: [] }, { name: 'A2', children: [] }] },
    { name: 'B', children: [{ name: 'B1', children: [] }, { name: 'B2', children: [] }] },
  ],
};

/** Tree nodes in reading order (App is not part of the tree). */
export const TREE_ORDER = ['Root', 'A', 'A1', 'A2', 'B', 'B1', 'B2'];

/** App + tree, depth first: the same order in which Angular checks the templates. */
export const WALK_ORDER = ['App', ...TREE_ORDER];

/** Ancestors of a node, from the top: ancestorsOf('B1') → ['App', 'Root', 'B']. */
export function ancestorsOf(name: string): string[] {
  const walk = (node: TreeNodeData, path: string[]): string[] | null =>
    node.name === name
      ? path
      : (node.children.map((c) => walk(c, [...path, node.name])).find(Boolean) ?? null);
  return walk(TREE, ['App']) ?? [];
}

/** Direct children of a node: childrenOf('B') → ['B1', 'B2'], childrenOf('App') → ['Root']. */
export function childrenOf(name: string): string[] {
  if (name === 'App') return [TREE.name];
  const find = (node: TreeNodeData): TreeNodeData | undefined =>
    node.name === name ? node : node.children.map(find).find(Boolean);
  return find(TREE)?.children.map((c) => c.name) ?? [];
}

export type WalkStatus = 'checked' | 'passed' | 'skipped' | 'unreached';

export const STATUS_LABEL: Record<WalkStatus, string> = {
  checked: '✓ checked',
  passed: '↓ passed through',
  skipped: 'skipped',
  unreached: 'not reached',
};

/**
 * What happened to each node in one tick, worked out from the MEASURED set of checked nodes
 * and Angular's traversal rules:
 * - checked:   its template was checked (measured).
 * - passed:    not checked, but Angular went through it to reach a checked child.
 * - skipped:   Angular looked at it (its parent was checked or passed) and did not check it.
 * - unreached: its parent was skipped, so Angular never went down this branch.
 */
export function walkStatuses(checked: Set<string>): Map<string, WalkStatus> {
  const hasCheckedBelow = (n: string): boolean =>
    childrenOf(n).some((c) => checked.has(c) || hasCheckedBelow(c));

  const result = new Map<string, WalkStatus>();
  for (const name of WALK_ORDER) {
    const ancestors = ancestorsOf(name);
    const parent = name === 'App' ? null : (ancestors[ancestors.length - 1] ?? null);
    const parentStatus = parent ? result.get(parent) : 'checked';
    if (parentStatus === 'skipped' || parentStatus === 'unreached') result.set(name, 'unreached');
    else if (checked.has(name)) result.set(name, 'checked');
    else if (hasCheckedBelow(name)) result.set(name, 'passed');
    else result.set(name, 'skipped');
  }
  return result;
}
