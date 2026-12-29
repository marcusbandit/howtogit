/* main.ts: the page. Lesson card on one side, the world on the other.
 *
 * The world is the three places git lives in this story: GitHub (the shared
 * copy online), your computer, and Albert's computer. Every place shows its
 * folder(s) and its line of saved versions, with one column per commit across
 * all places, so you can see at a glance who has which version.
 *
 * The world is updated in place: only the parts that changed are replaced,
 * and the change itself gets the motion (files fly into a new commit, dots
 * travel between places on push and pull), never the whole panel.
 */
import * as G from "./model.js";
import { choices, choiceKey, valueFor, picks, pickAnswer } from "./story.js";
import { exec, replayTo, finishBeat, finishSolve } from "./engine.js";
import { SOLVES, TOOLS, buildScene, fill, folderName, mainFile, react, slipOf, solveBeat } from "./solve.js";
import { TEXT, UI } from "./solve-text.js";
import { tracks, trackById, git } from "./tracks.js";
import { showIntro, introSeen, whyGithub, trackIcon } from "./intro.js";
import { renderGhPage, unmountGhPage, wireGhPage, nextGhState } from "./ghpage.js";
import { explain } from "./explain.js";
import { circlePath, linePath, elbowPath, drawOn, el, prefersReduced } from "./sketch.js";
const $ = (s) => document.querySelector(s);
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/* a quiet "explain" next to a command. It opens one shared panel beside the
 * lesson (a sheet from the bottom on phones): the command written large with
 * each part underlined and labelled, then what each part means and other ways
 * to write it. */
