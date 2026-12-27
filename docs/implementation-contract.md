# Prototype integration contract

The browser application uses React and Vite. Feature components live in separate folders and consume shared state managed by App.jsx.

## Shared objects

- Part: `{ id: string, name: string, quantity: number, type: string, confidence: number | null, details: string, dimensions?: { x: number, y: number, z: number } }`. Dimensions are in millimeters. IDs remain stable during a session.
- Idea: `{ id: string, title: string, description: string, partIds: string[], missingParts: string[], components: Component[], steps: Step[] }`.
- Component: `{ id: string, partId: string, name: string, shape: "box" | "cylinder" | "sphere", size: [number, number, number], position: [number, number, number], rotation?: [number, number, number], color?: string }`. Coordinates and sizes are in millimeters, y is up, and rotations are in radians.
- Step: `{ title: string, instructions: string, partIds: string[], componentIds: string[] }`.

## Feature entry points

- `src/features/desk/DeskPanel.jsx`: default component, accepts `{ parts, onPartsChange }`. Owns camera and inventory UI. POST /api/identify with `{ image: dataURL, parts }` returns `{ parts }`. Display actionable errors and allow manual entry.
- `src/features/model/ModelPanel.jsx`: default component, accepts `{ idea, highlightedComponentIds, parts }`. Render idea.components in an interactive 3D viewport.
- `src/features/voice/VoicePanel.jsx`: default component, accepts `{ onCommand, busy }`. Commands are plain text. Provide keyboard input and speech recognition when supported.
- `src/features/plan/PlanPanel.jsx`: default component, accepts `{ idea, parts, onHighlight }`. Render assembly steps, allow progress and highlight component IDs.
- App.jsx owns idea selection, calls POST /api/ideas with `{ parts, goal }`, POST /api/revise with `{ parts, idea, command }`. Backend returns `{ ideas }` or `{ idea }`.

Feature teams own their directories and their scoped CSS; avoid shared file edits. The backend is implemented by the integration owner.
