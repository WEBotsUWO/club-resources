import test from "node:test";
import assert from "node:assert/strict";
import { layoutChart, CARD_HEIGHT, CARD_WIDTH } from "../src/layout";
import {
  createChartFixture,
  createAssignee,
  createRole,
} from "./fixtures/chart";

test("every role and shared subteam appears once, with all parent edges", () => {
  const data = createChartFixture();
  const layout = layoutChart(
    data,
    new Set([...data.people, ...data.subteams].map((n) => n.id)),
  );
  assert.equal(layout.nodes.length, data.people.length + data.subteams.length);
  assert.equal(layout.nodes.filter((n) => n.id === "shared").length, 1);
  assert.deepEqual(
    layout.links
      .filter((e) => e.target.id === "shared")
      .map((e) => e.source.id)
      .sort(),
    ["outreach", "programs"],
  );
  for (const node of layout.nodes)
    for (const value of [node.x, node.y, node.width, node.height])
      assert(Number.isFinite(value) && value >= 0);
  for (const edge of layout.links)
    assert(edge.source.y + edge.source.height < edge.target.y);
  for (const a of layout.nodes)
    for (const b of layout.nodes)
      if (a.id !== b.id && a.y === b.y)
        assert(a.x + a.width <= b.x || b.x + b.width <= a.x);
});
test("empty, single-person and multi-person role cards all have the same dimensions", () => {
  const data = createChartFixture();
  data.people[0].assignees = Array.from({ length: 5 }, (_, i) =>
    createAssignee({ id: "long-" + i, name: "Long name ".repeat(8) }),
  );
  const layout = layoutChart(
    data,
    new Set([...data.people, ...data.subteams].map((n) => n.id)),
  );
  for (const node of layout.nodes.filter((n) => n.role)) {
    assert.equal(node.width, CARD_WIDTH);
    assert.equal(node.height, CARD_HEIGHT);
  }
  for (const bubble of layout.nodes.filter((n) => n.subteam))
    assert(bubble.height < CARD_HEIGHT);
});
test("an empty search result produces a finite, empty layout", () => {
  const layout = layoutChart(createChartFixture(), new Set());
  assert.equal(layout.nodes.length, 0);
  assert.equal(layout.links.length, 0);
  assert(Number.isFinite(layout.width) && Number.isFinite(layout.height));
});
test("rows follow reporting depth without named ranks or a four-row limit", () => {
  const data = createChartFixture();
  data.people.push(
    createRole({ id: "nested-1", managerId: "support" }),
    createRole({ id: "nested-2", managerId: "nested-1" }),
  );
  const layout = layoutChart(
    data,
    new Set([...data.people, ...data.subteams].map((n) => n.id)),
  );
  const byId = new Map(layout.nodes.map((n) => [n.id, n]));
  const root = byId.get("root")!;
  assert.equal(byId.get("advisor")!.y, root.y);
  assert(byId.get("nested-2")!.y > byId.get("support")!.y + CARD_HEIGHT);
  for (const edge of layout.links)
    assert(edge.target.y > edge.source.y + edge.source.height);
});
