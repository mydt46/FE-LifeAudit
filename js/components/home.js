/* =========================================================
   Life Audit — Home Dashboard Component (index.html)
   ========================================================= */

import {
  DEFAULT_HOME_NOTES,
  DEFAULT_PROFILE,
  HOME_NOTE_THEMES,
  HOME_PRIORITY_PLACEHOLDERS,
  REMINDER_LABELS,
  STORAGE_KEYS,
  SVG_ICONS,
  TIMING_MS,
  TRACKING_TASK_COLORS,
  WEEKDAYS_LONG_VI,
  WEEK_SHORT_MON_FIRST,
} from "../config/constants.js";
import * as api from "../services/api.js";
import {
  addDaysToKey,
  byId,
  createKeyedDebouncer,
  dateKeyOf,
  escapeHtml,
  formatDateVN,
  formatDbTimeToHHMM,
  formatScheduleRange,
  generateTempId,
  getEndOfTodayIso,
  getTodayKey,
  getTodayMidnight,
  isIsoDateString,
  normalizeReminderType,
  pad2,
  parseDateKeyToDate,
  qs,
  readStorageJson,
  showToast,
  sortScheduleList,
  toDbTime,
  toLocalDateKeyFromTimestamp,
} from "../utils/helpers.js";
import { bindModals, closeModal, openModal } from "./modal.js";

// ---------------------------------------------------------
// Pure Data Factories & Mappers (Separation of Concerns)
// ---------------------------------------------------------
function loadLocalProfileInfo() {
  const settings = readStorageJson(STORAGE_KEYS.SETTINGS, {}) || {};
  const account = readStorageJson(STORAGE_KEYS.ACCOUNT, {}) || {};
  return {
    displayName: account.displayName || settings.displayName || DEFAULT_PROFILE.displayName,
    bio: account.bio || DEFAULT_PROFILE.bio,
  };
}

function createEmptyTagNotes() {
  return DEFAULT_HOME_NOTES.map((n) => ({
    noteId: null,
    tag: n.tag,
    title: "",
    body: "",
  }));
}

function createEmptyDailyTodos() {
  return {
    priorities: [0, 1, 2].map(() => ({ todoId: null, text: "", done: false })),
    todos: [],
  };
}

function mapDefaultSchedules(rows) {
  return rows.map((row) => ({
    templateScheduleId: row.schedule_id,
    startTime: formatDbTimeToHHMM(row.start_time),
    endTime: formatDbTimeToHHMM(row.end_time),
    plan: row.plan || "",
    sub: row.sub_plan || "",
    isDone: Boolean(row.is_done),
    label: row.label || null,
  }));
}

function cloneDefaultSchedules(defaultSchedules) {
  return sortScheduleList(
    defaultSchedules.map((row, idx) => ({
      id: `tpl-${row.templateScheduleId ?? idx}`,
      scheduleId: null,
      templateScheduleId: row.templateScheduleId ?? null,
      defaultEntry: row,
      dailyId: null,
      isTemplate: true,
      startTime: row.startTime,
      endTime: row.endTime,
      plan: row.plan,
      sub: row.sub,
      isDone: Boolean(row.isDone),
      label: row.label || null,
    }))
  );
}

function mapDailiesToDateMap(rows) {
  const map = {};
  rows.forEach((row) => {
    if (!row.daily_date) return;
    const key = String(row.daily_date).slice(0, 10);
    if (!map[key]) map[key] = row;
  });
  return map;
}

function mapDueReminders(rows) {
  return rows.map((row) => ({
    id: String(row.reminder_id),
    reminderId: row.reminder_id,
    title: row.title || "",
    date: toLocalDateKeyFromTimestamp(row.reminder_date),
    label: normalizeReminderType(row.type),
    read: Boolean(row.is_read),
  }));
}

function parseTrackingTaskData(rawTaskData) {
  const defaultHex = TRACKING_TASK_COLORS[0].hex;
  if (!rawTaskData) return { checkin_days: [], hex: defaultHex };

  let data = rawTaskData;
  if (typeof rawTaskData === "string") {
    try {
      data = JSON.parse(rawTaskData);
    } catch (_) {
      return { checkin_days: [], hex: defaultHex };
    }
  }

  const checkinDays = Array.isArray(data.checkin_days)
    ? data.checkin_days.map(Number).filter((d) => Number.isInteger(d) && d >= 1 && d <= 31)
    : [];
  const hex = typeof data.hex === "string" && data.hex.trim() ? data.hex.trim() : defaultHex;
  return { checkin_days: checkinDays, hex };
}

function mapPendingTrackingTasks(rows) {
  return rows.map((row) => {
    const parsed = parseTrackingTaskData(row.task_data);
    const trackingMeta = Array.isArray(row.trackings) ? row.trackings[0] : row.trackings;
    return {
      id: String(row.task_id),
      taskId: row.task_id,
      trackingId: row.tracking_id,
      title: row.title || "",
      color: parsed.hex,
      taskData: parsed,
      trackingYear: trackingMeta?.year ?? null,
      trackingMonth: trackingMeta?.month ?? null,
    };
  });
}

function mapDbNotesToFiveSlots(noteRows) {
  const slots = createEmptyTagNotes();
  const assigned = new Set();
  const unmatched = [];

  noteRows.forEach((row) => {
    const rowTag = String(row.tag || "").trim().toLowerCase();
    const idx = slots.findIndex((s, i) => !assigned.has(i) && s.tag.toLowerCase() === rowTag);
    if (idx !== -1) {
      assigned.add(idx);
      slots[idx] = {
        noteId: row.note_id,
        tag: row.tag || slots[idx].tag,
        title: row.title || "",
        body: row.content || "",
      };
    } else {
      unmatched.push(row);
    }
  });

  unmatched.forEach((row) => {
    const freeIdx = slots.findIndex((_, i) => !assigned.has(i));
    if (freeIdx !== -1) {
      assigned.add(freeIdx);
      slots[freeIdx] = {
        noteId: row.note_id,
        tag: row.tag || slots[freeIdx].tag,
        title: row.title || "",
        body: row.content || "",
      };
    }
  });

  return slots;
}

function mapDbSchedules(scheduleRows) {
  return sortScheduleList(
    scheduleRows.map((row) => ({
      id: String(row.schedule_id),
      scheduleId: row.schedule_id,
      dailyId: row.daily_id,
      monthlyId: null,
      isTemplate: false,
      isMonthlyPlanner: false,
      startTime: formatDbTimeToHHMM(row.start_time),
      endTime: formatDbTimeToHHMM(row.end_time),
      plan: row.plan || "",
      sub: row.sub_plan || "",
      isDone: Boolean(row.is_done),
      label: row.label || null,
    }))
  );
}

function mapMonthlyPlannerSchedules(scheduleRows) {
  return sortScheduleList(
    scheduleRows.map((row) => ({
      id: `mp-${row.schedule_id}`,
      scheduleId: row.schedule_id,
      dailyId: null,
      monthlyId: row.monthly_id,
      isTemplate: false,
      isMonthlyPlanner: true,
      startTime: formatDbTimeToHHMM(row.start_time),
      endTime: formatDbTimeToHHMM(row.end_time),
      plan: row.plan || "",
      sub: row.sub_plan || "",
      isDone: Boolean(row.is_done),
      label: row.label || null,
    }))
  );
}

function mapDbTodos(todoRows) {
  const nextDaily = createEmptyDailyTodos();
  todoRows.forEach((row) => {
    if (row.is_top3) {
      let idx =
        row.rank_top3 != null && row.rank_top3 >= 1 && row.rank_top3 <= 3
          ? row.rank_top3 - 1
          : nextDaily.priorities.findIndex((p) => !p.text);
      if (idx < 0 || idx > 2) idx = 0;
      nextDaily.priorities[idx] = {
        todoId: row.todo_id,
        text: row.title || "",
        done: Boolean(row.is_done),
      };
    } else if (!row.is_goal) {
      nextDaily.todos.push({
        id: String(row.todo_id),
        todoId: row.todo_id,
        text: row.title || "",
        done: Boolean(row.is_done),
      });
    }
  });
  return nextDaily;
}

