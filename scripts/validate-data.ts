import { readFileSync } from "node:fs";
import { chartPath, validateChart, type Club } from "../src/model";

for (const club of ["webots", "chrc"] as Club[]) {
  const path = chartPath(club);
  try {
    validateChart(
      JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8")),
    );
    console.log(`Valid chart: ${path}`);
  } catch (cause) {
    throw new Error(`${path}: ${(cause as Error).message}`);
  }
}
