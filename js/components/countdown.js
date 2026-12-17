/* =========================================================
   Life Audit — Countdown & Daily Tracker Component
   ========================================================= */

import {
  STORAGE_KEYS,
  SVG_ICONS,
  TIMING_MS,
  YEAR_BOUNDS,
} from "../config/constants.js";
import * as api from "../services/api.js";
import {
  byId,
  escapeHtml,
  formatDateKey,
  formatShortWeekdayDate,
  getDaysInMonth,
  getPeriodKey,
  getTodayParts,
  pad2,
  parseBoundedYearMonth,
  qs,
  qsa,
  readStorageJson,
  showToast,
  splitDurationMs,
  toLocalDateKeyFromTimestamp,
  toLocalIsoTimestamp,
  writeStorageJson,
} from "../utils/helpers.js";

// ---------------------------------------------------------
// Pure Domain Calculations
// ---------------------------------------------------------
function buildMonthsForYear(year) {
  return Array.from({ length: 12 }, (_, idx) => {
    const num = idx + 1;
    return {
      index: idx,
      num,
      code: `M${pad2(num)}`,
      label: `Tháng ${pad2(num)}`,
      days: getDaysInMonth(year, num),
    };
  });
}

function loadCountdownState() {
  const parsed = readStorageJson(STORAGE_KEYS.COUNTDOWN, null);
  if (parsed && typeof parsed === "object") {
    return {
      checked: parsed.checked || {},
      notes: parsed.notes || {},
    };
  }
  return { checked: {}, notes: {} };
}

function countCheckedInMonth(checkedMap, year, monthObj) {
  let count = 0;
  for (let d = 1; d <= monthObj.days; d++) {
    if (checkedMap[formatDateKey(year, monthObj.num, d)]) count++;
  }
  return count;
}

function countCheckedInYear(checkedMap, year, months) {
  return months.reduce((sum, m) => sum + countCheckedInMonth(checkedMap, year, m), 0);
}

function getDayStatus(data, year, monthNum, dayNum) {
  const key = formatDateKey(year, monthNum, dayNum);
  const today = getTodayParts();
  const cellMidnight = new Date(year, monthNum - 1, dayNum).getTime();
  return {
    key,
    isChecked: Boolean(data.checked[key]),
    isToday: cellMidnight === today.midnight,
    isPassed: cellMidnight < today.midnight,
    hasNote: Boolean(data.notes[key] && data.notes[key].trim()),
  };
}

function computeCountdownMeta(year, monthNum) {
  const now = new Date();
  const isYearView = monthNum == null;
  const periodCode = isYearView ? String(year) : `M${pad2(monthNum)}`;

  const startDate = isYearView
    ? new Date(year, 0, 1, 0, 0, 0)
    : new Date(year, monthNum - 1, 1, 0, 0, 0);
  const endDate = isYearView
    ? new Date(year, 11, 31, 23, 59, 59)
    : new Date(year, monthNum - 1, getDaysInMonth(year, monthNum), 23, 59, 59);

  if (now < startDate) {
    const label = isYearView ? `Bắt đầu năm ${year} sau` : `Bắt đầu ${periodCode} sau`;
    return { phase: "upcoming", label, ...splitDurationMs(startDate.getTime() - now.getTime()) };
  }

  if (now <= endDate) {
    const label = isYearView ? `Còn lại trong năm ${year}` : `Còn lại trong ${periodCode}`;
    return { phase: "active", label, ...splitDurationMs(endDate.getTime() - now.getTime()) };
  }

  return {
    phase: "ended",
    label: isYearView ? `Năm ${year} đã hoàn tất` : `${periodCode}/${year} đã kết thúc`,
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
  };
}

function buildClockStripHtml() {
  return `
    <div class="live-clock-strip" id="liveClockStrip" aria-live="off">
      <div class="clock-unit">
        <span class="clock-unit-value" data-clock="days">--</span>
        <span class="clock-unit-label" data-clock-caption>Ngày countdown</span>
      </div>
      <div class="clock-unit">
        <span class="clock-unit-value" data-clock="hours">--</span>
        <span class="clock-unit-label">Giờ</span>
      </div>
      <div class="clock-unit">
        <span class="clock-unit-value" data-clock="minutes">--</span>
        <span class="clock-unit-label">Phút</span>
      </div>
      <div class="clock-unit">
        <span class="clock-unit-value" data-clock="seconds">--</span>
        <span class="clock-unit-label">Giây</span>
      </div>
    </div>
  `;
}

