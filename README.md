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

Copy `.env.example` to `.env`, set `ANTHROPIC_API_KEY` to a key from the Claude organization you want billed, and restart the server. Each press of **Design project** sends one JPEG frame to Anthropic's `claude-opus-5-6` model. Claude identifies the inventory, proposes a project, and specifies its assembled geometry, material finishes and markings. The viewer shows the result with contact shadows and estimated dimensions.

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

The browser test starts isolated local servers, verifies the missing-key error, uploads a synthetic part image, checks rendering and orbit controls using a mocked Claude response, and captures a frame from a simulated camera. It makes no real Anthropic API calls. Set `CHROMIUM_EXECUTABLE` to an existing compatible browser executable if needed. Real hardware and live Claude output must still be verified separately with your own camera and account.