const tokClass = (kind, t) => kind === "program" ? "tk-prog" : kind === "command" ? "tk-sub" : kind === "flag" ? "tk-flag"
    : /^["']/.test(t) ? "tk-str" : /:\/\/|^\.\.?\/|github\.com/.test(t) ? "tk-url" : "tk-arg";
function explainHtml(cmd) {
    const e = explain(cmd);
    if (!e || e.parts.length < 2)
        return "";
    return `<button type="button" class="explain" data-explain="${esc(cmd).replace(/"/g, "&quot;")}" aria-haspopup="dialog">explain</button>`;
}
function explainPanelHtml(cmd) {
    const e = explain(cmd);
    return `
    <div class="xp__cmd" aria-label="${esc(cmd).replace(/"/g, "&quot;")}">${e.parts.map((p) => `<span class="xp__part xp__part--${p.kind}"><code class="${tokClass(p.kind, p.t)}">${esc(p.t)}</code><i>${p.kind}</i></span>`).join("")}</div>
    <div class="xp__cols">
      <section class="xp__col">
        <h4>What each part means</h4>
        <dl class="xp__list">${e.parts.map((p) => `<div><dt><code class="${tokClass(p.kind, p.t)}">${esc(p.t)}</code></dt><dd>${esc(p.means)}</dd></div>`).join("")}</dl>
      </section>
      <section class="xp__col">
        ${e.also.length ? `<h4>Other ways to write it</h4>
        <dl class="xp__list xp__list--also">${e.also.map((a) => `<div><dt><code>${a.cmd.startsWith("git") || a.cmd.startsWith("gh") ? hl(a.cmd) : esc(a.cmd)}</code></dt><dd>${esc(a.means)}</dd></div>`).join("")}</dl>` : ""}
        ${e.flags ? `<p class="xp__note">A <b>flag</b> starts with a dash and changes how a command behaves. One dash is the short form (<code>-m</code>), two dashes the long one (<code>--message</code>). Some flags take a <b>value</b> right after them.</p>` : ""}
        ${e.docs ? `<a class="xp__more" href="${esc(e.docs)}" target="_blank" rel="noopener">Read the official manual for this command ↗</a>` : ""}
      </section>
    </div>`;
}
let xpTimer = 0;
let xpFor = null;
function openExplain(trigger, pinned) {
    const panel = $("#xp");
    window.clearTimeout(xpTimer);
    if (xpFor !== trigger)
        panel.querySelector(".xp__body").innerHTML = explainPanelHtml(trigger.dataset.explain);
    xpFor = trigger;
    document.querySelectorAll(".explain.is-open").forEach((x) => x.classList.toggle("is-open", x === trigger));
    trigger.classList.add("is-open");
    panel.hidden = false;
    panel.classList.toggle("is-pinned", pinned);
    placeExplain(trigger);
    requestAnimationFrame(() => panel.classList.add("is-in"));
}
function closeExplain(soon = false) {
    const panel = $("#xp");
    window.clearTimeout(xpTimer);
    const go = () => { panel.classList.remove("is-in", "is-pinned"); panel.hidden = true; xpFor?.classList.remove("is-open"); xpFor = null; };
    if (soon)
        xpTimer = window.setTimeout(go, 160);
    else
        go();
}
/* desktop: beside the lesson card, level with the command, kept on screen.
 * phones: a sheet along the bottom (placed by CSS) */
function placeExplain(trigger) {
    const panel = $("#xp");
    if (window.innerWidth < 900) {
        panel.style.left = panel.style.top = "";
        return;
    }
    const card = $("#lesson").getBoundingClientRect(), row = trigger.closest(".cmd-row").getBoundingClientRect();
    const w = Math.min(640, window.innerWidth - card.right - 40);
    const roomRight = w >= 440;
    panel.style.width = `${roomRight ? w : card.width}px`;
    const left = roomRight ? card.right + 18 : card.left;
    const h = panel.offsetHeight;
    const top = roomRight ? Math.max(76, Math.min(row.top - 18, window.innerHeight - h - 16)) : Math.min(row.bottom + 8, window.innerHeight - h - 16);
    panel.style.left = `${left}px`;
    panel.style.top = `${Math.max(76, top)}px`;
    panel.style.setProperty("--arrow-y", `${Math.max(18, Math.min(h - 18, row.top + row.height / 2 - Math.max(76, top)))}px`);
    panel.classList.toggle("is-below", !roomRight);
}
/* syntax colours for a command line: the program, what it should do, flags,
 * quoted text, addresses and paths, and everything else (names, ids) */
function hl(cmd) {
    const parts = cmd.match(/"[^"]*"|'[^']*'|\S+|\s+/g) ?? [];
    let word = 0;
    return parts.map((t) => {
        if (/^\s+$/.test(t))
            return t;
        word++;
        const cls = word === 1 ? "tk-prog"
            : word === 2 || (word === 3 && /^(remote|worktree|pr)$/.test(parts.filter((x) => !/^\s+$/.test(x))[1] ?? "")) ? "tk-sub"
                : /^["']/.test(t) ? "tk-str"
                    : /^-/.test(t) ? "tk-flag"
                        : /:\/\/|^\.\.?\/|\.git$|github\.com/.test(t) ? "tk-url"
                            : "tk-arg";
        return `<span class="${cls}">${esc(t)}</span>`;
    }).join("");
}
/* ------------------------------------------------------------------ state */
/* progress is kept per track; the git track keeps its old key, so saves from
 * before there were tracks still load. TRACK_KEY remembers the track you are on. */
const TRACK_KEY = "htg-track", MODE_KEY = "htg-mode";
const keyOf = (t) => (t.id === "git" ? "htg-story-2" : `htg-story-2-${t.id}`);
let track = git;
let chapters = track.chapters;
let w = G.freshWorld();
let ci = 0, bi = 0;
let mode = "buttons";
let log = [];
let beatDone = false;
let termDesk = 0;
let justDone = false;
let instant = true; // draw without animation (first paint, jumps)
let history = []; // where you've been, so Back can return there exactly
/* problems (solve.ts) play in a project of their own: `outer` keeps the story's
 * world meanwhile. `aided` is set by a slip, a hint or being shown */
let outer = null;
let review = null;
let aided = false;
let hinted = false;
let skills = {};
let seed = Math.floor(Math.random() * 1e9); // the order answers show in, kept with your progress
let openTool = null;
let toolVals = {};
/* the GitHub page (tracks past git): which tab and what is open. ghBefore is
 * the world as it was before the action being drawn, so the page can turn to
 * where the change happened */
let ghState = { tab: "code" };
let ghBefore = null;
function save() {
    try {
        localStorage.setItem(keyOf(track), JSON.stringify({ w, ci, bi, mode, log, beatDone, choices, outer, review, aided, hinted, skills, seed, prior: review?.from === "deck" ? history[history.length - 1] : undefined }));
        localStorage.setItem(TRACK_KEY, track.id);
        localStorage.setItem(MODE_KEY, mode);
    }
    catch { /* private mode */ }
}
/* keepMode: switching tracks keeps the mode you are using now */
function load(keepMode = false) {
    try {
        const raw = localStorage.getItem(keyOf(track));
        if (!raw)
            return false;
        const s = JSON.parse(raw);
        if (!chapters[s.ci]?.beats[s.bi])
            return false;
        skills = s.skills ?? {};
        seed = s.seed ?? seed;
        outer = s.outer ?? null;
        review = s.review ?? null;
        aided = !!s.aided;
        hinted = !!s.hinted;
        if (s.prior)
            history = [s.prior]; // the step you left to practise
        ({ w, ci, bi, log, beatDone } = s);
        Object.assign(choices, s.choices ?? {});
        if (!keepMode)
            mode = s.mode ?? "buttons";
        return true;
    }
    catch {
        return false;
    }
}
const savedOf = (t) => {
    try {
        const s = JSON.parse(localStorage.getItem(keyOf(t)) ?? "null");
        return s && t.chapters[s.ci]?.beats[s.bi] ? s : null;
    }
    catch {
        return null;
    }
};
const beat = () => (review ? solveBeat(review.id) : chapters[ci].beats[bi]);
/* acts that look the same in every mode: Albert or Toby doing something, or a happening like the cat */
const isWatch = (a) => a.who === "albert" || a.who === "toby" || a.ai === "";
const beatDesk = () => beat().desk ?? 0;
const flatOf = (t) => t.chapters.flatMap((c, i) => c.beats.map((b, j) => ({ c: i, b: j, beat: b })));
let PR_CHAPTER = chapters.findIndex((c) => c.short === "pull request");
let flat = flatOf(track);
const flatIndex = (c, b) => flat.findIndex((x) => x.c === c && x.b === b);
/* a track whose last chapter is a recap ends with every word you earned */
const isRecap = (ch) => ch?.short === "recap";
const atRecap = () => ci === chapters.length - 1 && isRecap(chapters[ci]);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function setTrack(t) {
    track = t;
    chapters = t.chapters;
    flat = flatOf(t);
    PR_CHAPTER = chapters.findIndex((c) => c.short === "pull request");
    allTerms = flat.filter((x) => x.beat.term).map((x) => x.beat.term);
    document.body.dataset.track = t.id;
}
/* ----------------------------------------------------------- problems */
/* which of its two projects a problem plays in: the other one each time */
const variantOf = (id) => skills[id]?.n ?? 0;
/* back to the story's world, as it was before the problem */
function leaveScene() {
    if (outer === null)
        return;
    w = JSON.parse(outer);
    outer = null;
    ghState = { tab: "code" };
}
const lastReal = () => (isRecap(chapters[chapters.length - 1]) ? chapters.length - 2 : chapters.length - 1);
/* solved: without a slip or help its words are yours, otherwise it comes back
 * two chapters on (or before the end, whichever is first) */
function record(id) {
    const s = (skills[id] ?? (skills[id] = { n: 0, solo: false, due: null }));
    s.n++;
    if (!aided) {
        s.solo = true;
        s.due = null;
    }
    else if (review)
        s.due = null; // it came back once; from here on it's yours to practise
    else if (!s.solo)
        s.due = Math.min(ci + 2, lastReal());
}
const dueNow = () => Object.entries(skills).filter(([, s]) => s.due !== null && s.due <= ci).sort((a, b) => a[1].due - b[1].due)[0]?.[0];
/* the problem that earns a word */
const solveFor = (term) => flat.map((x) => x.beat.solve).find((id) => id && SOLVES[id].proves.includes(term));
function practise(id) {
    if (review?.from !== "deck")
        history.push(snap()); // from one to the next still ends where you began
    leaveScene();
    goto(ci, bi, { review: { id, from: "deck" } });
}
function restartScene() {
    const id = beat().solve;
    if (!id || beatDone)
        return;
    w = buildScene(id, Number(w.vars.theme));
    log = [];
    termDesk = 0;
    openTool = null;
    ghState = { tab: "code" };
    instant = true;
    renderAll();
    instant = false;
    save();
}
/* give up on it for now: the good route, played from the start */
function showMe() {
    const id = beat().solve;
    if (!id || beatDone)
        return;
    aided = true;
    actN++;
    const before = JSON.stringify(w);
    const done = finishSolve(id, Number(w.vars.theme));
    w = done.w;
    w.vars.shown = "1";
    log = done.log.map((l) => ({ ...l, act: actN }));
    openTool = null;
    ghBefore = before;
    afterChange();
}
/* ------------------------------------------------------------ running */
/* Undo takes back the last thing you did in this step (a lesson rewind, not a
 * git command): before each action the step's state is kept, Undo restores it */
let undoStack = [];
const canUndo = () => undoStack.length > 0 || (beatDone && beat().kind !== "next");
const snap = () => ({ ci, bi, w: JSON.stringify(w), log: JSON.stringify(log), beatDone, outer, review, aided, hinted });
const keepForUndo = () => {
    ghBefore = JSON.stringify(w);
    undoStack.push({ w: ghBefore, log: JSON.stringify(log), beatDone });
    if (undoStack.length > 30)
        undoStack.shift();
};
function undo() {
    const was = undoStack.pop();
    if (!was && !canUndo())
        return;
    clearSelection();
    if (was) {
        w = JSON.parse(was.w);
        log = JSON.parse(was.log);
        beatDone = was.beatDone;
    }
    else {
        // nothing remembered (after a reload): the step as it was when you arrived
        w = replayTo(track, ci, bi);
        log = [];
        beatDone = beat().kind === "next";
    }
    termDesk = beatDesk();
    ghState = nextGhState(ghState, null, w, beat().ghTab);
    renderWorld();
    renderLesson();
    renderDeck();
    save();
}
let actN = Date.now(); // numbers each action (a clock start keeps it unique across reloads), so the hood can show just the latest one
function runSteps(act, vals) {
    keepForUndo();
    actN++;
    const who = act.who ?? "you";
    const deskI = who === "you" ? (mode === "command" || beat().solve ? termDesk : beatDesk()) : 0;
    flushWorld();
    const before = snapshotFx();
    let ok = true;
    const startKey = worldKey(w);
    for (const s of act.steps(w, vals)) {
        if (typeof s === "string") {
            log.push({ kind: "cmd", text: s, who, act: actN });
            const r = exec(w, s, who, deskI);
            if (r.out)
                log.push({ kind: r.ok ? "out" : "err", text: r.out, who });
            focusPlace = placeFor(s, who);
            if (!r.ok) {
                ok = false;
                break;
            }
        }
        else {
            const note = s(w);
            if (note)
                log.push({ kind: "note", text: note, who });
        }
    }
    if (ok && worldKey(w) !== startKey)
        ranActs.add(act);
    if (worldKey(w) === startKey)
        focusPlace = null; // nothing changed: stay where you are
    if (ok)
        markArrivals(before, who);
    afterChange();
    celebrate(before, ok, who);
    return ok;
}
/* an act you already ran in this step that would change nothing if pressed
 * again shows as done, so a two-button step reads "1 done, now the next" */
const ranActs = new Set();
const worldKey = (x) => JSON.stringify([x.commits, x.repos, x.prs, x.issues, x.labels, x.runs, x.rules, x.pages]);
const spentMemo = new Map();
function spent(a) {
    if (!ranActs.has(a) || a.pick)
        return false;
    const ai = (beat().acts ?? []).indexOf(a);
    const vals = {};
    a.inputs?.forEach((inp) => (vals[inp.key] = valueFor(beat(), ai, inp, w)));
    const k = worldKey(w);
    const memo = `${ai}|${JSON.stringify(vals)}|${k}`;
    if (spentMemo.has(memo))
        return spentMemo.get(memo);
    const t = G.clone(w);
    const deskI = beatDesk();
    for (const s of a.steps(t, vals)) {
        if (typeof s !== "string") {
            s(t);
            continue;
        }
        if (!exec(t, s, a.who ?? "you", deskI).ok)
            break;
    }
    const out = worldKey(t) === k;
    if (spentMemo.size > 50)
        spentMemo.clear();
    spentMemo.set(memo, out);
    return out;
}
function runTyped(line) {
    if (!line.trim())
        return;
    keepForUndo();
    actN++;
    flushWorld();
    const before = snapshotFx();
    const startKey = worldKey(w);
    const entry = { kind: "cmd", text: line.trim(), who: "you", act: actN };
    log.push(entry);
    const steps = taskSteps();
    const r = exec(w, line, "you", termDesk);
    entry.ok = r.ok;
    if (r.out === "\f")
        log.forEach((l) => (l.hide = true)); // clear wipes the screen, not your progress
    else if (r.out)
        log.push({ kind: r.ok ? "out" : "err", text: r.out, who: "you" });
    const c = coach(line.trim(), r, steps);
    if (c)
        log.push({ kind: "coach", text: c.text, good: c.good, who: "you" });
    if (r.desk !== undefined)
        termDesk = r.desk;
    // a command that changed nothing (git status, a typo) keeps you at the terminal
    focusPlace = r.ok && worldKey(w) !== startKey ? placeFor(line, "you") : null;
    if (r.ok)
        markArrivals(before, "you");
    afterChange();
    celebrate(before, r.ok);
}
/* which place a command changes, so the page can bring it into view */
let focusPlace = null;
function placeFor(cmd, who) {
    if (who === "albert")
        return "albert";
    if (who === "toby")
        return "github"; // Toby only works on GitHub
    if (/^gh\s|^git\s+push\b/.test(cmd))
        return "github";
    return "you";
}
function showPlace(id) {
    if (!id)
        return;
    const p = document.querySelector(`.place--${id}`);
    if (!p)
        return;
    const r = p.getBoundingClientRect();
    const topH = $(".top").getBoundingClientRect().height;
    if (r.top >= topH && r.top + Math.min(r.height, 320) <= window.innerHeight)
        return;
    p.scrollIntoView({ block: "start", behavior: prefersReduced ? "auto" : "smooth" });
}
function afterChange() {
    const id = beat().solve;
    // Albert and Toby answer what you did
    if (id && !beatDone)
        react(id, w, (text, who) => log.push({ kind: "cmd", text, who, act: actN }));
    // in a problem the page follows what changed, wherever that is
    if (track.id !== "git")
        ghState = nextGhState(ghState, ghBefore ? JSON.parse(ghBefore) : null, w, id ? undefined : beat().ghTab);
    ghBefore = null;
    if (focusPlace && (focusPlace === "you" || w.repos[focusPlace]))
        phoneTab = focusPlace;
    if (!beatDone && beat().done(w)) {
        beatDone = true;
        justDone = true;
        w.vars[`learned:${beat().id}`] = "1";
        beat().onDone?.(w);
        if (id)
            record(id);
    }
    else if (id && !beatDone) {
        const s = slipOf(id, w);
        if (s && !s.soft)
            aided = true;
    }
    else if (beatDone && beat().live && !beat().done(w))
        beatDone = false;
    // phones: the graph is usually below the screen. The card shows the result
    // first, the page glides to the graph, and only then does the graph change,
    // so HEAD moving and new versions landing happen where you can see them
    const strip = narrow() && focusPlace && !instant && !prefersReduced
        ? document.querySelector(`.place[data-place="${focusPlace}"] .strip`) : null;
    if (strip) {
        // the page glide is the motion here; the card snaps so the glide starts at once
        skipEase = true;
        renderLesson();
        skipEase = false;
        renderTabs();
        worldPending = true;
        worldReady = (async () => {
            try {
                await Promise.all($("#lesson").getAnimations().map((m) => m.finished.catch(() => undefined)));
                await bringIntoView(overview(), strip);
            }
            finally {
                flushWorld();
                armBackUp();
            }
        })();
    }
    else {
        renderWorld();
        renderLesson();
        worldReady = Promise.resolve();
    }
    renderDeck();
    save();
    if (window.innerWidth >= 860)
        showPlace(focusPlace);
    lastPlace = focusPlace ?? lastPlace;
    focusPlace = null;
}
let lastPlace = null;
let worldReady = Promise.resolve();
// a phone's world render waits for the page glide; the next action (or the
// glide's end) draws it at once, so nothing ever reads a stale graph
let worldPending = false;
function flushWorld() {
    if (!worldPending)
        return;
    worldPending = false;
    renderWorld();
}
/* phones show one place at a time, picked with tabs; a step's change switches
 * to the place it happened in, and a dot marks any other place that changed */
let phoneTab = "you";
const seenSig = new Map();
const placeSig = (id) => JSON.stringify(w.repos[id] ?? null) + (id === "github" ? JSON.stringify([w.prs, w.issues, w.runs, w.rules, w.pages]) : "");
const narrow = () => window.innerWidth <= 860;
function showTab(id, scroll = false) {
    phoneTab = id;
    renderTabs();
    if (scroll)
        $("#world").scrollIntoView({ block: "start", behavior: prefersReduced ? "auto" : "smooth" });
}
function renderTabs() {
    const root = $("#world");
    const present = ["github", "you", "albert"].filter((id) => id === "you" || !!w.repos[id]);
    if (!present.includes(phoneTab))
        phoneTab = "you";
    const name = { github: "GitHub", you: "Your computer", albert: "Albert's" };
    const sig = new Map(present.map((id) => [id, placeSig(id)]));
    if (instant)
        present.forEach((id) => seenSig.set(id, sig.get(id)));
    seenSig.set(phoneTab, sig.get(phoneTab));
    setPart(root.querySelector(".world__tabs"), present.length < 2 ? "" : present.map((id) => `<button type="button" role="tab" class="wtab wtab--${id}" data-tab="${id}" aria-selected="${id === phoneTab}">
      <span class="ico ${id === "github" ? "ico--cloud" : "ico--laptop"}" aria-hidden="true"></span>${name[id]}${seenSig.get(id) !== sig.get(id) ? `<span class="wtab__dot" aria-label="changed"></span>` : ""}</button>`).join(""));
    root.querySelectorAll(".place[data-place]").forEach((p) => p.classList.toggle("is-shown", p.dataset.place === phoneTab));
}
/* ------------------------------------------------------------ navigation */
function arrive() {
    undoStack = [];
    ranActs.clear();
    beatDone = false;
    lastPlace = null;
    delete w.vars.rejected; // a beat only counts a rejected push that happened during it
    delete w.vars.ruleRejected; // or one a rule refused
    delete w.vars.sawLog; // likewise a git log
    termDesk = beatDesk();
    // phones: a step about a GitHub page opens on the GitHub tab (an edit
    // happens on your computer, so it stays there)
    if (beat().ghTab && w.repos.github && beat().kind !== "edit" && beat().kind !== "resolve")
        phoneTab = "github";
    log = [];
    openTool = null;
    aided = hinted = false;
    const id = beat().solve;
    if (id) {
        outer = JSON.stringify(w);
        w = buildScene(id, variantOf(id));
        ghState = { tab: "code" };
        phoneTab = "you";
        return;
    }
    if (beat().kind === "next")
        beatDone = true;
    if (beat().done(w) && beat().kind !== "next")
        beatDone = true;
}
function goto(c, b, opts = {}) {
    clearSelection();
    const swap = outer !== null;
    if (opts.replay) {
        outer = null;
        w = replayTo(track, c, b);
        history = [];
    }
    else
        leaveScene();
    review = opts.review ?? null;
    ci = c;
    bi = b;
    arrive();
    // another project on the table is not something that happened in this one
    instant = !!opts.replay || swap || !!beat().solve;
    renderAll();
    instant = false;
    save();
    $("#lesson").scrollTop = 0;
    if (opts.replay || window.innerWidth < 900)
        window.scrollTo({ top: 0, behavior: prefersReduced ? "auto" : "smooth" });
}
const clearSelection = () => { try {
    getSelection()?.removeAllRanges();
}
catch { /* nothing selected */ } };
function next() {
    clearSelection();
    if (review?.from === "deck")
        return back(); // practised: on with the step you left
    history.push(snap());
    if (history.length > 80)
        history.shift();
    if (!review && bi + 1 < chapters[ci].beats.length)
        return goto(ci, bi + 1);
    const due = dueNow();
    if (due)
        goto(ci, bi, { review: { id: due, from: "flow" } });
    else if (ci + 1 < chapters.length)
        goto(ci + 1, 0);
}
function restore(was) {
    ({ ci, bi, outer, review, aided, hinted, beatDone } = was);
    w = JSON.parse(was.w);
    log = JSON.parse(was.log);
    termDesk = beatDesk();
    openTool = null;
    ghState = { tab: "code" };
}
/* a step there's no record of, done the typical way */
function showDone(c, b) {
    ci = c;
    bi = b;
    review = null;
    openTool = null;
    hinted = false;
    const id = flat[flatIndex(c, b)].beat.solve;
    aided = !!id && !skills[id]?.solo; // being shown it earns nothing
    const done = id ? finishSolve(id, 0) : finishBeat(track, c, b);
    outer = id ? JSON.stringify(replayTo(track, c, b)) : null;
    w = done.w;
    if (aided)
        w.vars.shown = "1";
    log = done.log;
    beatDone = true;
    termDesk = beatDesk();
    ghState = { tab: "code" };
}
/* Back returns to the step before, exactly as you left it (finished, with
 * what you typed). After a reload or a chapter jump there is no record, so
 * the step before is rebuilt the typical way and shown finished. */
function back() {
    clearSelection();
    undoStack = [];
    const was = history.pop();
    if (was)
        restore(was);
    else if (review?.from === "deck")
        return goto(ci, bi, { replay: true }); // practising, then a reload
    else {
        // from a problem that came back, the step before is the chapter's last
        const i = flatIndex(ci, bi) - (review ? 0 : 1);
        if (i < 0)
            return;
        showDone(flat[i].c, flat[i].b);
    }
    instant = true;
    renderAll();
    instant = false;
    save();
}
/* jump to a step in this chapter from the progress bar. Going back restores it
 * exactly as you left it when there's a record; otherwise it's rebuilt the
 * typical way (finished when it's behind you, fresh when it's ahead). */
function jumpBeat(i) {
    clearSelection();
    undoStack = [];
    if (i === bi && !review)
        return;
    if (i <= bi) {
        const k = history.map((h) => h.ci === ci && h.bi === i && !h.review).lastIndexOf(true);
        if (k >= 0) {
            const was = history[k];
            history = history.slice(0, k);
            restore(was);
        }
        else {
            showDone(ci, i);
            history = [];
        }
        instant = true;
        renderAll();
        instant = false;
        save();
        return;
    }
    history.push(snap());
    outer = review = null;
    w = replayTo(track, ci, i);
    bi = i;
    arrive();
    instant = true;
    renderAll();
    instant = false;
    save();
}
/* ---------------------------------------------------------------- render */
function renderAll() {
    ghState = nextGhState(ghState, null, w, beat().ghTab);
    renderChapters();
    renderMode();
    renderWorld();
    renderLesson();
    renderDeck();
}
function renderChapters() {
    $("#track-btn").innerHTML = `${trackIcon(track.id)}<span class="track-pill__t">${esc(track.title)}</span><span class="track-pill__s">${esc(track.short)}</span><span class="chap-pill__caret" aria-hidden="true"></span>`;
    const nav = $("#chapters");
    nav.innerHTML = chapters.map((c, i) => `
    <button type="button" class="chap ${i === ci ? "is-now" : ""} ${i < ci ? "is-done" : ""}" data-ch="${i}" ${i === ci ? 'aria-current="step"' : ""} title="${esc(c.title)}">
      <span class="chap__n">${i < ci ? "✓" : i + 1}</span><span class="chap__t">${esc(c.short)}</span>
    </button>`).join("");
    nav.querySelector(".is-now")?.scrollIntoView({ block: "nearest", inline: "center" });
    // phones: one pill in the header, the list lives in a sheet
    $("#chap-pill").innerHTML = `<span class="chap-pill__n">${ci + 1}/${chapters.length}</span><span class="chap-pill__t">${esc(chapters[ci].title)}</span><span class="chap-pill__caret" aria-hidden="true"></span>`;
    $("#chap-list").innerHTML = chapters.map((c, i) => `
    <li><button type="button" class="sheet__chap ${i === ci ? "is-now" : ""} ${i < ci ? "is-done" : ""}" data-ch="${i}" ${i === ci ? 'aria-current="step"' : ""}>
      <span class="chap__n">${i < ci ? "✓" : i + 1}</span><span class="sheet__chap-t"><b>${esc(c.title)}</b>${c.goal ? `<span>${esc(c.goal)}</span>` : ""}</span>
    </button></li>`).join("");
}
function renderMode() {
    document.querySelectorAll("#mode [data-mode], #menu [data-mode]").forEach((b) => {
        b.setAttribute("aria-checked", String(b.dataset.mode === mode));
    });
    document.body.dataset.mode = mode;
}
/* "you are here" becomes HEAD from the first time you move it yourself */
const headKnown = () => met().has("HEAD") || w.vars.movedHead === "1";
/* a word is met in the step that names it, and earned by solving a problem
 * with it: no slip, no hint */
function earned() {
    return new Set(Object.entries(skills).filter(([, s]) => s.solo).flatMap(([id]) => SOLVES[id]?.proves ?? []));
}
function met() {
    const now = flatIndex(ci, bi);
    const s = new Set();
    // a word stays earned once its step was done, even if you wander off again
    flat.forEach((x, i) => { if (x.beat.term && (i < now || (i === now && (beatDone || w.vars[`learned:${x.beat.id}`] === "1"))))
        s.add(x.beat.term[0]); });
    return s;
}
let allTerms = flat.filter((x) => x.beat.term).map((x) => x.beat.term);
let lastEarned = -1;
function renderDeck() {
    const n = earned().size;
    const btn = $("#deck-btn");
    btn.innerHTML = `<span class="deck__ico" aria-hidden="true"></span><span class="deck__n">${n}</span><span class="deck__of">/ ${allTerms.length}</span><span class="deck__label">${esc(track.word)} words</span>`;
    if (lastEarned >= 0 && n > lastEarned && !instant) {
        btn.classList.remove("pop");
        void btn.offsetWidth;
        btn.classList.add("pop");
    }
    lastEarned = n;
}
function openDeck() {
    const got = earned(), seen = met();
    $("#deck-title").textContent = `Your ${track.word} words`;
    $("#deck-list").innerHTML = allTerms.map(([k, v]) => got.has(k)
        ? `<li class="card-word"><b>${k}</b><p>${v}</p></li>`
        : seen.has(k) ? `<li class="card-word is-met"><b>${k}</b><p>${v}</p>${practiseHtml(k)}</li>`
            : `<li class="card-word is-locked"><b>?</b><p>${UI.locked}</p></li>`).join("");
    $("#deck").showModal();
}
/* a word you've met but not earned: its problem again, once you've been there */
function practiseHtml(term) {
    const id = solveFor(term);
    const been = !!id && (!!skills[id] || flat.findIndex((x) => x.beat.solve === id) < flatIndex(ci, bi));
    return `<p class="met"><span>${UI.met}</span>${been ? `<button type="button" class="btn btn--ghost btn--small" data-practise="${id}">${UI.practise}</button>` : ""}</p>`;
}
function renderLesson() {
    const b = beat(), ch = chapters[ci];
    const total = ch.beats.length;
    const isLast = atRecap() && !review; // practising from the recap is not the recap
    // a track that ends without a recap starts over from its last step
    const atEnd = !isLast && ci === chapters.length - 1 && bi === total - 1;
    const lastOfChapter = bi === total - 1 && !isLast;
    const more = review?.from === "deck" || (lastOfChapter && !!dueNow()); // Next is not the next chapter yet
    const after = beatDone && b.after && !w.vars.shown ? b.after(w) : ""; // no "you did it" for being shown
    const fresh = justDone && !instant;
    const atStart = flatIndex(ci, bi) === 0;
    const box = $("#lesson");
    const oldH = box.getBoundingClientRect().height;
    box.innerHTML = `
    <p class="kicker"><span>Chapter ${ci + 1} of ${chapters.length}</span> <b>${esc(ch.title)}</b></p>
    ${ch.goal ? `<p class="goal">Goal: ${esc(ch.goal)}</p>` : ""}
    <nav class="beats" aria-label="steps in this chapter">${ch.beats.map((_, i) => `<button type="button" class="beat ${b.solve && !review && i === bi ? "is-solve" : ""} ${i < bi || review?.from === "flow" || (i === bi && beatDone && !review) ? "done" : i === bi ? "now" : ""}" data-beat="${i}" aria-label="Step ${i + 1}" ${i === bi && !review ? 'aria-current="step"' : ""}></button>`).join("")}</nav>
    ${b.solve ? `<p class="turn">${review ? UI.again : UI.tag}</p>` : ""}
    <div class="say">${b.say(w)}</div>
    ${isLast ? recapHtml() : ""}
    ${b.kind === "next" ? "" : `<div class="do">${doHtml(b)}</div>`}
    ${b.solve && beatDone ? wonHtml(b.solve) : ""}
    ${after || (beatDone && b.term) ? `<div class="after ${fresh ? "is-new" : ""}">
        ${after ? `<p class="after__text"><span class="tick" aria-hidden="true">✓</span> ${after}</p>` : ""}
        ${lastPlace ? `<button type="button" class="see" data-see="${lastPlace}">See what changed ↓</button>` : ""}
        ${b.term ? `<div class="term"><span class="term__k">${esc(cap(track.word))} word</span><b class="term__w">${b.term[0]}</b><p>${b.term[1]}</p></div>` : ""}
      </div>` : ""}
    ${beatDone && b.more ? `<div class="more">${b.more.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${a}</p></details>`).join("")}</div>` : ""}
    ${beatDone && lastOfChapter && !more && ch.goal ? `<div class="chapter-done ${fresh ? "is-new" : ""}"><span class="star" aria-hidden="true">★</span><div><b>Chapter ${ci + 1} done</b><p>You can now ${esc(ch.goal)}.</p></div></div>` : ""}
    <div class="lesson__nav">
      <button type="button" class="btn btn--ghost btn--back" data-back ${atStart ? "disabled" : ""}><span aria-hidden="true">←</span> Back</button>
      ${b.solve ? `<button type="button" class="btn btn--ghost btn--undo" data-restart-scene ${(log.length || w.vars.typed) && !beatDone ? "" : "disabled"}><span aria-hidden="true">↶</span> ${UI.restart}</button>`
        : `<button type="button" class="btn btn--ghost btn--undo" data-undo ${canUndo() ? "" : "disabled"} title="Take back what you just did in this step, to try it again. This rewinds the lesson; it isn't a git command."><span aria-hidden="true">↶</span> Undo</button>`}
      ${isLast || (atEnd && beatDone) ? `<button type="button" class="btn btn--next" data-restart>Start over</button>` : `
      ${b.solve ? "" : `<span class="step-of">${bi + 1} / ${total}</span>`}
      <button type="button" class="btn btn--next" data-next ${beatDone ? "" : "disabled"}>${bi + 1 < total || more ? "Next" : "Next chapter"} <span aria-hidden="true">→</span></button>`}
    </div>`;
    wireLesson();
    checkBackUp();
    easeHeight(box, oldH);
    if (xpFor && !document.body.contains(xpFor))
        closeExplain();
    const term = box.querySelector(".term__out");
    if (term)
        term.scrollTop = term.scrollHeight;
    if (b.solve && !beatDone && !instant)
        box.querySelector(".slip")?.scrollIntoView({ block: "nearest", behavior: prefersReduced ? "auto" : "smooth" });
    if (beatDone && justDone) {
        justDone = false;
        // steps you click around in (live) keep still; others bring the result into view
        // (on a phone, a change to a place scrolls to its graph instead, once, so nothing fights)
        if (!b.live && !(narrow() && focusPlace))
            box.querySelector(".after")?.scrollIntoView({ block: "nearest", behavior: prefersReduced ? "auto" : "smooth" });
    }
    if (beatDone) {
        const nb = box.querySelector("[data-next]");
        if (nb && document.activeElement?.closest("#lesson") && !document.activeElement.matches("input"))
            nb.focus({ preventScroll: true });
    }
}
function inputsHtml(a, ai) {
    return (a.inputs ?? []).map((inp) => `
    <label class="field"><span>${esc(inp.label)}</span>
      ${(inp.max ?? 60) > 80
        // room for a few sentences (a description): a box that wraps
        ? `<textarea data-act="${ai}" data-key="${inp.key}" rows="${Math.min(6, Math.max(2, Math.ceil(valueFor(beat(), ai, inp, w).length / 34)))}" maxlength="${inp.max}" ${beatDone ? "disabled" : ""}>${esc(valueFor(beat(), ai, inp, w))}</textarea>`
        : `<input type="text" data-act="${ai}" data-key="${inp.key}" value="${esc(valueFor(beat(), ai, inp, w))}" maxlength="${inp.max ?? 60}" ${beatDone ? "disabled" : ""} />`}</label>`).join("");
}
/* the "do" area: what you press or type, depending on the mode */
function doHtml(b) {
    if (b.kind === "edit") {
        const files = b.edit.files;
        const d = w.repos.you?.desks[b.desk ?? 0];
        return `<div class="acts acts--row">${files.map((f) => `<button type="button" class="btn btn--file" data-open="${f}" data-desk="${b.desk ?? 0}">Open ${f}</button>`).join("")}</div>
      ${beatDone ? "" : `<p class="hint">Type your change, then <b>Save file</b>. Editing works the same in every tool${d && b.desk ? `. This is the copy in <b>${esc(d.path.replace("~/", ""))}</b>` : ""}.</p>`}`;
    }
    if (b.kind === "resolve") {
        return `<button type="button" class="btn btn--file" data-open="${mainFile(w)}" data-desk="0">Open ${mainFile(w)}</button>`;
    }
    if (b.solve)
        return solveHtml(b.solve);
    if (b.kind === "choose")
        return chooseHtml(b);
    const acts = b.acts ?? [];
    const watch = acts.filter(isWatch);
    const mine = acts.filter((a) => !watch.includes(a));
    let html = "";
    if (watch.length) {
        html += `<div class="acts acts--row">${watch.map((a) => `<button type="button" class="btn ${a.who === "albert" ? "btn--friend" : a.who === "toby" ? "btn--toby" : "btn--event"}" data-run="${acts.indexOf(a)}" ${beatDone ? "disabled" : ""}>${esc(a.label)}</button>`).join("")}</div>`;
    }
    if (mine.length) {
        if (mode === "buttons")
            html += buttonsHtml(mine, acts);
        if (mode === "command")
            html += commandHtml();
        if (mode === "ai")
            html += aiHtml(mine);
    }
    const picks = (b.acts ?? []).some((a) => a.pick === "commit");
    // a step's status line (a picker shows its own beside the history)
    const st = !picks && b.status ? b.status(w) : "";
    if (st)
        html += `<p class="status" aria-live="polite">${st}</p>`;
    if ((picks && mode !== "buttons") || (!picks && log.some((l) => l.kind === "cmd" && /^git\s+log\b/.test(l.text))))
        html += historyHtml();
    if (mode !== "command")
        html += hoodHtml();
    if (watch.length && mode === "command")
        html += termHtml(true);
    return html;
}
/* a finished act says what it did ("Commit" becomes "Committed"), so a step
 * with several acts never ends as a stack of the same word */
const DONE_AS = {
    "New branch": "Branch made",
    "Show history": "History shown",
    "Show the checks": "Checks shown",
    "Show the failed step's log": "Log shown",
    "Let the cat walk over report.md": "The cat walked over report.md",
    "Ready for review": "Marked ready for review",
    "Open": "Opened",
    "Assign yourself": "Assigned to you",
    "Assign Albert": "Assigned to Albert",
};
const DONE_VERB = [
    [/^Squash and merge\b/, "Squashed and merged"], [/^Stage (.+) and commit$/, "Committed"],
    [/^Check out\b/, "Checked out"], [/^Create\b/, "Created"], [/^Commit\b/, "Committed"], [/^Comment\b/, "Commented"],
    [/^Stage\b/, "Staged"], [/^Discard\b/, "Discarded"], [/^Publish\b/, "Published"], [/^Push\b/, "Pushed"],
    [/^Pull\b/, "Pulled"], [/^Merge\b/, "Merged"], [/^Open\b/, "Opened"], [/^Submit\b/, "Submitted"],
    [/^Label\b/, "Labeled"], [/^Assign\b/, "Assigned"], [/^Request\b/, "Requested"], [/^Ask\b/, "Asked"],
    [/^Approve\b/, "Approved"], [/^Close\b/, "Closed"], [/^Add\b/, "Added"], [/^Write\b/, "Wrote"],
    [/^Switch\b/, "Switched"], [/^Save\b/, "Saved"],
];
function doneLabel(label) {
    if (DONE_AS[label])
        return DONE_AS[label];
    for (const [re, to] of DONE_VERB)
        if (re.test(label))
            return label.replace(re, to);
    return label;
}
/* buttons mode looks like the tools people use: an editor's source control
 * panel for git actions, and a browser window for things done on GitHub */
function buttonsHtml(mine, acts) {
    const act = (a) => {
        const used = !beatDone && spent(a);
        return `<div class="act">
      ${inputsHtml(a, acts.indexOf(a))}
      <button type="button" class="btn ${a.look === "github" ? "btn--gh" : "btn--go btn--ide"} ${beatDone ? "is-done" : ""} ${used ? "is-used" : ""}" data-run="${acts.indexOf(a)}" ${beatDone || used ? "disabled" : ""}>${beatDone || used ? `<span aria-hidden="true">✓</span> ${esc(doneLabel(a.label))}` : `${a.look === "github" ? '<span class="gh-dot" aria-hidden="true"></span>' : ""}${esc(a.label)}`}</button>
    </div>`;
    };
    const picker = mine.find((a) => a.pick === "commit");
    if (picker)
        return historyHtml(acts.indexOf(picker)) + statusHtml();
    const local = mine.filter((a) => a.look !== "github"), web = mine.filter((a) => a.look === "github");
    const d = w.repos.you?.desks[beatDesk()];
    const where = d ? (d.detached ? `old version ${G.short(d.detached)}` : d.branch ?? "") : "";
    return `${local.length ? `<div class="ide">
      <div class="ide__rail" aria-hidden="true"><i class="ide__ico ide__ico--files"></i><i class="ide__ico ide__ico--git is-on"></i><i class="ide__ico ide__ico--search"></i></div>
      <div class="ide__main">
        <p class="ide__head">Source control${where ? `<span class="ide__br">⎇ ${esc(where)}</span>` : ""}</p>
        <div class="acts">${local.map(act).join("")}</div>
      </div>
    </div>` : ""}
    ${web.length ? `<div class="webwin">
      <p class="webwin__bar"><span class="webwin__dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="webwin__url">github.com/you/${esc(folderName(w))}</span></p>
      <div class="webwin__body acts">${web.map(act).join("")}</div>
    </div>` : ""}`;
}
function hintCmds(mine) {
    return mine.flatMap((a) => {
        const v = {};
        a.inputs?.forEach((i) => (v[i.key] = valueFor(beat(), beat().acts.indexOf(a), i, w)));
        return a.steps(w, v).filter((s) => typeof s === "string");
    });
}
function prompt() {
    const r = w.repos.you;
    const d = r?.desks[termDesk] ?? r?.desks[0];
    const where = d ? d.path : `~/${folderName(w)}`;
    const br = d ? (d.detached ? G.short(d.detached) : d.branch) : null;
    return `${esc(where)}${r && br ? ` <span class="pr-br">(${esc(br)})</span>` : ""} $`;
}
function termHtml(readOnly = false) {
    const lines = log.filter((l) => !l.hide).map((l) => {
        if (l.kind === "cmd")
            return `<div class="t-cmd ${l.who === "albert" ? "t-friend" : l.who === "toby" ? "t-toby" : ""}"><span class="who">${l.who === "albert" ? "albert's laptop $" : l.who === "toby" ? "toby, on GitHub:" : "$"}</span> ${hl(l.text)}</div>`;
        if (l.kind === "note")
            return `<div class="t-note">${esc(l.text)}</div>`;
        if (l.kind === "coach")
            return `<div class="t-coach ${l.good ? "is-good" : "is-hint"}">${l.text}</div>`;
        return `<div class="t-${l.kind}">${esc(l.text)}</div>`;
    }).join("");
    return `<div class="term-box">
    <div class="term__out">${lines || `<div class="t-note">Type a command and press Enter. <b>git status</b> always tells you where things stand.</div>`}</div>
    ${readOnly ? "" : `<form class="term__in" data-term><label><span class="term__prompt">${prompt()}</span>
      <input type="text" name="cmd" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="command" placeholder="type a git command, then Enter" /></label></form>`}
  </div>`;
}
/* the commands this step needs, in plain words, and which ones you've done */
const sameCmd = (a, b) => {
    const ta = a.trim().split(/\s+/), tb = b.trim().split(/\s+/);
    const deep = /^(remote|worktree|pr)$/.test(tb[1] ?? "");
    const flags = (t) => t.filter((x) => /^-/.test(x)).sort().join(" ");
    return ta[0] === tb[0] && ta[1] === tb[1] && (!deep || ta[2] === tb[2]) && flags(ta) === flags(tb);
};
function taskSteps() {
    const mine = (beat().acts ?? []).filter((a) => !isWatch(a));
    const typed = log.filter((l) => l.kind === "cmd" && l.who === "you" && l.ok);
    let from = 0;
    return hintCmds(mine).map((cmd) => {
        const e = explain(cmd);
        // gh commands come in two words (gh pr checks): the second one says what it does
        const words = (e?.parts[0]?.t === "gh" && e.parts[2]?.kind === "command" ? e.parts[2].means : e?.parts[1]?.means) ?? "run it";
        const at = typed.findIndex((l, i) => i >= from && sameCmd(l.text, cmd));
        const done = beatDone || at >= 0;
        if (at >= 0)
            from = at + 1;
        return { cmd, words: words.charAt(0).toUpperCase() + words.slice(1), done };
    });
}
/* what went wrong, in plain words. A problem says no more than this: what to
 * do about it is the question */
function plainError(o) {
    return /not a git repository/.test(o) ? "This folder isn't a repository."
        : /no configured push|no remote|no git remotes|has no upstream|no tracking information/i.test(o) ? "This isn't connected to GitHub yet."
            : /unmerged files|need to finish the merge/.test(o) ? "The conflict isn't settled yet."
                : /nothing to commit|no changes added/.test(o) ? "Nothing is staged."
                    : /Add a message with -m|empty commit message/.test(o) ? "A commit needs a message."
                        : /GH013/.test(o) ? "GitHub's rules for main refused the push."
                            : /checks were not successful/.test(o) ? "A check failed. The X marks the red one."
                                : /base branch policy prohibits/.test(o) ? "The rules for main block this merge."
                                    : /not mergeable|still a draft|draft/i.test(o) ? "This pull request can't be merged yet."
                                        : /\[rejected\]/.test(o) ? "GitHub has commits you don't have yet."
                                            : /would be overwritten/.test(o) ? "You have uncommitted changes in the way."
                                                : /No commits between|must first push|not all refs are readable|Head sha/i.test(o) ? "GitHub has nothing on that branch to open a pull request for."
                                                    : /already exists/.test(o) ? "That's there already."
                                                        : /cannot be blank/.test(o) ? "That needs a few words from you."
                                                            : /unknown revision/.test(o) ? "There's no version before this one."
                                                                : /not a valid branch name|branch name required|missing branch/.test(o) ? "A branch needs a name."
                                                                    : /pathspec|did not match any/.test(o) ? "There's no file or name like that here."
                                                                        : /is not a git command|command not found|unknown command/.test(o) ? "That command doesn't exist."
                                                                            : "That didn't work.";
}
/* a plain-words reply to what you just typed: the step it counted as, or what
 * an error means and what to try instead */
function coach(line, r, before) {
    const next = before.find((s) => !s.done);
    const after = taskSteps();
    const nextAfter = after.find((s) => !s.done);
    if (r.ok) {
        if (beat().done(w))
            return { text: "✓ That's the step done. Press Next when you're ready.", good: true };
        if (next && sameCmd(line, next.cmd)) {
            const n = before.indexOf(next) + 1;
            return { text: `✓ That's step ${n}.${nextAfter ? ` Next: ${esc(nextAfter.words.toLowerCase())}.` : ""}`, good: true };
        }
        return null; // a look around (git status, git log): no comment needed
    }
    const o = r.out;
    // GitHub saying no on purpose (a rule, a red check): often what the step is about
    const said = /GH013/.test(o) ? "GitHub's rules for main refused the push. Changes to main go through a pull request."
        : /checks were not successful/.test(o) ? "A check failed, so gh ends with an error too. The X marks the red one."
            : /base branch policy prohibits/.test(o) ? "The rules for main block this merge. The last lines say why."
                : "";
    if (said)
        return beat().done(w) ? { text: `✓ ${said}`, good: true } : { text: `✗ ${said}${next ? ` The step needs: ${esc(next.words.toLowerCase())}.` : ""}`, good: false };
    if (beat().solve)
        return { text: `✗ ${plainError(o)}`, good: false };
    const why = /not a git repository/.test(o) ? "This folder isn't a repository yet. Run <code>git init</code> first."
        : /pathspec|did not match any/.test(o) ? "There's no file or name like that here. Check the spelling; <code>git status</code> lists your files."
            : /nothing to commit|no changes added/.test(o) ? "Nothing is staged yet. Stage your changes with <code>git add</code> first."
                : /Add a message with -m|empty commit message/.test(o) ? "A commit needs a message: <code>git commit -m \"what changed\"</code>."
                    : /is not a git command|command not found/.test(o) ? "That command doesn't exist. A typo, maybe?"
                        : /\[rejected\]/.test(o) ? "GitHub has commits you don't have yet. Pull them first."
                            : /no upstream branch/.test(o) ? "This branch isn't paired with GitHub yet. Push it once with <code>-u origin &lt;branch&gt;</code>."
                                : /would be overwritten/.test(o) ? "You have unsaved changes in the way. Commit them, or throw them away with <code>git restore</code>."
                                    : /already exists/.test(o) ? "That name is taken already."
                                        : "Git didn't accept that.";
    return { text: `✗ ${why}${next ? ` The step needs: ${esc(next.words.toLowerCase())}.` : ""}`, good: false };
}
function commandHtml() {
    const steps = taskSteps();
    const nextI = steps.findIndex((s) => !s.done);
    return `<ol class="task">${steps.map((s, i) => `<li class="${s.done ? "is-done" : i === nextI ? "is-next" : ""}">
      <span class="task__box" aria-hidden="true">${s.done ? "✓" : i + 1}</span>
      <span class="task__words">${esc(s.words)}</span>
      <details class="task__peek"><summary>show the command</summary><div class="cmd-row"><code class="cmd-hint">${hl(s.cmd)}</code>${explainHtml(s.cmd)}</div></details>
    </li>`).join("")}</ol>
    ${termHtml()}`;
}
/* AI mode: there is no real AI on this page (running one costs money and
 * isn't needed to learn), so the messages are written for you; pick one and
 * the assistant answers the way a real one would */
