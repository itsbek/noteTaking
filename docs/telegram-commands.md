# Telegram Command Reference

| Command | Arguments | Description |
|---------|-----------|-------------|
| `/start` | — | Welcome message |
| `/help` | — | Show all commands |
| `/capture` | `[text]` | Quick capture to Notion Inbox |
| `/task` | — | Interactive task creation |
| `/note` | `[title]` | Create an Obsidian note |
| `/goal` | — | Add or list goals |
| `/habit` | `[name]` | Log a habit check-in |
| `/sport` | — | Log a workout session |
| `/status` | — | Open tasks + goals + habits summary |
| `/review` | — | Daily or weekly review |
| `/search` | `[query]` | Search Notion + Obsidian |

## Interactive Flows

### /capture
- With text: captures immediately → `✅ Captured: "..."`
- Without text: bot asks "What do you want to capture?" and waits for reply

### /task (4-step flow)
1. What's the task?
2. Area (inline keyboard: Work / Study / Personal / Health / Finance)
3. Priority (inline keyboard: P1–P4)
4. Due date (natural language or "skip")

### /goal
- Inline keyboard: **Add goal** | **List goals**
- Add flow: text → area → timeframe

### /habit
- With name: logs immediately
- Without name: shows recent habits as inline keyboard

### /sport (4-step flow)
1. Activity type (inline keyboard)
2. Duration in minutes
3. Distance in km (or "skip")
4. Notes (or "skip")

### /review
- Inline keyboard: **Daily review** | **Weekly review**
- Daily: creates Obsidian daily note + walks through 4 reflection questions
- Weekly: fetches Notion stats, generates AI summary via Claude, saves to Obsidian
