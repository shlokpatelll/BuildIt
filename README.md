<p align="center">
  <img src="docs/assets/buildit.svg" alt="BuildIt" width="100">
</p>

<h1 align="center">BuildIt</h1>
<p align="center"><b>your desktop hardware planner</b></p>

Turn the hardware on your desk into a project you can build. BuildIt identifies components from a camera or photo, proposes a design, renders an interactive 3D assembly, and walks you through the build.

## Get started

**Requirements:** Node.js 22 or later, npm, and your own [Anthropic API key](https://console.anthropic.com/settings/keys) with access to Claude Opus 5.6.

```sh
git clone https://github.com/shlokpatelll/BuildIt.git
cd BuildIt
npm ci
cp .env.example .env
```

Open `.env` in your editor and enter your own credentials:

```dotenv
ANTHROPIC_API_KEY=your_anthropic_api_key
OPENAI_API_KEY=
```

The Anthropic key enables camera-based project generation. An [OpenAI API key](https://platform.openai.com/api-keys) is optional for AI vision and open-ended design requests in the Manual workspace. API usage is billed to the account whose key you supply. The local `.env` file is ignored by Git and credentials are used by the server.

```sh
npm run build
npm start
```

Open [http://localhost:3001](http://localhost:3001) in a browser.

## Build something

1. Click **Start camera** or **Open photo** and show your hardware. On macOS, Safari supports selecting an available iPhone through Continuity Camera.
2. Optionally describe what you want to build, then click **Design project**.
3. Orbit the finished 3D model and inspect its parts and pin connections. Toggle **Path trace** for enhanced rendering.
4. Use **Edit design** to request changes.
5. Click **Approve Design** and follow the animated assembly steps.

Without API keys, **Estimate outline** and **Manual workspace** provide local silhouette previews, inventory editing, approximate assembly layouts, and basic text or supported browser voice revisions.

Verify actual component dimensions, pinouts, and wiring before powering or assembling a design. Camera images are sent to the configured AI provider for recognition and planning.

## Development and verification

For live development, run `npm run server` and `npm run dev` in separate terminals.

```sh
npx playwright install chromium
npm run test:all
```

The test suite uses simulated camera input and mocked AI responses, covering reconstruction, parts catalogs, wiring, manual planning, browser workflows, and WebGL path tracing without spending API credits.

## Credits

- [Bob hardware models](public/bob-library/README.md) and [KiCad model notices](public/kicad-library/) provide detailed component geometry.
- [Neobrutalism components](src/ui/neobrutalism/LICENSE), [Origin UI stepper](src/ui/origin/LICENSE.md), and [Bob renderer notices](src/vendor/bob/) are included with their licenses.