function aiHtml(mine) {
    const ask = mine.map((a) => a.ai).filter(Boolean).join(", then ");
    const chat = log.filter((l) => l.kind === "me" || l.kind === "ai");
    const waiting = chat.some((l) => l.kind === "ai" && l.cmds);
    return `<div class="chat">
    <p class="chat__note"><b>No real AI here.</b> Running one would cost money, and you don't need it to learn. Pick a message; the assistant answers the way a real one (ChatGPT, Claude, Copilot) would.</p>
    ${chat.map((l) => l.kind === "me"
        ? `<p class="bubble bubble--me">${esc(l.text)}</p>`
        : `<div class="bubble bubble--ai"><span class="ai-name">Assistant</span>${l.text}</div>`).join("")}
    ${beatDone || waiting ? "" : `<div class="chat__picks"><span class="chat__k">Send:</span>
      <button type="button" class="say-pick" data-say="${esc(ask)}">“${esc(ask)}” <span aria-hidden="true">↵</span></button></div>`}
  </div>`;
}
/* the history, the way a tool shows it: every commit on main, newest first */
/* pickAct: the act a row's Open button runs (buttons mode lets you choose a commit) */
function historyHtml(pickAct = -1) {
    const r = w.repos.you;
    if (!r?.branches.main)
        return "";
    const d = r.desks[beatDesk()];
    const head = G.headId(r, d);
    const list = [...G.ancestors(w, r.branches.main)].map((id) => w.commits[id]).sort((a, b) => b.n - a.n);
    const marker = headKnown() ? "HEAD" : "you are here";
    return `<div class="hist ${pickAct >= 0 ? "hist--pick" : ""}">
    <p class="hist__k">History of main, newest first</p>
    <div class="hist__cols" aria-hidden="true"><span>ID</span><span>Commit message</span><span>By</span>${pickAct >= 0 ? "<span></span>" : ""}</div>
    <ol class="hist__list">${list.map((c) => `<li class="${c.id === head ? "is-head" : ""}">
      <code class="hist__id">${G.short(c.id)}</code>
      ${pickAct >= 0 ? `<span class="hist__msg">${esc(G.subject(c.msg))}</span>`
        // only a list to read: the marker sits after the message, so messages get the room
        : `<span class="hist__msg">${esc(G.subject(c.msg))}${c.id === head ? ` <span class="hist__head">${marker}</span>` : ""}</span>`}
      <span class="hist__who">${esc(c.author)}</span>${pickAct < 0 ? "" : c.id === head ? `<span class="hist__head">${marker}</span>`
        : `<button type="button" class="hist__open" data-run="${pickAct}" data-pick="${G.short(c.id)}">Open</button>`}
    </li>`).join("")}</ol>
  </div>`;
}
/* a beat's changing status line, in a slot that keeps its height */
function statusHtml() {
    const st = beat().status;
    return st ? `<p class="status" aria-live="polite">${st(w)}</p>` : "";
}
/* in buttons and AI mode, show which git commands actually ran */
function hoodHtml() {
    const cmds = log.filter((l) => l.kind === "cmd");
    if (!cmds.length)
        return "";
    const errs = log.filter((l) => l.kind === "err");
    // the latest action's commands are shown; anything before folds away
    const lastAct = Math.max(...cmds.map((l) => l.act ?? 0));
    const now = cmds.filter((l) => (l.act ?? 0) === lastAct), earlier = cmds.filter((l) => (l.act ?? 0) !== lastAct);
    const rows = (list) => list.reduce((acc, l) => {
        const last = acc[acc.length - 1];
        if (last && last.l.text === l.text && last.l.who === l.who)
            last.n++;
        else
            acc.push({ l, n: 1 });
        return acc;
    }, []).map(({ l, n }) => `<div class="cmd-row"><code class="cmd-hint ${l.who === "albert" ? "is-friend" : l.who === "toby" ? "is-toby" : ""}">${l.who === "albert" ? "Albert: " : l.who === "toby" ? "Toby: " : ""}${hl(l.text)}${n > 1 ? `<span class="cmd-n">×${n}</span>` : ""}</code>${explainHtml(l.text)}</div>`).join("");
    return `<div class="hood">
    <p class="hood__k">Under the hood, that ran:</p>
    ${earlier.length ? `<details class="hood__earlier"><summary>Show ${earlier.length} earlier command${earlier.length > 1 ? "s" : ""}</summary>${rows(earlier)}</details>` : ""}
    ${rows(now)}
    ${errs.length ? `<pre class="hood__err">${esc(errs[errs.length - 1].text)}</pre>` : ""}
    <details><summary>Show ${cmds.some((l) => /^\s*git\b/.test(l.text)) ? "git" : "gh"}'s full answer</summary><pre>${esc(log.filter((l) => l.kind === "out" || l.kind === "err").map((l) => l.text).join("\n\n")) || "(nothing printed)"}</pre></details>
  </div>`;
}
/* a choose step: answer buttons; a picked answer shows why under it, a wrong
 * one stays marked, and the step is done once a right one is picked */
