#!/usr/bin/env node
/* check-play.mjs: play every step of every track in the real page, in each
 * mode, the way a visitor would (buttons, typed commands, the AI's messages,
 * answer buttons, the editor), and fail on a page error or a step that
 * doesn't finish. A problem is played along its good route (src/solve.ts):
 * each command is looked up among the tools on the card and clicked.
 *
 * Eight pages share one Chrome, each with its own storage, so it takes about
 * a minute.
 *
 *   node scripts/check-play.mjs [--url http://localhost:8787] [--mode buttons|command|ai] [--track git,github] [--id solve-cat] [--pages 8] [--flow]
 */
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
const arg = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
const URL_BASE = arg("--url", "http://localhost:8787");
const MODES = arg("--mode", "buttons,command,ai").split(",");
const TRACKS = arg("--track", "").split(",").filter(Boolean);
const ONLY = arg("--id", "");
const PAGES = Number(arg("--pages", "8"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
const profile = mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), "check-play-"));
const chrome = spawn(process.env.CHROME_BIN || "google-chrome-stable", ["--headless=new", "--disable-gpu", "--no-first-run",
  "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows",
  `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, "--window-size=1440,1000", "about:blank"], { stdio: "ignore" });

/* runs in the page: play the step that's showing, in the given mode */
const PLAY = String.raw`
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms) => { for (let t = 0; t < ms; t += 40) { if (f()) return true; await sleep(40); } return false; };
const L = document.querySelector('#lesson');
const next = () => !!L.querySelector('[data-next]:not([disabled])') || !!L.querySelector('[data-restart]');
const settled = async (was, ms = 4000) => { await until(() => next() || L.innerHTML !== was, ms); await sleep(120); };
const click = async (el, ms) => { const was = L.innerHTML; el.click(); await settled(was, ms); };
const editFile = async (opener, change) => {
  opener.click();
  await until(() => document.querySelector('#editor-text')?.offsetParent || document.querySelector('[data-pick]'), 2000);
  await change();
  const was = L.innerHTML;
  document.querySelector('#editor-save').click();
  await settled(was, 700);
};
async function playSolve(s) {
  const S = await import('./solve.js');
  const world = () => JSON.parse(localStorage.getItem(s.t === 'git' ? 'htg-story-2' : 'htg-story-2-' + s.t)).w;
  const desk = () => Math.max(0, [...L.querySelectorAll('[data-desk-pick]')].findIndex((x) => x.getAttribute('aria-checked') === 'true'));
  const def = S.SOLVES[s.solve];
  const copy = (x) => JSON.parse(JSON.stringify(x));
  // every way a tool can be filled in, with the texts from the command
  const fillings = (t, w, di, cmd) => {
    const say = [...cmd.matchAll(/ -m "([^"]*)"/g)].map((m) => m[1]);
    const texts = { msg: say[0], body: say[1] ?? cmd.match(/--body "([^"]*)"/)?.[1], title: cmd.match(/--title "([^"]*)"/)?.[1], name: cmd.match(/checkout -b (\S+)/)?.[1] };
    return (t.fields ?? []).reduce((all, f) => all.flatMap((v) => f.max ? [{ ...v, ...(texts[f.key] ? { [f.key]: texts[f.key] } : {}) }] : f.options(w, di).map(([o]) => ({ ...v, [f.key]: o }))), [{}]);
  };
  const { exec } = await import('./engine.js');
  const find = (step, w, di) => {
    if (typeof step === 'string') {
      const same = (c) => c.replace(/ --body ""/, '');
      const hits = def.tools.flatMap((k) => fillings(S.TOOLS[k], w, di, step).map((v) => [k, v]))
        .filter(([k, v]) => S.TOOLS[k].steps(w, v, di).filter((x) => typeof x === 'string').map(same).join(' && ') === same(step));
      // one command can come from several choices (which rule goes in the file): take the one that solves it
      return hits.find(([k, v]) => { const x = copy(w); for (const c of S.TOOLS[k].steps(x, v, di)) typeof c === 'string' ? exec(x, c, 'you', di) : c(x); return def.done(x, S.themeOf(x)); }) ?? hits[0];
    }
    for (const k of def.tools) for (const v of fillings(S.TOOLS[k], w, di, '')) {
      const steps = S.TOOLS[k].steps(w, v, di);
      if (typeof steps[0] !== 'function') continue;
      const a = copy(w), b = copy(w);
      step(a); steps[0](b);
      if (JSON.stringify(a) === JSON.stringify(b)) return [k, v];
    }
  };
  const useTool = async ([k, v]) => {
    const t = S.TOOLS[k], key = L.querySelector('[data-tool="' + k + '"]');
    if (!key) return 'no button for ' + k;
    await click(key, t.fields ? 600 : 4000);
    for (const f of t.fields ?? []) {
      if (f.max) { const i = L.querySelector('[data-tool-text="' + f.key + '"]'); i.value = v[f.key] ?? ''; i.dispatchEvent(new Event('input')); }
      else if (t.fields.length === 1) await click([...L.querySelectorAll('[data-tool-pick]')].find((x) => x.dataset.toolPick === v[f.key]));
      else [...L.querySelectorAll('[data-tool-set="' + f.key + '"]')].find((x) => x.dataset.v === v[f.key]).click();
    }
    const go = L.querySelector('[data-tool-go]');
    if (go) await click(go);
    const yes = L.querySelector('[data-ai-run]');
    if (yes) await click(yes);
  };
  const begin = world();
  if (def.done(begin, S.themeOf(begin))) return 'solved before it began';
  for (const step of def.route(begin, S.themeOf(begin))) {
    let w = world();
    if (typeof step === 'string' && MODE === 'command') {
      const input = L.querySelector('[data-term] input');
      if (!input) return 'no prompt for ' + step;
      const was = L.innerHTML;
      input.value = step; input.form.requestSubmit(); await settled(was);
      continue;
    }
    if (/^cd /.test(step)) { L.querySelectorAll('[data-desk-pick]')[1].click(); await sleep(120); continue; }
    const tool = find(step, w, desk());
    if (tool) { const e = await useTool(tool); if (e) return e; continue; }
    if (typeof step === 'string') return 'no tool does ' + step;
    // typing in a file: do to it what the route does
    const after = copy(w); step(after);
    const desks = w.repos.you.desks;
    const di = desks.findIndex((d, i) => JSON.stringify(d.work) !== JSON.stringify(after.repos.you.desks[i].work));
    const file = Object.keys(after.repos.you.desks[di].work).find((f) => after.repos.you.desks[di].work[f] !== desks[di].work[f]);
    const open = [...document.querySelectorAll('.place[data-place=you] [data-file="' + file + '"]')].find((x) => Number(x.dataset.desk) === di);
    if (!open) return 'nothing opens ' + file;
    await editFile(open, async () => {
      const pick = document.querySelector('[data-pick=theirs]');
      if (pick) { pick.click(); await sleep(60); }
      else document.querySelector('#editor-text').value = after.repos.you.desks[di].work[file];
    });
  }
  const end = world();
  if (!next()) return 'the good route did not solve it: ' + (L.querySelector('.slip, .coach')?.textContent ?? '') + ' ' + JSON.stringify(def.slips.filter((x) => x.when(end, S.themeOf(end))).map((x) => x.key));
  if (def.proves.length && !L.querySelector('.won b')) return 'solved it, but the word was not earned';
  return 'solved';
}
async function play(s) {
  if (s.solve) return playSolve(s);
  if (next()) return 'already';
  const open = L.querySelector('[data-open]');
  if (open) { // an edit or a conflict: change the file in the editor
    await editFile(open, async () => {
      const pick = document.querySelector('[data-pick=mine]');
      if (pick) { pick.click(); await sleep(60); } else document.querySelector('#editor-text').value += 'A line from the play check.\n';
    });
    if (!next()) { // the edit needs specific words: type what the step's typical edit looks like, file by file
      const E = await import('./engine.js'), T = (await import('./tracks.js')).trackById(s.t);
      const fw = E.finishBeat(T, s.c - 1, s.b - 1).w;
      for (let k = 0; k < L.querySelectorAll('[data-open]').length && !next(); k++) {
        const o = L.querySelectorAll('[data-open]')[k];
        await editFile(o, async () => { document.querySelector('#editor-text').value = fw.repos.you.desks[Number(o.dataset.desk || 0)].work[o.dataset.open] ?? ''; });
      }
    }
    return next() ? 'edited' : 'edit did not finish';
  }
  for (let round = 0; round < 8 && !next(); round++) {
    const answer = L.querySelector('[data-choose]:not([disabled])'); // the first answer left, right or wrong
    if (answer) { await click(answer); continue; }
    const watch = L.querySelector('.btn--friend:not([disabled]), .btn--toby:not([disabled]), .btn--event:not([disabled])');
    if (watch) { await click(watch); continue; }
    if (MODE === 'buttons') {
      const b = [...L.querySelectorAll('.hist__open')].at(-1) ?? L.querySelector('[data-run]:not([disabled])');
      if (!b) { if (await until(() => next() || L.querySelector('[data-run]:not([disabled])'), 1500)) continue; break; }
      await click(b);
    } else if (MODE === 'command') {
      const peek = L.querySelector('.task li:not(.is-done) .cmd-hint'), input = L.querySelector('[data-term] input');
      if (!peek || !input) break;
      const was = L.innerHTML;
      input.value = peek.textContent.replace(/×\d+$/, ''); input.form.requestSubmit(); await settled(was);
    } else {
      const say = L.querySelector('[data-say]'), yes = L.querySelector('[data-ai-run]');
      if (!yes && !say) { if (await until(() => next() || L.querySelector('[data-ai-run], [data-say]'), 1500)) continue; break; }
      await click(yes ?? say);
    }
  }
  return next() ? 'played' : 'stuck: ' + (L.querySelector('.say')?.textContent ?? '').slice(0, 60);
}
`;

/* what happens around a problem: a wrong move, starting over, a reload, the
 * problem coming back, Back, practising a word, and answers that keep their order */
const FLOW = String.raw`
const MODE = 'buttons';
const count = () => Number(document.querySelector('#deck-btn').textContent.match(/\d+/)[0]);
const saw = (x) => !!L.querySelector(x);
const label = () => L.querySelector('[data-next]').textContent;
const need = (ok, what) => { if (!ok) throw new Error(what); };
const tool = async (k, ...vals) => {
  await click(L.querySelector('[data-tool="' + k + '"]'), 600);
  for (const v of vals) await click([...L.querySelectorAll('[data-tool-pick], [data-tool-set]')].find((x) => (x.dataset.toolPick ?? x.dataset.v) === v), 600);
};
`;
async function flow(page) {
  const run = async (what, x) => { const r = await page.ev(`${PLAY}${FLOW}${x}`); if (typeof r === "string" || page.errors.length) throw new Error(`${what}: ${r ?? page.errors[0]}`.split("\n")[0]); };
  await page.go("t=git&ch=2&b=7&mode=buttons");
  await run("a wrong move", `
    await tool('stage', '-A'); await tool('commit');
    L.querySelector('[data-tool-text=msg]').value = 'Changes'; L.querySelector('[data-tool-text=msg]').dispatchEvent(new Event('input'));
    await click(L.querySelector('[data-tool-go]'));
    need(saw('.slip:not(.is-soft)'), 'nothing said what it did'); need(!next(), 'it counted as solved');
    await click(L.querySelector('[data-restart-scene]'));
    need(!saw('.slip'), 'starting over kept the wrong move');
    await playSolve({ solve: 'cat', t: 'git' });
    need(next() && saw('.won.is-back') && count() === 0, 'solved after a wrong move should not earn the word');`);
  await page.go("");
  await run("a reload", `need(next() && saw('.won.is-back'), 'the solved problem was lost');`);
  await run("the next problem", `
    await click(L.querySelector('[data-next]'));
    const how = await playSolve({ solve: 'lost', t: 'git' });
    need(how === 'solved' && count() > 0, 'not earned: ' + how);`);
  await page.go("t=git&ch=4&b=5&mode=buttons");
  await run("a link to a step", `need(count() > 0, 'it forgot the earned words');`);
  await run("the problem coming back", `
    const how = await playSolve({ solve: 'behind', t: 'git' });
    need(how === 'solved', how); need(!/chapter/.test(label()), 'the button skips the problem that is due');
    const had = count(), solved = L.querySelector('.say').textContent;
    await click(L.querySelector('[data-next]'));
    need(/cat/.test(L.querySelector('.say').textContent) && !next(), 'it did not come back');
    need(document.querySelector('#world').textContent.includes('band-night'), 'it came back in the same project');
    await click(L.querySelector('[data-back]'));
    need(L.querySelector('.say').textContent === solved && next(), 'Back lost the solved step');
    await click(L.querySelector('[data-next]'));
    const again = await playSolve({ solve: 'cat', t: 'git' });
    need(again === 'solved' && count() > had, 'solving it unaided should earn it: ' + again);
    need(/chapter/.test(label()), 'the chapter should be over');
    await click(L.querySelector('[data-next]'));
    need(/Chapter 5/.test(L.textContent), 'did not move on');`);
  await run("practising a word", `
    const here = L.querySelector('.say').textContent, had = count();
    document.querySelector('#deck-btn').click(); await sleep(100);
    const b = document.querySelector('#deck-list [data-practise]'), id = b.dataset.practise;
    await click(b);
    need(L.querySelector('.say').textContent !== here, 'it did not open');
    const how = await playSolve({ solve: id, t: 'git' });
    need(how === 'solved' && count() > had, 'not earned: ' + how);
    await click(L.querySelector('[data-next]'));
    need(L.querySelector('.say').textContent === here, 'it did not return to the same step');
    document.querySelector('#deck-btn').click(); await sleep(100);
    await click(document.querySelector('#deck-list [data-practise]'));`);
  await page.go("");
  await run("a reload while practising", `
    const id = JSON.parse(localStorage.getItem('htg-story-2')).review.id;
    await playSolve({ solve: id, t: 'git' });
    await click(L.querySelector('[data-next]'));
    need(/Chapter 5/.test(L.textContent) && !L.querySelector('.turn'), 'it did not return to the step');`);
  await page.go("t=git&ch=6&b=2&mode=buttons");
  await run("practising from a finished step", `
    const how = await play({ t: "git", c: 6, b: 2 });
    need(next(), how);
    document.querySelector('#deck-btn').click(); await sleep(100);
    await click(document.querySelector('#deck-list [data-practise]'));`);
  await page.go("");
  await run("a reload while practising from a finished step", `
    const s = JSON.parse(localStorage.getItem('htg-story-2'));
    await playSolve({ solve: s.review.id, t: 'git' });
    await click(L.querySelector('[data-next]'));
    const now = JSON.parse(localStorage.getItem('htg-story-2'));
    need(!L.querySelector('.turn') && next() && JSON.stringify(now.log) === s.prior.log, 'the finished step was lost');`);
  await page.go("t=git&ch=2&b=7&mode=buttons");
  await run("damage done in the editor", `
    need(L.querySelector('[data-restart-scene]').disabled, 'nothing to start over from yet');
    const f = [...document.querySelectorAll('.place[data-place=you] [data-file]')][0];
    await editFile(f, async () => { document.querySelector('#editor-text').value = 'gone'; });
    need(!L.querySelector('[data-restart-scene]').disabled, 'no way to start over');`);
  await page.go("t=habits&ch=1&b=2&mode=buttons");
  const order = () => page.ev(`return [...document.querySelectorAll('#lesson [data-choose]')].map((x) => x.dataset.choose).join()`);
  const was = await order();
  await page.go("");
  if (!was || was !== await order()) throw new Error(`the answers changed places on a reload: ${was}, then ${await order()}`);
}

let ws, fails = 0;
try {
  let url;
  for (let i = 0; i < 150 && !url; i++) { try { url = (await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl; } catch { /* starting */ } await sleep(100); }
  ws = new WebSocket(url); await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = new Map(), errors = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    if (m.method === "Runtime.exceptionThrown") errors.get(m.sessionId)?.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  };
  const raw = (method, params = {}, sessionId) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
  const newPage = async () => {
    const { browserContextId } = (await raw("Target.createBrowserContext")).result;
    const { targetId } = (await raw("Target.createTarget", { url: "about:blank", browserContextId, width: 1440, height: 1000 })).result;
    const { sessionId } = (await raw("Target.attachToTarget", { targetId, flatten: true })).result;
    errors.set(sessionId, []);
    await raw("Page.enable", {}, sessionId); await raw("Runtime.enable", {}, sessionId);
    const ev = async (x) => {
      const r = await raw("Runtime.evaluate", { expression: `(async()=>{${x}})()`, returnByValue: true, awaitPromise: true }, sessionId);
      return r.result?.exceptionDetails ? `threw: ${r.result.exceptionDetails.exception?.description}` : r.result?.result?.value;
    };
    const go = async (q) => {
      await ev("window.__old = true");
      await raw("Page.navigate", { url: `${URL_BASE}/?${q}` }, sessionId);
      for (let i = 0; i < 200; i++) { if (await ev("return !!document.querySelector('#lesson .say') && !window.__old") === true) return sleep(100); await sleep(50); }
      throw new Error(`${q} did not load`);
    };
    return { ev, go, errors: errors.get(sessionId) };
  };
  const first = await newPage();
  await first.go("ch=1&b=1");
  const steps = JSON.parse(await first.ev(`const m = await import("./tracks.js"); return JSON.stringify(m.tracks.flatMap((t) => t.chapters.flatMap((c, i) => c.beats.map((b, j) => ({ t: t.id, c: i + 1, b: j + 1, id: b.id, kind: b.kind, solve: b.solve })))));`))
    .filter((s) => s.kind !== "next" && (!TRACKS.length || TRACKS.includes(s.t)) && (!ONLY || s.id === ONLY) && !process.argv.includes("--flow"));
  const around = !ONLY && MODES.includes("buttons") && (!TRACKS.length || TRACKS.includes("git"))
    ? newPage().then(flow).then(() => console.log("around the problems: all good"), (e) => { fails++; console.log(`FAIL  around the problems, ${e.message}`); }) : null;
  const jobs = MODES.flatMap((mode) => steps.map((s) => ({ mode, s }))), bad = {};
  const work = async (page) => {
    for (let job; (job = jobs.shift());) {
      const { mode, s } = job;
      page.errors.length = 0;
      let how;
      try {
        await page.go(`t=${s.t}&ch=${s.c}&b=${s.b}&mode=${mode}`);
        how = await Promise.race([page.ev(`const MODE = '${mode}';${PLAY}; return play(${JSON.stringify(s)});`), sleep(45000).then(() => "took longer than 45 s")]);
      } catch (e) { how = e.message; }
      if (/^(already|played|edited|solved)$/.test(how ?? "") && !page.errors.length) continue;
      bad[mode] = (bad[mode] ?? 0) + 1; fails++;
      console.log(`FAIL  ${mode.padEnd(8)} ${s.t} ${s.c}.${s.b} ${s.id}: ${how}${page.errors.length ? " | error: " + page.errors[0].split("\n")[0] : ""}`);
    }
  };
  await Promise.all([first, ...(await Promise.all(Array.from({ length: PAGES - 1 }, newPage)))].map(work));
  await around;
  if (!steps.length && !process.argv.includes("--flow")) { fails++; console.log("FAIL  no steps to play"); }
  if (steps.length) for (const mode of MODES) console.log(`${mode}: ${bad[mode] ? bad[mode] + " step(s) failed" : `all ${steps.length} steps play`}`);
} catch (e) { fails++; console.error("check-play failed to run:", e.message); }
finally {
  try { ws?.close(); } catch { /* closed */ }
  const gone = new Promise((r) => chrome.once("exit", r));
  chrome.kill("SIGKILL"); await gone;
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* a leftover temp folder */ }
}
process.exit(fails ? 1 : 0);
