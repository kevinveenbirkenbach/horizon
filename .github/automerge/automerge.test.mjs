import {test} from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {delimiter, join} from "node:path";

const SCRIPTS = import.meta.dirname;
const LABEL = "operator-approved";
const PULL_URL = "https://github.com/owner/repo/pull/7";
const [FIRST, SECOND, HEAD, LATER] = ["a", "b", "c", "d"].map((letter) => letter.repeat(40));

const labelEvent = (event, login) => ({event, actor: {login}, label: {name: LABEL}});
const takenOff = [[labelEvent("labeled", "octo-owner"), labelEvent("unlabeled", "octo-owner")]];
const signedBy = (login) => ({commit: {verification: {verified: true}}, author: {login: "octo-owner"}, committer: login && {login}});
const broken = (match, pages) => ({match, pages, exit: 1});

const approvedPull = () => ({
  owners: "* @octo-owner",
  sender: "octo-owner",
  attempt: "1",
  base: "main",
  events: [[labelEvent("labeled", "octo-owner")]],
  live: {state: "open", head: {sha: HEAD}, base: {ref: "main"}, labels: [{name: LABEL}]},
  commits: [[{sha: FIRST}], [{sha: SECOND}, {sha: HEAD}]],
  head: signedBy("octo-owner"),
  view: {state: "OPEN", autoMergeRequest: {mergeMethod: "MERGE"}},
  failures: [],
});

const answers = ({failures, events, commits, head, live, view}) => [
  ...failures,
  {match: "/issues/7/events", pages: events, exit: 0},
  {match: "/pulls/7/commits", pages: commits, exit: 0},
  {match: `/commits/${HEAD} `, pages: [head], exit: 0},
  {match: "/pulls/7 ", pages: [live], exit: 0},
  {match: `pr view ${PULL_URL} `, pages: [view], exit: 0},
  {match: "/check-runs", pages: [], exit: 0},
  {match: "pr merge", pages: [], exit: 0},
];

const payload = ({sender, base, before}) => ({
  before,
  pull_request: {number: 7, html_url: PULL_URL, head: {sha: HEAD}, base: {ref: base}},
  sender: {login: sender},
  repository: {default_branch: "main"},
});

const verdict = (args) => {
  for (const field of ["status=completed", "output[title]=title", "output[summary]="]) {
    assert.ok(args.some((argument) => argument.startsWith(field)), field);
  }
  return ["name", "conclusion", "head_sha"]
    .map((field) => args.find((argument) => argument.startsWith(`${field}=`)).slice(field.length + 1))
    .join(" ");
};

const merge = (args) => {
  assert.equal(args.at(-1), PULL_URL);
  if (args.includes("--disable-auto")) {
    return "disarmed";
  }
  assert.ok(args.includes("--merge"), "gh asks for the merge method when a call names none");
  return `${args.includes("--auto") ? "armed" : "merged"} ${args[args.indexOf("--match-head-commit") + 1]}`;
};

