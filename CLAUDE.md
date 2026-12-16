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

- Charles directs the design and does almost no coding.
- Explain the logic, algorithms, frameworks and APIs you use as you add them, in plain language.
  He wants to understand how the cube logic works, not just get working code.
- Ask before committing to main, pushing outside your branch, or deploying anything.
