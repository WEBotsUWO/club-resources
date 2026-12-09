import { test, expect, type Page } from "@playwright/test";
import {
  createChartFixture,
  createRole,
  createAssignee,
} from "../fixtures/chart";
import { validateChart, MAX_ROLES, type Club } from "../../src/model";

async function setup(page: Page, write = true) {
  const records = { webots: createChartFixture(), chrc: createChartFixture() };
  records.chrc.people[0].role = "Event chair";
  const writes: { club: Club; body: any }[] = [];
  const apiCalls: string[] = [];
  const shas = { webots: "initial-sha", chrc: "initial-sha" };
  await page.route(
    /^http:\/\/127\.0\.0\.1:5182\/.*\/org-structure\/chart\.json$/,
    (route) =>
      route.fulfill({
        json: records[
          route.request().url().includes("/chrc/") ? "chrc" : "webots"
        ],
      }),
  );
  await page.route("https://api.github.com/**", async (route) => {
    const url = route.request().url();
    apiCalls.push(url);
    if (url.endsWith("/user"))
      return route.fulfill({ json: { login: "test-editor" } });
    if (!url.includes("/contents/"))
      return route.fulfill({ json: { permissions: { push: write } } });
    const club: Club = url.includes("/contents/chrc/") ? "chrc" : "webots";
    if (route.request().method() === "PUT") {
      const body = route.request().postDataJSON();
      writes.push({ club, body });
      records[club] = JSON.parse(
        Buffer.from(body.content, "base64").toString("utf8"),
      );
      validateChart(records[club]);
      shas[club] = "saved-sha-" + writes.length;
      return route.fulfill({ json: { content: { sha: shas[club] } } });
    }
    return route.fulfill({
      json: {
        encoding: "base64",
        sha: shas[club],
        content: Buffer.from(JSON.stringify(records[club])).toString("base64"),
      },
    });
  });
  return { records, writes, apiCalls };
}
async function connect(page: Page) {
  await page.getByRole("button", { name: "Edit chart", exact: true }).click();
  await page.getByLabel("GitHub token").fill("example-test-token");
  await page.getByRole("button", { name: "Connect editor" }).click();
  await expect(page.getByRole("complementary")).toBeVisible();
}
const person = (page: Page, n = 1) =>
  page.getByRole("group", { name: "Person " + n, exact: true });
const choose = (page: Page, id: string) =>
  page.getByLabel("Select role or subteam").selectOption(id);

