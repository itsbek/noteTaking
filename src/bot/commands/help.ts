import type { CommandContext, Context } from 'grammy';

const HELP_TEXT = `<b>Personal OS — Command Reference</b>

<b>📥 Capture &amp; Tasks</b>
/capture — Quick capture to Notion inbox
/task — Create a task (interactive)
/status — Open tasks + goals summary

<b>🎯 Goals &amp; Habits</b>
/goal — Add or list goals
/habit — Log a habit check-in
/sport — Log a workout session

<b>📝 Notes &amp; Review</b>
/note — Create an Obsidian note
/review — Daily or weekly review
/search — Search Notion + Obsidian

<b>ℹ️ System</b>
/help — Show this help message
/start — Welcome message

<i>Tip: most commands work interactively — just send the command and follow the prompts.</i>`;

/**
 * /help — displays the full command reference with Telegram HTML formatting.
 */
export async function helpCommand(ctx: CommandContext<Context>): Promise<void> {
  await ctx.reply(HELP_TEXT, { parse_mode: 'HTML' });
}
