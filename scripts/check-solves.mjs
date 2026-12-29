// Plays every problem (src/solve.ts) in both of its projects: it starts
// unsolved, the good route solves it with no wrong turn on the way, and every
// wrong turn it warns about really happens when you take it. Also checks that
// every chapter ends in a problem, every word can be earned, and every text is there.
// Run after tsc: node scripts/check-solves.mjs
import { tracks } from "../public/tracks.js";
import { SOLVES, THEMES, TOOLS, buildScene, react, slipOf, themeOf, fill, mainFile } from "../public/solve.js";
import { TEXT } from "../public/solve-text.js";
import { exec, finishSolve } from "../public/engine.js";

let fails = 0, plays = 0;
const bad = (m) => { fails++; console.log(`FAIL  ${m}`); };
const time = (t, to) => (x) => x.replace(new RegExp(`^${t.key}:.*$`, "m"), `${t.key}: ${to}`);
const add = (l) => (x) => `${x.replace(/\n*$/, "\n")}${l}\n`;
const type = (file, f, di = 0) => (w) => { const d = w.repos.you.desks[di]; d.work[file] = f(d.work[file] ?? ""); };
const tool = (id, v) => (w) => { for (const s of TOOLS[id].steps(w, v, 0)) typeof s === "string" ? exec(w, s, "you", 0) : s(w); };

