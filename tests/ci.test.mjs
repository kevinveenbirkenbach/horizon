import {test} from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join, resolve} from "node:path";

const WORKFLOW = readFileSync(".github/workflows/ci.yml", "utf8");
const TEST_FOLDERS = ["tests/proxy", ".github/automerge", "tests"];
const RESULTS = ["success", "failure", "cancelled", "skipped"];

const script = (step) => WORKFLOW.split(`- name: ${step}\n`)[1].split("\n\n")[0].split("run: |\n")[1];

const exitCode = (step, cwd, env) =>
  spawnSync("bash", ["-e", "-c", script(step)], {cwd, env: {PATH: process.env.PATH, ...env}}).status;

for (const step of ["Run the unit tests", "Prove the proxy against a fake map service"]) {
  test(`the step "${step}" fails when there is no test file`, (t) => {
    const folder = mkdtempSync(join(tmpdir(), "horizon-ci-"));
    t.after(() => rmSync(folder, {recursive: true}));
    symlinkSync(resolve("tools"), join(folder, "tools"));
    TEST_FOLDERS.forEach((name) => mkdirSync(join(folder, name), {recursive: true}));
    assert.notEqual(exitCode(step, folder, {}), 0);
    TEST_FOLDERS.forEach((name) => writeFileSync(join(folder, name, "one.test.mjs"), 'import "node:test";\n'));
    assert.equal(exitCode(step, folder, {}), 0);
  });
}

test("the check test is green only when the unit tests and the proof of the proxy succeeded", () => {
  const pairs = RESULTS.flatMap((UNIT) => RESULTS.map((PROXY) => ({UNIT, PROXY})));
  const green = pairs.filter((results) => exitCode("Require both jobs", ".", results) === 0);
  assert.deepEqual(green, [{UNIT: "success", PROXY: "success"}]);
});
