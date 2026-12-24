/* =========================================================
   Life Audit — Sleep Tracker Component (sleep.html)
   Monthly Sleep Hours Line Chart + 24h Dotted Multi-Interval
   Sleep Tracker (17:00 -> 16:00) backed by public.sleep
   ========================================================= */

import {
  TIMING_MS,
  YEAR_BOUNDS,
} from "../config/constants.js";
import * as api from "../services/api.js";
import {
  byId,
  escapeHtml,
  formatDateKey,
  formatFullDateFromKey,
  getDaysInMonth,
  getPeriodKey,
  getTodayParts,
  pad2,
  parseBoundedYearMonth,
  qsa,
  showToast,
} from "../utils/helpers.js";
import { bindModals, closeModal, openModal } from "./modal.js";

// Vertical timeline matches the bullet-journal Sleep Tracker: 17:00 down through 00:00 to 16:00
const SLEEP_HOUR_SLOTS = Object.freeze([
  17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16,
]);

const MIDNIGHT_SLOT_INDEX = 7; // hour 0
const GOOD_SLEEP_TARGET_HOURS = 7;
const CHART_TARGET_HOURS = 8;

// ---------------------------------------------------------
// Pure Time & Interval Conversion Helpers
// ---------------------------------------------------------
function formatAxisHourLabel(hour24, timeFormat) {
  if (timeFormat === "12h") {
    const suffix = hour24 >= 12 ? "PM" : "AM";
    const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
    return `${h12}${suffix}`;
  }
  return String(hour24);
}

