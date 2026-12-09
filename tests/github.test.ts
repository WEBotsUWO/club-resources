import test from "node:test";
import assert from "node:assert/strict";
import {
  connectEditor,
  loadSnapshot,
  decodeContent,
  encodeContent,
  publishChart,
} from "../src/github";
import { chartPath, type Club } from "../src/model";
import { createChartFixture } from "./fixtures/chart";

test("GitHub content encoding preserves international names", () => {
  assert.equal(decodeContent(encodeContent("Renée 李")), "Renée 李");
});

for (const club of ["webots", "chrc"] as Club[]) {
  test(`${club} publishes a validated chart with the expected SHA and credentials`, async (t) => {
    const data = createChartFixture();
    t.mock.method(
      globalThis,
      "fetch",
      async (url: string, options: RequestInit) => {
        assert.equal(
          url,
          `https://api.github.com/repos/WEBotsUWO/club-resources/contents/${chartPath(club)}`,
        );
        assert.equal(options.method, "PUT");
        assert.equal(
          (options.headers as Record<string, string>).Authorization,
          "Bearer example-test-token",
        );
        const body = JSON.parse(options.body as string);
        assert.equal(body.sha, "expected-sha");
        assert.equal(body.branch, "main");
        assert.deepEqual(JSON.parse(decodeContent(body.content)), data);
        assert(!JSON.stringify(body).includes("example-test-token"));
        return Response.json({ content: { sha: "new-sha" } });
      },
    );
    assert.equal(
      await publishChart(club, data, "expected-sha", "example-test-token"),
      "new-sha",
    );
  });
}

test("invalid charts and missing editor credentials never make a publish request", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("Unexpected network request");
  });
  const data = createChartFixture();
  data.people[1].managerId = "missing";
  await assert.rejects(
    publishChart("webots", data, "sha", "token"),
    /existing role/,
  );
  data.people[1].managerId = "programs";
  await assert.rejects(publishChart("webots", data, "sha", "token"), /cycle/);
  for (const [sha, token] of [
    ["", "token"],
    ["sha", ""],
  ]) {
    await assert.rejects(
      publishChart("webots", createChartFixture(), sha, token),
      /Connect an editor/,
    );
  }
  assert.equal(fetch.mock.callCount(), 0);
});

for (const status of [409, 422, 401, 403, 404, 500]) {
  test(`publishing reports GitHub ${status} without changing the draft`, async (t) => {
    t.mock.method(
      globalThis,
      "fetch",
      async () => new Response("Rejected", { status }),
    );
    const data = createChartFixture();
    const before = structuredClone(data);
    await assert.rejects(
      publishChart("chrc", data, "old-sha", "token"),
      status === 409 || status === 422
        ? /chart changed/
        : status < 500
          ? /denied access/
          : /draft has not been discarded/,
    );
    assert.deepEqual(data, before);
  });
}

test("a publish response must confirm the new file SHA", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ content: { sha: 123 } }),
  );
  await assert.rejects(
    publishChart("chrc", createChartFixture(), "sha", "token"),
    /did not confirm/,
  );
});

test("public snapshots are validated and do not send editor credentials", async (t) => {
  const data = createChartFixture();
  t.mock.method(
    globalThis,
    "fetch",
    async (url: string, options: RequestInit) => {
      assert(
        url.endsWith("/contents/webots/org-structure/chart.json?ref=main"),
      );
      assert.equal(
        (options.headers as Record<string, string>).Authorization,
        undefined,
      );
      return Response.json({
        encoding: "base64",
        sha: "snapshot-sha",
        content: encodeContent(JSON.stringify(data)),
      });
    },
  );
  assert.deepEqual(await loadSnapshot("webots"), { data, sha: "snapshot-sha" });
  data.people[1].managerId = "missing";
  await assert.rejects(loadSnapshot("webots"), /existing role/);
});

test("unsupported GitHub snapshot responses are rejected", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ encoding: "utf8", content: "{}" }),
  );
  await assert.rejects(loadSnapshot("webots"), /unsupported chart file/);
});

test("accounts without repository write permission cannot enter editor mode", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async (url: string) =>
    Response.json(
      url.endsWith("/user")
        ? { login: "reader" }
        : { permissions: { push: false } },
    ),
  );
  await assert.rejects(connectEditor("webots", "token"), /needs Write/);
  assert.equal(fetch.mock.callCount(), 2);
});

test("authorized editors load the selected club with their own token", async (t) => {
  const data = createChartFixture();
  t.mock.method(
    globalThis,
    "fetch",
    async (url: string, options: RequestInit) => {
      assert.equal(
        (options.headers as Record<string, string>).Authorization,
        "Bearer token",
      );
      return Response.json(
        url.endsWith("/user")
          ? { login: "editor" }
          : url.includes("/contents/chrc/")
            ? {
                encoding: "base64",
                sha: "sha",
                content: encodeContent(JSON.stringify(data)),
              }
            : { permissions: { push: true } },
      );
    },
  );
  assert.deepEqual(await connectEditor("chrc", "token"), {
    session: { token: "token", login: "editor" },
    snapshot: { data, sha: "sha" },
  });
});

test("legacy GitHub snapshots migrate without dropping their person or contact details", async (t) => {
  const { createLegacyFixture } = await import("./fixtures/chart");
  const legacy = createLegacyFixture();
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      encoding: "base64",
      sha: "legacy-sha",
      content: encodeContent(JSON.stringify(legacy)),
    }),
  );
  const snapshot = await loadSnapshot("webots");
  assert.equal(snapshot.sha, "legacy-sha");
  assert.equal(snapshot.data.version, 2);
  assert.equal(
    snapshot.data.people[0].assignees[0].email,
    legacy.people[0].email,
  );
});
