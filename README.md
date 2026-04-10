# Personal OS

![Node](https://img.shields.io/badge/node-%3E%3D20-brightgreen) ![TypeScript](https://img.shields.io/badge/TypeScript-5-blue) ![License](https://img.shields.io/badge/license-MIT-green)

A self-hosted, Telegram-controlled life management system that syncs **Notion** (structured data) with **Obsidian** (knowledge graph), runs on a **Raspberry Pi 5**, and is orchestrated via a **Telegram bot**.

## Architecture

```
Telegram → Grammy Bot → Notion SDK + Obsidian (fs) + Claude API
                      → node-cron scheduler (daily notes, reminders, sync)
```

See [docs/architecture.md](docs/architecture.md) for a full diagram.

## Prerequisites

- Node.js 20+
- A Telegram bot token ([BotFather](https://t.me/BotFather))
- A Notion integration + 6 databases (see [notion-setup/README.md](notion-setup/README.md))
- An Obsidian vault accessible on the server's filesystem
- An Anthropic API key ([console.anthropic.com](https://console.anthropic.com))

## Quick Start

```bash
git clone https://github.com/YOUR_USERNAME/personal-os
cd personal-os
cp .env.example .env
# Fill in .env with your credentials
npm install
npm run build
npm start
```

## Environment Variables

| Variable | Description |
|----------|-------------|
| `TELEGRAM_BOT_TOKEN` | Bot token from BotFather |
| `TELEGRAM_ALLOWED_IDS` | Comma-separated Telegram user IDs (whitelist) |
| `NOTION_API_KEY` | Notion integration secret |
| `NOTION_INBOX_DB_ID` | Notion Inbox database ID |
| `NOTION_TASKS_DB_ID` | Notion Tasks database ID |
| `NOTION_GOALS_DB_ID` | Notion Goals database ID |
| `NOTION_HABITS_DB_ID` | Notion Habits database ID |
| `NOTION_PROJECTS_DB_ID` | Notion Projects database ID |
| `NOTION_SPORT_DB_ID` | Notion Sport database ID |
| `OBSIDIAN_VAULT_PATH` | Absolute path to your Obsidian vault |
| `ANTHROPIC_API_KEY` | Anthropic API key |
| `NODE_ENV` | `production` or `development` |
| `LOG_LEVEL` | `error`, `warn`, `info`, or `debug` |
| `TIMEZONE` | IANA timezone (e.g. `Europe/London`) |

## Telegram Commands

| Command | Description |
|---------|-------------|
| `/start` | Welcome message |
| `/help` | Show all commands |
| `/capture [text]` | Quick capture to Notion Inbox |
| `/task` | Interactive task creation |
| `/note [title]` | Create an Obsidian note |
| `/goal` | Add or list goals |
| `/habit [name]` | Log a habit check-in |
| `/sport` | Log a workout session |
| `/status` | Open tasks + goals + habits summary |
| `/review` | Daily or weekly review |
| `/search [query]` | Search Notion + Obsidian |

See [docs/telegram-commands.md](docs/telegram-commands.md) for full interactive flow details.

## Notion Setup

See [notion-setup/README.md](notion-setup/README.md) for step-by-step instructions to create the required databases and connect the integration.

## Raspberry Pi Deployment

See [docs/raspberry-pi-setup.md](docs/raspberry-pi-setup.md), or run in one command:

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/YOUR_USERNAME/personal-os/main/scripts/setup.sh)
```

## Adding New Commands

1. Create `src/bot/commands/yourcommand.ts` — export `yourCommand(ctx)` and any reply/callback handlers
2. Import and register in `src/bot/commands/index.ts`
3. Add to the `/help` text in `src/bot/commands/help.ts`
4. If the command writes to Notion, add a module under `src/notion/modules/`

## Roadmap

- [ ] `/project` command — create and list projects
- [ ] Voice note capture (Telegram voice → transcription → Inbox)
- [ ] Habit streak tracking (auto-computed)
- [ ] Web dashboard (read-only status page)
- [ ] Webhook mode (instead of polling) for lower latency

## License

MIT
