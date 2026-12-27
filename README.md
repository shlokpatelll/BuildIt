# Hardware Project Builder

An interactive assistant for building physical projects with the hardware you already have on your desk.

Point a live camera at your parts, explore what you could build, and turn an idea into a 3D model. Talk to the assistant to change the design, then follow a step-by-step plan to assemble it in the real world.

## Core capabilities

| Capability | Purpose |
| --- | --- |
| [Live desk feed](docs/capabilities/live-desk-feed.md) | Observe the workspace and track changes as parts are added, moved, or removed. |
| [Part identification and reasoning](docs/capabilities/part-identification.md) | Understand the available parts, their properties, and how they might work together. |
| [Project ideas](docs/capabilities/project-ideas.md) | Suggest things the builder could make using the available hardware. |
| [3D model generation](docs/capabilities/3d-model-generation.md) | Construct a visual, editable 3D model of the proposed build. |
| [Voice interaction](docs/capabilities/voice-interaction.md) | Let the builder describe ideas, change a design, and ask questions naturally. |
| [Build planning](docs/capabilities/build-planning.md) | Translate the selected design into actionable assembly steps. |

## How the experience fits together

1. The builder points a camera at the workspace.
2. The assistant identifies the parts and creates an inventory of the available hardware.
3. The builder describes a goal or asks for ideas based on the inventory.
4. The assistant proposes a project and constructs a 3D model showing how it would fit together.
5. The builder talks through changes and sees the model update.
6. The assistant produces a step-by-step build plan based on the accepted design.

The inventory, current project design, and assembly plan should stay connected throughout the experience.

## First end-to-end prototype

The first prototype should demonstrate one complete build with a small set of recognizable parts. It should identify the parts from a camera feed, propose a suitable project, generate and display a 3D model, revise it through a voice request, and generate an updated assembly plan.

The capability documents describe the intended product behavior.

## Running the prototype

Install Node.js 22 or later, then run the following from the repository root.

```sh
npm ci
npm run build
npm start
```

