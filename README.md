# Claude Agent Office

A Claude Code mod that shows the agents running in your session as pixel-art office workers.

- The main conversation has its own worker: it wakes up when you send a message and dozes off at its desk when the reply is done.
- The office has 12 desks in 4 columns and 3 rows; a new row is added when more agents work at once.
- Each agent walks in through the door, sits at its own desk and types at its computer.
- A speech bubble says what it is doing; a card under the desk shows its task, agent type, tokens, estimated cost (from `/cost`) and the file or command it is working on.
- When an agent finishes it falls asleep at its desk, head down, with a "zZz" now and then. A new agent takes an empty desk first, otherwise the desk of whoever has slept longest. Its card fades out two minutes after it finishes.
- A manager in a suit has a desk in front of the team. While anyone works he leaves it now and then to visit their desks and cheer them on, resting at his desk between rounds; when the office is idle he sits at his desk and says he is bored.
- A server rack beside the manager's desk shows background commands (`run_in_background` Bash): one machine each, blinking while it runs, then green, red or grey when it ends, fading after two minutes.
- A cozy, dim office: warm wood-panelled walls, a plank floor, brass wall sconces, a floor lamp, and a green desk lamp on each desk that lights up while someone works there.
- The light follows your computer's clock: bright by day, dimming through the evening, darkest at night with the lamps glowing, and a window shows the matching sky.
- Three themes, switched with the 🎨 button in the pane (hotkey `t`): Klasik (the cozy office), Cyberpunk (neon, a rainy city window, metal floor) and Western (saloon planks, wanted posters, oil lamps, a desert window) and Space Station (metal panels, a mission console, an oxygen tank, a porthole with the Earth turning).
- A robot vacuum makes its rounds of the floor.
- An orange tabby cat sleeps curled up on a cushion in the corner.
- Each worker's card shows its token speed, errors, tool calls (reads, edits, commands) and lines added and removed.
- A whiteboard on the wall shows how full the context window is, the prompt-cache hit rate, today's finished agents, working time and edited files, and the agent type of the month.
- The wall has a fish tank with swimming fish, a clock showing your computer's local time and a calendar showing today's date.
- The top right corner shows the mod's version and whether GitHub has a newer one.
- A Persian rug lies in the middle of the office, a water cooler stands by the wall, and each desk has a potted plant.
- The headline shows how many agents are working and the session's estimated total cost.

The pane opens when a session starts; `/ofis` opens it again. The −, + and Sığdır buttons (or `-`, `=` and `0`) zoom between 50% and 400%. The interface text is in Turkish.

## Install

At the prompt of a terminal session:

```
/plugin install ofis --marketplace nullRefErr/claude-agent-office
```

Answer `y` to add the marketplace, then pick a scope (user scope loads it in every session).

From a shell:

```
claude plugin install ofis --marketplace nullRefErr/claude-agent-office
```

In the desktop app: click + next to the prompt box, then Plugins, Add marketplace with `nullRefErr/claude-agent-office`, then Add plugin.

## What it reads, runs and sends

- It reads the start and end of each turn of the main conversation (with the first 40 characters of your message), Claude Code's own list of the session's agents (task, type, status, tokens and estimated cost), the tool each agent calls with that call's file name, command description or search text, and the session's estimated total cost.
- It also reads the session's own conversation history when it loads, to find background commands still running, and the notification each background command sends when it ends.
- It keeps the chosen theme in the plugin's own store, so every session shows the same one.
- It keeps today's and this month's tallies (finished agent ids, working time, edited file paths, finished jobs per agent type) in the plugin's own store on this machine, shared by your sessions.
- It keeps that list in the session's plugin state and draws it in a pane. It runs no commands and opens no files.
- Once per session start and then every 6 hours it reads this repository's `.claude-plugin/plugin.json` from raw.githubusercontent.com to compare versions. That is a plain GET request; it sends nothing about you or your session.

## Notes

- Costs are Claude Code's own estimates, not your bill.
- Agents started by workflows and teammates in their own panes are not shown.

## Credits

Pixel art from [Pixel Agents](https://github.com/pixel-agents-hq/pixel-agents) (MIT), whose characters are based on [JIK-A-4's Metro City](https://jik-a-4.itch.io/metrocity-free-topdown-character-pack) (CC0). See `NOTICE`.

## License

MIT, see `LICENSE`.
