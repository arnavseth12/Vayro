'use strict';

/* Pure time rules for the Blumi desktop app: when to plan the morning and
   when to send a next-step note. No Electron imports, so plain Node can
   check the rules. */

const pad = (value) => String(value).padStart(2, '0');

function dateKey(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function minutesOf(clock) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(clock || ''));
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function minutesNow(now = new Date()) {
  return now.getHours() * 60 + now.getMinutes();
}

/* True when today's morning plan is due and has not run yet. */
function shouldRunMorning(settings, now = new Date()) {
  if (!settings || !settings.morningPlan) return false;
  const due = minutesOf(settings.morningTime);
  if (due == null) return false;
  if (minutesNow(now) < due) return false;
  return settings.lastMorningDate !== dateKey(now);
}

function sortedBlocks(plan) {
  if (!plan || !Array.isArray(plan.blocks)) return [];
  return plan.blocks
    .filter((block) => block && typeof block.title === 'string' && block.title.trim())
    .slice()
    .sort((a, b) => String(a.start || '').localeCompare(String(b.start || '')));
}

/* The block in progress, or the next timed block today. */
function nextBlock(plan, now = new Date()) {
  const blocks = sortedBlocks(plan);
  const currentMin = minutesNow(now);
  const timed = blocks.filter((block) => minutesOf(block.start) != null);

  for (const block of timed) {
    const start = minutesOf(block.start);
    const end = minutesOf(block.end);
    if (start <= currentMin && (end == null || currentMin < end)) {
      return { block, current: true };
    }
  }
  for (const block of timed) {
    if (minutesOf(block.start) >= currentMin) return { block, current: false };
  }
  return null;
}

/* One note before each timed block starts, at most once per block per day. */
function dueReminder(plan, settings, now = new Date(), sent) {
  if (!settings || !settings.nextReminders) return null;
  if (!plan || plan.sample || !plan.signedIn) return null;
  if (plan.date !== dateKey(now)) return null;

  const before = Math.min(60, Math.max(1, Number(settings.remindBefore) || 10));
  const currentMin = minutesNow(now);
  const seen = sent || new Set();

  for (const block of sortedBlocks(plan)) {
    const start = minutesOf(block.start);
    if (start == null) continue;
    if (start < currentMin) continue;
    if (start - currentMin > before) break;
    const key = `${plan.date}|${block.start}|${block.title}`;
    if (seen.has(key)) continue;
    const body = block.why ? `${block.title} — ${block.why}` : block.title;
    return { key, title: `Up next at ${block.start}`, body: body.slice(0, 200) };
  }
  return null;
}

module.exports = { dateKey, minutesOf, minutesNow, shouldRunMorning, nextBlock, dueReminder, sortedBlocks };
