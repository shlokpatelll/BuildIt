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

Open [http://localhost:3001](http://localhost:3001). Load the example hardware or add your own components, generate ideas, inspect the 3D model, enter a design command, and follow the assembly plan.

For camera-based hardware recognition and open-ended AI design, copy `.env.example` to `.env` and set `OPENAI_API_KEY`. The API key is used by the local server and is excluded from Git. Camera and microphone features also require browser permission on localhost. For browsers without speech recognition, use the text command field.

Without an API key, the prototype supports manual inventory, the camera preview, rule-based sample project layouts and simple design revisions. The models are conceptual geometry and require physical confirmation.

## Development

Run `npm run server` and `npm run dev` in separate terminals for the backend and live-reloading frontend. The [implementation contract](docs/implementation-contract.md) describes the shared data formats used by the independently developed features.
