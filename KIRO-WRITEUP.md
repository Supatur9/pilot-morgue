# How Kiro was used to build Pilot Morgue

Pilot Morgue was built with **Kiro CLI 3.8.0** (the v3 agent, on the Kiro Free plan), run from the command line in non-interactive mode. The IDE, Kiro Web and Kiro Crew were not used, and no custom agents, MCP servers or Kiro powers were used.

## Who did what

- **Kiro wrote** the steering files, the spec, the hooks, the application code, the tests, the README and the license, under `.kiro/` and in this repository.
- **A Claude Code session drove Kiro** from the command line. It gave Kiro deepmoat.ai's brief, wrote the prompts, ran the tests and browser checks, reviewed each result, sent corrections back to Kiro, and made the git commits under the repository owner's git name. It wrote this file.
- **How detailed those prompts were.** The session's prompts named files, function signatures, page ids, on-screen wording and layout, so much of the design detail came from the session and not from Kiro. In the review passes they also gave exact CSS values and some replacement lines for Kiro to apply, for example a CSS selector and a print rule in the task 9 fix and the pulse formula in the README. Kiro made the edits to the application files; the session did not edit those files itself.
- **An earlier prototype made outside Kiro** was used only as the reference for the brief. Kiro was given the brief and the prompts, not the prototype's files.

The commit history shows the order: steering, spec, spec corrections, hooks, then tasks 1 to 10 one at a time, with the review fixes labeled as such, and three more fixes after the app was published.

## Steering: keeping the brand and privacy rules in every prompt

Three files in `.kiro/steering/`, all `inclusion: always`:

- `product.md` holds the inputs, the six rules in order, the verdict names and what the app must never claim.
- `brand.md` holds the name rule (deepmoat.ai, always lowercase), plain words next to each spooky name, the footer sentence, and how the graveyard must carry meaning (color is the verdict, the heartbeat is the pulse, a flatline only for Bury).
- `tech.md` holds the stack (static site, no build step, one dev dependency), the engine boundary (no DOM, no clock), and the privacy rules (no network, one localStorage key inside try/catch, user text only through `textContent`).

Because steering loads into every prompt, later prompts did not have to restate every rule, although some were repeated for safety.

## Spec-driven development

The spec in `.kiro/specs/pilot-triage/` was written in Kiro's spec mode (requirements, then design, then tasks). Review of the first version found gaps, and Kiro corrected them before any code was written: edit and delete features nobody asked for, missing yard buttons, two verdict colors too alike, a sample name with a forbidden word, a date bug that would crash on bad input, and samples that would reappear after the yard was cleared.

Kiro then carried out the ten tasks in order. Each task was tested and committed before the next started. Spec mode and the correction pass used about 24 of the 50 free credits, because the long documents were re-read and patched many times. The build prompts after that were narrowed to name the exact files to read and write, and the ten tasks together cost about 20 credits.

## Hooks: what they caught

Two command hooks in `.kiro/hooks/` (command hooks cost no credits):

- `test-on-engine-change` runs `npm test` when the engine, storage, samples or tests are saved.
- `brand-check` runs `brand-check.mjs` when the page, scripts, styles or README are saved. It flags name casing, claims words, unsafe DOM sinks, outside resources and network calls, localStorage outside its module, and a missing footer sentence.

Kiro's session logs record 59 hook runs (38 brand checks, 21 test runs), all completed: 47 of them during the ten tasks, and 12 during the fixes described below. They did not record a violation in the app's own files, so the hooks acted as a standing guard rather than catching a live mistake. The checker's catches came from Kiro's own test of it with planted violations. One limit: the hooks run on Kiro's file writes, and task 9 and the last review fixes were applied with a script, so they did not fire then. The three later fixes used Kiro's own file tools, and the hooks fired. The same tests and brand check were run by the driving session before every commit that contained code.

## Three fixes after the app was published

Testing the live app turned up three problems: the one-page brief opened scrolled to the bottom in a short window, signals tied with the two weakest went unmentioned, and the empty-yard message sat on the chapel's steeple. The driving session wrote the prompts here too. This time it described the problems and what had to be true, and left most of the how to Kiro, asking only that the tie wording be a small tested function.

Kiro's first pass got the tie sentence right. Measured in Chrome, the other two were still wrong: the brief still opened at the bottom, and the message had moved below the screen on a phone. A second prompt gave Kiro those measurements and it fixed both. A third joined the tied names with "and" and covered short windows. Kiro added four tests, so there are 78. The three prompts cost about 3.3 credits. One small limit is left: in a window 1280 by 500, the second line of the empty-yard message is cut by a few pixels.

## Property-based testing

`fast-check` with `node:test` proves the rules hold across random inputs, with at least 1,000 runs for each engine property:

1. Every input gives exactly one known verdict, at least two reasons and a next step.
2. The same input always gives the same result.
3. The pulse stays between 0 and 100 and never falls when a signal improves.
4. High risk with weak controls never gets Unleash or Resurrect.
5. The human-review flag is on exactly when risk is not low, or the verdict is Unleash or Bury.
6. Raising evidence or usage never moves a pilot off Unleash.
7. Junk input (symbols, throwing getters, proxies, circular objects and more) never crashes.

Further property tests cover the heartbeat drawing, saved data of any shape and the order of the brief.

Beyond the tests, the driving session checked 562,500 inputs against an independent copy of the rules (every signal, risk and spend combination at four month values) with no mismatch, and broke the engine on purpose ten ways to see whether the tests would notice. They missed two of those at first (the owner and data thresholds for Unleash). Kiro added tests for both, and all ten are now caught. So the property tests alone were not enough, and this is where review added the most.

## What we would do differently

Keep the spec short, or split it into smaller specs, so Kiro re-reads less. Put a "read only these files" line in every build prompt from the start. And have Kiro apply review fixes through its own file tools so the hooks run on those edits too.