function getDefaultNoteDay(year, month) {
  const today = getTodayParts();
  if (month != null && year === today.year && month === today.month) {
    return today.day;
  }
  return 1;
}

// ---------------------------------------------------------
// Main Countdown Controller
// ---------------------------------------------------------
export function initCountdownPage() {
  const todayInfo = getTodayParts();
  const urlParams = new URLSearchParams(window.location.search);
  const initialPeriod = parseBoundedYearMonth(urlParams, todayInfo.year, todayInfo.month);
  const monthParam = parseInt(urlParams.get("month"), 10);
  const hasExplicitMonthParam = !Number.isNaN(monthParam) && monthParam >= 1 && monthParam <= 12;

  const dom = {
    activeYearDisplay: byId("activeYearDisplay"),
    prevYearBtn: byId("prevYearBtn"),
    nextYearBtn: byId("nextYearBtn"),
    monthTabBtns: qsa("#monthTabsBar .tab-btn"),
    gridEl: byId("trackingCardsGrid"),
  };

  let activeYear = initialPeriod.year;
  let activeMonth = hasExplicitMonthParam ? initialPeriod.month : null; // 1..12 or null (All)
  let selectedNoteDay = getDefaultNoteDay(activeYear, activeMonth);
  let data = loadCountdownState();
  let currentUserId = null;
  let trackingIdByPeriod = {};
  let checkinIdByDateKey = {};
  let yearLoadSeq = 0;

  const saveState = () => writeStorageJson(STORAGE_KEYS.COUNTDOWN, data);

  // --- Supabase Sync ---
  async function ensureTrackingIdForMonth(year, monthNum) {
    const pKey = getPeriodKey(year, monthNum);
    if (trackingIdByPeriod[pKey] != null) return trackingIdByPeriod[pKey];
    if (currentUserId == null) return null;
    const trackingId = await api.createTracking(currentUserId, year, monthNum);
    if (trackingId != null) trackingIdByPeriod[pKey] = trackingId;
    return trackingId;
  }

  async function syncCheckinDay(year, monthNum, dayNum) {
    if (currentUserId == null) return;
    const key = formatDateKey(year, monthNum, dayNum);
    const isCheckin = Boolean(data.checked[key]);
    const quickNote = (data.notes[key] || "").trim();
    const existingId = checkinIdByDateKey[key];

    try {
      if (existingId != null) {
        if (!isCheckin && !quickNote) {
          await api.deleteCheckinTracking(existingId);
          delete checkinIdByDateKey[key];
        } else {
          await api.updateCheckinTracking(existingId, {
            is_checkin: isCheckin,
            quick_note: quickNote || null,
          });
        }
      } else if (isCheckin || quickNote) {
        const trackingId = await ensureTrackingIdForMonth(year, monthNum);
        if (trackingId == null) return;
        const newId = await api.createCheckinTracking({
          tracking_id: trackingId,
          checkin_date_time: toLocalIsoTimestamp(year, monthNum, dayNum, 7, 30),
          is_checkin: isCheckin,
          quick_note: quickNote || null,
        });
        if (newId != null) checkinIdByDateKey[key] = newId;
      }
    } catch (_) {
      // Logged in api.js
    }
  }

  function clearCachedYearEntries(year) {
    const prefix = `${year}-`;
    Object.keys(data.checked).forEach((k) => {
      if (k.startsWith(prefix)) delete data.checked[k];
    });
    Object.keys(data.notes).forEach((k) => {
      if (k.startsWith(prefix)) delete data.notes[k];
    });
    Object.keys(checkinIdByDateKey).forEach((k) => {
      if (k.startsWith(prefix)) delete checkinIdByDateKey[k];
    });
  }

  async function loadYearFromSupabase(year) {
    const seq = ++yearLoadSeq;
    try {
      if (currentUserId == null) {
        currentUserId = await api.resolveCurrentUserId(urlParams.get("user_id"));
        if (seq !== yearLoadSeq) return;
      }

      const trackings = await api.fetchTrackings(currentUserId, year);
      if (seq !== yearLoadSeq) return;

      trackings.forEach((row) => {
        if (row.month >= 1 && row.month <= 12) {
          trackingIdByPeriod[getPeriodKey(year, row.month)] = row.tracking_id;
        }
      });

      const checkins = await api.fetchCheckinTrackings(trackings.map((r) => r.tracking_id));
      if (seq !== yearLoadSeq) return;

      clearCachedYearEntries(year);
      const yearPrefix = `${year}-`;
      checkins.forEach((row) => {
        const dateKey = toLocalDateKeyFromTimestamp(row.checkin_date_time);
        if (!dateKey || !dateKey.startsWith(yearPrefix)) return;

        checkinIdByDateKey[dateKey] = row.checkin_id;
        if (row.is_checkin) data.checked[dateKey] = true;
        else delete data.checked[dateKey];

        const noteText = typeof row.quick_note === "string" ? row.quick_note.trim() : "";
        if (noteText) data.notes[dateKey] = noteText;
        else delete data.notes[dateKey];
      });

      saveState();
      render();
    } catch (_) {
      if (seq !== yearLoadSeq) return;
      showToast("Không thể tải dữ liệu từ Supabase, đang hiển thị dữ liệu cục bộ");
    }
  }

  // --- Render Builders ---
  function syncHeaderControls() {
    if (dom.activeYearDisplay) dom.activeYearDisplay.textContent = String(activeYear);
    dom.monthTabBtns.forEach((btn) => {
      const isAllTab = btn.dataset.month === "all";
      const isCurrent = isAllTab
        ? activeMonth == null
        : activeMonth != null && parseInt(btn.dataset.month, 10) === activeMonth;
      btn.classList.toggle("active", isCurrent);
      btn.setAttribute("aria-selected", String(isCurrent));
    });
  }

  function buildDayButtonHtml(monthNum, dayNum, showNumber) {
    const { key, isChecked, isToday, isPassed, hasNote } = getDayStatus(
      data,
      activeYear,
      monthNum,
      dayNum
    );
    const classes = ["day-box"];
    if (isChecked) classes.push("checked");
    else if (isPassed) classes.push("passed");
    if (isToday) classes.push("today");
    if (hasNote) classes.push("has-note");

    const notePreview = hasNote ? ` — Ghi chú: ${data.notes[key].trim()}` : "";
    const statusText = isChecked ? "Đã hoàn thành" : isToday ? "Hôm nay" : isPassed ? "Đã qua" : "Còn lại";
    const title = `${formatShortWeekdayDate(activeYear, monthNum, dayNum)} (${statusText})${notePreview}`;

    return `<button type="button" class="${classes.join(" ")}" data-date-key="${key}"
      data-month="${monthNum}" data-day="${dayNum}" title="${escapeHtml(title)}"
      aria-pressed="${isChecked}" aria-label="${escapeHtml(title)}">${showNumber ? dayNum : ""}</button>`;
  }

  function buildMonthlyCardHtml(m) {
    const checkedM = countCheckedInMonth(data.checked, activeYear, m);
    const remM = m.days - checkedM;
    const pctM = Math.round((checkedM / m.days) * 100);
    let monthBoxes = "";
    for (let d = 1; d <= m.days; d++) monthBoxes += buildDayButtonHtml(m.num, d, true);

    return `
      <article class="countdown-card" data-month-card="${m.code}">
        <div class="countdown-card-header">
          <div class="countdown-title-group">
            <div class="countdown-icon-tile" aria-hidden="true">${SVG_ICONS.CALENDAR}</div>
            <button type="button" class="countdown-card-title-btn" data-open-month="${m.num}" title="Mở chi tiết ${m.label}">
              ${m.code} · ${m.label}
            </button>
          </div>
          <div class="countdown-meta-group">
            <span class="countdown-pill ${remM === 0 ? "" : "countdown-pill-warm"}">Còn ${remM}/${m.days} ngày</span>
            <button type="button" class="countdown-action-btn" data-tick-next="${m.code}">+1 ngày</button>
          </div>
        </div>
        <div class="countdown-progress-track" aria-hidden="true">
          <div class="countdown-progress-fill" style="width: ${pctM}%"></div>
        </div>
        <div class="day-boxes day-boxes-mini">${monthBoxes}</div>
        <div class="countdown-caption">
          <span class="countdown-caption-dates">01/${pad2(m.num)} → ${pad2(m.days)}/${pad2(m.num)}/${activeYear} · Đã đánh dấu ${checkedM} ngày (${pctM}%)</span>
        </div>
      </article>
    `;
  }

  function renderYearView(months) {
    const today = getTodayParts();
    const totalYearDays = months.reduce((sum, m) => sum + m.days, 0);
    const checkedYear = countCheckedInYear(data.checked, activeYear, months);
    const remainingYear = totalYearDays - checkedYear;
    const pctYear = Math.round((checkedYear / totalYearDays) * 100);

    let allBoxesHtml = "";
    months.forEach((m) => {
      for (let d = 1; d <= m.days; d++) allBoxesHtml += buildDayButtonHtml(m.num, d, false);
    });

    const currentMonthCardHtml =
      activeYear === today.year && months[today.month - 1]
        ? `<div class="tracking-months-grid">${buildMonthlyCardHtml(months[today.month - 1])}</div>`
        : "";

    dom.gridEl.innerHTML = `
      <article class="countdown-card">
        <div class="countdown-card-header">
          <div class="countdown-title-group">
            <div class="countdown-icon-tile" aria-hidden="true">${SVG_ICONS.HOURGLASS}</div>
            <h2 class="countdown-card-title">Countdown năm ${activeYear}</h2>
          </div>
          <div class="countdown-meta-group">
            <span class="countdown-pill" id="livePeriodPill">Đang tính...</span>
            <span class="countdown-pill countdown-pill-warm">Còn ${remainingYear}/${totalYearDays} ngày</span>
            <button type="button" class="countdown-action-btn" data-tick-next="year">+1 ngày</button>
            <button type="button" class="countdown-action-btn" data-reset-period="year">Đặt lại</button>
          </div>
        </div>
        ${buildClockStripHtml()}
        <div class="countdown-progress-track" aria-hidden="true">
          <div class="countdown-progress-fill" style="width: ${pctYear}%"></div>
        </div>
        <div class="day-boxes day-boxes-year" aria-label="${totalYearDays} ngày năm ${activeYear}">${allBoxesHtml}</div>
        <div class="countdown-caption">
          <span class="countdown-legend">
            <span class="legend-item"><i class="legend-swatch legend-swatch-empty"></i>Còn lại</span>
            <span class="legend-item"><i class="legend-swatch legend-swatch-checked"></i>Đã hoàn thành (${checkedYear})</span>
          </span>
        </div>
      </article>
      ${currentMonthCardHtml}
    `;
  }

  function bindMonthNoteControls(monthObj) {
    const daySelect = byId("noteDaySelect");
    const dayInput = byId("noteDayInput");
    const saveNoteBtn = byId("saveDayNoteBtn");

    daySelect?.addEventListener("change", () => {
      selectedNoteDay = parseInt(daySelect.value, 10) || 1;
      dayInput.value = data.notes[formatDateKey(activeYear, monthObj.num, selectedNoteDay)] || "";
    });

    const saveCurrentNote = () => {
      const key = formatDateKey(activeYear, monthObj.num, selectedNoteDay);
      const val = dayInput.value.trim();
      if (val) {
        data.notes[key] = val;
        showToast(`Đã lưu ghi chú cho ${pad2(selectedNoteDay)}/${pad2(monthObj.num)}/${activeYear}`);
      } else {
        delete data.notes[key];
        showToast(`Đã xóa ghi chú ngày ${pad2(selectedNoteDay)}/${pad2(monthObj.num)}`);
      }
      saveState();
      syncCheckinDay(activeYear, monthObj.num, selectedNoteDay);
      render();
    };

    saveNoteBtn?.addEventListener("click", saveCurrentNote);
    dayInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") saveCurrentNote();
    });
  }

  function renderMonthView(monthObj) {
    const checkedM = countCheckedInMonth(data.checked, activeYear, monthObj);
    const remM = monthObj.days - checkedM;
    const pctM = Math.round((checkedM / monthObj.days) * 100);
    if (selectedNoteDay > monthObj.days) selectedNoteDay = 1;

    let boxesHtml = "";
    for (let d = 1; d <= monthObj.days; d++) {
      boxesHtml += buildDayButtonHtml(monthObj.num, d, true);
    }

    const dayOptionsHtml = Array.from({ length: monthObj.days }, (_, i) => {
      const d = i + 1;
      const hasNote = Boolean(data.notes[formatDateKey(activeYear, monthObj.num, d)]?.trim());
      return `<option value="${d}" ${d === selectedNoteDay ? "selected" : ""}>${formatShortWeekdayDate(activeYear, monthObj.num, d)}${hasNote ? " •" : ""}</option>`;
    }).join("");

    const currentNoteText = data.notes[formatDateKey(activeYear, monthObj.num, selectedNoteDay)] || "";

    dom.gridEl.innerHTML = `
      <article class="countdown-card">
        <div class="countdown-card-header">
          <div class="countdown-title-group">
            <div class="countdown-icon-tile" aria-hidden="true">${SVG_ICONS.HOURGLASS}</div>
            <h2 class="countdown-card-title">${monthObj.code} · Countdown ${monthObj.label} (${activeYear})</h2>
          </div>
          <div class="countdown-meta-group">
            <span class="countdown-pill" id="livePeriodPill">Đang tính...</span>
            <span class="countdown-pill countdown-pill-warm">Còn ${remM}/${monthObj.days} ngày</span>
            <button type="button" class="countdown-action-btn" data-tick-next="${monthObj.code}">+1 ngày</button>
            <button type="button" class="countdown-action-btn" data-reset-period="${monthObj.code}">Đặt lại</button>
          </div>
        </div>
        ${buildClockStripHtml()}
        <div class="countdown-progress-track" aria-hidden="true">
          <div class="countdown-progress-fill" style="width: ${pctM}%"></div>
        </div>
        <div class="day-boxes" aria-label="Các ngày trong ${monthObj.label} năm ${activeYear}">${boxesHtml}</div>
        <div class="countdown-caption">
          <span class="countdown-caption-dates">Đã hoàn thành ${checkedM}/${monthObj.days} ngày (${pctM}%)</span>
          <span class="countdown-legend">
            <span class="legend-item"><i class="legend-swatch legend-swatch-empty"></i>Còn lại (${remM})</span>
            <span class="legend-item"><i class="legend-swatch legend-swatch-checked"></i>Đã hoàn thành (${checkedM})</span>
          </span>
        </div>
      </article>

      <article class="countdown-card">
        <div class="countdown-card-header">
          <div class="countdown-title-group">
            <div class="countdown-icon-tile" aria-hidden="true">${SVG_ICONS.NOTE}</div>
            <h2 class="countdown-card-title">Ghi chú nhanh theo ngày</h2>
          </div>
          <div class="countdown-meta-group">
            <button type="button" class="countdown-action-btn" data-open-year="true">← Xem toàn năm ${activeYear}</button>
          </div>
        </div>
        <div class="note-card-row">
          <select id="noteDaySelect" class="note-day-select" aria-label="Chọn ngày ghi chú">${dayOptionsHtml}</select>
          <input type="text" id="noteDayInput" class="text-input note-input"
            value="${escapeHtml(currentNoteText)}" placeholder="Ghi lại mục tiêu hoặc tổng kết ngắn cho ngày này..." maxlength="140" />
          <button type="button" id="saveDayNoteBtn" class="btn-teal">Lưu ghi chú</button>
        </div>
        <div class="countdown-caption">
          <span class="countdown-caption-dates">Mẹo: Bấm vào từng ô vuông ở trên để đánh dấu hoàn thành ngày đó. Ô có chấm cam nhỏ là ngày có ghi chú.</span>
        </div>
      </article>
    `;

    bindMonthNoteControls(monthObj);
  }

  function updateLiveClocks() {
    const meta = computeCountdownMeta(activeYear, activeMonth);
    const pillEl = byId("livePeriodPill");
    const daysEl = qs('[data-clock="days"]');
    const hoursEl = qs('[data-clock="hours"]');
    const minsEl = qs('[data-clock="minutes"]');
    const secsEl = qs('[data-clock="seconds"]');
    const captionEl = qs("[data-clock-caption]");

    if (pillEl) {
      pillEl.textContent =
        meta.phase === "ended"
          ? meta.label
          : `${meta.label}: ${meta.days}d ${pad2(meta.hours)}:${pad2(meta.minutes)}:${pad2(meta.seconds)}`;
    }
    if (daysEl) daysEl.textContent = String(meta.days);
    if (hoursEl) hoursEl.textContent = pad2(meta.hours);
    if (minsEl) minsEl.textContent = pad2(meta.minutes);
    if (secsEl) secsEl.textContent = pad2(meta.seconds);
    if (captionEl) {
      captionEl.textContent = meta.phase === "upcoming" ? "Ngày nữa bắt đầu" : "Ngày còn lại";
    }
  }

  function render() {
    syncHeaderControls();
    const months = buildMonthsForYear(activeYear);
    if (activeMonth == null) {
      renderYearView(months);
    } else {
      renderMonthView(months[activeMonth - 1] || months[0]);
    }
    updateLiveClocks();
  }

  // --- Actions & Events ---
  function switchPeriod(nextYear, nextMonth) {
    const yearChanged = nextYear !== activeYear;
    activeYear = nextYear;
    activeMonth = nextMonth;
    selectedNoteDay = getDefaultNoteDay(nextYear, nextMonth);
    render();
    if (yearChanged) {
      loadYearFromSupabase(activeYear);
    }
  }

  function tickNextDayInPeriod(periodCode) {
    const months = buildMonthsForYear(activeYear);
    const targetMonths =
      periodCode === "year" ? months : months.filter((m) => m.code === periodCode);

    for (const m of targetMonths) {
      for (let d = 1; d <= m.days; d++) {
        const key = formatDateKey(activeYear, m.num, d);
        if (!data.checked[key]) {
          data.checked[key] = true;
          selectedNoteDay = d;
          saveState();
          syncCheckinDay(activeYear, m.num, d);
          render();
          showToast(`Đã đánh dấu ngày ${pad2(d)}/${pad2(m.num)}/${activeYear}`);
          return;
        }
      }
    }
    const label = periodCode === "year" ? String(activeYear) : periodCode;
    showToast(`Tất cả các ngày trong ${label} đã hoàn thành!`);
  }

  function resetPeriod(periodCode) {
    const months = buildMonthsForYear(activeYear);
    const targetMonths =
      periodCode === "year" ? months : months.filter((m) => m.code === periodCode);

    const clearedDays = [];
    for (const m of targetMonths) {
      for (let d = 1; d <= m.days; d++) {
        const key = formatDateKey(activeYear, m.num, d);
        if (data.checked[key]) {
          delete data.checked[key];
          clearedDays.push({ monthNum: m.num, dayNum: d });
        }
      }
    }

    saveState();
    clearedDays.forEach(({ monthNum, dayNum }) => syncCheckinDay(activeYear, monthNum, dayNum));
    render();
    const label = periodCode === "year" ? String(activeYear) : periodCode;
    showToast(
      clearedDays.length > 0
        ? `Đã đặt lại ${clearedDays.length} ngày của ${label}`
        : `${label} chưa có ngày nào được đánh dấu`
    );
  }

  function bindEvents() {
    dom.monthTabBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.dataset.month === "all") {
          switchPeriod(activeYear, null);
          return;
        }
        const targetMonth = parseInt(btn.dataset.month, 10) || 1;
        switchPeriod(activeYear, targetMonth);
      });
    });

    dom.prevYearBtn?.addEventListener("click", () => {
      const nextYear = Math.max(YEAR_BOUNDS.MIN, activeYear - 1);
      switchPeriod(nextYear, activeMonth == null ? null : 12);
    });

    dom.nextYearBtn?.addEventListener("click", () => {
      const nextYear = Math.min(YEAR_BOUNDS.MAX, activeYear + 1);
      switchPeriod(nextYear, activeMonth == null ? null : 1);
    });

    dom.activeYearDisplay?.addEventListener("click", () => {
      switchPeriod(activeYear, null);
    });

    dom.gridEl?.addEventListener("click", (e) => {
      const dayBtn = e.target.closest(".day-box");
      if (dayBtn) {
        const { dateKey: key } = dayBtn.dataset;
        const monthNum = parseInt(dayBtn.dataset.month, 10);
        const dayNum = parseInt(dayBtn.dataset.day, 10);

        if (data.checked[key]) delete data.checked[key];
        else data.checked[key] = true;

        selectedNoteDay = dayNum;
        saveState();
        syncCheckinDay(activeYear, monthNum, dayNum);
        render();
        const status = data.checked[key] ? "Đã hoàn thành" : "Bỏ đánh dấu";
        showToast(`${status}: ${pad2(dayNum)}/${pad2(monthNum)}/${activeYear}`);
        return;
      }

      const openMonthBtn = e.target.closest("[data-open-month]");
      if (openMonthBtn) {
        return switchPeriod(activeYear, parseInt(openMonthBtn.dataset.openMonth, 10) || 1);
      }

      const openYearBtn = e.target.closest("[data-open-year]");
      if (openYearBtn) return switchPeriod(activeYear, null);

      const tickBtn = e.target.closest("[data-tick-next]");
      if (tickBtn) return tickNextDayInPeriod(tickBtn.dataset.tickNext);

      const resetBtn = e.target.closest("[data-reset-period]");
      if (resetBtn) resetPeriod(resetBtn.dataset.resetPeriod);
    });
  }

  bindEvents();
  render();
  loadYearFromSupabase(activeYear);
  setInterval(updateLiveClocks, TIMING_MS.LIVE_CLOCK_INTERVAL);
}
