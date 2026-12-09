import test from "node:test";
import assert from "node:assert/strict";
import {
  validateChart,
  validateDraft,
  chartValidationError,
  descendants,
  clubFromPath,
  siteRoot,
  emailLink,
  discordProfile,
  readChart,
  removeCategory,
  removeRole,
  MAX_ROLES,
  MAX_ASSIGNEES,
  MAX_SUBTEAMS,
  CLUB_LABELS,
  type ChartData,
} from "../src/model";
import {
  createChartFixture,
  createRole,
  createAssignee,
  createLegacyFixture,
} from "./fixtures/chart";

test("arbitrary rosters, multiple roots, duplicate titles and multiple occupants are valid", () => {
  const data = createChartFixture();
  data.people[0].role = "Joint chairs";
  data.people[0].assignees.push(
    createAssignee({
      id: "another",
      name: "Another Example",
      email: "another@example.org",
    }),
  );
  data.people[1].role = "Systems integration";
  data.people.push(createRole({ id: "added", managerId: "outreach" }));
  data.people[3].managerId = "outreach";
  validateChart(data);
  assert.equal(descendants(data.people, "root").size, data.people.length - 2);
  assert.equal(CLUB_LABELS.webots, "WE Bots");
});
const invalid: [string, (d: ChartData) => void, RegExp][] = [
  [
    "duplicate role IDs",
    (d) => {
      d.people[1].id = d.people[0].id;
    },
    /Role IDs/,
  ],
  [
    "blank role IDs",
    (d) => {
      d.people[1].id = " ";
    },
    /Role IDs/,
  ],
  [
    "duplicate category IDs",
    (d) => {
      d.teams[1].id = d.teams[0].id;
    },
    /Category IDs/,
  ],
  [
    "blank category IDs",
    (d) => {
      d.teams[1].id = " ";
    },
    /Category IDs/,
  ],
  [
    "unknown categories",
    (d) => {
      d.people[1].teamId = "missing";
    },
    /existing category/,
  ],
  [
    "missing managers",
    (d) => {
      d.people[1].managerId = "missing";
    },
    /existing role/,
  ],
  [
    "empty managers",
    (d) => {
      d.people[1].managerId = "";
    },
    /reporting role/,
  ],
  [
    "self reporting",
    (d) => {
      d.people[1].managerId = "programs";
    },
    /cycle/,
  ],
  [
    "reporting cycles",
    (d) => {
      d.people[1].managerId = "support";
    },
    /cycle/,
  ],
  [
    "blank titles",
    (d) => {
      d.people[1].role = " ";
    },
    /Role title/,
  ],
  [
    "overlong titles",
    (d) => {
      d.people[1].role = "x".repeat(101);
    },
    /Role title/,
  ],
  [
    "overlong responsibilities",
    (d) => {
      d.people[1].description = "x".repeat(241);
    },
    /Responsibilities/,
  ],
  [
    "invalid hiring flags",
    (d) => {
      d.people[1].hiring = "yes" as never;
    },
    /Hiring/,
  ],
  [
    "missing assignee lists",
    (d) => {
      d.people[1].assignees = undefined as never;
    },
    /20 people/,
  ],
  [
    "duplicate person IDs across roles",
    (d) => {
      d.people[3].assignees[0].id = d.people[0].assignees[0].id;
    },
    /Person IDs/,
  ],
  [
    "blank person IDs",
    (d) => {
      d.people[0].assignees[0].id = " ";
    },
    /Person IDs/,
  ],
  [
    "blank assigned names",
    (d) => {
      d.people[0].assignees[0].name = "";
    },
    /Person's name/,
  ],
  [
    "overlong names",
    (d) => {
      d.people[0].assignees[0].name = "x".repeat(81);
    },
    /Person's name/,
  ],
  [
    "unsafe email parameters",
    (d) => {
      d.people[0].assignees[0].email = "a@example.org?bcc=b@example.org";
    },
    /valid email/,
  ],
  [
    "invalid Discord IDs",
    (d) => {
      d.people[0].assignees[0].discordId = "javascript:alert(1)";
    },
    /17 to 20 digits/,
  ],
  [
    "overlong usernames",
    (d) => {
      d.people[0].assignees[0].discordUsername = "x".repeat(81);
    },
    /Discord username/,
  ],
  [
    "blank category names",
    (d) => {
      d.teams[0].name = "";
    },
    /Category name/,
  ],
  [
    "overlong category names",
    (d) => {
      d.teams[0].name = "x".repeat(61);
    },
    /Category name/,
  ],
  [
    "unsafe colors",
    (d) => {
      d.teams[0].color = "red; background:url(x)";
    },
    /valid six-digit color/,
  ],
  [
    "blank subteam names",
    (d) => {
      d.subteams[0].name = "";
    },
    /Subteam name/,
  ],
  [
    "subteam and role ID collisions",
    (d) => {
      d.subteams[0].id = "root";
    },
    /Role and subteam IDs/,
  ],
  [
    "duplicate subteam IDs",
    (d) => {
      d.subteams[1].id = d.subteams[0].id;
    },
    /Role and subteam IDs/,
  ],
  [
    "missing subteam categories",
    (d) => {
      d.subteams[0].teamId = "missing";
    },
    /existing category/,
  ],
  [
    "orphaned subteams",
    (d) => {
      d.subteams[0].parentIds = [];
    },
    /parent roles/,
  ],
  [
    "missing subteam parents",
    (d) => {
      d.subteams[0].parentIds = ["missing"];
    },
    /parent roles/,
  ],
  [
    "duplicate subteam parents",
    (d) => {
      d.subteams[0].parentIds = ["root", "root"];
    },
    /parent roles/,
  ],
  [
    "subteams used as parents",
    (d) => {
      d.subteams[0].parentIds = ["build-members"];
    },
    /parent roles/,
  ],
  [
    "assignments on subteam bubbles",
    (d) => {
      Object.assign(d.subteams[0], { assignees: [] });
    },
    /name-only/,
  ],
  [
    "roles on subteam bubbles",
    (d) => {
      Object.assign(d.subteams[0], { role: "Member" });
    },
    /name-only/,
  ],
];
for (const [name, mutate, message] of invalid)
  test("validation rejects " + name, () => {
    const data = createChartFixture();
    mutate(data);
    assert.throws(() => validateChart(data), message);
    assert.match(chartValidationError(data), message);
  });
