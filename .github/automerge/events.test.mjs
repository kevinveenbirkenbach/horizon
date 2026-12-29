import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {evaluate, fill, runs} from "./expression.mjs";

const WORKFLOW = readFileSync(new URL("../workflows/automerge.yml", import.meta.url), "utf8");
const [HEAD, ...STEPS] = WORKFLOW.split(/^ {6}- /m);
const [, TYPES] = HEAD.match(/^ {2}pull_request_target:\n {4}types: \[(.*)\]$/m);
const [, JOBS] = WORKFLOW.split(/^jobs:$/m);
const SETUP = ["actions/checkout", "actions/create-github-app-token"];
const APPROVE = [...SETUP, "owner-label.sh", "approve.sh", "recheck.sh"];
const WITHDRAW = [...SETUP, "revoke.sh"];
const NOTHING = [];
const LABEL = {name: "operator-approved"};
const OTHER = {name: "bug"};
const USUAL = {repository: "owner/repo", base: "main", labels: [LABEL], draft: false, merged: false};

const field = (block, key) => block.match(new RegExp(`^ *${key}: (.*)$`, "m"))?.[1];
const condition = (block) => {
  const written = field(block, "if");
  return written === undefined ? "success()" : written.match(/^\$\{\{ (.*) \}\}$/)[1];
};
const work = (step) => {
  const [, action, script] = step.match(/^(?: {8})?(?:uses: ([^@\s]+)@.*|run: bash \.github\/automerge\/(\S+))$/m);
  return action === undefined ? script : action;
};

const event = (action, changes, more) => {
  const pull = {...USUAL, ...changes};
  return {
    repository: "owner/repo",
    event: {
      action,
      pull_request: {head: {repo: {full_name: pull.repository}}, base: {ref: pull.base}, labels: pull.labels, draft: pull.draft, merged: pull.merged},
      repository: {default_branch: "main"},
      sender: {login: "octo-owner"},
      ...more,
    },
  };
};
const running = (github, broken, end) => {
  const done = [];
  let status = "success";
  if (TYPES.split(", ").includes(github.event.action) && runs(condition(HEAD), {github}, status)) {
    for (const step of STEPS) {
      if (runs(condition(step), {github}, status)) {
        done.push(step);
        status = work(step) === broken ? end : status;
      }
    }
  }
  return done;
};
const works = (...run) => running(...run).map(work);
const titles = (github) => running(github).filter((step) => field(step, "TITLE")).map((step) => fill(field(step, "TITLE"), {github}, "success"));

const CASES = {
  "the label on a pull request against the default branch asks for the approval": [event("labeled", {}, {label: LABEL}), APPROVE],
  "the label on a pull request against another branch does nothing": [event("labeled", {base: "release"}, {label: LABEL}), NOTHING],
  "the label on a draft ends after the setup and approves nothing": [event("labeled", {draft: true}, {label: LABEL}), SETUP],
  "another label does nothing": [event("labeled", {}, {label: OTHER}), NOTHING],
  "taking the label off withdraws the approval": [event("unlabeled", {labels: []}, {label: LABEL}), WITHDRAW],
  "taking the label off withdraws it against another branch too": [event("unlabeled", {labels: [], base: "release"}, {label: LABEL}), WITHDRAW],
  "taking another label off does nothing": [event("unlabeled", {}, {label: OTHER}), NOTHING],
  "a base moved away from the default branch withdraws the approval": [event("edited", {base: "release"}, {changes: {base: {ref: {from: "main"}}}}), WITHDRAW],
  "a base moved back to the default branch withdraws it too": [event("edited", {}, {changes: {base: {ref: {from: "release"}}}}), WITHDRAW],
  "a new title does nothing": [event("edited", {}, {changes: {title: {from: "Old"}}}), NOTHING],
  "a push to a labelled pull request withdraws the approval": [event("synchronize", {}, {}), WITHDRAW],
  "a push to one without the label does nothing": [event("synchronize", {labels: [OTHER]}, {}), NOTHING],
  "closing a labelled pull request without a merge withdraws the approval": [event("closed", {}, {}), WITHDRAW],
  "a merge does nothing": [event("closed", {merged: true}, {}), NOTHING],
  "closing one without the label does nothing": [event("closed", {labels: []}, {}), NOTHING],
};
const [[LABELLED]] = Object.values(CASES);

