# Cube live helper

A browser app that connects to a Bluetooth smart cube (GAN i Carry 4) and guides a CFOP solve
live. See [docs/PLAN.md](docs/PLAN.md) for the plan.

## Run it

On Windows:

1. Install Node.js LTS from [nodejs.org](https://nodejs.org/) (version 22.12 or newer; 26 LTS
   recommended).
2. Get the repo onto your computer: in GitHub Desktop choose **File > Clone repository**, or run
   `git clone https://github.com/Charlesjwc/cube-live-helper.git`.
3. Open a terminal in the repo folder (in GitHub Desktop: **Repository > Open in Command
   Prompt**).
4. Run `npm install` once.
5. Run `npm start` each time. It opens the app at http://localhost:5173. Use Chrome or Edge,
   because the cube connects over Web Bluetooth. Press `Ctrl+C` in the terminal to stop it.

## Checks

- `npm test` runs the automatic tests.
- `npm run typecheck` checks the TypeScript types.
- `npm run lint` checks the code layout (Prettier); `npm run format` fixes it.

GitHub runs these and a build on every pull request.
