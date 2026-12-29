# teia's design gallery

teia's design system, its screens in the states that matter, and proposals for what it could become. The pages show
the **real** map component, [`internal/api/ui/teia-ui.js`](../internal/api/ui/teia-ui.js), fed with invented data.
There is no redrawn copy, so the gallery changes when the component does.

Nothing here ships: not in the binary, the image, the Grafana panel or a release.

| Folder | What |
|---|---|
| [`DESIGN.md`](DESIGN.md) | The tokens, checked against the component by `internal/api/design-tokens.test.mjs` |
| `src/system` | Design system: colour, type, icons, the map's grammar, controls, empty states |
| `src/screens` | The page and the Grafana panel, state by state |
| `src/levels` | Who arrives at teia: an answer, a journey, then the map. The answer and the journey are in the product as [`answer.html`](../docs/answer.md), which lends these pages its words, and so is the shorter header of the map (`src/screens/map-header.proto.tsx` shows it in every state). The research and the open decisions are in [`levels.md`](levels.md) |
| `src/proposals` | Ideas that are **not in the product**, each on its own |
| `src/teia` | Mounts the component, answers its requests from fixtures, reads its stylesheet |
| `src/fixtures` | The invented data |

What the marks mean and the rules for changing them are in [docs/design.md](../docs/design.md).

## See it

With Node 26.12 or newer, on Linux, macOS or WSL, from this folder:

```sh
npm ci
npm run build     # a static gallery in dist-proto/, no account needed
npm run view      # http://localhost:4401
```

For the live gallery, which follows your edits and takes comments, sign in once with a free Proto account:

```sh
npx proto login
npm run gallery
```

On Windows itself Proto 0.3.9 refuses every prototype (`invalid_slug`), because of the backslashes in the paths. Use
WSL, with the repository on WSL's own disk, or build in a container from the repository's root and view the result. The
commands are the same in PowerShell and in a shell:

```sh
docker run --rm -v "${PWD}:/repo" -v teia-design-node-modules:/repo/design/node_modules -w /repo/design node:26.12.0-trixie sh -c "npm ci && npm run build"
cd design; npm ci; npm run view
```

## Before a pull request

```sh
npm run typecheck
npm run check                                             # Proto's own rules
npm run build && npm run screens                          # a picture of every state in screens/, with your Chrome
node --test ../internal/api/design-tokens.test.mjs        # the tokens still match the component
```

`npm run screens` fails when a page has an error, scrolls sideways or cannot reach its state in the component. After
changing `DESIGN.md`, run `npx proto design sync` and commit the lock. Changing the component's tokens means changing
`DESIGN.md` in the same pull request.

A prototype (`*.proto.tsx`) only names its states and picks a view; markup goes in the view beside it. Data is
invented, like everywhere in this repository.

## About Proto

The gallery is built with [Proto](https://protohq.design) (`@protohq/cli`). It is experimental (0.x) and
**proprietary**: free for local use under its own licence, which is in its npm package. teia does not redistribute it.
It is installed from npm for development only, and `dist-proto/`, which contains its runtime, stays out of Git.
Everything in this folder is teia's own work, under the [Apache License 2.0](../LICENSE).

Hosted sharing, visual evaluation and the agent commands are paid or send data to Proto. This project uses none of
them, and the visual evaluation is turned off in `proto.config.ts`.
