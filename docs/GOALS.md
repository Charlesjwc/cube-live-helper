# Current goals

The tasks we are actively working on right now. [PLAN.md](PLAN.md) holds everything planned for
later; work moves here only once we are actively working towards it.

**Keep it current:** remove a task when it is finished, and add a task only when we start
working towards it.

- **v1.0 full CFOP helper** ([plan](PLAN.md#v10-full-cfop-helper-bare-bones)). Five coding PRs,
  in this order:
  1. [Take a stuck piece out](specs/v1.0-take-out.md)
  2. [Splits for each F2L pair and OLL step](specs/v1.0-pair-splits.md)
  3. [A clearer cross and F2L review](specs/v1.0-solve-review.md)
  4. [Import solves, and a helper guide in the README](specs/v1.0-import.md)
  5. [The helper counts "U d" as one move](specs/v1.0-suggestion-count.md)

  Then the final check: Charles does 10 guided solves in a row with no wrong case and none marked
  "Resynced". Once it passes, a small PR sets the version to 1.0.0, marks v1.0 done in PLAN.md and
  removes this task.
