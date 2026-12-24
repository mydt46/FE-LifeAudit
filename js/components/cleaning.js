/* =========================================================
   Life Audit — Cleaning Checklist Component (cleaning.html)
   Daily & Weekly (Week-Switcher driven) + Monthly Deep Clean
   + Room-by-Room + Supplies, Goals & Notes
   ========================================================= */

import {
  CLEANING_ROOMS,
  DEFAULT_CLEANING_SUPPLIES,
  STORAGE_KEYS,
  SVG_ICONS,
  TIMING_MS,
  WEEK_SHORT_MON_FIRST,
  YEAR_BOUNDS,
} from "../config/constants.js";
import * as api from "../services/api.js";
import {
  byId,
  dateKeyOf,
  escapeHtml,
  formatDateKey,
  getPeriodKey,
  getTodayKey,
  getTodayParts,
  pad2,
  parseBoundedYearMonth,
  qsa,
  readStorageJson,
  showToast,
  writeStorageJson,
} from "../utils/helpers.js";

const DAILY_ICONS = Object.freeze(["🛏️", "🍽️", "🧽", "🧹", "🧺", "🗑️", "👕", "✨"]);
const WEEKLY_ICONS = Object.freeze(["🌀", "🚿", "🛏️", "🧺", "📦"]);
const ROOM_ICONS = Object.freeze({
  kitchen: "🍳",
  bathroom: "🧽",
  bedroom: "🛏️",
  living_room: "🛋️",
});

// ---------------------------------------------------------
// Pure Date / Week & Completion Key Helpers
// ---------------------------------------------------------
function completionKey(cleaningId, periodType, periodStart) {
  return `${cleaningId}|${periodType}|${periodStart}`;
}

function getMonthWeeks(year, month) {
  const firstOfMonth = new Date(year, month - 1, 1);
  const lastOfMonth = new Date(year, month, 0);
  const mondayOffset = firstOfMonth.getDay() === 0 ? -6 : 1 - firstOfMonth.getDay();

  const cursor = new Date(firstOfMonth);
  cursor.setDate(firstOfMonth.getDate() + mondayOffset);

  const weeks = [];
  let idx = 0;
  while (cursor <= lastOfMonth) {
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(cursor);
      d.setDate(cursor.getDate() + i);
      days.push({
        key: dateKeyOf(d),
        shortLabel: WEEK_SHORT_MON_FIRST[i],
        dayNum: d.getDate(),
        monthNum: d.getMonth() + 1,
      });
    }
    weeks.push({
      index: idx,
      label: `Tuần ${idx + 1}`,
      mondayKey: days[0].key,
      sundayKey: days[6].key,
      days,
    });
    cursor.setDate(cursor.getDate() + 7);
    idx++;
  }

  return weeks;
}

function findWeekIndexForDate(weeks, dateKey) {
  const found = weeks.findIndex((w) => w.mondayKey <= dateKey && dateKey <= w.sundayKey);
  return found !== -1 ? found : 0;
}

function formatShortDayMonth(dateKey) {
  const [, m, d] = String(dateKey).split("-");
  return `${d}/${m}`;
}

function loadCleaningExtras() {
  const saved = readStorageJson(STORAGE_KEYS.CLEANING_EXTRAS, null);
  return {
    supplies: Array.isArray(saved?.supplies) ? saved.supplies : [...DEFAULT_CLEANING_SUPPLIES],
    goalMinutes: saved?.goalMinutes ?? "",
    goalDeepCount: saved?.goalDeepCount ?? "",
    goalMotto: saved?.goalMotto ?? "",
    notesByPeriod: saved?.notesByPeriod && typeof saved.notesByPeriod === "object"
      ? saved.notesByPeriod
      : {},
  };
}

function mapDbCleaningTask(row) {
  return {
    cleaningId: Number(row.cleaning_id),
    userId: Number(row.user_id),
    title: row.title || "",
    frequency: row.frequency || "daily",
    room: row.room ? String(row.room).trim().toLowerCase() : null,
    isDone: Boolean(row.is_done),
  };
}

