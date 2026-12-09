export type Club = "webots" | "chrc";
export type Team = { id: string; name: string; color: string };
export type Assignee = {
  id: string;
  name: string;
  email: string;
  discordUsername: string;
  discordId: string;
};
export type Person = {
  id: string;
  role: string;
  description: string;
  assignees: Assignee[];
  teamId: string;
  managerId?: string;
  hiring: boolean;
};
export type Subteam = {
  id: string;
  name: string;
  teamId: string;
  parentIds: string[];
};
export type ChartData = {
  version: 2;
  teams: Team[];
  people: Person[];
  subteams: Subteam[];
};
export const MAX_ROLES = 500;
export const MAX_ASSIGNEES = 20;
export const MAX_SUBTEAMS = 500;
export const CLUB_LABELS = { webots: "WE Bots", chrc: "CHRC" };
export const REPOSITORY = "WEBotsUWO/club-resources";
export const chartPath = (club: Club) => club + "/org-structure/chart.json";
export const clubFromPath = (path: string): Club =>
  /\/chrc(?:\/|$)/i.test(path) ? "chrc" : "webots";
export function siteRoot(path: string) {
  const match = path.match(/^(.*\/)(?:webots|chrc)\/org-structure(?:\/.*)?$/);
  return match
    ? match[1]
    : path.replace(/index\.html$/, "").replace(/\/?$/, "/");
}
export function descendants(people: Person[], id: string): Set<string> {
  const result = new Set<string>();
  const pending = [id];
  while (pending.length) {
    const parent = pending.pop();
    for (const person of people) {
      if (person.managerId === parent && !result.has(person.id)) {
        result.add(person.id);
        pending.push(person.id);
      }
    }
  }
  return result;
}
export const discordProfile = (id: string) =>
  /^\d{17,20}$/.test(id) ? "https://discord.com/users/" + id : undefined;
