# pi-codex-fast

<img width="679" height="485" alt="A pi session with Fast mode enabled" src="https://github.com/user-attachments/assets/0d0bdd79-01a4-45ea-a978-da2869e31924" />

This [pi](https://github.com/earendil-works/pi/tree/main/packages/coding-agent) extension adds Fast and Ultrafast service tiers to supported OpenAI requests.

## Pi Roam

1. In Pi Roam, open **Plugins → Add plugin**.
2. Paste `npm:@calesennett/pi-roam-codex-fast` into **Source** and select **Look up**.
3. Confirm the preview shows **Codex Fast**, then select **Install**.

Choose **Off**, **Fast**, or **Ultrafast** in the composer, or set defaults and provider overrides in **Settings → Speed mode**.

In three paired trials with `gpt-6.3-astra` subagents (Low reasoning), Fast cut median wall time for the LRU cache task from 15.77s to 10.91s (**1.45× speedup**).

## Usage

Requires pi 0.79.7 or later.

Inside pi:

- `/codex-fast` toggles Fast mode for the current session.
- `/codex-ultrafast` toggles Ultrafast mode for the current session.

Choosing the other mode switches to it. Choosing the same mode again turns it off.
The footer shows the selected mode, even on an unsupported model; it shows nothing when off.
After a toggle, pi tells you whether the mode is active for the current model.

From CLI:

- `pi --fast`
- `pi --ultrafast`
- `pi --no-fast` disables Fast and Ultrafast modes.

CLI flags override the saved mode at launch without changing it. They do not apply again when you switch or reload sessions.
If you pass more than one flag, `--no-fast` wins, then `--ultrafast`, then `--fast`.

## Persistence

Toggles save the mode in the session, not in the settings files. Each session can use a different mode, and resuming it restores that mode. Toggling a mode off also saves `off` for that session. If a saved session mode is invalid, restoring it reports an error and leaves speed mode off rather than applying a settings default.

Without a session override, the extension looks for a default in these pi settings files, in order:

1. Trusted project: `<cwd>/.pi/settings.json`
2. Global: `$PI_CODING_AGENT_DIR/settings.json` (or `~/.pi/agent/settings.json`)

Use the key `pi-codex-fast.mode`. The allowed values are `off`, `fast`, and `ultrafast`. If `mode` is missing or invalid, the old `enabled` key still works (`true` means Fast; `false` means off). Missing files are skipped silently. If a settings file cannot be read or contains malformed JSON, the extension reports the file path and leaves speed mode off. It does not try a lower-priority default. If neither file sets a mode, speed mode is off.

## Behavior

Fast mode sets `service_tier: "priority"` for these models:

- `openai/gpt-5.4`
- `openai/gpt-5.5`
- `openai/gpt-5.6-sol`
- `openai/gpt-5.6-terra`
- `openai/gpt-5.6-luna`
- `openai/gpt-6-astra`
- `openai/gpt-6-sol`
- `openai/gpt-6-luna`
- `openai/gpt-6.1-sol`
- `openai/gpt-6.1-terra`
- `openai/gpt-6.2-sol`
- `openai/gpt-6.2-astra`
- `openai/gpt-6.3-astra`

For each model in this list, you can also use the `openai-codex/` prefix.
This prefix identifies the legacy provider.
Fast mode sets `service_tier: "priority"` with either prefix.

Ultrafast mode sets `service_tier: "ultrafast"` for these models:

- `openai/gpt-5.6-sol`
- `openai/gpt-6-astra`
- `openai-codex/gpt-6-astra`
- `openai/gpt-6.1-sol`
- `openai-codex/gpt-6.1-sol`
- `openai/gpt-6.2-sol`
- `openai-codex/gpt-6.2-sol`
- `openai/gpt-6.2-astra`
- `openai-codex/gpt-6.2-astra`

Before you use Ultrafast mode, check the [Codex access requirements](https://learn.chatgpt.com/docs/agent-configuration/speed) or the [API access requirements](https://developers.openai.com/api/docs/guides/ultrafast-mode).

The extension does not change other requests.

## Example benchmark

The optional benchmark in `evals/` runs the same prompt with and without Fast mode, alternating which goes first. It reports time to first text (TTFB), turn time, total wall time, and output size. It saves per-run details in `evals/results/`. The speedups below are ratios of median times across three paired trials per model.

| Model | TTFB speedup | Turn speedup | Wall speedup |
| --- | ---: | ---: | ---: |
| `gpt-5.6-sol` | 1.52x | 1.58x | 1.57x |
| `gpt-5.6-terra` | 1.05x | 1.34x | 1.33x |
| `gpt-5.6-luna` | 1.30x | 2.31x | 2.25x |
| `gpt-6-astra` | 2.24x | 2.59x | 2.55x |
| `gpt-6-sol` | 1.25x | 1.07x | 1.06x |
| `gpt-6-luna` | 1.02x | 2.02x | 1.98x |
| `gpt-6.1-sol` | 2.74x | 1.92x | 1.89x |
| `gpt-6.1-terra` | 1.25x | 1.32x | 1.30x |
| `gpt-6.2-sol` | 1.12x | 1.46x | 1.45x |
| `gpt-6.2-astra` | 1.36x | 1.45x | 1.44x |
| `gpt-6.3-astra` | 1.43x | 1.40x | 1.39x |