let justPicked = -1;
/* the answers in an order of your own, the same every time you come back */
function answerOrder(b) {
    const rank = (i) => {
        let h = seed ^ 0x811c9dc5;
        for (const c of `${b.id}:${i}`)
            h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
        h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
        return (h ^ (h >>> 13)) >>> 0;
    };
    return b.choose.options.map((_o, i) => i).sort((x, y) => rank(x) - rank(y));
}
function chooseHtml(b) {
    const got = picks(w, b);
    const fresh = justPicked;
    justPicked = -1;
    return `<div class="choose" role="group" aria-label="answers">${answerOrder(b).map((i, at) => {
        const o = b.choose.options[i], on = got.includes(i);
        return `<div class="choice ${on ? (o.right ? "is-right" : "is-wrong") : ""} ${on && i === fresh ? "is-new" : ""}">
      <button type="button" class="choice__btn" data-choose="${i}" aria-pressed="${on}" ${on || beatDone ? "disabled" : ""}>
        <span class="choice__mark" aria-hidden="true">${on ? (o.right ? "✓" : "✗") : String.fromCharCode(65 + at)}</span><span class="choice__t">${o.html}</span></button>
      ${on ? `<p class="choice__why">${o.why}</p>` : ""}
    </div>`;
    }).join("")}</div>`;
}
function chooseAnswer(i) {
    const b = beat();
    if (beatDone || picks(w, b).includes(i))
        return;
    keepForUndo();
    pickAnswer(w, b, i);
    justPicked = i;
    afterChange();
    if (!b.choose.options[i].right)
        $("#lesson").querySelector(".choice.is-new")?.classList.add("shake");
}
function recapHtml() {
    const got = earned();
    return `<div class="recap">
    <h3>Your ${esc(track.word)} words</h3>
    <dl>${allTerms.map(([k, v]) => `<div class="${got.has(k) ? "is-earned" : ""}"><dt>${k}</dt><dd>${v}${got.has(k) ? "" : practiseHtml(k)}</dd></div>`).join("")}</dl>
  </div>`;
}
/* ------------------------------------------------- problems, on the card */
/* everything you know by now, on the table. Which one, and in what order, is
 * the question; a tool that needs to know more opens under its group */
function solveHtml(id) {
    if (beatDone)
        return mode === "command" ? termHtml(true) : hoodHtml();
    const slip = slipOf(id, w), last = log[log.length - 1];
    const failed = mode !== "command" && last?.kind === "err" ? plainError(last.text) : "";
    const all = SOLVES[id].tools.map((k) => [k, TOOLS[k]]);
    const show = mode === "command" ? all.filter(([, t]) => t.any) : all;
    const files = show.filter(([, t]) => !t.web), web = show.filter(([, t]) => t.web);
    const panel = (l) => { const t = l.find(([k]) => k === openTool); return t ? panelHtml(t[1]) : ""; };
    const d = w.repos.you?.desks[termDesk];
    const where = d ? (d.detached ? `old version ${G.short(d.detached)}` : d.branch ?? "") : "";
    const desks = w.repos.you?.desks ?? [];
    const pickDesk = desks.length > 1 ? `<div class="kit__desks" role="radiogroup" aria-label="folder">${desks.map((x, i) => `<button type="button" role="radio" class="chip" data-desk-pick="${i}" aria-checked="${i === termDesk}">${esc(x.path.replace("~/", ""))}</button>`).join("")}</div>` : "";
    const key = ([k, t]) => `<button type="button" class="btn btn--small ${t.web ? "btn--kitgh" : "btn--kit"} ${k === openTool ? "is-open" : ""}" data-tool="${k}" ${t.fields ? `aria-expanded="${k === openTool}"` : ""}>${esc(t.label)}</button>`;
    let html = "";
    if (mode === "ai") {
        // the same tools as messages; the last exchange stays above them
        const chat = log.filter((l) => l.kind === "me" || l.kind === "ai").slice(-2);
        const waiting = chat.some((l) => l.kind === "ai" && l.cmds);
        html = `<div class="chat">
      ${chat.map((l) => l.kind === "me" ? `<p class="bubble bubble--me">${esc(l.text)}</p>` : `<div class="bubble bubble--ai"><span class="ai-name">Assistant</span>${l.text}</div>`).join("")}
      ${waiting ? "" : `${openTool ? "" : pickDesk}<div class="kit kit--say">${show.filter(([k]) => !openTool || k === openTool).map(([k, t]) => `<button type="button" class="say-pick say-pick--small ${k === openTool ? "is-open" : ""}" data-tool="${k}" ${t.fields ? `aria-expanded="${k === openTool}"` : ""}>${esc(t.say || t.label)}</button>`).join("")}</div>${panel(show)}`}
    </div>`;
    }
    else {
        if (files.length)
            html += `<div class="ide">
        <div class="ide__rail" aria-hidden="true"><i class="ide__ico ide__ico--files"></i><i class="ide__ico ide__ico--git is-on"></i><i class="ide__ico ide__ico--search"></i></div>
        <div class="ide__main">
          <p class="ide__head">${mode === "command" ? "Folder" : "Source control"}${where ? `<span class="ide__br">⎇ ${esc(where)}</span>` : ""}</p>
          ${mode === "command" ? "" : pickDesk}<div class="kit">${files.map(key).join("")}</div>${panel(files)}
        </div>
      </div>`;
        if (web.length)
            html += `<div class="webwin">
        <p class="webwin__bar"><span class="webwin__dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="webwin__url">github.com/you/${esc(folderName(w))}</span></p>
        <div class="webwin__body"><div class="kit">${web.map(key).join("")}</div>${panel(web)}</div>
      </div>`;
        if (mode === "command")
            html += termHtml();
    }
    if (slip || failed)
        html += `<p class="slip ${slip && !slip.soft ? "" : "is-soft"}" aria-live="polite">${slip ? fill(TEXT[id].slips[slip.key], w) : failed}</p>`;
    if (mode !== "command")
        html += hoodHtml();
    html += `<div class="help">${hinted ? `<p>${fill(TEXT[id].hint, w)}</p><button type="button" class="btn btn--ghost btn--small" data-show>${UI.show}</button>`
        : `<button type="button" class="btn btn--ghost btn--small" data-hint>${UI.hint}</button>`}</div>`;
    return html;
}
/* a tool with one question answers it with a click; more get a form */
const quick = (t) => t.fields?.length === 1 && !t.fields[0].max;
function panelHtml(t) {
    const none = `<p class="kit__none">${UI.nothing}</p>`;
    const opts = (f) => f.options(w, termDesk);
    if (quick(t)) {
        const l = opts(t.fields[0]);
        return `<div class="kit__panel"><p class="kit__q">${esc(t.fields[0].label)}</p>${l.length ? `<div class="kit__opts">${l.map(([v, label]) => `<button type="button" class="chip" data-tool-pick="${esc(v)}">${esc(label)}</button>`).join("")}</div>` : none}</div>`;
    }
    const lists = t.fields.filter((f) => !f.max).map((f) => ({ f, l: opts(f) }));
    if (lists.some((x) => !x.l.length))
        return `<div class="kit__panel">${none}</div>`;
    for (const { f, l } of lists)
        if (f.first && toolVals[f.key] === undefined)
            toolVals[f.key] = l[0][0];
    const ready = lists.every(({ f }) => toolVals[f.key] !== undefined);
    return `<div class="kit__panel">${t.fields.map((f) => {
        if (f.max)
            return `<label class="field"><span>${esc(f.label)}</span>${f.max > 80
                ? `<textarea rows="2" data-tool-text="${f.key}" maxlength="${f.max}">${esc(toolVals[f.key] ?? "")}</textarea>`
                : `<input type="text" data-tool-text="${f.key}" maxlength="${f.max}" value="${esc(toolVals[f.key] ?? "").replace(/"/g, "&quot;")}" autocomplete="off" />`}</label>`;
        return `<div class="kit__f"><p class="kit__q">${esc(f.label)}</p><div class="kit__opts" role="radiogroup" aria-label="${esc(f.label)}">${lists.find((x) => x.f === f).l.map(([v, label]) => `<button type="button" role="radio" class="chip" data-tool-set="${f.key}" data-v="${esc(v)}" aria-checked="${toolVals[f.key] === v}">${esc(label)}</button>`).join("")}</div></div>`;
    }).join("")}
    <button type="button" class="btn btn--small ${t.web ? "btn--gh" : "btn--go"}" data-tool-go ${ready ? "" : "disabled"}>${mode === "ai" ? UI.send : esc(t.label)}</button></div>`;
}
function runTool(k, vals) {
    const t = TOOLS[k];
    openTool = null;
    toolVals = {};
    if (mode !== "ai" || t.any) {
        runSteps({ label: t.label, steps: (x, v) => t.steps(x, v, termDesk) }, vals);
        return;
    }
    const cmds = t.steps(w, vals, termDesk).filter((x) => typeof x === "string");
    if (!cmds.length) {
        renderLesson();
        return;
    }
    const said = Object.values(vals).filter((v) => v && !/^(-A|\.|\+|--undo)$/.test(v)).join(", ");
    log.push({ kind: "me", text: said ? `${t.say}: ${said}` : t.say });
    log.push({
        kind: "ai", tool: k, vals, cmds,
        text: `I'll run:${cmds.map((c) => `<code class="cmd-hint">${hl(c)}</code>`).join("")}<button type="button" class="btn btn--small btn--go" data-ai-run>Yes, run it</button>`,
    });
    renderLesson();
    save();
}
/* solved: the words that are yours now, or that it comes back */
function wonHtml(id) {
    const s = skills[id], words = SOLVES[id].proves;
    if (!aided)
        return words.length ? `<p class="won">${UI.earned}${words.map((x) => `<b>${esc(x)}</b>`).join("")}</p>` : "";
    return s?.due != null && !review ? `<p class="won is-back">${UI.back}</p>` : "";
}
function wireSolve(root) {
    root.querySelectorAll("[data-tool]").forEach((b) => b.addEventListener("click", () => {
        const k = b.dataset.tool, t = TOOLS[k];
        if (!t.fields)
            return runTool(k, {});
        openTool = openTool === k ? null : k;
        toolVals = {};
        renderLesson();
        root.querySelector(openTool ? "[data-tool-text], .kit__panel .chip" : `[data-tool="${k}"]`)?.focus({ preventScroll: true });
        if (openTool)
            root.querySelector(".kit__panel")?.scrollIntoView({ block: "nearest", behavior: prefersReduced ? "auto" : "smooth" });
    }));
    root.querySelectorAll("[data-tool-pick]").forEach((b) => b.addEventListener("click", () => runTool(openTool, { [TOOLS[openTool].fields[0].key]: b.dataset.toolPick })));
    root.querySelectorAll("[data-tool-text]").forEach((i) => {
        i.addEventListener("input", () => { toolVals[i.dataset.toolText] = i.value; });
        i.addEventListener("keydown", (e) => { if (e.key === "Enter" && i.tagName === "INPUT") {
            e.preventDefault();
            root.querySelector("[data-tool-go]")?.click();
        } });
    });
    root.querySelectorAll("[data-tool-set]").forEach((b) => b.addEventListener("click", () => {
        toolVals[b.dataset.toolSet] = b.dataset.v;
        root.querySelectorAll(`[data-tool-set="${b.dataset.toolSet}"]`).forEach((x) => x.setAttribute("aria-checked", String(x === b)));
        const need = TOOLS[openTool].fields.filter((f) => !f.max);
        root.querySelector("[data-tool-go]").disabled = need.some((f) => toolVals[f.key] === undefined);
    }));
    root.querySelector("[data-tool-go]")?.addEventListener("click", () => runTool(openTool, Object.fromEntries(Object.entries(toolVals).map(([k, v]) => [k, v.replace(/\s*\n\s*/g, " ")]))));
    root.querySelectorAll("[data-desk-pick]").forEach((b) => b.addEventListener("click", () => { termDesk = Number(b.dataset.deskPick); openTool = null; renderLesson(); }));
    root.querySelector("[data-hint]")?.addEventListener("click", () => { hinted = aided = true; renderLesson(); save(); });
    root.querySelector("[data-show]")?.addEventListener("click", showMe);
    root.querySelector("[data-restart-scene]")?.addEventListener("click", restartScene);
    root.querySelectorAll("[data-practise]").forEach((b) => b.addEventListener("click", () => practise(b.dataset.practise)));
}
const folding = new WeakMap();
function wireLesson() {
    const root = $("#lesson");
    root.querySelectorAll("[data-choose]").forEach((btn) => btn.addEventListener("click", () => chooseAnswer(Number(btn.dataset.choose))));
    root.querySelectorAll("[data-run]").forEach((btn) => btn.addEventListener("click", () => {
        const a = beat().acts[Number(btn.dataset.run)];
        const vals = btn.dataset.pick ? { id: btn.dataset.pick } : {};
        a.inputs?.forEach((inp) => {
            const field = root.querySelector(`[data-act="${btn.dataset.run}"][data-key="${inp.key}"]`);
            vals[inp.key] = field?.value.replace(/\s*\n\s*/g, " ").trim() || inp.def(w);
            choices[choiceKey(beat(), Number(btn.dataset.run), inp.key)] = vals[inp.key];
        });
        runSteps(a, vals);
    }));
    wireSolve(root);
    root.querySelector("[data-next]")?.addEventListener("click", next);
    root.querySelector("[data-back]")?.addEventListener("click", back);
    root.querySelector("[data-undo]")?.addEventListener("click", undo);
    root.querySelectorAll("[data-beat]").forEach((b) => b.addEventListener("click", () => jumpBeat(Number(b.dataset.beat))));
    root.querySelector("[data-see]")?.addEventListener("click", (e) => {
        const id = e.currentTarget.dataset.see;
        if (narrow())
            return showTab(id, true);
        document.querySelector(`.place--${id}`)?.scrollIntoView({ block: "start", behavior: prefersReduced ? "auto" : "smooth" });
    });
    root.querySelector("[data-restart]")?.addEventListener("click", () => {
        history = [];
        for (const k of Object.keys(choices))
            delete choices[k];
        skills = {};
        goto(0, 0, { replay: true });
    });
    root.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", () => openEditor("you", Number(b.dataset.desk ?? 0), b.dataset.open)));
    const term = root.querySelector("[data-term]");
    if (term) {
        const input = term.querySelector("input");
        term.addEventListener("submit", (e) => { e.preventDefault(); const v = input.value; input.value = ""; runTyped(v); focusTerm(); });
        input.addEventListener("keydown", (e) => {
            const past = log.filter((l) => l.kind === "cmd" && l.who === "you").map((l) => l.text);
            if (e.key === "ArrowUp" && past.length) {
                e.preventDefault();
                histI = Math.max(0, (histI < 0 ? past.length : histI) - 1);
                input.value = past[histI];
            }
            if (e.key === "ArrowDown" && histI >= 0) {
                e.preventDefault();
                histI++;
                input.value = past[histI] ?? "";
                if (histI >= past.length)
                    histI = -1;
            }
        });
    }
    root.querySelectorAll("[data-say]").forEach((b) => b.addEventListener("click", () => askAi(b.dataset.say)));
    root.querySelectorAll("[data-ai-run]").forEach((b) => b.addEventListener("click", aiRun));
}
let histI = -1;
function focusTerm() { $("#lesson").querySelector("[data-term] input")?.focus({ preventScroll: true }); }
/* the pretend assistant: it proposes the same commands the buttons run, and
 * waits for you to say yes, the way real coding assistants ask first */
function askAi(text) {
    const mine = (beat().acts ?? []).filter((a) => !isWatch(a));
    log.push({ kind: "me", text: text.trim() || "do the next step" });
    const cmds = hintCmds(mine);
    const val = (a, i) => esc(valueFor(beat(), beat().acts.indexOf(a), i, w));
    const msgs = mine.flatMap((a) => (a.inputs ?? []).map((i) => i.key === "msg" ? `with the commit message <b>"${val(a, i)}"</b>` : i.key === "name" ? `called <b>${val(a, i)}</b>` : i.key === "title" ? `titled <b>"${val(a, i)}"</b>` : ""));
    log.push({
        kind: "ai",
        text: `Sure${msgs.filter(Boolean).length ? `, ${msgs.filter(Boolean).join(" and ")}` : ""}. I'll run ${cmds.length > 1 ? "these" : "this"}${cmds.some((c) => /^gh\s/.test(c)) ? "" : " git"} command${cmds.length > 1 ? "s" : ""}:
      ${cmds.map((c) => `<code class="cmd-hint">${hl(c)}</code>`).join("")}
      <button type="button" class="btn btn--small btn--go" data-ai-run>Yes, run ${cmds.length > 1 ? "them" : "it"}</button>`,
        cmds,
    });
    renderLesson();
}
function aiRun() {
    const mine = (beat().acts ?? []).filter((a) => !isWatch(a));
    const last = [...log].reverse().find((l) => l.kind === "ai" && l.cmds);
    if (last) {
        last.text = last.text.replace(/<button[^>]*data-ai-run[^>]*>[^<]*<\/button>/, "");
        delete last.cmds;
    }
    let ok = true;
    if (last?.tool) {
        const t = TOOLS[last.tool];
        ok = runSteps({ label: t.label, steps: (x, v) => t.steps(x, v, termDesk) }, last.vals ?? {});
    }
    for (const a of mine) {
        const v = {};
        a.inputs?.forEach((i) => (v[i.key] = valueFor(beat(), beat().acts.indexOf(a), i, w)));
        if (ok)
            ok = runSteps(a, v);
    }
    const err = [...log].reverse().find((l) => l.kind === "err");
    // the line that says what went wrong, not "To github.com/..." above it
    const lines = (err?.text ?? "").split("\n");
    const said = lines.find((l) => /error|rejected|not successful|not mergeable|fatal/i.test(l)) ?? lines[0];
    // a refusal can be the very thing the step is about (a rule, a red check)
    if (beatDone && beat().solve)
        return save(); // the card says it already
    log.push({ kind: "ai", text: ok ? "Done. The picture shows what changed." : beat().done(w) ? `That's the answer this step is about: <i>${esc(said)}</i>` : `Git stopped with a message: <i>${esc(said)}</i>` });
    renderLesson();
    save();
}
/* ------------------------------------------------------------------ world */
const COLORS = ["var(--pen-red)", "var(--pen-green)", "var(--pen-amber)", "var(--pen-remote)"];
const branchColor = new Map([["main", "var(--pen-blue)"]]);
function colorOf(b) {
    if (b === "?")
        return "var(--ink-soft)";
    if (!branchColor.has(b))
        branchColor.set(b, COLORS[(branchColor.size - 1) % COLORS.length]);
    return branchColor.get(b);
}
const drawn = new Map();
const COL = 100, X0 = 56;
const STATE_WORDS = {
    saved: "no changes", changed: "changed", staged: "staged", "staged+changed": "staged, then changed",
    new: "new", conflict: "conflict!", deleted: "deleted", "staged-deleted": "deletion staged", ignored: "ignored",
};
/* parts of the world are only replaced when their markup changed */
const parts = new Map();
function setPart(node, html) {
    if (!node || parts.get(node) === html)
        return false;
    node.innerHTML = html;
    parts.set(node, html);
    return true;
}
const fileStateSeen = new Map();
/* retype a label: backspace the old words, then type the new ones, with a caret.
 */
