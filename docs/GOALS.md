# Current goals

The tasks we are actively working on right now. [PLAN.md](PLAN.md) holds everything planned for
later; work moves here only once we are actively working towards it.

**Keep it current:** remove a task when it is finished, and add a task only when we start
working towards it.

## v0.4 F2L helper

Recognize the 41 standard F2L cases for every unsolved pair, in any slot, show the front-right
algorithm with the color to hold in front, and follow the user's turns
([PLAN.md v0.4](PLAN.md#v04-f2l-helper)). Design:
[v0.4 F2L helper: design decisions](https://claude.ai/artifact/6mFmvDymKr2Myk9zvJ3okz). Specs, in
build order:

1. [F2L recognition](specs/v0.4-f2l-recognition.md)
2. [F2L following](specs/v0.4-f2l-following.md)
3. [F2L panel](specs/v0.4-f2l-panel.md) (Try it; removes this task)

*Done when:* automated tests recognize every case in every slot, and in Charles's solves the app
names the right case for each pair.
