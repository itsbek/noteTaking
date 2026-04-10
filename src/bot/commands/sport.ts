import { InlineKeyboard } from 'grammy';
import type { Context } from 'grammy';
import { logSportSession, type SportType } from '../../notion/modules/sport';
import { escapeHtml, formatDuration } from '../../utils/formatter';
import { logger } from '../../utils/logger';

type SportStep = 'type' | 'duration' | 'distance' | 'notes';

interface SportSession {
  step: SportStep;
  type?: SportType;
  durationMin?: number;
  distanceKm?: number;
}

const sportSessions = new Map<number, SportSession>();

const SPORT_TYPE_KEYBOARD = new InlineKeyboard()
  .text('🏃 Run', 'sport_type_Run').text('🏋️ Gym', 'sport_type_Gym').row()
  .text('🚴 Cycling', 'sport_type_Cycling').text('🏊 Swimming', 'sport_type_Swimming').row()
  .text('⚽ Football', 'sport_type_Football').text('🎽 Other', 'sport_type_Other');

/**
 * /sport — starts the interactive sport session logging flow.
 */
export async function sportCommand(ctx: Context): Promise<void> {
  const userId = ctx.from?.id;
  if (!userId) return;

  sportSessions.set(userId, { step: 'type' });
  await ctx.reply('💪 What activity did you do?', { reply_markup: SPORT_TYPE_KEYBOARD });
}

/**
 * Handles text messages for users in the sport logging flow.
 */
export async function handleSportReply(ctx: Context): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId) return false;

  const session = sportSessions.get(userId);
  if (!session) return false;

  const text = ctx.message?.text?.trim() ?? '';

  if (session.step === 'duration') {
    const mins = parseInt(text, 10);
    if (isNaN(mins) || mins <= 0) {
      await ctx.reply('⚠️ Please enter the duration as a number (e.g. "45").');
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
      if (!isNaN(km) && km > 0) session.distanceKm = km;
    }
    session.step = 'notes';
    await ctx.reply('📝 Any notes? (or type "skip")');
    return true;
  }

  if (session.step === 'notes') {
    const notes = text.toLowerCase() === 'skip' ? undefined : text;
    await finishSportLog(ctx, session, notes);
    sportSessions.delete(userId);
    return true;
  }

  return false;
}

/**
 * Handles inline keyboard callbacks for sport type selection.
 */
export async function handleSportCallback(ctx: Context): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId) return false;

  const data = ctx.callbackQuery?.data;
  if (!data?.startsWith('sport_type_')) return false;

  const session = sportSessions.get(userId);
  if (!session || session.step !== 'type') return false;

  session.type = data.replace('sport_type_', '') as SportType;
  session.step = 'duration';
  await ctx.answerCallbackQuery();
  await ctx.reply('⏱ How many minutes did you train?');
  return true;
}

async function finishSportLog(
  ctx: Context,
  session: SportSession,
  notes?: string
): Promise<void> {
  try {
    const activityLabel = session.type === 'Other' ? 'Workout' : (session.type ?? 'Workout');
    const distanceStr = session.distanceKm ? ` · ${session.distanceKm}km` : '';
    const activityTitle = `${activityLabel}${distanceStr}`;

    const logged = await logSportSession({
      activity: activityTitle,
      type: session.type ?? 'Other',
      durationMin: session.durationMin!,
      distanceKm: session.distanceKm,
      notes,
    });

    const distanceLine = logged.distanceKm ? `\n📏 Distance: <b>${logged.distanceKm} km</b>` : '';
    const notesLine = notes ? `\n📝 ${escapeHtml(notes)}` : '';

    await ctx.reply(
      `✅ Workout logged!\n\n🏅 <b>${escapeHtml(logged.activity)}</b>\n⏱ Duration: <b>${formatDuration(logged.durationMin)}</b>${distanceLine}${notesLine}`,
      { parse_mode: 'HTML' }
    );
  } catch (error) {
    logger.error('Failed to log sport session via bot', { error });
    await ctx.reply('❌ Failed to log workout. Please try again.');
  }
}
