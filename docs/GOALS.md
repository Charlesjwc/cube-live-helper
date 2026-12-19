# Current goals

The tasks we are actively working on right now. [PLAN.md](PLAN.md) holds everything planned for
later; work moves here only once we are actively working towards it.

**Keep it current:** remove a task when it is finished, and add a task only when we start
working towards it.

## v0.5 cross helper

Show the shortest white cross during inspection and while building the cross, and compare it
with your own cross after the solve ([plan](PLAN.md#v05-cross-helper)). Three coding PRs, in
this order:

1. Find the shortest cross: [spec](specs/v0.5-cross-search.md).
2. Show it in the Helper panel: [spec](specs/v0.5-cross-panel.md).
3. Compare your cross in the solve details: [spec](specs/v0.5-cross-review.md) (removes this
   task).