function getCurrentWeekDates() {
  const todayMidnight = getTodayMidnight();
  const jsDay = todayMidnight.getDay();
  const mondayOffset = jsDay === 0 ? -6 : 1 - jsDay;
  const monday = new Date(todayMidnight);
  monday.setDate(todayMidnight.getDate() + mondayOffset);

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return {
      label: WEEK_SHORT_MON_FIRST[i],
      date: d,
      key: dateKeyOf(d),
      isToday: d.getTime() === todayMidnight.getTime(),
      isFuture: d.getTime() > todayMidnight.getTime(),
    };
  });

  return { todayMidnight, todayKey: dateKeyOf(todayMidnight), days };
}

function computeStreak(dailyByDate, todayMidnight) {
  let streak = 0;
  const cursor = new Date(todayMidnight);
  if (!dailyByDate[dateKeyOf(cursor)]) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (dailyByDate[dateKeyOf(cursor)]) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function buildCheckinTodoPayloads(dailyId, daily) {
  const payloads = [];
  daily.priorities.forEach((p, idx) => {
    const title = (p.text || "").trim();
    if (!title) return;
    payloads.push({
      daily_id: dailyId,
      monthly_id: null,
      title,
      is_done: Boolean(p.done),
      is_top3: true,
      rank_top3: idx + 1,
      is_goal: false,
    });
  });

  daily.todos.forEach((t) => {
    const title = (t.text || "").trim();
    if (!title) return;
    payloads.push({
      daily_id: dailyId,
      monthly_id: null,
      title,
      is_done: Boolean(t.done),
      is_top3: false,
      rank_top3: null,
      is_goal: false,
    });
  });
  return payloads;
}

function buildCheckinNotePayloads(dailyId, notes) {
  return notes
    .filter((n) => (n.title || "").trim() || (n.body || "").trim())
    .map((n) => ({
      daily_id: dailyId,
      monthly_id: null,
      tag: n.tag || null,
      title: (n.title || "").trim() || null,
      content: (n.body || "").trim() || null,
    }));
}

// ---------------------------------------------------------
// DOM Cache
// ---------------------------------------------------------
function collectHomeDom() {
  return {
    heroGreeting: byId("heroGreeting"),
    heroMotto: byId("heroMotto"),
    miniDateCardBtn: byId("miniDateCardBtn"),
    heroDateMonth: byId("heroDateMonth"),
    heroDateDay: byId("heroDateDay"),
    heroDateWeekday: byId("heroDateWeekday"),
    streakDaysCount: byId("streakDaysCount"),
    weekDaysRow: byId("weekDaysRow"),
    weekCheckinCount: byId("weekCheckinCount"),
    checkinTodayBtn: byId("checkinTodayBtn"),
    checkinBtnLabel: byId("checkinBtnLabel"),
    checkinChoiceModal: byId("checkinChoiceModal"),
    checkinChoiceSubtitle: byId("checkinChoiceSubtitle"),
    checkinChoiceChecklistBtn: byId("checkinChoiceChecklistBtn"),
    checkinChoiceDefaultBtn: byId("checkinChoiceDefaultBtn"),
    homeCalendarSwitcher: byId("homeCalendarSwitcher"),
    prevDayBtn: byId("prevDayBtn"),
    nextDayBtn: byId("nextDayBtn"),
    calendarPickerBtn: byId("calendarPickerBtn"),
    calendarPickerLabel: byId("calendarPickerLabel"),
    goTodayBtn: byId("goTodayBtn"),
    homeCalendarPopover: byId("homeCalendarPopover"),
    calPopPrevMonth: byId("calPopPrevMonth"),
    calPopNextMonth: byId("calPopNextMonth"),
    calPopMonthTitle: byId("calPopMonthTitle"),
    calPopDaysGrid: byId("calPopDaysGrid"),
    calPopTodayBtn: byId("calPopTodayBtn"),
    homeReminderBanner: qs(".home-reminder-banner"),
    homeReminderMeta: byId("homeReminderMeta"),
    homeReminderTitle: byId("homeReminderTitle"),
    nextReminderBtn: byId("nextReminderBtn"),
    reminderMoreBtn: byId("reminderMoreBtn"),
    reminderMoreMenu: byId("reminderMoreMenu"),
    bannerMarkReadBtn: byId("bannerMarkReadBtn"),
    homeTrackingBanner: byId("homeTrackingBanner"),
    homeTrackingItems: byId("homeTrackingItems"),
    homeNotesGrid: byId("homeNotesGrid"),
    homeNoteModal: byId("homeNoteModal"),
    homeNoteForm: byId("homeNoteForm"),
    noteTagInput: byId("noteTagInput"),
    noteTitleInput: byId("noteTitleInput"),
    noteBodyInput: byId("noteBodyInput"),
    scheduleRowsEl: byId("scheduleRows"),
    addScheduleRowBtn: byId("addScheduleRowBtn"),
    scheduleModal: byId("scheduleModal"),
    scheduleModalTitle: byId("scheduleModalTitle"),
    scheduleForm: byId("scheduleForm"),
    scheduleStartTimeInput: byId("scheduleStartTimeInput"),
    scheduleEndTimeInput: byId("scheduleEndTimeInput"),
    schedulePlanInput: byId("schedulePlanInput"),
    scheduleSubInput: byId("scheduleSubInput"),
    deleteScheduleRowBtn: byId("deleteScheduleRowBtn"),
    toggleScheduleDoneBtn: byId("toggleScheduleDoneBtn"),
    toggleScheduleDoneText: byId("toggleScheduleDoneText"),
    homePrioritiesList: byId("homePrioritiesList"),
    homePrioritiesPill: byId("homePrioritiesPill"),
    homeAddTodoForm: byId("homeAddTodoForm"),
    homeNewTodoInput: byId("homeNewTodoInput"),
    homeTodosList: byId("homeTodosList"),
    homeTodosPill: byId("homeTodosPill"),
  };
}

function getCalendarBounds(todayMidnight = getTodayMidnight()) {
  const year = todayMidnight.getFullYear();
  const month = todayMidnight.getMonth();
  const minMonthStart = new Date(year, month - 1, 1);
  const maxMonthEnd = new Date(year, month + 2, 0);

  return {
    minMonthIndex: minMonthStart.getFullYear() * 12 + minMonthStart.getMonth(),
    maxMonthIndex: maxMonthEnd.getFullYear() * 12 + maxMonthEnd.getMonth(),
    minDateKey: dateKeyOf(minMonthStart),
    maxDateKey: dateKeyOf(maxMonthEnd),
  };
}

function clampCalendarViewMonth(year, month1Based, bounds) {
  const rawIdx = year * 12 + (month1Based - 1);
  const clamped = Math.max(bounds.minMonthIndex, Math.min(bounds.maxMonthIndex, rawIdx));
  return {
    year: Math.floor(clamped / 12),
    month: (clamped % 12) + 1,
  };
}

function parseTimeToMinutes(hhmm) {
  if (!hhmm || !String(hhmm).includes(":")) return null;
  const [h, m] = String(hhmm).split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

function isScheduleOngoingNow(row, nowMinutes) {
  if (!row || row.isDone) return false;
  const startMin = parseTimeToMinutes(row.startTime);
  if (startMin == null) return false;
  const endMin = parseTimeToMinutes(row.endTime);
  if (endMin != null && endMin > startMin) {
    return nowMinutes >= startMin && nowMinutes < endMin;
  }
  return nowMinutes >= startMin && nowMinutes < startMin + 60;
}

// ---------------------------------------------------------
// Main Home Controller
// ---------------------------------------------------------
export function initHomePage() {
  const dom = collectHomeDom();
  const urlParams = new URLSearchParams(window.location.search);
  const initialToday = getTodayMidnight();
  const scheduleDebounced = createKeyedDebouncer(TIMING_MS.DEBOUNCE_ITEM_SYNC);

  const state = {
    currentUserId: null,
    profileInfo: loadLocalProfileInfo(),
    selectedDateKey: dateKeyOf(initialToday),
    calViewYear: initialToday.getFullYear(),
    calViewMonth: initialToday.getMonth() + 1,
    dailyByDate: {},
    activeDaily: null,
    defaultSchedules: [],
    dueReminders: [],
    reminderIndex: 0,
    pendingTrackingTasks: [],
    notes: createEmptyTagNotes(),
    schedule: [],
    monthlySchedules: [],
    daily: createEmptyDailyTodos(),
    editingNoteIdx: null,
    editingScheduleId: null,
    isCheckingIn: false,
    isDataLoaded: false,
    dayLoadSeq: 0,
  };

  // --- Render Functions ---
  function renderCalendarPopover() {
    if (!dom.calPopDaysGrid || !dom.calPopMonthTitle) return;
    const todayMidnight = getTodayMidnight();
    const todayKey = dateKeyOf(todayMidnight);
    const bounds = getCalendarBounds(todayMidnight);
    const clamped = clampCalendarViewMonth(state.calViewYear, state.calViewMonth, bounds);

    state.calViewYear = clamped.year;
    state.calViewMonth = clamped.month;

    const currentViewIdx = state.calViewYear * 12 + (state.calViewMonth - 1);
    dom.calPopMonthTitle.textContent = `Tháng ${state.calViewMonth}, ${state.calViewYear}`;
    if (dom.calPopPrevMonth) dom.calPopPrevMonth.disabled = currentViewIdx <= bounds.minMonthIndex;
    if (dom.calPopNextMonth) dom.calPopNextMonth.disabled = currentViewIdx >= bounds.maxMonthIndex;

    const firstJsDay = new Date(state.calViewYear, state.calViewMonth - 1, 1).getDay();
    const mondayStartOffset = firstJsDay === 0 ? 6 : firstJsDay - 1;
    const daysInMonth = new Date(state.calViewYear, state.calViewMonth, 0).getDate();

    let html = `<span class="cal-day-empty" aria-hidden="true"></span>`.repeat(mondayStartOffset);
    for (let d = 1; d <= daysInMonth; d++) {
      html += buildCalendarDayButton(d, todayKey);
    }
    dom.calPopDaysGrid.innerHTML = html;
  }

  function buildCalendarDayButton(dayNum, todayKey) {
    const key = `${state.calViewYear}-${pad2(state.calViewMonth)}-${pad2(dayNum)}`;
    const isToday = key === todayKey;
    const isSelected = key === state.selectedDateKey;
    const isCheckedIn = Boolean(state.dailyByDate[key]);

    const classes = ["cal-day-btn"];
    if (isToday) classes.push("is-today");
    if (isSelected) classes.push("is-selected");
    if (isCheckedIn) classes.push("is-checked-in");

    const statusTitle = isCheckedIn
      ? `${formatDateVN(key)} · Đã điểm danh`
      : isToday
        ? `${formatDateVN(key)} · Hôm nay`
        : formatDateVN(key);

    return `
      <button type="button" class="${classes.join(" ")}" data-cal-date="${key}"
        title="${escapeHtml(statusTitle)}">${dayNum}</button>
    `;
  }

  function renderWeekStrip(days) {
    let weekCount = 0;
    dom.weekDaysRow.innerHTML = days
      .map((item) => {
        const isChecked = Boolean(state.dailyByDate[item.key]);
        if (isChecked) weekCount++;
        const dotHtml = isChecked
          ? `<span class="week-day-dot dot-checked">${SVG_ICONS.CHECK_WHITE_SM}</span>`
          : item.isToday
            ? `<span class="week-day-dot dot-today"></span>`
            : `<span class="week-day-dot dot-future"></span>`;

        const classes = ["week-day-slot"];
        if (isChecked) classes.push("is-checked");
        if (item.isToday) classes.push("is-today");
        if (item.key === state.selectedDateKey) classes.push("is-viewing");

        return `
          <button type="button" class="${classes.join(" ")}" data-checkin-key="${item.key}"
            title="${item.label} (${formatDateVN(item.key)})${isChecked ? " · Đã điểm danh" : ""}"
            aria-pressed="${isChecked}">
            <span class="week-day-label">${item.label}</span>
            ${dotHtml}
          </button>
        `;
      })
      .join("");
    return weekCount;
  }

  function renderHero() {
    const { todayMidnight, todayKey, days } = getCurrentWeekDates();
    const bounds = getCalendarBounds(todayMidnight);
    const viewingDate = parseDateKeyToDate(state.selectedDateKey);
    const isViewingToday = state.selectedDateKey === todayKey;

    dom.heroGreeting.textContent = `Chào ${state.profileInfo.displayName},`;
    dom.heroMotto.textContent = state.profileInfo.bio;
    dom.heroDateMonth.textContent = `Tháng ${viewingDate.getMonth() + 1}`;
    dom.heroDateDay.textContent = String(viewingDate.getDate());
    dom.heroDateWeekday.textContent = WEEKDAYS_LONG_VI[viewingDate.getDay()];
    dom.miniDateCardBtn?.classList.toggle("is-past", !isViewingToday);

    if (dom.calendarPickerLabel) {
      dom.calendarPickerLabel.textContent = formatDateVN(state.selectedDateKey);
    }
    dom.calendarPickerBtn?.classList.toggle("is-past", !isViewingToday);
    if (dom.prevDayBtn) dom.prevDayBtn.disabled = state.selectedDateKey <= bounds.minDateKey;
    if (dom.nextDayBtn) dom.nextDayBtn.disabled = state.selectedDateKey >= bounds.maxDateKey;
    if (dom.goTodayBtn) {
      dom.goTodayBtn.hidden = false;
      dom.goTodayBtn.textContent = isViewingToday ? "Hôm nay ✓" : "Hôm nay";
      dom.goTodayBtn.classList.toggle("is-today-active", isViewingToday);
    }

    if (dom.homeCalendarPopover && !dom.homeCalendarPopover.hidden) {
      renderCalendarPopover();
    }

    const weekCount = renderWeekStrip(days);
    dom.streakDaysCount.textContent = `${computeStreak(state.dailyByDate, todayMidnight)} ngày`;
    dom.weekCheckinCount.textContent = `${weekCount}/7 ngày`;

    const isSelectedCheckedIn = Boolean(state.dailyByDate[state.selectedDateKey]);
    if (dom.checkinTodayBtn) {
      dom.checkinTodayBtn.hidden = !state.isDataLoaded;
      dom.checkinTodayBtn.classList.toggle("checked-today", isSelectedCheckedIn);
    }
    if (!state.isCheckingIn && state.isDataLoaded) {
      dom.checkinBtnLabel.textContent = isSelectedCheckedIn ? "Đã điểm danh ✓" : "Điểm danh";
    }
  }

  function renderReminderBanner() {
    if (state.dueReminders.length === 0) {
      if (dom.homeReminderBanner) dom.homeReminderBanner.hidden = true;
      dom.nextReminderBtn.hidden = true;
      dom.bannerMarkReadBtn.hidden = true;
      return;
    }

    if (dom.homeReminderBanner) dom.homeReminderBanner.hidden = false;
    if (state.reminderIndex >= state.dueReminders.length) state.reminderIndex = 0;
    const current = state.dueReminders[state.reminderIndex];
    const meta = REMINDER_LABELS[current.label] || REMINDER_LABELS.quarterly;

    dom.homeReminderMeta.innerHTML = `
      <span class="reminder-label-pill ${meta.cls}">${meta.text}</span>
      <span>${escapeHtml(formatDateVN(current.date))}</span>
      ${state.dueReminders.length > 1 ? `<span>(${state.reminderIndex + 1}/${state.dueReminders.length})</span>` : ""}
    `;
    dom.homeReminderTitle.textContent = `${current.title}`;
    dom.nextReminderBtn.hidden = state.dueReminders.length <= 1;
    dom.bannerMarkReadBtn.hidden = false;
    dom.bannerMarkReadBtn.textContent = "Đánh dấu đã đọc";
  }

  function renderTrackingBanner() {
    if (!dom.homeTrackingBanner || !dom.homeTrackingItems) return;

    const remaining = state.pendingTrackingTasks;
    if (remaining.length === 0) {
      dom.homeTrackingBanner.hidden = true;
      dom.homeTrackingItems.innerHTML = "";
      return;
    }

    dom.homeTrackingBanner.hidden = false;
    dom.homeTrackingItems.innerHTML = remaining
      .map(
        (task) => `
        <button
          type="button"
          class="home-tracking-item"
          style="--task-accent: ${escapeHtml(task.color)}"
          data-check-tracking-task="${escapeHtml(task.id)}"
          title="Đánh dấu hoàn thành ${escapeHtml(task.title)} hôm nay"
        >
          <span class="home-tracking-checkbox" aria-hidden="true">${SVG_ICONS.CHECK_BOX}</span>
          <span class="home-tracking-label">${escapeHtml(task.title)}</span>
        </button>
      `
      )
      .join("");
  }

  function renderNotes() {
    dom.homeNotesGrid.innerHTML = state.notes
      .map((note, idx) => {
        const theme = HOME_NOTE_THEMES[idx % HOME_NOTE_THEMES.length];
        const titleHtml = note.title ? `<h3 class="home-note-title">${escapeHtml(note.title)}</h3>` : "";
        const bodyHtml = note.body ? `<p class="home-note-body">${escapeHtml(note.body)}</p>` : "";
        return `
          <button type="button" class="home-note-card ${theme.cls}" data-note-idx="${idx}">
            <span class="home-note-tape" aria-hidden="true"></span>
            <div>
              <span class="home-note-tag">${escapeHtml(note.tag || `NOTE 0${idx + 1}`)}</span>
              ${titleHtml}
              ${bodyHtml}
            </div>
            <div class="home-note-visual" aria-hidden="true">
              <span class="home-note-halo">${theme.icon}</span>
            </div>
          </button>
        `;
      })
      .join("");
  }

  function getCombinedSchedules() {
    return sortScheduleList([...state.schedule, ...state.monthlySchedules]);
  }

  function renderSchedule() {
    const combined = getCombinedSchedules();
    if (combined.length === 0) {
      dom.scheduleRowsEl.innerHTML = `
        <div class="schedule-row">
          <div class="schedule-cell-time">—</div>
          <div class="schedule-cell-plan"><span class="schedule-plan-sub">Bấm "+ Thêm" để tạo khung giờ đầu tiên</span></div>
        </div>
      `;
      return;
    }

    const isViewingToday = state.selectedDateKey === getTodayKey();
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    dom.scheduleRowsEl.innerHTML = combined
      .map((row) => {
        const isCurrent = isViewingToday && isScheduleOngoingNow(row, nowMinutes);
        const classes = ["schedule-row"];
        if (row.isMonthlyPlanner) classes.push("is-monthly-planner");
        if (row.isDone) classes.push("is-done");
        if (isCurrent) classes.push("is-current");
        const title = row.isMonthlyPlanner
          ? "Lịch từ Monthly Planner · Bấm để chỉnh sửa"
          : "Bấm để chỉnh sửa khung giờ";
        const liveBadgeHtml = isCurrent
          ? `<span class="schedule-live-badge"><i class="schedule-live-dot" aria-hidden="true"></i>Đang diễn ra</span>`
          : "";
        return `
        <div class="${classes.join(" ")}" data-schedule-id="${escapeHtml(row.id)}" title="${title}">
          <div class="schedule-cell-time">${escapeHtml(formatScheduleRange(row.startTime, row.endTime))}</div>
          <div class="schedule-cell-plan">
            <div class="schedule-plan-head">
              <span class="schedule-plan-main">${escapeHtml(row.plan)}</span>
              ${liveBadgeHtml}
            </div>
            ${row.sub ? `<span class="schedule-plan-sub">${escapeHtml(row.sub)}</span>` : ""}
          </div>
        </div>
      `;
      })
      .join("");
  }

  function renderHomePriorities() {
    const doneCount = state.daily.priorities.filter((p) => p.done && p.text.trim()).length;
    dom.homePrioritiesPill.textContent = `${doneCount}/3 xong`;

    dom.homePrioritiesList.innerHTML = state.daily.priorities
      .map(
        (item, idx) => `
        <div class="priority-row ${item.done ? "is-done" : ""}">
          <span class="priority-rank">0${idx + 1}</span>
          <button type="button" class="check-circle-btn check-pink ${item.done ? "checked" : ""}"
            data-home-toggle-priority="${idx}" aria-pressed="${item.done}"
            aria-label="Đánh dấu ưu tiên ${idx + 1}">${SVG_ICONS.CHECK_BOX}</button>
          <input type="text" class="priority-input" data-home-priority-input="${idx}"
            value="${escapeHtml(item.text)}" placeholder="${HOME_PRIORITY_PLACEHOLDERS[idx]}" maxlength="100" />
        </div>
      `
      )
      .join("");
  }

  function renderHomeTodos() {
    const doneCount = state.daily.todos.filter((t) => t.done).length;
    dom.homeTodosPill.textContent = `${doneCount}/${state.daily.todos.length} xong`;

    if (state.daily.todos.length === 0) {
      dom.homeTodosList.innerHTML = `<li class="checklist-empty-msg">Chưa có công việc nào cho ngày này. Thêm việc đầu tiên nhé!</li>`;
      return;
    }

    dom.homeTodosList.innerHTML = state.daily.todos
      .map(
        (todo) => `
        <li class="checklist-item-row ${todo.done ? "is-done" : ""}">
          <button type="button" class="check-circle-btn check-sage ${todo.done ? "checked" : ""}"
            data-home-toggle-todo="${escapeHtml(todo.id)}" aria-pressed="${todo.done}"
            aria-label="Đánh dấu công việc">${SVG_ICONS.CHECK_BOX}</button>
          <input type="text" class="checklist-item-text" data-home-edit-todo="${escapeHtml(todo.id)}"
            value="${escapeHtml(todo.text)}" maxlength="120" aria-label="Nội dung công việc" />
          <button type="button" class="checklist-del-btn" data-home-del-todo="${escapeHtml(todo.id)}"
            title="Xóa" aria-label="Xóa công việc">×</button>
        </li>
      `
      )
      .join("");
  }

  function renderAll() {
    renderHero();
    renderReminderBanner();
    renderTrackingBanner();
    renderNotes();
    renderSchedule();
    renderHomePriorities();
    renderHomeTodos();
  }

  // --- Popover Helpers ---
  function openCalendarPopover() {
    if (!dom.homeCalendarPopover) return;
    const dt = parseDateKeyToDate(state.selectedDateKey);
    state.calViewYear = dt.getFullYear();
    state.calViewMonth = dt.getMonth() + 1;
    renderCalendarPopover();
    dom.homeCalendarPopover.hidden = false;
    dom.calendarPickerBtn?.setAttribute("aria-expanded", "true");
  }

  function closeCalendarPopover() {
    if (!dom.homeCalendarPopover) return;
    dom.homeCalendarPopover.hidden = true;
    dom.calendarPickerBtn?.setAttribute("aria-expanded", "false");
  }

  function toggleCalendarPopover(e) {
    e.stopPropagation();
    if (dom.homeCalendarPopover.hidden) openCalendarPopover();
    else closeCalendarPopover();
  }

  // --- Data Sync & Day Loading ---
  async function loadDayView(dateKey, { refreshDailyRow = true } = {}) {
    const seq = ++state.dayLoadSeq;
    state.selectedDateKey = dateKey;
    const pickedDt = parseDateKeyToDate(dateKey);
    state.calViewYear = pickedDt.getFullYear();
    state.calViewMonth = pickedDt.getMonth() + 1;

    try {
      const monthlySchedulesPromise = api.fetchMonthlyPlannerSchedulesByDate(dateKey);

      let dailyRow = state.dailyByDate[dateKey] || null;
      if (refreshDailyRow && state.currentUserId != null) {
        dailyRow = await api.fetchDailyByDate(state.currentUserId, dateKey);
        if (seq !== state.dayLoadSeq) return;
        if (dailyRow) state.dailyByDate[dateKey] = dailyRow;
        else delete state.dailyByDate[dateKey];
      }

      state.activeDaily = dailyRow;
      if (state.activeDaily) {
        const [contents, monthlyRows] = await Promise.all([
          api.fetchDailyContents(state.activeDaily.daily_id),
          monthlySchedulesPromise,
        ]);
        if (seq !== state.dayLoadSeq) return;
        state.notes = mapDbNotesToFiveSlots(contents.noteRows);
        state.schedule = mapDbSchedules(contents.scheduleRows);
        state.monthlySchedules = mapMonthlyPlannerSchedules(monthlyRows);
        state.daily = mapDbTodos(contents.todoRows);
      } else {
        const monthlyRows = await monthlySchedulesPromise;
        if (seq !== state.dayLoadSeq) return;
        state.notes = createEmptyTagNotes();
        state.schedule = cloneDefaultSchedules(state.defaultSchedules);
        state.monthlySchedules = mapMonthlyPlannerSchedules(monthlyRows);
        state.daily = createEmptyDailyTodos();
      }
    } catch (err) {
      if (seq !== state.dayLoadSeq) return;
      showToast("Không thể tải dữ liệu từ Supabase cho ngày đã chọn", TIMING_MS.TOAST_LONG);
      state.activeDaily = state.dailyByDate[dateKey] || null;
      state.notes = createEmptyTagNotes();
      state.schedule = cloneDefaultSchedules(state.defaultSchedules);
      state.monthlySchedules = [];
      state.daily = createEmptyDailyTodos();
    }

    renderAll();
  }

  async function persistCheckinArtifacts(newDailyId, targetDateKey) {
    const sourceSchedules =
      state.schedule.length > 0 ? state.schedule : cloneDefaultSchedules(state.defaultSchedules);

    if (sourceSchedules.length > 0) {
      const payloads = sourceSchedules.map((row) => ({
        daily_id: newDailyId,
        monthly_id: null,
        start_time: toDbTime(row.startTime),
        end_time: toDbTime(row.endTime),
        plan: row.plan,
        sub_plan: row.sub || null,
        is_done: Boolean(row.isDone),
        schedule_date: targetDateKey,
        label: row.label || null,
      }));
      const inserted = await api.insertSchedulesBatch(payloads);
      state.schedule = mapDbSchedules(inserted);
    }

    const todoPayloads = buildCheckinTodoPayloads(newDailyId, state.daily);
    if (todoPayloads.length > 0) {
      const insertedTodos = await api.insertTodosBatch(todoPayloads);
      state.daily = mapDbTodos(insertedTodos);
    }

    const notePayloads = buildCheckinNotePayloads(newDailyId, state.notes);
    if (notePayloads.length > 0) {
      const insertedNotes = await api.insertNotesBatch(notePayloads);
      state.notes = mapDbNotesToFiveSlots(insertedNotes);
    }
  }

  async function performDefaultCheckin() {
    if (state.isCheckingIn) return;
    if (state.activeDaily) {
      showToast(`Bạn đã điểm danh ngày ${formatDateVN(state.selectedDateKey)} rồi ✓`, TIMING_MS.TOAST_LONG);
      return;
    }

    state.isCheckingIn = true;
    if (dom.checkinTodayBtn) dom.checkinTodayBtn.disabled = true;
    if (dom.checkinBtnLabel) dom.checkinBtnLabel.textContent = "Đang điểm danh...";

    try {
      const targetDateKey = state.selectedDateKey;
      const insertedDaily = await api.createDaily(state.currentUserId, targetDateKey);
      state.dailyByDate[targetDateKey] = insertedDaily;
      state.activeDaily = insertedDaily;

      await persistCheckinArtifacts(insertedDaily.daily_id, targetDateKey);
      renderAll();
      showToast(`Tuyệt vời! Đã điểm danh ngày ${formatDateVN(targetDateKey)} 🔥`, TIMING_MS.TOAST_LONG);
    } catch (_) {
      showToast("Điểm danh thất bại, vui lòng thử lại!", TIMING_MS.TOAST_LONG);
    } finally {
      state.isCheckingIn = false;
      if (dom.checkinTodayBtn) dom.checkinTodayBtn.disabled = false;
      renderHero();
    }
  }

  function handleCheckinClick() {
    if (state.isCheckingIn) return;
    if (state.selectedDateKey > getTodayKey()) {
      showToast("Không thể điểm danh cho ngày trong tương lai", TIMING_MS.TOAST_LONG);
      return;
    }
    if (state.activeDaily) {
      showToast(`Bạn đã điểm danh ngày ${formatDateVN(state.selectedDateKey)} rồi ✓`, TIMING_MS.TOAST_LONG);
      return;
    }
    if (state.currentUserId == null) {
      showToast("Chưa kết nối được tài khoản Supabase", TIMING_MS.TOAST_LONG);
      return;
    }

    if (dom.checkinChoiceSubtitle) {
      dom.checkinChoiceSubtitle.textContent = `Ngày ${formatDateVN(state.selectedDateKey)}`;
    }
    openModal(dom.checkinChoiceModal);
  }

  function handleCheckinChecklistChoice() {
    closeModal(dom.checkinChoiceModal);
    const userIdParam = urlParams.get("user_id");
    const targetUrl = userIdParam
      ? `scenario.html?user_id=${encodeURIComponent(userIdParam)}`
      : "scenario.html";
    window.location.href = targetUrl;
  }

  function handleCheckinDefaultChoice() {
    closeModal(dom.checkinChoiceModal);
    performDefaultCheckin();
  }

  async function syncNoteSlot(dailyId, noteSlot) {
    if (!dailyId || !noteSlot) return;
    try {
      const fields = {
        tag: noteSlot.tag || null,
        title: noteSlot.title || null,
        content: noteSlot.body || null,
      };
      if (noteSlot.noteId != null) {
        await api.updateNote(noteSlot.noteId, fields);
      } else {
        const newId = await api.createNote({ daily_id: dailyId, monthly_id: null, ...fields });
        if (newId != null) noteSlot.noteId = newId;
      }
    } catch (_) {
      // Logged in api.js
    }
  }

  async function syncPrioritySlot(dailyId, idx, slot) {
    if (!dailyId || !slot) return;
    const trimmed = (slot.text || "").trim();
    try {
      if (slot.todoId != null) {
        if (!trimmed) {
          const oldId = slot.todoId;
          slot.todoId = null;
          await api.deleteTodos(oldId);
        } else {
          await api.updateTodo(slot.todoId, {
            title: trimmed,
            is_done: Boolean(slot.done),
            is_top3: true,
            rank_top3: idx + 1,
            is_goal: false,
          });
        }
      } else if (trimmed) {
        const newId = await api.createTodo({
          daily_id: dailyId,
          monthly_id: null,
          title: trimmed,
          is_done: Boolean(slot.done),
          is_top3: true,
          rank_top3: idx + 1,
          is_goal: false,
        });
        if (newId != null) slot.todoId = newId;
      }
    } catch (_) {
      // Logged in api.js
    }
  }

  // --- Event Handlers ---
  function bindHeroEvents() {
    dom.checkinTodayBtn?.addEventListener("click", handleCheckinClick);
    dom.checkinChoiceChecklistBtn?.addEventListener("click", handleCheckinChecklistChoice);
    dom.checkinChoiceDefaultBtn?.addEventListener("click", handleCheckinDefaultChoice);
    dom.calendarPickerBtn?.addEventListener("click", toggleCalendarPopover);
    dom.miniDateCardBtn?.addEventListener("click", toggleCalendarPopover);
    dom.homeCalendarPopover?.addEventListener("click", (e) => e.stopPropagation());

    dom.weekDaysRow?.addEventListener("click", (e) => {
      const slot = e.target.closest("[data-checkin-key]");
      if (!slot || slot.disabled) return;
      const key = slot.dataset.checkinKey;
      if (!key) return;
      closeCalendarPopover();
      loadDayView(key);
    });

    dom.prevDayBtn?.addEventListener("click", () => {
      const bounds = getCalendarBounds();
      const prevKey = addDaysToKey(state.selectedDateKey, -1);
      if (prevKey < bounds.minDateKey) return;
      closeCalendarPopover();
      loadDayView(prevKey);
    });

    dom.nextDayBtn?.addEventListener("click", () => {
      const bounds = getCalendarBounds();
      const nextKey = addDaysToKey(state.selectedDateKey, 1);
      if (nextKey > bounds.maxDateKey) return;
      closeCalendarPopover();
      loadDayView(nextKey);
    });

    const goToday = () => {
      closeCalendarPopover();
      loadDayView(getTodayKey());
    };
    dom.goTodayBtn?.addEventListener("click", goToday);
    dom.calPopTodayBtn?.addEventListener("click", goToday);

    dom.calPopPrevMonth?.addEventListener("click", (e) => {
      e.stopPropagation();
      const bounds = getCalendarBounds();
      const currentViewIdx = state.calViewYear * 12 + (state.calViewMonth - 1);
      if (currentViewIdx <= bounds.minMonthIndex) return;
      const prev = clampCalendarViewMonth(state.calViewYear, state.calViewMonth - 1, bounds);
      state.calViewYear = prev.year;
      state.calViewMonth = prev.month;
      renderCalendarPopover();
    });

    dom.calPopNextMonth?.addEventListener("click", (e) => {
      e.stopPropagation();
      const bounds = getCalendarBounds();
      const currentViewIdx = state.calViewYear * 12 + (state.calViewMonth - 1);
      if (currentViewIdx >= bounds.maxMonthIndex) return;
      const next = clampCalendarViewMonth(state.calViewYear, state.calViewMonth + 1, bounds);
      state.calViewYear = next.year;
      state.calViewMonth = next.month;
      renderCalendarPopover();
    });

    dom.calPopDaysGrid?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cal-date]");
      if (!btn || btn.disabled) return;
      closeCalendarPopover();
      loadDayView(btn.dataset.calDate);
    });
  }

  function bindReminderEvents() {
    dom.nextReminderBtn?.addEventListener("click", () => {
      if (state.dueReminders.length <= 1) return;
      state.reminderIndex = (state.reminderIndex + 1) % state.dueReminders.length;
      renderReminderBanner();
    });

    dom.reminderMoreBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      const nextHidden = !dom.reminderMoreMenu.hidden;
      dom.reminderMoreMenu.hidden = nextHidden;
      dom.reminderMoreBtn.setAttribute("aria-expanded", String(!nextHidden));
    });

    dom.bannerMarkReadBtn?.addEventListener("click", async () => {
      const current = state.dueReminders[state.reminderIndex];
      if (!current) return;
      state.dueReminders = state.dueReminders.filter((r) => r.id !== current.id);
      dom.reminderMoreMenu.hidden = true;
      state.reminderIndex = 0;
      renderReminderBanner();
      showToast(`Đã đánh dấu đã đọc "${current.title}"`, TIMING_MS.TOAST_LONG);
      try {
        await api.markReminderRead(current.reminderId);
      } catch (_) {
        // Logged in api.js
      }
    });

    document.addEventListener("click", (e) => {
      if (dom.reminderMoreMenu && !dom.reminderMoreMenu.hidden) {
        dom.reminderMoreMenu.hidden = true;
        dom.reminderMoreBtn?.setAttribute("aria-expanded", "false");
      }
      if (
        dom.homeCalendarPopover &&
        !dom.homeCalendarPopover.hidden &&
        !dom.homeCalendarSwitcher?.contains(e.target) &&
        !dom.miniDateCardBtn?.contains(e.target)
      ) {
        closeCalendarPopover();
      }
    });
  }

  function bindTrackingBannerEvents() {
    dom.homeTrackingItems?.addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-check-tracking-task]");
      if (!btn) return;
      const task = state.pendingTrackingTasks.find(
        (t) => t.id === btn.dataset.checkTrackingTask
      );
      if (!task) return;

      const today = getTodayMidnight();
      const todayKey = dateKeyOf(today);

      state.pendingTrackingTasks = state.pendingTrackingTasks.filter((t) => t.id !== task.id);
      renderTrackingBanner();
      showToast(`Đã hoàn thành "${task.title}" hôm nay ✓`, TIMING_MS.TOAST_LONG);

      const updateFields = { last_checkin_date: todayKey };
      if (
        task.trackingYear === today.getFullYear() &&
        task.trackingMonth === today.getMonth() + 1
      ) {
        const nextDays = Array.from(
          new Set([...(task.taskData?.checkin_days || []), today.getDate()])
        ).sort((a, b) => a - b);
        updateFields.task_data = {
          checkin_days: nextDays,
          hex: task.color,
        };
      }

      try {
        await api.updateTaskTracking(task.taskId, updateFields);
      } catch (_) {
        // Logged in api.js
      }
    });
  }

  function bindNoteEvents() {
    dom.homeNotesGrid?.addEventListener("click", (e) => {
      const card = e.target.closest("[data-note-idx]");
      if (!card) return;
      state.editingNoteIdx = parseInt(card.dataset.noteIdx, 10);
      const note = state.notes[state.editingNoteIdx];
      if (!note) return;

      dom.noteTagInput.value = note.tag || "";
      dom.noteTitleInput.value = note.title || "";
      dom.noteBodyInput.value = note.body || "";
      openModal(dom.homeNoteModal, dom.noteTitleInput);
    });

    dom.homeNoteForm?.addEventListener("submit", (e) => {
      e.preventDefault();
      if (state.editingNoteIdx === null) return;
      const title = dom.noteTitleInput.value.trim();
      if (!title) return;

      const existing = state.notes[state.editingNoteIdx] || { noteId: null };
      const fallbackTag = DEFAULT_HOME_NOTES[state.editingNoteIdx]?.tag || `NOTE 0${state.editingNoteIdx + 1}`;
      const updatedSlot = {
        noteId: existing.noteId ?? null,
        tag: dom.noteTagInput.value.trim() || fallbackTag,
        title,
        body: dom.noteBodyInput.value.trim(),
      };

      state.notes[state.editingNoteIdx] = updatedSlot;
      renderNotes();
      closeModal(dom.homeNoteModal);
      state.editingNoteIdx = null;

      if (state.activeDaily) {
        syncNoteSlot(state.activeDaily.daily_id, updatedSlot);
        showToast("Đã cập nhật ghi chú!", TIMING_MS.TOAST_LONG);
      } else {
        showToast("Đã ghi tạm — bấm Điểm danh để lưu lên hệ thống", TIMING_MS.TOAST_LONG);
      }
    });
  }

  function handleScheduleSubmit(e) {
    e.preventDefault();
    const startTime = dom.scheduleStartTimeInput.value;
    const endTime = dom.scheduleEndTimeInput.value;
    const plan = dom.schedulePlanInput.value.trim();
    const sub = dom.scheduleSubInput.value.trim();
    const editingItem = state.editingScheduleId
      ? getCombinedSchedules().find((r) => r.id === state.editingScheduleId)
      : null;
    const isMonthlyPlannerEdit = Boolean(editingItem?.isMonthlyPlanner);

    if (isMonthlyPlannerEdit) {
      if (!plan) {
        showToast("Vui lòng nhập kế hoạch", TIMING_MS.TOAST_LONG);
        return;
      }
      if (startTime && endTime && endTime <= startTime) {
        showToast("Giờ kết thúc phải lớn hơn giờ bắt đầu", TIMING_MS.TOAST_LONG);
        dom.scheduleEndTimeInput.focus();
        return;
      }
    } else {
      if (!startTime || !endTime || !plan) {
        showToast("Vui lòng chọn đầy đủ khung giờ và kế hoạch", TIMING_MS.TOAST_LONG);
        return;
      }
      if (endTime <= startTime) {
        showToast("Giờ kết thúc phải lớn hơn giờ bắt đầu", TIMING_MS.TOAST_LONG);
        dom.scheduleEndTimeInput.focus();
        return;
      }
    }

    if (state.editingScheduleId) {
      updateExistingScheduleRow(startTime, endTime, plan, sub);
    } else {
      addNewScheduleRow(startTime, endTime, plan, sub);
    }

    state.schedule = sortScheduleList(state.schedule);
    state.monthlySchedules = sortScheduleList(state.monthlySchedules);
    renderSchedule();
    closeModal(dom.scheduleModal);
    state.editingScheduleId = null;
  }

  function updateExistingScheduleRow(startTime, endTime, plan, sub) {
    const monthlyItem = state.monthlySchedules.find((r) => r.id === state.editingScheduleId);
    if (monthlyItem) {
      Object.assign(monthlyItem, { startTime, endTime, plan, sub });
      api
        .updateMonthlyPlannerSchedule(monthlyItem.scheduleId, monthlyItem.monthlyId, {
          start_time: toDbTime(startTime),
          end_time: toDbTime(endTime),
          plan,
          sub_plan: sub || null,
          is_done: Boolean(monthlyItem.isDone),
        })
        .catch(() => { });
      showToast("Đã cập nhật lịch trình Planner!", TIMING_MS.TOAST_LONG);
      return;
    }

    const item = state.schedule.find((r) => r.id === state.editingScheduleId);
    if (!item) return;

    Object.assign(item, { startTime, endTime, plan, sub });
    const fields = {
      start_time: toDbTime(item.startTime),
      end_time: toDbTime(item.endTime),
      plan: item.plan,
      sub_plan: item.sub || null,
      is_done: Boolean(item.isDone),
    };

    if (state.activeDaily && item.scheduleId != null && item.dailyId != null) {
      api.updateSchedule(item.scheduleId, fields, item.dailyId).catch(() => { });
      showToast("Đã cập nhật khung giờ!", TIMING_MS.TOAST_LONG);
      return;
    }

    if (item.isTemplate) {
      if (item.defaultEntry) {
        Object.assign(item.defaultEntry, { startTime, endTime, plan, sub });
        state.defaultSchedules = sortScheduleList(state.defaultSchedules);
      }
      if (item.templateScheduleId != null) {
        api.updateDefaultSchedule(item.templateScheduleId, fields).catch(() => { });
      }
      showToast("Đã cập nhật khung giờ mặc định!", TIMING_MS.TOAST_LONG);
    }
  }

  function addNewScheduleRow(startTime, endTime, plan, sub) {
    if (state.activeDaily) {
      const newItem = {
        id: `sch-${Date.now()}`,
        scheduleId: null,
        dailyId: state.activeDaily.daily_id,
        isTemplate: false,
        startTime,
        endTime,
        plan,
        sub,
        isDone: false,
        label: null,
      };
      state.schedule.push(newItem);

      api
        .createSchedule({
          daily_id: state.activeDaily.daily_id,
          monthly_id: null,
          start_time: toDbTime(startTime),
          end_time: toDbTime(endTime),
          plan,
          sub_plan: sub || null,
          is_done: false,
          schedule_date: state.selectedDateKey,
          label: null,
        })
        .then((inserted) => {
          if (inserted && inserted.schedule_id != null) {
            newItem.scheduleId = inserted.schedule_id;
            newItem.dailyId = inserted.daily_id;
            newItem.id = String(inserted.schedule_id);
            renderSchedule();
          }
        })
        .catch(() => { });
      showToast("Đã thêm khung giờ mới!", TIMING_MS.TOAST_LONG);
      return;
    }

    const defaultEntry = {
      templateScheduleId: null,
      startTime,
      endTime,
      plan,
      sub,
      isDone: false,
      label: null,
    };
    state.defaultSchedules = sortScheduleList([...state.defaultSchedules, defaultEntry]);

    const tempId = `tpl-tmp-${Date.now()}`;
    const newItem = {
      id: tempId,
      scheduleId: null,
      templateScheduleId: null,
      defaultEntry,
      dailyId: null,
      isTemplate: true,
      startTime,
      endTime,
      plan,
      sub,
      isDone: false,
      label: null,
    };
    state.schedule.push(newItem);

    api
      .createSchedule({
        daily_id: null,
        monthly_id: null,
        start_time: toDbTime(startTime),
        end_time: toDbTime(endTime),
        plan,
        sub_plan: sub || null,
        is_done: false,
        schedule_date: null,
        label: null,
      })
      .then((inserted) => {
        if (inserted && inserted.schedule_id != null) {
          const newId = `tpl-${inserted.schedule_id}`;
          defaultEntry.templateScheduleId = inserted.schedule_id;
          newItem.templateScheduleId = inserted.schedule_id;
          if (state.editingScheduleId === newItem.id) {
            state.editingScheduleId = newId;
          }
          newItem.id = newId;
          if (!state.activeDaily) renderSchedule();
        }
      })
      .catch(() => { });
    showToast("Đã thêm khung giờ mặc định mới!", TIMING_MS.TOAST_LONG);
  }

  function syncScheduleDoneButtonUI(isDone) {
    if (!dom.toggleScheduleDoneBtn || !dom.toggleScheduleDoneText) return;
    dom.toggleScheduleDoneBtn.classList.toggle("is-read", Boolean(isDone));
    dom.toggleScheduleDoneBtn.setAttribute("aria-pressed", String(Boolean(isDone)));
    dom.toggleScheduleDoneText.textContent = isDone ? "Chưa xong?" : "Đã xong?";
  }

  function handleToggleScheduleDone() {
    if (!state.editingScheduleId) return;
    const item = getCombinedSchedules().find((r) => r.id === state.editingScheduleId);
    if (!item) return;

    item.isDone = !item.isDone;
    syncScheduleDoneButtonUI(item.isDone);
    renderSchedule();

    if (item.isMonthlyPlanner) {
      api
        .updateMonthlyPlannerSchedule(item.scheduleId, item.monthlyId, { is_done: item.isDone })
        .catch(() => { });
    } else if (state.activeDaily && item.scheduleId != null && item.dailyId != null) {
      api.updateSchedule(item.scheduleId, { is_done: item.isDone }, item.dailyId).catch(() => { });
    } else if (item.isTemplate) {
      if (item.defaultEntry) item.defaultEntry.isDone = item.isDone;
      if (item.templateScheduleId != null) {
        api.updateDefaultSchedule(item.templateScheduleId, { is_done: item.isDone }).catch(() => { });
      }
    }

    showToast(
      item.isDone
        ? `Đã hoàn thành "${item.plan}"`
        : `Đã chuyển "${item.plan}" về chưa hoàn thành`,
      TIMING_MS.TOAST_LONG
    );
  }

  function bindScheduleEvents() {
    dom.addScheduleRowBtn?.addEventListener("click", () => {
      state.editingScheduleId = null;
      dom.scheduleModalTitle.textContent = "Thêm khung giờ mới";
      dom.scheduleStartTimeInput.required = true;
      dom.scheduleEndTimeInput.required = true;
      dom.scheduleStartTimeInput.value = "08:00";
      dom.scheduleEndTimeInput.value = "09:00";
      dom.schedulePlanInput.value = "";
      dom.scheduleSubInput.value = "";
      dom.deleteScheduleRowBtn.hidden = true;
      if (dom.toggleScheduleDoneBtn) dom.toggleScheduleDoneBtn.hidden = true;
      openModal(dom.scheduleModal, dom.scheduleStartTimeInput);
    });

    dom.scheduleRowsEl?.addEventListener("click", (e) => {
      const rowEl = e.target.closest("[data-schedule-id]");
      if (!rowEl) return;
      const item = getCombinedSchedules().find((r) => r.id === rowEl.dataset.scheduleId);
      if (!item) return;

      state.editingScheduleId = item.id;
      const isMonthly = Boolean(item.isMonthlyPlanner);
      dom.scheduleModalTitle.textContent = isMonthly ? "Sửa lịch trình Planner" : "Sửa khung giờ";
      dom.scheduleStartTimeInput.required = !isMonthly;
      dom.scheduleEndTimeInput.required = !isMonthly;
      dom.scheduleStartTimeInput.value = isMonthly ? item.startTime || "" : item.startTime || "08:00";
      dom.scheduleEndTimeInput.value = isMonthly ? item.endTime || "" : item.endTime || "09:00";
      dom.schedulePlanInput.value = item.plan;
      dom.scheduleSubInput.value = item.sub || "";
      dom.deleteScheduleRowBtn.hidden = false;
      if (dom.toggleScheduleDoneBtn) {
        dom.toggleScheduleDoneBtn.hidden = false;
        syncScheduleDoneButtonUI(Boolean(item.isDone));
      }
      openModal(dom.scheduleModal, isMonthly ? dom.schedulePlanInput : dom.scheduleStartTimeInput);
    });

    dom.toggleScheduleDoneBtn?.addEventListener("click", handleToggleScheduleDone);
    dom.scheduleForm?.addEventListener("submit", handleScheduleSubmit);

    dom.deleteScheduleRowBtn?.addEventListener("click", () => {
      if (!state.editingScheduleId) return;

      const monthlyTarget = state.monthlySchedules.find((r) => r.id === state.editingScheduleId);
      if (monthlyTarget) {
        api
          .deleteMonthlyPlannerSchedule(monthlyTarget.scheduleId, monthlyTarget.monthlyId)
          .catch(() => { });
        state.monthlySchedules = state.monthlySchedules.filter(
          (r) => r.id !== state.editingScheduleId
        );
        renderSchedule();
        closeModal(dom.scheduleModal);
        state.editingScheduleId = null;
        showToast("Đã xóa lịch trình Planner", TIMING_MS.TOAST_LONG);
        return;
      }

      const target = state.schedule.find((r) => r.id === state.editingScheduleId);
      let isDefaultDelete = false;

      if (target && state.activeDaily && target.scheduleId != null && target.dailyId != null) {
        api.deleteSchedule(target.scheduleId, target.dailyId).catch(() => { });
      } else if (target && target.isTemplate) {
        isDefaultDelete = true;
        if (target.templateScheduleId != null) {
          api.deleteDefaultSchedule(target.templateScheduleId).catch(() => { });
        }
        state.defaultSchedules = state.defaultSchedules.filter(
          (row) =>
            row !== target.defaultEntry &&
            (target.templateScheduleId == null || row.templateScheduleId !== target.templateScheduleId)
        );
      }

      state.schedule = state.schedule.filter((r) => r.id !== state.editingScheduleId);
      renderSchedule();
      closeModal(dom.scheduleModal);
      state.editingScheduleId = null;
      showToast(
        isDefaultDelete ? "Đã xóa khung giờ mặc định" : "Đã xóa khung giờ",
        TIMING_MS.TOAST_LONG
      );
    });
  }

  function bindPrioritiesAndTodosEvents() {
    dom.homePrioritiesList?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-home-toggle-priority]");
      if (!btn) return;
      const idx = parseInt(btn.dataset.homeTogglePriority, 10);
      const slot = state.daily.priorities[idx];
      if (!slot) return;

      slot.done = !slot.done;
      renderHomePriorities();
      if (state.activeDaily) syncPrioritySlot(state.activeDaily.daily_id, idx, slot);
    });

    dom.homePrioritiesList?.addEventListener("input", (e) => {
      const inp = e.target.closest("[data-home-priority-input]");
      if (!inp) return;
      const idx = parseInt(inp.dataset.homePriorityInput, 10);
      const slot = state.daily.priorities[idx];
      if (!slot) return;

      slot.text = inp.value;
      const doneCount = state.daily.priorities.filter((p) => p.done && p.text.trim()).length;
      dom.homePrioritiesPill.textContent = `${doneCount}/3 xong`;

      if (state.activeDaily) {
        const targetDailyId = state.activeDaily.daily_id;
        scheduleDebounced(`home-priority-${targetDailyId}-${idx}`, () => {
          syncPrioritySlot(targetDailyId, idx, slot);
        });
      }
    });

    dom.homeAddTodoForm?.addEventListener("submit", (e) => {
      e.preventDefault();
      const text = dom.homeNewTodoInput.value.trim();
      if (!text) return;

      const newTodo = { id: generateTempId("ht"), todoId: null, text, done: false };
      state.daily.todos.unshift(newTodo);
      dom.homeNewTodoInput.value = "";
      renderHomeTodos();

      if (state.activeDaily) {
        api
          .createTodo({
            daily_id: state.activeDaily.daily_id,
            monthly_id: null,
            title: text,
            is_done: false,
            is_top3: false,
            rank_top3: null,
            is_goal: false,
          })
          .then((todoId) => {
            if (todoId != null) {
              newTodo.todoId = todoId;
              newTodo.id = String(todoId);
              renderHomeTodos();
            }
          })
          .catch(() => { });
        showToast("Đã thêm việc mới!", TIMING_MS.TOAST_LONG);
      } else {
        showToast("Đã thêm tạm — bấm Điểm danh để lưu lên hệ thống", TIMING_MS.TOAST_LONG);
      }
    });

    dom.homeTodosList?.addEventListener("click", (e) => {
      const toggleBtn = e.target.closest("[data-home-toggle-todo]");
      if (toggleBtn) {
        const item = state.daily.todos.find((t) => t.id === toggleBtn.dataset.homeToggleTodo);
        if (item) {
          item.done = !item.done;
          renderHomeTodos();
          if (state.activeDaily && item.todoId != null) {
            api.updateTodo(item.todoId, { is_done: item.done }).catch(() => { });
          }
        }
        return;
      }

      const delBtn = e.target.closest("[data-home-del-todo]");
      if (delBtn) {
        const target = state.daily.todos.find((t) => t.id === delBtn.dataset.homeDelTodo);
        if (target && state.activeDaily && target.todoId != null) {
          api.deleteTodos(target.todoId).catch(() => { });
        }
        state.daily.todos = state.daily.todos.filter((t) => t.id !== delBtn.dataset.homeDelTodo);
        renderHomeTodos();
        showToast("Đã xóa công việc", TIMING_MS.TOAST_LONG);
      }
    });

    dom.homeTodosList?.addEventListener("input", (e) => {
      const inp = e.target.closest("[data-home-edit-todo]");
      if (!inp) return;
      const item = state.daily.todos.find((t) => t.id === inp.dataset.homeEditTodo);
      if (!item) return;

      item.text = inp.value;
      if (state.activeDaily && item.todoId != null) {
        const targetTodoId = item.todoId;
        scheduleDebounced(`home-todo-${targetTodoId}`, () => {
          if (item.text.trim()) {
            api.updateTodo(targetTodoId, { title: item.text.trim() }).catch(() => { });
          }
        });
      }
    });
  }

  // --- Initial Hydration ---
  async function hydrateHomeFromSupabase() {
    try {
      const profile = await api.fetchAccountProfile(urlParams.get("user_id"));
      state.currentUserId = Number(profile.user_id);
      if (profile.full_name) state.profileInfo.displayName = profile.full_name;
      if (profile.quote != null) state.profileInfo.bio = profile.quote;
      const todayKey = getTodayKey();
      const bounds = getCalendarBounds();

      const [reminderRows, pendingTrackingRows, defaultSchedRows, allDailyRows] = await Promise.all([
        api.fetchDueReminders(state.currentUserId, getEndOfTodayIso()),
        api.fetchPendingTaskTrackingsToday(state.currentUserId, todayKey),
        api.fetchDefaultSchedules(),
        api.fetchAllDailies(state.currentUserId, bounds.minDateKey, bounds.maxDateKey),
      ]);

      state.dueReminders = mapDueReminders(reminderRows);
      state.pendingTrackingTasks = mapPendingTrackingTasks(pendingTrackingRows);
      state.defaultSchedules = mapDefaultSchedules(defaultSchedRows);
      state.dailyByDate = mapDailiesToDateMap(allDailyRows);
      state.isDataLoaded = true;

      const dateParam = urlParams.get("date");
      const targetDate =
        dateParam &&
          isIsoDateString(dateParam) &&
          dateParam >= bounds.minDateKey &&
          dateParam <= bounds.maxDateKey
          ? dateParam
          : todayKey;

      await loadDayView(targetDate, { refreshDailyRow: false });
    } catch (_) {
      showToast("Không thể kết nối Supabase, vui lòng kiểm tra lại", TIMING_MS.TOAST_LONG);
      renderAll();
    }
  }

  bindHeroEvents();
  bindReminderEvents();
  bindTrackingBannerEvents();
  bindNoteEvents();
  bindScheduleEvents();
  bindPrioritiesAndTodosEvents();
  bindModals({
    modals: [dom.homeNoteModal, dom.scheduleModal, dom.checkinChoiceModal],
    onEscape: closeCalendarPopover,
  });

  renderAll();
  hydrateHomeFromSupabase();
  setInterval(() => {
    if (state.selectedDateKey === getTodayKey()) {
      renderSchedule();
    }
  }, 30000);
}