function formatClockHour(hour24, timeFormat = "24h") {
  const h = ((Number(hour24) % 24) + 24) % 24;
  if (timeFormat === "12h") {
    const suffix = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:00 ${suffix}`;
  }
  return `${pad2(h)}:00`;
}

function formatIntervalRange(interval, timeFormat = "24h") {
  return `${formatClockHour(interval.sleep_start, timeFormat)} – ${formatClockHour(interval.sleep_end, timeFormat)}`;
}

function slotsToIntervals(slotSet) {
  if (!slotSet || slotSet.size === 0) return [];
  const intervals = [];
  let idx = 0;

  while (idx < SLEEP_HOUR_SLOTS.length) {
    if (!slotSet.has(idx)) {
      idx++;
      continue;
    }
    const startIdx = idx;
    while (idx + 1 < SLEEP_HOUR_SLOTS.length && slotSet.has(idx + 1)) {
      idx++;
    }
    const endIdx = idx;
    const sleepStart = SLEEP_HOUR_SLOTS[startIdx];
    const sleepEnd = (SLEEP_HOUR_SLOTS[endIdx] + 1) % 24;
    intervals.push({
      startIdx,
      endIdx,
      sleep_start: sleepStart,
      sleep_end: sleepEnd,
      total: endIdx - startIdx + 1,
    });
    idx++;
  }

  return intervals;
}

function applyRowToSlotSet(slotSet, row) {
  if (row.sleep_start == null) return;
  const startHour = ((Number(row.sleep_start) % 24) + 24) % 24;
  const startIdx = SLEEP_HOUR_SLOTS.indexOf(startHour);
  if (startIdx === -1) return;

  let duration = Number(row.total) || 0;
  if (duration <= 0 && row.sleep_end != null) {
    const endHour = ((Number(row.sleep_end) % 24) + 24) % 24;
    duration = (endHour - startHour + 24) % 24;
  }
  if (duration <= 0) return;
  const clampedLen = Math.min(24, duration);

  for (let offset = 0; offset < clampedLen; offset++) {
    const slotIdx = startIdx + offset;
    if (slotIdx < SLEEP_HOUR_SLOTS.length) {
      slotSet.add(slotIdx);
    } else {
      slotSet.add(slotIdx % SLEEP_HOUR_SLOTS.length);
    }
  }
}

function mapSleepRowsToMonthSlots(rows, year, month) {
  const daysInMonth = getDaysInMonth(year, month);
  const byDay = {};
  for (let d = 1; d <= daysInMonth; d++) {
    byDay[d] = new Set();
  }

  const prefix = `${year}-${pad2(month)}-`;
  (rows || []).forEach((row) => {
    const dateStr = String(row.sleep_date || "").slice(0, 10);
    if (!dateStr.startsWith(prefix)) return;
    const dayNum = Number(dateStr.slice(8, 10));
    if (dayNum < 1 || dayNum > daysInMonth) return;
    applyRowToSlotSet(byDay[dayNum], row);
  });

  return byDay;
}

function cloneMonthSlots(sourceSlots) {
  const copy = {};
  Object.keys(sourceSlots || {}).forEach((dayKey) => {
    copy[dayKey] = new Set(sourceSlots[dayKey]);
  });
  return copy;
}

function areSlotSetsEqual(setA, setB) {
  const sizeA = setA ? setA.size : 0;
  const sizeB = setB ? setB.size : 0;
  if (sizeA !== sizeB) return false;
  if (sizeA === 0) return true;
  for (const val of setA) {
    if (!setB.has(val)) return false;
  }
  return true;
}

function computeHourRangeSlots(startHour, endHour) {
  const s = ((Number(startHour) % 24) + 24) % 24;
  const e = ((Number(endHour) % 24) + 24) % 24;
  const duration = (e - s + 24) % 24;
  if (duration <= 0) return [];
  const startIdx = SLEEP_HOUR_SLOTS.indexOf(s);
  if (startIdx === -1) return [];

  const slots = [];
  for (let offset = 0; offset < duration; offset++) {
    slots.push((startIdx + offset) % SLEEP_HOUR_SLOTS.length);
  }
  return slots;
}

// ---------------------------------------------------------
// DOM Cache
// ---------------------------------------------------------
function collectSleepDom() {
  return {
    activeYearDisplay: byId("activeYearDisplay"),
    prevYearBtn: byId("prevYearBtn"),
    nextYearBtn: byId("nextYearBtn"),
    monthTabBtns: qsa("#sleepMonthTabsBar .tab-btn"),
    avgHoursEl: byId("sleepAvgHours"),
    loggedDaysEl: byId("sleepLoggedDays"),
    goodDaysEl: byId("sleepGoodDays"),
    monthScriptEl: byId("sleepMonthScript"),
    timeFormatBtns: qsa("#sleepTimeSystemToggle .sleep-time-btn"),
    chartWrap: byId("sleepHoursChartWrap"),
    dragStatusEl: byId("sleepDragStatus"),
    confirmBtn: byId("sleepConfirmBtn"),
    resetBtn: byId("sleepResetBtn"),
    gridTable: byId("sleepGridTable"),
    dayModal: byId("sleepDayModal"),
    dayModalTitle: byId("sleepDayModalTitle"),
    dayModalSubtitle: byId("sleepDayModalSubtitle"),
    dayIntervalsList: byId("sleepDayIntervalsList"),
    addIntervalForm: byId("sleepAddIntervalForm"),
    startSelect: byId("sleepStartSelect"),
    endSelect: byId("sleepEndSelect"),
    clearDayBtn: byId("sleepClearDayBtn"),
  };
}

// ---------------------------------------------------------
// Main Sleep Controller
// ---------------------------------------------------------
export function initSleepPage() {
  const today = getTodayParts();
  const urlParams = new URLSearchParams(window.location.search);
  const initialPeriod = parseBoundedYearMonth(urlParams, today.year, today.month);
  const dom = collectSleepDom();

  const state = {
    currentUserId: null,
    activeYear: initialPeriod.year,
    activeMonth: initialPeriod.month,
    timeFormat: "24h",
    monthlyIdByPeriod: {},
    daySlots: mapSleepRowsToMonthSlots([], initialPeriod.year, initialPeriod.month),
    savedDaySlots: mapSleepRowsToMonthSlots([], initialPeriod.year, initialPeriod.month),
    periodLoadSeq: 0,
    editingDay: null,
    isSavingPending: false,
    drag: {
      active: false,
      day: null,
      mode: "add",
      lastSlotIdx: null,
      changed: false,
    },
  };

  function getDirtyDays() {
    const daysInMonth = getDaysInMonth(state.activeYear, state.activeMonth);
    const dirty = [];
    for (let d = 1; d <= daysInMonth; d++) {
      if (!areSlotSetsEqual(state.daySlots[d], state.savedDaySlots[d])) {
        dirty.push(d);
      }
    }
    return dirty;
  }

  function renderPendingControls() {
    const dirtyDays = getDirtyDays();
    const hasPending = dirtyDays.length > 0;
    if (dom.confirmBtn) {
      dom.confirmBtn.hidden = !hasPending;
      dom.confirmBtn.disabled = state.isSavingPending;
      dom.confirmBtn.textContent = state.isSavingPending ? "Đang lưu..." : "Xác nhận";
    }
    if (dom.resetBtn) {
      dom.resetBtn.hidden = !hasPending;
      dom.resetBtn.disabled = state.isSavingPending;
    }
  }

  function getActivePeriodKey() {
    return getPeriodKey(state.activeYear, state.activeMonth);
  }

  function getDayTotalHours(day) {
    return state.daySlots[day] ? state.daySlots[day].size : 0;
  }

  // --- Supabase Sync ---
  async function ensureSleepMonthlyId(year, month) {
    const key = getPeriodKey(year, month);
    if (state.monthlyIdByPeriod[key] != null) return state.monthlyIdByPeriod[key];
    if (state.currentUserId == null) return null;

    const existing = await api.fetchMonthlyByPeriod(state.currentUserId, year, month);
    if (existing) {
      state.monthlyIdByPeriod[key] = existing.monthly_id;
      return existing.monthly_id;
    }

    const createdId = await api.createMonthly(state.currentUserId, year, month);
    if (createdId != null) state.monthlyIdByPeriod[key] = createdId;
    return createdId;
  }

  async function persistDaySleep(day) {
    const year = state.activeYear;
    const month = state.activeMonth;
    const sleepDate = formatDateKey(year, month, day);
    const intervals = slotsToIntervals(state.daySlots[day]);

    if (state.currentUserId == null) {
      showToast("Chưa kết nối được tài khoản Supabase", TIMING_MS.TOAST_LONG);
      return;
    }

    try {
      const monthlyId = await ensureSleepMonthlyId(year, month);
      if (monthlyId == null) return false;
      await api.replaceSleepRecordsForDate(monthlyId, sleepDate, intervals);
      state.savedDaySlots[day] = new Set(state.daySlots[day]);
      return true;
    } catch (_) {
      showToast("Không thể lưu dữ liệu giấc ngủ lên Supabase", TIMING_MS.TOAST_LONG);
      return false;
    }
  }

  async function handleConfirmPending() {
    if (state.isSavingPending) return;
    const dirtyDays = getDirtyDays();
    if (dirtyDays.length === 0) return;

    if (state.currentUserId == null) {
      showToast("Chưa kết nối được tài khoản Supabase", TIMING_MS.TOAST_LONG);
      return;
    }

    state.isSavingPending = true;
    renderPendingControls();

    try {
      const monthlyId = await ensureSleepMonthlyId(state.activeYear, state.activeMonth);
      if (monthlyId == null) return;

      await Promise.all(
        dirtyDays.map((day) => {
          const sleepDate = formatDateKey(state.activeYear, state.activeMonth, day);
          const intervals = slotsToIntervals(state.daySlots[day]);
          return api.replaceSleepRecordsForDate(monthlyId, sleepDate, intervals);
        })
      );

      state.savedDaySlots = cloneMonthSlots(state.daySlots);
      if (dom.dragStatusEl) {
        dom.dragStatusEl.textContent = "Đã lưu thay đổi ✓";
      }
      showToast("Đã lưu khoảng thời gian ngủ ✓");
    } catch (_) {
      showToast("Không thể lưu dữ liệu giấc ngủ lên Supabase", TIMING_MS.TOAST_LONG);
    } finally {
      state.isSavingPending = false;
      renderPendingControls();
    }
  }

  function handleResetPending() {
    if (state.isSavingPending) return;
    state.daySlots = cloneMonthSlots(state.savedDaySlots);
    if (dom.dragStatusEl) {
      dom.dragStatusEl.textContent = "Sẵn sàng ghi nhận";
    }
    renderAll();
    showToast("Đã đặt lại các thay đổi chưa lưu", TIMING_MS.TOAST_SHORT);
  }

  async function loadPeriodData(year, month) {
    const seq = ++state.periodLoadSeq;
    state.activeYear = year;
    state.activeMonth = month;
    const emptySlots = mapSleepRowsToMonthSlots([], year, month);
    state.daySlots = cloneMonthSlots(emptySlots);
    state.savedDaySlots = cloneMonthSlots(emptySlots);
    if (dom.dragStatusEl) dom.dragStatusEl.textContent = "Sẵn sàng ghi nhận";
    renderAll();

    try {
      if (state.currentUserId == null) {
        state.currentUserId = await api.resolveCurrentUserId(urlParams.get("user_id"));
      }
      const monthlyRow = await api.fetchMonthlyByPeriod(state.currentUserId, year, month);
      if (seq !== state.periodLoadSeq) return;

      const key = getPeriodKey(year, month);
      if (monthlyRow) {
        state.monthlyIdByPeriod[key] = monthlyRow.monthly_id;
        const rows = await api.fetchSleepRecords(monthlyRow.monthly_id);
        if (seq !== state.periodLoadSeq) return;
        const mapped = mapSleepRowsToMonthSlots(rows, year, month);
        state.daySlots = cloneMonthSlots(mapped);
        state.savedDaySlots = cloneMonthSlots(mapped);
      } else {
        delete state.monthlyIdByPeriod[key];
      }
    } catch (_) {
      if (seq !== state.periodLoadSeq) return;
      showToast("Không thể tải dữ liệu giấc ngủ từ Supabase", TIMING_MS.TOAST_LONG);
    }

    renderAll();
  }

  // --- Render Functions ---
  function renderHeaderAndStats() {
    if (dom.activeYearDisplay) dom.activeYearDisplay.textContent = String(state.activeYear);
    if (dom.prevYearBtn) dom.prevYearBtn.disabled = state.activeYear <= YEAR_BOUNDS.MIN;
    if (dom.nextYearBtn) dom.nextYearBtn.disabled = state.activeYear >= YEAR_BOUNDS.MAX;
    if (dom.monthScriptEl) {
      dom.monthScriptEl.textContent = `Tháng ${pad2(state.activeMonth)} · ${state.activeYear}`;
    }

    dom.monthTabBtns.forEach((btn) => {
      const m = Number(btn.dataset.month);
      const active = m === state.activeMonth;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });

    dom.timeFormatBtns.forEach((btn) => {
      const active = btn.dataset.timeFormat === state.timeFormat;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    const daysInMonth = getDaysInMonth(state.activeYear, state.activeMonth);
    let loggedDays = 0;
    let totalHours = 0;
    let goodDays = 0;

    for (let d = 1; d <= daysInMonth; d++) {
      const hrs = getDayTotalHours(d);
      if (hrs > 0) {
        loggedDays++;
        totalHours += hrs;
        if (hrs >= GOOD_SLEEP_TARGET_HOURS) goodDays++;
      }
    }

    const avg = loggedDays > 0 ? (totalHours / loggedDays).toFixed(1).replace(/\.0$/, "") : "0";
    if (dom.avgHoursEl) dom.avgHoursEl.textContent = `${avg}h`;
    if (dom.loggedDaysEl) dom.loggedDaysEl.textContent = `${loggedDays}/${daysInMonth}`;
    if (dom.goodDaysEl) dom.goodDaysEl.textContent = String(goodDays);
  }

  function renderHoursChart() {
    if (!dom.chartWrap) return;
    const daysInMonth = getDaysInMonth(state.activeYear, state.activeMonth);
    const dailyTotals = Array.from({ length: daysInMonth }, (_, i) => getDayTotalHours(i + 1));
    const maxObserved = Math.max(12, ...dailyTotals);
    const yMax = Math.ceil(maxObserved / 4) * 4;

    const width = 920;
    const height = 175;
    const padLeft = 42;
    const padRight = 18;
    const padTop = 18;
    const padBottom = 26;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const xOfDay = (day) =>
      padLeft + ((day - 0.5) / daysInMonth) * plotW;
    const yOfHours = (hrs) =>
      padTop + plotH - (Math.min(yMax, hrs) / yMax) * plotH;

    const yTicks = [0, Math.round(yMax / 3), Math.round((yMax * 2) / 3), yMax];
    const gridLinesSvg = yTicks
      .map((val) => {
        const y = yOfHours(val).toFixed(1);
        return `
          <line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}"
            stroke="#e8e1d5" stroke-width="1" stroke-dasharray="2 3" />
          <text x="${padLeft - 8}" y="${Number(y) + 3.5}" text-anchor="end"
            fill="#8a8177" font-size="10.5" font-weight="700">${val}h</text>
        `;
      })
      .join("");

    const targetY = yOfHours(CHART_TARGET_HOURS).toFixed(1);
    const targetLineSvg = `
      <line x1="${padLeft}" y1="${targetY}" x2="${width - padRight}" y2="${targetY}"
        stroke="#7aa9c9" stroke-width="1.4" stroke-dasharray="5 4" />
    `;

    const xTicksSvg = Array.from({ length: daysInMonth }, (_, i) => {
      const day = i + 1;
      const x = xOfDay(day).toFixed(1);
      const isToday =
        state.activeYear === today.year &&
        state.activeMonth === today.month &&
        day === today.day;
      return `
        <text x="${x}" y="${height - 7}" text-anchor="middle"
          fill="${isToday ? "#26211d" : "#8b8277"}" font-size="10" font-weight="${isToday ? "800" : "600"}">${day}</text>
      `;
    }).join("");

    const loggedPoints = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const hrs = dailyTotals[d - 1];
      if (hrs > 0) {
        loggedPoints.push({ day: d, hrs, x: xOfDay(d), y: yOfHours(hrs) });
      }
    }

    let lineSvg = "";
    let areaSvg = "";
    if (loggedPoints.length >= 2) {
      const polyCoords = loggedPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
      lineSvg = `<polyline points="${polyCoords}" fill="none" stroke="#c84f86" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />`;
      const baseY = yOfHours(0).toFixed(1);
      const areaD = [
        `M ${loggedPoints[0].x.toFixed(1)} ${baseY}`,
        ...loggedPoints.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`),
        `L ${loggedPoints[loggedPoints.length - 1].x.toFixed(1)} ${baseY}`,
        "Z",
      ].join(" ");
      areaSvg = `<path d="${areaD}" fill="url(#sleepRoseGrad)" />`;
    }

    const pointsSvg = loggedPoints
      .map((p) => {
        const intervals = slotsToIntervals(state.daySlots[p.day]);
        const rangeText = intervals.map((iv) => formatIntervalRange(iv, state.timeFormat)).join(", ");
        const tip = `Ngày ${pad2(p.day)}/${pad2(state.activeMonth)} · ${p.hrs} giờ (${rangeText})`;
        return `
          <circle class="sleep-chart-point" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.2"
            fill="#c84f86" stroke="#ffffff" stroke-width="1.8"
            data-chart-day="${p.day}" data-chart-tip="${escapeHtml(tip)}" />
        `;
      })
      .join("");

    dom.chartWrap.innerHTML = `
      <svg class="sleep-chart-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img"
        aria-label="Biểu đồ tổng số giờ ngủ mỗi ngày trong tháng">
        <defs>
          <linearGradient id="sleepRoseGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#c84f86" stop-opacity="0.22" />
            <stop offset="100%" stop-color="#c84f86" stop-opacity="0.01" />
          </linearGradient>
        </defs>
        ${gridLinesSvg}
        ${targetLineSvg}
        ${areaSvg}
        ${lineSvg}
        ${pointsSvg}
        ${xTicksSvg}
      </svg>
      <div class="sleep-chart-tooltip" id="sleepChartTooltip" hidden></div>
    `;
  }

  function renderDottedTrackerGrid() {
    if (!dom.gridTable) return;
    const daysInMonth = getDaysInMonth(state.activeYear, state.activeMonth);
    dom.gridTable.style.setProperty("--sleep-days", String(daysInMonth));

    const isCurrentMonth = state.activeYear === today.year && state.activeMonth === today.month;

    // Header Row: DAY | 1 .. daysInMonth
    let headerCells = `<div class="sleep-grid-corner">DAY</div>`;
    for (let d = 1; d <= daysInMonth; d++) {
      const isToday = isCurrentMonth && d === today.day;
      const hasSleep = getDayTotalHours(d) > 0;
      const cls = ["sleep-day-head-btn"];
      if (isToday) cls.push("is-today");
      if (hasSleep) cls.push("has-sleep");
      headerCells += `
        <button type="button" class="${cls.join(" ")}" data-open-day="${d}"
          title="Bấm để xem hoặc thêm nhiều khoảng giờ ngủ ngày ${pad2(d)}/${pad2(state.activeMonth)}">${d}</button>
      `;
    }

    // 24 Hour Rows: 17 .. 16
    const hourRowsHtml = SLEEP_HOUR_SLOTS.map((hour24, slotIdx) => {
      const rowCls = ["sleep-grid-row", "sleep-hour-row"];
      if (slotIdx === MIDNIGHT_SLOT_INDEX) rowCls.push("is-midnight");

      let cellsHtml = `<div class="sleep-hour-label">${escapeHtml(formatAxisHourLabel(hour24, state.timeFormat))}</div>`;
      for (let d = 1; d <= daysInMonth; d++) {
        const set = state.daySlots[d];
        const isAsleep = Boolean(set && set.has(slotIdx));
        const prevAsleep = Boolean(set && set.has(slotIdx - 1));
        const nextAsleep = Boolean(set && set.has(slotIdx + 1));

        const cellCls = ["sleep-slot-cell"];
        if (isCurrentMonth && d === today.day) cellCls.push("is-today-col");
        if (isAsleep) {
          cellCls.push("is-asleep");
          if (!prevAsleep) cellCls.push("is-run-start");
          if (!nextAsleep) cellCls.push("is-run-end");
        }

        cellsHtml += `
          <div class="${cellCls.join(" ")}" data-sleep-day="${d}" data-sleep-slot="${slotIdx}"
            role="gridcell" aria-selected="${isAsleep}">
            <span class="sleep-slot-dot" aria-hidden="true"></span>
          </div>
        `;
      }

      return `<div class="${rowCls.join(" ")}" role="row">${cellsHtml}</div>`;
    }).join("");

    // Footer Row: TỔNG | hours per day
    let footerCells = `<div class="sleep-grid-corner">TỔNG</div>`;
    for (let d = 1; d <= daysInMonth; d++) {
      const hrs = getDayTotalHours(d);
      const cls = ["sleep-day-total-cell"];
      if (hrs > 0) cls.push("has-value");
      if (hrs >= GOOD_SLEEP_TARGET_HOURS) cls.push("is-good");
      footerCells += `<div class="${cls.join(" ")}" data-total-day="${d}">${hrs > 0 ? `${hrs}h` : "—"}</div>`;
    }

    dom.gridTable.innerHTML = `
      <div class="sleep-grid-row sleep-grid-header-row" role="row">${headerCells}</div>
      ${hourRowsHtml}
      <div class="sleep-grid-row sleep-grid-footer-row" role="row">${footerCells}</div>
    `;
  }

  function updateDragStatusForDay(day) {
    if (!dom.dragStatusEl) return;
    const intervals = slotsToIntervals(state.daySlots[day]);
    if (intervals.length === 0) {
      dom.dragStatusEl.textContent = `Ngày ${pad2(day)}/${pad2(state.activeMonth)} · 0 giờ`;
      return;
    }
    const totalHrs = getDayTotalHours(day);
    const summary = intervals.map((iv) => formatIntervalRange(iv, state.timeFormat)).join(" · ");
    dom.dragStatusEl.textContent = `Ngày ${pad2(day)} · ${totalHrs}h (${summary})`;
  }

  function renderAll() {
    renderHeaderAndStats();
    renderHoursChart();
    renderDottedTrackerGrid();
    renderPendingControls();
  }

  // --- Day Intervals Modal ---
  function populateHourSelects() {
    if (!dom.startSelect || !dom.endSelect) return;
    const optionsHtml = SLEEP_HOUR_SLOTS.map(
      (h) => `<option value="${h}">${escapeHtml(formatClockHour(h, state.timeFormat))}</option>`
    ).join("");
    dom.startSelect.innerHTML = optionsHtml;
    dom.endSelect.innerHTML = optionsHtml;
    dom.startSelect.value = "23";
    dom.endSelect.value = "7";
  }

  function renderDayModalContent() {
    if (state.editingDay == null) return;
    const day = state.editingDay;
    const dateKey = formatDateKey(state.activeYear, state.activeMonth, day);
    const intervals = slotsToIntervals(state.daySlots[day]);
    const totalHrs = getDayTotalHours(day);

    if (dom.dayModalTitle) {
      dom.dayModalTitle.textContent = `Giấc ngủ ngày ${pad2(day)}/${pad2(state.activeMonth)}`;
    }
    if (dom.dayModalSubtitle) {
      dom.dayModalSubtitle.textContent = `${formatFullDateFromKey(dateKey)} · Tổng ${totalHrs} giờ`;
    }

    if (!dom.dayIntervalsList) return;
    if (intervals.length === 0) {
      dom.dayIntervalsList.innerHTML = `<li class="sleep-interval-empty">Chưa có khung giờ ngủ nào trong ngày này.</li>`;
      return;
    }

    dom.dayIntervalsList.innerHTML = intervals
      .map(
        (iv, idx) => `
        <li class="sleep-interval-item">
          <span class="sleep-interval-left">
            <span class="sleep-interval-range">${escapeHtml(formatIntervalRange(iv, state.timeFormat))}</span>
            <span class="sleep-interval-hours">${iv.total} giờ</span>
          </span>
          <button type="button" class="sleep-interval-del-btn" data-remove-interval="${idx}"
            title="Xóa khoảng giờ này" aria-label="Xóa khoảng giờ ngủ">×</button>
        </li>
      `
      )
      .join("");
  }

  function openDayModal(day) {
    state.editingDay = day;
    populateHourSelects();
    renderDayModalContent();
    openModal(dom.dayModal);
  }

  // --- Pointer Paint Logic ---
  function applySlotRangePaint(day, fromIdx, toIdx, mode) {
    const set = state.daySlots[day];
    if (!set) return;
    const minIdx = Math.min(fromIdx, toIdx);
    const maxIdx = Math.max(fromIdx, toIdx);

    for (let i = minIdx; i <= maxIdx; i++) {
      if (mode === "add") {
        if (!set.has(i)) {
          set.add(i);
          state.drag.changed = true;
        }
      } else if (set.has(i)) {
        set.delete(i);
        state.drag.changed = true;
      }
    }

    renderDottedTrackerGrid();
    renderHeaderAndStats();
    renderHoursChart();
    renderPendingControls();
    updateDragStatusForDay(day);
  }

  function finishDrag() {
    if (!state.drag.active) return;
    state.drag.active = false;
    state.drag.day = null;
    state.drag.lastSlotIdx = null;
    state.drag.changed = false;
    renderPendingControls();
  }

  // --- Event Bindings ---
  function bindPeriodEvents() {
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

    dom.timeFormatBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextFormat = btn.dataset.timeFormat;
        if (!nextFormat || nextFormat === state.timeFormat) return;
        state.timeFormat = nextFormat;
        renderAll();
      });
    });
  }

  function bindChartEvents() {
    dom.chartWrap?.addEventListener("mouseover", (e) => {
      const pt = e.target.closest("[data-chart-day]");
      const tipEl = byId("sleepChartTooltip");
      if (!pt || !tipEl) return;

      const wrapRect = dom.chartWrap.getBoundingClientRect();
      const ptRect = pt.getBoundingClientRect();
      tipEl.textContent = pt.dataset.chartTip || "";
      tipEl.style.left = `${ptRect.left - wrapRect.left + ptRect.width / 2}px`;
      tipEl.style.top = `${ptRect.top - wrapRect.top}px`;
      tipEl.hidden = false;
    });

    dom.chartWrap?.addEventListener("mouseout", (e) => {
      if (e.target.closest("[data-chart-day]")) {
        const tipEl = byId("sleepChartTooltip");
        if (tipEl) tipEl.hidden = true;
      }
    });

    dom.chartWrap?.addEventListener("click", (e) => {
      const pt = e.target.closest("[data-chart-day]");
      if (!pt) return;
      openDayModal(Number(pt.dataset.chartDay));
    });
  }

  function bindGridEvents() {
    dom.gridTable?.addEventListener("click", (e) => {
      const dayBtn = e.target.closest("[data-open-day]");
      if (dayBtn) {
        openDayModal(Number(dayBtn.dataset.openDay));
      }
    });

    dom.gridTable?.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      const cell = e.target.closest("[data-sleep-day]");
      if (!cell) return;
      e.preventDefault();

      const day = Number(cell.dataset.sleepDay);
      const slotIdx = Number(cell.dataset.sleepSlot);
      const isCurrentlyAsleep = Boolean(state.daySlots[day]?.has(slotIdx));

      state.drag.active = true;
      state.drag.day = day;
      state.drag.mode = isCurrentlyAsleep ? "remove" : "add";
      state.drag.lastSlotIdx = slotIdx;
      state.drag.changed = false;

      applySlotRangePaint(day, slotIdx, slotIdx, state.drag.mode);
    });

    window.addEventListener("pointermove", (e) => {
      if (!state.drag.active) return;
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const cell = el?.closest?.("[data-sleep-day]");
      if (!cell) return;
      const day = Number(cell.dataset.sleepDay);
      if (day !== state.drag.day) return;

      const slotIdx = Number(cell.dataset.sleepSlot);
      if (slotIdx === state.drag.lastSlotIdx) return;
      applySlotRangePaint(day, state.drag.lastSlotIdx, slotIdx, state.drag.mode);
      state.drag.lastSlotIdx = slotIdx;
    });

    dom.confirmBtn?.addEventListener("click", handleConfirmPending);
    dom.resetBtn?.addEventListener("click", handleResetPending);

    window.addEventListener("pointerup", finishDrag);
    window.addEventListener("pointercancel", finishDrag);
  }

  function bindModalEvents() {
    dom.dayIntervalsList?.addEventListener("click", (e) => {
      const delBtn = e.target.closest("[data-remove-interval]");
      if (!delBtn || state.editingDay == null) return;
      const day = state.editingDay;
      const idx = Number(delBtn.dataset.removeInterval);
      const intervals = slotsToIntervals(state.daySlots[day]);
      const target = intervals[idx];
      if (!target) return;

      for (let i = target.startIdx; i <= target.endIdx; i++) {
        state.daySlots[day].delete(i);
      }
      renderAll();
      renderDayModalContent();
      updateDragStatusForDay(day);
      persistDaySleep(day).then(() => renderPendingControls());
      showToast("Đã xóa khoảng giờ ngủ");
    });

    dom.addIntervalForm?.addEventListener("submit", (e) => {
      e.preventDefault();
      if (state.editingDay == null) return;
      const day = state.editingDay;
      const startHour = Number(dom.startSelect.value);
      const endHour = Number(dom.endSelect.value);
      const slots = computeHourRangeSlots(startHour, endHour);

      if (slots.length === 0) {
        showToast("Giờ thức dậy phải khác giờ bắt đầu ngủ", TIMING_MS.TOAST_SHORT);
        return;
      }

      slots.forEach((slotIdx) => state.daySlots[day].add(slotIdx));
      renderAll();
      renderDayModalContent();
      updateDragStatusForDay(day);
      persistDaySleep(day).then(() => renderPendingControls());
      showToast("Đã thêm khung giờ ngủ ✓");
    });

    dom.clearDayBtn?.addEventListener("click", () => {
      if (state.editingDay == null) return;
      const day = state.editingDay;
      state.daySlots[day].clear();
      renderAll();
      renderDayModalContent();
      updateDragStatusForDay(day);
      persistDaySleep(day).then(() => renderPendingControls());
      showToast(`Đã xóa dữ liệu giấc ngủ ngày ${pad2(day)}/${pad2(state.activeMonth)}`);
    });

    bindModals({
      modals: [dom.dayModal],
    });
  }

  bindPeriodEvents();
  bindChartEvents();
  bindGridEvents();
  bindModalEvents();
  loadPeriodData(state.activeYear, state.activeMonth);
}