const run = (script, scenario) => {
  const root = mkdtempSync(join(tmpdir(), "automerge-"));
  const file = (name, text) => {
    writeFileSync(join(root, name), text);
    return join(root, name);
  };
  mkdirSync(join(root, ".github"));
  symlinkSync(SCRIPTS, join(root, ".github", "automerge"));
  file(".github/CODEOWNERS", `${scenario.owners}\n`);
  const log = file("calls", "");
  const {status, stderr} = spawnSync("bash", [`.github/automerge/${script}`], {
    cwd: root,
    encoding: "utf8",
    env: {
      PATH: [join(SCRIPTS, "stand-in"), process.env.PATH].join(delimiter),
      GH_TOKEN: "token",
      GITHUB_EVENT_PATH: file("event.json", JSON.stringify(payload(scenario))),
      GITHUB_REPOSITORY: "owner/repo",
      GITHUB_RUN_ATTEMPT: scenario.attempt,
      TITLE: "title",
      GH_ANSWERS: file("answers.json", JSON.stringify(answers(scenario))),
      GH_CALLS: log,
    },
  });
  const calls = readFileSync(log, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
  rmSync(root, {recursive: true});
  assert.ok(!stderr.includes("no answer for"), stderr);
  return {
    status,
    verdicts: new Set(calls.filter((args) => args.includes("repos/owner/repo/check-runs")).map(verdict)),
    merges: calls.filter(([command, action]) => `${command} ${action}` === "pr merge").map(merge),
  };
};

const accepts = (changes) => run("owner-label.sh", {...approvedPull(), ...changes}).status === 0;
const failed = (...commits) => new Set(commits.map((commit) => `merge-approved failure ${commit}`));
const untouched = {status: 0, verdicts: new Set(), merges: []};

test("a code owner's label on an open pull request counts", () => {
  assert.ok(accepts({}));
});

test("a label from somebody who is no code owner, or only sounds like one, does not count", () => {
  for (const sender of ["somebody", "octo", "owner", "octo-owner2", "not-octo-owner"]) {
    assert.ok(!accepts({sender, events: [[labelEvent("labeled", sender)]], head: signedBy(sender)}), sender);
  }
});

test("only the last line for the whole repository names its code owners", () => {
  const owners = "* @former-owner\n* @octo-owner @second-owner\n/docs/ @writer";
  const by = (sender) => accepts({owners, sender, events: [[labelEvent("labeled", sender)]], head: signedBy(sender)});
  assert.deepEqual(["octo-owner", "second-owner", "former-owner", "writer"].map(by), [true, true, false, false]);
});

test("a label taken off, or set again by somebody else, does not count", () => {
  const set = labelEvent("labeled", "octo-owner");
  const off = labelEvent("unlabeled", "octo-owner");
  const other = labelEvent("labeled", "somebody");
  assert.ok(!accepts({events: [[set, off]]}));
  assert.ok(!accepts({events: [[set, off, other]]}));
  assert.ok(!accepts({events: [[set], [off]]}));
  assert.ok(accepts({events: [[other, off], [set]]}));
});

test("other labels and events after the approval change nothing", () => {
  const set = labelEvent("labeled", "octo-owner");
  const bug = {event: "unlabeled", actor: {login: "somebody"}, label: {name: "bug"}};
  assert.ok(accepts({events: [[set, bug, {event: "referenced", actor: {login: "somebody"}}]]}));
});

test("a pull request that moved on after the label is refused", () => {
  const {live} = approvedPull();
  const moved = {
    closed: {state: "closed"},
    pushed: {head: {sha: LATER}},
    retargeted: {base: {ref: "feature/below"}},
    unlabelled: {labels: [{name: "bug"}]},
  };
  for (const [name, change] of Object.entries(moved)) {
    assert.ok(!accepts({live: {...live, ...change}}), name);
  }
  assert.ok(!accepts({base: "feature/below", live: {...live, ...moved.retargeted}}), "labelled on another branch");
});

test("a label on a commit that the one who set it did not sign does not count, whoever is its author", () => {
  const heads = {
    "signed by an agent": signedBy("claude"),
    "made on GitHub": signedBy("web-flow"),
    "signed by another code owner": signedBy("second-owner"),
    "signed by a key GitHub does not know": {...signedBy("octo-owner"), commit: {verification: {verified: false}}},
    "of an unknown committer": signedBy(null),
  };
  for (const [name, head] of Object.entries(heads)) {
    assert.ok(!accepts({owners: "* @octo-owner @second-owner", head}), name);
  }
});

test("a repeated run approves nothing, whatever the label says", () => {
  assert.ok(!accepts({attempt: "2"}));
});

test("a question GitHub leaves unanswered, or answers halfway, refuses the label", () => {
  const {events, head, live} = approvedPull();
  const questions = {"/issues/7/events": events, "/pulls/7 ": [live], [`/commits/${HEAD} `]: [head]};
  for (const [match, pages] of Object.entries(questions)) {
    assert.ok(!accepts({failures: [broken(match, pages)]}), `${match} fails after its answer`);
    assert.ok(!accepts({failures: [{match, pages: [], exit: 0}]}), `${match} answers nothing`);
  }
});

test("the approval names exactly the labelled commit and arms the merge for it alone", () => {
  assert.deepEqual(run("approve.sh", approvedPull()), {
    status: 0,
    verdicts: new Set([`merge-approved success ${HEAD}`]),
    merges: [`armed ${HEAD}`],
  });
});

test("a pull request with nothing left to wait for merges at once, at the labelled commit", () => {
  const {status, merges} = run("approve.sh", {...approvedPull(), failures: [broken("--auto", [])]});
  assert.deepEqual({status, merges}, {status: 0, merges: [`armed ${HEAD}`, `merged ${HEAD}`]});
});

test("an approval GitHub refuses merges nothing, and a refused merge is no success", () => {
  const unapproved = run("approve.sh", {...approvedPull(), failures: [broken("/check-runs", [])]});
  assert.deepEqual([unapproved.status, unapproved.merges], [1, []]);
  assert.equal(run("approve.sh", {...approvedPull(), failures: [broken("pr merge", [])]}).status, 1);
});

test("the second look leaves a standing label and a merged pull request alone", () => {
  const view = {state: "MERGED", autoMergeRequest: null};
  assert.deepEqual(run("recheck.sh", approvedPull()), untouched);
  assert.deepEqual(run("recheck.sh", {...approvedPull(), events: takenOff, view}), untouched);
});

test("the second look withdraws the approval of a repeated run, of a commit the owner did not sign, or of a label that is gone, not a code owner's, or unknown", () => {
  const looks = {
    gone: {events: takenOff},
    repeated: {attempt: "2"},
    unsigned: {head: signedBy("claude")},
    "somebody else's": {sender: "somebody", events: [[labelEvent("labeled", "somebody")]], head: signedBy("somebody")},
    unknown: {failures: [broken("/issues/7/events", []), broken("--json state", [])]},
  };
  const withdrawn = {status: 0, verdicts: failed(FIRST, SECOND, HEAD), merges: ["disarmed"]};
  for (const [name, changes] of Object.entries(looks)) {
    assert.deepEqual(run("recheck.sh", {...approvedPull(), ...changes}), withdrawn, name);
  }
});

test("a withdrawal reaches every commit of the pull request", () => {
  assert.deepEqual(run("revoke.sh", approvedPull()), {
    status: 0,
    verdicts: failed(FIRST, SECOND, HEAD),
    merges: ["disarmed"],
  });
});

test("a withdrawal reaches the commit of the event and the one pushed since", () => {
  const {verdicts} = run("revoke.sh", {...approvedPull(), commits: [[{sha: FIRST}, {sha: LATER}]]});
  assert.deepEqual(verdicts, failed(HEAD, FIRST, LATER));
});

test("a withdrawal after a push reaches the old head, also when it left the pull request", () => {
  const {verdicts} = run("revoke.sh", {...approvedPull(), before: LATER, commits: [[{sha: FIRST}, {sha: HEAD}]]});
  assert.deepEqual(verdicts, failed(HEAD, LATER, FIRST));
});

test("a withdrawal disarms only what is armed, or what GitHub does not tell", () => {
  const view = {state: "OPEN", autoMergeRequest: null};
  assert.deepEqual(run("revoke.sh", {...approvedPull(), view}).merges, []);
  const silent = run("revoke.sh", {...approvedPull(), failures: [broken("pr view", [])]});
  assert.deepEqual([silent.status, silent.merges], [0, ["disarmed"]]);
});

test("a failed call neither stops the rest of a withdrawal nor passes as success", () => {
  const all = failed(FIRST, SECOND, HEAD);
  const cases = [
    [broken("--disable-auto", []), all],
    [broken(`head_sha=${FIRST}`, []), all],
    [broken("/pulls/7/commits", [[{sha: FIRST}]]), failed(HEAD, FIRST)],
  ];
  for (const [failure, verdicts] of cases) {
    const result = run("revoke.sh", {...approvedPull(), failures: [failure]});
    assert.deepEqual([result.status, result.verdicts], [1, verdicts], failure.match);
  }
  const look = run("recheck.sh", {...approvedPull(), events: takenOff, failures: [broken("--disable-auto", [])]});
  assert.deepEqual([look.status, look.verdicts], [1, all], "the second look");
});
