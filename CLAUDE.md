# Cube live helper

A browser app that connects to a Bluetooth smart cube (GAN i Carry 4) and guides a CFOP solve
live: it tracks the cube state, recognizes the case, and shows the next algorithm.

## Read first

- **[docs/PLAN.md](docs/PLAN.md) is the canonical plan.** Read it before any planning or build
  work, and follow its decisions and build order. Don't change a decision in it without Charles
  agreeing.
- **[docs/TECH.md](docs/TECH.md) is the canonical tech choice.** Read it before any build work:
  it lists the tools, libraries and APIs we use and the methods for the cube logic (state
  tracking, stage detection, case recognition, orientation, progress, timing). Keep tech out of
  PLAN.md, and don't change a choice in TECH.md without Charles agreeing.
- The living copy of the plan is the
  [plan doc](https://claude.ai/artifact/4foZFX9CRxFMHteLasmNAP). When a decision changes, update
  both so they stay in sync.
- **[docs/GOALS.md](docs/GOALS.md) lists only the tasks we are working on now.** Check it at
  the start of a session. Remove a task when it is finished, and add a task from the plan only
  once we are actively working towards it.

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

Designers ask Charles about every decision, for example: anything in PLAN.md or TECH.md, a new
library, how something looks or behaves on screen, which algorithm to use for a case, and how the
code is structured. Bring a recommendation and the reason for it, not just a list of options.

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
- **Before review:** the coder runs an automatic code review on its own PR and fixes what it
  finds, and CI (tests, type check, lint) passes.
- **Merging:** the reviewer merges when the PR matches its spec, CI passes, the docs are updated
  (see below), and, for anything involving the real cube or the screen, Charles has done the
  Try it check and is happy with it.

### Testing

- All cube logic in `src/core/` gets automatic tests in the same PR.
- Anything involving the real cube or the screen is checked by Charles with the Try it steps.
  That check is part of "done".

### Keeping docs in sync

- A PR that finishes a GOALS.md task removes the task in the same PR.
- A PR that changes a plan or tech decision updates PLAN.md or TECH.md in the same PR, and the
  [plan doc](https://claude.ai/artifact/4foZFX9CRxFMHteLasmNAP) when the plan changes.

### Parallel work

- One thread per task or PR.
- Threads working at the same time avoid editing the same files. If they must, the later one
  rebases onto the earlier one once it is merged.

### Commits

- Plain-English commit messages that say what changed and why.