test("malformed network data is rejected", () => {
  for (const value of [
    null,
    [],
    "chart",
    1,
    {},
    { ...createChartFixture(), people: [] },
    { ...createChartFixture(), teams: [] },
    { ...createChartFixture(), subteams: null },
    { ...createChartFixture(), people: [null] },
    { ...createChartFixture(), teams: [null] },
    { ...createChartFixture(), subteams: [null] },
  ])
    assert.throws(() => validateChart(value));
  assert.equal(chartValidationError(createChartFixture()), "");
});
test("drafts recover incomplete text without bypassing graph or publish validation", () => {
  const data = createChartFixture();
  data.people[0].role = "";
  data.people[0].assignees[0].name = "";
  data.people[0].assignees[0].email = "unfinished@";
  data.people[0].assignees[0].discordId = "123";
  data.teams[0].name = "";
  data.subteams[0].name = "";
  validateDraft(data);
  assert.throws(() => validateChart(data));
  data.people[1].managerId = "missing";
  assert.throws(() => validateDraft(data), /existing role/);
  data.people[1].managerId = "programs";
  assert.throws(() => validateDraft(data), /cycle/);
  data.people[1].managerId = "root";
  data.teams[0].color = "url(x)";
  assert.throws(() => validateDraft(data), /color/);
});
test("role, person and subteam limits are enforced at their boundaries", () => {
  const data = createChartFixture();
  data.people = [
    data.people[0],
    ...Array.from({ length: MAX_ROLES - 1 }, (_, i) =>
      createRole({ id: "report-" + i, managerId: "root" }),
    ),
  ];
  data.subteams = [];
  validateChart(data);
  data.people.push(createRole({ id: "extra", managerId: "root" }));
  assert.throws(() => validateChart(data), /1–500 roles/);
  const people = createChartFixture();
  people.people[0].assignees = Array.from({ length: MAX_ASSIGNEES }, (_, i) =>
    createAssignee({ id: "person-" + i }),
  );
  validateChart(people);
  people.people[0].assignees.push(createAssignee({ id: "extra" }));
  assert.throws(() => validateChart(people), /20 people/);
  const teams = createChartFixture();
  teams.subteams = Array.from({ length: MAX_SUBTEAMS }, (_, i) => ({
    id: "group-" + i,
    name: "Members",
    teamId: "projects",
    parentIds: ["root"],
  }));
  validateChart(teams);
  teams.subteams.push({ ...teams.subteams[0], id: "extra" });
  assert.throws(() => validateChart(teams), /500 subteams/);
});
test("contacts are optional and only create safe links", () => {
  assert.equal(
    emailLink("alex+club@example.org"),
    "mailto:alex%2Bclub%40example.org",
  );
  assert.equal(
    discordProfile("123456789012345678"),
    "https://discord.com/users/123456789012345678",
  );
  for (const value of [
    "",
    "123",
    "123456789012345678901",
    "javascript:alert(1)",
    "123456789012345678/path",
  ])
    assert.equal(discordProfile(value), undefined);
  for (const value of [
    "",
    "not-an-email",
    "\ud800@example.org",
    "a@example..org",
    "a@-example.org",
    "a@example.org?bcc=b@example.org",
    "a@example.org\r\nBcc:b@example.org",
    "a\u0000@example.org",
    "a".repeat(244) + "@example.org",
  ])
    assert.equal(emailLink(value), undefined);
});
test("legacy published charts and drafts retain names, contacts, IDs, and reporting lines", () => {
  const legacy = createLegacyFixture();
  const next = readChart(legacy);
  assert.equal(next.version, 2);
  assert.equal(next.people[0].assignees[0].name, legacy.people[0].name);
  assert.equal(next.people[0].assignees[0].email, legacy.people[0].email);
  assert.equal(
    next.people[0].assignees[0].discordUsername,
    legacy.people[0].discordUsername,
  );
  assert.equal(next.people[1].managerId, legacy.people[1].managerId);
  assert(!("level" in next.people[0]));
  assert(!("seniorLeadership" in next.people[0]));
  assert.deepEqual(next.people[1].assignees, []);
  assert.deepEqual(next.teams, legacy.teams);
  legacy.people[0].role = "";
  assert.throws(() => readChart(legacy));
  assert.doesNotThrow(() => readChart(legacy, true));
  assert.equal(legacy.version, 1);
});
test("category removal requires reassignment and preserves every role, person and subteam", () => {
  const data = createChartFixture();
  assert.throws(() => removeCategory(data, "projects"), /replacement/);
  assert.throws(
    () => removeCategory(data, "projects", "projects"),
    /replacement/,
  );
  const next = removeCategory(data, "projects", "outreach");
  validateChart(next);
  assert.equal(next.people.length, data.people.length);
  assert.equal(next.subteams.length, data.subteams.length);
  assert.deepEqual(
    next.people.map((r) => r.assignees),
    data.people.map((r) => r.assignees),
  );
  assert(
    ![...next.people, ...next.subteams].some((r) => r.teamId === "projects"),
  );
  data.teams.push({ id: "unused", name: "Unused", color: "#aabbcc" });
  assert.equal(
    removeCategory(data, "unused").teams.length,
    data.teams.length - 1,
  );
  const last = removeCategory(
    removeCategory(data, "projects", "outreach"),
    "outreach",
    "leadership",
  );
  assert.equal(removeCategory(last, "unused").teams.length, 1);
  assert.throws(
    () => removeCategory(removeCategory(last, "unused"), "leadership"),
    /at least one/,
  );
});
test("removing roles preserves reports and shared subteams without orphaning the graph", () => {
  const data = createChartFixture();
  const next = removeRole(data, "programs");
  validateChart(next);
  assert.equal(next.people.find((r) => r.id === "build")?.managerId, "root");
  assert.deepEqual(next.subteams.find((s) => s.id === "shared")?.parentIds, [
    "outreach",
  ]);
  const leafParent = removeRole(data, "build");
  assert.deepEqual(
    leafParent.subteams.find((s) => s.id === "build-members")?.parentIds,
    ["programs"],
  );
  assert.throws(() => removeRole(data, "root"), /Reassign/);
  assert.doesNotThrow(() => removeRole(data, "advisor"));
});
test("descendants handles nested reports and terminates on a malformed cycle", () => {
  const data = createChartFixture();
  assert.deepEqual(
    descendants(data.people, "programs"),
    new Set(["build", "support"]),
  );
  data.people[1].managerId = "support";
  assert.equal(descendants(data.people, "programs").size, 3);
});
test("club routes remain stable while the displayed club name changes", () => {
  assert.equal(clubFromPath("/club-resources/chrc/org-structure/"), "chrc");
  assert.equal(clubFromPath("/club-resources/webots/org-structure/"), "webots");
  assert.equal(
    siteRoot("/club-resources/chrc/org-structure/"),
    "/club-resources/",
  );
  assert.equal(siteRoot("/webots/org-structure/"), "/");
  assert.equal(siteRoot("/club-resources/index.html"), "/club-resources/");
});

test("reporting relationships support any acyclic depth and top-level promotion without ranks", () => {
  const data = createChartFixture();
  data.people[1].managerId = "outreach";
  validateChart(data);
  delete data.people[1].managerId;
  validateChart(data);
  data.people = [data.people[0]];
  data.subteams = [];
  let managerId = "root";
  for (let i = 0; i < 8; i++) {
    const id = "nested-" + i;
    data.people.push(createRole({ id, managerId }));
    managerId = id;
  }
  validateChart(data);
  data.people[0].managerId = managerId;
  assert.throws(() => validateChart(data), /cycle/);
});
test("old rank and seniority metadata is dropped without changing assignments or reporting", () => {
  const data = createChartFixture();
  const old = {
    ...data,
    people: data.people.map((r) => ({
      ...r,
      level: "unused",
      seniorLeadership: true,
    })),
  };
  assert.deepEqual(readChart(old), data);
  assert.equal(old.people[0].seniorLeadership, true);
});
