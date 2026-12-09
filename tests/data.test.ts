import test from "node:test";
import { readFileSync } from "node:fs";
import { validateChart } from "../src/model";

// The only tests that read the real charts. Organizational content is editable data.
for (const club of ["webots", "chrc"]) {
  test(`${club} published data satisfies the shared chart schema and reporting rules`, () => {
    validateChart(
      JSON.parse(
        readFileSync(
          new URL(`../${club}/org-structure/chart.json`, import.meta.url),
          "utf8",
        ),
      ),
    );
  });
}
