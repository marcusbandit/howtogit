/* solve.ts: the problems at the end of every chapter.
 *
 * A problem says what's wrong and what should be true at the end. Every tool
 * you know by then is on the table, and any route that gets there counts. It
 * plays in a small project of its own (a "scene"), never in the story's world,
 * so a wrong move can really happen and nothing later depends on it.
 *
 * Each one plays in two projects, a trip and a band night. You meet it in one;
 * if you slipped or needed help, it comes back two chapters later in the other.
 * Its words (`proves`) are earned by solving it without either.
 *
 * What the problems say is in solve-text.ts. scripts/check-solves.mjs plays
 * every route and every wrong turn.
 */
import * as G from "./model.js";
import type { PR, World } from "./model.js";
import type { Beat, Step, Who } from "./story.js";
import { commitTouches, desk, gh, head, imperative, q, subjectOk, you } from "./story.js";
import { exec } from "./engine.js";
import { TEXT } from "./solve-text.js";

/* ------------------------------------------------------------ projects */

export interface Theme {
  folder: string;
  main: string;
  side: string;
  text: string;
  sideText: string;
  key: string; // the line whose time everyone keeps changing
  what: string;
  old: string; albert: string; mine: string; wrong: string;
  reason: string;
  lostKey: string; lostLine: string; lostWord: string;
  idea: string; ideaWord: string;
  extra: string; extraWord: string;
  typo: string; fixed: string; // a line with a spelling mistake, and without
  branch: string; bit: string; bitWord: string; // a finished piece of work
  other: string; half: string; halfWord: string; // a half-done one
}

export const THEMES: Theme[] = [
  {
    folder: "city-trip", main: "trip.md", side: "packing.txt",
    text: "# City trip\n\nTrain: 9:15\nMeet: main station\nLunch: the noodle place\n",
    sideText: "- rain jacket\n- charger\n",
    key: "Train", what: "the train time", old: "9:15", albert: "9:45", mine: "8:45", wrong: "21:45",
    reason: "the museum closes early",
    lostKey: "Hostel", lostLine: "Hostel: Example House, room 12", lostWord: "room 12",
    idea: "Rent bikes and skip the tram?", ideaWord: "bikes",
    extra: "- travel pillow", extraWord: "travel pillow",
    typo: "- tickets, we recieve them by mail", fixed: "- tickets, we receive them by mail",
    branch: "day-two", bit: "Day two: the old harbour", bitWord: "old harbour",
    other: "food", half: "Dinner: maybe the", halfWord: "maybe the",
  },
  {
    folder: "band-night", main: "show.md", side: "gear.txt",
    text: "# Band night\n\nDoors: 19:30\nMeet: back entrance\nOpener: the loud one\n",
    sideText: "- two amps\n- spare strings\n",
    key: "Doors", what: "the time doors open", old: "19:30", albert: "19:45", mine: "19:00", wrong: "9:45",
    reason: "the neighbours want quiet by eleven",
    lostKey: "Stage", lostLine: "Stage: the small room, first floor", lostWord: "small room",
    idea: "Start with the slow song?", ideaWord: "slow song",
    extra: "- gaffer tape", extraWord: "gaffer tape",
    typo: "- wristbands, we recieve them on Friday", fixed: "- wristbands, we receive them on Friday",
    branch: "encore", bit: "Encore: the old favourite", bitWord: "old favourite",
    other: "lights", half: "Lights: maybe blue", halfWord: "maybe blue",
  },
];

const SECRET = "diary.txt";
const CHECKS = ".github/workflows/checks.yml";
const PAGES = ".github/workflows/pages.yml";
export const RULE_FILE = "protect-main.json";
const CAT = ";;;;;🐾fffffff\njjjjj🐾\n";
export const themeOf = (w: World): Theme => THEMES[Number(w.vars.theme ?? 0) % THEMES.length];
/* the project's main file: the report in the story, the plan in a scene */
export const mainFile = (w: World) => w.vars.main ?? "report.md";
export const folderName = (w: World) => w.vars.folder ?? "my-report";

/* ------------------------------------------------------------- lookups */