/* problem -> slip -> the moves that cause it */
const WRONG = {
  first: { secret: () => ["git init", "git add -A", 'git commit -m "All of it"'] },
  cat: { kept: () => ["git add -A", 'git commit -m "Changes"'], lost: () => ["git restore ."] },
  lost: {
    newer: (w) => [`git reset --hard HEAD~2`],
    adrift: (w, t) => ["git checkout HEAD~2", type(t.side, add("- x")), `git commit -am "Here"`],
  },
  send: { half: () => ["git push"] },
  laptop: { fresh: () => ["git init"] },
  behind: { refused: (w, t) => [type(t.side, add(t.extra)), `git commit -am "Add a line"`, "git push"] },
  branch: { onmain: () => ['git commit -am "Try an idea"'], gone: () => ["git restore ."] },
  review: { straight: (w, t) => ["git checkout main", `git merge ${t.branch}`, "git push"] },
  clash: {
    mine: (w, t) => ["git pull", type(t.main, (x) => x.replace(/<<<<<<< [^\n]*\n([\s\S]*?)=======\n[\s\S]*?>>>>>>> [^\n]*\n/g, "$1")), "git add -A", 'git commit -m "Settle it"', "git push"],
    marks: () => ["git pull", "git add -A", 'git commit -m "Settle it"'],
  },
  desks: { half: () => ['git commit -am "Half"'] },
  report: { bare: () => ['gh issue create --title "The time is wrong" --body ""'] },
  draft: { open: () => ['gh pr create --title "Half of it"'], merged: () => ["gh pr ready 1", "gh pr merge 1 --merge"] },
  reviewing: { waved: () => ["gh pr review 1 --approve"], soft: () => ['gh pr review 1 --comment --body "Hm, sure?"'] },
  tidy: { all: () => ["gh pr merge 1 --merge"] },
  guard: { other: () => [tool("addWorkflow", { k: "pages" }), "git add -A", 'git commit -m "Add it"', "git push"] },
  red: { still: (w, t) => [type(t.side, add("- one more")), `git commit -am "Try again"`, "git push"], merged: () => ["gh pr merge 1 --squash"] },
  two: { red: (w) => [`gh pr merge ${w.vars.bad} --squash`] },
  lock: { loose: () => [tool("ruleset", { k: "pr" })] },
  wayin: { refused: () => ["git push"] },
  online: { parked: () => ["git checkout -b page", tool("addWorkflow", { k: "pages" }), "git add -A", 'git commit -m "Publish"', "git push -u origin page"] },
  message: {
    vague: () => ['git commit -am "update"'], tense: (w, t) => [`git commit -am "Changed ${t.what}"`], nowhy: (w, t) => [`git commit -am "Move ${t.what}"`],
  },
  apart: { lumped: () => ['git commit -am "Change the time and add a line"'] },
  closes: {
    onmain: (w, t) => [type(t.main, time(t, t.albert)), 'git commit -am "Correct the time"'],
    unlinked: (w, t) => ["git checkout -b fix", type(t.main, time(t, t.albert)), 'git commit -am "Correct the time"', "git push -u origin fix", 'gh pr create --title "Correct the time"'],
  },
  leak: {
    late: () => ["git rm --cached .env", type(".gitignore", add(".env")), "git add .gitignore", 'git commit -m "Keep it out"', "git push"],
    deleted: () => ["git rm .env"],
    again: () => [tool("revoke", {}), "git add -A", 'git commit -m "New key"'],
  },
  fair: { block: () => ['gh pr review 1 --request-changes --body "Other words please"'], unsorted: () => ['gh issue create --title "The line is out of date" --body ""'] },
};
/* wrong turns you can come back from, and the way back */
const BACK = {
  "cat.kept": (w) => ["git reset HEAD~1", `git restore ${w.vars.bad}`],
  "lost.newer": (w, t) => [type(t.side, add(t.extra)), `git commit -am "Add it again"`],
  "send.half": (w, t) => [`git commit -am "Move it"`, "git push"],
  "behind.refused": () => ["git pull", "git push"],
  "branch.onmain": () => ["git reset HEAD~1", "git checkout -b idea", 'git commit -am "Try an idea"'],
  "clash.mine": (w, t) => [type(t.main, time(t, t.albert)), 'git commit -am "Use the right time"', "git push"],
  "draft.open": () => ["gh pr ready 2 --undo", "gh pr ready 1", "gh pr edit 1 --add-reviewer toby"],
  "message.vague": (w, t) => ["git reset HEAD~1", `git commit -am "Move the time" -m "Because of the ${t.key}, and ${t.reason}."`],
  "apart.lumped": (w, t) => ["git reset HEAD~1", `git add ${t.main}`, 'git commit -m "Move the time"', `git add ${t.side}`, 'git commit -m "Add a line"'],
  "closes.unlinked": () => ['gh pr edit 2 --body "Closes #1"'],
  "leak.again": () => ["git reset HEAD~1", type(".gitignore", add(".env")), "git rm --cached .env", "git add .gitignore", 'git commit -m "Keep it out"', "git push"],
  "leak.late": () => [tool("revoke", {})],
  "fair.block": () => ["gh pr review 1 --approve", 'gh issue create --title "The line is out of date" --body "" --label bug'],
};
/* routes that must, or must not, count as solved */
const ALSO = [
  ["apart", true, "a lumped commit that was reverted", (w, t) => ['git commit -am "Both"', "git revert HEAD", type(t.main, time(t, t.mine)), 'git commit -am "Move the time"', type(t.side, add(t.extra)), 'git commit -am "Add a line"']],
  ["leak", false, "the new key in the pushed history", () => [tool("revoke", {}), "git add -A", 'git commit -m "New key"', "git push", type(".gitignore", add(".env")), "git rm --cached .env", "git add .gitignore", 'git commit -m "Keep it out"', "git push"]],
  ["fair", true, "a short title", () => ["gh pr review 1 --approve", 'gh issue create --title "Old" --body "" --label bug']],
  ["message", true, "an instruction ending in s", (w, t) => [`git commit -am "Suppress the old time" -m "Because ${t.reason}."`]],
  ["lost", true, "git's own spelling of --source", (w, t) => [`git restore --source=HEAD~2 ${t.main}`, 'git commit -am "Bring the line back"'], true],
];
const play = (w, id, moves, name) => {
  for (const m of moves) {
    if (typeof m === "string") exec(w, m, "you", 0); else m(w);
    react(id, w);
  }
  return w;
};

