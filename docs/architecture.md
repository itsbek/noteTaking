# System Architecture

## Overview

Personal OS is a Node.js/TypeScript application running on a Raspberry Pi 5. It exposes a Telegram bot as its sole user interface and integrates two data stores: Notion (structured data) and Obsidian (markdown knowledge graph).

```
Telegram App
     │
     ▼
 Grammy Bot (grammy)
     │
     ├─ Middleware: auth (whitelist) → logger
     │
     ├─ Commands: /capture /task /note /goal /habit /sport /status /review /search /help
     │
     ├─ Notion SDK ────────────────────► Notion Databases
     │   ├── Inbox
     │   ├── Tasks
     │   ├── Goals
     │   ├── Habits
     │   ├── Projects
     │   └── Sport
     │
     ├─ File System (fs) ─────────────► Obsidian Vault (Syncthing-synced)
     │   ├── Daily Notes/
     │   ├── Weekly Reviews/
     │   ├── Notes/
     │   └── Logs/
     │
     ├─ Anthropic SDK ─────────────────► Claude API
     │   └── Summarise week / morning briefing / priorities
     │
     └─ node-cron Scheduler
         ├── 06:00 — Create daily note
         ├── 08:00 — Morning briefing via Telegram
         ├── 21:00 — Evening reflection reminder
         ├── Sun 19:00 — Weekly review prompt
         └── Every 6h — Sync Notion → Obsidian
```

## Key Design Decisions

- **No database** — Notion is the source of truth for structured data; Obsidian for freeform notes
- **Stateless between restarts** — in-memory session state (multi-step bot flows) is reset on restart; this is acceptable for short-lived interactive flows
- **Rate limiting** — 30 Notion API calls/minute enforced in-memory in `notion/client.ts`
- **Auth** — every update passes through `authMiddleware` before any command logic runs
- **pm2** — manages the process, auto-restarts on crash, persists across reboots
