/* solve-text.ts: what the problems say. Words only, the rules are in solve.ts.
 *
 * {name} is filled in per project (solve.ts, `facts`), so one problem reads
 * right about the trip and about the band. `ask` says what's wrong and what
 * should be true at the end, never which button or command gets you there. */
export const UI = {
    tag: "Your turn", // over a problem at the end of a chapter
    again: "One you missed", // over a problem that came back
    practise: "Practise",
    hint: "Give me a hint",
    show: "Show me how",
    restart: "Start over",
    back: "Solved with help, so it comes back later in another project.",
    earned: "Earned",
    met: "Not earned yet",
    locked: "Still ahead.",
    nothing: "Nothing to pick here.",
    send: "Send",
};
export const TEXT = {
    first: {
        ask: "<b>{main}</b> is finished, so keep a version of it. <b>{secret}</b> is private and never goes in.",
        slips: { secret: "<b>{secret}</b> is in that version now, and versions are kept. Start over and leave it out." },
        hint: "A plain folder keeps no versions. And you choose what goes into one before you keep it.",
        after: "One version, with only <b>{main}</b> in it. {secret} is still just a file in the folder.",
    },
    cat: {
        ask: "The cat was on the keyboard again. One of your files is ruined. The other has a good new line you typed yourself and haven't committed. Get rid of the damage and keep your line.",
        slips: {
            kept: "The cat's work is in a commit now. The version before it is still good.",
            lost: "Your new line is gone. It was never committed, so git can't bring it back. Start over.",
        },
        hint: "Green lines are new since the last version. Which file has lines nobody would write?",
        after: "The damage is gone and your line is still there. You read the diff before you touched anything.",
    },
    lost: {
        ask: "<b>{main}</b> used to have a line starting with <b>{lostKey}</b>. Somebody tidied it away a few versions ago. Get it back into the newest version, without losing anything added since.",
        slips: {
            newer: "The line is back, but what was added later is gone from main.",
            adrift: "You kept a version while looking at an old one, so it isn't on main. Go back to main and do it there.",
        },
        hint: "Every version is still there to look at. The first one doesn't have the line yet, the newest one doesn't have it any more.",
        after: "You went back, found it, and brought it to today's version. Nothing in the history was ever lost.",
    },
    send: {
        ask: "{What} moved to <b>{mine}</b>. You typed it into <b>{main}</b>, but Albert looks on GitHub and still sees {old}.",
        slips: { half: "GitHub got a version, but not the one with {mine} in it. That's still only in your folder." },
        hint: "Three places: your folder, your history, GitHub. How far has {mine} come?",
        after: "Albert sees {mine}. A change goes from the folder to the history to GitHub, and never skips one.",
    },
    laptop: {
        ask: "A new laptop with nothing on it. The project is on GitHub, at <b>github.com/you/{folder}</b>. Get it here, and put <b>{extra}</b> in <b>{side}</b> where Albert can see it too.",
        slips: { fresh: "That started a new, empty history. The project's own history is still only on GitHub. Start over." },
        hint: "You don't want a new repository. You want a copy of one that exists.",
        after: "A new laptop, the whole history on it, and your line on GitHub.",
    },
    behind: {
        ask: "Albert corrected {what} on GitHub this morning. Put <b>{extra}</b> in <b>{side}</b> and get that on GitHub too, with his correction still in place.",
        slips: { refused: "GitHub said no: it has something you don't have yet." },
        hint: "Your laptop doesn't know what Albert did until it asks.",
        after: "Both changes are on GitHub. Asking for the newest version first saves you the refusal.",
    },
    branch: {
        ask: "You typed a wild idea straight into <b>{main}</b>: <i>{idea}</i>. Keep it as a version, but leave main the way it is.",
        slips: {
            onmain: "The idea is on main now, where everyone gets it. A commit that isn't on GitHub yet can still be taken back.",
            gone: "The idea isn't in your folder or in any version. Start over.",
        },
        hint: "Your unfinished change moves with you when you start a new line of versions.",
        after: "The idea is safe on its own branch, and main never saw it.",
    },
    review: {
        ask: "The <b>{branch}</b> branch is finished. Get it into main on GitHub, after someone else has read it.",
        slips: { straight: "It's in main, but nobody read it first. Start over." },
        hint: "Others can only read what's on GitHub. Then there has to be a page that asks them to.",
        after: "Read by Toby, then merged. main only got it once somebody said yes.",
    },
    clash: {
        ask: "You and Albert both changed {what}, and both of you committed it. He called and asked, so his <b>{albert}</b> is right. GitHub should end up with his time and with your <b>{extra}</b> in <b>{side}</b>.",
        slips: {
            mine: "GitHub says {mine} now. Albert's {albert} was the right one, so fix the line and send it again.",
            marks: "The marks git left in the file went into a version. Open the file, clean it up and commit again.",
        },
        hint: "Git will stop and ask about one line. That's the moment to choose Albert's.",
        after: "His time, your line, one history. Git asked, and you knew the answer.",
    },
    desks: {
        ask: "You're in the middle of something on <b>{branch}</b>, half typed. Albert calls: <b>{main}</b> on GitHub's main has to say <b>{albert}</b>, right now. Your half-typed line stays exactly as it is, not committed.",
        slips: { half: "Your half-typed line didn't survive that untouched. Start over." },
        hint: "One folder can only be on one branch. Who says you only get one folder?",
        after: "main is fixed, and your half-typed line never noticed.",
    },
    report: {
        ask: "{What} in <b>{main}</b> is wrong. You don't know the right one, but Albert does. Make sure he fixes it and that nobody on the team forgets it's broken.",
        slips: { bare: "It's written down. But you can't tell what kind of problem it is, or who's on it." },
        hint: "Write it where the whole team looks. Then say what kind it is, and whose it is.",
        after: "Everyone can see what's broken, what kind of problem it is, and that it's Albert's.",
    },
    draft: {
        ask: "Two branches. <b>{branch}</b> is finished, and Toby should check it. <b>{other}</b> is half done: the team wants to see where it's going, but nobody may merge it by accident.",
        slips: {
            open: "The half-done one looks ready to merge. Anyone could press the button.",
            merged: "One of them is in main already, and nobody checked it. Start over.",
        },
        hint: "A pull request can say it isn't ready. And it can ask for one person by name.",
        after: "One waits for Toby, the other says it isn't ready. Nobody has to ask.",
    },
    reviewing: {
        ask: "Albert wants to correct {what} and asks you to read his pull request, #{pr}. The right one is <b>{albert}</b>. Get the right one into main.",
        slips: {
            waved: "You said yes to {wrong}. The right one is {albert}.",
            soft: "Albert reads your comment, but nothing tells him the pull request has to wait.",
        },
        hint: "Read the changed lines first. A review can say yes, or it can say not yet.",
        after: "You caught it, said what was wrong, and said yes once it was right.",
    },
    tidy: {
        ask: "Your pull request #{pr} is approved, but its commits are called <i>wip</i>, <i>more</i> and <i>oops</i>. main should get one commit out of it, with a proper name.",
        slips: { all: "wip, more and oops are in main's history now, for good. Start over." },
        hint: "There's more than one way to merge. One of them packs everything together.",
        after: "main got one commit. The small steps are still on the pull request's page.",
    },
    guard: {
        ask: "A spelling mistake got onto GitHub last week and nobody noticed. From now on, a computer should look at every change.",
        slips: { other: "That workflow is on GitHub, but it doesn't check any spelling." },
        hint: "GitHub does what a file in the repository tells it to. It has to be on GitHub to work.",
        after: "The first check already ran. Every change from here on gets the same look.",
    },
    red: {
        ask: "Your pull request #{pr} is red. Get it green.",
        slips: {
            still: "Still red. The log says which word, and in which file.",
            merged: "You merged it red, so the mistake is in main now. Start over.",
        },
        hint: "The computer that ran the check wrote down everything it did.",
        after: "You read the log, fixed one word, and the check ran again by itself.",
    },
    two: {
        ask: "Albert has two pull requests open. One is ready, so get it into main. The other one isn't, so tell him, in a way that makes it wait.",
        slips: { red: "The red one is in main now, mistake and all. Start over." },
        hint: "Look at the checks on both before you press anything.",
        after: "Green went in, red waits for Albert.",
    },
    lock: {
        ask: "Albert pushed a mistake straight to main. The check turned red, but only afterwards. Make GitHub refuse that from now on.",
        slips: { loose: "There's a rule now, but it lets a change with a mistake through." },
        hint: "The check needs to be a condition for getting into main. GitHub keeps those conditions for you.",
        after: "Nothing gets into main without a green check. Not even from you.",
    },
    wayin: {
        ask: "You committed <b>{extra}</b> on main, on your laptop. GitHub's main only takes changes that were approved and are green. Get it in.",
        slips: { refused: "Refused, as the rule says. Your commit is still on your laptop." },
        hint: "A new branch starts where you are, so your commit comes along.",
        after: "In through the front door: a branch, a green check, a yes from Toby.",
    },
    online: {
        ask: "Your friends don't use GitHub, but they want to read <b>{main}</b>. Put it online as a web page that updates itself whenever main changes.",
        slips: { parked: "The workflow is on a branch. It only publishes what's on main." },
        hint: "A workflow can do more than check. This one should run when main changes.",
        after: "The page is live, and from now on every change to main publishes itself.",
    },
    message: {
        ask: "{What} moved from {old} to <b>{mine}</b>, because {reason}. It's already typed in. Commit it so that someone reading the history next year knows what happened and why.",
        slips: {
            vague: "<code>{subject}</code> won't tell anyone much next year. Take the commit back and write it again.",
            tense: "<code>{subject}</code> tells a story about you. Most teams write it as an instruction. Take the commit back and write it again.",
            nowhy: "It says what changed, but nobody will know why. Take the commit back and write it again.",
        },
        hint: "Finish this sentence: if applied, this commit will... Then give the reason its own paragraph.",
        after: "What in the first line, why underneath. Next year's reader will thank you.",
    },
    apart: {
        ask: "You changed two things: {what} in <b>{main}</b>, and a new line in <b>{side}</b>. Commit them so that either one can be taken back without the other.",
        slips: { lumped: "Both changes are in one commit. Take back one and you take back both." },
        hint: "How many things does each commit do?",
        after: "Two commits, one thing each. Either can go without the other.",
    },
    closes: {
        ask: "Toby opened issue #{issue}: {what} should be <b>{albert}</b>. Get a fix ready for review the way teams like it, so that merging it also closes his issue.",
        slips: {
            onmain: "The fix is on main. Teams like to look at it on its own first. If it isn't on GitHub yet, you can take the commit back.",
            unlinked: "The pull request is up, but nothing connects it to issue #{issue}. It would stay open.",
        },
        hint: "Two words and a number in the description do it.",
        after: "One branch, one fix, and the issue closes itself on the merge.",
    },
    leak: {
        ask: "The key for the ticket site is in <b>.env</b>, and .env went to GitHub yesterday. Make the leaked key worthless, and keep .env out of the repository from now on. The file has to stay on your laptop: the ticket site needs it.",
        slips: {
            late: "The old version on GitHub still has the key, and the key still works.",
            deleted: "The file is gone from your laptop too, and the ticket site needs it. Start over.",
        },
        hint: "Everyone who has seen the key has it for good. What makes it useless to them? Then there's a file that tells git what to leave alone.",
        after: "The leaked key opens nothing, and the new one never leaves your laptop.",
    },
    fair: {
        ask: "Albert's pull request #{pr} sets {what} to <b>{albert}</b>. That's right, though you'd have worded it differently. While reading you notice something his change has nothing to do with: <b>{main}</b> says <i>{lostLine}</i>, and that's out of date. Deal with both.",
        slips: {
            block: "Now his correct change has to wait, because of taste.",
            unsorted: "The other problem is written down, but not what kind it is.",
        },
        hint: "Is his change good enough to go in? And where does a separate problem go?",
        after: "His change can go in, and the other problem has a place of its own.",
    },
};
//# sourceMappingURL=solve-text.js.map