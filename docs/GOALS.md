# Current goals

The tasks we are actively working on right now. [PLAN.md](PLAN.md) holds everything planned for
later; work moves here only once we are actively working towards it.

**Keep it current:** remove a task when it is finished, and add a task only when we start
working towards it.

## v0.3 Last-layer helper

Recognize the 10 two-look OLL and 21 PLL cases live, show the algorithm from the user's point of
view, follow the turns and warn on a wrong turn, and save the cases with each solve. Design:
[v0.3 last-layer helper: design decisions](https://claude.ai/artifact/RPT8xKKBhwxRKAwAwYZT64).
Specs, in build order: [notation and algorithms](specs/v0.3-notation-algorithms.md),
[case recognition](specs/v0.3-case-recognition.md), [following](specs/v0.3-following.md),
[last-layer panel](specs/v0.3-last-layer-panel.md), [saving the cases](specs/v0.3-saving-cases.md),
[helper polish](specs/v0.3-helper-polish.md).

*Done when:* automated tests recognize every case in all four rotations, and in Charles's solves
the app names the right case and follows his turns.
