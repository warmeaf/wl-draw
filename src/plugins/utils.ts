/**
 * Shared dependency-graph utilities.
 *
 * The visiting-set DFS below is the single cycle detector: the registry's
 * getDependencyOrder() and the lazy loader's load() both route through it, so a
 * cycle is rejected before any promise can wait on itself.
 */

export interface DependencyNode {
  id: string
  dependencies: string[]
}

function walk(
  id: string,
  graph: Map<string, DependencyNode>,
  visiting: Set<string>,
  visited: Set<string>,
  order: string[]
): void {
  if (visiting.has(id)) {
    throw new Error(`Circular dependency detected involving plugin "${id}"`)
  }
  if (visited.has(id)) return

  const node = graph.get(id)
  if (!node) return

  visiting.add(id)
  for (const dependency of node.dependencies) {
    walk(dependency, graph, visiting, visited, order)
  }
  visiting.delete(id)
  visited.add(id)
  order.push(id)
}

/** Topological order for the whole graph; throws (with the id) on any cycle. */
export function getDependencyOrder(nodes: DependencyNode[]): string[] {
  const graph = new Map(nodes.map((node) => [node.id, node]))
  const visiting = new Set<string>()
  const visited = new Set<string>()
  const order: string[] = []
  for (const node of nodes) {
    walk(node.id, graph, visiting, visited, order)
  }
  return order
}

/** Dependencies-first order for the subgraph reachable from rootId. */
export function resolveLoadOrder(rootId: string, nodes: DependencyNode[]): string[] {
  const graph = new Map(nodes.map((node) => [node.id, node]))
  const visiting = new Set<string>()
  const visited = new Set<string>()
  const order: string[] = []
  walk(rootId, graph, visiting, visited, order)
  return order
}
