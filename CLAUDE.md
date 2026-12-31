# Cube Live Helper

A browser app that connects to a Bluetooth smart cube (GAN i Carry 4) and guides a CFOP solve
live: it tracks the cube state, recognizes the case, and shows the next algorithm.

## What to read

Read only what your task needs. These files are current; don't rely on old threads or design docs.

| When | Read |
| --- | --- |
| Always, at the start | [docs/GOALS.md](docs/GOALS.md): what is being worked on now (short) |
| Planning a feature | [docs/PLAN.md](docs/PLAN.md): decisions and the next versions |
| Changing code | [docs/TECH.md](docs/TECH.md) section 3: where everything is; section 5: running the checks |
| Changing cube logic (`src/core/`) | The matching section of [docs/CUBE_LOGIC.md](docs/CUBE_LOGIC.md) |
| Changing Bluetooth or saved solves | [docs/TECH.md](docs/TECH.md) section 2 or 4 |
| Building or reviewing a PR | Its spec in `docs/specs/` |
| Changing what the user does | The matching part of [README.md](README.md), the user's guide |

- PLAN.md, TECH.md and CUBE_LOGIC.md are decisions agreed with Charles. Follow them, and don't
  change one without Charles agreeing.
- The living copy of the plan is the
  [plan doc](https://claude.ai/artifact/4foZFX9CRxFMHteLasmNAP). When the plan changes, update both.
- Never search or read `vendor/`, `node_modules/`, `dist/` or `package-lock.json`: they are large
  and not ours.

## Working with Charles

- Charles directs the design and does almost no coding. He knows basic programming (variables,
  loops, functions) but is less familiar with frameworks and APIs.
- Explain things **during planning**, in plain language: the logic and algorithms behind a
  design, and for each tool, library or API, what it does and how we will work with it. Code
  and PRs don't need to repeat those explanations.
- Ask before committing to main, pushing outside your branch, or deploying anything.

## Development workflow

**Design first, always.** Coding never starts straight from a request. Every piece of work starts
with design decisions agreed with Charles, and only then is it coded.

### Roles

Work is split across agents, each in its own thread, with one role each:

| Role | Does | Never does |
| --- | --- | --- |
| **Manager** | Runs the project: starts and assigns threads for designers, coders and reviewers, keeps track of what is in progress, and reports to Charles | Design decisions or code of its own |
| **Designer** | Plans the work with Charles: breaks a GOALS.md task into PRs, brings every decision to Charles with a recommendation, and writes the spec for each PR | Code, or a decision Charles hasn't agreed to |
| **Coder** | Implements one agreed spec exactly | Any decision. If the spec doesn't cover something, stop and ask the designer instead of choosing |
| **Reviewer** | Checks a coder's PR against its spec and the rules below, asks for fixes, and merges it once it passes | Merge a PR it wrote, or change the design |

The agent that opens a PR never merges it; a separate reviewer does, unless Charles allows an
exception for that request.

### What needs Charles

Designers ask Charles about every decision, for example: anything in PLAN.md, TECH.md or
CUBE_LOGIC.md, a new library, how something looks or behaves on screen, which algorithm to use for
a case, and how the code is structured. Bring a recommendation and the reason for it, not just a
list of options.

### The spec

Each PR gets a written spec before coding starts, saved as `docs/specs/<goal>-<short-name>.md`
and merged once Charles agrees to it. A spec says:

- What the PR does and why, and which GOALS.md task it belongs to.
- The decisions made with Charles, including files and modules, data types, the libraries and
  APIs used, and the behavior on screen.
- The tests to write, and the "Try it" steps for Charles.
- What is out of scope.

A coder's PR links its spec. If the work shows the spec is wrong or incomplete, the coder stops
and the designer settles it with Charles and updates the spec.

### Pull requests

- **Size:** one PR per spec, small enough to review in about 10 minutes. Doc-only changes go in
  their own small PRs.
- **Description:** what changed in plain words, a link to the spec, and a **Try it** section
  with the exact steps to run it and what to do on the cube.
- **Branch:** a new `claude/...` branch name for every PR. Reusing a merged branch's name gives
  Charles conflicts when he pulls it.
- **No leftover branches:** GitHub deletes a branch only when its PR merges, and agents can't delete
  one. So push only a branch that its own PR will merge. To back up work before its PR is open, push
  it under the name that PR will use, and open the PR from that same branch: no `-draft` or backup
  names. When a PR is closed without merging, ask Charles to delete its branch.
- **Before review:** the coder runs an automatic code review on its own PR and fixes what it
  finds, and CI (tests, type check, lint) passes. The browser tests are not part of CI, so run
  them too when the PR touches the app.
- **Merging:** the reviewer merges when the PR matches its spec, CI passes, the docs are updated
  (see below), and, for anything involving the real cube or the screen, Charles has done the
  Try it check and is happy with it.

### Testing

- All cube logic in `src/core/` gets automatic tests in the same PR.
- Anything involving the real cube or the screen is checked by Charles with the Try it steps.
  That check is part of "done".

### Keeping docs in sync

- A PR that finishes a GOALS.md task removes the task in the same PR.
- A PR that changes a decision updates PLAN.md, TECH.md or CUBE_LOGIC.md in the same PR, and the
  plan doc when the plan changes.
- A PR that changes what the user sees or does updates README.md in the same PR.
- Keep docs short and current: say how things are now, not how they got there. Each fact lives in
  one place; link to it instead of repeating it. Code comments point to CUBE_LOGIC.md or TECH.md,
  never to a spec, because specs are deleted when their version is finished.

### Regular cleanup

Charles wants the project clean and cheap for agents to read. Do a cleanup **at the end of every
version** (v1.2, v1.3, ...), before the next one starts, and sooner when files or docs get messy.
Check, show Charles what you found, and change things only once he agrees:

1. **File structure:** every file is in the folder TECH.md section 3 says, with a name that says
   what it does. Split folders or files that have grown to hold several things.
2. **Leftovers:** unused files, code, dependencies and styles.
3. **Specs:** move rules worth keeping to CUBE_LOGIC.md or TECH.md, then delete the finished
   version's specs.
4. **Docs:** PLAN.md (finished versions down to one line), TECH.md, CUBE_LOGIC.md, GOALS.md and
   this file match the code, and are as short as they can be.
5. **README:** someone who doesn't code can still follow it, step by step.
6. **Code:** readable, commented, nothing written twice.
7. **Outside the repo:** the plan doc, the project's shared files, Claude's project notes, and
   GitHub branches without an open PR: check that nothing on them is missing from main, then give
   Charles the list to delete.

### Parallel work

- One thread per task or PR.
- Threads working at the same time avoid editing the same files. If they must, the later one
  rebases onto the earlier one once it is merged.

### Commits

- Plain-English commit messages that say what changed and why.
