// Arrows follow selection order: source.preEntries.target means source -> target.
function edges(slots, except) {
  const next = new Map(slots.map(s => [s.id, new Set()]));
  for (const target of slots) {
    for (const rule of target.preEntries) {
      if (rule !== except) next.get(rule.source)?.add(target.id);
    }
  }
  return next;
}

function path(next, start, end) {
  const visited = new Set();
  function visit(id) {
    if (id === end) return [end];
    if (visited.has(id)) return null;
    visited.add(id);
    for (const child of next.get(id) ?? []) {
      const tail = visit(child);
      if (tail) return [id, ...tail];
    }
    return null;
  }
  return visit(start);
}

export function cycleFor(slots, targetId, sourceId, except) {
  const chain = path(edges(slots, except), targetId, sourceId);
  return chain && [...chain, targetId];
}

export function buildOrder(slots) {
  const next = edges(slots);
  const indegree = new Map(slots.map(s => [s.id, 0]));
  for (const ids of next.values()) {
    for (const id of ids) indegree.set(id, indegree.get(id) + 1);
  }
  const order = [];
  while (indegree.size) {
    const first = slots.find(s => indegree.get(s.id) === 0);
    if (!first) return [];
    order.push(first.id);
    indegree.delete(first.id);
    for (const id of next.get(first.id)) indegree.set(id, indegree.get(id) - 1);
  }
  return order;
}