for (const [id, s] of Object.entries(SOLVES)) for (let v = 0; v < THEMES.length; v++) {
  const at = `${id} (${THEMES[v].folder})`;
  try {
    const text = TEXT[id];
    if (!text) { bad(`${at}: no text`); continue; }
    const w = buildScene(id, v), t = themeOf(w);
    if (s.done(w, t)) bad(`${at}: already solved at the start`);
    if (slipOf(id, w)) bad(`${at}: begins in a wrong turn, ${slipOf(id, w).key}`);
    if (!(mainFile(w) in (w.repos.you?.desks[0].work ?? w.folder)) && id !== "laptop") bad(`${at}: no main file`);
    for (const x of [text.ask, text.hint, text.after, ...Object.values(text.slips)]) {
      const f = fill(x, w);
      if (/[{}]/.test(f) || /undefined/.test(f)) bad(`${at}: a gap in the text: ${f}`);
      if (/[\u2013\u2014]/.test(x)) bad(`${at}: a dash in the text: ${x}`);
    }
    for (const k of s.tools) if (!TOOLS[k]) bad(`${at}: no tool called ${k}`);
    // the good route
    const end = finishSolve(id, v);
    plays++;
    if (!s.done(end.w, t)) bad(`${at}: the good route doesn't solve it\n${end.log.map((l) => `      ${l.kind} ${l.text}`).join("\n")}`);
    for (const l of end.log) if (l.kind === "err" && !(id === "clash" && /CONFLICT/.test(l.text))) bad(`${at}: the good route hits an error: ${l.text}`);
    // the wrong turns
    const keys = s.slips.map((x) => x.key);
    if (keys.sort().join() !== Object.keys(text.slips).sort().join()) bad(`${at}: slips ${keys} and texts ${Object.keys(text.slips)} differ`);
    for (const k of keys) {
      const turn = WRONG[id]?.[k];
      if (!turn) { bad(`${at}: nothing plays the wrong turn ${k}`); continue; }
      const x = buildScene(id, v);
      play(x, id, turn(x, t));
      plays++;
      if (slipOf(id, x)?.key !== k) bad(`${at}: ${k} should show, got ${slipOf(id, x)?.key}`);
      if (s.done(x, t)) bad(`${at}: counts as solved after ${k}`);
      const way = BACK[`${id}.${k}`];
      if (way) { play(x, id, way(x, t)); plays++; if (!s.done(x, t)) bad(`${at}: no way back from ${k}, stuck on ${slipOf(id, x)?.key}`); }
    }
  } catch (e) { bad(`${at}: ${e.stack}`); }
}

for (const [id, want, what, moves] of ALSO) for (let v = 0; v < THEMES.length; v++) {
  const w = buildScene(id, v), t = themeOf(w);
  play(w, id, moves(w, t)); plays++;
  if (!!SOLVES[id].done(w, t) !== want) bad(`${id} (${THEMES[v].folder}): ${what} should ${want ? "" : "not "}solve it`);
}
{
  const w = finishSolve("online", 0).w;
  if (!w.pages?.url?.includes(THEMES[0].folder)) bad(`online: the page's address is ${w.pages?.url}`);
}

for (const t of tracks) {
  const proved = new Set(t.chapters.flatMap((c) => c.beats.filter((b) => b.solve).flatMap((b) => SOLVES[b.solve].proves)));
  const words = t.chapters.flatMap((c) => c.beats.filter((b) => b.term).map((b) => b.term[0]));
  for (const x of words) if (!proved.has(x)) bad(`${t.id}: nothing earns "${x}"`);
  for (const x of proved) if (!words.includes(x)) bad(`${t.id}: a problem proves "${x}", which no step teaches`);
  t.chapters.forEach((c, i) => { if (c.short !== "recap" && c.beats.at(-1).kind !== "solve") bad(`${t.id} ${i + 1} doesn't end in a problem`); });
}
console.log(fails ? `${fails} problem(s)` : `problems: ${Object.keys(SOLVES).length}, played ${plays} ways, all good`);
process.exitCode = fails ? 1 : 0;
