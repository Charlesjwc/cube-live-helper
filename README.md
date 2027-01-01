# Cube Live Helper

An app for your computer that follows a Bluetooth smart cube while you solve it. It shows the
shortest white cross, then the algorithm for each F2L pair, OLL and PLL, and times every solve with
splits.

![The screen during a solve: the time, the four stages, and an F2L pair with how to hold the cube and its algorithm](docs/images/solve-screen.png)

![The timer page: the scramble, the last time, how the last solve went and the newest solves](docs/images/timer-page.png)

**Contents:** [What you need](#what-you-need) · [Install](#install) ·
[Start the app](#start-the-app) · [Connect your cube](#connect-your-cube) ·
[Use the timer](#use-the-timer) · [Use the helper](#use-the-helper) ·
[Get a new version](#get-a-new-version) · [Problems](#problems) · [For developers](#for-developers)

## What you need

- A **GAN i Carry 4** smart cube. You can also look around without one: see
  [Problems](#problems).
- A **Windows computer with Bluetooth**, switched on. On a Mac or Linux, see
  [For developers](#for-developers) for how to start the app.
- **Google Chrome or Microsoft Edge.** Other browsers, phones and tablets can't connect to the
  cube.
- To know how to read turns such as `R U R'`, and the CFOP steps (cross, F2L, OLL, PLL).

## Install

You do this once.

1. **Install Node.js**, the program that runs the app: go to [nodejs.org](https://nodejs.org/),
   download the **LTS** version, open the file and keep clicking **Next**.
2. **Get the app.** This page is private, so you need a GitHub account that was invited to it. There
   are two ways:
   - **GitHub Desktop** (easiest to update later): install it from
     [desktop.github.com](https://desktop.github.com/), sign in, choose **File > Clone
     repository**, pick `cube-live-helper` and press **Clone**.
   - **Without GitHub Desktop:** on this page press the green **Code** button, then **Download
     ZIP**. Right-click the downloaded file and choose **Extract All**.

## Start the app

1. Open the app's folder. In GitHub Desktop: **Repository > Show in Explorer**.
2. Double-click **start-windows**. Windows may show a blue "Windows protected your PC" message:
   press **More info**, then **Run anyway**.
3. A black window opens. The first time it installs what the app needs, which takes a few
   minutes. Then the app opens in your browser at http://localhost:5173.
4. If it opens in a browser other than Chrome or Edge, copy that address into Chrome or Edge.

Keep the black window open while you use the app. Close it to stop the app.

## Connect your cube

Once, before the first time: in Chrome, open the address
`chrome://flags/#enable-experimental-web-platform-features`, choose **Enabled** and restart
Chrome. In Edge, use `edge://flags/#enable-experimental-web-platform-features`. This lets the app
read the cube's Bluetooth address by itself.

1. Turn the cube once to wake it up. Close any other app that is connected to it, such as the GAN
   app on your phone.
2. In the app, press **Connect cube** at the top right, pick your cube in the list and press **Pair**.
3. The button says **Cube connected**, and the 3D cube shows the same colors as your cube. Turn a side: the 3D
   cube follows.

If the app asks for the cube's **MAC address**, see [Problems](#problems). When the cube goes to
sleep, just turn it: the app connects again by itself.

Press **Cube connected** for a small menu with the battery, **My cube is solved** and **Disconnect**.
If the cube on screen doesn't match yours, solve yours and press **My cube is solved**. During a solve
this also stops the timer, and the solve is marked "Resynced".

## Use the timer

1. The app opens on the timer page. The scramble is at the top; **New scramble** gives another one.
   Do it with white on top and green in front. The picture **After the scramble** shows all six sides
   as they should be then: the top, the front with a side on its left and right and the back at the
   end, and the bottom. With your cube connected it is there too.
   Start from a solved cube: each turn you finish becomes green and the next one is underlined, and
   after a wrong turn the app says how to undo it. When it is all right it says **Scrambled
   correctly**. You can turn the picture and the colors off in the settings. The bar above opens the other pages, and **Light** or
   **Dark** switches the colors. **Settings** has every setting in one place. Before you connect a
   cube, the middle of the page shows how to do it.
2. Hold space: the digits turn pink, then turquoise once you have held long enough. Let go to start
   the timer. Press space to stop it. Esc cancels a solve (nothing is saved).
   **Hide the running time** in the settings shows no times until you finish. With a cube connected
   you can change this in the settings:
   - **Start: Tap space.** Tap space once, and your next turn starts the timer. With inspection, the
     first tap starts the inspection and the second one gets the timer ready.
   - **Stop: Press space.** Solving the cube doesn't stop the timer, only space does. The time until you
     press counts for the last step.
3. Press **Inspection off** under the time to turn on WCA-style inspection (before you connect a cube,
   it is in the settings): tap space to start it, then hold and let go to start the solve. A band
   across the page counts the seconds and changes color at 8 and 12 seconds, so you notice it while
   you look at the cube. Starting after 15 s gives +2, after 17 s a DNF; the band is then empty.
   Turning the connected cube before you start is a DNF too. You can change that on the solve's page.
   **Beep at 8 s and 12 s** in the settings plays one beep, then two, when the band changes color.
4. On the right, **Last solve** shows how the solve went, and **Recent solves** your best, ao5, ao12 and
   the newest three solves. **Review**, or a click on a solve, opens its own
   page, where you can look at each step ([see below](#look-back-at-a-solve)), change its penalty,
   copy it as text or delete it.
5. The **History** page is a full table of every solve's cross, F2L, OLL and PLL times with their
   averages. Click a solve to open its page. The arrow at the end of a row opens more about that solve
   right under it: the turns of each step, the case and time of each F2L pair and OLL step, the PLL and
   the scramble. The arrow again, or Esc, closes it. After a [mistake](#look-back-at-a-solve) it shows every
   step you did again, and in the table the time with the mistake in it is pink. **Scramble**
   has a check for a solve that started from the scramble the app gave, a cross for one that
   didn't, and a dash when the app can't tell. **Export** and **Import** save your solves to a file and read them back. The newest
   100 solves show first, and more as you scroll down; the averages always use them all. Esc
   goes back to the timer.

   ![The History page: a row for every solve, with one row open](docs/images/history-page.png)

   How the average rows work (hover the **?** next to each for the same text):

   - **Mean of last 12:** your newest 12 solves, minus any DNFs, averaged. It can use fewer
     than 12.
   - **Mean of all:** the same, starting from all your solves.
   - DNF solves are left out of every column, the time and the splits. Times include +2s.
   - Each split column counts only the solves that reached that stage, and skips are left
     out, so they say how fast you do the stage. They may not add up to the average time.
   - The arrow opens the average turns of each stage and the average time of each F2L pair and OLL
     step, and how many skips were left out. The pairs and steps leave out resynced solves.

6. Solves are kept in this browser on this computer only. In the settings, press **Export** now and
   then to download them as a file, as a backup. **Import** reads such a file back: it adds the
   solves that aren't here yet and never changes the ones that are. A solve you deleted comes
   back if it is in the file.

With the [cube connected](#connect-your-cube), solve with white on the bottom and green in front:

- During the solve the stages fill in as you finish the cross, F2L, OLL and PLL. After it, **Last
  solve** shows the time and turns of each; the longest bar is the slowest stage. "skip" means a
  stage was already done when the one before it finished. A PLL that only needs a last U turn is a
  skip too: the turn and its time are then next to it, such as "U 0.45".
- When an algorithm goes wrong and you have to redo F2L, that step gets the word "mistake", and each step
  you do again is there again, in the order you did them. This shows once F2L is solved again. A mistake
  can be missed, for example when your repair looks like an algorithm.
- Under F2L are the pairs, 1 to 4, in the order they go in, and under OLL its two steps, Edges and
  Corners. Each counts from the one before it, so the pairs add up to F2L and the steps to OLL.
  Older solves have them too. A resynced solve doesn't show them, because a turn is missing.
- The timer stops by itself on the turn that solves the cube, unless **Stop** is on **Press space**.
- If you stop with space before the cube is solved, WCA rules apply: one face turn away gives
  +2, further gives DNF. This adds to an inspection +2 (+2 and +2 make +4).
- Each solve keeps its turns and splits. "Resynced" on a solve means a turn was missed and the
  splits may be off.

## Use the helper

With the cube connected, the screen during a solve shows only your time, the four stages and the
step to do now. **Helper on** under the timer turns the steps off when you press it, so only the time and the
stages show. During inspection you already see the cross.

**Practice**, next to it, shows the same steps without the timer, also when the helper is off.
Nothing is saved. **Back to timer** or Esc ends it.

Each step says which color to **hold in front**, whether to **turn the top first** (U, U2 or U'), and
then the algorithm. The picture is the cube as you hold it, before that first turn.

1. **Cross.** Hold the cube white down, green in front. You see the shortest white cross from the cube
   as it is, and it updates after every turn.
2. **F2L.** Hold the cube yellow up from here on. You see the pair that takes the fewest turns. Grey
   stickers don't matter yet.
   - **Other pairs**, at the bottom, lists the rest. You can do one of those instead: the screen
     switches to it.
   - When every pair left has a piece in another pair's slot, the title says "take a piece out",
     with a short insert that does it. After it, a pair has an algorithm again.
3. **Last layer** (OLL edges, OLL corners, PLL). The title names the case.
   - The algorithm shows your progress: done turns turn grey and the next one is underlined.
   - After a wrong turn, a bar shows the turns that undo it.
   - If you are doing another case's algorithm, it says which one, and how to undo it.
   - At the end it shows the last U turn, if one is needed.

Two buttons help when something is off. **Start this step over** looks at the cube as it is and shows
a new step; the timer goes on. **My cube is solved** is for when the app lost track: solve your cube
first. It also stops the timer.

**"Off the algorithm"** means you went too far from the algorithm for the helper to follow. Go
on your own way: it picks up again when the pair is in, or for the last layer when F2L is solved
again. Or stop turning for 5 seconds, and it starts over from the cube as it is.

### Look back at a solve

Press **Review** after a solve, or click any solve in the history.

![The page of a solve: its steps with their times on the left, and one pair with its picture, the standard algorithm and your own turns](docs/images/solve-page.png)

On the left are the steps with their times. A step with something to improve is marked, and the
first of those is open when the page opens. Click another one to see it. On the right are the cube
as you held it, the algorithm the app shows, your own turns, and a line that compares them:

- **Cross:** your cross next to the shortest one.
- **F2L pairs:** in the order they went in. It also says when another pair was shorter to insert. For a
  pair that was **stuck** in a wrong slot, the standard first takes it out.
- **OLL and PLL:** your wrong turns. **Your own way** means that you solved the case with another
  algorithm than the app shows, which is not a mistake.

When an algorithm went wrong and you had to redo F2L, the list has every step in the order you did
them. The one that went wrong is marked **Mistake**: it shows the case, your turns up to the wrong one
and what you had to do again. **Copy** then also lists every step with its time.

**Extra info** at the top shows the inspection time, how many turns you made and how many per second,
and every turn of the solve, step by step. Each step is written the way you held the cube for it. Press
it again to close it. Esc goes back to the history.

## Get a new version

1. Close the black window if the app is running.
2. In GitHub Desktop press **Fetch origin**, then **Pull origin**. Without GitHub Desktop, download
   and extract the ZIP again.
3. Double-click **start-windows** as usual.

Your solves stay: they are saved in the browser, not in the app's folder.

## Problems

| What you see                                                            | What to do                                                                                                                                                     |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Node.js is not installed", but you just installed it                   | Restart the computer and try again                                                                                                                             |
| "Port 5173 is already in use" or "Found another Vite dev process"       | The app is already running. Use the browser window that is open, or close the other black window and start again                                               |
| "This browser has no Web Bluetooth"                                     | Open http://localhost:5173 in Chrome or Edge                                                                                                                   |
| Your cube is not in the list                                            | Turn it to wake it up, check that Bluetooth is on, and close other apps that use the cube                                                                      |
| It asks for the cube's MAC address (six pairs like `AB:12:CD:34:EF:56`) | Look in the Windows Bluetooth settings, under the cube's properties, or in another cube app that shows it, such as csTimer. Type it once; the app remembers it |
| The 3D cube doesn't match your cube                                     | Solve your cube, press **Cube connected** at the top and then **My cube is solved**                                                                            |
| A solve says "Resynced"                                                 | A turn was missed on the way to the computer, so the splits may be off                                                                                         |
| Your history is empty                                                   | Solves are kept in one browser on one computer. Open the app in the browser you used before                                                                    |
| You have no cube, but want to look around                               | Open http://localhost:5173/?demo and press **Connect cube** for a pretend cube that turns by itself                                                            |

**Reporting a problem with the connection:** open **Settings**, press **Open** next to **Debug page**, connect and
make some turns. It lists every turn and counts what goes wrong. Press **Copy report** and paste
the text in your message.

## For developers

What to read is in [CLAUDE.md](CLAUDE.md), the plan in [docs/PLAN.md](docs/PLAN.md), and the tools
and code structure in [docs/TECH.md](docs/TECH.md).

You need Node.js 22.12 or newer. In a terminal in the app's folder:

| Command             | What it does                                                                                 |
| ------------------- | -------------------------------------------------------------------------------------------- |
| `npm install`       | Installs what the app needs. Once, and after an update                                       |
| `npm start`         | Starts the app and opens the browser. `Ctrl+C` stops it. Works on Mac and Linux too          |
| `npm test`          | Automatic tests of the cube logic                                                            |
| `npm run typecheck` | Checks the types                                                                             |
| `npm run lint`      | Checks the code's formatting; `npm run format` fixes it                                      |
| `npm run test:e2e`  | Automatic browser tests with the pretend cube. First time: `npx playwright install chromium` |

GitHub runs the tests, type check, formatting check and a build on every pull request, but not the
browser tests.