function typeOver(t, from, to, ms) {
    const keep = "";
    const a = from.slice(keep.length), b = to.slice(keep.length);
    const steps = a.length + b.length;
    const tick = Math.max(18, ms / Math.max(1, steps));
    let i = 0;
    t.textContent = from;
    const timer = window.setInterval(() => {
        i++;
        const shown = i <= a.length ? a.slice(0, a.length - i) : b.slice(0, i - a.length);
        t.textContent = keep + shown + (i < steps ? "|" : "");
        if (i >= steps)
            window.clearInterval(timer);
    }, tick);
}
/* where each HEAD marker sat before a change: screen position and commit */
function hereSpots() {
    const m = new Map();
    document.querySelectorAll("[data-lab]").forEach((t) => {
        const r = t.getBoundingClientRect();
        const text = t.tagName === "text" ? t.textContent : t.querySelector("text")?.textContent;
        m.set(t.dataset.lab, { x: r.left + r.width / 2, y: r.top + r.height / 2, at: t.dataset.at, text: text ?? "" });
    });
    return m;
}
/* a HEAD marker that moved to another commit slides there from where it was
 * (and if it was still "you are here", the new word appears as it lands) */
/* labels (HEAD and branch names) that moved to another commit step there
 * together from where they were; `wait` holds them in place first, e.g. until
 * a new commit has been drawn */
function slideHere(before, place, wait = 0) {
    if (prefersReduced)
        return;
    document.querySelectorAll(`[data-strip="${place}"] [data-lab]`).forEach((t) => {
        const was = before.get(t.dataset.lab);
        if (!was || was.at === t.dataset.at)
            return;
        const r = t.getBoundingClientRect();
        const scale = parseFloat(getComputedStyle(t.closest(".strip")).getPropertyValue("--strip-scale")) || 1;
        const dx = (was.x - (r.left + r.width / 2)) / scale, dy = (was.y - (r.top + r.height / 2)) / scale;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1)
            return;
        const label = (t.tagName === "text" ? t : t.querySelector("text"));
        label.classList.remove("is-new", "is-swap");
        const word = label.textContent ?? "";
        const tie = t.parentElement?.querySelector(`[data-tie="${t.dataset.at}"]`);
        tie?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.8 }, { opacity: 1 }], { duration: 650 + wait });
        // a straight, even glide along the line to the commit it now points at
        t.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }], { duration: 480, delay: wait, fill: "backwards", easing: "cubic-bezier(.4,0,.2,1)" });
        // and on the way, the old words are backspaced and the new ones typed in
        if (was.text !== word) {
            label.textContent = was.text;
            setTimeout(() => typeOver(label, was.text, word, 900), wait);
        }
    });
}
/* content that grows or shrinks eases to its new height instead of snapping
 * (fast: 240 ms); the element clips while it moves */
let skipEase = false;
function easeHeight(node, from) {
    if (instant || prefersReduced || !from || skipEase)
        return;
    const to = node.getBoundingClientRect().height;
    if (Math.abs(to - from) < 2)
        return;
    node.getAnimations().filter((a) => a.id === "ease-h").forEach((a) => a.cancel());
    node.classList.add("is-easing");
    const a = node.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: 240, easing: "cubic-bezier(.2,.8,.2,1)" });
    a.id = "ease-h";
    a.finished.then(() => node.classList.remove("is-easing"), () => node.classList.remove("is-easing"));
}
/* phones: a place that just appeared opens up, its name and then its line,
 * pushing what's below down smoothly instead of all at once */
function growIn(place) {
    if (place.dataset.growing)
        return;
    place.dataset.growing = "1";
    const parts = [place.querySelector(":scope > .place__head"), ...place.querySelectorAll(".strip")].filter(Boolean);
    const anims = parts.map((el) => {
        const h = el.getBoundingClientRect().height;
        el.style.overflow = "hidden";
        return el.animate([{ height: "0px", opacity: 0 }, { height: `${h}px`, opacity: 1 }], { duration: 420, easing: "cubic-bezier(.2,.8,.2,1)" });
    });
    Promise.all(anims.map((a) => a.finished.catch(() => undefined))).then(() => {
        parts.forEach((el) => (el.style.overflow = ""));
        place.classList.remove("is-new");
        delete place.dataset.growing;
    });
}
/* places that move because something above them changed float to their new
 * spot, and places that grew or shrank ease to their new height */
function floatPlaces(before) {
    if (instant || prefersReduced)
        return;
    document.querySelectorAll("#world .place[data-place]").forEach((p) => {
        const was = before.get(p.dataset.place);
        if (!was || p.classList.contains("is-new"))
            return;
        const now = p.getBoundingClientRect();
        const dy = was.top - now.top;
        if (Math.abs(dy) > 1)
            p.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(.2,.8,.2,1)" });
        easeHeight(p, was.height);
    });
}
let lastProject = "";
function renderWorld() {
    const heres = hereSpots();
    // a problem is another project: nothing glides over from the one before
    const project = `${track.id}:${w.vars.folder ?? ""}:${beat().solve ?? ""}`;
    if (project !== lastProject)
        [lastLayout, lastHave, lastLabels, drawn, lastBase].forEach((m) => m.clear());
    lastProject = project;
    const placeRects = new Map();
    document.querySelectorAll("#world .place[data-place]").forEach((p) => placeRects.set(p.dataset.place, p.getBoundingClientRect()));
    const root = $("#world");
    const view = "places";
    if (root.dataset.view !== view) {
        root.innerHTML = view === "places" ? `<div class="world__recap"></div><div class="world__tabs" role="tablist" aria-label="places"></div>` : "";
        root.dataset.view = view;
        parts.clear(); // everything cached for the old view is gone from the page
    }
    setPart(root.querySelector(".world__recap"), track.id === "git" && atRecap() && !review ? mapHtml(true) : "");
    const cols = columns();
    const order = ["github", "you", "albert"];
    let prev = root.querySelector(".world__tabs");
    for (const id of order) {
        let sec = root.querySelector(`[data-place="${id}"]`);
        const present = id === "you" || !!w.repos[id];
        if (!present) {
            sec?.remove();
            continue;
        }
        if (!sec) {
            sec = document.createElement("section");
            sec.className = `place place--${id}${instant ? "" : " is-new"}`;
            sec.dataset.place = id;
            sec.innerHTML = `<header class="place__head"></header><div class="place__rows"></div><div class="place__prs"></div>`;
            sec.addEventListener("animationend", () => sec.classList.remove("is-new"), { once: true });
            prev.after(sec);
        }
        prev = sec;
        setPart(sec.querySelector(".place__head"), headHtml(id));
        // one row per desk (a worktree adds a desk): its folder, and its own graph
        // with that desk's HEAD; the history itself is shared
        const r = w.repos[id];
        const n = id === "github" ? 1 : Math.max(1, r?.desks.length ?? 1);
        const rowsBox = sec.querySelector(".place__rows");
        while (rowsBox.children.length > n) {
            const k = `${id}:${rowsBox.children.length - 1}`;
            [lastLayout, lastHave, lastLabels, drawn, lastBase].forEach((m) => m.delete(k));
            rowsBox.lastElementChild.remove();
        }
        while (rowsBox.children.length < n) {
            const i = rowsBox.children.length;
            const row = document.createElement("div");
            row.className = `place__grid${instant || i === 0 ? "" : " is-new"}`;
            row.innerHTML = `<div class="place__left"></div><div class="strip" data-strip="${i ? `${id}:${i}` : id}"></div>`;
            row.addEventListener("animationend", () => row.classList.remove("is-new"), { once: true });
            rowsBox.append(row);
        }
        // past the git track, GitHub is a page with tabs; on wide screens its
        // history strip moves into the Code tab (so look strips up by name)
        const ghBox = sec.querySelector(".place__prs");
        const ghOn = id === "github" && track.id !== "git";
        if (ghOn) {
            renderGhPage(ghBox, w, { ...ghState, colorOf, mergeBlockers: G.mergeBlockers }, document.querySelector('[data-strip="github"]'), { instant });
            parts.delete(ghBox);
        }
        else if (unmountGhPage(ghBox))
            parts.delete(ghBox);
        [...rowsBox.children].forEach((row, i) => {
            const key = i ? `${id}:${i}` : id;
            setPart(row.querySelector(".place__left"), ghOn ? "" : id === "github" ? ghLeftHtml() : r ? deskHtml(id, r, i) : deskHtml("you", null, 0));
            const strip = document.querySelector(`[data-strip="${key}"]`);
            if (r) {
                if (!strip.querySelector("svg")) {
                    strip.innerHTML = `<svg class="strip__svg"></svg>`;
                    parts.delete(strip);
                }
            }
            else
                setPart(strip, `<p class="strip__empty">No version history yet.<br>Just files.</p>`);
            glideStrip(key, cols, heres);
        });
        if (!ghOn)
            setPart(ghBox, id === "github" ? prsHtml() : "");
    }
    // file state chips that changed get a little pop, so you see what moved
    root.querySelectorAll("[data-state-key]").forEach((chip) => {
        const k = chip.dataset.stateKey, s = chip.dataset.state;
        const was = fileStateSeen.get(k);
        if (was !== undefined && was !== s && !instant)
            chip.classList.add("pop");
        fileStateSeen.set(k, s);
    });
    renderTabs();
    syncScroll();
    floatPlaces(placeRects);
    if (narrow() && !instant && !prefersReduced)
        root.querySelectorAll(".place.is-new").forEach(growIn);
}
/* the idea in one picture: two computers, one shared copy online */
function mapHtml(recap = false) {
    return `<div class="map ${recap ? "map--recap" : ""}">
    <div class="map__gh"><span class="ico ico--cloud"></span><b>GitHub</b><span>the shared copy, online</span>
      ${recap ? `<em>pull request → review → merge</em>` : ""}</div>
    <div class="map__arrows">
      <span class="up">push ↑</span><span class="down">↓ pull, clone</span>
      <span class="up">push ↑</span><span class="down">↓ pull, clone</span>
    </div>
    <div class="map__pcs">
      <div><span class="ico ico--laptop"></span><b>Your computer</b><span>your files and every version</span>${recap ? `<em>edit → stage → commit, on any branch</em>` : ""}</div>
      <div class="map__friend"><span class="ico ico--laptop"></span><b>${recap ? "Albert's computer" : "A friend's computer"}</b><span>their copy: the same history</span>${recap ? `<em>clone once, then pull and push</em>` : ""}</div>
    </div>
    ${recap ? "" : `<p class="map__note">Everyone has the <b>whole</b> history on their own computer. GitHub is the copy everyone agrees to share through.</p>`}
  </div>`;
}
function headHtml(id) {
    const r = w.repos[id];
    const title = id === "github" ? "GitHub" : id === "you" ? "Your computer" : "Albert's computer";
    const sub = id === "github" ? `github.com/you/${folderName(w)} · the shared copy` : id === "you" ? "your laptop" : "Albert's laptop, at his place";
    let badge = "";
    if (r && id !== "github") {
        const ab = G.aheadBehind(w, r, r.desks[0]);
        if (ab) {
            if (ab.ahead && ab.behind)
                badge = `<span class="badge badge--warn">different from GitHub</span>`;
            else if (ab.ahead)
                badge = `<span class="badge badge--warn">${ab.ahead} version${ab.ahead > 1 ? "s" : ""} not uploaded</span>`;
            else if (ab.behind)
                badge = `<span class="badge badge--warn">GitHub has ${ab.behind} newer</span>`;
            else
                badge = `<span class="badge badge--ok">same as GitHub</span>`;
        }
    }
    return `<span class="ico ${id === "github" ? "ico--cloud" : "ico--laptop"}"></span><h3>${id === "github" ? whyGithub() : title}</h3><span class="place__sub">${sub}</span>${badge}`;
}
/* the main file as it is in this folder right now; lines you changed since the
 * last saved version are marked, so you can see what a commit will hold */
function peekHtml(d, r) {
    const was = d && r ? G.treeOf(w, G.headId(r, d)) : {}, now = d ? d.work : w.folder ?? {};
    const main = mainFile(w);
    // a problem shows every changed file: reading them is half of it
    const others = beat().solve && d && r ? Object.keys(now).sort().filter((p) => p !== main && now[p] !== was[p] && was[p] !== undefined) : [];
    return [main, ...others].map((file) => {
        const text = now[file];
        if (text === undefined)
            return "";
        const base = d && r ? was[file] : text;
        const diff = base === undefined ? text.replace(/\n$/, "").split("\n").map((s) => ({ t: "+", s })) : G.lineDiff(base, text);
        const fresh = base === undefined; // never committed: nothing to compare with yet
        const lines = diff.filter((l) => l.s.trim() !== "").slice(0, 14);
        return `<div class="peek" aria-label="${file} right now"><p class="peek__name">${file}</p>${lines.map((l) => `<div class="peek__l ${!fresh && l.t === "+" ? "is-new" : ""} ${!fresh && l.t === "-" ? "is-gone" : ""} ${/^(<<<<<<<|=======|>>>>>>>)/.test(l.s) ? "is-mark" : ""}">${typos(esc(l.s))}</div>`).join("")}</div>`;
    }).join("");
}
/* the lesson's planted typo (and a few classics) get the familiar red squiggle,
 * the way a word processor marks them, so it's obvious something needs fixing */
