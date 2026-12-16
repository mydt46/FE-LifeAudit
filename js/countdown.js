/* =========================================================
   Life Audit — Countdown & Daily Tracker (2027 & M01–M12)
   ========================================================= */

(() => {
  const TARGET_YEAR = 2027;
  const TRACKING_STORAGE_KEY = "life_audit_tracking_2027_v1";
  const ACCOUNT_STORAGE_KEY = "life_audit_account_v1";
  const SETTINGS_STORAGE_KEY = "life_audit_settings_v1";

  const WEEKDAYS_VI = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
  const MONTHS = Array.from({ length: 12 }, (_, idx) => {
    const monthNum = idx + 1;
    const code = `M${String(monthNum).padStart(2, "0")}`;
    const days = new Date(TARGET_YEAR, monthNum, 0).getDate();
    return {
      index: idx,
      num: monthNum,
      code,
      label: `Tháng ${String(monthNum).padStart(2, "0")}`,
      days
    };
  });
  const TOTAL_YEAR_DAYS = MONTHS.reduce((sum, m) => sum + m.days, 0); // 365

  let activePeriod = "2027";
  let selectedNoteDay = 1;
  let toastTimer = null;
  let state = loadState();
  let currentUserId = null;
  let trackingIdByMonth = {}; // { [monthNum]: tracking_id }
  let checkinIdByDateKey = {}; // { ["YYYY-MM-DD"]: checkin_id }

  // ---------------------------------------------------------
  // Supabase Data Layer (connect via js/config/env.js)
  // ---------------------------------------------------------
  function getSupabaseDb() {
    const env = window.TODO_ENV;
    if (!env || !env.supabase) {
      throw new Error("Supabase client (window.TODO_ENV) chưa được khởi tạo.");
    }
    const schema = env.schema || "public";
    return typeof env.supabase.schema === "function"
      ? env.supabase.schema(schema)
      : env.supabase;
  }

  function toLocalDateKey(dbTimestamp) {
    if (!dbTimestamp) return null;
    const str = String(dbTimestamp).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    const d = new Date(str);
    if (Number.isNaN(d.getTime())) return null;
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function toDbCheckinTimestamp(year, monthNum, dayNum) {
    return new Date(year, monthNum - 1, dayNum, 7, 30, 0).toISOString();
  }

  async function resolveCurrentUserId(db) {
    const params = new URLSearchParams(window.location.search);
    const userIdParam = params.get("user_id");
    if (userIdParam && !Number.isNaN(Number(userIdParam))) {
      return Number(userIdParam);
    }

    try {
      const accRaw = localStorage.getItem(ACCOUNT_STORAGE_KEY);
      if (accRaw) {
        const parsed = JSON.parse(accRaw);
        if (parsed && parsed.userId != null && !Number.isNaN(Number(parsed.userId))) {
          return Number(parsed.userId);
        }
      }
    } catch (_) {
      // Ignore storage errors
    }

    const { data: accountRow, error } = await db
      .from("accounts")
      .select("user_id")
      .order("user_id", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (!error && accountRow && accountRow.user_id != null) {
      return Number(accountRow.user_id);
    }

    return 1;
  }

  async function fetchCountdownDataFromSupabase() {
    const db = getSupabaseDb();
    const userId = await resolveCurrentUserId(db);
    currentUserId = userId;

    const { data: trackingRows, error: trackingsError } = await db
      .from("trackings")
      .select("tracking_id, user_id, month, year, created_at")
      .eq("user_id", userId)
      .eq("year", TARGET_YEAR)
      .order("month", { ascending: true });

    if (trackingsError) {
      throw trackingsError;
    }

    const trackings = Array.isArray(trackingRows) ? trackingRows : [];
    const nextTrackingMap = {};
    trackings.forEach((row) => {
      if (row.month >= 1 && row.month <= 12) {
        nextTrackingMap[row.month] = row.tracking_id;
      }
    });

    const trackingIds = trackings.map((r) => r.tracking_id);
    let checkins = [];

    if (trackingIds.length > 0) {
      const { data: checkinRows, error: checkinsError } = await db
        .from("checkin_trackings")
        .select("checkin_id, tracking_id, checkin_date_time, is_checkin, quick_note, created_at")
        .in("tracking_id", trackingIds)
        .order("checkin_date_time", { ascending: true })
        .order("checkin_id", { ascending: true });

      if (checkinsError) {
        throw checkinsError;
      }
      checkins = Array.isArray(checkinRows) ? checkinRows : [];
    }

    return {
      userId,
      trackingMap: nextTrackingMap,
      checkins
    };
  }

  async function ensureTrackingIdForMonth(monthNum) {
    if (trackingIdByMonth[monthNum] != null) {
      return trackingIdByMonth[monthNum];
    }
    if (currentUserId == null) return null;

    const db = getSupabaseDb();
    const { data, error } = await db
      .from("trackings")
      .insert({
        user_id: currentUserId,
        month: monthNum,
        year: TARGET_YEAR
      })
      .select("tracking_id")
      .single();

    if (error) throw error;
    if (data && data.tracking_id != null) {
      trackingIdByMonth[monthNum] = data.tracking_id;
      return data.tracking_id;
    }
    return null;
  }

  async function syncCheckinDayToSupabase(monthNum, dayNum) {
    if (currentUserId == null) return;
    const key = getDateKey(monthNum, dayNum);
    const isCheckin = Boolean(state.checked[key]);
    const quickNote = (state.notes[key] || "").trim();
    const existingCheckinId = checkinIdByDateKey[key];

    try {
      const db = getSupabaseDb();
      if (existingCheckinId != null) {
        if (!isCheckin && !quickNote) {
          const { error } = await db
            .from("checkin_trackings")
            .delete()
            .eq("checkin_id", existingCheckinId);
          if (error) throw error;
          delete checkinIdByDateKey[key];
        } else {
          const { error } = await db
            .from("checkin_trackings")
            .update({
              is_checkin: isCheckin,
              quick_note: quickNote || null
            })
            .eq("checkin_id", existingCheckinId);
          if (error) throw error;
        }
      } else if (isCheckin || quickNote) {
        const trackingId = await ensureTrackingIdForMonth(monthNum);
        if (trackingId == null) return;
        const { data, error } = await db
          .from("checkin_trackings")
          .insert({
            tracking_id: trackingId,
            checkin_date_time: toDbCheckinTimestamp(TARGET_YEAR, monthNum, dayNum),
            is_checkin: isCheckin,
            quick_note: quickNote || null
          })
          .select("checkin_id")
          .single();
        if (error) throw error;
        if (data && data.checkin_id != null) {
          checkinIdByDateKey[key] = data.checkin_id;
        }
      }
    } catch (err) {
      console.error(`[Countdown] Không thể đồng bộ ngày ${key} lên Supabase:`, err);
    }
  }

  async function hydrateCountdownFromSupabase() {
    try {
      const result = await fetchCountdownDataFromSupabase();
      trackingIdByMonth = result.trackingMap;

      const nextChecked = {};
      const nextNotes = {};
      const nextCheckinIds = {};

      result.checkins.forEach((row) => {
        const dateKey = toLocalDateKey(row.checkin_date_time);
        if (!dateKey || !dateKey.startsWith(`${TARGET_YEAR}-`)) return;

        nextCheckinIds[dateKey] = row.checkin_id;

        if (row.is_checkin) {
          nextChecked[dateKey] = true;
        } else {
          delete nextChecked[dateKey];
        }

        const noteText = typeof row.quick_note === "string" ? row.quick_note.trim() : "";
        if (noteText) {
          nextNotes[dateKey] = noteText;
        } else {
          delete nextNotes[dateKey];
        }
      });

      checkinIdByDateKey = nextCheckinIds;
      state = {
        checked: nextChecked,
        notes: nextNotes
      };

      saveState();
      render();
    } catch (err) {
      console.error("[Countdown] Lỗi khi tải dữ liệu từ Supabase:", err);
      showToast("Không thể tải dữ liệu từ Supabase, đang hiển thị dữ liệu cục bộ");
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(TRACKING_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          checked: parsed.checked || {},
          notes: parsed.notes || {}
        };
      }
    } catch (_) {
      // Ignore storage errors
    }
    return { checked: {}, notes: {} };
  }

  function saveState() {
    try {
      localStorage.setItem(TRACKING_STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      // Ignore storage errors
    }
  }

  // Respect paper-fx preference from Settings page
  try {
    const settingsRaw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (settingsRaw) {
      const settings = JSON.parse(settingsRaw);
      if (settings.paperFx === false) {
        document.body.classList.add("no-paper-fx");
      }
    }
  } catch (_) {
    // Ignore
  }

  // Utilities
  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function getDateKey(monthNum, dayNum) {
    return `${TARGET_YEAR}-${pad2(monthNum)}-${pad2(dayNum)}`;
  }

  function formatDisplayDate(monthNum, dayNum) {
    const d = new Date(TARGET_YEAR, monthNum - 1, dayNum);
    const wd = WEEKDAYS_VI[d.getDay()];
    return `${wd}, ${pad2(dayNum)}/${pad2(monthNum)}/${TARGET_YEAR}`;
  }

  function getTodayParts() {
    const now = new Date();
    return {
      now,
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
      midnight: new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    };
  }

  function getDayStatus(monthNum, dayNum) {
    const key = getDateKey(monthNum, dayNum);
    const today = getTodayParts();
    const cellMidnight = new Date(TARGET_YEAR, monthNum - 1, dayNum).getTime();
    const isChecked = Boolean(state.checked[key]);
    const isToday = cellMidnight === today.midnight;
    const isPassed = cellMidnight < today.midnight;
    const hasNote = Boolean(state.notes[key] && state.notes[key].trim());
    return { key, isChecked, isToday, isPassed, hasNote };
  }

  function countCheckedInMonth(monthObj) {
    let count = 0;
    for (let d = 1; d <= monthObj.days; d++) {
      if (state.checked[getDateKey(monthObj.num, d)]) count++;
    }
    return count;
  }

  function countCheckedInYear() {
    return MONTHS.reduce((sum, m) => sum + countCheckedInMonth(m), 0);
  }

  function computeCountdownMeta(periodCode) {
    const now = new Date();
    let startDate;
    let endDate;

    if (periodCode === "2027") {
      startDate = new Date(TARGET_YEAR, 0, 1, 0, 0, 0);
      endDate = new Date(TARGET_YEAR, 11, 31, 23, 59, 59);
    } else {
      const mNum = parseInt(periodCode.slice(1), 10);
      const days = new Date(TARGET_YEAR, mNum, 0).getDate();
      startDate = new Date(TARGET_YEAR, mNum - 1, 1, 0, 0, 0);
      endDate = new Date(TARGET_YEAR, mNum - 1, days, 23, 59, 59);
    }

    if (now < startDate) {
      const diffMs = startDate.getTime() - now.getTime();
      return {
        phase: "upcoming",
        label: periodCode === "2027" ? "Bắt đầu năm 2027 sau" : `Bắt đầu ${periodCode} sau`,
        ...splitMs(diffMs)
      };
    }

    if (now <= endDate) {
      const diffMs = endDate.getTime() - now.getTime();
      return {
        phase: "active",
        label: periodCode === "2027" ? "Còn lại trong năm 2027" : `Còn lại trong ${periodCode}`,
        ...splitMs(diffMs)
      };
    }

    return {
      phase: "ended",
      label: periodCode === "2027" ? "Năm 2027 đã hoàn tất" : `${periodCode}/2027 đã kết thúc`,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0
    };
  }

  function splitMs(ms) {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return { days, hours, minutes, seconds };
  }

  // Toast helper
  const toastEl = document.getElementById("toast");
  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("show");
    }, 2200);
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (m) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[m]));
  }

  // Icons SVG snippets
  const ICON_HOURGLASS = `
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M5 22h14" />
      <path d="M5 2h14" />
      <path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22" />
      <path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2" />
    </svg>
  `;

  const ICON_CALENDAR = `
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="3" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  `;

  const ICON_NOTE = `
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  `;

  // ---------------------------------------------------------
  // Render Views
  // ---------------------------------------------------------
  const gridEl = document.getElementById("trackingCardsGrid");

  function render() {
    if (activePeriod === "2027") {
      renderYearView();
    } else {
      const monthObj = MONTHS.find((m) => m.code === activePeriod) || MONTHS[0];
      renderMonthView(monthObj);
    }
    updateLiveClocks();
  }

  function buildDayButtonHtml(monthNum, dayNum, showNumber) {
    const { key, isChecked, isToday, isPassed, hasNote } = getDayStatus(monthNum, dayNum);
    const classes = ["day-box"];
    if (isChecked) classes.push("checked");
    else if (isPassed) classes.push("passed");
    if (isToday) classes.push("today");
    if (hasNote) classes.push("has-note");

    const notePreview = hasNote ? ` — Ghi chú: ${state.notes[key].trim()}` : "";
    const statusText = isChecked ? "Đã hoàn thành" : isToday ? "Hôm nay" : isPassed ? "Đã qua" : "Còn lại";
    const title = `${formatDisplayDate(monthNum, dayNum)} (${statusText})${notePreview}`;

    return `<button
      type="button"
      class="${classes.join(" ")}"
      data-date-key="${key}"
      data-month="${monthNum}"
      data-day="${dayNum}"
      title="${escapeHtml(title)}"
      aria-pressed="${isChecked}"
      aria-label="${escapeHtml(title)}"
    >${showNumber ? dayNum : ""}</button>`;
  }

  function renderYearView() {
    const checkedYear = countCheckedInYear();
    const remainingYear = TOTAL_YEAR_DAYS - checkedYear;
    const pctYear = Math.round((checkedYear / TOTAL_YEAR_DAYS) * 100);

    // Build all 365 boxes
    let allBoxesHtml = "";
    MONTHS.forEach((m) => {
      for (let d = 1; d <= m.days; d++) {
        allBoxesHtml += buildDayButtonHtml(m.num, d, false);
      }
    });

    // Concise bottom summary line matching reference image rhythm
    const monthlyRemainingLine = MONTHS.map((m) => {
      const rem = m.days - countCheckedInMonth(m);
      return `${m.code}: còn ${rem}d`;
    }).join(", ");

    // Build 12 monthly cards below
    const monthlyCardsHtml = MONTHS.map((m) => {
      const checkedM = countCheckedInMonth(m);
      const remM = m.days - checkedM;
      const pctM = Math.round((checkedM / m.days) * 100);

      let monthBoxes = "";
      for (let d = 1; d <= m.days; d++) {
        monthBoxes += buildDayButtonHtml(m.num, d, true);
      }

      return `
        <article class="countdown-card" data-month-card="${m.code}">
          <div class="countdown-card-header">
            <div class="countdown-title-group">
              <div class="countdown-icon-tile" aria-hidden="true">${ICON_CALENDAR}</div>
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

          <div class="day-boxes day-boxes-mini">
            ${monthBoxes}
          </div>

          <div class="countdown-caption">
            <span class="countdown-caption-dates">01/${pad2(m.num)} → ${pad2(m.days)}/${pad2(m.num)}/${TARGET_YEAR} · Đã đánh dấu ${checkedM} ngày (${pctM}%)</span>
          </div>
        </article>
      `;
    }).join("");

    gridEl.innerHTML = `
      <!-- Full Year 2027 Countdown Card -->
      <article class="countdown-card">
        <div class="countdown-card-header">
          <div class="countdown-title-group">
            <div class="countdown-icon-tile" aria-hidden="true">${ICON_HOURGLASS}</div>
            <h2 class="countdown-card-title">Countdown năm ${TARGET_YEAR}</h2>
          </div>

          <div class="countdown-meta-group">
            <span class="countdown-pill" id="livePeriodPill">Đang tính...</span>
            <span class="countdown-pill countdown-pill-warm">Còn ${remainingYear}/${TOTAL_YEAR_DAYS} ngày</span>
            <button type="button" class="countdown-action-btn" data-tick-next="2027">+1 ngày</button>
            <button type="button" class="countdown-action-btn" data-reset-period="2027">Đặt lại</button>
          </div>
        </div>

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

        <div class="countdown-progress-track" aria-hidden="true">
          <div class="countdown-progress-fill" style="width: ${pctYear}%"></div>
        </div>

        <div class="day-boxes day-boxes-year" aria-label="365 ngày năm 2027">
          ${allBoxesHtml}
        </div>

        <div class="countdown-caption">
          <span class="countdown-caption-dates">${monthlyRemainingLine}</span>
          <span class="countdown-legend">
            <span class="legend-item"><i class="legend-swatch legend-swatch-empty"></i>Còn lại</span>
            <span class="legend-item"><i class="legend-swatch legend-swatch-checked"></i>Đã hoàn thành (${checkedYear})</span>
          </span>
        </div>
      </article>

      <!-- 12 Monthly Breakdown Cards -->
      <div class="tracking-months-grid">
        ${monthlyCardsHtml}
      </div>
    `;
  }

  function renderMonthView(monthObj) {
    const checkedM = countCheckedInMonth(monthObj);
    const remM = monthObj.days - checkedM;
    const pctM = Math.round((checkedM / monthObj.days) * 100);

    if (selectedNoteDay > monthObj.days) {
      selectedNoteDay = 1;
    }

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
      const selected = d === selectedNoteDay ? "selected" : "";
      const hasNote = Boolean(state.notes[getDateKey(monthObj.num, d)]?.trim());
      return `<option value="${d}" ${selected}>${formatDisplayDate(monthObj.num, d)}${hasNote ? " •" : ""}</option>`;
    }).join("");

    const currentNoteKey = getDateKey(monthObj.num, selectedNoteDay);
    const currentNoteText = state.notes[currentNoteKey] || "";

    gridEl.innerHTML = `
      <!-- Focused Month Countdown Card (Reference Image Style) -->
      <article class="countdown-card">
        <div class="countdown-card-header">
          <div class="countdown-title-group">
            <div class="countdown-icon-tile" aria-hidden="true">${ICON_HOURGLASS}</div>
            <h2 class="countdown-card-title">${monthObj.code} · Countdown ${monthObj.label} (${TARGET_YEAR})</h2>
          </div>

          <div class="countdown-meta-group">
            <span class="countdown-pill" id="livePeriodPill">Đang tính...</span>
            <span class="countdown-pill countdown-pill-warm">Còn ${remM}/${monthObj.days} ngày</span>
            <button type="button" class="countdown-action-btn" data-tick-next="${monthObj.code}">+1 ngày</button>
            <button type="button" class="countdown-action-btn" data-reset-period="${monthObj.code}">Đặt lại</button>
          </div>
        </div>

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

        <div class="countdown-progress-track" aria-hidden="true">
          <div class="countdown-progress-fill" style="width: ${pctM}%"></div>
        </div>

        <div class="day-boxes" aria-label="Các ngày trong ${monthObj.label} năm ${TARGET_YEAR}">
          ${boxesHtml}
        </div>

        <div class="countdown-caption">
          <span class="countdown-caption-dates">Các mốc ngày: ${milestoneDates.join(", ")} · Đã hoàn thành ${checkedM}/${monthObj.days} ngày (${pctM}%)</span>
          <span class="countdown-legend">
            <span class="legend-item"><i class="legend-swatch legend-swatch-empty"></i>Còn lại (${remM})</span>
            <span class="legend-item"><i class="legend-swatch legend-swatch-checked"></i>Đã hoàn thành (${checkedM})</span>
          </span>
        </div>
      </article>

      <!-- Daily Audit Quick Note Card -->
      <article class="countdown-card">
        <div class="countdown-card-header">
          <div class="countdown-title-group">
            <div class="countdown-icon-tile" aria-hidden="true">${ICON_NOTE}</div>
            <h2 class="countdown-card-title">Ghi chú nhanh theo ngày</h2>
          </div>
          <div class="countdown-meta-group">
            <button type="button" class="countdown-action-btn" data-open-period="2027">← Xem toàn năm 2027</button>
          </div>
        </div>

        <div class="note-card-row">
          <select id="noteDaySelect" class="note-day-select" aria-label="Chọn ngày ghi chú">
            ${dayOptionsHtml}
          </select>
          <input
            type="text"
            id="noteDayInput"
            class="text-input note-input"
            value="${escapeHtml(currentNoteText)}"
            placeholder="Ghi lại mục tiêu hoặc tổng kết ngắn cho ngày này..."
            maxlength="140"
          />
          <button type="button" id="saveDayNoteBtn" class="btn-teal">Lưu ghi chú</button>
        </div>

        <div class="countdown-caption">
          <span class="countdown-caption-dates">Mẹo: Bấm vào từng ô vuông ở trên để đánh dấu hoàn thành ngày đó. Ô có chấm cam nhỏ là ngày có ghi chú.</span>
        </div>
      </article>
    `;

    // Bind month note events
    const daySelect = document.getElementById("noteDaySelect");
    const dayInput = document.getElementById("noteDayInput");
    const saveNoteBtn = document.getElementById("saveDayNoteBtn");

    daySelect?.addEventListener("change", () => {
      selectedNoteDay = parseInt(daySelect.value, 10) || 1;
      const key = getDateKey(monthObj.num, selectedNoteDay);
      dayInput.value = state.notes[key] || "";
    });

    function saveCurrentNote() {
      const key = getDateKey(monthObj.num, selectedNoteDay);
      const val = dayInput.value.trim();
      if (val) {
        state.notes[key] = val;
        showToast(`Đã lưu ghi chú cho ${pad2(selectedNoteDay)}/${pad2(monthObj.num)}/${TARGET_YEAR}`);
      } else {
        delete state.notes[key];
        showToast(`Đã xóa ghi chú ngày ${pad2(selectedNoteDay)}/${pad2(monthObj.num)}`);
      }
      saveState();
      syncCheckinDayToSupabase(monthObj.num, selectedNoteDay);
      render();
    }

    saveNoteBtn?.addEventListener("click", saveCurrentNote);
    dayInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") saveCurrentNote();
    });
  }

  // Update only clock text nodes every second (smooth, zero flicker)
  function updateLiveClocks() {
    const meta = computeCountdownMeta(activePeriod);
    const pillEl = document.getElementById("livePeriodPill");
    const daysEl = document.querySelector('[data-clock="days"]');
    const hoursEl = document.querySelector('[data-clock="hours"]');
    const minsEl = document.querySelector('[data-clock="minutes"]');
    const secsEl = document.querySelector('[data-clock="seconds"]');
    const captionEl = document.querySelector("[data-clock-caption]");

    if (pillEl) {
      if (meta.phase === "ended") {
        pillEl.textContent = meta.label;
      } else {
        pillEl.textContent = `${meta.label}: ${meta.days}d ${pad2(meta.hours)}:${pad2(meta.minutes)}:${pad2(meta.seconds)}`;
      }
    }

    if (daysEl) daysEl.textContent = String(meta.days);
    if (hoursEl) hoursEl.textContent = pad2(meta.hours);
    if (minsEl) minsEl.textContent = pad2(meta.minutes);
    if (secsEl) secsEl.textContent = pad2(meta.seconds);
    if (captionEl) {
      captionEl.textContent = meta.phase === "upcoming" ? "Ngày nữa bắt đầu" : "Ngày còn lại";
    }
  }

  // ---------------------------------------------------------
  // Event Delegation on Tracking Grid
  // ---------------------------------------------------------
  gridEl?.addEventListener("click", (e) => {
    const dayBtn = e.target.closest(".day-box");
    if (dayBtn) {
      const key = dayBtn.dataset.dateKey;
      const monthNum = parseInt(dayBtn.dataset.month, 10);
      const dayNum = parseInt(dayBtn.dataset.day, 10);
      if (state.checked[key]) {
        delete state.checked[key];
      } else {
        state.checked[key] = true;
      }
      selectedNoteDay = dayNum;
      saveState();
      syncCheckinDayToSupabase(monthNum, dayNum);
      render();
      const status = state.checked[key] ? "Đã hoàn thành" : "Bỏ đánh dấu";
      showToast(`${status}: ${pad2(dayNum)}/${pad2(monthNum)}/${TARGET_YEAR}`);
      return;
    }

    const openPeriodBtn = e.target.closest("[data-open-period]");
    if (openPeriodBtn) {
      setActivePeriod(openPeriodBtn.dataset.openPeriod);
      return;
    }

    const tickNextBtn = e.target.closest("[data-tick-next]");
    if (tickNextBtn) {
      tickNextDayInPeriod(tickNextBtn.dataset.tickNext);
      return;
    }

    const resetBtn = e.target.closest("[data-reset-period]");
    if (resetBtn) {
      resetPeriod(resetBtn.dataset.resetPeriod);
    }
  });

  function tickNextDayInPeriod(periodCode) {
    const targetMonths =
      periodCode === "2027"
        ? MONTHS
        : MONTHS.filter((m) => m.code === periodCode);

    for (const m of targetMonths) {
      for (let d = 1; d <= m.days; d++) {
        const key = getDateKey(m.num, d);
        if (!state.checked[key]) {
          state.checked[key] = true;
          selectedNoteDay = d;
          saveState();
          syncCheckinDayToSupabase(m.num, d);
          render();
          showToast(`Đã đánh dấu ngày ${pad2(d)}/${pad2(m.num)}/${TARGET_YEAR}`);
          return;
        }
      }
    }
    showToast(`Tất cả các ngày trong ${periodCode} đã hoàn thành!`);
  }

  function resetPeriod(periodCode) {
    const targetMonths =
      periodCode === "2027"
        ? MONTHS
        : MONTHS.filter((m) => m.code === periodCode);

    let cleared = 0;
    const clearedDays = [];
    for (const m of targetMonths) {
      for (let d = 1; d <= m.days; d++) {
        const key = getDateKey(m.num, d);
        if (state.checked[key]) {
          delete state.checked[key];
          clearedDays.push({ monthNum: m.num, dayNum: d });
          cleared++;
        }
      }
    }
    saveState();
    clearedDays.forEach(({ monthNum, dayNum }) => {
      syncCheckinDayToSupabase(monthNum, dayNum);
    });
    render();
    showToast(cleared > 0 ? `Đã đặt lại ${cleared} ngày của ${periodCode}` : `${periodCode} chưa có ngày nào được đánh dấu`);
  }

  // ---------------------------------------------------------
  // Top Tabs Switching (2027, M01..M12)
  // ---------------------------------------------------------
  const tabBtns = document.querySelectorAll("#trackingTabsBar .tab-btn");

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

  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      setActivePeriod(btn.dataset.period);
    });
  });

  // ---------------------------------------------------------
  // Mobile Sidebar & Placeholder Nav Buttons
  // ---------------------------------------------------------
  const sidebar = document.getElementById("sidebar");
  const mobileMenuBtn = document.getElementById("mobileMenuBtn");
  const sidebarOverlay = document.getElementById("sidebarOverlay");

  function toggleMobileSidebar(open) {
    const shouldOpen = typeof open === "boolean" ? open : !sidebar.classList.contains("open");
    sidebar.classList.toggle("open", shouldOpen);
    sidebarOverlay.classList.toggle("open", shouldOpen);
  }

  mobileMenuBtn?.addEventListener("click", () => toggleMobileSidebar());
  sidebarOverlay?.addEventListener("click", () => toggleMobileSidebar(false));

  document.querySelectorAll("button.nav-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const label = btn.querySelector(".nav-label")?.textContent?.trim() || "";
      showToast(`Trang "${label}" đang được xây dựng`);
      toggleMobileSidebar(false);
    });
  });

  // ---------------------------------------------------------
  // Initial Render, Load from Supabase & 1-Second Live Countdown Tick
  // ---------------------------------------------------------
  render();
  hydrateCountdownFromSupabase();
  setInterval(updateLiveClocks, 1000);
})();