export function emailLink(email: string) {
  if (
    email.length > 254 ||
    !/^[^\s@?&#<>"\\:;(),\u0000-\u001f\u007f]+@(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z\d](?:[a-z\d-]*[a-z\d])?$/i.test(
      email,
    )
  )
    return undefined;
  try {
    return "mailto:" + encodeURIComponent(email);
  } catch {
    return undefined;
  }
}
const record = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === "object" && !Array.isArray(v);
function textField(v: unknown, field: string, max: number, required = false) {
  if (typeof v !== "string" || v.length > max || (required && !v.trim()))
    throw new Error(
      field +
        " must " +
        (required ? "have a value and " : "") +
        "be at most " +
        max +
        " characters.",
    );
}
function validate(value: unknown, draft: boolean): asserts value is ChartData {
  if (
    !record(value) ||
    value.version !== 2 ||
    !Array.isArray(value.teams) ||
    !Array.isArray(value.people) ||
    !Array.isArray(value.subteams)
  )
    throw new Error("Unsupported chart format.");
  const data = value as ChartData;
  if (
    !data.teams.length ||
    !data.people.length ||
    data.people.length > MAX_ROLES ||
    data.subteams.length > MAX_SUBTEAMS
  )
    throw new Error(
      "A chart needs at least one category and 1–500 roles, with up to 500 subteams.",
    );
  const teamIds = new Set<string>();
  for (const team of data.teams) {
    if (
      !record(team) ||
      typeof team.id !== "string" ||
      !team.id.trim() ||
      teamIds.has(team.id)
    )
      throw new Error("Category IDs must be unique and nonempty.");
    textField(team.name, "Category name", 60, !draft);
    if (typeof team.color !== "string" || !/^#[0-9a-f]{6}$/i.test(team.color))
      throw new Error("Each category needs a valid six-digit color.");
    teamIds.add(team.id);
  }
  const byId = new Map<string, Person>();
  const assigneeIds = new Set<string>();
  for (const role of data.people) {
    if (
      !record(role) ||
      typeof role.id !== "string" ||
      !role.id.trim() ||
      byId.has(role.id)
    )
      throw new Error("Role IDs must be unique and nonempty.");
    textField(role.role, "Role title", 100, !draft);
    textField(role.description, "Responsibilities", 240);
    if (!teamIds.has(role.teamId))
      throw new Error("Each role needs an existing category.");
    if (typeof role.hiring !== "boolean")
      throw new Error("Hiring must be yes or no.");
    if (!Array.isArray(role.assignees) || role.assignees.length > MAX_ASSIGNEES)
      throw new Error("A role supports up to 20 people.");
    for (const person of role.assignees) {
      if (
        !record(person) ||
        typeof person.id !== "string" ||
        !person.id.trim() ||
        assigneeIds.has(person.id)
      )
        throw new Error("Person IDs must be unique and nonempty.");
      assigneeIds.add(person.id);
      textField(person.name, "Person's name", 80, !draft);
      textField(person.email, "Email", 254);
      textField(person.discordUsername, "Discord username", 80);
      textField(person.discordId, "Discord user ID", 20);
      if (!draft && person.email && !emailLink(person.email))
        throw new Error(
          "Enter a valid email for " + (person.name || role.role) + ".",
        );
      if (!draft && person.discordId && !discordProfile(person.discordId))
        throw new Error(
          "Discord user ID for " +
            (person.name || role.role) +
            " must contain 17 to 20 digits.",
        );
    }
    if (
      role.managerId !== undefined &&
      (typeof role.managerId !== "string" || !role.managerId.trim())
    )
      throw new Error("Invalid reporting role.");
    byId.set(role.id, role);
  }
  // Roots are a forest: the advisor can sit beside the president without a fake reporting line.
  for (const role of data.people) {
    if (role.managerId && !byId.has(role.managerId))
      throw new Error(role.role + " must report to an existing role.");
  }
  const checked = new Set<string>();
  for (const role of data.people) {
    const path = new Set<string>();
    let current: Person | undefined = role;
    while (current && !checked.has(current.id)) {
      if (path.has(current.id))
        throw new Error("Reporting relationships cannot contain a cycle.");
      path.add(current.id);
      current = current.managerId ? byId.get(current.managerId) : undefined;
    }
    for (const id of path) checked.add(id);
  }
  const nodeIds = new Set(byId.keys());
  for (const subteam of data.subteams) {
    if (
      !record(subteam) ||
      typeof subteam.id !== "string" ||
      !subteam.id.trim() ||
      nodeIds.has(subteam.id)
    )
      throw new Error("Role and subteam IDs must be unique and nonempty.");
    nodeIds.add(subteam.id);
    textField(subteam.name, "Subteam name", 80, !draft);
    if (!teamIds.has(subteam.teamId))
      throw new Error("Each subteam needs an existing category.");
    if (
      !Array.isArray(subteam.parentIds) ||
      !subteam.parentIds.length ||
      new Set(subteam.parentIds).size !== subteam.parentIds.length ||
      subteam.parentIds.some((id) => typeof id !== "string" || !byId.has(id))
    )
      throw new Error(
        "A subteam needs one or more distinct, existing parent roles.",
      );
    if (
      "assignees" in subteam ||
      "role" in subteam ||
      "hiring" in subteam ||
      "managerId" in subteam
    )
      throw new Error(
        "Subteams are name-only member groups, without roles or assignments.",
      );
  }
}
export function validateChart(value: unknown): asserts value is ChartData {
  validate(value, false);
}
export function validateDraft(value: unknown): asserts value is ChartData {
  validate(value, true);
}
export function chartValidationError(value: unknown) {
  try {
    validateChart(value);
    return "";
  } catch (e) {
    return (e as Error).message;
  }
}

// Read old published files and old browser drafts without discarding their assignments.
export function readChart(value: unknown, draft = false): ChartData {
  let result: unknown = value;
  if (record(value) && value.version === 1) {
    if (!Array.isArray(value.people) || !Array.isArray(value.teams))
      throw new Error("Unsupported legacy chart format.");
    result = {
      version: 2,
      teams: value.teams,
      subteams: [],
      people: value.people.map((old: unknown) => {
        if (!record(old) || typeof old.id !== "string")
          throw new Error("Invalid legacy role.");
        for (const field of ["name", "email", "discordUsername", "discordId"])
          if (typeof old[field] !== "string")
            throw new Error("Missing legacy " + field + ".");
        const hasPerson = Boolean(
          old.name || old.email || old.discordUsername || old.discordId,
        );
        return {
          id: old.id,
          role: old.role,
          description: old.description,
          teamId: old.teamId,
          ...(old.managerId !== undefined ? { managerId: old.managerId } : {}),
          hiring: old.hiring,
          assignees: hasPerson
            ? [
                {
                  id: old.id + "-assignee",
                  name: old.name,
                  email: old.email,
                  discordUsername: old.discordUsername,
                  discordId: old.discordId,
                },
              ]
            : [],
        };
      }),
    };
  } else if (
    record(value) &&
    value.version === 2 &&
    Array.isArray(value.people)
  ) {
    result = {
      ...value,
      people: value.people.map((person: unknown) => {
        if (!record(person)) return person;
        const role = { ...person };
        delete role.level;
        delete role.seniorLeadership;
        return role;
      }),
    };
  }
  if (draft) validateDraft(result);
  else validateChart(result);
  return result;
}
export function removeCategory(
  data: ChartData,
  id: string,
  replacement?: string,
): ChartData {
  if (!data.teams.some((t) => t.id === id))
    throw new Error("Category does not exist.");
  if (data.teams.length === 1)
    throw new Error("Keep at least one category for your roles and subteams.");
  const used = [...data.people, ...data.subteams].some(
    (node) => node.teamId === id,
  );
  if (
    used &&
    (!replacement ||
      replacement === id ||
      !data.teams.some((t) => t.id === replacement))
  )
    throw new Error(
      "Choose a replacement category before removing a category that is in use.",
    );
  const next = {
    ...data,
    teams: data.teams.filter((t) => t.id !== id),
    people: data.people.map((r) =>
      r.teamId === id ? { ...r, teamId: replacement! } : r,
    ),
    subteams: data.subteams.map((s) =>
      s.teamId === id ? { ...s, teamId: replacement! } : s,
    ),
  };
  validateDraft(next);
  return next;
}
export function removeRole(data: ChartData, id: string): ChartData {
  const role = data.people.find((r) => r.id === id);
  if (!role) throw new Error("Role does not exist.");
  if (
    !role.managerId &&
    (data.people.some((r) => r.managerId === id) ||
      data.subteams.some(
        (s) => s.parentIds.length === 1 && s.parentIds[0] === id,
      ))
  )
    throw new Error(
      "Reassign this top-level role's reports and subteams before removing it.",
    );
  const next = {
    ...data,
    people: data.people
      .filter((r) => r.id !== id)
      .map((r) =>
        r.managerId === id ? { ...r, managerId: role.managerId } : r,
      ),
    subteams: data.subteams.map((s) => {
      const parents = s.parentIds.filter((p) => p !== id);
      return { ...s, parentIds: parents.length ? parents : [role.managerId!] };
    }),
  };
  validateDraft(next);
  return next;
}