test("auto-merge: one job holds every step, and each step runs one action or one script, a script only under a condition", () => {
  assert.equal(JOBS.match(/^ {2}[^\s#]/gm).length, 1);
  assert.equal(WORKFLOW.match(/\b(?:run|uses):/g).length, STEPS.length);
  assert.ok(STEPS.every((step) => work(step).includes("/") || field(step, "if")));
});

for (const [name, [github, expected]] of Object.entries(CASES)) {
  test(`auto-merge: ${name}`, () => {
    assert.deepEqual(works(github), expected);
  });
}

test("auto-merge: no event of a fork runs a step", () => {
  for (const [name, [{event: sent}]] of Object.entries(CASES)) {
    assert.deepEqual(works({repository: "owner/another", event: sent}), NOTHING, name);
  }
});

test("auto-merge: a refused label approves nothing, and what stands is checked again after every failure", () => {
  assert.deepEqual(works(LABELLED, "owner-label.sh", "failure"), [...SETUP, "owner-label.sh", "recheck.sh"]);
  assert.deepEqual(works(LABELLED, "approve.sh", "failure"), APPROVE);
  assert.deepEqual(works(LABELLED, "approve.sh", "cancelled"), [...SETUP, "owner-label.sh", "approve.sh"]);
});

test("auto-merge: every title says what happened and who did it", () => {
  const reasons = new Map();
  for (const [name, [github, expected]] of Object.entries(CASES)) {
    const {action, changes, sender} = github.event;
    const shown = titles(github);
    assert.equal(shown.length > 0, expected.length > SETUP.length, name);
    for (const title of shown) {
      assert.ok(title.includes(`@${sender.login}`) && title.includes(changes?.base?.ref.from ?? ""), `${name}: ${title}`);
    }
    if (expected === WITHDRAW) {
      reasons.set(action, shown[0].replace(changes?.base?.ref.from ?? "", ""));
    }
  }
  assert.equal(new Set(reasons.values()).size, reasons.size);
});

test("an expression follows the rules of GitHub this workflow uses", () => {
  const context = {github: {none: null, name: "Main", yes: true, count: 5, labels: [{name: "one"}, {name: "Two"}, {id: 3}]}};
  for (const [text, value] of Object.entries({
    "github.name == 'main'": true,
    "github.missing.deeper == ''": true,
    "github.name != '' && !github.none": true,
    "github.yes == true && github.count == 5 && github.none == null": true,
    "github.labels == null": false,
    "contains(github.labels.*.name, 'two')": true,
    "contains(github.labels.*.name, null)": false,
    "contains(github.labels.name, 'one')": false,
    "contains(github.none.*.name, 'two')": false,
    "contains(github.name, null)": true,
    "github.none || 'other'": "other",
    "github.name == 'x' || github.name == 'main' && github.none": null,
    "(github.name == 'main' || github.name == 'x') && !cancelled()": true,
    "success() && !failure() && always()": true,
    "format('{1} it''s {{{0}}}', 'a', 'b')": "b it's {a}",
  })) {
    assert.equal(evaluate(text, context, "success"), value, text);
  }
  for (const text of ["github.name ==", "(github.name", "github.name github.none", "github.name | 'x'"]) {
    assert.throws(() => evaluate(text, context, "success"), SyntaxError, text);
  }
  assert.throws(() => evaluate("gihub.name != 'x'", context, "success"), ReferenceError);
  assert.throws(() => evaluate("format('{7}', 'a')", context, "success"), RangeError);
  assert.equal(runs("github.yes", context, "failure"), false);
  assert.equal(runs("github.yes && !cancelled()", context, "failure"), true);
});
