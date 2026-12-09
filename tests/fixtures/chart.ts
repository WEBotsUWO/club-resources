import type { Assignee, ChartData, Person } from "../../src/model";
export function createAssignee(overrides: Partial<Assignee> = {}): Assignee {
  return {
    id: "new-person",
    name: "New Example",
    email: "",
    discordUsername: "",
    discordId: "",
    ...overrides,
  };
}
export function createRole(overrides: Partial<Person> = {}): Person {
  const role: Person = {
    id: "new-role",
    role: "New role",
    description: "",
    assignees: [],
    teamId: "projects",
    managerId: "programs",
    hiring: false,
    ...overrides,
  };
  if (role.managerId === undefined) delete role.managerId;
  return role;
}
// Synthetic content only. Real club rosters are validated structurally, never frozen here.
export function createChartFixture(): ChartData {
  return {
    version: 2,
    teams: [
      { id: "leadership", name: "Club", color: "#dfbf7b" },
      { id: "projects", name: "Projects", color: "#99c9a8" },
      { id: "outreach", name: "Outreach", color: "#b9d98b" },
    ],
    people: [
      createRole({
        id: "root",
        role: "Club chair",
        assignees: [createAssignee({ id: "alex", name: "Alex Example" })],
        teamId: "leadership",
        managerId: undefined,
      }),
      createRole({
        id: "programs",
        role: "Coordinator",
        managerId: "root",
      }),
      createRole({
        id: "outreach",
        role: "Coordinator",
        teamId: "outreach",
        managerId: "root",
        hiring: true,
      }),
      createRole({
        id: "build",
        role: "Builder",
        assignees: [createAssignee({ id: "renee", name: "Renée 李" })],
      }),
      createRole({
        id: "support",
        role: "Support",
        managerId: "build",
      }),
      createRole({
        id: "advisor",
        role: "Advisor",
        teamId: "leadership",
        managerId: undefined,
      }),
    ],
    subteams: [
      {
        id: "shared",
        name: "Shared team members",
        teamId: "projects",
        parentIds: ["programs", "outreach"],
      },
      {
        id: "build-members",
        name: "Build team members",
        teamId: "projects",
        parentIds: ["build"],
      },
    ],
  };
}
export function createLegacyFixture() {
  return {
    version: 1,
    teams: [{ id: "example", name: "Example", color: "#aabbcc" }],
    people: [
      {
        id: "legacy-root",
        role: "Chair",
        name: "Renée 李, Another Example",
        description: "",
        discordUsername: "legacy.user",
        discordId: "123456789012345678",
        email: "chair@example.org",
        level: "L6",
        teamId: "example",
        hiring: false,
        seniorLeadership: true,
      },
      {
        id: "legacy-report",
        role: "Coordinator",
        name: "",
        description: "",
        discordUsername: "",
        discordId: "",
        email: "",
        level: "L5",
        teamId: "example",
        managerId: "legacy-root",
        hiring: true,
        seniorLeadership: false,
      },
    ],
  };
}