// ---------------------------------------------------------
// DOM Cache
// ---------------------------------------------------------
function collectCleaningDom() {
  return {
    todayBtn: byId("cleaningTodayBtn"),
    activeYearDisplay: byId("activeYearDisplay"),
    prevYearBtn: byId("prevYearBtn"),
    nextYearBtn: byId("nextYearBtn"),
    monthTabBtns: qsa("#cleaningMonthTabsBar .tab-btn"),
    weekRangeLabel: byId("cleaningWeekRangeLabel"),
    prevWeekBtn: byId("prevWeekBtn"),
    nextWeekBtn: byId("nextWeekBtn"),
    weekPillsEl: byId("cleaningWeekPills"),
    dailyProgressEl: byId("cleaningDailyProgress"),
    dailyTableEl: byId("cleaningDailyTable"),
    addDailyForm: byId("addDailyCleaningForm"),
    newDailyInput: byId("newDailyCleaningInput"),
    weeklyProgressEl: byId("cleaningWeeklyProgress"),
    weeklyListEl: byId("cleaningWeeklyList"),
    addWeeklyForm: byId("addWeeklyCleaningForm"),
    newWeeklyInput: byId("newWeeklyCleaningInput"),
    weekOfValueEl: byId("cleaningWeekOfValue"),
    weekOfSubEl: byId("cleaningWeekOfSub"),
    monthlyProgressEl: byId("cleaningMonthlyProgress"),
    monthlyListEl: byId("cleaningMonthlyList"),
    addMonthlyForm: byId("addMonthlyCleaningForm"),
    newMonthlyInput: byId("newMonthlyCleaningInput"),
    suppliesListEl: byId("cleaningSuppliesList"),
    addSupplyForm: byId("addSupplyForm"),
    newSupplyInput: byId("newSupplyInput"),
    roomsProgressEl: byId("cleaningRoomsProgress"),
    roomsGridEl: byId("cleaningRoomsGrid"),
    goalMinutesInput: byId("cleaningGoalMinutes"),
    goalDeepCountInput: byId("cleaningGoalDeepCount"),
    goalMottoInput: byId("cleaningGoalMotto"),
    notesInput: byId("cleaningNotesInput"),
    notesSavedPill: byId("cleaningNotesSavedPill"),
  };
}

