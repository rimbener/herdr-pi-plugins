# herdr-pi-widget

`/widget` makes small panels beside Main in the Herdr app. Code gathers the data. A small model judges it. You click or press a key. Nothing is applied on its own.

## Requirements

- Pi 1.4 or newer, running in a pane of the Herdr desktop app. `herdr-app` and `hc` must be on PATH.
- macOS. This is the only system checked.
- Outside Herdr, `/widget --help` and the widget list still work. `open` and `close` print a plain error.

## Install

```sh
pi install /path/to/herdr-pi-plugins/herdr-pi-widget
```

Run `/reload` in Pi, or start Pi again. At start the extension links its panel mod into `~/.config/herdr-app/mods/widget`.

## Use

| Command | What happens |
|---|---|
| `/widget` | List saved widgets |
| `/widget new <name> <text>` | Create a widget. Asks for what the text leaves out, each time with a suggestion |
| `/widget sample <name>` | Gather live data and save it as `widgets/<name>/sample.json` |
| `/widget open <name> [--sample]` | Show the panel beside Main and keep it there |
| `/widget refresh <name> [--sample]` | Gather and judge once, now |
| `/widget close <name>` | Remove the panel |
| `/widget --help` | Full guide |

Type a space after `/widget` for the subcommand menu. Widgets save in `widgets/<name>/` of the folder where Pi runs:

- `widget.json`: source, model, thinking level, actions, refresh time
- `instructions.md`: what the model judges. Edit it freely
- `sample.json`: saved data for repeatable checks
- `state.json`: last judged result

## Design

- **Panel:** a Herdr mod (native UI kit), opened with `pane.split {mod, props}`. It is a real pane, saved with the tab.
- **Data:** a shell command, a script, or an MCP call (`mcp: <cmd args> | <tool> | <json args>`). The model fetches nothing.
- **Judge:** `pi -p` with no tools, no extensions and no session. Default model is small and fast, thinking `off`.
- **No turn on Main:** `/widget` is an extension command. It runs code and sends no message to the model. Only your click on "Send to Main" types into Main.
- **Colors:** each item tag gets a color from the Herdr theme: `waiting`/`blocked` red, `working` amber, `done` blue, `ok`/`good`/`low` green, `risky`/`error`/`high` red, `medium`/`warn` yellow, `idle` grey. Override per widget in `widget.json`: `"colors": {"mytag": "ansi5"}` (a theme color name or `#rrggbb`).
- **Keys:** ↑/↓ select, `m`/Enter send to Main, `w` write the proposed file, `o` open, `r` refresh. They show under the list.

## Tuning a widget

Optional keys in `widget.json`:

- `"order": ["waiting","doing","done"]`: sort by tag. Items with other tags are dropped.
- `"max_per_tag": {"done": 5}`: keep at most N items per tag.
- `"clear": true`: add a "Clear all (x)" button. It empties the list and hides those items for 24 h (saved in `cleared.json`; delete that file to undo).
- `"max_age_hours": {"done": 12}`: drop items that kept the same tag for longer than N hours.

The model is skipped when the gathered data did not change since the last refresh (the gather output is hashed). If a refresh fails, the last good list stays and the error shows above it. Gather scripts also get `WIDGET_STATE`, the path of `state.json`, to read the previous items.
