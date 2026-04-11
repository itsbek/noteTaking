import { InlineKeyboard } from 'grammy';
import type { Context } from 'grammy';
import { writeSportSession } from '../../obsidian/modules/sport';
import { logSportSession, type SportType } from '../../notion/modules/sport';
import { sanitizeInput, escapeHtml, formatDuration } from '../../utils/formatter';
import { SessionStore } from '../../utils/session';
import { logger } from '../../utils/logger';

const VALID_SPORT_TYPES = new Set<SportType>(['Run', 'Gym', 'Cycling', 'Swimming', 'Football', 'Other']);

type SportStep = 'type' | 'duration' | 'distance' | 'notes';

interface SportSession {
  step: SportStep;
  type?: SportType;
  durationMin?: number;
  distanceKm?: number;
}

const sportSessions = new SessionStore<SportSession>();

const SPORT_TYPE_KEYBOARD = new InlineKeyboard()
  .text('🏃 Run', 'sport_type_Run').text('🏋️ Gym', 'sport_type_Gym').row()
  .text('🚴 Cycling', 'sport_type_Cycling').text('🏊 Swimming', 'sport_type_Swimming').row()
  .text('⚽ Football', 'sport_type_Football').text('🎽 Other', 'sport_type_Other').row()
  .text('✖ Cancel', 'sport_cancel');

export async function sportCommand(ctx: Context): Promise<void> {
  const userId = ctx.from?.id;
  if (!userId) return;
  sportSessions.set(userId, { step: 'type' });
  await ctx.reply('💪 What activity did you do?', { reply_markup: SPORT_TYPE_KEYBOARD });
}

export async function handleSportReply(ctx: Context): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId) return false;

  const session = sportSessions.get(userId);
  if (!session) return false;

  const text = ctx.message?.text?.trim() ?? '';

  if (session.step === 'duration') {
    const mins = parseInt(text, 10);
    if (isNaN(mins) || mins <= 0 || mins > 1440) {
      await ctx.reply('⚠️ Please enter a duration between 1 and 1440 minutes.');
      return true;
    }
    session.durationMin = mins;
    session.step = 'distance';
    await ctx.reply('📏 Distance in km? (or type "skip")');
    return true;
  }

  if (session.step === 'distance') {
    if (text.toLowerCase() !== 'skip' && text !== '') {
      const km = parseFloat(text);
      if (!isNaN(km) && km > 0 && km <= 500) session.distanceKm = km;
    }
    session.step = 'notes';
    await ctx.reply('📝 Any notes? (or type "skip")');
    return true;
  }

  if (session.step === 'notes') {
    const notes = text.toLowerCase() === 'skip' ? undefined : sanitizeInput(text);
    await finishSportLog(ctx, session, notes);
    sportSessions.delete(userId);
    return true;
  }

  return false;
}

export async function handleSportCallback(ctx: Context): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId) return false;

  const data = ctx.callbackQuery?.data;
  if (!data) return false;

  if (data === 'sport_cancel') {
    sportSessions.delete(userId);
    await ctx.answerCallbackQuery();
    await ctx.reply('Workout logging cancelled.');
    return true;
  }

  if (!data.startsWith('sport_type_')) return false;

  const session = sportSessions.get(userId);
  if (!session || session.step !== 'type') return false;

  const type = data.replace('sport_type_', '') as SportType;
  if (!VALID_SPORT_TYPES.has(type)) {
    await ctx.answerCallbackQuery('Invalid selection');
    return true;
  }
  session.type = type;
  session.step = 'duration';
  await ctx.answerCallbackQuery();
  await ctx.reply('⏱ How many minutes did you train?');
  return true;
}

async function finishSportLog(ctx: Context, session: SportSession, notes?: string): Promise<void> {
  const activityLabel = session.type === 'Other' ? 'Workout' : (session.type ?? 'Workout');
  const distanceStr = session.distanceKm ? ` · ${session.distanceKm}km` : '';
  const input = {
    activity: `${activityLabel}${distanceStr}`,
    type: session.type ?? ('Other' as SportType),
    durationMin: session.durationMin!,
    distanceKm: session.distanceKm,
    notes,
  };

  try {
    // Primary — Notion (always reachable)
    const sportEntry = await logSportSession(input);

    // Secondary — Obsidian (best-effort; embeds notion_id to prevent double-sync)
    writeSportSession({ ...input, notionId: sportEntry.id }).catch((err) =>
      logger.warn('Obsidian sport write failed (data safe in Notion)', { err })
    );

    const distanceLine = input.distanceKm ? `\n📏 Distance: <b>${input.distanceKm} km</b>` : '';
    const notesLine = notes ? `\n📝 ${escapeHtml(notes)}` : '';
    await ctx.reply(
      `✅ Workout logged!\n\n🏅 <b>${escapeHtml(input.activity)}</b>\n⏱ Duration: <b>${formatDuration(input.durationMin)}</b>${distanceLine}${notesLine}`,
      { parse_mode: 'HTML' }
    );
  } catch (error) {
    logger.error('Failed to log sport session', { error });
    await ctx.reply('❌ Failed to log workout. Please try again.');
  }
}
