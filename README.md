# GodotScript

**ZeroScript, but for Godot — free, local, and unlimited.** A browser extension + local bridge + Godot editor plugin that lets an AI chat (Mistral, DeepSeek) directly control the Godot editor on your Linux PC: read and edit scripts, build scene trees, set properties, run scenes, and verify its own work headless — all from a normal chat window.

No API key, no credits, no subscription. Everything runs on `127.0.0.1` on your machine.

```
┌──────────────┐   DOM    ┌───────────────────┐   HTTP    ┌─────────────┐  TCP/JSON   ┌─────────────────────┐
│ chat.mistral │ ───────► │ browser extension │ ────────► │  bridge.py  │ ──────────► │ Godot editor plugin │
│ chat.deepseek│          │  (agent loop)     │  :8766    │  (Linux)    │  :8265      │ (tools for the AI)  │
└──────────────┘          └───────────────────┘           └─────────────┘             └─────────────────────┘
```

## Requirements

- Linux
- Godot 4.2+ (4.3+ recommended)
- Python 3.8+ (stdlib only — nothing to pip-install)
- Chrome, Chromium, Edge, or any MV3 browser

## Setup (3 steps)

### 1. Install the Godot plugin

```bash
cp -r addon/godotscript <your-godot-project>/addons/
```

Then in Godot: **Project → Project Settings → Plugins → GodotScript → Enable**.

The Output panel should print: `[GodotScript] listening on 127.0.0.1:8265`.

### 2. Start the bridge

```bash
./install/start.sh
```

Custom port: `./install/start.sh 9000` (also update `extension/background.js` and `host_permissions` in the manifest).

### 3. Load the extension

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. **Load unpacked** → select the `extension/` folder
4. Open [chat.mistral.ai](https://chat.mistral.ai) or [chat.deepseek.com](https://chat.deepseek.com) — a **GodotScript** panel appears bottom-right with a connection dot (green = bridge + Godot both reachable)

Type what you want built (e.g. *"a 2D platformer with a player that can double-jump"*), press **▶ Start**, and watch it drive your editor. **■ Stop** aborts the loop at any time.

## What the AI can do

| Tool | Purpose |
| --- | --- |
| `ping`, `get_project_info` | connection check, project/scene metadata |
| `get_scene_tree` | full node tree of the open scene |
| `list_files`, `search_project`, `read_file` | explore the project |
| `write_file`, `delete_file` | create/edit scripts, scenes, resources |
| `create_node`, `delete_node`, `get_property`, `set_property` | build scenes node-by-node |
| `save_scene` | persist the open scene |
| `play_current_scene`, `play_main_scene`, `stop_playing`, `is_playing` | run the game in the editor |
| `run_headless` | run the project headless and capture output — the AI uses this to verify its code |

The agent loop: the extension sends your task + a protocol prompt; the AI replies with exactly one ` ```godot ` JSON command; the extension executes it through the bridge and posts the result back; repeat until the AI sends a `done` block. Max 40 steps by default, with automatic "nudge" retries if the AI replies without a command.

## Safety notes

- The AI can **write and delete files inside your Godot project**. Use version control (`git init` in your project) before long agent runs.
- `run_headless` blocks the editor while it runs; the AI is instructed to keep runs short (`--quit-after`).
- The bridge and the Godot server bind to `127.0.0.1` only and are never exposed to the network. The extension only talks to `http://127.0.0.1:8766`.
- The browser extension itself never touches your Godot files — only the bridge does, and only from localhost.

## Troubleshooting

- **Red dot / "bridge not reachable"** — `./install/start.sh` is not running, or the port changed. Run it in a terminal and keep it open.
- **Yellow dot / "plugin not enabled"** — enable the plugin in Project Settings, or the Godot editor was opened before the port was free.
- **The panel never appears** — check `chrome://extensions` → GodotScript → service worker console for errors, and confirm the URL is `https://chat.mistral.ai/*` or `https://chat.deepseek.com/*`.
- **The AI replies but nothing happens** — chat UIs change frequently. Edit the CSS selectors at the top of `extension/content/adapters/<site>.js` (`ASSISTANT_SELECTORS`, and the input lookup in `findInput`) to match the current DOM, then reload the extension.
- **Port already in use** — run `./install/start.sh 8767` and change the port in `extension/background.js`.

## Roadmap

- Screenshot capture of the editor viewport (vision feedback)
- More providers (ChatGPT, GLM, Kimi, ...) — add an adapter in `extension/content/adapters/`
- Scene diffing / undo integration
- Windows/macOS support for the bridge (the code is portable; `start.bat` / `start.command` wrappers needed)

## License

MIT — see [LICENSE](LICENSE).