test("public chart supports contacts, names, shared groups, search, pan, zoom and club navigation", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { records } = await setup(page);
  Object.assign(records.webots.people[0].assignees[0], {
    name: "Sample Chair",
    email: "chair@example.org",
    discordUsername: "sample.chair",
    discordId: "123456789012345678",
  });
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto("/webots/org-structure/");
  await expect(
    page.getByRole("heading", { name: "WE Bots Organization" }),
  ).toBeVisible();
  await expect(page.getByRole("complementary")).toHaveCount(0);
  await expect(
    page.getByRole("img", { name: "WE Bots logo", exact: true }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page
        .getByRole("img", { name: "WE Bots logo", exact: true })
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(0);
  await expect(page.getByLabel("Email Sample Chair")).toHaveAttribute(
    "href",
    "mailto:chair%40example.org",
  );
  await expect(
    page.getByLabel("Discord profile for Sample Chair"),
  ).toHaveAttribute("href", "https://discord.com/users/123456789012345678");
  const beforeZoom = await page
    .locator(".org-svg > g")
    .getAttribute("transform");
  await page.getByLabel("Zoom in", { exact: true }).click();
  expect(await page.locator(".org-svg > g").getAttribute("transform")).not.toBe(
    beforeZoom,
  );
  const box = await page.locator(".chart-scroll").boundingBox();
  const beforePan = await page
    .locator(".org-svg > g")
    .getAttribute("transform");
  await page.mouse.move(box!.x + 12, box!.y + 18);
  await page.mouse.down();
  await page.mouse.move(box!.x + 90, box!.y + 80, { steps: 5 });
  await page.mouse.up();
  expect(await page.locator(".org-svg > g").getAttribute("transform")).not.toBe(
    beforePan,
  );
  await page.getByLabel("Expand all branches").click();
  await expect(page.locator(".person-card")).toHaveCount(
    records.webots.people.length,
  );
  await expect(page.locator('[data-subteam-id="shared"]')).toHaveCount(1);
  await expect(page.locator('path[data-target="shared"]')).toHaveCount(2);
  await page.getByLabel("Search by name or role").fill("Shared team members");
  await expect(page.locator('[data-subteam-id="shared"]')).toBeVisible();
  await expect(page.locator('[data-role-id="programs"]')).toBeVisible();
  await expect(page.locator('[data-role-id="outreach"]')).toBeVisible();
  await page.getByLabel("Search by name or role").fill("no-such-person");
  await expect(page.getByRole("status")).toContainText("No matching");
  await page.getByLabel("Clear search").click();
  await page.getByRole("button", { name: "Projects", exact: true }).click();
  await expect(page.locator('[data-role-id="advisor"]')).toHaveCount(0);
  await page
    .getByRole("button", { name: "All categories", exact: true })
    .click();
  await page.getByRole("navigation").getByText("CHRC", { exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Event chair", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: "CHRC logo", exact: true }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page
        .getByRole("img", { name: "CHRC logo", exact: true })
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test("multiple people retain their own contact details and publish without storing credentials", async ({
  page,
}) => {
  const { records, writes } = await setup(page);
  await page.goto("/webots/org-structure/");
  await connect(page);
  await person(page).getByLabel("Person's name").fill("Renée Chen");
  await person(page)
    .getByLabel("Email", { exact: true })
    .fill("renee@example.org");
  await person(page)
    .getByLabel("Discord username", { exact: true })
    .fill("renee.chen");
  await person(page).getByLabel("Discord user ID").fill("123456789012345678");
  await page.getByRole("button", { name: "Add person", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Publish", exact: true }),
  ).toBeDisabled();
  await person(page, 2).getByLabel("Person's name").fill("Another Example");
  await person(page, 2)
    .getByLabel("Email", { exact: true })
    .fill("another@example.org");
  await person(page, 2)
    .getByLabel("Discord username", { exact: true })
    .fill("another.example");
  await page.getByLabel("Hiring for this role").check();
  await expect(
    page.locator('[data-role-id="root"] .hiring-badge'),
  ).toContainText("Hiring");
  await expect(page.getByLabel("Email Renée Chen")).toHaveAttribute(
    "href",
    "mailto:renee%40example.org",
  );
  await expect(page.getByLabel("Email Another Example")).toHaveAttribute(
    "href",
    "mailto:another%40example.org",
  );
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Saved to GitHub");
  expect(writes).toHaveLength(1);
  expect(writes[0].body.sha).toBe("initial-sha");
  expect(records.webots.people[0].assignees).toHaveLength(2);
  expect(records.webots.people[0].assignees.map((p) => p.email)).toEqual([
    "renee@example.org",
    "another@example.org",
  ]);
  expect(
    await page.evaluate(() =>
      JSON.stringify({ ...localStorage, ...sessionStorage }),
    ),
  ).not.toContain("example-test-token");
  await page
    .getByRole("button", { name: "Remove person 2", exact: true })
    .click();
  await expect(person(page, 2)).toHaveCount(0);
  await page.getByLabel("Undo", { exact: true }).click();
  await expect(
    person(page, 2).getByLabel("Email", { exact: true }),
  ).toHaveValue("another@example.org");
});

test("invalid text and contacts block publication until corrected", async ({
  page,
}) => {
  const { writes } = await setup(page);
  await page.goto("/webots/org-structure/");
  await connect(page);
  const publish = page.getByRole("button", { name: "Publish", exact: true });
  await page.getByLabel("Role title", { exact: true }).fill("");
  await expect(page.getByRole("alert")).toContainText("Role title");
  await expect(publish).toBeDisabled();
  await page.getByLabel("Role title", { exact: true }).fill("Updated chair");
  await person(page)
    .getByLabel("Email", { exact: true })
    .fill("a@example.org?bcc=b@example.org");
  await expect(page.getByRole("alert")).toContainText("valid email");
  await expect(publish).toBeDisabled();
  await person(page).getByLabel("Email", { exact: true }).fill("a@example.org");
  await person(page).getByLabel("Discord user ID").fill("123");
  await expect(page.getByRole("alert")).toContainText("17 to 20 digits");
  await expect(publish).toBeDisabled();
  await person(page).getByLabel("Discord user ID").fill("");
  await page.getByLabel("Club name", { exact: true }).fill(" ");
  await expect(page.getByRole("alert")).toContainText("Category name");
  await expect(publish).toBeDisabled();
  expect(writes).toHaveLength(0);
  await page.locator(".team-name-input").first().fill("Club");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(publish).toBeEnabled();
});

test("categories can be removed with safe reassignment, and unused categories can be deleted", async ({
  page,
}) => {
  const { records } = await setup(page);
  await page.goto("/webots/org-structure/");
  await connect(page);
  await page.getByRole("button", { name: "Add category", exact: true }).click();
  await page
    .getByLabel("Remove category New category", { exact: true })
    .click();
  await expect(page.getByLabel("Replacement category")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Remove category", exact: true })
    .click();
  await page.getByLabel("Remove category Projects", { exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Remove category", exact: true }),
  ).toBeDisabled();
  await page.getByLabel("Replacement category").selectOption("outreach");
  await page
    .getByRole("button", { name: "Remove category", exact: true })
    .click();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Saved to GitHub");
  expect(records.webots.teams.map((t) => t.id)).toEqual([
    "leadership",
    "outreach",
  ]);
  expect(
    [...records.webots.people, ...records.webots.subteams].some(
      (n) => n.teamId === "projects",
    ),
  ).toBe(false);
  expect(records.webots.subteams).toHaveLength(2);
});

test("subteam bubbles have names and several leaders, with no assignable roles or people", async ({
  page,
}) => {
  const { records } = await setup(page);
  await page.goto("/webots/org-structure/");
  await connect(page);
  await choose(page, "shared");
  await expect(page.getByLabel("Subteam name", { exact: true })).toHaveValue(
    "Shared team members",
  );
  await expect(page.getByLabel("Role title", { exact: true })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Add person", exact: true }),
  ).toHaveCount(0);
  await page
    .getByLabel("Subteam name", { exact: true })
    .fill("Shared builders");
  await page.locator('.parent-options input[data-parent-id="advisor"]').check();
  await expect(page.locator('path[data-target="shared"]')).toHaveCount(3);
  await expect(page.locator('[data-subteam-id="shared"]')).toHaveCount(1);
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Saved to GitHub");
  expect(records.webots.subteams[0].parentIds).toEqual([
    "programs",
    "outreach",
    "advisor",
  ]);
  await page
    .getByRole("button", { name: "Remove subteam", exact: true })
    .click();
  await expect(page.locator('[data-subteam-id="shared"]')).toHaveCount(0);
  await page.getByLabel("Undo", { exact: true }).click();
  await expect(
    page.getByLabel("Select role or subteam").locator('option[value="shared"]'),
  ).toHaveCount(1);
});

for (const club of ["webots", "chrc"] as Club[])
  test(
    club +
      " supports reorganizing roles, adding categories and shared subteams, and publishing",
    async ({ page }) => {
      const { records, writes } = await setup(page);
      const other = club === "webots" ? "chrc" : "webots";
      const otherBefore = structuredClone(records[other]);
      await page.goto("/" + club + "/org-structure/");
      await connect(page);
      await page.getByLabel("Role title", { exact: true }).fill("Joint chairs");
      await choose(page, "programs");
      await page
        .getByRole("button", { name: "Remove role", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Add report", exact: true })
        .click();
      await page
        .getByLabel("Role title", { exact: true })
        .fill("Systems integration");
      await page
        .getByLabel("Reports to", { exact: true })
        .selectOption("outreach");
      await page
        .getByRole("button", { name: "Add category", exact: true })
        .click();
      await page
        .getByLabel("New category name", { exact: true })
        .fill("Future program");
      await page
        .getByLabel("Category", { exact: true })
        .selectOption({ label: "Future program" });
      await page
        .getByRole("button", { name: "Add subteam", exact: true })
        .click();
      await page
        .getByLabel("Subteam name", { exact: true })
        .fill("Future members");
      await page
        .locator('.parent-options input[data-parent-id="outreach"]')
        .check();
      await page.getByRole("button", { name: "Publish", exact: true }).click();
      await expect(page.getByRole("status")).toContainText("Saved to GitHub");
      expect(writes).toHaveLength(1);
      expect(writes[0].club).toBe(club);
      expect(records[other]).toEqual(otherBefore);
      validateChart(records[club]);
      expect(
        records[club].people.find((p) => p.id === "build")?.managerId,
      ).toBe("root");
      expect(
        records[club].people.find((p) => p.role === "Systems integration")
          ?.managerId,
      ).toBe("outreach");
      await page.reload();
      await page.getByLabel("Expand all branches").click();
      await expect(
        page.getByRole("heading", { name: "Systems integration", exact: true }),
      ).toBeVisible();
      await expect(
        page.locator(".subteam-bubble").filter({ hasText: "Future members" }),
      ).toHaveCount(1);
    },
  );

test("read-only users cannot connect to the real publishing editor", async ({
  page,
}) => {
  const { writes } = await setup(page, false);
  await page.goto("/webots/org-structure/?edit=1");
  await page.getByRole("button", { name: "Edit chart", exact: true }).click();
  await page.getByLabel("GitHub token").fill("example-test-token");
  await page.getByRole("button", { name: "Connect editor" }).click();
  await expect(page.getByRole("alert")).toContainText("needs Write");
  await expect(page.getByRole("complementary")).toHaveCount(0);
  expect(writes).toHaveLength(0);
});
test("a stale publish preserves the complete draft", async ({ page }) => {
  await setup(page);
  await page.goto("/webots/org-structure/");
  await connect(page);
  await person(page).getByLabel("Person's name").fill("Draft name");
  await page.route("**/contents/webots/org-structure/chart.json", (r) =>
    r.fulfill({ status: 409, json: { message: "Conflict" } }),
  );
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("chart changed");
  await expect(person(page).getByLabel("Person's name")).toHaveValue(
    "Draft name",
  );
  expect(
    await page.evaluate(() =>
      localStorage.getItem("club-resources:webots:draft-v1"),
    ),
  ).toContain("Draft name");
});
test("unfinished drafts survive reconnect and stay blocked from publishing", async ({
  page,
}) => {
  const { writes } = await setup(page);
  page.on("dialog", (d) => d.accept());
  await page.goto("/webots/org-structure/");
  await connect(page);
  await page.getByLabel("Role title", { exact: true }).fill("");
  await person(page).getByLabel("Email", { exact: true }).fill("unfinished@");
  await page.reload();
  await connect(page);
  await page
    .getByRole("button", { name: "Restore draft", exact: true })
    .click();
  await expect(page.getByLabel("Role title", { exact: true })).toHaveValue("");
  await expect(person(page).getByLabel("Email", { exact: true })).toHaveValue(
    "unfinished@",
  );
  await expect(
    page.getByRole("button", { name: "Publish", exact: true }),
  ).toBeDisabled();
  expect(writes).toHaveLength(0);
});
test("preview editing, saving and resetting never contacts GitHub", async ({
  page,
}) => {
  const { apiCalls, writes } = await setup(page);
  await page.goto("/webots/org-structure/?preview=1");
  await page.getByRole("button", { name: "Edit chart", exact: true }).click();
  await expect(page.getByLabel("GitHub token")).toHaveCount(0);
  await person(page).getByLabel("Person's name").fill("Preview Example");
  await page.getByRole("button", { name: "Save preview", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Nothing was published");
  await page.reload();
  await expect(page.locator('[data-role-id="root"]')).toContainText(
    "Preview Example",
  );
  await page
    .getByRole("button", { name: "Reset preview", exact: true })
    .click();
  await expect(page.locator('[data-role-id="root"]')).toContainText(
    "Alex Example",
  );
  expect(apiCalls).toHaveLength(0);
  expect(writes).toHaveLength(0);
});
test("reporting lines arrange roles without manual ranks or seniority controls", async ({
  page,
}) => {
  const { records } = await setup(page);
  records.webots.people = [records.webots.people[0], records.webots.people[5]];
  records.webots.subteams = [];
  await page.goto("/webots/org-structure/");
  await connect(page);
  await expect(page.getByLabel("Level", { exact: true })).toHaveCount(0);
  await expect(
    page.getByRole("checkbox", { name: /senior|executive/i }),
  ).toHaveCount(0);
  await expect(
    page.getByText("Our people, connected.", { exact: true }),
  ).toHaveCount(0);
  for (let i = 0; i < 5; i++) {
    await page.getByRole("button", { name: "Add report", exact: true }).click();
    await page
      .getByLabel("Role title", { exact: true })
      .fill("Nested role " + i);
  }
  await expect(
    page.getByRole("button", { name: "Add report", exact: true }),
  ).toBeEnabled();
  await choose(page, "root");
  await expect(
    page.getByLabel("Reports to", { exact: true }).locator("option"),
  ).toHaveCount(2);
  await page.getByLabel("Reports to", { exact: true }).selectOption("advisor");
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Saved to GitHub");
  expect(records.webots.people.find((r) => r.id === "root")?.managerId).toBe(
    "advisor",
  );
  expect(
    records.webots.people.every(
      (r) => !("level" in r) && !("seniorLeadership" in r),
    ),
  ).toBe(true);
});
test("the editor enforces the role limit and keeps at least one category", async ({
  page,
}) => {
  const { records } = await setup(page);
  records.webots.teams = [records.webots.teams[0]];
  records.webots.subteams = [];
  records.webots.people = [
    records.webots.people[0],
    ...Array.from({ length: MAX_ROLES - 1 }, (_, i) =>
      createRole({
        id: "report-" + i,
        managerId: "root",
        teamId: "leadership",
      }),
    ),
  ];
  await page.goto("/webots/org-structure/");
  await connect(page);
  await expect(
    page.getByRole("button", { name: "Add report", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByLabel("Remove category Club", { exact: true }),
  ).toBeDisabled();
});
test("unsafe HTML stays text and public fallback works during a GitHub outage", async ({
  page,
}) => {
  const { records } = await setup(page);
  records.webots.people[0].role =
    '<img src=x onerror="window.chartInjected=true">';
  await page.route("https://api.github.com/**", (r) =>
    r.fulfill({ status: 403, json: {} }),
  );
  await page.goto("/webots/org-structure/");
  await expect(page.getByRole("status")).toContainText("Published copy loaded");
  await expect(
    page.getByRole("heading", {
      name: records.webots.people[0].role,
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.locator(".person-card img")).toHaveCount(0);
  expect(
    await page.evaluate(() => (window as any).chartInjected),
  ).toBeUndefined();
});
for (const club of ["webots", "chrc"] as const)
  test(
    club + " opens fully expanded and fits every role and subteam on screen",
    async ({ page }) => {
      const { records } = await setup(page);
      const chart = records[club];
      for (let index = 0; index < 12; index++) {
        chart.people.push(
          createRole({
            id: "wide-branch-" + index,
            role: "Example branch " + index,
            managerId: "root",
          }),
        );
      }
      validateChart(chart);
      const expectWholeChart = async () => {
        await expect(page.locator(".person-card")).toHaveCount(
          chart.people.length,
        );
        await expect(page.locator(".subteam-bubble")).toHaveCount(
          chart.subteams.length,
        );
        await expect
          .poll(() =>
            page.locator(".chart-scroll").evaluate((frame) => {
              const bounds = frame.getBoundingClientRect();
              return Array.from(
                frame.querySelectorAll(".person-card, .subteam-bubble"),
              ).every((node) => {
                const rect = node.getBoundingClientRect();
                return (
                  rect.width > 0 &&
                  rect.height > 0 &&
                  rect.left >= bounds.left - 1 &&
                  rect.top >= bounds.top - 1 &&
                  rect.right <= bounds.right + 1 &&
                  rect.bottom <= bounds.bottom + 1
                );
              });
            }),
          )
          .toBe(true);
      };
      for (const viewport of [
        { width: 1440, height: 960 },
        { width: 1440, height: 500 },
        { width: 390, height: 844 },
      ]) {
        await page.setViewportSize(viewport);
        await page.goto("/" + club + "/org-structure/");
        await expectWholeChart();
        if (viewport.width >= 600) {
          await page.getByLabel("Collapse branches").click();
          await expect
            .poll(() => page.locator(".person-card").count())
            .toBeLessThan(chart.people.length);
        }
        await page.getByLabel("Zoom in", { exact: true }).click();
        await page.reload();
        await expectWholeChart();
      }
    },
  );

for (const club of ["webots", "chrc"])
  test(club + " stays usable on mobile and in embeds", async ({ page }) => {
    await setup(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/" + club + "/org-structure/");
    await expect(page.locator(".person-card").first()).toBeInViewport({
      ratio: 0.95,
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    await page.screenshot({ path: "test-results/" + club + "-mobile.png" });
    await page.goto("/" + club + "/org-structure/?embed=1");
    await expect(page.locator(".person-card").first()).toBeInViewport({
      ratio: 0.95,
    });
    await expect(page.getByRole("banner")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Edit chart", exact: true }),
    ).toHaveCount(0);
  });

test("all role cards stay the same size and overflowing people remain accessible", async ({
  page,
}) => {
  const { records } = await setup(page);
  records.webots.people[0].assignees = [
    createAssignee({
      id: "long-1",
      name: "W".repeat(70),
      email: "one@example.org",
      discordId: "123456789012345678",
    }),
    createAssignee({
      id: "long-2",
      name: "An exceptionally long example name for testing multiple occupants",
      email: "two@example.org",
    }),
    createAssignee({
      id: "long-3",
      name: "Renée 李",
      discordUsername: "renee.example",
    }),
  ];
  records.webots.people[1].assignees = [
    createAssignee({ id: "two-1", name: "First Example" }),
    createAssignee({ id: "two-2", name: "Second Example" }),
  ];
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/webots/org-structure/");
  await page.getByLabel("Expand all branches").click();
  const dimensions = await page.locator(".person-card").evaluateAll((cards) =>
    cards.map((card) => ({
      width: card.getBoundingClientRect().width,
      height: card.getBoundingClientRect().height,
    })),
  );
  expect(new Set(dimensions.map((d) => Math.round(d.width))).size).toBe(1);
  expect(new Set(dimensions.map((d) => Math.round(d.height))).size).toBe(1);
  await expect(page.locator(".level-pill")).toHaveCount(0);
  const card = page.locator('[data-role-id="root"]');
  const list = card.locator(".role-assignees");
  await expect
    .poll(() => list.evaluate((e) => e.scrollHeight > e.clientHeight))
    .toBe(true);
  const transform = await page
    .locator(".org-svg > g")
    .getAttribute("transform");
  await list.hover();
  await page.mouse.wheel(0, 1500);
  await expect.poll(() => list.evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
  expect(await page.locator(".org-svg > g").getAttribute("transform")).toBe(
    transform,
  );
  await list.focus();
  await list.press("End");
  await expect(
    page.getByLabel("Copy Discord username for Renée 李"),
  ).toBeInViewport();
  await expect(card.locator('a[href="mailto:one%40example.org"]')).toHaveCount(
    1,
  );
  const sizes = await card.evaluate((e) => ({
    name: parseFloat(
      getComputedStyle(e.querySelector(".assignee-name")!).fontSize,
    ),
    role: parseFloat(
      getComputedStyle(e.querySelector(".role-title")!).fontSize,
    ),
  }));
  expect(sizes.name).toBeGreaterThan(sizes.role);
});

test("saved preview edits survive removal of obsolete rank fields", async ({
  page,
}) => {
  const { records, apiCalls } = await setup(page);
  const oldSource = {
    ...records.webots,
    people: records.webots.people.map((r) => ({
      ...r,
      level: "old-rank",
      seniorLeadership: true,
    })),
  };
  const saved = structuredClone(oldSource);
  saved.people[0].assignees[0].name = "Saved Preview Person";
  await page.addInitScript(
    ({ source, data }) =>
      localStorage.setItem(
        "club-resources:webots:preview-v2",
        JSON.stringify({ source, data }),
      ),
    { source: JSON.stringify(oldSource), data: saved },
  );
  await page.goto("/webots/org-structure/?preview=1");
  await expect(page.locator('[data-role-id="root"]')).toContainText(
    "Saved Preview Person",
  );
  expect(apiCalls).toHaveLength(0);
});