const has = (f: G.Files | undefined, file: string, word: string) => (f?.[file] ?? "").toLowerCase().includes(word.toLowerCase());
const time = (f: G.Files | undefined, t: Theme) => new RegExp(`^${t.key}:\\s*(.*?)\\s*$`, "m").exec(f?.[t.main] ?? "")?.[1] ?? "";
const online = (w: World) => G.treeOf(w, gh(w)?.branches.main);
const local = (w: World) => G.treeOf(w, you(w)?.branches.main);
const onGh = (w: World) => Object.values(gh(w)?.branches ?? {}).map((id) => G.treeOf(w, id));
const pr = (w: World, n: string | number | undefined): PR | undefined => w.prs.find((p) => p.n === Number(n));
const myPrs = (w: World) => w.prs.filter((p) => p.author === "You");
const known = (w: World) => (you(w) ? [...G.known_(w, you(w))] : []);
/* commits you made in this scene, not the ones it began with */
const fresh = (w: World) => known(w).filter((id) => w.commits[id].author === "You" && w.commits[id].n > Number(w.vars.startN ?? 0));
/* the ones that still stand: a revert and the commit it took back cancel out */
const standing = (w: World) => {
  const took = fresh(w).map((id) => [id, /^Revert "[\s\S]*This reverts commit ([0-9a-f]+)/.exec(w.commits[id].msg)?.[1]] as const).filter(([, x]) => x);
  return fresh(w).filter((id) => !took.some(([by, x]) => id === by || id.startsWith(x!)));
};
/* the ticket site's new key, in any version of these branches */
const NEW_KEY = "new-example-key";
const keyIn = (w: World, tips: (string | undefined)[]) => tips.some((tip) => [...G.ancestors(w, tip)].some((id) => has(G.treeOf(w, id), ".env", NEW_KEY)));
const reviewed = (p: PR | undefined, state: string) => !!p?.reviews?.some((r) => r.who === "you" && r.state === state);
const verdict = (p: PR | undefined) => p?.reviews?.filter((r) => r.who === "you" && r.state !== "commented").at(-1);
const runsOn = (w: World, n: string | undefined) => (w.runs ?? []).filter((r) => r.pr === Number(n));

/* --------------------------------------------------------------- tools */

export interface Field {
  key: string;
  label: string;
  max?: number; // a text field; without it, a choice
  options?: (w: World, di: number) => [string, string][]; // value, label
  first?: boolean; // the first option is chosen to begin with
}
export interface Tool {
  label: string;
  say: string; // the message in AI mode
  web?: boolean; // happens on GitHub's page
  any?: boolean; // not something git or gh does, so it's a button in every mode
  fields?: Field[];
  steps: (w: World, v: Record<string, string>, di: number) => Step[];
}

const filesIn = (...states: string[]) => (w: World, di: number): [string, string][] => {
  const r = you(w), d = desk(w, di);
  if (!r || !d) return [];
  return G.fileStates(w, r, d).filter((f) => states.includes(f.state)).map((f) => [f.path, f.path]);
};
const plusAll = (f: (w: World, di: number) => [string, string][], v: string, label: string) =>
  (w: World, di: number): [string, string][] => { const l = f(w, di); return l.length > 1 ? [...l, [v, label]] : l; };
const branchesBut = (w: World, di: number): [string, string][] => {
  const r = you(w), d = desk(w, di);
  if (!r || !d) return [];
  const names = [...Object.keys(r.branches), ...Object.keys(r.tracking).map((b) => b.replace(/^origin\//, ""))];
  return [...new Set(names)].filter((b) => b !== d.branch || d.detached).map((b) => [b, b]);
};
const openPrs = (w: World): [string, string][] => w.prs.filter((p) => p.state === "open").map((p) => [String(p.n), `#${p.n} ${p.title}`]);
const openIssues = (w: World): [string, string][] => (w.issues ?? []).filter((i) => i.state === "open").map((i) => [String(i.n), `#${i.n} ${i.title}`]);
const PEOPLE: [string, string][] = [["", "Nobody"], ["@me", "You"], ["albert", "Albert"], ["toby", "Toby"]];
const LABELS: [string, string][] = [["", "None"], ["bug", "bug"], ["enhancement", "enhancement"], ["question", "question"]];
const which: Field = { key: "n", label: "Pull request", options: openPrs, first: true };
const slug = (s: string | undefined) => (s ?? "").trim().replace(/\s+/g, "-");
const write = (path: string, text: string): Step => (w) => { desk(w).work[path] = text; return `(${path} is in the folder)`; };

export const TOOLS: Record<string, Tool> = {
  init: { label: "Create repository", say: "start keeping versions of this folder", steps: () => ["git init"] },
  clone: { label: "Clone", say: "copy the project from GitHub to this laptop", steps: (w) => [`git clone https://github.com/you/${folderName(w)}.git`] },
  stage: {
    label: "Stage", say: "stage a file",
    fields: [{ key: "f", label: "Which file?", options: plusAll(filesIn("changed", "new", "staged+changed", "deleted", "conflict"), "-A", "Everything") }],
    steps: (_w, v) => [`git add ${v.f}`],
  },
  unstage: {
    label: "Unstage", say: "take a file out of the next commit",
    fields: [{ key: "f", label: "Which file?", options: filesIn("staged", "staged+changed", "staged-deleted") }],
    steps: (_w, v) => [`git restore --staged ${v.f}`],
  },
  commit: {
    label: "Commit", say: "commit what's staged",
    fields: [{ key: "msg", label: "Commit message", max: 80 }],
    steps: (_w, v) => [`git commit -m "${(v.msg ?? "").replace(/"/g, "'").trim()}"`],
  },
  // the same button once a body has been taught
  commitBody: {
    label: "Commit", say: "commit what's staged",
    fields: [{ key: "msg", label: "Subject", max: 80 }, { key: "body", label: "Body", max: 200 }],
    steps: (_w, v) => [`git commit -m "${(v.msg ?? "").replace(/"/g, "'").trim()}"${v.body?.trim() ? ` -m "${q(v.body)}"` : ""}`],
  },
  discard: {
    label: "Discard changes", say: "throw away my changes to a file",
    fields: [{ key: "f", label: "Which file?", options: plusAll(filesIn("changed", "staged+changed", "deleted"), ".", "Everything") }],
    steps: (_w, v) => [`git restore ${v.f}`],
  },
  history: {
    label: "History", say: "open an old version",
    fields: [{
      key: "id", label: "Open which version?", options: (w, di) => {
        const r = you(w);
        if (!r) return [];
        const at = head(w, di);
        return [...G.known_(w, r)].map((id) => w.commits[id]).sort((a, b) => b.n - a.n).filter((c) => c.id !== at)
          .map((c) => [G.short(c.id), `${G.short(c.id)} ${G.subject(c.msg)}`]);
      },
    }],
    steps: (_w, v) => [`git checkout ${v.id}`],
  },
  undo: { label: "Undo last commit", say: "undo my last commit but keep the changes", steps: () => ["git reset HEAD~1"] },
  checkout: {
    label: "Check out branch", say: "switch to another branch",
    fields: [{ key: "b", label: "Which branch?", options: branchesBut }],
    steps: (_w, v) => [`git checkout ${v.b}`],
  },
  branch: {
    label: "New branch", say: "start a new branch",
    fields: [{ key: "name", label: "Branch name", max: 40 }],
    steps: (_w, v) => [`git checkout -b ${slug(v.name)}`],
  },
  merge: {
    label: "Merge branch", say: "merge a branch into the one I'm on",
    fields: [{ key: "b", label: "Which branch?", options: branchesBut }],
    steps: (_w, v) => [`git merge ${v.b}`],
  },
  pull: { label: "Pull", say: "get what's new on GitHub", steps: () => ["git pull"] },
  push: {
    label: "Push", say: "send my commits to GitHub",
    // a branch GitHub hasn't seen gets published, as every editor's button does
    steps: (w, _v, di) => { const b = desk(w, di)?.branch; return [b && !you(w).upstream[b] ? `git push -u origin ${b}` : "git push"]; },
  },
  desk: {
    label: "Second desk", say: "give me a second folder for this project",
    fields: [{ key: "b", label: "On which branch?", options: (w, di) => [...branchesBut(w, di).filter(([b]) => !you(w).desks.some((d) => d.branch === b)), ["+", "a new branch from main"]] }],
    steps: (w, v) => [v.b === "+" ? `git worktree add ../${folderName(w)}-fix -b fix main` : `git worktree add ../${folderName(w)}-fix ${v.b}`],
  },
  untrack: {
    label: "Stop tracking", say: "take a file out of git but keep it in my folder",
    fields: [{ key: "f", label: "Which file?", options: (w, di) => Object.keys(desk(w, di)?.index ?? {}).sort().map((p) => [p, p]) }],
    steps: (_w, v) => [`git rm --cached ${v.f}`],
  },
  addWorkflow: {
    label: "Add workflow", say: "add a workflow file", any: true,
    fields: [{ key: "k", label: "What should it do?", options: () => [["pages", "Publish a web page"], ["spelling", "Check the spelling"]] }],
    steps: (_w, v) => [write(v.k === "pages" ? PAGES : CHECKS, G.WORKFLOWS[v.k === "pages" ? "pages" : "spelling"])],
  },
  revoke: {
    label: "Get a new key from the ticket site", say: "", any: true,
    steps: () => [(w) => { w.vars.revoked = "1"; if (desk(w).work[".env"] !== undefined) desk(w).work[".env"] = `TICKET_KEY=${NEW_KEY}\n`; return "(the ticket site cancels the old key; the new one is in .env)"; }],
  },

  issueNew: {
    label: "New issue", say: "open an issue", web: true,
    fields: [
      { key: "title", label: "Title", max: 80 }, { key: "body", label: "Description", max: 200 },
      { key: "label", label: "Label", options: () => LABELS, first: true }, { key: "who", label: "Assignee", options: () => PEOPLE, first: true },
    ],
    steps: (_w, v) => [`gh issue create --title "${q(v.title)}" --body "${(v.body ?? "").replace(/"/g, "'").trim()}"${v.label ? ` --label ${v.label}` : ""}${v.who ? ` --assignee ${v.who}` : ""}`],
  },
  issueEdit: {
    label: "Label and assign", say: "sort an issue", web: true,
    fields: [{ key: "n", label: "Issue", options: openIssues, first: true }, { key: "label", label: "Label", options: () => LABELS, first: true }, { key: "who", label: "Assignee", options: () => PEOPLE, first: true }],
    steps: (_w, v) => (v.label || v.who ? [`gh issue edit ${v.n}${v.label ? ` --add-label ${v.label}` : ""}${v.who ? ` --add-assignee ${v.who}` : ""}`] : []),
  },
  prSimple: {
    label: "New pull request", say: "open a pull request for this branch", web: true,
    fields: [{ key: "title", label: "Title", max: 80 }],
    steps: (_w, v) => [`gh pr create --title "${q(v.title)}"`],
  },
  prNew: {
    label: "New pull request", say: "open a pull request for this branch", web: true,
    fields: [{ key: "title", label: "Title", max: 80 }, { key: "body", label: "Description", max: 200 },
      { key: "kind", label: "Open it as", options: () => [["", "Ready for review"], ["draft", "Draft"]], first: true }],
    steps: (_w, v) => [`gh pr create --title "${q(v.title)}" --body "${(v.body ?? "").replace(/"/g, "'").trim()}"${v.kind ? " --draft" : ""}`],
  },
  prBody: {
    label: "Edit description", say: "change a pull request's description", web: true,
    fields: [which, { key: "body", label: "Description", max: 200 }],
    steps: (_w, v) => [`gh pr edit ${v.n} --body "${(v.body ?? "").replace(/"/g, "'").trim()}"`],
  },
  prReady: {
    label: "Draft or ready", say: "change whether a pull request is a draft", web: true,
    fields: [which, { key: "to", label: "It is", options: () => [["", "Ready for review"], ["--undo", "A draft"]], first: true }],
    steps: (_w, v) => [`gh pr ready ${v.n}${v.to ? ` ${v.to}` : ""}`],
  },
  prAsk: {
    label: "Request a review", say: "ask someone to review", web: true,
    fields: [which, { key: "who", label: "From", options: () => [["albert", "Albert"], ["toby", "Toby"]] }],
    steps: (_w, v) => [`gh pr edit ${v.n} --add-reviewer ${v.who}`],
  },
  prReview: {
    label: "Review", say: "review a pull request", web: true,
    fields: [which, { key: "body", label: "Your review", max: 200 },
      { key: "as", label: "Verdict", options: () => [["comment", "Comment"], ["approve", "Approve"], ["request-changes", "Request changes"]] }],
    steps: (_w, v) => [`gh pr review ${v.n} --${v.as}${v.body?.trim() ? ` --body "${q(v.body)}"` : ""}`],
  },
  prMerge: {
    label: "Merge pull request", say: "merge a pull request", web: true,
    fields: [{ ...which, first: false }],
    steps: (_w, v) => [`gh pr merge ${v.n} --merge`],
  },
  prMergeHow: {
    label: "Merge pull request", say: "merge a pull request", web: true,
    fields: [which, { key: "how", label: "How?", options: () => [["merge", "Create a merge commit"], ["squash", "Squash and merge"]] }],
    steps: (_w, v) => [`gh pr merge ${v.n} --${v.how}`],
  },
  log: {
    label: "Read a failed log", say: "show me why the check failed", web: true,
    fields: [{ key: "r", label: "Which run?", options: (w) => (w.runs ?? []).filter((r) => !r.ok).reverse().map((r) => [String(r.id), `${r.workflow}, ${r.branch}`]) }],
    steps: (_w, v) => [`gh run view ${v.r} --log-failed`],
  },
  ruleset: {
    label: "New ruleset for main", say: "add a rule for main", web: true,
    fields: [{ key: "k", label: "What should it insist on?", options: () => [["force", "No force pushes"], ["pr", "A pull request with 1 approval"], ["all", "A pull request with 1 approval and a green spelling check"]] }],
    steps: (w, v) => [
      (x) => { desk(x).work[RULE_FILE] = G.rulesetJson({ requirePR: v.k !== "force", checks: v.k === "all" ? ["spelling"] : [] }); },
      `gh api --method POST repos/you/${folderName(w)}/rulesets --input ${RULE_FILE}`,
    ],
  },
};

const SAVE = ["init", "stage", "unstage", "commit"];
const BACK = ["stage", "unstage", "commit", "discard", "history", "undo", "checkout"];
const GIT = [...BACK, "branch", "merge", "pull", "push"];
const HUB = ["issueNew", "issueEdit", "prNew", "prReady", "prAsk", "prReview", "prMergeHow"];
const TEAM = ["prNew", "prReview", "prMergeHow"];

/* -------------------------------------------------------------- scenes */

interface Scene {
  w: World;
  t: Theme;
  run: (cmd: string, who?: Who) => void;
  put: (file: string, f: (text: string) => string, who?: "you" | "albert") => void;
}
export interface Slip {
  key: string;
  when: (w: World, t: Theme) => boolean;
  soft?: boolean; // not there yet rather than wrong: it doesn't count against you
}
export interface Solve {
  proves: string[]; // the words this earns
  tools: string[];
  start: (s: Scene) => void;
  done: (w: World, t: Theme) => boolean;
  slips: Slip[];
  react?: (w: World, t: Theme, run: (cmd: string, who: Who) => void) => void; // what Albert or Toby does once you've done your part
  route: (w: World, t: Theme) => Step[]; // one good way there: "Show me how" and the checks play it
  ghTab?: Beat["ghTab"];
}

const setTime = (t: Theme, to: string) => (text: string) => text.replace(new RegExp(`^${t.key}:.*$`, "m"), `${t.key}: ${to}`);
const addLine = (line: string) => (text: string) => `${text.replace(/\n*$/, "\n")}${line}\n`;
const typed = (file: string, f: (text: string) => string, di = 0): Step => (w) => { desk(w, di).work[file] = f(desk(w, di).work[file] ?? ""); return `(you edit ${file})`; };

/* the project under git, with its first commit */
function saved(s: Scene) {
  s.run("git init");
  s.run("git add -A");
  s.run('git commit -m "First version"');
}
/* and on GitHub, with Albert's copy of it */
function shared(s: Scene) {
  saved(s);
  s.run(`git remote add origin https://github.com/you/${s.t.folder}.git`);
  s.run("git push -u origin main");
  s.run(`git clone https://github.com/you/${s.t.folder}.git`, "albert");
}
function checked(s: Scene) {
  s.w.folder![CHECKS] = G.WORKFLOWS.spelling;
  shared(s);
}
/* Toby says yes to your open, finished, green pull requests nobody has read */
function tobyApproves(w: World, run: (cmd: string, who: Who) => void) {
  for (const p of myPrs(w)) {
    if (p.state !== "open" || p.draft || p.approved || G.prChecks(w, p.n).some((c) => !c.ok)) continue;
    run(`gh pr review ${p.n} --approve --body "Read it, looks good."`, "toby");
  }
}

export const SOLVES: Record<string, Solve> = {
  /* ---------------------------------------------------- how git works */
  first: {
    proves: ["repository", "staging", "commit"],
    tools: SAVE,
    start: ({ w, t }) => { delete w.folder![t.side]; w.folder![SECRET] = "dear diary,\nnobody reads this.\n"; },
    done: (w, t) => !!local(w)[t.main] && known(w).every((id) => G.treeOf(w, id)[SECRET] === undefined),
    slips: [{ key: "secret", when: (w) => known(w).some((id) => G.treeOf(w, id)[SECRET] !== undefined) }],
    route: (_w, t) => ["git init", `git add ${t.main}`, 'git commit -m "Add the plan"'],
  },
  cat: {
    proves: ["diff"],
    tools: BACK,
    start: (s) => {
      const { w, t } = s;
      saved(s);
      // the trip loses its packing list, the band its plan
      const bad = w.vars.theme === "0" ? t.side : t.main, good = bad === t.side ? t.main : t.side;
      Object.assign(w.vars, { bad, good });
      s.put(good, addLine(t.extra));
      s.put(bad, (x) => x.split("\n").slice(0, 2).join("\n") + CAT);
    },
    done: (w, t) => {
      const h = G.treeOf(w, head(w)), d = desk(w);
      return !d.detached && d.work[w.vars.bad] === (w.vars.bad === t.main ? t.text : t.sideText) && has(d.work, w.vars.good, t.extraWord)
        && !Object.values(h).some((x) => x.includes("🐾"));
    },
    slips: [
      { key: "lost", when: (w, t) => !has(desk(w).work, w.vars.good, t.extraWord) && !known(w).some((id) => has(G.treeOf(w, id), w.vars.good, t.extraWord)) && !desk(w).detached },
      { key: "kept", when: (w) => Object.values(G.treeOf(w, head(w))).some((x) => x.includes("🐾")) },
    ],
    route: (w) => [`git restore ${w.vars.bad}`],
  },
  lost: {
    proves: ["HEAD"],
    tools: BACK,
    start: (s) => {
      const { t } = s;
      saved(s);
      s.put(t.main, addLine(t.lostLine));
      s.run('git commit -am "Add a line"');
      s.put(t.main, (x) => x.replace(`${t.lostLine}\n`, ""));
      s.run('git commit -am "Tidy up"');
      s.put(t.side, addLine(t.extra));
      s.run(`git commit -am "Add to ${t.side}"`);
    },
    done: (w, t) => !desk(w).detached && has(local(w), t.main, t.lostWord) && has(local(w), t.side, t.extraWord) && time(local(w), t) === t.old,
    slips: [
      { key: "newer", when: (w, t) => has(local(w), t.main, t.lostWord) && !has(local(w), t.side, t.extraWord) },
      { key: "adrift", when: (w) => !!desk(w).detached && fresh(w).includes(desk(w).detached!) },
    ],
    route: (w, t) => {
      const old = known(w).find((id) => G.subject(w.commits[id].msg) === "Add a line")!;
      return [`git checkout ${G.short(old)}`, "git checkout main", typed(t.main, addLine(t.lostLine)), `git add ${t.main}`, `git commit -m "Bring back the ${t.lostKey.toLowerCase()}"`];
    },
  },
  send: {
    proves: ["push"],
    tools: [...BACK, "push"],
    start: (s) => {
      const { w, t } = s;
      shared(s);
      delete w.repos.albert;
      s.put(t.side, addLine(t.extra));
      s.run(`git commit -am "Add to ${t.side}"`);
      s.put(t.main, setTime(t, t.mine));
    },
    done: (w, t) => time(online(w), t) === t.mine,
    slips: [{ key: "half", when: (w, t) => has(online(w), t.side, t.extraWord) && time(online(w), t) !== t.mine }],
    route: (_w, t) => [`git add ${t.main}`, `git commit -m "Move ${t.what}"`, "git push"],
  },
  laptop: {
    proves: ["clone"],
    tools: ["init", "clone", ...BACK, "push"],
    start: (s) => {
      shared(s);
      delete s.w.repos.albert;
      delete s.w.repos.you;
      s.w.folder = {};
    },
    done: (w, t) => has(online(w), t.side, t.extraWord),
    slips: [{ key: "fresh", when: (w) => !!you(w) && !you(w).remote }],
    route: (_w, t) => [`git clone https://github.com/you/${t.folder}.git`, typed(t.side, addLine(t.extra)), `git add ${t.side}`, `git commit -m "Add to ${t.side}"`, "git push"],
  },
  behind: {
    proves: ["pull"],
    tools: [...BACK, "pull", "push"],
    start: (s) => {
      const { w, t } = s;
      shared(s);
      s.put(t.main, setTime(t, t.albert), "albert");
      s.run(`git commit -am "Correct ${t.what}"`, "albert");
      s.run("git push", "albert");
      delete w.repos.albert;
    },
    done: (w, t) => has(online(w), t.side, t.extraWord) && time(online(w), t) === t.albert,
    slips: [{ key: "refused", when: (w) => w.vars.rejected === "1" && !G.isAncestor(w, gh(w).branches.main, you(w).branches.main) }],
    route: (_w, t) => ["git pull", typed(t.side, addLine(t.extra)), `git add ${t.side}`, `git commit -m "Add to ${t.side}"`, "git push"],
  },
  branch: {
    proves: ["branch"],
    tools: GIT,
    start: (s) => {
      shared(s);
      delete s.w.repos.albert;
      s.put(s.t.main, addLine(s.t.idea));
    },
    done: (w, t) => !has(local(w), t.main, t.ideaWord) && !has(online(w), t.main, t.ideaWord)
      && Object.entries(you(w).branches).some(([b, id]) => b !== "main" && has(G.treeOf(w, id), t.main, t.ideaWord)),
    slips: [
      { key: "onmain", when: (w, t) => has(local(w), t.main, t.ideaWord) || has(online(w), t.main, t.ideaWord) },
      { key: "gone", when: (w, t) => !desk(w).detached && !you(w).desks.some((d) => has(d.work, t.main, t.ideaWord)) && !known(w).some((id) => has(G.treeOf(w, id), t.main, t.ideaWord)) },
    ],
    route: (_w, t) => ["git checkout -b idea", `git add ${t.main}`, 'git commit -m "Try an idea"'],
  },
  review: {
    proves: ["pull request (PR)", "merge"],
    tools: [...GIT, "prSimple", "prMerge"],
    start: (s) => {
      const { w, t } = s;
      shared(s);
      delete w.repos.albert;
      s.run(`git checkout -b ${t.branch}`);
      s.put(t.main, addLine(t.bit));
      s.run(`git commit -am "Add ${t.branch.replace("-", " ")}"`);
    },
    done: (w, t) => has(online(w), t.main, t.bitWord) && w.prs.some((p) => p.state === "merged" && p.approved),
    slips: [{ key: "straight", when: (w, t) => has(online(w), t.main, t.bitWord) && !w.prs.some((p) => p.state === "merged" && p.approved) }],
    react: (w, _t, run) => tobyApproves(w, run),
    route: (_w, t) => [`git push -u origin ${t.branch}`, `gh pr create --title "Add ${t.branch.replace("-", " ")}"`, "gh pr merge 1 --merge"],
  },
  clash: {
    proves: ["merge conflict"],
    tools: [...GIT, "prSimple", "prMerge"],
    start: (s) => {
      const { w, t } = s;
      shared(s);
      s.put(t.main, setTime(t, t.albert), "albert");
      s.run(`git commit -am "Change ${t.what}"`, "albert");
      s.run("git push", "albert");
      delete w.repos.albert;
      s.put(t.main, setTime(t, t.mine));
      s.put(t.side, addLine(t.extra));
      s.run(`git commit -am "Change ${t.what} and add to ${t.side}"`);
    },
    done: (w, t) => time(online(w), t) === t.albert && has(online(w), t.side, t.extraWord) && !G.hasMarkers(online(w)[t.main]),
    slips: [
      { key: "marks", when: (w, t) => G.hasMarkers(G.treeOf(w, head(w))[t.main]) || G.hasMarkers(online(w)[t.main]) },
      { key: "mine", when: (w, t) => time(online(w), t) === t.mine },
    ],
    route: (_w, t) => ["git pull", typed(t.main, (x) => x.replace(/<<<<<<< [^\n]*\n[\s\S]*?=======\n([\s\S]*?)>>>>>>> [^\n]*\n/g, "$1")), `git add ${t.main}`, 'git commit -m "Settle the time"', "git push"],
  },
  desks: {
    proves: ["worktree"],
    tools: [...GIT, "desk", "prSimple", "prMerge"],
    start: (s) => {
      const { w, t } = s;
      shared(s);
      delete w.repos.albert;
      s.run(`git checkout -b ${t.other}`);
      s.put(t.main, addLine(t.bit));
      s.run(`git commit -am "Start on ${t.other}"`);
      s.put(t.main, addLine(t.half));
    },
    done: (w, t) => time(online(w), t) === t.albert && !has(online(w), t.main, t.halfWord) && has(desk(w).work, t.main, t.halfWord) && desk(w).branch === t.other,
    slips: [{ key: "half", when: (w, t) => !has(desk(w).work, t.main, t.halfWord) || [...known(w), gh(w).branches.main].some((id) => has(G.treeOf(w, id), t.main, t.halfWord)) }],
    react: (w, _t, run) => tobyApproves(w, run),
    route: (_w, t) => [`git worktree add ../${t.folder}-fix main`, `cd ../${t.folder}-fix`, typed(t.main, setTime(t, t.albert), 1), `git add ${t.main}`, `git commit -m "Correct ${t.what}"`, "git push"],
  },

  /* ------------------------------------------- issues and pull requests */
  report: {
    proves: ["issue", "label", "assignee"],
    tools: [...GIT, ...HUB],
    ghTab: "issues",
    start: (s) => { shared(s); },
    done: (w) => (w.issues ?? []).some((i) => i.author === "You" && i.state === "open" && i.labels.includes("bug") && i.assignees.includes("albert")),
    slips: [{ key: "bare", soft: true, when: (w) => (w.issues ?? []).some((i) => i.author === "You") }],
    route: (_w, t) => [`gh issue create --title "${t.key} has the wrong time" --body "It says ${t.old} in ${t.main}, and that's not right." --label bug --assignee albert`],
  },
  draft: {
    proves: ["draft", "reviewer"],
    tools: [...GIT, ...HUB],
    ghTab: "pulls",
    start: (s) => {
      const { w, t } = s;
      shared(s);
      delete w.repos.albert;
      s.run(`git checkout -b ${t.branch}`);
      s.put(t.main, addLine(t.bit));
      s.run(`git commit -am "Add ${t.branch.replace("-", " ")}"`);
      s.run(`git push -u origin ${t.branch}`);
      s.run(`gh pr create --title "Add ${t.branch.replace("-", " ")}" --draft`);
      s.run("git checkout main");
      s.run(`git checkout -b ${t.other}`);
      s.put(t.side, addLine(t.half));
      s.run(`git commit -am "Start on ${t.other}"`);
      s.run(`git push -u origin ${t.other}`);
    },
    done: (w, t) => {
      const a = w.prs.find((p) => p.head === t.branch), b = w.prs.find((p) => p.head === t.other);
      return a?.state === "open" && !a.draft && !!a.reviewers?.includes("toby") && b?.state === "open" && !!b.draft;
    },
    slips: [
      { key: "merged", when: (w) => w.prs.some((p) => p.state === "merged") },
      { key: "open", when: (w, t) => w.prs.some((p) => p.head === t.other && p.state === "open" && !p.draft) },
    ],
    route: (_w, t) => ["gh pr ready 1", "gh pr edit 1 --add-reviewer toby", `gh pr create --title "Work on ${t.other}" --draft`],
  },
  reviewing: {
    proves: ["review"],
    tools: [...GIT, ...HUB],
    ghTab: (w) => ({ tab: "pulls", pr: Number(w.vars.pr) || undefined }),
    start: (s) => {
      const { w, t } = s;
      shared(s);
      s.run("git checkout -b correct-time", "albert");
      s.put(t.main, setTime(t, t.wrong), "albert");
      s.run(`git commit -am "Correct ${t.what}"`, "albert");
      s.run("git push -u origin correct-time", "albert");
      s.run(`gh pr create --title "Correct ${t.what}" --reviewer you`, "albert");
      w.vars.pr = "1";
    },
    done: (w, t) => {
      const p = pr(w, w.vars.pr);
      return time(online(w), t) === t.albert && p?.state === "merged" && reviewed(p, "changes_requested") && verdict(p)?.state === "approved";
    },
    slips: [
      { key: "waved", when: (w, t) => { const p = pr(w, w.vars.pr), v = verdict(p); return time(online(w), t) === t.wrong || (v?.state === "approved" && time(G.treeOf(w, v.commit), t) === t.wrong); } },
      { key: "soft", soft: true, when: (w) => { const p = pr(w, w.vars.pr); return !verdict(p) && (reviewed(p, "commented") || !!p?.comments.some((c) => c.who === "You")); } },
    ],
    react: (w, t, run) => {
      const p = pr(w, w.vars.pr)!, d = w.repos.albert?.desks[0];
      if (p.state !== "open" || !d || verdict(p)?.state !== "changes_requested" || time(G.treeOf(w, G.prHead(w, p)), t) !== t.wrong) return;
      d.work[t.main] = setTime(t, t.albert)(d.work[t.main]);
      run('git commit -am "Use the right time"', "albert");
      run("git push", "albert");
    },
    route: (w, t) => [`gh pr review ${w.vars.pr} --request-changes --body "It should be ${t.albert}."`, `gh pr review ${w.vars.pr} --approve`, `gh pr merge ${w.vars.pr} --squash`],
  },
  tidy: {
    proves: ["squash and merge"],
    tools: [...GIT, ...HUB],
    ghTab: (w) => ({ tab: "pulls", pr: Number(w.vars.pr) || undefined }),
    start: (s) => {
      const { w, t } = s;
      shared(s);
      delete w.repos.albert;
      s.run(`git checkout -b ${t.branch}`);
      s.put(t.main, addLine(t.bit));
      s.run('git commit -am "wip"');
      s.put(t.side, addLine(t.extra));
      s.run('git commit -am "more"');
      s.put(t.main, addLine("Back by midnight."));
      s.run('git commit -am "oops"');
      s.run(`git push -u origin ${t.branch}`);
      s.run(`gh pr create --title "Add ${t.branch.replace("-", " ")}"`);
      s.run("gh pr review 1 --approve", "toby");
      w.vars.pr = "1";
    },
    done: (w) => pr(w, w.vars.pr)?.state === "merged" && pr(w, w.vars.pr)?.method === "squash",
    slips: [{ key: "all", when: (w) => !!gh(w) && [...G.ancestors(w, gh(w).branches.main)].some((id) => w.commits[id].msg === "wip") }],
    route: (w) => [`gh pr merge ${w.vars.pr} --squash`],
  },

  /* --------------------------------------------- CI and GitHub Actions */
  guard: {
    proves: ["CI", "workflow", "GitHub Actions", "check"],
    tools: ["addWorkflow", ...GIT, ...TEAM],
    ghTab: "actions",
    start: (s) => { shared(s); delete s.w.repos.albert; },
    done: (w) => (w.runs ?? []).some((r) => r.file === CHECKS),
    slips: [{ key: "other", when: (w) => onGh(w).some((f) => f[PAGES]) && !onGh(w).some((f) => f[CHECKS]) }],
    react: (w, _t, run) => tobyApproves(w, run),
    route: () => [write(CHECKS, G.WORKFLOWS.spelling), `git add ${CHECKS}`, 'git commit -m "Check the spelling of every change"', "git push"],
  },
  red: {
    proves: ["runner"],
    tools: ["log", ...GIT, ...TEAM],
    ghTab: (w) => ({ tab: "pulls", pr: Number(w.vars.pr) || undefined }),
    start: (s) => {
      const { w, t } = s;
      checked(s);
      delete w.repos.albert;
      s.run(`git checkout -b ${t.branch}`);
      s.put(t.main, addLine(t.bit));
      s.put(t.side, addLine(t.typo));
      s.run(`git commit -am "Add ${t.branch.replace("-", " ")}"`);
      s.run(`git push -u origin ${t.branch}`);
      s.run(`gh pr create --title "Add ${t.branch.replace("-", " ")}"`);
      w.vars.pr = "1";
    },
    // the word has to be right, and the check still has to be there
    done: (w) => pr(w, w.vars.pr)?.state === "open" && !!runsOn(w, w.vars.pr).at(-1)?.ok && !!G.treeOf(w, G.prHead(w, pr(w, w.vars.pr)!))[CHECKS],
    slips: [
      { key: "merged", when: (w) => pr(w, w.vars.pr)?.state === "merged" },
      { key: "still", when: (w) => runsOn(w, w.vars.pr).filter((r) => !r.ok).length > 1 && !runsOn(w, w.vars.pr).at(-1)!.ok },
    ],
    route: (w, t) => [`gh run view ${runsOn(w, w.vars.pr).at(-1)!.id} --log-failed`, typed(t.side, (x) => x.replace(t.typo, t.fixed)), `git add ${t.side}`, 'git commit -m "Fix a spelling mistake"', "git push"],
  },
  two: {
    proves: [],
    tools: ["log", ...GIT, ...TEAM],
    ghTab: "pulls",
    start: (s) => {
      const { w, t } = s;
      checked(s);
      const open = (b: string, file: string, line: string, title: string) => {
        s.run("git checkout main", "albert");
        s.run(`git checkout -b ${b}`, "albert");
        s.put(file, addLine(line), "albert");
        s.run(`git commit -am "${title}"`, "albert");
        s.run(`git push -u origin ${b}`, "albert");
        s.run(`gh pr create --title "${title}"`, "albert");
      };
      // the red one comes first in one project and last in the other
      const good = () => open(t.branch, t.main, t.bit, `Add ${t.branch.replace("-", " ")}`), bad = () => open("tickets", t.side, t.typo, `Add to ${t.side}`);
      if (w.vars.theme === "0") { good(); bad(); } else { bad(); good(); }
      w.vars.good = String(w.prs.find((p) => p.head === t.branch)!.n);
      w.vars.bad = String(w.prs.find((p) => p.head === "tickets")!.n);
    },
    done: (w) => pr(w, w.vars.good)?.state === "merged" && pr(w, w.vars.bad)?.state === "open" && verdict(pr(w, w.vars.bad))?.state === "changes_requested",
    slips: [{ key: "red", when: (w) => pr(w, w.vars.bad)?.state === "merged" }],
    route: (w) => [`gh pr merge ${w.vars.good} --squash`, `gh pr review ${w.vars.bad} --request-changes --body "The spelling check found a mistake."`],
  },
  lock: {
    proves: ["ruleset", "required check"],
    tools: ["ruleset", "log", ...GIT, ...TEAM],
    ghTab: "settings",
    start: (s) => {
      const { w, t } = s;
      checked(s);
      s.put(t.side, addLine(t.typo), "albert");
      s.run(`git commit -am "Add to ${t.side}"`, "albert");
      s.run("git push", "albert");
      desk(w).work[RULE_FILE] = G.rulesetJson({ checks: ["spelling"] });
    },
    done: (w) => (w.rules ?? []).some((r) => G.ruleCovers(r, "main") && r.checks.includes("spelling")),
    slips: [{ key: "loose", when: (w) => (w.rules?.length ?? 0) > 0 }],
    route: (_w, t) => [`gh api --method POST repos/you/${t.folder}/rulesets --input ${RULE_FILE}`],
  },
  wayin: {
    proves: [],
    tools: ["log", ...GIT, ...TEAM],
    ghTab: "code",
    start: (s) => {
      const { w, t } = s;
      checked(s);
      delete w.repos.albert;
      desk(w).work[RULE_FILE] = G.rulesetJson({ checks: ["spelling"] });
      s.run(`gh api --method POST repos/you/${t.folder}/rulesets --input ${RULE_FILE}`);
      delete desk(w).work[RULE_FILE];
      s.put(t.side, addLine(t.extra));
      s.run(`git commit -am "Add to ${t.side}"`);
    },
    done: (w, t) => has(online(w), t.side, t.extraWord),
    slips: [{ key: "refused", when: (w) => w.vars.ruleRejected === "1" && !w.prs.length }],
    react: (w, _t, run) => tobyApproves(w, run),
    route: (_w, t) => ["git checkout -b add-line", "git push -u origin add-line", `gh pr create --title "Add to ${t.side}" --body ""`, "gh pr merge 1 --squash"],
  },
  online: {
    proves: ["deploy"],
    tools: ["addWorkflow", "log", ...GIT, ...TEAM],
    ghTab: "code",
    start: (s) => { checked(s); delete s.w.repos.albert; },
    done: (w) => !!w.pages,
    slips: [{ key: "parked", soft: true, when: (w) => onGh(w).some((f) => f[PAGES]) }],
    react: (w, _t, run) => tobyApproves(w, run),
    route: () => [write(PAGES, G.WORKFLOWS.pages), `git add ${PAGES}`, 'git commit -m "Publish the plan as a web page"', "git push"],
  },

  /* ------------------------------------------------------- good habits */
  message: {
    proves: ["subject line", "imperative", "commit body"],
    tools: GIT.map((x) => (x === "commit" ? "commitBody" : x)),
    ghTab: "code",
    start: (s) => { shared(s); delete s.w.repos.albert; s.put(s.t.main, setTime(s.t, s.t.mine)); },
    done: (w, t) => {
      const id = head(w);
      if (!id || !fresh(w).includes(id) || time(G.treeOf(w, id), t) !== t.mine) return false;
      const [s, ...rest] = w.commits[id].msg.split("\n");
      return subjectOk(s) && imperative(s) && rest.join(" ").trim().length >= 10;
    },
    slips: [
      { key: "vague", when: (w) => { const id = head(w); return !!id && fresh(w).includes(id) && !subjectOk(G.subject(w.commits[id].msg)); } },
      { key: "tense", when: (w) => { const id = head(w); return !!id && fresh(w).includes(id) && !imperative(G.subject(w.commits[id].msg)); } },
      { key: "nowhy", when: (w) => { const id = head(w); return !!id && fresh(w).includes(id) && w.commits[id].msg.split("\n").slice(1).join(" ").trim().length < 10; } },
    ],
    route: (_w, t) => [`git add ${t.main}`, `git commit -m "Move ${t.what} to ${t.mine}" -m "Because ${t.reason}."`],
  },
  apart: {
    proves: ["atomic commit"],
    tools: GIT.map((x) => (x === "commit" ? "commitBody" : x)),
    ghTab: "code",
    start: (s) => { shared(s); delete s.w.repos.albert; s.put(s.t.main, setTime(s.t, s.t.mine)); s.put(s.t.side, addLine(s.t.extra)); },
    done: (w, t) => {
      const h = G.treeOf(w, head(w));
      return time(h, t) === t.mine && has(h, t.side, t.extraWord) && standing(w).every((id) => commitTouches(w, id).length === 1);
    },
    slips: [{ key: "lumped", when: (w) => standing(w).some((id) => commitTouches(w, id).length > 1) }],
    route: (_w, t) => [`git add ${t.main}`, `git commit -m "Move ${t.what} to ${t.mine}"`, `git add ${t.side}`, `git commit -m "Add to ${t.side}"`],
  },
  closes: {
    proves: ["Closes #N"],
    tools: [...GIT.map((x) => (x === "commit" ? "commitBody" : x)), "prNew", "prBody", "prAsk", "prMergeHow"],
    ghTab: "issues",
    start: (s) => {
      const { w, t } = s;
      shared(s);
      delete w.repos.albert;
      s.run(`gh issue create --title "${t.key} has the wrong time" --body "It should be ${t.albert}." --label bug`, "toby");
      w.vars.issue = "1";
    },
    done: (w, t) => myPrs(w).some((p) => p.state !== "closed" && p.head !== "main" && p.closes?.includes(Number(w.vars.issue)) && time(G.treeOf(w, G.prHead(w, p)), t) === t.albert),
    slips: [
      { key: "onmain", when: (w, t) => time(local(w), t) === t.albert && !w.prs.some((p) => p.state === "merged") },
      { key: "unlinked", when: (w) => myPrs(w).some((p) => p.state === "open" && !p.closes?.includes(Number(w.vars.issue))) },
    ],
    route: (w, t) => ["git checkout -b fix/1-right-time", typed(t.main, setTime(t, t.albert)), `git add ${t.main}`, `git commit -m "Correct ${t.what}"`, "git push -u origin fix/1-right-time", `gh pr create --title "Correct ${t.what}" --body "Closes #${w.vars.issue}"`],
  },
  leak: {
    proves: [".gitignore", "revoke"],
    tools: ["untrack", "revoke", ...GIT],
    ghTab: "code",
    start: (s) => {
      const { w } = s;
      w.folder![".gitignore"] = "*.log\n";
      shared(s);
      delete w.repos.albert;
      desk(w).work[".env"] = "TICKET_KEY=example-key-not-real\n";
      s.run("git add .env");
      s.run('git commit -m "Add the ticket site"');
      s.run("git push");
    },
    done: (w) => w.vars.revoked === "1" && online(w)[".env"] === undefined && G.isIgnored(online(w), ".env") && !keyIn(w, Object.values(gh(w).branches)) && desk(w).work[".env"] !== undefined,
    slips: [
      { key: "deleted", when: (w) => desk(w).work[".env"] === undefined && !desk(w).detached },
      { key: "again", when: (w) => keyIn(w, [head(w), ...Object.values(you(w).branches), ...Object.values(gh(w).branches)]) },
      { key: "late", soft: true, when: (w) => w.vars.revoked !== "1" && online(w)[".env"] === undefined },
    ],
    route: () => [TOOLS.revoke.steps({} as World, {}, 0)[0], typed(".gitignore", addLine(".env")), "git rm --cached .env", "git add .gitignore", 'git commit -m "Keep .env out of git"', "git push"],
  },
  fair: {
    proves: ["label", "code review"],
    tools: [...GIT.map((x) => (x === "commit" ? "commitBody" : x)), ...HUB],
    ghTab: (w) => ({ tab: "pulls", pr: Number(w.vars.pr) || undefined }),
    start: (s) => {
      const { w, t } = s;
      w.folder![t.main] = addLine(t.lostLine)(w.folder![t.main]);
      shared(s);
      s.run("git checkout -b correct-time", "albert");
      s.put(t.main, setTime(t, t.albert), "albert");
      s.run(`git commit -am "Correct ${t.what}"`, "albert");
      s.run("git push -u origin correct-time", "albert");
      s.run(`gh pr create --title "Correct ${t.what}" --reviewer you`, "albert");
      w.vars.pr = "1";
    },
    done: (w) => verdict(pr(w, w.vars.pr))?.state === "approved" && (w.issues ?? []).some((i) => i.author === "You" && i.state === "open" && i.labels.length > 0),
    slips: [
      { key: "block", when: (w) => verdict(pr(w, w.vars.pr))?.state === "changes_requested" },
      { key: "unsorted", soft: true, when: (w) => (w.issues ?? []).some((i) => i.author === "You" && !i.labels.length) },
    ],
    route: (w, t) => [`gh pr review ${w.vars.pr} --approve --body "Right time now, thanks!"`, `gh issue create --title "${t.lostKey} is out of date" --body "${t.main} still says ${t.lostLine}." --label bug`],
  },
};

/* ------------------------------------------------------ playing a scene */

/* a problem's project as you find it. `variant` picks which of the two */
export function buildScene(id: string, variant: number): World {
  const s = SOLVES[id], v = variant % THEMES.length, t = THEMES[v];
  const w = G.freshWorld();
  w.folder = { [t.main]: t.text, [t.side]: t.sideText };
  w.vars = { theme: String(v), folder: t.folder, main: t.main };
  s.start({
    w, t,
    run: (cmd, who = "you") => {
      const r = exec(w, cmd, who, 0);
      if (!r.ok) throw new Error(`scene ${id}: ${cmd}\n${r.out}`);
      if (/^git push -u origin main$/.test(cmd)) G.ghInit(w);
    },
    put: (file, f, who = "you") => { const d = w.repos[who].desks[0]; d.work[file] = f(d.work[file] ?? ""); },
  });
  for (const k of ["rejected", "ruleRejected", "sawLog", "movedHead", "sawChecks", "sawRunLog", "mergeBlocked"]) delete w.vars[k];
  w.vars.startN = String(Math.max(0, ...Object.values(w.commits).map((c) => c.n)));
  return w;
}

/* Albert's or Toby's turn, after something you did */
export function react(id: string, w: World, note: (cmd: string, who: Who) => void = () => {}) {
  SOLVES[id].react?.(w, themeOf(w), (cmd, who) => { note(cmd, who); exec(w, cmd, who, 0); });
}
export const slipOf = (id: string, w: World): Slip | undefined => SOLVES[id].slips.find((s) => s.when(w, themeOf(w)));

/* the numbers and names a problem's text can use */
function facts(w: World): Record<string, string> {
  const t = themeOf(w), id = head(w);
  return {
    ...Object.fromEntries(Object.entries(t).filter(([, v]) => typeof v === "string")), ...w.vars,
    secret: SECRET, extra: t.extra.replace(/^- /, ""), What: t.what.charAt(0).toUpperCase() + t.what.slice(1),
    subject: id ? G.subject(w.commits[id].msg) : "",
  };
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const fill = (text: string, w: World) => { const f = facts(w); return text.replace(/\{(\w+)\}/g, (_m, k) => esc(f[k] ?? `{${k}}`)); };

/* a problem as a step. Everything is looked up when it's used, since the
 * tracks that list these load before this file has finished */
export function solveBeat(id: string): Beat { return {
  id: `solve-${id}`,
  kind: "solve",
  solve: id,
  say: (w) => fill(TEXT[id].ask, w),
  done: (w) => !!w.vars.theme && SOLVES[id].done(w, themeOf(w)),
  after: (w) => fill(TEXT[id].after, w),
  ghTab: (w) => { const g = SOLVES[id].ghTab; return typeof g === "function" ? g(w) : { tab: g ?? "code" }; },
}; }