// ---------------------------------------------------------
// Main Cleaning Controller
// ---------------------------------------------------------
export function initCleaningPage() {
  const today = getTodayParts();
  const todayKey = getTodayKey();
  const urlParams = new URLSearchParams(window.location.search);
  const initialPeriod = parseBoundedYearMonth(urlParams, today.year, today.month);
  const initialWeeks = getMonthWeeks(initialPeriod.year, initialPeriod.month);
  const dom = collectCleaningDom();

  const state = {
    currentUserId: null,
    activeYear: initialPeriod.year,
    activeMonth: initialPeriod.month,
    monthWeeks: initialWeeks,
    activeWeekIndex:
      initialPeriod.year === today.year && initialPeriod.month === today.month
        ? findWeekIndexForDate(initialWeeks, todayKey)
        : 0,
    tasks: [],
    completionSet: new Set(),
    extras: loadCleaningExtras(),
    periodLoadSeq: 0,
    notesSavedTimer: null,
  };

  const saveExtras = () => writeStorageJson(STORAGE_KEYS.CLEANING_EXTRAS, state.extras);

  function getActiveWeek() {
    return state.monthWeeks[state.activeWeekIndex] || state.monthWeeks[0];
  }

  function getMonthStartKey() {
    return formatDateKey(state.activeYear, state.activeMonth, 1);
  }

  function isCompleted(cleaningId, periodType, periodStart) {
    return state.completionSet.has(completionKey(cleaningId, periodType, periodStart));
  }

  // --- Filtered Task Buckets ---
  function getDailyTasks() {
    return state.tasks.filter((t) => t.frequency === "daily" && !t.room);
  }

  function getWeeklyTasks() {
    return state.tasks.filter((t) => t.frequency === "weekly" && !t.room);
  }

  function getMonthlyTasks() {
    return state.tasks.filter((t) => t.frequency === "monthly" && !t.room);
  }

  function getRoomTasks(roomId) {
    return state.tasks.filter((t) => t.room === roomId);
  }

  // --- Render Functions ---
  function renderHeaderAndWeekBar() {
    const activeWeek = getActiveWeek();
    const isViewingTodayWeek =
      state.activeYear === today.year &&
      state.activeMonth === today.month &&
      activeWeek &&
      activeWeek.mondayKey <= todayKey &&
      todayKey <= activeWeek.sundayKey;

    if (dom.activeYearDisplay) dom.activeYearDisplay.textContent = String(state.activeYear);
    if (dom.prevYearBtn) dom.prevYearBtn.disabled = state.activeYear <= YEAR_BOUNDS.MIN;
    if (dom.nextYearBtn) dom.nextYearBtn.disabled = state.activeYear >= YEAR_BOUNDS.MAX;
    if (dom.todayBtn) {
      dom.todayBtn.textContent = isViewingTodayWeek ? "Hôm nay ✓" : "Hôm nay";
      dom.todayBtn.classList.toggle("is-today-active", Boolean(isViewingTodayWeek));
    }

    dom.monthTabBtns.forEach((btn) => {
      const m = Number(btn.dataset.month);
      const isActive = m === state.activeMonth;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-selected", String(isActive));
    });

    if (activeWeek) {
      const rangeText = `${formatShortDayMonth(activeWeek.mondayKey)} – ${formatShortDayMonth(activeWeek.sundayKey)}/${state.activeYear}`;
      if (dom.weekRangeLabel) {
        dom.weekRangeLabel.textContent = `${activeWeek.label} · ${rangeText}`;
      }
      if (dom.weekOfValueEl) {
        dom.weekOfValueEl.textContent = `${formatShortDayMonth(activeWeek.mondayKey)} – ${formatShortDayMonth(activeWeek.sundayKey)}`;
      }
      if (dom.weekOfSubEl) {
        dom.weekOfSubEl.textContent = `${activeWeek.label} · Tháng ${pad2(state.activeMonth)}/${state.activeYear}`;
      }
    }

    if (dom.weekPillsEl) {
      dom.weekPillsEl.innerHTML = state.monthWeeks
        .map(
          (w, idx) => `
          <button type="button" class="cleaning-week-pill ${idx === state.activeWeekIndex ? "active" : ""}"
            role="tab" aria-selected="${idx === state.activeWeekIndex}" data-week-idx="${idx}"
            title="${formatShortDayMonth(w.mondayKey)} – ${formatShortDayMonth(w.sundayKey)}">
            ${w.label}
          </button>
        `
        )
        .join("");
    }
  }

  function renderDailyChecklist() {
    if (!dom.dailyTableEl) return;
    const activeWeek = getActiveWeek();
    const dailyTasks = getDailyTasks();

    let doneChecks = 0;
    const totalChecks = dailyTasks.length * 7;

    const headerCols = activeWeek.days
      .map(
        (d) => `
        <div class="cleaning-daily-day-col ${d.key === todayKey ? "is-today" : ""}" title="${d.key}">
          <span>${d.shortLabel}</span>
          <small>${pad2(d.dayNum)}</small>
        </div>
      `
      )
      .join("");

    let rowsHtml = "";
    if (dailyTasks.length === 0) {
      rowsHtml = `<div class="cleaning-empty-inline">Chưa có việc dọn hàng ngày nào. Thêm việc đầu tiên ở bên dưới nhé!</div>`;
    } else {
      rowsHtml = dailyTasks
        .map((task, idx) => {
          const icon = DAILY_ICONS[idx % DAILY_ICONS.length];
          const checksHtml = activeWeek.days
            .map((d) => {
              const checked = isCompleted(task.cleaningId, "day", d.key);
              if (checked) doneChecks++;
              return `
                <button type="button" class="cleaning-check-box ${checked ? "is-checked" : ""}"
                  data-toggle-cleaning="${task.cleaningId}" data-period-type="day" data-period-start="${d.key}"
                  aria-pressed="${checked}" title="${escapeHtml(task.title)} · ${d.shortLabel} (${formatShortDayMonth(d.key)})">
                  ${SVG_ICONS.CHECK_WHITE_SM}
                </button>
              `;
            })
            .join("");

          return `
            <div class="cleaning-daily-row">
              <div class="cleaning-task-name-cell">
                <span class="cleaning-mini-icon" aria-hidden="true">${icon}</span>
                <span class="cleaning-task-label">${escapeHtml(task.title)}</span>
              </div>
              ${checksHtml}
              <button type="button" class="cleaning-del-btn" data-delete-cleaning="${task.cleaningId}"
                title="Xóa công việc" aria-label="Xóa ${escapeHtml(task.title)}">×</button>
            </div>
          `;
        })
        .join("");
    }

    if (dom.dailyProgressEl) {
      dom.dailyProgressEl.textContent = `${doneChecks}/${totalChecks}`;
    }

    dom.dailyTableEl.innerHTML = `
      <div class="cleaning-daily-head">
        <span class="cleaning-grid-head-label"></span>
        ${headerCols}
        <span></span>
      </div>
      ${rowsHtml}
    `;
  }

  function renderWeeklyChecklist() {
    if (!dom.weeklyListEl) return;
    const activeWeek = getActiveWeek();
    const weeklyTasks = getWeeklyTasks();
    let doneCount = 0;

    if (weeklyTasks.length === 0) {
      dom.weeklyListEl.innerHTML = `<li class="cleaning-empty-inline">Chưa có việc dọn hàng tuần nào.</li>`;
    } else {
      dom.weeklyListEl.innerHTML = weeklyTasks
        .map((task, idx) => {
          const checked = isCompleted(task.cleaningId, "week", activeWeek.mondayKey);
          if (checked) doneCount++;
          const icon = WEEKLY_ICONS[idx % WEEKLY_ICONS.length];
          return `
            <li class="cleaning-check-row">
              <div class="cleaning-task-name-cell">
                <span class="cleaning-mini-icon" aria-hidden="true">${icon}</span>
                <span class="cleaning-task-label ${checked ? "is-done" : ""}">${escapeHtml(task.title)}</span>
              </div>
              <div class="cleaning-check-row-right">
                <button type="button" class="cleaning-check-box box-pink ${checked ? "is-checked" : ""}"
                  data-toggle-cleaning="${task.cleaningId}" data-period-type="week" data-period-start="${activeWeek.mondayKey}"
                  aria-pressed="${checked}" aria-label="Đánh dấu ${escapeHtml(task.title)}">
                  ${SVG_ICONS.CHECK_WHITE_SM}
                </button>
                <button type="button" class="cleaning-del-btn" data-delete-cleaning="${task.cleaningId}"
                  title="Xóa công việc" aria-label="Xóa ${escapeHtml(task.title)}">×</button>
              </div>
            </li>
          `;
        })
        .join("");
    }

    if (dom.weeklyProgressEl) {
      dom.weeklyProgressEl.textContent = `${doneCount}/${weeklyTasks.length}`;
    }
  }

  function renderMonthlyChecklist() {
    if (!dom.monthlyListEl) return;
    const monthKey = getMonthStartKey();
    const monthlyTasks = getMonthlyTasks();
    let doneCount = 0;

    if (monthlyTasks.length === 0) {
      dom.monthlyListEl.innerHTML = `<li class="cleaning-empty-inline" style="grid-column: 1 / -1;">Chưa có việc tổng vệ sinh tháng nào.</li>`;
    } else {
      dom.monthlyListEl.innerHTML = monthlyTasks
        .map((task) => {
          const checked = isCompleted(task.cleaningId, "month", monthKey);
          if (checked) doneCount++;
          return `
            <li class="cleaning-check-row">
              <div class="cleaning-task-name-cell">
                <button type="button" class="cleaning-check-box box-butter ${checked ? "is-checked" : ""}"
                  data-toggle-cleaning="${task.cleaningId}" data-period-type="month" data-period-start="${monthKey}"
                  aria-pressed="${checked}" aria-label="Đánh dấu ${escapeHtml(task.title)}">
                  ${SVG_ICONS.CHECK_WHITE_SM}
                </button>
                <span class="cleaning-task-label ${checked ? "is-done" : ""}">${escapeHtml(task.title)}</span>
              </div>
              <button type="button" class="cleaning-del-btn" data-delete-cleaning="${task.cleaningId}"
                title="Xóa công việc" aria-label="Xóa ${escapeHtml(task.title)}">×</button>
            </li>
          `;
        })
        .join("");
    }

    if (dom.monthlyProgressEl) {
      dom.monthlyProgressEl.textContent = `${doneCount}/${monthlyTasks.length}`;
    }
  }

  function renderRoomsChecklist() {
    if (!dom.roomsGridEl) return;
    const monthKey = getMonthStartKey();
    let totalTasks = 0;
    let doneTasks = 0;

    dom.roomsGridEl.innerHTML = CLEANING_ROOMS.map((room) => {
      const items = getRoomTasks(room.id);
      totalTasks += items.length;

      const itemsHtml =
        items.length === 0
          ? `<li class="cleaning-empty-inline">Chưa có việc</li>`
          : items
            .map((task) => {
              const checked = isCompleted(task.cleaningId, "month", monthKey);
              if (checked) doneTasks++;
              return `
                  <li class="cleaning-room-item">
                    <button type="button" class="cleaning-check-box box-sky ${checked ? "is-checked" : ""}"
                      data-toggle-cleaning="${task.cleaningId}" data-period-type="month" data-period-start="${monthKey}"
                      aria-pressed="${checked}" aria-label="Đánh dấu ${escapeHtml(task.title)}">
                      ${SVG_ICONS.CHECK_WHITE_SM}
                    </button>
                    <span class="cleaning-task-label ${checked ? "is-done" : ""}">${escapeHtml(task.title)}</span>
                    <button type="button" class="cleaning-del-btn" data-delete-cleaning="${task.cleaningId}"
                      title="Xóa công việc" aria-label="Xóa ${escapeHtml(task.title)}">×</button>
                  </li>
                `;
            })
            .join("");

      return `
        <div class="cleaning-room-col ${room.cls}">
          <div class="cleaning-room-ribbon">
            <span aria-hidden="true">${ROOM_ICONS[room.id] || "✨"}</span>
            <span>${room.label}</span>
          </div>
          <ul class="cleaning-room-list">${itemsHtml}</ul>
          <form class="cleaning-room-add-form" data-add-room-form="${room.id}" autocomplete="off">
            <input type="text" class="cleaning-room-add-input" placeholder="+ ${room.viLabel}..." maxlength="100" />
            <button type="submit" class="cleaning-room-add-btn" aria-label="Thêm việc cho ${room.viLabel}">+</button>
          </form>
        </div>
      `;
    }).join("");

    if (dom.roomsProgressEl) {
      dom.roomsProgressEl.textContent = `${doneTasks}/${totalTasks}`;
    }
  }

  function renderExtras() {
    if (dom.suppliesListEl) {
      if (state.extras.supplies.length === 0) {
        dom.suppliesListEl.innerHTML = `<li class="cleaning-empty-inline">Chưa có dụng cụ nào.</li>`;
      } else {
        dom.suppliesListEl.innerHTML = state.extras.supplies
          .map(
            (item, idx) => `
            <li class="cleaning-supply-item">
              <span class="cleaning-supply-bullet">${escapeHtml(item)}</span>
              <button type="button" class="cleaning-del-btn" data-del-supply="${idx}" title="Xóa dụng cụ"
                aria-label="Xóa ${escapeHtml(item)}">×</button>
            </li>
          `
          )
          .join("");
      }
    }

    if (dom.goalMinutesInput && document.activeElement !== dom.goalMinutesInput) {
      dom.goalMinutesInput.value = state.extras.goalMinutes;
    }
    if (dom.goalDeepCountInput && document.activeElement !== dom.goalDeepCountInput) {
      dom.goalDeepCountInput.value = state.extras.goalDeepCount;
    }
    if (dom.goalMottoInput && document.activeElement !== dom.goalMottoInput) {
      dom.goalMottoInput.value = state.extras.goalMotto;
    }

    const periodKey = getPeriodKey(state.activeYear, state.activeMonth);
    if (dom.notesInput && document.activeElement !== dom.notesInput) {
      dom.notesInput.value = state.extras.notesByPeriod[periodKey] || "";
    }
  }

  function renderAll() {
    renderHeaderAndWeekBar();
    renderDailyChecklist();
    renderWeeklyChecklist();
    renderMonthlyChecklist();
    renderRoomsChecklist();
    renderExtras();
  }

  // --- Supabase Loading & Mutations ---
  async function loadPeriodData(year, month, targetWeekIndex = null) {
    const seq = ++state.periodLoadSeq;
    state.activeYear = year;
    state.activeMonth = month;
    state.monthWeeks = getMonthWeeks(year, month);

    if (targetWeekIndex === "last") {
      state.activeWeekIndex = state.monthWeeks.length - 1;
    } else if (typeof targetWeekIndex === "number") {
      state.activeWeekIndex = Math.max(0, Math.min(state.monthWeeks.length - 1, targetWeekIndex));
    } else if (year === today.year && month === today.month) {
      state.activeWeekIndex = findWeekIndexForDate(state.monthWeeks, todayKey);
    } else {
      state.activeWeekIndex = 0;
    }

    renderAll();

    try {
      if (state.currentUserId == null) {
        state.currentUserId = await api.resolveCurrentUserId(urlParams.get("user_id"));
        if (seq !== state.periodLoadSeq) return;
      }

      if (state.tasks.length === 0) {
        const taskRows = await api.fetchCleaningTasks(state.currentUserId);
        if (seq !== state.periodLoadSeq) return;
        state.tasks = taskRows.map(mapDbCleaningTask);
      }

      const cleaningIds = state.tasks.map((t) => t.cleaningId);
      const firstMonday = state.monthWeeks[0].mondayKey;
      const lastSunday = state.monthWeeks[state.monthWeeks.length - 1].sundayKey;
      const monthStart = getMonthStartKey();
      const rangeStart = firstMonday < monthStart ? firstMonday : monthStart;
      const rangeEnd = lastSunday > monthStart ? lastSunday : monthStart;

      const completionRows = await api.fetchCleaningCompletions(cleaningIds, rangeStart, rangeEnd);
      if (seq !== state.periodLoadSeq) return;

      const nextSet = new Set();
      completionRows.forEach((row) => {
        const pStart = String(row.period_start || "").slice(0, 10);
        nextSet.add(completionKey(row.cleaning_id, row.period_type, pStart));
      });
      state.completionSet = nextSet;
    } catch (_) {
      if (seq !== state.periodLoadSeq) return;
      showToast("Không thể tải dữ liệu Cleaning từ Supabase", TIMING_MS.TOAST_LONG);
    }

    renderAll();
  }

  async function handleAddTask(title, frequency, room = null) {
    const trimmed = String(title || "").trim();
    if (!trimmed) return;
    if (state.currentUserId == null) {
      showToast("Chưa kết nối được tài khoản Supabase", TIMING_MS.TOAST_LONG);
      return;
    }

    try {
      const created = await api.createCleaningTask({
        user_id: state.currentUserId,
        title: trimmed,
        frequency,
        room,
        is_done: false,
      });
      if (created) {
        state.tasks.push(mapDbCleaningTask(created));
        renderAll();
        showToast("Đã thêm công việc dọn dẹp ✓");
      }
    } catch (_) {
      showToast("Thêm công việc thất bại!", TIMING_MS.TOAST_LONG);
    }
  }

  async function handleDeleteTask(cleaningId) {
    if (state.currentUserId == null) return;
    const id = Number(cleaningId);
    const prevTasks = [...state.tasks];
    state.tasks = state.tasks.filter((t) => t.cleaningId !== id);
    renderAll();

    try {
      await api.deleteCleaningTask(id, state.currentUserId);
      showToast("Đã xóa công việc");
    } catch (_) {
      state.tasks = prevTasks;
      renderAll();
      showToast("Xóa công việc thất bại!", TIMING_MS.TOAST_LONG);
    }
  }

  async function handleToggleCompletion(cleaningId, periodType, periodStart) {
    const id = Number(cleaningId);
    const key = completionKey(id, periodType, periodStart);
    const wasChecked = state.completionSet.has(key);

    if (wasChecked) state.completionSet.delete(key);
    else state.completionSet.add(key);
    renderAll();

    try {
      if (wasChecked) {
        await api.removeCleaningCompletion(id, periodType, periodStart);
      } else {
        await api.addCleaningCompletion(id, periodType, periodStart);
      }
    } catch (_) {
      if (wasChecked) state.completionSet.add(key);
      else state.completionSet.delete(key);
      renderAll();
      showToast("Cập nhật trạng thái hoàn thành thất bại!", TIMING_MS.TOAST_LONG);
    }
  }

  // --- Navigation Helpers ---
  function goPrevWeek() {
    if (state.activeWeekIndex > 0) {
      state.activeWeekIndex--;
      renderHeaderAndWeekBar();
      renderDailyChecklist();
      renderWeeklyChecklist();
      return;
    }

    let prevYear = state.activeYear;
    let prevMonth = state.activeMonth - 1;
    if (prevMonth < 1) {
      if (prevYear <= YEAR_BOUNDS.MIN) return;
      prevYear--;
      prevMonth = 12;
    }
    loadPeriodData(prevYear, prevMonth, "last");
  }

  function goNextWeek() {
    if (state.activeWeekIndex < state.monthWeeks.length - 1) {
      state.activeWeekIndex++;
      renderHeaderAndWeekBar();
      renderDailyChecklist();
      renderWeeklyChecklist();
      return;
    }

    let nextYear = state.activeYear;
    let nextMonth = state.activeMonth + 1;
    if (nextMonth > 12) {
      if (nextYear >= YEAR_BOUNDS.MAX) return;
      nextYear++;
      nextMonth = 1;
    }
    loadPeriodData(nextYear, nextMonth, 0);
  }

  // --- Event Bindings ---
  function bindNavigationEvents() {
    dom.todayBtn?.addEventListener("click", () => {
      const todayWeeks = getMonthWeeks(today.year, today.month);
      const todayWeekIdx = findWeekIndexForDate(todayWeeks, todayKey);
      loadPeriodData(today.year, today.month, todayWeekIdx);
    });

    dom.prevYearBtn?.addEventListener("click", () => {
      if (state.activeYear <= YEAR_BOUNDS.MIN) return;
      loadPeriodData(state.activeYear - 1, 12);
    });

    dom.nextYearBtn?.addEventListener("click", () => {
      if (state.activeYear >= YEAR_BOUNDS.MAX) return;
      loadPeriodData(state.activeYear + 1, 1);
    });

    dom.monthTabBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextMonth = Number(btn.dataset.month);
        if (nextMonth === state.activeMonth) return;
        loadPeriodData(state.activeYear, nextMonth);
      });
    });

    dom.prevWeekBtn?.addEventListener("click", goPrevWeek);
    dom.nextWeekBtn?.addEventListener("click", goNextWeek);

    dom.weekPillsEl?.addEventListener("click", (e) => {
      const pill = e.target.closest("[data-week-idx]");
      if (!pill) return;
      const idx = Number(pill.dataset.weekIdx);
      if (idx === state.activeWeekIndex) return;
      state.activeWeekIndex = idx;
      renderHeaderAndWeekBar();
      renderDailyChecklist();
      renderWeeklyChecklist();
    });
  }

  function bindChecklistEvents() {
    document.querySelector(".cleaning-main")?.addEventListener("click", (e) => {
      const toggleBtn = e.target.closest("[data-toggle-cleaning]");
      if (toggleBtn) {
        handleToggleCompletion(
          toggleBtn.dataset.toggleCleaning,
          toggleBtn.dataset.periodType,
          toggleBtn.dataset.periodStart
        );
        return;
      }

      const delBtn = e.target.closest("[data-delete-cleaning]");
      if (delBtn) {
        handleDeleteTask(delBtn.dataset.deleteCleaning);
        return;
      }

      const delSupplyBtn = e.target.closest("[data-del-supply]");
      if (delSupplyBtn) {
        const idx = Number(delSupplyBtn.dataset.delSupply);
        state.extras.supplies.splice(idx, 1);
        saveExtras();
        renderExtras();
      }
    });

    dom.addDailyForm?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const val = dom.newDailyInput.value.trim();
      if (!val) return;
      dom.newDailyInput.value = "";
      await handleAddTask(val, "daily", null);
    });

    dom.addWeeklyForm?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const val = dom.newWeeklyInput.value.trim();
      if (!val) return;
      dom.newWeeklyInput.value = "";
      await handleAddTask(val, "weekly", null);
    });

    dom.addMonthlyForm?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const val = dom.newMonthlyInput.value.trim();
      if (!val) return;
      dom.newMonthlyInput.value = "";
      await handleAddTask(val, "monthly", null);
    });

    dom.roomsGridEl?.addEventListener("submit", async (e) => {
      const form = e.target.closest("[data-add-room-form]");
      if (!form) return;
      e.preventDefault();
      const input = form.querySelector(".cleaning-room-add-input");
      const val = (input?.value || "").trim();
      if (!val) return;
      input.value = "";
      await handleAddTask(val, "monthly", form.dataset.addRoomForm);
    });
  }

  function bindExtrasEvents() {
    dom.addSupplyForm?.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = dom.newSupplyInput.value.trim();
      if (!val) return;
      state.extras.supplies.push(val);
      dom.newSupplyInput.value = "";
      saveExtras();
      renderExtras();
    });

    dom.goalMinutesInput?.addEventListener("input", () => {
      state.extras.goalMinutes = dom.goalMinutesInput.value;
      saveExtras();
    });

    dom.goalDeepCountInput?.addEventListener("input", () => {
      state.extras.goalDeepCount = dom.goalDeepCountInput.value;
      saveExtras();
    });

    dom.goalMottoInput?.addEventListener("input", () => {
      state.extras.goalMotto = dom.goalMottoInput.value;
      saveExtras();
    });

    dom.notesInput?.addEventListener("input", () => {
      const periodKey = getPeriodKey(state.activeYear, state.activeMonth);
      state.extras.notesByPeriod[periodKey] = dom.notesInput.value;
      saveExtras();
      if (dom.notesSavedPill) {
        dom.notesSavedPill.textContent = "Đã lưu ✓";
        clearTimeout(state.notesSavedTimer);
        state.notesSavedTimer = setTimeout(() => {
          if (dom.notesSavedPill) dom.notesSavedPill.textContent = "Tự động lưu";
        }, TIMING_MS.SAVED_BADGE);
      }
    });
  }

  bindNavigationEvents();
  bindChecklistEvents();
  bindExtrasEvents();
  loadPeriodData(state.activeYear, state.activeMonth, state.activeWeekIndex);
}