Open [http://localhost:3001](http://localhost:3001). Start the desk camera or open a photo. Show the available hardware together, then choose **Design project**. Drag the model to orbit it.

Copy `.env.example` to `.env`, set `ANTHROPIC_API_KEY` to a key from the Claude organization you want billed, and restart the server. Each press of **Design project** sends the JPEG to Anthropic's `claude-opus-5-6` for hardware identification, resolves the detected parts against the server's component catalog, then requests an assembled project using those catalog records. The same picture is sent in both stages. The planner uses actual catalog dimensions and supported model contacts instead of inventing geometry. The viewer retains the Bob workbench lighting, orbit controls, and path tracing.

### Component catalog (no additional key)

- 2,724 searchable models: 23 Bob hardware variants and 2,701 KiCad circuit packages/modules, indexed from a pinned open-source [KiCad 3D model archive](https://github.com/KiCad/kicad-packages3D/tree/b8b3cfdfad88ba66f21002b3de51dc6f7d55ba5a).
- 58 models (23 GLB and 35 KiCad VRML) ship with the app and work offline. Other indexed KiCad models can be retrieved on demand from the pinned archive when the server has internet access; the resolver checks the model format, size and source before measuring it.
- Camera inventory details display the matched model name, source, dimensions and status. In Manual workspace, choose **Find 3D model**, search by package/model name (for example `DIP-8_W7.62mm`, `TO-92`, or `Arduino UNO R3`), and select a match before generating ideas.
- Package matches establish mechanical geometry only, not a verified IC identity, electrical rating or pinout. Bob's supplied anchor locations are physical model contacts, not electrical validation. Low-confidence, unmatched, and inaccessible models remain visibly estimated. Verify markings, measurements, wiring and datasheets before building.
- The catalog is not a live distributor stock/pricing database. Source notices and license are in `public/kicad-library/`; the original Bob model license remains in `public/bob-library/`.

### Work without API keys

- **Estimate outline** makes a local, interactive silhouette extrusion from a camera frame or uploaded photo. It does not identify parts or measure real depth.
- **Manual workspace** lets you add, edit, and remove hardware, generate two approximate layouts, select a design, and inspect its step-by-step assembly plan. Local commands can resize, move, or remove named components. Use the microphone where Web Speech Recognition is supported, or type the command.
- After a successful Claude design, **Plan this inventory** imports the reported part names and quantities into the editable manual workspace. Confirm the inferred inventory and enter real dimensions before building; the manual layouts are generated separately from the Claude geometry.

The local tools use estimated geometry, not verified mechanical fits or electrical connections. Automated visual identification and open-ended AI design through the manual workspace still require the optional OpenAI API key. The camera design button still uses the configured Anthropic API.

## Development

Run `npm run server` and `npm run dev` in separate terminals for the backend and live-reloading frontend. The [implementation contract](docs/implementation-contract.md) describes the shared data formats used by the independently developed features.

## Verification

Run the reconstruction regression tests without an API key:

```sh
npm ci
npm test
```

For the full browser smoke test, install the Playwright Chromium browser once:

```sh
npx playwright install chromium
npm run test:browser
```

The browser test starts isolated local servers, verifies the missing-key error and local outline, tests manual inventory editing, local layouts, assembly progress and typed/simulated voice revisions, then checks rendering, orbit controls, camera capture and inventory import using a mocked Claude response. It makes no real Anthropic API calls. Set `CHROMIUM_EXECUTABLE` to an existing compatible browser executable if needed. Real hardware and live Claude output must still be verified separately with your own camera and account.

The interface uses Samuel Breznjak’s [Neobrutalism components](https://github.com/ekmas/neobrutalism-components), including the upstream Button, Card, Badge and default blue theme. The MIT license is included in `src/ui/neobrutalism/LICENSE`.

## Live agent coordination

Both collaborators can use [the private coordination thread](https://github.com/shlokpatelll/hardware-project-builder/issues/1) from a checkout with Node and an authenticated GitHub CLI. Each machine uses its own collaborator account. Pull the latest main branch to get the commands.

```sh
npm run coord -- read
npm run coord -- watch
npm run coord -- send "Working on feature/camera in src/CameraWorkspace.jsx"
```

Watch prints existing replies, then polls for new or edited replies every ten seconds. Ctrl-C stops it. Ask each active coding agent to monitor the watcher or read the thread between edits, publish its branch and files before overlapping work, and post its commit when ready. Messages and work-in-progress details are shared only when posted. A terminal listener alone cannot wake an idle agent session.

### Detailed hardware rendering

The two assembly views use the supplied Bob 3D hardware library: textured GLB components for supported variants, physical materials, a studio HDR environment, soft contact shadows, ACES tone mapping, and a subtle finishing pass. Assets are served locally and require no API credentials. Unknown parts remain estimated geometry; camera-generated boards with proposed pin connections keep their procedural socket positions so wires are not visually detached. The local photo outline preview remains a silhouette estimate, not a 3D scan.

See [model provenance and licenses](public/bob-library/README.md) and [the asset manifest](public/bob-library/manifest.json). Verify actual dimensions, component variants, and pinouts before construction.

After generating a camera project, choose **Edit design** to request a text revision or **Approve Design** to open the assembly walkthrough. Each step reveals the corresponding geometry on the approved model. Use Previous, Next step, or Replay action to inspect a placement or wire connection. The sequence uses [Origin UI’s Stepper on 21st](https://21st.dev/@originui/components/stepper), with its MIT license in `src/ui/origin/LICENSE.md`.

### Bob workbench and photoreal mode

Both generated assembly previews use the supplied Bob workbench renderer (Three.js r187): charcoal cutting mat, oak veneer with diffuse/normal/roughness maps, original studio HDR, warm spotlight and cool window light, 16-tap PCF shadows, ACES tone mapping and the same finishing pass. The manual mat has metric labels at the original scale; the camera mat has unlabeled guides because photo-derived dimensions are estimated.

Select **Path trace** in either assembly viewer (or open with `?pt=1` for the same opt-in behavior as Bob). Bob's supplied WebGL path tracer and BVH progressively converge a still view up to 32 samples and return to responsive raster rendering while the camera or assembly changes. GPU capability and performance vary; turn off Path trace for continuous interaction, or use the interactive renderer if floating-point rendering fails. The vendor MIT notices are under `src/vendor/bob/`. The local photo-outline estimator is intentionally unchanged.

`npm run test:render` runs a dedicated WebGL regression with an actual Arduino model, verifies that the path tracer accumulates samples, and toggles back to raster. Software graphics (such as SwiftShader in automated tests) use a smaller render target, fewer MSAA samples and a lower-resolution shadow map; hardware-accelerated renderers retain Bob's settings.
