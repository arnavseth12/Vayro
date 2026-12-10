
'use strict';

// Planner data. Screens read and change it only through these functions.
const MAX_TOP = 3;

const weekStart = (d = new Date()) =>
  addDays(d, -((d.getDay() + 6) % 7)); // Monday

const weekKey = d => dayKey(weekStart(d));

function weekData(key) {
  return state.weeks[key] || (
    state.weeks[key] = {
      priorities: ['', '', ''],
      reflection: '',
      resetDone: ''
    }
  );
}

// Reading a week shouldn't create or save anything.
const peekWeek = key =>
  state.weeks[key] || {
    priorities: ['', '', ''],
    reflection: '',
    resetDone: ''
  };

// One shape for planner tasks and dated to-dos written inside notes.
function taskItem(t) {
  return {
    id: t.id,
    get title() { return t.title; },
    date: t.date,
    done: t.done,
    doneAt: t.doneAt,
    top: t.top,
    time: t.time || '',
    goalId: t.goalId,
    task: t
  };
}

function noteItem(p, b) {
  return {
    id: b.id,
    title: b.text || 'To-do',
    date: b.due,
    done: !!b.done,
    doneAt: b.doneAt,
    top: !!b.top,
    time: b.time || '',
    block: b,
    page: p
  };
}

const allItems = () => [
  ...state.tasks.map(taskItem),
  ...dueItems().map(x => noteItem(x.page, x.block))
];

const source = i => i.task || i.block;

function changed(i) {
  if (i.page) i.page.updated = Date.now();
  save();
}

function addTask(title, date = '', top = false) {
  const t = {
    id: uid(),
    title: title.trim(),
    date,
    done: false,
    top: false,
    created: Date.now()
  };

  if (top && date && topCount(date) < MAX_TOP) {
    t.top = true;
  }

  state.tasks.push(t);
  save();
  return t;
}

const itemsOn = key => allItems().filter(i => i.date === key);

const topCount = (date, except) =>
  allItems().filter(
    i => i.date === date && i.top && i.id !== except
  ).length;

// Unfinished work from earlier days waits here until you decide.
const leftovers = () =>
  allItems()
    .filter(i => !i.done && i.date && i.date < dayKey())
    .sort((a, b) => a.date.localeCompare(b.date));

const anytime = () =>
  state.tasks
    .filter(t => !t.date && !t.done && !t.goalId)
    .map(taskItem);

function setDone(i, done) {
  const s = source(i);
  s.done = done;
  s.doneAt = done ? dayKey() : '';
  changed(i);
}

function toggleTop(i) {
  if (
    !i.top &&
    i.date &&
    topCount(i.date, i.id) >= MAX_TOP
  ) {
    return toast(`Keep it calm: ${MAX_TOP} top tasks a day. Unstar one first.`);
  }

  source(i).top = !source(i).top;
  changed(i);
  render();
}

// Moving to another day clears the star if that day already has three.
function setDate(i, date) {
  const s = source(i);

  if (s.top && date && topCount(date, i.id) >= MAX_TOP) {
    s.top = false;
  }

  if (i.task) s.date = date;
  else s.due = date;

  changed(i);
}

// "Drop" removes a planner task. A to-do written in a note stays there without its date.
function drop(i) {
  const before = i.task
    ? { ...i.task }
    : { due: i.block.due };

  let at = -1;

  if (i.task) {
    at = state.tasks.indexOf(i.task);
    state.tasks.splice(at, 1);
  } else {
    i.block.due = '';
  }

  changed(i);
  render();

  toast(
    i.task ? 'Task dropped' : 'Date removed. The to-do is still in your note.',
    () => {
      if (i.task) state.tasks.splice(at, 0, before);
      else i.block.due = before.due;

      changed(i);
      render();
    }
  );
}

function addCapture(text, kind = '') {
  state.inbox.unshift({
    id: uid(),
    text: text.trim(),
    kind,
    created: Date.now(),
    kept: false
  });

  save();
}

function removeCapture(c) {
  const at = state.inbox.indexOf(c);
  if (at >= 0) state.inbox.splice(at, 1);
  save();
}

const unsorted = () => state.inbox.filter(c => !c.kept);

// Events can include metadata from external integrations.
// Google Calendar event IDs are stored so we can support updates later.
function addEvent(title, date, time = '', end = '', extra = {}) {
  const event = {
    id: uid(),
    title: title.trim(),
    date,
    time,
    end,
    ...extra
  };

  state.events.push(event);
  save();
  return event;
}

// One-off events plus classes that meet that day.
function eventsOn(d) {
  const key = dayKey(d);

  return [
    ...state.events
      .filter(e => e.date === key)
      .map(e => ({
        title: e.title,
        time: e.time,
        end: e.end,
        event: e
      })),

    ...state.classes
      .filter(c => meetsOn(c, d))
      .map(c => ({
        title: c.name,
        time: c.start,
        end: c.end,
        color: c.color
      }))
  ].sort((a, b) =>
    (a.time || '').localeCompare(b.time || '')
  );
}

function addHabit(name, days = [0, 1, 2, 3, 4, 5, 6]) {
  state.habits.push({
    id: uid(),
    name: name.trim(),
    days,
    log: {},
    created: dayKey()
  });

  save();
}

const habitsOn = d =>
  state.habits.filter(h => h.days.includes(d.getDay()));

function toggleHabit(h, key = dayKey()) {
  if (h.log[key]) delete h.log[key];
  else h.log[key] = true;

  save();
}

// Scheduled days in a week, and how many were checked off. No streaks to break.
function habitWeek(h, start) {
  const days = [0, 1, 2, 3, 4, 5, 6]
    .map(i => addDays(start, i))
    .filter(d => h.days.includes(d.getDay()));

  return {
    planned: days.length,
    done: days.filter(d => h.log[dayKey(d)]).length
  };
}
