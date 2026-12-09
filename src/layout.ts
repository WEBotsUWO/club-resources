import { type ChartData, type Person, type Subteam } from "./model";
export const CARD_WIDTH = 248;
export const CARD_HEIGHT = 160;
export const BUBBLE_HEIGHT = 52;
export const BUBBLE_WIDTH = 220;
export type LayoutNode = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  role?: Person;
  subteam?: Subteam;
};
export function layoutChart(data: ChartData, visibleIds: Set<string>) {
  const roles = data.people.filter((r) => visibleIds.has(r.id));
  const nodes: LayoutNode[] = [];
  const gap = 22;
  const children = new Map(
    roles.map((r) => [r.id, roles.filter((c) => c.managerId === r.id)]),
  );
  const spans = new Map<string, number>();
  function span(role: Person): number {
    const cached = spans.get(role.id);
    if (cached !== undefined) return cached;
    const reports = children.get(role.id)!;
    const width = Math.max(
      CARD_WIDTH,
      reports.reduce((sum, c) => sum + span(c), 0) +
        Math.max(0, reports.length - 1) * gap,
    );
    spans.set(role.id, width);
    return width;
  }
  const roleById = new Map(roles.map((r) => [r.id, r]));
  const depths = new Map<string, number>();
  function depthOf(role: Person): number {
    const existing = depths.get(role.id);
    if (existing !== undefined) return existing;
    const manager = role.managerId ? roleById.get(role.managerId) : undefined;
    const depth = manager ? depthOf(manager) + 1 : 0;
    depths.set(role.id, depth);
    return depth;
  }
  const rowY = new Map<number, number>();
  let y = 28;
  for (const depth of [...new Set(roles.map(depthOf))].sort((a, b) => a - b)) {
    rowY.set(depth, y);
    y += CARD_HEIGHT + 68;
  }
  function place(role: Person, left: number) {
    nodes.push({
      id: role.id,
      role,
      x: left + (span(role) - CARD_WIDTH) / 2,
      y: rowY.get(depthOf(role))!,
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
    });
    let childLeft = left;
    for (const child of children.get(role.id)!) {
      place(child, childLeft);
      childLeft += span(child) + gap;
    }
  }
  const roots = roles.filter(
    (r) => !r.managerId || !visibleIds.has(r.managerId),
  );
  const branchingRoots = roots.filter((r) => children.get(r.id)!.length);
  const independentRoots = roots.filter((r) => !children.get(r.id)!.length);
  let left = 24;
  for (const root of branchingRoots) {
    place(root, left);
    left += span(root) + gap;
  }
  for (const root of independentRoots) {
    let x = branchingRoots.length
      ? nodes.find((n) => n.id === branchingRoots[0].id)!.x + CARD_WIDTH + gap
      : left;
    while (
      nodes.some(
        (n) =>
          n.role &&
          depthOf(n.role) === depthOf(root) &&
          Math.abs(n.x - x) < CARD_WIDTH + gap,
      )
    )
      x += CARD_WIDTH + gap;
    nodes.push({
      id: root.id,
      role: root,
      x,
      y: rowY.get(depthOf(root))!,
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
    });
    left = Math.max(left, x + CARD_WIDTH + gap);
  }
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const overlaps = (a: LayoutNode, b: LayoutNode) =>
    a.x < b.x + b.width + gap &&
    a.x + a.width + gap > b.x &&
    a.y < b.y + b.height + gap &&
    a.y + a.height + gap > b.y;
  for (const subteam of data.subteams.filter((s) => visibleIds.has(s.id))) {
    const parents = subteam.parentIds
      .map((id) => byId.get(id))
      .filter((n): n is LayoutNode => Boolean(n));
    if (!parents.length) continue;
    const node: LayoutNode = {
      id: subteam.id,
      subteam,
      width: BUBBLE_WIDTH,
      height: BUBBLE_HEIGHT,
      x: Math.max(
        0,
        parents.reduce((sum, p) => sum + p.x + p.width / 2, 0) /
          parents.length -
          BUBBLE_WIDTH / 2,
      ),
      y: Math.max(...parents.map((p) => p.y + p.height)) + 68,
    };
    let collisions = nodes.filter((n) => overlaps(node, n));
    while (collisions.length) {
      node.y = Math.max(...collisions.map((n) => n.y + n.height)) + gap;
      collisions = nodes.filter((n) => overlaps(node, n));
    }
    nodes.push(node);
    byId.set(node.id, node);
  }
  const links: { source: LayoutNode; target: LayoutNode }[] = [];
  for (const node of nodes) {
    const parents = node.role
      ? node.role.managerId
        ? [node.role.managerId]
        : []
      : node.subteam!.parentIds;
    for (const id of parents) {
      const source = byId.get(id);
      if (source) links.push({ source, target: node });
    }
  }
  return {
    nodes,
    links,
    width: Math.max(CARD_WIDTH * 2, ...nodes.map((n) => n.x + n.width)) + 40,
    height: Math.max(200, ...nodes.map((n) => n.y + n.height)) + 40,
  };
}
