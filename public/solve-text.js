/* solve-text.ts: what the problems say. Words only, the rules are in solve.ts.
 *
 * {name} is filled in per project (solve.ts, `facts`), so one problem reads
 * right about the trip and about the band. `ask` says what's wrong and what
 * should be true at the end, never which button or command gets you there. */
export const UI = {
    tag: "Your turn", // over a problem at the end of a chapter
    again: "Another go", // over a problem that came back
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
        slips: { secret: "<b>{secret}</b> is in that version now, and saved versions stay in the history. Start over and leave it out." },
        hint: "A plain folder keeps no versions. Choose which file goes into a version before you save it.",
        after: "One saved version, with only <b>{main}</b> in it. <b>{secret}</b> is still just a plain file in the folder.",
    },
    cat: {
        ask: "The cat was on the keyboard again. One of your files is ruined. The other has a good new line you typed yourself and haven't committed. Get rid of the damage and keep your line.",
        slips: {
            kept: "The cat's mess is in a commit now. The version before it is still good.",
            lost: "Your new line is gone. It was never committed, so git can't bring it back. Start over.",
        },
        hint: "Check what changed in each file since the last version. Only one of them has the cat's mess.",
        after: "The damage is gone and your line is still there. You checked the diff before changing anything.",
    },
    lost: {
        ask: "<b>{main}</b> used to have a line starting with <b>{lostKey}</b>. Somebody tidied it away a few versions ago. Get it back into the newest version, without losing anything added since.",
        slips: {
            newer: "The line is back, but the changes added after it are missing from main. Keep both in the newest version.",
            adrift: "You committed while looking at an old version, so that commit isn't on main. Go back to main and add the line there.",
        },
        hint: "Every older version is still there to read. Find the line in an earlier version, then come back to main before you edit the file.",
        after: "You went back, found the line, and brought it into today's version. Nothing in the history was ever lost.",
    },
    send: {
        ask: "{What} moved to <b>{mine}</b>. You typed it into <b>{main}</b>, but Albert looks on GitHub and still sees {old}. Get the new time onto GitHub.",
        slips: { half: "GitHub got an earlier commit, not {mine}. That change is still only in your folder." },
        hint: "Three places: your folder, your history, GitHub. How far has {mine} come?",
        after: "Albert sees {mine}. A change goes from your folder to your history to GitHub, and never skips a step.",
    },
    laptop: {
        ask: "A new laptop with nothing on it. The project is on GitHub, at <b>github.com/you/{folder}</b>. Get it here, and put <b>{extra}</b> in <b>{side}</b> where Albert can see it too.",
        slips: { fresh: "That started a new, empty history. The project's own history is still only on GitHub. Start over." },
        hint: "You don't want a brand-new repository. Bring the existing project and its history down from GitHub first.",
        after: "You brought the whole history onto the new laptop and sent your line to GitHub.",
    },
    behind: {
        ask: "Albert corrected {what} on GitHub this morning. Put <b>{extra}</b> in <b>{side}</b> and get that on GitHub too, with his correction still in place.",
        slips: { refused: "GitHub turned it away. It has Albert's change and your laptop doesn't." },
        hint: "Your laptop doesn't know what Albert changed until it asks GitHub for the latest version.",
        after: "Both changes are on GitHub. Getting the latest version first keeps your laptop in step with Albert.",
    },
    branch: {
        ask: "You typed a wild idea straight into <b>{main}</b>: <i>{idea}</i> Keep it as a version, but leave main the way it is.",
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
        hint: "Others can only read what's on GitHub. Send the branch up first, then ask someone there to look it over before it joins main.",
        after: "Toby read it, then you merged it. main only got the change once somebody said yes.",
    },
    clash: {
        ask: "You and Albert both changed {what}, and both of you committed it. He called and asked, so his <b>{albert}</b> is right. GitHub should end up with his time and with your <b>{extra}</b> in <b>{side}</b>.",
        slips: {
            mine: "GitHub says {mine} now. Albert's {albert} was the right one, so fix the line and send it again.",
            marks: "The marks git left in the file went into a commit. Clean them out, keep Albert's line, and commit again.",
        },
        hint: "Git will stop and ask about one line. That's the moment to choose Albert's.",
        after: "His time, your line, one history. Git asked, and you knew the answer.",
    },
    desks: {
        ask: "You're in the middle of something on <b>{other}</b>, half typed. Albert calls to say <b>{main}</b> on GitHub's main has to say <b>{albert}</b> right now. Leave your half-typed line untouched and uncommitted.",
        slips: { half: "Your half-typed line didn't stay untouched in the folder. Start over." },
        hint: "One folder can only be on one branch. Who says you only get one folder?",
        after: "main is fixed, and your half-typed line never noticed.",
    },
    report: {
        ask: "{What} in <b>{main}</b> is wrong. You don't know the right one, but Albert does. Make sure he fixes it and that nobody on the team forgets it's broken.",
        slips: { bare: "It's written down, but nobody can tell what kind of problem it is or who should fix it. Add those details." },
        hint: "Write it where the whole team looks. Then say what kind of problem it is, and whose job it is.",
        after: "Everyone can see what's broken, what kind of problem it is, and that it's Albert's.",
    },
    draft: {
        ask: "Two branches. <b>{branch}</b> is finished, and Toby should check it. <b>{other}</b> is half done, so let the team see your progress without anyone merging it by accident.",
        slips: {
            open: "The half-done pull request is open for merging.",
            merged: "One of them is in main already, and nobody checked it. Start over.",
        },
        hint: "A pull request can say it's still in progress. It can also ask one specific person to look at it.",
        after: "One waits for Toby, and the other shows it's still in progress. Nobody has to guess.",
    },
    reviewing: {
        ask: "Albert wants to correct {what} in pull request #{pr}, and asked you to look it over. The right time is <b>{albert}</b>. Make sure that's what ends up in main.",
        slips: {
            waved: "You said yes to {wrong}, when the right time is {albert}. Ask Albert for a fix if it's still open, or start over.",
            soft: "Albert reads your comment, but a comment alone doesn't hold the pull request back.",
        },
        hint: "Read the changed lines first. You can wave a pull request through, or tell the author it needs a fix before it goes in.",
        after: "You caught the wrong time, sent it back, and said yes once Albert fixed it.",
    },
    tidy: {
        ask: "Your pull request #{pr} is approved, but its commits are called <i>wip</i>, <i>more</i> and <i>oops</i>. main should get one commit out of it, with a proper name.",
        slips: { all: "wip, more and oops are in main's history now, for good. Start over." },
        hint: "There's more than one way to merge. One of them packs everything into a single commit.",
        after: "main got one commit. The small steps are still on the pull request's page.",
    },
    guard: {
        ask: "A spelling mistake got onto GitHub last week and nobody noticed. From now on, a computer should catch those on every change.",
        slips: { other: "That workflow is on GitHub, but it doesn't check spelling. Add the spelling one and send it to GitHub too." },
        hint: "GitHub runs whatever a file in the repository tells it to. The file has to be on GitHub before it does anything.",
        after: "The first check ran on its own. Every change from here on gets checked the same way.",
    },
    red: {
        ask: "Your pull request #{pr} is red. Get it green.",
        slips: {
            still: "Still red. Check the failed run's output to see which word and file broke it.",
            merged: "You merged it red, so the mistake is in main now. Start over.",
        },
        hint: "The computer that ran the check wrote down everything it did.",
        after: "You read the log, fixed one word, and the check ran again by itself.",
    },
    two: {
        ask: "Albert has two pull requests open. One is ready, so get it into main. The other isn't, so tell him in a way that makes it wait.",
        slips: { red: "The red one is in main now, mistake and all. Start over." },
        hint: "See which one passed its check before you decide what to do with each.",
        after: "Green went in, red waits for Albert.",
    },
    lock: {
        ask: "Albert pushed a mistake straight to main. The check turned red, but only afterwards. Make GitHub refuse that from now on.",
        slips: { loose: "There's a rule now, but it still lets a mistake through. Start over and make sure the spelling check is required on main." },
        hint: "The check needs to be a condition for getting into main. GitHub keeps those conditions for you.",
        after: "Nothing gets into main without a green check. Not even from you.",
    },
    wayin: {
        ask: "You committed <b>{extra}</b> on main, on your laptop. GitHub's main only takes changes that were approved and are green. Get it in.",
        slips: { refused: "GitHub refused the push, as the rule says. Your commit is still on your laptop." },
        hint: "Start a separate line of work from where you are, and your commit comes along.",
        after: "In through the front door: a branch, a green check, a yes from Toby.",
    },
    online: {
        ask: "Your friends don't use GitHub, but they want to read <b>{main}</b>. Put it online as a web page that updates itself whenever main changes.",
        slips: { parked: "The workflow is on a branch, so nothing has published yet." },
        hint: "A workflow can do more than check. This one should run when main changes.",
        after: "The page is live, and from now on every change to main publishes itself.",
    },
    message: {
        ask: "{What} moved from {old} to <b>{mine}</b>, because {reason}. It's already typed in. Commit it so that someone reading the history next year knows what happened and why.",
        slips: {
            vague: "<code>{subject}</code> won't tell anyone much next year. Take the commit back and write it again.",
            tense: "<code>{subject}</code> reads like a note about what you did. Most teams write the first line as an instruction. Take the commit back and write it again.",
            nowhy: "It says what changed, but not why. Take the commit back and add the reason.",
        },
        hint: "Finish this sentence: if applied, this commit will... Then give the reason its own paragraph.",
        after: "What in the first line, why underneath. Next year's reader will thank you.",
    },
    apart: {
        ask: "You changed two things: {what} in <b>{main}</b>, and a new line in <b>{side}</b>. Commit them so that either one can be taken back without the other.",
        slips: { lumped: "Both changes are in one commit, so taking back one takes back both. The commit can still be taken back." },
        hint: "Keep each commit to one change. You don't have to include every changed file at once.",
        after: "Two commits, one change each. Either can go without the other.",
    },
    closes: {
        ask: "Toby opened issue #{issue} to say {what} should be <b>{albert}</b>. Get a fix ready for review the way teams like it, so that merging it also closes his issue.",
        slips: {
            onmain: "The fix is on main, where nobody can review it on its own first. If it isn't on GitHub yet, you can take the commit back.",
            unlinked: "The pull request is up, but nothing links it to issue #{issue}, so the issue would stay open.",
        },
        hint: "One word, then # and the issue number, in the description.",
        after: "One branch, one fix, and the issue closes itself on the merge.",
    },
    leak: {
        ask: "The key for the ticket site is in <b>.env</b>, and it went to GitHub yesterday. Make the leaked key worthless, and keep <b>.env</b> out of the repository from now on. The file has to stay on your laptop because the ticket site needs it.",
        slips: {
            again: "The new key is in a commit now, the way the old one was. A commit that isn't on GitHub yet can still be taken back.",
            late: "Removing the file doesn't erase old versions on GitHub, so the leaked key still works.",
            deleted: "The file is gone from your laptop too, and the ticket site needs it. Start over.",
        },
        hint: "Anyone who saw the key already has it, so cancel it at the source. Git can stop keeping a file without deleting it, and there's a file that tells it what to skip.",
        after: "The leaked key opens nothing, and the new one never leaves your laptop.",
    },
    fair: {
        ask: "Albert's pull request #{pr} sets {what} to <b>{albert}</b>. That's right, though you'd have worded it differently. While reading, you spot an unrelated problem in <b>{main}</b>, which says <i>{lostLine}</i> even though that's out of date. Deal with both.",
        slips: {
            block: "Now his correct change has to wait over personal taste.",
            unsorted: "The other problem is written down, but it still needs a category so the team can sort it.",
        },
        hint: "Is his change good enough to go in? And where does a separate problem go?",
        after: "His change can go in, and the other problem has a place of its own.",
    },
};
//# sourceMappingURL=solve-text.js.map