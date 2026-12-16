# Current goals and tasks

The live to-do list for the project. [PLAN.md](PLAN.md) says *what* we are building and why;
this file says *where we are* and *what is left*.

**Keep it current:** when you finish a task, tick it and add the date. When new work comes up,
add it under the right heading. Move finished sections to "Done" so the top always shows what
is next.

## Now

Plan the versions: decide what goes into each version and in what order.

- [ ] Split the build order into versions, with the scope of each one
- [ ] For the first version, choose the default algorithm for each case it covers, together with
      Charles
- [ ] Update PLAN.md and the [plan doc](https://claude.ai/artifact/4foZFX9CRxFMHteLasmNAP) with
      the version plan

## Next: build milestones

Each milestone ends with something Charles can try on his cube. The version plan may regroup
these.

1. **Connection test**
   - [ ] Set up the project (TypeScript, Vite, React, Vitest) and run it locally
   - [ ] Connect to the i Carry 4 and show turns and a live 3D cube (cubing.js)
   - [ ] Compare gan-web-bluetooth and smartcube-web-bluetooth for reliability, record the
         results in PLAN.md, and pick one
2. **Solve tracking and timer**
   - [ ] Scramble display (green front, white top)
   - [ ] csTimer-style timer with optional inspection
   - [ ] Stage detection and automatic splits
   - [ ] Save solve history in IndexedDB
3. **OLL and PLL helper**
   - [ ] Recognize 2-look OLL (10 cases) and PLL (21 cases) in all four rotations
   - [ ] Infer how the cube is held and the AUF
   - [ ] Guided, case-only and no-help modes
4. **F2L helper**
   - [ ] Choose default algorithms for the 41 cases with Charles
   - [ ] Recognize the 41 cases in any of the four slots, with the same help modes
5. **Cross helper**
   - [ ] Search for the shortest cross (at most 8 turns) and show it during inspection

## Later

- [ ] Choose a host (Cloudflare Pages or Netlify) and deploy the finished version
- Other methods, algorithm trainer, custom algorithm swaps, timer start-on-first-turn mode,
  other cubes and platforms, gyroscope

## Done

- [x] Agree on the overall plan (2026-12-16)
- [x] Create the repository and add PLAN.md and CLAUDE.md (2026-12-16)
