/* =========================================================
   Life Audit — Countdown & Daily Tracker Component (2027)
   ========================================================= */

import {
  COUNTDOWN_TARGET_YEAR,
  STORAGE_KEYS,
  SVG_ICONS,
  TIMING_MS,
} from "../config/constants.js";
import * as api from "../services/api.js";
import {
  byId,
  escapeHtml,
  formatDateKey,
  formatShortWeekdayDate,
  getDaysInMonth,
  getTodayParts,
  pad2,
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
const MONTHS = Array.from({ length: 12 }, (_, idx) => {
  const num = idx + 1;
  return {
    index: idx,
    num,
    code: `M${pad2(num)}`,
    label: `Tháng ${pad2(num)}`,
    days: getDaysInMonth(COUNTDOWN_TARGET_YEAR, num),
  };
});

const TOTAL_YEAR_DAYS = MONTHS.reduce((sum, m) => sum + m.days, 0);

function dateKey2027(monthNum, dayNum) {
  return formatDateKey(COUNTDOWN_TARGET_YEAR, monthNum, dayNum);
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

function countCheckedInMonth(checkedMap, monthObj) {
  let count = 0;
  for (let d = 1; d <= monthObj.days; d++) {
    if (checkedMap[dateKey2027(monthObj.num, d)]) count++;
  }
  return count;
}

function countCheckedInYear(checkedMap) {
  return MONTHS.reduce((sum, m) => sum + countCheckedInMonth(checkedMap, m), 0);
}

function getDayStatus(data, monthNum, dayNum) {
  const key = dateKey2027(monthNum, dayNum);
  const today = getTodayParts();
  const cellMidnight = new Date(COUNTDOWN_TARGET_YEAR, monthNum - 1, dayNum).getTime();
  return {
    key,
    isChecked: Boolean(data.checked[key]),
    isToday: cellMidnight === today.midnight,
    isPassed: cellMidnight < today.midnight,
    hasNote: Boolean(data.notes[key] && data.notes[key].trim()),
  };
}

function computeCountdownMeta(periodCode) {
  const now = new Date();
  let startDate;
  let endDate;

  if (periodCode === String(COUNTDOWN_TARGET_YEAR)) {
    startDate = new Date(COUNTDOWN_TARGET_YEAR, 0, 1, 0, 0, 0);
    endDate = new Date(COUNTDOWN_TARGET_YEAR, 11, 31, 23, 59, 59);
  } else {
    const mNum = parseInt(periodCode.slice(1), 10);
    const days = getDaysInMonth(COUNTDOWN_TARGET_YEAR, mNum);
    startDate = new Date(COUNTDOWN_TARGET_YEAR, mNum - 1, 1, 0, 0, 0);
    endDate = new Date(COUNTDOWN_TARGET_YEAR, mNum - 1, days, 23, 59, 59);
  }

  if (now < startDate) {
    const label =
      periodCode === String(COUNTDOWN_TARGET_YEAR)
        ? `Bắt đầu năm ${COUNTDOWN_TARGET_YEAR} sau`
        : `Bắt đầu ${periodCode} sau`;
    return { phase: "upcoming", label, ...splitDurationMs(startDate.getTime() - now.getTime()) };
  }

  if (now <= endDate) {
    const label =
      periodCode === String(COUNTDOWN_TARGET_YEAR)
        ? `Còn lại trong năm ${COUNTDOWN_TARGET_YEAR}`
        : `Còn lại trong ${periodCode}`;
    return { phase: "active", label, ...splitDurationMs(endDate.getTime() - now.getTime()) };
  }

  return {
    phase: "ended",
    label:
      periodCode === String(COUNTDOWN_TARGET_YEAR)
        ? `Năm ${COUNTDOWN_TARGET_YEAR} đã hoàn tất`
        : `${periodCode}/${COUNTDOWN_TARGET_YEAR} đã kết thúc`,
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

// ---------------------------------------------------------
// Main Countdown Controller
// ---------------------------------------------------------
export function initCountdownPage() {
  const gridEl = byId("trackingCardsGrid");
  const tabBtns = qsa("#trackingTabsBar .tab-btn");
  const urlParams = new URLSearchParams(window.location.search);

  let activePeriod = String(COUNTDOWN_TARGET_YEAR);
  let selectedNoteDay = 1;
  let data = loadCountdownState();
  let currentUserId = null;
  let trackingIdByMonth = {};
  let checkinIdByDateKey = {};

  function saveState() {
    writeStorageJson(STORAGE_KEYS.COUNTDOWN, data);
  }

  // --- Supabase Sync ---
  async function ensureTrackingIdForMonth(monthNum) {
    if (trackingIdByMonth[monthNum] != null) return trackingIdByMonth[monthNum];
    if (currentUserId == null) return null;
    const trackingId = await api.createTracking(currentUserId, COUNTDOWN_TARGET_YEAR, monthNum);
    if (trackingId != null) trackingIdByMonth[monthNum] = trackingId;
    return trackingId;
  }

  async function syncCheckinDay(monthNum, dayNum) {
    if (currentUserId == null) return;
    const key = dateKey2027(monthNum, dayNum);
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
        const trackingId = await ensureTrackingIdForMonth(monthNum);
        if (trackingId == null) return;
        const newId = await api.createCheckinTracking({
          tracking_id: trackingId,
          checkin_date_time: toLocalIsoTimestamp(COUNTDOWN_TARGET_YEAR, monthNum, dayNum, 7, 30),
          is_checkin: isCheckin,
          quick_note: quickNote || null,
        });
        if (newId != null) checkinIdByDateKey[key] = newId;
      }
    } catch (_) {
      // Logged in api.js
    }
  }

  async function hydrateFromSupabase() {
    try {
      currentUserId = await api.resolveCurrentUserId(urlParams.get("user_id"));
      const trackings = await api.fetchTrackings(currentUserId, COUNTDOWN_TARGET_YEAR);

      const nextTrackingMap = {};
      trackings.forEach((row) => {
        if (row.month >= 1 && row.month <= 12) nextTrackingMap[row.month] = row.tracking_id;
      });
      trackingIdByMonth = nextTrackingMap;

      const checkins = await api.fetchCheckinTrackings(trackings.map((r) => r.tracking_id));
      const nextChecked = {};
      const nextNotes = {};
      const nextCheckinIds = {};

      checkins.forEach((row) => {
        const dateKey = toLocalDateKeyFromTimestamp(row.checkin_date_time);
        if (!dateKey || !dateKey.startsWith(`${COUNTDOWN_TARGET_YEAR}-`)) return;

        nextCheckinIds[dateKey] = row.checkin_id;
        if (row.is_checkin) nextChecked[dateKey] = true;
        else delete nextChecked[dateKey];

        const noteText = typeof row.quick_note === "string" ? row.quick_note.trim() : "";
        if (noteText) nextNotes[dateKey] = noteText;
        else delete nextNotes[dateKey];
      });

      checkinIdByDateKey = nextCheckinIds;
      data = { checked: nextChecked, notes: nextNotes };
      saveState();
      render();
    } catch (_) {
      showToast("Không thể tải dữ liệu từ Supabase, đang hiển thị dữ liệu cục bộ");
    }
  }

  // --- Render Builders ---
  function buildDayButtonHtml(monthNum, dayNum, showNumber) {
    const { key, isChecked, isToday, isPassed, hasNote } = getDayStatus(data, monthNum, dayNum);
    const classes = ["day-box"];
    if (isChecked) classes.push("checked");
    else if (isPassed) classes.push("passed");
    if (isToday) classes.push("today");
    if (hasNote) classes.push("has-note");

    const notePreview = hasNote ? ` — Ghi chú: ${data.notes[key].trim()}` : "";
    const statusText = isChecked ? "Đã hoàn thành" : isToday ? "Hôm nay" : isPassed ? "Đã qua" : "Còn lại";
    const title = `${formatShortWeekdayDate(COUNTDOWN_TARGET_YEAR, monthNum, dayNum)} (${statusText})${notePreview}`;

    return `<button type="button" class="${classes.join(" ")}" data-date-key="${key}"
      data-month="${monthNum}" data-day="${dayNum}" title="${escapeHtml(title)}"
      aria-pressed="${isChecked}" aria-label="${escapeHtml(title)}">${showNumber ? dayNum : ""}</button>`;
  }

  function buildMonthlyCardHtml(m) {
    const checkedM = countCheckedInMonth(data.checked, m);
    const remM = m.days - checkedM;
    const pctM = Math.round((checkedM / m.days) * 100);
    let monthBoxes = "";
    for (let d = 1; d <= m.days; d++) monthBoxes += buildDayButtonHtml(m.num, d, true);

    return `
      <article class="countdown-card" data-month-card="${m.code}">
        <div class="countdown-card-header">
          <div class="countdown-title-group">
            <div class="countdown-icon-tile" aria-hidden="true">${SVG_ICONS.CALENDAR}</div>
            <button type="button" class="countdown-card-title-btn" data-open-period="${m.code}" title="Mở chi tiết ${m.label}">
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
          <span class="countdown-caption-dates">01/${pad2(m.num)} → ${pad2(m.days)}/${pad2(m.num)}/${COUNTDOWN_TARGET_YEAR} · Đã đánh dấu ${checkedM} ngày (${pctM}%)</span>
        </div>
      </article>
    `;
  }

  function renderYearView() {
    const checkedYear = countCheckedInYear(data.checked);
    const remainingYear = TOTAL_YEAR_DAYS - checkedYear;
    const pctYear = Math.round((checkedYear / TOTAL_YEAR_DAYS) * 100);

    let allBoxesHtml = "";
    MONTHS.forEach((m) => {
      for (let d = 1; d <= m.days; d++) allBoxesHtml += buildDayButtonHtml(m.num, d, false);
    });

    const monthlyRemainingLine = MONTHS.map(
      (m) => `${m.code}: còn ${m.days - countCheckedInMonth(data.checked, m)}d`
    ).join(", ");

    gridEl.innerHTML = `
      <article class="countdown-card">
        <div class="countdown-card-header">
          <div class="countdown-title-group">
            <div class="countdown-icon-tile" aria-hidden="true">${SVG_ICONS.HOURGLASS}</div>
            <h2 class="countdown-card-title">Countdown năm ${COUNTDOWN_TARGET_YEAR}</h2>
          </div>
          <div class="countdown-meta-group">
            <span class="countdown-pill" id="livePeriodPill">Đang tính...</span>
            <span class="countdown-pill countdown-pill-warm">Còn ${remainingYear}/${TOTAL_YEAR_DAYS} ngày</span>
            <button type="button" class="countdown-action-btn" data-tick-next="${COUNTDOWN_TARGET_YEAR}">+1 ngày</button>
            <button type="button" class="countdown-action-btn" data-reset-period="${COUNTDOWN_TARGET_YEAR}">Đặt lại</button>
          </div>
        </div>
        ${buildClockStripHtml()}
        <div class="countdown-progress-track" aria-hidden="true">
          <div class="countdown-progress-fill" style="width: ${pctYear}%"></div>
        </div>
        <div class="day-boxes day-boxes-year" aria-label="365 ngày năm ${COUNTDOWN_TARGET_YEAR}">${allBoxesHtml}</div>
        <div class="countdown-caption">
          <span class="countdown-caption-dates">${monthlyRemainingLine}</span>
          <span class="countdown-legend">
            <span class="legend-item"><i class="legend-swatch legend-swatch-empty"></i>Còn lại</span>
            <span class="legend-item"><i class="legend-swatch legend-swatch-checked"></i>Đã hoàn thành (${checkedYear})</span>
          </span>
        </div>
      </article>
      <div class="tracking-months-grid">${MONTHS.map(buildMonthlyCardHtml).join("")}</div>
    `;
  }

  function bindMonthNoteControls(monthObj) {
    const daySelect = byId("noteDaySelect");
    const dayInput = byId("noteDayInput");
    const saveNoteBtn = byId("saveDayNoteBtn");

    daySelect?.addEventListener("change", () => {
      selectedNoteDay = parseInt(daySelect.value, 10) || 1;
      dayInput.value = data.notes[dateKey2027(monthObj.num, selectedNoteDay)] || "";
    });

    const saveCurrentNote = () => {
      const key = dateKey2027(monthObj.num, selectedNoteDay);
      const val = dayInput.value.trim();
      if (val) {
        data.notes[key] = val;
        showToast(`Đã lưu ghi chú cho ${pad2(selectedNoteDay)}/${pad2(monthObj.num)}/${COUNTDOWN_TARGET_YEAR}`);
      } else {
        delete data.notes[key];
        showToast(`Đã xóa ghi chú ngày ${pad2(selectedNoteDay)}/${pad2(monthObj.num)}`);
      }
      saveState();
      syncCheckinDay(monthObj.num, selectedNoteDay);
      render();
    };

    saveNoteBtn?.addEventListener("click", saveCurrentNote);
    dayInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") saveCurrentNote();
    });
  }

  function renderMonthView(monthObj) {
    const checkedM = countCheckedInMonth(data.checked, monthObj);
    const remM = monthObj.days - checkedM;
    const pctM = Math.round((checkedM / monthObj.days) * 100);
    if (selectedNoteDay > monthObj.days) selectedNoteDay = 1;

    let boxesHtml = "";
    const milestoneDates = [];
    for (let d = 1; d <= monthObj.days; d++) {
      boxesHtml += buildDayButtonHtml(monthObj.num, d, true);
      if (d === 1 || d % 5 === 0 || d === monthObj.days) {
        milestoneDates.push(`${pad2(d)}/${pad2(monthObj.num)}`);
      }
    }

    const dayOptionsHtml = Array.from({ length: monthObj.days }, (_, i) => {
      const d = i + 1;
      const hasNote = Boolean(data.notes[dateKey2027(monthObj.num, d)]?.trim());
      return `<option value="${d}" ${d === selectedNoteDay ? "selected" : ""}>${formatShortWeekdayDate(COUNTDOWN_TARGET_YEAR, monthObj.num, d)}${hasNote ? " •" : ""}</option>`;
    }).join("");

    const currentNoteText = data.notes[dateKey2027(monthObj.num, selectedNoteDay)] || "";

    gridEl.innerHTML = `
      <article class="countdown-card">
        <div class="countdown-card-header">
          <div class="countdown-title-group">
            <div class="countdown-icon-tile" aria-hidden="true">${SVG_ICONS.HOURGLASS}</div>
            <h2 class="countdown-card-title">${monthObj.code} · Countdown ${monthObj.label} (${COUNTDOWN_TARGET_YEAR})</h2>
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
        <div class="day-boxes" aria-label="Các ngày trong ${monthObj.label} năm ${COUNTDOWN_TARGET_YEAR}">${boxesHtml}</div>
        <div class="countdown-caption">
          <span class="countdown-caption-dates">Các mốc ngày: ${milestoneDates.join(", ")} · Đã hoàn thành ${checkedM}/${monthObj.days} ngày (${pctM}%)</span>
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
            <button type="button" class="countdown-action-btn" data-open-period="${COUNTDOWN_TARGET_YEAR}">← Xem toàn năm ${COUNTDOWN_TARGET_YEAR}</button>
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
    const meta = computeCountdownMeta(activePeriod);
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
    if (activePeriod === String(COUNTDOWN_TARGET_YEAR)) {
      renderYearView();
    } else {
      renderMonthView(MONTHS.find((m) => m.code === activePeriod) || MONTHS[0]);
    }
    updateLiveClocks();
  }

  // --- Actions & Events ---
  function setActivePeriod(periodCode) {
    activePeriod = periodCode;
    selectedNoteDay = 1;
    tabBtns.forEach((btn) => {
      const isCurrent = btn.dataset.period === periodCode;
      btn.classList.toggle("active", isCurrent);
      btn.setAttribute("aria-selected", String(isCurrent));
    });
    render();
  }

  function tickNextDayInPeriod(periodCode) {
    const targetMonths =
      periodCode === String(COUNTDOWN_TARGET_YEAR)
        ? MONTHS
        : MONTHS.filter((m) => m.code === periodCode);

    for (const m of targetMonths) {
      for (let d = 1; d <= m.days; d++) {
        const key = dateKey2027(m.num, d);
        if (!data.checked[key]) {
          data.checked[key] = true;
          selectedNoteDay = d;
          saveState();
          syncCheckinDay(m.num, d);
          render();
          showToast(`Đã đánh dấu ngày ${pad2(d)}/${pad2(m.num)}/${COUNTDOWN_TARGET_YEAR}`);
          return;
        }
      }
    }
    showToast(`Tất cả các ngày trong ${periodCode} đã hoàn thành!`);
  }

  function resetPeriod(periodCode) {
    const targetMonths =
      periodCode === String(COUNTDOWN_TARGET_YEAR)
        ? MONTHS
        : MONTHS.filter((m) => m.code === periodCode);

    const clearedDays = [];
    for (const m of targetMonths) {
      for (let d = 1; d <= m.days; d++) {
        const key = dateKey2027(m.num, d);
        if (data.checked[key]) {
          delete data.checked[key];
          clearedDays.push({ monthNum: m.num, dayNum: d });
        }
      }
    }

    saveState();
    clearedDays.forEach(({ monthNum, dayNum }) => syncCheckinDay(monthNum, dayNum));
    render();
    showToast(
      clearedDays.length > 0
        ? `Đã đặt lại ${clearedDays.length} ngày của ${periodCode}`
        : `${periodCode} chưa có ngày nào được đánh dấu`
    );
  }

  gridEl?.addEventListener("click", (e) => {
    const dayBtn = e.target.closest(".day-box");
    if (dayBtn) {
      const { dateKey: key } = dayBtn.dataset;
      const monthNum = parseInt(dayBtn.dataset.month, 10);
      const dayNum = parseInt(dayBtn.dataset.day, 10);

      if (data.checked[key]) delete data.checked[key];
      else data.checked[key] = true;

      selectedNoteDay = dayNum;
      saveState();
      syncCheckinDay(monthNum, dayNum);
      render();
      const status = data.checked[key] ? "Đã hoàn thành" : "Bỏ đánh dấu";
      showToast(`${status}: ${pad2(dayNum)}/${pad2(monthNum)}/${COUNTDOWN_TARGET_YEAR}`);
      return;
    }

    const openBtn = e.target.closest("[data-open-period]");
    if (openBtn) return setActivePeriod(openBtn.dataset.openPeriod);

    const tickBtn = e.target.closest("[data-tick-next]");
    if (tickBtn) return tickNextDayInPeriod(tickBtn.dataset.tickNext);

    const resetBtn = e.target.closest("[data-reset-period]");
    if (resetBtn) resetPeriod(resetBtn.dataset.resetPeriod);
  });

  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => setActivePeriod(btn.dataset.period));
  });

  render();
  hydrateFromSupabase();
  setInterval(updateLiveClocks, TIMING_MS.LIVE_CLOCK_INTERVAL);
}