const TYPOS = /\b(helpd|teh|recieve|seperate|wich|untill|definately)\b/gi;
const typos = (html) => html.replace(TYPOS, '<span class="typo" title="spelling">$1</span>');
/* files .gitignore hides: still in the folder, so they stay listed, marked ignored */
function ignoredFiles(r, d) {
    const head = G.treeOf(w, G.headId(r, d));
    return Object.keys(d.work).filter((p) => d.index[p] === undefined && head[p] === undefined && G.isIgnored(d.work, p))
        .map((p) => ({ path: p, state: "ignored" }));
}
function deskHtml(place, r, i) {
    const d = r?.desks[i] ?? null;
    const files = r && d
        ? [...G.fileStates(w, r, d), ...ignoredFiles(r, d)].sort((a, b) => (a.path < b.path ? -1 : 1))
        : Object.keys(w.folder ?? {}).sort().map((p) => ({ path: p, state: "plain" }));
    const name = d ? d.path.replace("~/", "") : folderName(w);
    const on = d ? (d.detached ? `<span class="desk__on">looking at an old version</span>` : `<span class="desk__on">on <b style="color:${colorOf(d.branch)}">${esc(d.branch)}</b></span>`) : "";
    const label = r && r.desks.length > 1 ? `<span class="desk__n">desk ${i + 1}</span>` : "";
    return `<div class="desk">
    <p class="desk__title"><span class="folder"></span>${esc(name)}${label} ${on}</p>
    <ul class="files">${files.map((f) => `<li class="file-row">
      <button type="button" class="fname" data-file="${f.path}" data-place="${place}" data-desk="${i}">${esc(f.path).replace(/\//g, "/<wbr>")}</button>
      ${f.state === "plain" ? "" : `<span class="state state--${f.state.replace("+", "-")}" data-state-key="${place}:${i}:${f.path}" data-state="${f.state}" data-path="${f.path}">${STATE_WORDS[f.state]}</span>`}
    </li>`).join("")}</ul>
    ${place === "you" ? peekHtml(d, r) : ""}
  </div>`;
}
function ghLeftHtml() {
    const gh = w.repos.github;
    const bs = Object.keys(gh.branches).sort((a, b) => (a === "main" ? -1 : b === "main" ? 1 : a.localeCompare(b)));
    const tree = G.treeOf(w, gh.branches.main);
    return `<div class="desk desk--gh">
    <p class="desk__title">${bs.length > 1 ? "Branches" : "Branch"}</p>
    <ul class="branches">${bs.map((b) => `<li><span class="dot" style="background:${colorOf(b)}"></span>${esc(b)}</li>`).join("")}</ul>
    <p class="gh-files">Files: ${Object.keys(tree).sort().map((p) => `<button type="button" class="fname" data-file="${p}" data-place="github" data-desk="0">${esc(p)}</button>`).join(" ")}</p>
  </div>`;
}
function prsHtml() {
    if (!w.prs.length)
        return "";
    const gh = w.repos.github;
    return w.prs.map((p) => {
        const headId = p.state === "merged" ? w.commits[p.mergeCommit].parents[1] : gh.branches[p.head];
        const baseId = p.state === "merged" ? w.commits[p.mergeCommit].parents[0] : gh.branches[p.base];
        // what the PR changes: from where the branch split off to its tip
        const base = [...G.ancestors(w, baseId)].filter((id) => G.ancestors(w, headId).has(id)).map((id) => w.commits[id]).sort((a, b) => b.n - a.n)[0];
        const diff = G.lineDiff(G.treeOf(w, base?.id)[mainFile(w)], G.treeOf(w, headId)[mainFile(w)]).filter((l) => l.t !== " ");
        const state = p.state === "merged" ? `<span class="pr__state pr__state--merged">Merged</span>` : `<span class="pr__state">Open</span>`;
        if (p.state === "merged" && ci !== PR_CHAPTER) {
            return `<p class="pr pr--line">${state} <b>Pull request #${p.n}, ${esc(p.title)}</b> <span class="pr__meta">${esc(p.head)} → ${esc(p.base)}</span></p>`;
        }
        return `<article class="pr">
      <header class="pr__head">${state}<h4>${esc(p.title)} <span>#${p.n}</span></h4>
        <p class="pr__meta">You want to merge <b style="color:${colorOf(p.head)}">${esc(p.head)}</b> into <b style="color:${colorOf(p.base)}">${esc(p.base)}</b></p></header>
      <div class="pr__diff"><p class="pr__file">${mainFile(w)}</p>${diff.map((l) => `<div class="dl dl--${l.t === "+" ? "add" : "del"}">${l.t} ${esc(l.s)}</div>`).join("") || `<div class="dl">(no changes)</div>`}</div>
      ${p.comments.map((c) => `<div class="pr__comment"><b>${esc(c.who)}</b> ${esc(c.text)}</div>`).join("")}
      ${p.approved ? `<p class="pr__ok">✓ Toby approved these changes</p>` : ""}
    </article>`;
    }).join("");
}
/* every commit any visible place has, oldest first: one column each */
function columns() {
    const all = new Set();
    for (const r of Object.values(w.repos))
        placeCommits(r).forEach((id) => all.add(id));
    return [...all].sort((a, b) => w.commits[a].n - w.commits[b].n);
}
function placeCommits(r) {
    const s = new Set();
    [...Object.values(r.branches), ...r.desks.map((d) => d.detached).filter(Boolean)]
        .forEach((id) => G.ancestors(w, id).forEach((x) => s.add(x)));
    return s;
}
/* which lane (row of the strip) each commit sits on: main's line at the
 * bottom, every other branch's own commits on a lane above it */
function lanes(r) {
    const m = new Map();
    const walk = (id, lane, br) => {
        while (id && !m.has(id)) {
            m.set(id, { lane, br });
            id = w.commits[id].parents[0];
        }
    };
    walk(r.branches.main, 0, "main");
    let k = 0;
    const others = Object.keys(r.branches).filter((b) => b !== "main")
        .sort((a, b) => w.commits[r.branches[a]].n - w.commits[r.branches[b]].n);
    for (const b of others)
        if (!m.has(r.branches[b]))
            walk(r.branches[b], 1 + (k++ % 2), b);
    // commits only reachable through merges (a merged branch that was deleted)
    for (const id of placeCommits(r))
        if (!m.has(id))
            m.set(id, { lane: 1, br: "?" });
    r.desks.forEach((d) => { if (d.detached && !m.has(d.detached))
        walk(d.detached, 1, "?"); });
    return m;
}
/* how big a strip is drawn and how far apart its commits sit: a short history
 * is drawn big and spread out to fill the space beside the folder; as it grows
 * it shrinks back to normal and only then scrolls */
function layoutOf(host, cols) {
    const n = Math.max(1, cols.length - 1);
    const avail = Math.max(0, host.clientWidth - 16); // a little slack so rounding never adds a scrollbar
    const scale = Math.max(1, Math.min(1.6, avail / (X0 * 2 + 30 + n * COL)));
    const col = cols.length > 1 ? Math.max(COL, Math.min(COL * 2.4, (avail / scale - X0 * 2 - 30) / n)) : COL;
    return { scale, col };
}
/* frame: an in-between drawing while the layout glides from the old spacing
 * to the new one; it draws only commits that were already there, inks nothing */
/* how long the pen takes over a new line: longer lines take longer, so every
 * one reads as drawn, never snapped in */
const lineMs = (p) => Math.max(300, Math.min(620, p.getTotalLength() * 4));
// returns true when the final drawing waits for a lane glide to finish
function drawStrip(id, cols, frame) {
    const [rid, dk] = id.split(":");
    const r = w.repos[rid];
    // a strip with a desk number shows that desk's HEAD; a repo with several desks
    // gives each its own strip, so the plain id is desk 1
    const deskOnly = dk !== undefined ? Number(dk) : (r && r.desks.length > 1 ? 0 : undefined);
    const host = document.querySelector(`[data-strip="${id}"]`);
    const svg = host?.querySelector("svg");
    if (!r || !svg)
        return false;
    const hostH = frame ? 0 : host.getBoundingClientRect().height;
    // what was drawn before this change, for the glide down when a lane is added
    const prevHave = frame ? undefined : lastHave.get(id), prevLabels = frame ? undefined : lastLabels.get(id);
    const all = placeCommits(r);
    const have = frame ? new Set([...all].filter((c) => frame.only.has(c))) : all;
    const L = lanes(r);
    const maxLane = Math.max(0, ...[...L.values()].map((v) => v.lane));
    let topPad = 0; // room above the top lane for labels of branch commits
    let off = frame?.dy ?? 0; // mid-glide, everything drawn this much higher
    const laneY = (l) => 26 + topPad + (maxLane - l) * 44 + off;
    const { scale, col } = frame ?? layoutOf(host, cols);
    if (!frame) {
        lastLayout.set(id, { scale, col });
        lastHave.set(id, all);
    }
    const x = (cid) => X0 + cols.indexOf(cid) * col;
    // labels under each column: you-are-here markers, then branch names
    const labels = new Map();
    const push = (cid, v) => { const a = labels.get(cid) ?? []; a.push(v); labels.set(cid, a); };
    if (!r.bare)
        r.desks.forEach((d, i) => {
            if (deskOnly !== undefined && i !== deskOnly)
                return;
            const h = G.headId(r, d);
            const learned = headKnown();
            if (h)
                push(h, { text: learned ? (rid === "albert" ? "Albert's HEAD" : "HEAD") : (rid === "albert" ? "Albert is here" : "you are here"), color: "var(--ink)", here: true, desk: i });
        });
    Object.entries(r.branches).sort(([a], [b]) => (a === "main" ? -1 : b === "main" ? 1 : 0)).forEach(([b, cid]) => push(cid, { text: b, color: colorOf(b) }));
    // mid-glide, labels stay where they were before the change and move with
    // their commit; they reach their new spots once the glide lands
    if (frame) {
        // each label keeps riding its old commit; if that commit is gone (Undo),
        // it shows at its new one instead, so a marker never vanishes mid-glide
        const now = new Map(labels), old = lastLabels.get(id) ?? new Map();
        const key = (lb) => (lb.here ? `here:${lb.desk}` : `br:${lb.text}`);
        const placed = new Set();
        labels.clear();
        const add = (cid, lb) => {
            if (placed.has(key(lb)))
                return;
            placed.add(key(lb));
            labels.set(cid, [...(labels.get(cid) ?? []), lb]);
        };
        old.forEach((arr, cid) => { if (have.has(cid))
            arr.forEach((lb) => add(cid, lb)); });
        now.forEach((arr, cid) => arr.forEach((lb) => add(cid, lb)));
    }
    else
        lastLabels.set(id, new Map(labels));
    if (!frame) {
        // where this place's newest version sits, for the marker at the strip's edge
        const tip = [...have].sort((a, b) => cols.indexOf(b) - cols.indexOf(a))[0];
        const lb = tip ? labels.get(tip)?.[0] : undefined;
        if (tip && lb)
            tipOf.set(id, { px: x(tip) * scale, lane: L.get(tip)?.lane ?? 0, text: lb.text, color: lb.color });
        else
            tipOf.delete(id);
    }
    // labels of commits on main hang below the line; labels of commits on the
    // top branch lane sit right above them (lower lanes keep theirs below), so a branch name is next to its branch
    const above = (cid) => { const l = L.get(cid)?.lane ?? 0; return l > 0 && l === maxLane; };
    topPad = Math.max(0, ...[...labels].filter(([c]) => above(c)).map(([, a]) => a.length * 21 + 8));
    // a sideways glide keeps main where it was; the lane glide then moves it
    if (frame && frame.dy === undefined && lastBase.has(id))
        off = lastBase.get(id) - laneY(0);
    const baseY = laneY(0);
    const maxLabels = Math.max(1, ...[...labels].filter(([c]) => !above(c)).map(([, a]) => a.length));
    const H = baseY - off + 34 + maxLabels * 21;
    const W = X0 * 2 + 30 + Math.max(0, cols.length - 1) * col;
    if (!frame && tipOf.has(id)) {
        const t = tipOf.get(id);
        t.y = (laneY(t.lane) - off) * scale;
    }
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    host.style.setProperty("--strip-scale", String(scale));
    svg.setAttribute("width", String(Math.floor(W * scale)));
    svg.setAttribute("height", String(Math.floor(H * scale)));
    // a new lane makes the graph taller and moves main down: main glides down
    // while the room above opens, instead of everything jumping at once
    // It redraws frame by frame, like the sideways glide, with no CSS transform
    // (Firefox on Android stops repainting lines inked under one), and only
    // then draws the new lines and dots.
    // (lane geometry is compared unscaled: a change of scale alone is the
    // sideways glide's job, not a new lane)
    if (!frame) {
        const was = lastBase.get(id);
        lastBase.set(id, baseY);
        if (was !== undefined && Math.abs(baseY - was) > 0.5 && !instant && !prefersReduced && prevHave) {
            easeHeight(host, hostH);
            if (prevLabels)
                lastLabels.set(id, prevLabels);
            const from = was - baseY, t0 = performance.now(), dur = 320;
            settleUntil = Math.max(settleUntil, t0 + dur + 20);
            const step = () => {
                const t = Math.min(1, (performance.now() - t0) / dur);
                if (t >= 1) {
                    drawStrip(id, cols);
                    syncScroll(false);
                    return;
                }
                drawStrip(id, cols, { scale, col, only: prevHave, k: 1, dy: from * Math.pow(1 - t, 3) });
                tweens.set(id, window.requestAnimationFrame(step));
            };
            step();
            return true;
        }
    }
    svg.innerHTML = "";
    const seen = drawn.get(id) ?? new Set();
    drawn.set(id, seen);
    const gEdges = el("g", { class: "edges" }), gNodes = el("g", { class: "nodes" }), gLabels = el("g", { class: "labels" });
    svg.append(gEdges, gNodes, gLabels);
    // a new commit's line draws first, at an even pace that takes longer the
    // longer it is (a branch's corner about half a second), and its dot is
    // inked as the line arrives
    const inkedInto = new Map();
    const ink = (p, key, dur = 400, into) => {
        if (frame)
            return;
        if (instant || seen.has(key)) {
            seen.add(key);
            return;
        }
        seen.add(key);
        if (into) {
            dur = lineMs(p);
            inkedInto.set(into, Math.max(inkedInto.get(into) ?? 0, dur));
            inkUntil = Math.max(inkUntil, performance.now() + dur);
            void drawOn(p, { duration: dur, even: true });
            return;
        }
        const delay = inkedInto.has(key.slice(2)) ? Math.round(inkedInto.get(key.slice(2)) * 0.85) : 0;
        inkUntil = Math.max(inkUntil, performance.now() + delay + dur);
        // a dot waiting for its line shows no fill either, until the pen gets there
        if (delay) {
            p.style.fillOpacity = "0";
            setTimeout(() => { p.style.transition = "fill-opacity .2s ease"; p.style.fillOpacity = ""; }, delay + dur * 0.4);
        }
        void drawOn(p, { duration: dur, delay });
    };
    const seed = (s) => [...s].reduce((a, c) => a + c.charCodeAt(0), 0);
    for (const cid of cols) {
        if (!have.has(cid))
            continue;
        const c = w.commits[cid];
        const me = L.get(cid);
        const cx = x(cid), cy = laneY(me.lane);
        c.parents.forEach((p, pi) => {
            if (!have.has(p))
                return;
            const pl = L.get(p);
            const px = x(p), py = laneY(pl.lane);
            const d = py === cy ? linePath(px + 13, py, cx - 13, cy, seed(cid) + pi) : (me.lane > pl.lane
                // between lanes, one rounded corner with the same pen: a branch leaves
                // its commit straight up (or down) and then runs along; a merge runs
                // along its own lane and then drops into the merge commit
                ? elbowPath(px, py + 12 * Math.sign(cy - py), cx - 13, cy, true, seed(cid) + pi)
                : elbowPath(px + 13, py, cx, cy - 12 * Math.sign(cy - py), false, seed(cid) + pi));
            const col = colorOf(pi === 1 ? L.get(p).br : me.br);
            const path = el("path", { d, class: "edge", stroke: col, "data-to": cid });
            gEdges.append(path);
            if (arriving.has(`${rid}:${cid}`))
                path.style.opacity = "0";
            ink(path, `e:${p}>${cid}`, 400, cid);
        });
        const col = colorOf(me.br);
        const g = el("g", { class: "commit", "data-c": cid, style: `transform-origin:${cx}px ${cy}px${arriving.has(`${rid}:${cid}`) ? ";opacity:0" : ""}` });
        const node = el("path", { d: circlePath(cx, cy, 12, seed(cid)), class: "node", stroke: col });
        const t = el("title");
        t.textContent = `${c.msg}\nby ${c.author} · ${G.short(cid)}`;
        g.append(t, node);
        if (c.author !== "You") {
            const s = el("text", { x: cx, y: cy + 4.5, class: "node__who" });
            s.textContent = c.author[0];
            g.append(s);
        }
        if (c.parents.length > 1)
            g.append(el("path", { d: circlePath(cx, cy, 5, seed(cid) + 3), class: "node__merge", stroke: col }));
        gNodes.append(g);
        ink(node, `n:${cid}`, 340);
    }
    for (const [cid, arr] of labels) {
        if (!have.has(cid))
            continue;
        const cx = x(cid);
        const top = laneY(L.get(cid)?.lane ?? 0);
        const up = above(cid);
        gLabels.append(el("path", { d: up ? linePath(cx, top - 14, cx, top - 17, seed(cid)) : linePath(cx, top + 14, cx, baseY + 26, seed(cid)), class: "label__tie", "data-tie": cid }));
        arr.forEach((lb, i) => {
            const y = up ? top - 24 - i * 21 : baseY + 42 + i * 21;
            // mid-glide a HEAD marker moves from its old column toward its new one
            const lx = cx; // mid-glide, labels ride along with their commit
            const tx = el("text", { x: lx, y, class: `label ${lb.here ? "label--here" : ""}`, fill: lb.color });
            tx.textContent = lb.text;
            if (lb.here) {
                // HEAD (or "you are here") travels as one piece: a little hand-drawn
                // ink arrowhead pointing up at the commit, with the word under it
                const g = el("g", { class: "here", "data-here": `${id}:${lb.desk}`, "data-lab": `${id}:here:${lb.desk}`, "data-at": cid });
                const s = seed(cid) % 7;
                g.append(el("path", {
                    class: "here__arrow",
                    // straight sides like a pen stroke, the base sagging a hair
                    // under the commit it points up at it; above a branch commit it points down
                    d: up ? `M ${lx - 4.6} ${y + 3.6} L ${lx + 0.2 + s * 0.05} ${y + 11.4} L ${lx + 4.7} ${y + 3.3} Q ${lx} ${y + 2.6} ${lx - 4.6} ${y + 3.6} Z`
                        : `M ${lx - 4.6} ${y - 12.6} L ${lx + 0.2 + s * 0.05} ${y - 20.6} L ${lx + 4.7} ${y - 12.3} Q ${lx} ${y - 11.5} ${lx - 4.6} ${y - 12.6} Z`,
                }), tx);
                gLabels.append(g);
            }
            else {
                tx.setAttribute("data-lab", `${id}:br:${lb.text}`);
                tx.setAttribute("data-at", cid);
                gLabels.append(tx);
            }
            if (frame)
                return;
            const k = `l:${cid}:${lb.text}`;
            // the plain label turning into the git word gets a little bounce
            const swapped = lb.here && /HEAD/.test(lb.text) && !seen.has(k) && [...seen].some((x) => x.startsWith(`l:${cid}:`) && /is here$/.test(x));
            if (!instant && !seen.has(k))
                tx.classList.add(swapped ? "is-swap" : "is-new");
            seen.add(k);
        });
    }
    if (!frame)
        hideArrivingLabels(rid, gLabels);
    return false;
}
/* when a change re-spaces a strip (a new commit makes room), everything that
 * was already there glides to its new spot; new commits are inked once it lands */
/* a version still on its way shows no branch names yet (a HEAD marker moving
 * onto it keeps sliding, so you see where it is going) */
function hideArrivingLabels(rid, g) {
    // visibility, not opacity: a label's own pop-in animation would override opacity
    g.querySelectorAll("text.label[data-at]").forEach((t) => { if (arriving.has(`${rid}:${t.dataset.at}`))
        t.style.visibility = "hidden"; });
    g.querySelectorAll("[data-tie]").forEach((t) => {
        const cid = t.dataset.tie;
        if (arriving.has(`${rid}:${cid}`) && !g.querySelector(`.here[data-at="${cid}"]`))
            t.style.visibility = "hidden";
    });
}
const lastLayout = new Map();
const lastBase = new Map();
const lastHave = new Map();
const lastLabels = new Map();
const tweens = new Map();
let settleUntil = 0;
let inkUntil = 0; // when the pen finishes the newest lines and dots
function glideStrip(id, cols, heres) {
    const host = document.querySelector(`[data-strip="${id}"]`);
    const prev = lastLayout.get(id), had = lastHave.get(id);
    window.cancelAnimationFrame(tweens.get(id) ?? 0);
    const finish = (glided = false) => {
        // labels start from where the glide left them; if a new commit appeared,
        // they hold still while it is drawn and connected, then step onto it
        const from = glided ? hereSpots() : heres;
        const r = w.repos[id.split(":")[0]]; // a problem can begin in a plain folder
        const grew = !!had && !!r && [...placeCommits(r)].some((c) => !had.has(c));
        host?.classList.remove("is-gliding");
        // labels only slide on the final drawing, never on a lane glide's first frame
        if (!drawStrip(id, cols) && !instant)
            slideHere(from, id, grew ? 380 : 0);
        syncScroll();
    };
    if (instant || prefersReduced || !host || !prev || !had || !w.repos[id.split(":")[0]])
        return finish();
    const next = layoutOf(host, cols);
    if (Math.abs(next.scale - prev.scale) < 0.01 && Math.abs(next.col - prev.col) < 0.5)
        return finish();
    const dur = 320, t0 = performance.now();
    host.classList.add("is-gliding"); // no scrollbar flashing while it moves
    settleUntil = Math.max(settleUntil, t0 + dur);
    const ease = (t) => 1 - Math.pow(1 - t, 3);
    const step = () => {
        const now = performance.now(); // one clock, as in drawOn
        const k = ease(Math.min(1, (now - t0) / dur));
        if (k >= 1)
            return finish(true);
        drawStrip(id, cols, { scale: prev.scale + (next.scale - prev.scale) * k, col: prev.col + (next.col - prev.col) * k, only: had, k });
        tweens.set(id, window.requestAnimationFrame(step));
    };
    tweens.set(id, window.requestAnimationFrame(step));
}
/* keep every strip scrolled together, and pinned to the newest versions.
 * Phones: the strips don't scroll themselves; one invisible scroller laid over
 * the whole overview takes the swipe (with the phone's own momentum) and every
 * strip copies its one position in the same frame, so they can't drift apart.
 * Wider screens: only the strip you're touching leads; the rest follow it and
 * never echo their own scroll back. */
let lead = null;
/* a place far behind the others has all its versions left of what the strip
 * shows; its newest one's label then waits at the left edge with an arrow */
const tipOf = new Map();
/* a label's box only changes when the strip is drawn again, which makes new
 * label elements, so it is measured once per element instead of per scroll */
const labelBoxes = new WeakMap();
function labelBox(l) {
    const key = `${l.getAttribute("x")}|${l.textContent}`;
    let b = labelBoxes.get(l);
    if (b?.key !== key) {
        const r = l.getBBox();
        b = { key, x: r.x, w: r.width };
        labelBoxes.set(l, b);
    }
    return b;
}
function edgeMarksOf(s) {
    if (!s.isConnected || !s.dataset.strip || !s.closest("#world"))
        return;
    // a label the strip's edge cuts in half reads as noise ("ck"), so it waits
    // until you scroll it fully into view
    const svg = s.querySelector("svg");
    const vb = svg?.viewBox.baseVal;
    if (svg && vb?.width) {
        const k = svg.width.baseVal.value / vb.width;
        const left = s.scrollLeft, right = left + s.clientWidth;
        svg.querySelectorAll("text.label").forEach((l) => {
            const b = labelBox(l);
            l.classList.toggle("is-cut", b.x * k < left - 2 || (b.x + b.w) * k > right + 2);
        });
    }
    const t = tipOf.get(s.dataset.strip);
    let m = s.querySelector(":scope > .strip__edge");
    if (!t || !svg || t.px >= s.scrollLeft + 12) {
        m?.remove();
        return;
    }
    if (!m) {
        m = document.createElement("div");
        m.className = "strip__edge";
        m.setAttribute("aria-hidden", "true");
        s.prepend(m);
    }
    const html = `<span style="color:${t.color};top:${Math.round((t.y ?? 26) - 12)}px">← ${esc(t.text)}</span>`;
    if (m.innerHTML !== html)
        m.innerHTML = html;
}
function edgeMarks() {
    document.querySelectorAll("#world .strip[data-strip]").forEach(edgeMarksOf);
}
/* while scrolling: only the strips that moved, at most once a frame */
const edgeDue = new Set();
let edgeRaf = 0;
function edgeMarksSoon(s) {
    edgeDue.add(s);
    if (edgeRaf)
        return;
    edgeRaf = requestAnimationFrame(() => {
        edgeRaf = 0;
        const due = [...edgeDue];
        edgeDue.clear();
        due.forEach(edgeMarksOf);
    });
}
// pin: jump to the newest versions, after the graph itself changed. A resize
// (a phone's address bar sliding away mid-scroll is one) keeps where you are.
function syncScroll(pin = true) {
    const strips = [...document.querySelectorAll(".strip")];
    if (lead && !lead.isConnected)
        lead = null;
    const ov = ovScroller();
    strips.forEach((s) => {
        if (pin)
            s.scrollLeft = s.scrollWidth;
        const take = () => { lead = s; };
        s.onpointerdown = take;
        s.onwheel = take;
        s.ontouchstart = take;
        s.onscroll = () => {
            edgeMarksSoon(s);
            if (narrow() || (lead && lead !== s))
                return;
            strips.forEach((o) => { if (o !== s)
                o.scrollLeft = s.scrollLeft; });
        };
    });
    placeOv();
    if (pin)
        ov.scrollLeft = ov.scrollWidth;
    else if (narrow())
        strips.forEach((s) => { s.scrollLeft = ov.scrollLeft; });
    edgeMarks();
}
function ovScroller() {
    let ov = document.querySelector("#world > .ov-scroll");
    if (ov)
        return ov;
    ov = document.createElement("div");
    ov.className = "ov-scroll";
    ov.setAttribute("aria-hidden", "true");
    ov.innerHTML = `<div class="ov-scroll__w"></div>`;
    $("#world").append(ov);
    ov.addEventListener("scroll", () => {
        const x = ov.scrollLeft;
        // each strip that moves gets its own scroll event, which redoes its marks
        document.querySelectorAll("#world .strip").forEach((s) => { s.scrollLeft = x; });
    }, { passive: true });
    new ResizeObserver(placeOv).observe($("#world"));
    return ov;
}
/* the scroller covers the overview, from the first place's name down to the last line */
function placeOv() {
    const ov = document.querySelector("#world > .ov-scroll");
    if (!ov)
        return;
    if (!narrow()) {
        ov.hidden = true;
        return;
    }
    const parts = overview();
    const strips = [...document.querySelectorAll("#world .strip")].filter((e) => e.getBoundingClientRect().height > 0);
    if (!parts.length || !strips.length) {
        ov.hidden = true;
        return;
    }
    ov.hidden = false;
    const box = $("#world").getBoundingClientRect();
    const top = Math.min(...parts.map((e) => e.getBoundingClientRect().top)) - box.top;
    const bottom = Math.max(...parts.map((e) => e.getBoundingClientRect().bottom)) - box.top;
    const s0 = strips[0].getBoundingClientRect();
    ov.style.top = `${top}px`;
    ov.style.height = `${bottom - top}px`;
    // same inner width as the lines, so both reach their ends together
    ov.style.left = `${s0.left - box.left + strips[0].clientLeft}px`;
    ov.style.width = `${strips[0].clientWidth}px`;
    const w = Math.max(...strips.map((s) => s.scrollWidth));
    ov.firstElementChild.style.width = `${w}px`;
}
function snapshotFx() {
    const have = {};
    for (const [id, r] of Object.entries(w.repos))
        have[id] = placeCommits(r);
    const staged = [...document.querySelectorAll("[data-state-key]")]
        .filter((c) => /^staged/.test(c.dataset.state) && c.dataset.state !== "staged-deleted")
        .map((c) => ({ path: c.dataset.path, place: c.dataset.stateKey.split(":")[0], rect: c.closest(".file-row").getBoundingClientRect() }));
    return { have, staged, y: window.scrollY };
}
/* phones: after the page glides down to the graphs, what the step just
 * explained is above the screen. A pill over the step bar points back up to
 * it, and goes away once you're back there or on another step */
let backUpFor = "";
function armBackUp() {
    const after = document.querySelector("#lesson .after");
    if (!after || after.getBoundingClientRect().top >= topEdge())
        return;
    backUpFor = `${ci}:${bi}`;
    $("#back-up").hidden = false;
}
const topEdge = () => Math.max(0, $(".top").getBoundingClientRect().bottom);
function checkBackUp() {
    const pill = $("#back-up");
    if (pill.hidden)
        return;
    const after = document.querySelector("#lesson .after");
    if (backUpFor !== `${ci}:${bi}` || !after || after.getBoundingClientRect().top >= topEdge())
        pill.hidden = true;
}
/* phones: every place's history line sits together in one overview. Before
 * anything changes in it, the page glides just far enough that the overview
 * sits above the step bar (or, if it's too tall, the line that changes) */
const overview = () => [...document.querySelectorAll("#world .place > .place__head, #world .strip")].filter((e) => e.getBoundingClientRect().height > 0);
function bringIntoView(els, focus) {
    if (!els.length)
        return Promise.resolve();
    const rs = els.map((e) => e.getBoundingClientRect());
    let r = { top: Math.min(...rs.map((x) => x.top)), bottom: Math.max(...rs.map((x) => x.bottom)) };
    const bar = document.querySelector(".lesson__nav");
    const floor = (bar && getComputedStyle(bar).position === "fixed" ? bar.getBoundingClientRect().top : window.innerHeight) - 16;
    if (r.bottom - r.top > floor - 12 && focus)
        r = focus.getBoundingClientRect();
    let dy = r.bottom > floor ? r.bottom - floor : 0;
    const top = topEdge() + 12; // below the header, which stays pinned on phones
    if (r.top - dy < top)
        dy = r.top - top;
    if (Math.abs(dy) < 4)
        return Promise.resolve();
    window.scrollBy({ top: dy, behavior: prefersReduced ? "auto" : "smooth" });
    return new Promise((res) => {
        let done = false;
        const fin = () => { if (!done) {
            done = true;
            res();
        } };
        window.addEventListener("scrollend", fin, { once: true });
        setTimeout(fin, 700);
    });
}
const nodeEl = (place, cid) => document.querySelector(`[data-strip="${place}"] [data-c="${cid}"]`);
const centre = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
const shown = (el) => el.getBoundingClientRect().width > 0;
function celebrate(before, ok, who = "you") {
    if (!ok) {
        const box = $("#lesson").querySelector(".do");
        box?.classList.add("shake");
        return;
    }
    if (prefersReduced)
        return;
    void worldReady.then(() => celebrateNow(before, who));
}
function celebrateNow(before, who) {
    // wait for the graph to stop moving, and for the pen to (nearly) reach the
    // new dot: the files then fly in as it is finished, and the pop lands on it
    const wait = Math.max(0, settleUntil - performance.now(), inkUntil - 420 - performance.now());
    if (wait > 0) {
        setTimeout(() => celebrateNow(before, who), wait + 20);
        return;
    }
    requestAnimationFrame(async () => {
        let delay = 0;
        let staged = before.staged;
        const shifting = [...document.querySelectorAll("#world .strip, #world .strip__svg")].flatMap((el) => el.getAnimations());
        await Promise.all(shifting.map((m) => m.finished.catch(() => undefined)));
        if (narrow()) {
            // the card above grows with the result first; measure only once it has
            const moving = [$("#lesson"), ...document.querySelectorAll("#world .place")].flatMap((el) => el.getAnimations());
            await Promise.all(moving.map((m) => m.finished.catch(() => undefined)));
            await bringIntoView(overview(), document.querySelector(`.place[data-place="${phoneTab}"] .strip`));
            // the files fly from where their rows sit now, not where they sat before
            staged = staged.flatMap((s) => {
                const row = document.querySelector(`.place[data-place="${s.place}"] [data-file="${CSS.escape(s.path)}"]`)?.closest(".file-row");
                const rect = row?.getBoundingClientRect();
                return rect && rect.height ? [{ ...s, rect }] : [];
            });
        }
        // new versions made here pop first; then the ones that came from
        // another place fly over, staggered. A version made and sent in one go
        // (Albert commits and pushes) leaves its new dot once that dot has popped.
        const list = arrivalsOf(before, who);
        const poppedAt = new Map();
        for (const a of list.filter((x) => !x.from)) {
            const target = nodeEl(a.id, a.cid);
            if (!target || !shown(target))
                continue;
            if (target.closest(".place.is-new"))
                delay = Math.max(delay, 480);
            const files = staged.filter((s) => s.place === a.id);
            saved(target, w.commits[a.cid], files, delay);
            poppedAt.set(a.cid, delay + (files.length ? 420 + files.length * 40 : 0));
            delay += 110;
        }
        for (const a of list.filter((x) => x.from)) {
            const target = nodeEl(a.id, a.cid), src = nodeEl(a.from, a.cid);
            // a line that is not on screen (GitHub's, while the page shows another tab) gets no flight
            if (!target || !src || !shown(target) || !shown(src)) {
                landed(a.id, a.cid);
                continue;
            }
            if (target.closest(".place.is-new"))
                delay = Math.max(delay, 480);
            const start = poppedAt.has(a.cid) ? Math.max(delay, poppedAt.get(a.cid) + 420) : delay;
            travel(src, target, a.id === "github" ? "push" : "pull", start);
            delay = start + 110;
        }
    });
}
function arrivalsOf(before, who) {
    const out = [];
    const maker = who === "albert" ? "albert" : "you";
    for (const [id, r] of Object.entries(w.repos)) {
        const was = before.have[id] ?? new Set();
        const fresh = [...placeCommits(r)].filter((c) => !was.has(c)).sort((a, b) => w.commits[a].n - w.commits[b].n);
        for (const cid of fresh) {
            const order = id === "github" ? [who, ...Object.keys(before.have)] : ["github"];
            let from = order.find((o) => o !== id && before.have[o]?.has(cid) && w.repos[o] && placeCommits(w.repos[o]).has(cid));
            if (!from && id === "github" && w.repos[maker] && placeCommits(w.repos[maker]).has(cid))
                from = maker;
            out.push({ id, cid, from });
        }
    }
    return out;
}
/* versions on their way stay hidden in the graph until their dot lands, so a
 * graph never shows them first, hides them, then flies them in */
const arriving = new Set();
function markArrivals(before, who) {
    if (prefersReduced)
        return;
    const list = arrivalsOf(before, who).filter((a) => a.from);
    list.forEach((a) => arriving.add(`${a.id}:${a.cid}`));
    // never leave one hidden if its flight is skipped
    if (list.length)
        setTimeout(() => list.forEach((a) => landed(a.id, a.cid)), 6000);
}
function landed(place, cid) {
    if (!arriving.delete(`${place}:${cid}`))
        return;
    document.querySelectorAll(`[data-strip^="${place}"] [data-c="${cid}"], [data-strip^="${place}"] .edge[data-to="${cid}"]`).forEach((n) => (n.style.opacity = ""));
    // its branch names pop in with it
    document.querySelectorAll(`[data-strip^="${place}"] text.label[data-at="${cid}"], [data-strip^="${place}"] [data-tie="${cid}"]`).forEach((n) => {
        if (!n.style.visibility)
            return;
        n.style.visibility = "";
        if (n.matches("text.label")) {
            n.classList.remove("is-new");
            void n.getBoundingClientRect();
            n.classList.add("is-new");
        }
    });
}
function fx() { return $("#fx"); }
/* a new commit: the packed files fly into the dot, the dot pops, the note floats up */
function saved(target, c, files, delay) {
    const to = centre(target.getBoundingClientRect());
    const fly = files.length ? 420 : 0;
    files.slice(0, 4).forEach((f, i) => {
        const chip = document.createElement("span");
        chip.className = "fx-file";
        chip.textContent = f.path;
        chip.style.left = `${f.rect.left}px`;
        chip.style.top = `${f.rect.top}px`;
        fx().append(chip);
        const dx = to.x - f.rect.left - 30, dy = to.y - f.rect.top - 10;
        chip.animate([
            { transform: "translate(0,0) scale(1)", opacity: 1 },
            { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 30}px) scale(.8)`, opacity: 1, offset: 0.55 },
            { transform: `translate(${dx}px, ${dy}px) scale(.2)`, opacity: 0 },
        ], { duration: fly, delay: delay + i * 60, easing: "cubic-bezier(.5,0,.6,1)" }).finished.then(() => chip.remove());
    });
    setTimeout(() => {
        pop(target);
        ring(to, "var(--accent)");
        const note = document.createElement("span");
        note.className = "fx-note";
        note.innerHTML = `✓ new version: <b>${esc(c.msg)}</b>`;
        note.style.left = `${to.x}px`;
        note.style.top = `${to.y - 44}px`;
        fx().append(note);
        note.animate([
            { transform: "translate(-50%, 6px) scale(.9)", opacity: 0 },
            { transform: "translate(-50%, -6px) scale(1)", opacity: 1, offset: 0.2 },
            { transform: "translate(-50%, -10px)", opacity: 1, offset: 0.8 },
            { transform: "translate(-50%, -22px)", opacity: 0 },
        ], { duration: 1600, easing: "ease-out" }).finished.then(() => note.remove());
    }, delay + fly + files.length * 40);
}
/* a commit travels between places: a dot flies from one row to the other */
function travel(from, to, kind, delay) {
    if (!(to instanceof SVGGElement)) {
        setTimeout(() => fly(from, to, kind), delay);
        return;
    }
    arriving.add(`${placeOf(to)}:${to.dataset.c}`);
    to.style.opacity = "0";
    // the line into this commit waits for it too, and is drawn as the dot lands
    const lines = [...(to.ownerSVGElement?.querySelectorAll(`.edge[data-to="${to.dataset.c}"]`) ?? [])];
    lines.forEach((l) => { l.style.opacity = "0"; void drawOn(l, { duration: 1 }); });
    setTimeout(() => fly(from, to, kind, lines), delay);
}
const placeOf = (n) => (n.closest("[data-strip]")?.dataset.strip ?? "").split(":")[0];
function fly(from, to, kind, lines = []) {
    const delay = 0;
    const a = centre(from.getBoundingClientRect()), b = centre(to.getBoundingClientRect());
    const dot = document.createElement("span");
    dot.className = `fx-dot fx-dot--${kind}`;
    dot.style.left = `${a.x}px`;
    dot.style.top = `${a.y}px`;
    fx().append(dot);
    if (to instanceof SVGGElement)
        to.style.opacity = "0";
    const lift = Math.min(60, Math.abs(b.y - a.y) * 0.25);
    dot.animate([
        { transform: "translate(-50%,-50%) scale(.6)" },
        { transform: `translate(calc(-50% + ${(b.x - a.x) * 0.5 + 18}px), calc(-50% + ${(b.y - a.y) * 0.5 - lift}px)) scale(1.15)`, offset: 0.5 },
        { transform: `translate(calc(-50% + ${b.x - a.x}px), calc(-50% + ${b.y - a.y}px)) scale(.9)` },
    ], { duration: 460, delay, easing: "cubic-bezier(.45,0,.35,1)" }).finished.then(() => {
        dot.remove();
        if (to instanceof SVGGElement) {
            // the graph may have been redrawn mid-flight: land on what is there now
            const place = placeOf(to), cid = to.dataset.c;
            landed(place, cid);
            const now = nodeEl(place, cid);
            if (now && now !== to) {
                to = now;
                lines = [...(now.ownerSVGElement?.querySelectorAll(`.edge[data-to="${cid}"]`) ?? [])];
            }
        }
        // its line grows into it at the same even pace as a new commit's
        lines.forEach((l) => { l.style.opacity = ""; void drawOn(l, { duration: lineMs(l), even: true }); });
        to.style.opacity = "";
        pop(to);
        ring(b, kind === "push" ? "var(--pen-remote)" : "var(--pen-blue)");
    });
}
function pop(g) {
    g.classList.remove("is-pop");
    void g.getBoundingClientRect();
    g.classList.add("is-pop");
}
function ring(p, color) {
    const r = document.createElement("span");
    r.className = "fx-ring";
    r.style.left = `${p.x}px`;
    r.style.top = `${p.y}px`;
    r.style.borderColor = color;
    fx().append(r);
    r.animate([{ transform: "translate(-50%,-50%) scale(.4)", opacity: 0.9 }, { transform: "translate(-50%,-50%) scale(2.6)", opacity: 0 }], { duration: 620, easing: "cubic-bezier(.2,.7,.3,1)" }).finished.then(() => r.remove());
}
/* ----------------------------------------------------------------- editor */
let edit = null;
function openEditor(place, deskI, file) {
    const dlg = $("#editor");
    const ta = $("#editor-text");
    const r = w.repos[place];
    const readOnly = place !== "you";
    let text;
    if (place === "github")
        text = G.treeOf(w, r.branches.main)[file] ?? "";
    else if (!r)
        text = w.folder?.[file] ?? "";
    else
        text = r.desks[deskI].work[file] ?? "";
    edit = { place, desk: deskI, file };
    const d = r?.desks[deskI];
    $("#editor-where").textContent = place === "github" ? "On GitHub, branch main (read only)" : place === "albert" ? "On Albert's laptop (read only)"
        : d ? `On your laptop, in ${d.path.replace("~/", "")}${d.branch ? `, branch ${d.branch}` : ""}` : "On your laptop";
    $("#editor-title").textContent = file;
    ta.value = text;
    ta.readOnly = readOnly;
    $("#editor-save").hidden = readOnly;
    // other files in the same folder, as tabs
    const files = place === "github" ? Object.keys(G.treeOf(w, r.branches.main)) : r ? Object.keys(r.desks[deskI].work) : Object.keys(w.folder ?? {});
    const beatFiles = beat().edit?.files;
    $("#editor-tabs").innerHTML = files.length > 1 && place === "you"
        ? files.sort().map((f) => `<button type="button" class="tab ${f === file ? "is-on" : ""}" data-tab="${f}">${esc(f)}${beatFiles?.includes(f) ? " ✎" : ""}</button>`).join("") : "";
    $("#editor-tabs").querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => {
        saveEditor(false);
        openEditor(place, deskI, b.dataset.tab);
    }));
    $("#editor-note").innerHTML = readOnly ? "" : beat().kind === "edit" && beat().edit?.files.includes(file) && !beatDone
        ? `Your task: <b>${esc(beat().edit.ask(w))}</b>. Type anywhere in the file.` : "";
    renderResolver(text, readOnly);
    if (!dlg.open)
        dlg.showModal();
    fitEditor();
    if (!readOnly && !G.hasMarkers(text)) {
        ta.focus();
        const end = text.indexOf("\n\n", text.indexOf("- "));
        ta.setSelectionRange(end > 0 ? end : text.length, end > 0 ? end : text.length);
    }
}
/* the editor is as tall as its text plus one empty line, and grows as you type */
function fitEditor() {
    const ta = $("#editor-text");
    const line = parseFloat(getComputedStyle(ta).lineHeight) || 22;
    ta.style.height = "auto";
    ta.style.height = `${ta.scrollHeight + line}px`;
}
/* the conflict picker: choosing a side only previews it in the file below;
 * nothing is kept until Save file, and Start over brings the conflict back */
let resolverKept = "";
function renderResolver(text, readOnly, picked = "") {
    if (!picked)
        resolverKept = "";
    const box = $("#resolver");
    const m = text.match(/<<<<<<< [^\n]*\n([\s\S]*?)=======\n([\s\S]*?)>>>>>>> [^\n]*\n?/);
    if (!m || readOnly) {
        box.hidden = true;
        box.innerHTML = "";
        return;
    }
    box.hidden = false;
    const opt = (key, cls, label, code) => `<button type="button" class="pick ${cls} ${picked === key ? "is-picked" : ""}" data-pick="${key}" aria-pressed="${picked === key}"><span>${label}</span><code>${code}</code></button>`;
    box.innerHTML = `<p class="resolver__k">The same line, changed two ways.</p>
    <div class="resolver__opts">
      ${opt("mine", "", "Your version", esc(m[1].trim()))}
      ${opt("theirs", "pick--friend", "Albert's version", esc(m[2].trim()))}
      ${opt("both", "pick--both", "Keep both lines", `${esc(m[1].trim())}<br>${esc(m[2].trim())}`)}
    </div>
    <p class="resolver__raw">${picked ? `Previewing your pick in the file below. Happy with it? Press <b>Save file</b>. <button type="button" class="resolver__reset" data-reset>Start over</button>`
        : "The file below is how git left it: your version between <code>&lt;&lt;&lt;&lt;&lt;&lt;&lt;</code> and <code>=======</code>, Albert's between <code>=======</code> and <code>&gt;&gt;&gt;&gt;&gt;&gt;&gt;</code>. Pick above, or fix it by hand."}</p>`;
    box.querySelectorAll("[data-pick]").forEach((b) => b.addEventListener("click", () => {
        const keep = b.dataset.pick === "mine" ? m[1] : b.dataset.pick === "theirs" ? m[2] : m[1] + m[2];
        // swap only the clash (or the last pick) inside what's in the box now, so
        // anything typed by hand elsewhere in the file stays
        const ta = $("#editor-text");
        const cur = ta.value.includes(m[0]) ? m[0] : resolverKept;
        ta.value = cur && ta.value.includes(cur) ? ta.value.replace(cur, () => keep) : text.replace(m[0], () => keep);
        resolverKept = keep;
        fitEditor();
        renderResolver(text, readOnly, b.dataset.pick);
    }));
    box.querySelector("[data-reset]")?.addEventListener("click", () => {
        const ta = $("#editor-text");
        ta.value = resolverKept && ta.value.includes(resolverKept) ? ta.value.replace(resolverKept, () => m[0]) : text;
        resolverKept = "";
        fitEditor();
        renderResolver(text, readOnly);
    });
}
function saveEditor(close) {
    if (!edit || edit.place !== "you")
        return;
    keepForUndo();
    const r = w.repos.you;
    const text = $("#editor-text").value.replace(/\r/g, "");
    const fixed = text.endsWith("\n") ? text : text + "\n";
    if (r)
        r.desks[edit.desk].work[edit.file] = fixed;
    else if (w.folder)
        w.folder[edit.file] = fixed;
    if (beat().solve)
        w.vars.typed = "1"; // something to start over from
    if (close)
        $("#editor").close();
    afterChange();
}
/* ------------------------------------------------------------------- boot */
/* Ctrl+Shift+R starts fresh. A hard refresh skips the browser cache, so the
 * forever-cached reload-probe.js comes over the network (transferSize > 0);
 * on a normal reload it comes from cache (0). Only then is progress wiped. */
function hardRefresh() {
    const nav = performance.getEntriesByType("navigation")[0];
    if (nav?.type !== "reload")
        return false;
    const probe = performance.getEntriesByType("resource").find((e) => e.name.includes("reload-probe.js"));
    // a full download carries headers plus body; a revalidated copy (304) only headers
    return !!probe && probe.transferSize > 0 && probe.transferSize > probe.encodedBodySize;
}
/* go to another track: this one's progress is saved, the other's picked up
 * where you left it (or its start, the first time) */
function switchTrack(t) {
    if (t === track)
        return;
    save();
    clearSelection();
    closeExplain();
    for (const k of Object.keys(choices))
        delete choices[k];
    setTrack(t);
    history = [];
    skills = {};
    outer = review = null;
    openTool = null;
    // the other track's open issue, pull request, run and filters stay behind
    ghState = { tab: "code" };
    if (load(true)) {
        undoStack = [];
        ranActs.clear();
        lastPlace = null;
        termDesk = beatDesk();
        instant = true;
        renderAll();
        instant = false;
        save();
    }
    else
        goto(0, 0, { replay: true });
    $("#lesson").scrollTop = 0;
    window.scrollTo({ top: 0 });
}
/* the four tracks as rows, each with how far you got: a tick once you reached
 * its end, the chapter you are on once you started */
function tracksHtml() {
    return tracks.map((t) => {
        const s = t === track ? { ci, bi } : savedOf(t);
        const n = t.chapters.length;
        const done = !!s && s.ci === n - 1 && isRecap(t.chapters[n - 1]);
        const started = !!s && (s.ci > 0 || s.bi > 0);
        const prog = done ? `<span class="track-row__done" aria-label="finished">✓</span>`
            : started ? `<span class="track-row__n" aria-label="chapter ${s.ci + 1} of ${n}">${s.ci + 1}/${n}</span>` : "";
        return `<li><button type="button" class="track-row ${t === track ? "is-now" : ""}" data-to-track="${t.id}" ${t === track ? 'aria-current="true"' : ""}>${trackIcon(t.id)}<b>${esc(t.title)}</b>${prog}</button></li>`;
    }).join("");
}
function boot() {
    if (hardRefresh()) {
        try {
            tracks.forEach((t) => localStorage.removeItem(keyOf(t)));
            [TRACK_KEY, MODE_KEY, "htg-intro-seen"].forEach((k) => localStorage.removeItem(k));
        }
        catch { /* private mode */ }
    }
    const q = new URLSearchParams(location.search);
    const qm = q.get("mode");
    // a link to a step names its track (no t means git); otherwise the track you were on
    let savedTrack = null;
    try {
        savedTrack = localStorage.getItem(TRACK_KEY);
    }
    catch { /* private mode */ }
    setTrack(trackById(q.get("t")) ?? (q.has("ch") ? git : trackById(savedTrack) ?? git));
    // your typed choices apply to every rebuilt step, whichever way you arrive
    // and so do the words you've earned
    try {
        const kept = JSON.parse(localStorage.getItem(keyOf(track)) ?? "{}");
        Object.assign(choices, kept.choices ?? {});
        skills = kept.skills ?? {};
        seed = kept.seed ?? seed;
    }
    catch { /* none saved */ }
    try {
        mode = localStorage.getItem(MODE_KEY) ?? mode;
    }
    catch { /* private mode */ }
    if (qm)
        mode = qm;
    if (q.has("ch")) {
        const c = Math.max(0, Math.min(chapters.length - 1, Number(q.get("ch")) - 1));
        const b = Math.max(0, Math.min(chapters[c].beats.length - 1, Number(q.get("b") ?? 1) - 1));
        goto(c, b, { replay: true });
    }
    else if (load()) {
        try {
            mode = localStorage.getItem(MODE_KEY) ?? mode;
        }
        catch { /* private mode */ }
        if (qm)
            mode = qm;
        instant = true;
        renderAll();
        instant = false;
    }
    else {
        goto(0, 0, { replay: true });
    }
    // the intro never resets progress: Start just carries on where you are
    // (on a first visit that is the beginning anyway)
    const intro = () => showIntro(mode, track.id, (m, id) => {
        mode = m;
        const t = trackById(id) ?? track;
        if (t !== track)
            switchTrack(t);
        renderMode();
        renderLesson();
        save();
    });
    if (q.has("intro") || (!introSeen() && !q.has("ch")))
        intro();
    $(".brand").addEventListener("click", (e) => { e.preventDefault(); intro(); });
    if (q.has("done")) {
        // dev: finish the current beat the typical way, to screenshot its after state
        const before = w;
        showDone(ci, bi);
        instant = true;
        renderAll();
        instant = false;
        // the GitHub page turns to what the step changed, as it does in play
        if (track.id !== "git") {
            ghState = nextGhState(ghState, before, w, beat().ghTab);
            renderWorld();
        }
    }
    // links like ?ch=3 or ?intro=1 apply once; take them off the address bar so
    // a normal reload resumes your saved place instead of applying them again
    if ([...q.keys()].length)
        window.history.replaceState(null, "", location.pathname + location.hash);
    $("#chapters").addEventListener("click", (e) => {
        const b = e.target.closest("[data-ch]");
        if (!b)
            return;
        const c = Number(b.dataset.ch);
        if (c === ci)
            return;
        goto(c, 0, { replay: true });
    });
    const sheet = (id) => $(id);
    const openSheet = (id) => {
        sheet(id).showModal();
        sheet(id).querySelector(".is-now")?.scrollIntoView({ block: "nearest" });
    };
    $("#chap-pill").addEventListener("click", () => openSheet("#chap-sheet"));
    // the track switcher: a small sheet under the track pill (phones: in the menu)
    const pop = sheet("#track-pop");
    $("#track-btn").addEventListener("click", () => {
        $("#track-list").innerHTML = tracksHtml();
        pop.showModal();
        const r = $("#track-btn").getBoundingClientRect();
        pop.style.left = `${Math.max(12, Math.min(r.left, window.innerWidth - pop.offsetWidth - 12))}px`;
        pop.style.top = `${r.bottom + 8}px`;
    });
    pop.addEventListener("click", (e) => { if (e.target === pop)
        pop.close(); });
    document.addEventListener("click", (e) => {
        const b = e.target.closest("[data-to-track]");
        if (!b)
            return;
        pop.close();
        sheet("#menu").close();
        const t = trackById(b.dataset.toTrack);
        if (t)
            switchTrack(t);
    });
    $("#back-up").addEventListener("click", () => {
        $("#back-up").hidden = true;
        document.querySelector("#lesson .after")?.scrollIntoView({ block: "center", behavior: prefersReduced ? "auto" : "smooth" });
    });
    let backUpTick = 0;
    window.addEventListener("scroll", () => { if (!backUpTick)
        backUpTick = requestAnimationFrame(() => { backUpTick = 0; checkBackUp(); }); }, { passive: true });
    $("#chap-list").addEventListener("click", (e) => {
        const b = e.target.closest("[data-ch]");
        if (!b)
            return;
        sheet("#chap-sheet").close();
        const c = Number(b.dataset.ch);
        if (c !== ci)
            goto(c, 0, { replay: true });
    });
    const syncThemeRow = () => $("#menu-theme").setAttribute("aria-pressed", String(document.documentElement.dataset.theme === "dark"));
    $("#menu-btn").addEventListener("click", () => { syncThemeRow(); $("#menu-tracks").innerHTML = tracksHtml(); openSheet("#menu"); });
    $("#menu-theme").addEventListener("click", () => { $("#theme-toggle").click(); syncThemeRow(); });
    $("#menu-intro").addEventListener("click", () => { sheet("#menu").close(); intro(); });
    // a tap on the dimmed backdrop closes a sheet, as on any phone
    document.querySelectorAll("dialog.sheet").forEach((d) => d.addEventListener("click", (e) => { if (e.target === d)
        d.close(); }));
    document.querySelectorAll("#mode [data-mode], #menu [data-mode]").forEach((b) => b.addEventListener("click", () => {
        mode = b.dataset.mode;
        log = log.filter((l) => l.kind !== "me" && l.kind !== "ai");
        renderMode();
        renderLesson();
        save();
        if (mode === "command")
            focusTerm();
    }));
    // files in the world open the editor (one listener, since parts are replaced)
    $("#world").addEventListener("click", (e) => {
        const tab = e.target.closest("[data-tab]");
        if (tab)
            return showTab(tab.dataset.tab);
        const b = e.target.closest("[data-file]");
        if (b)
            openEditor(b.dataset.place, Number(b.dataset.desk), b.dataset.file);
    });
    $("#lesson").addEventListener("animationend", (e) => e.target.classList.remove("shake"));
    $("#deck-btn").addEventListener("click", openDeck);
    $("#deck-list").addEventListener("click", (e) => {
        const b = e.target.closest("[data-practise]");
        if (!b)
            return;
        sheet("#deck").close();
        practise(b.dataset.practise);
    });
    // the GitHub page's tabs, lists and links only change what it shows
    wireGhPage($("#world"), (patch) => {
        ghState = { ...ghState, ...patch };
        instant = true;
        renderWorld();
        instant = false;
    });
    // fold-outs (more info, under the hood) open and close smoothly, no jumps
    document.addEventListener("click", (e) => {
        const sum = e.target.closest("summary");
        const det = sum?.parentElement;
        if (!sum || !det || det.tagName !== "DETAILS" || prefersReduced)
            return;
        e.preventDefault();
        const from = det.getBoundingClientRect().height;
        const running = folding.get(det);
        const closing = running ? !running.opening : det.open;
        running?.anim.cancel();
        if (!closing)
            det.open = true;
        const to = closing ? sum.getBoundingClientRect().height : det.getBoundingClientRect().height;
        det.style.overflow = "hidden";
        const anim = det.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: 220, easing: "cubic-bezier(.2,.8,.2,1)" });
        folding.set(det, { anim, opening: !closing });
        anim.finished.then(() => {
            folding.delete(det);
            if (closing)
                det.open = false;
            det.style.overflow = "";
        }, () => { });
    });
    // explain: hover opens it (and it stays while the pointer is on the panel),
    // a click or tap pins it open, Escape or a click elsewhere closes it
    const xp = $("#xp");
    document.addEventListener("pointerover", (e) => {
        const t = e.target.closest(".explain");
        if (t && e.pointerType === "mouse" && !xp.classList.contains("is-pinned"))
            openExplain(t, false);
    });
    document.addEventListener("pointerout", (e) => {
        const from = e.target.closest(".explain, #xp"), to = e.relatedTarget?.closest(".explain, #xp");
        if (from && !to && !xp.classList.contains("is-pinned"))
            closeExplain(true);
    });
    xp.addEventListener("pointerenter", () => window.clearTimeout(xpTimer));
    document.addEventListener("click", (e) => {
        const t = e.target.closest(".explain");
        if (t) {
            if (xpFor === t && xp.classList.contains("is-pinned"))
                closeExplain();
            else
                openExplain(t, true);
            return;
        }
        if (!e.target.closest("#xp") && !xp.hidden)
            closeExplain();
    });
    xp.querySelector(".xp__x").addEventListener("click", () => closeExplain());
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !xp.hidden)
        closeExplain(); });
    $("#lesson").addEventListener("scroll", () => { if (!xp.hidden && xpFor)
        placeExplain(xpFor); });
    window.addEventListener("resize", () => { if (!xp.hidden && xpFor)
        placeExplain(xpFor); });
    $("#editor-text").addEventListener("input", fitEditor);
    // the pressing hand stays while the mouse button is held, wherever it is,
    // and each click drops a little ink ring
    document.addEventListener("pointerdown", (e) => {
        if (e.pointerType !== "mouse" || e.button !== 0 || e.target.closest?.("input, textarea"))
            return;
        const target = e.target.closest?.("button:not(:disabled), a, summary, label, [role=radio], [data-file], .why");
        // pressing a control never starts or keeps a text selection
        if (target)
            clearSelection();
        // clicking a control twice fast is not a request to select a word
        if (e.detail > 1 && e.target.closest?.("button, [role=radio], .chap, .say-pick"))
            e.preventDefault();
        if (target)
            document.documentElement.classList.add("is-pressing");
        if (prefersReduced)
            return;
        const r = document.createElement("span");
        r.className = "fx-click";
        r.style.left = `${e.clientX}px`;
        r.style.top = `${e.clientY}px`;
        $("#fx").append(r);
        r.animate([{ transform: "translate(-50%,-50%) scale(.3)", opacity: 0.9 }, { transform: "translate(-50%,-50%) scale(1.5)", opacity: 0 }], { duration: 380, easing: "cubic-bezier(.2,.7,.3,1)" }).finished.then(() => r.remove());
    });
    const release = () => document.documentElement.classList.remove("is-pressing");
    document.addEventListener("pointerup", release);
    document.addEventListener("pointercancel", release);
    document.addEventListener("contextmenu", release);
    // Firefox swaps the normal right-click menu (back, forward, reload) for the
    // copy menu whenever anything on the page is selected, wherever you click.
    // So a right-click outside the selected text clears the selection first;
    // right-clicking on text you selected on purpose still offers Copy.
    document.addEventListener("contextmenu", (e) => {
        const sel = getSelection();
        if (!sel || sel.isCollapsed || e.target.closest?.("input, textarea"))
            return;
        const onIt = [...Array(sel.rangeCount).keys()].some((i) => [...sel.getRangeAt(i).getClientRects()].some((r) => e.clientX >= r.left - 2 && e.clientX <= r.right + 2 && e.clientY >= r.top - 2 && e.clientY <= r.bottom + 2));
        if (!onIt)
            sel.removeAllRanges();
    }, true);
    window.addEventListener("blur", release);
    // the "why GitHub?" note opens on tap too (phones have no hover), and closes on the next tap anywhere
    document.addEventListener("click", (e) => {
        const why = e.target.closest(".why");
        if (why && e.target.closest(".why__tip"))
            return; // clicks inside an open note keep it open
        document.querySelectorAll(".why.is-open").forEach((x) => { if (x !== why)
            x.classList.remove("is-open"); });
        why?.classList.toggle("is-open");
    });
    const dlg = $("#editor");
    dlg.addEventListener("close", () => {
        if (dlg.returnValue === "save")
            saveEditor(false);
        edit = null;
    });
    document.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" || dlg.open || e.target.matches("input, textarea, button, summary"))
            return;
        if (beatDone)
            $("#lesson").querySelector("[data-next]")?.click();
    });
    window.addEventListener("resize", () => syncScroll(false));
}
boot();
//# sourceMappingURL=main.js.map