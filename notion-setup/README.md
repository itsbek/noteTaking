# Notion Setup Guide

You need to create 6 databases in Notion and add their IDs to your `.env` file.

## Steps

### 1. Create a Notion Integration

1. Go to [https://www.notion.so/my-integrations](https://www.notion.so/my-integrations)
2. Click **New integration**
3. Give it a name (e.g. "Personal OS")
4. Copy the **Internal Integration Secret** → set as `NOTION_API_KEY` in `.env`

### 2. Create the Databases

Create each database listed below. After creating a database, copy its ID from the URL:

```
https://www.notion.so/Your-Database-Title-<DATABASE_ID>?v=...
```

The `DATABASE_ID` is the 32-character string before the `?`.

#### Databases to create

| Database | Env var              |
|----------|----------------------|
| Inbox    | `NOTION_INBOX_DB_ID` |
| Tasks    | `NOTION_TASKS_DB_ID` |
| Goals    | `NOTION_GOALS_DB_ID` |
| Habits   | `NOTION_HABITS_DB_ID` |
| Projects | `NOTION_PROJECTS_DB_ID` |
| Sport    | `NOTION_SPORT_DB_ID` |

For the exact schema of each database (properties and types), see [schema.md](./schema.md).

### 3. Connect the Integration to Each Database

For each database:
1. Open the database page in Notion
2. Click **...** (top right) → **Add connections**
3. Find and add your integration

### 4. Update `.env`

Fill in the 6 database IDs in your `.env` file.

## Notes

- The **Tasks** database has a `Project` relation pointing to **Projects**
- The **Projects** database has a `Goal` relation pointing to **Goals**
- Both relations must be set up manually in Notion after creating all databases
