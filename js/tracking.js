/* =========================================================
   Life Audit — Monthly Day Timeline & Task Tracking CRUD
   ========================================================= */

(() => {
  const STORAGE_KEY = "life_audit_task_tracking_v1";
  const ACCOUNT_STORAGE_KEY = "life_audit_account_v1";
  const SETTINGS_STORAGE_KEY = "life_audit_settings_v1";

  const WEEKDAYS_VI = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
  const TASK_COLORS = [
    { id: "teal", hex: "#23837b", name: "Xanh ngọc" },
    { id: "terracotta", hex: "#b85c28", name: "Cam đất" },
    { id: "rose", hex: "#c95b7a", name: "Hồng dâu" },
    { id: "lavender", hex: "#7c5db0", name: "Tím oải hương" },
    { id: "sage", hex: "#4e8257", name: "Xanh lá" },
    { id: "sky", hex: "#3b7eb5", name: "Xanh dương" }
  ];

  const todayInfo = getTodayParts();
  const urlParams = new URLSearchParams(window.location.search);
  const yearParam = parseInt(urlParams.get("year"), 10);
  const monthParam = parseInt(urlParams.get("month"), 10);

  let activeYear = !Number.isNaN(yearParam) && yearParam >= 2020 && yearParam <= 2035 ? yearParam : todayInfo.year;
  let activeMonth = !Number.isNaN(monthParam) && monthParam >= 1 && monthParam <= 12 ? monthParam : todayInfo.month; // 1..12
  let selectedAddColor = TASK_COLORS[0].hex;
  let editingTaskId = null;
  let selectedEditColor = TASK_COLORS[0].hex;
  let pendingDeleteId = null;
  let pendingDeleteTimer = null;
  let toastTimer = null;

  let currentUserId = null;
  let trackingIdByPeriod = {}; // { ["YYYY-MM"]: tracking_id }
  let state = loadState();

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

  function getTodayParts() {
    const now = new Date();
    return {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
      midnight: new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    };
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function getDaysInMonth(year, month) {
    return new Date(year, month, 0).getDate();
  }

  function getPeriodKey(year, month) {
    return `${year}-${pad2(month)}`;
  }

  function getActiveTasks() {
    const key = getPeriodKey(activeYear, activeMonth);
    if (!state.tasksByPeriod[key]) {
      state.tasksByPeriod[key] = [];
    }
    return state.tasksByPeriod[key];
  }

  function setActiveTasks(tasks) {
    state.tasksByPeriod[getPeriodKey(activeYear, activeMonth)] = tasks;
  }

  function getDateKey(year, month, day) {
    return `${year}-${pad2(month)}-${pad2(day)}`;
  }

  function formatFullDate(year, month, day) {
    const d = new Date(year, month - 1, day);
    return `${WEEKDAYS_VI[d.getDay()]}, ${pad2(day)}/${pad2(month)}/${year}`;
  }

  function createStarterState() {
    const y = todayInfo.year;
    const m = todayInfo.month;
    const maxSampleDay = Math.max(1, Math.min(todayInfo.day - 1, 12));

    const makeChecks = (patternFn) => {
      const map = {};
      for (let d = 1; d <= maxSampleDay; d++) {
        if (patternFn(d)) {
          map[getDateKey(y, m, d)] = true;
        }
      }
      return map;
    };

    return {
      tasksByPeriod: {
        [getPeriodKey(y, m)]: [
          {
            id: "task-read",
            taskId: null,
            trackingId: null,
            name: "Đọc sách 30 phút",
            color: "#23837b",
            checks: makeChecks((d) => d % 3 !== 0)
          },
          {
            id: "task-workout",
            taskId: null,
            trackingId: null,
            name: "Tập thể dục / Đi bộ",
            color: "#b85c28",
            checks: makeChecks((d) => d % 2 === 1)
          },
          {
            id: "task-journal",
            taskId: null,
            trackingId: null,
            name: "Viết nhật ký & tổng kết ngày",
            color: "#c95b7a",
            checks: makeChecks((d) => d <= Math.max(2, maxSampleDay - 2))
          }
        ]
      }
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.tasksByPeriod && typeof parsed.tasksByPeriod === "object") {
          return { tasksByPeriod: parsed.tasksByPeriod };
        }
        if (parsed && Array.isArray(parsed.tasks)) {
          return {
            tasksByPeriod: {
              [getPeriodKey(todayInfo.year, todayInfo.month)]: parsed.tasks
            }
          };
        }
      }
    } catch (_) {
      // Ignore storage errors
    }
    const starter = createStarterState();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(starter));
    } catch (_) {
      // Ignore
    }
    return starter;
  }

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

  function parseTaskData(rawTaskData) {
    if (!rawTaskData) return { checkin_days: [], hex: TASK_COLORS[0].hex };
    let data = rawTaskData;
    if (typeof rawTaskData === "string") {
      try {
        data = JSON.parse(rawTaskData);
      } catch (_) {
        return { checkin_days: [], hex: TASK_COLORS[0].hex };
      }
    }
    const checkinDays = Array.isArray(data.checkin_days)
      ? data.checkin_days.map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 1 && d <= 31)
      : [];
    const hex = typeof data.hex === "string" && data.hex.trim() ? data.hex.trim() : TASK_COLORS[0].hex;
    return { checkin_days: checkinDays, hex };
  }

  function buildTaskDataJson(task, year, month) {
    const daysCount = getDaysInMonth(year, month);
    const checks = task.checks || {};
    const checkinDays = [];
    for (let d = 1; d <= daysCount; d++) {
      if (checks[getDateKey(year, month, d)]) {
        checkinDays.push(d);
      }
    }
    return {
      checkin_days: checkinDays,
      hex: task.color || TASK_COLORS[0].hex
    };
  }

  async function resolveCurrentUserId(db) {
    const userIdParam = urlParams.get("user_id");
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

  async function fetchTrackingTasksFromSupabase() {
    const db = getSupabaseDb();
    const userId = await resolveCurrentUserId(db);
    currentUserId = userId;

    const { data: trackingRows, error: trackingsError } = await db
      .from("trackings")
      .select("tracking_id, user_id, month, year, created_at")
      .eq("user_id", userId)
      .order("year", { ascending: true })
      .order("month", { ascending: true });

    if (trackingsError) {
      throw trackingsError;
    }

    const trackings = Array.isArray(trackingRows) ? trackingRows : [];
    const nextTrackingIdByPeriod = {};
    const periodInfoByTrackingId = {};

    trackings.forEach((row) => {
      const pKey = getPeriodKey(row.year, row.month);
      nextTrackingIdByPeriod[pKey] = row.tracking_id;
      periodInfoByTrackingId[row.tracking_id] = {
        year: row.year,
        month: row.month,
        key: pKey
      };
    });

    const trackingIds = trackings.map((r) => r.tracking_id);
    let taskRows = [];

    if (trackingIds.length > 0) {
      const { data: rows, error: tasksError } = await db
        .from("task_trackings")
        .select("task_id, tracking_id, title, task_data, created_at")
        .in("tracking_id", trackingIds)
        .order("task_id", { ascending: true });

      if (tasksError) {
        throw tasksError;
      }
      taskRows = Array.isArray(rows) ? rows : [];
    }

    return {
      trackingIdByPeriod: nextTrackingIdByPeriod,
      periodInfoByTrackingId,
      taskRows
    };
  }

  async function ensureTrackingIdForPeriod(year, month) {
    const pKey = getPeriodKey(year, month);
    if (trackingIdByPeriod[pKey] != null) {
      return trackingIdByPeriod[pKey];
    }
    if (currentUserId == null) return null;

    const db = getSupabaseDb();
    const { data, error } = await db
      .from("trackings")
      .insert({
        user_id: currentUserId,
        month,
        year
      })
      .select("tracking_id")
      .single();

    if (error) throw error;
    if (data && data.tracking_id != null) {
      trackingIdByPeriod[pKey] = data.tracking_id;
      return data.tracking_id;
    }
    return null;
  }

  async function createTaskInSupabase(task, year, month) {
    if (currentUserId == null) return null;
    try {
      const trackingId = await ensureTrackingIdForPeriod(year, month);
      if (trackingId == null) return null;

      const db = getSupabaseDb();
      const { data, error } = await db
        .from("task_trackings")
        .insert({
          tracking_id: trackingId,
          title: task.name,
          task_data: buildTaskDataJson(task, year, month)
        })
        .select("task_id, tracking_id")
        .single();

      if (error) throw error;
      return data || null;
    } catch (err) {
      console.error("[Tracking] Không thể thêm task lên Supabase:", err);
      return null;
    }
  }

  async function updateTaskInSupabase(task, year, month) {
    if (currentUserId == null || task.taskId == null) return;
    try {
      const db = getSupabaseDb();
      const { error } = await db
        .from("task_trackings")
        .update({
          title: task.name,
          task_data: buildTaskDataJson(task, year, month)
        })
        .eq("task_id", task.taskId);

      if (error) throw error;
    } catch (err) {
      console.error("[Tracking] Không thể cập nhật task trên Supabase:", err);
    }
  }

  async function deleteTaskInSupabase(taskId) {
    if (currentUserId == null || taskId == null) return;
    try {
      const db = getSupabaseDb();
      const { error } = await db
        .from("task_trackings")
        .delete()
        .eq("task_id", taskId);

      if (error) throw error;
    } catch (err) {
      console.error("[Tracking] Không thể xóa task trên Supabase:", err);
    }
  }

  async function hydrateTrackingFromSupabase() {
    try {
      const result = await fetchTrackingTasksFromSupabase();
      trackingIdByPeriod = result.trackingIdByPeriod;

      const nextTasksByPeriod = {};
      Object.keys(trackingIdByPeriod).forEach((pKey) => {
        nextTasksByPeriod[pKey] = [];
      });

      result.taskRows.forEach((row) => {
        const periodInfo = result.periodInfoByTrackingId[row.tracking_id];
        if (!periodInfo) return;

        const { year, month, key: pKey } = periodInfo;
        const daysCount = getDaysInMonth(year, month);
        const parsed = parseTaskData(row.task_data);

        const checks = {};
        parsed.checkin_days.forEach((dayNum) => {
          if (dayNum >= 1 && dayNum <= daysCount) {
            checks[getDateKey(year, month, dayNum)] = true;
          }
        });

        if (!nextTasksByPeriod[pKey]) {
          nextTasksByPeriod[pKey] = [];
        }

        nextTasksByPeriod[pKey].push({
          id: String(row.task_id),
          taskId: row.task_id,
          trackingId: row.tracking_id,
          name: row.title || "",
          color: parsed.hex,
          checks
        });
      });

      state = { tasksByPeriod: nextTasksByPeriod };
      saveState();
      renderAll();
    } catch (err) {
      console.error("[Tracking] Lỗi khi tải dữ liệu từ Supabase:", err);
      showToast("Không thể tải dữ liệu từ Supabase, đang hiển thị dữ liệu cục bộ");
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      // Ignore storage errors
    }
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

  // SVG Icons
  const ICON_CHECK_MINI = `
    <svg width="8" height="8" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M2.2 6.3L4.8 8.9L9.8 3.5" />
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

  const ICON_EDIT = `
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
      <path d="m15 5 4 4" />
    </svg>
  `;

  const ICON_TRASH = `
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  `;

  // ---------------------------------------------------------
  // DOM References
  // ---------------------------------------------------------
  const activeYearDisplay = document.getElementById("activeYearDisplay");
  const prevYearBtn = document.getElementById("prevYearBtn");
  const nextYearBtn = document.getElementById("nextYearBtn");
  const monthTabBtns = document.querySelectorAll("#monthTabsBar .tab-btn");
  const monthDaysCard = document.getElementById("monthDaysCard");
  const taskSectionTitle = document.getElementById("taskSectionTitle");
  const taskSummaryPill = document.getElementById("taskSummaryPill");
  const addTaskForm = document.getElementById("addTaskForm");
  const newTaskInput = document.getElementById("newTaskInput");
  const addColorPicker = document.getElementById("addColorPicker");
  const taskListEl = document.getElementById("taskList");

  // Edit modal
  const editTaskModal = document.getElementById("editTaskModal");
  const editTaskNameInput = document.getElementById("editTaskNameInput");
  const editColorPicker = document.getElementById("editColorPicker");
  const saveEditTaskBtn = document.getElementById("saveEditTaskBtn");

  // ---------------------------------------------------------
  // Color Swatch Pickers
  // ---------------------------------------------------------
  function renderColorPicker(containerEl, activeHex, onPick) {
    const normalizedActive = String(activeHex || "").toLowerCase();
    containerEl.innerHTML = TASK_COLORS.map(
      (c) => {
        const isSelected = c.hex.toLowerCase() === normalizedActive;
        return `
      <button
        type="button"
        class="color-swatch-btn ${isSelected ? "selected" : ""}"
        style="--swatch-color: ${c.hex}"
        data-color="${c.hex}"
        title="${c.name}"
        aria-label="Chọn màu ${c.name}"
        aria-checked="${isSelected}"
        role="radio"
      ></button>`;
      }
    ).join("");

    containerEl.querySelectorAll(".color-swatch-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        onPick(btn.dataset.color);
      });
    });
  }

  function syncAddColorPicker() {
    renderColorPicker(addColorPicker, selectedAddColor, (hex) => {
      selectedAddColor = hex;
      syncAddColorPicker();
    });
  }

  function syncEditColorPicker() {
    renderColorPicker(editColorPicker, selectedEditColor, (hex) => {
      selectedEditColor = hex;
      syncEditColorPicker();
    });
  }

  // ---------------------------------------------------------
  // Render Card 1: Month Days Timeline (Auto-active passed days)
  // ---------------------------------------------------------
  function renderMonthTimeline() {
    const daysCount = getDaysInMonth(activeYear, activeMonth);
    const monthCode = `M${pad2(activeMonth)}`;
    const today = getTodayParts();

    let passedCount = 0;
    let boxesHtml = "";

    for (let d = 1; d <= daysCount; d++) {
      const cellTime = new Date(activeYear, activeMonth - 1, d).getTime();
      const isPassed = cellTime < today.midnight;
      const isToday = cellTime === today.midnight;

      if (isPassed) passedCount++;

      const classes = ["day-box-timeline"];
      if (isPassed) classes.push("passed");
      if (isToday) classes.push("today");

      const statusLabel = isPassed ? "Đã trôi qua" : isToday ? "Hôm nay" : "Chưa tới";
      const tooltip = `${formatFullDate(activeYear, activeMonth, d)} · ${statusLabel}`;

      boxesHtml += `
        <div
          class="${classes.join(" ")}"
          role="checkbox"
          aria-checked="${isPassed}"
          aria-readonly="true"
          title="${escapeHtml(tooltip)}"
        >
          <span class="day-num">${d}</span>
          <span class="day-check-dot">${isPassed ? ICON_CHECK_MINI : ""}</span>
        </div>
      `;
    }

    const remainingCount = daysCount - passedCount;
    const passedPct = Math.round((passedCount / daysCount) * 100);

    monthDaysCard.innerHTML = `
      <div class="countdown-card-header">
        <div class="countdown-title-group">
          <div class="countdown-icon-tile" aria-hidden="true">${ICON_CALENDAR}</div>
          <h2 class="countdown-card-title">${monthCode} · Các ngày trong tháng ${pad2(activeMonth)} (${activeYear})</h2>
        </div>

        <div class="countdown-meta-group">
          <span class="countdown-pill">Đã trôi qua ${passedCount}/${daysCount} ngày (${passedPct}%)</span>
          <span class="countdown-pill countdown-pill-warm">Còn ${remainingCount} ngày</span>
        </div>
      </div>

      <div class="day-boxes day-boxes-timeline" aria-label="Danh sách các ngày trong tháng ${pad2(activeMonth)}/${activeYear}">
        ${boxesHtml}
      </div>
    `;
  }

  // ---------------------------------------------------------
  // Render Card 2: Task List + Per-Task Tracking Day Boxes
  // ---------------------------------------------------------
  function countTaskChecksInMonth(task, year, month, daysCount) {
    let count = 0;
    const checks = task.checks || {};
    for (let d = 1; d <= daysCount; d++) {
      if (checks[getDateKey(year, month, d)]) count++;
    }
    return count;
  }

  function renderTaskList() {
    const daysCount = getDaysInMonth(activeYear, activeMonth);
    const monthCode = `M${pad2(activeMonth)}`;
    const today = getTodayParts();

    taskSectionTitle.textContent = `Danh sách Task · ${monthCode}/${activeYear}`;

    const activeTasks = getActiveTasks();
    const totalTasks = activeTasks.length;
    if (totalTasks === 0) {
      taskSummaryPill.textContent = "0 task";
      taskListEl.innerHTML = `
        <div class="task-empty-state">
          Chưa có task nào. Hãy nhập tên task ở ô phía trên và bấm <strong>+ Thêm task</strong> để bắt đầu tracking!
        </div>
      `;
      return;
    }

    let totalDoneCells = 0;
    const totalPossibleCells = totalTasks * daysCount;

    const tasksHtml = activeTasks
      .map((task) => {
        const checks = task.checks || {};
        const doneCount = countTaskChecksInMonth(task, activeYear, activeMonth, daysCount);
        totalDoneCells += doneCount;
        const pct = Math.round((doneCount / daysCount) * 100);
        const accent = task.color || TASK_COLORS[0].hex;
        const isConfirmingDelete = pendingDeleteId === task.id;

        let boxesHtml = "";
        for (let d = 1; d <= daysCount; d++) {
          const key = getDateKey(activeYear, activeMonth, d);
          const isChecked = Boolean(checks[key]);
          const cellTime = new Date(activeYear, activeMonth - 1, d).getTime();
          const isToday = cellTime === today.midnight;
          const isPast = cellTime < today.midnight;

          const classes = ["day-box"];
          if (isChecked) classes.push("checked");
          else if (isPast) classes.push("past-unchecked");
          if (isToday) classes.push("today");

          const title = `${task.name} · ${formatFullDate(activeYear, activeMonth, d)} (${isChecked ? "Đã hoàn thành" : "Chưa đánh dấu"})`;

          boxesHtml += `<button
            type="button"
            class="${classes.join(" ")}"
            data-task-id="${escapeHtml(task.id)}"
            data-date-key="${key}"
            data-day="${d}"
            title="${escapeHtml(title)}"
            aria-pressed="${isChecked}"
            aria-label="${escapeHtml(title)}"
          >${d}</button>`;
        }

        return `
          <div class="task-item" style="--task-accent: ${escapeHtml(accent)}" data-task-row="${escapeHtml(task.id)}">
            <div class="task-item-header">
              <div class="task-item-title-wrap">
                <span class="task-color-dot" aria-hidden="true"></span>
                <span class="task-item-name">${escapeHtml(task.name)}</span>
              </div>

              <div class="task-item-actions">
                <span class="task-stat-pill">${doneCount}/${daysCount} ngày · ${pct}%</span>
                <button type="button" class="task-icon-btn" data-edit-task="${escapeHtml(task.id)}">
                  ${ICON_EDIT}
                  <span>Sửa</span>
                </button>
                <button type="button" class="task-icon-btn btn-delete" data-delete-task="${escapeHtml(task.id)}">
                  ${ICON_TRASH}
                  <span>${isConfirmingDelete ? "Chắc chắn?" : "Xóa"}</span>
                </button>
              </div>
            </div>

            <div class="day-boxes task-day-boxes" aria-label="Các ô tracking của ${escapeHtml(task.name)}">
              ${boxesHtml}
            </div>
          </div>
        `;
      })
      .join("");

    const overallPct = totalPossibleCells > 0 ? Math.round((totalDoneCells / totalPossibleCells) * 100) : 0;
    taskSummaryPill.textContent = `${totalTasks} task · ${totalDoneCells} lượt (${overallPct}%)`;
    taskListEl.innerHTML = tasksHtml;
  }

  // ---------------------------------------------------------
  // Sync Header Tabs & Full Render
  // ---------------------------------------------------------
  function syncHeaderControls() {
    activeYearDisplay.textContent = String(activeYear);
    monthTabBtns.forEach((btn) => {
      const m = parseInt(btn.dataset.month, 10);
      const isCurrent = m === activeMonth;
      btn.classList.toggle("active", isCurrent);
      btn.setAttribute("aria-selected", String(isCurrent));
    });
  }

  function renderAll() {
    syncHeaderControls();
    renderMonthTimeline();
    renderTaskList();
  }

  // ---------------------------------------------------------
  // Month & Year Switching Events
  // ---------------------------------------------------------
  monthTabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeMonth = parseInt(btn.dataset.month, 10) || 1;
      clearPendingDelete();
      renderAll();
    });
  });

  prevYearBtn?.addEventListener("click", () => {
    activeYear = Math.max(2020, activeYear - 1);
    clearPendingDelete();
    renderAll();
  });

  nextYearBtn?.addEventListener("click", () => {
    activeYear = Math.min(2035, activeYear + 1);
    clearPendingDelete();
    renderAll();
  });

  // ---------------------------------------------------------
  // Task CRUD: Add, Toggle Day, Edit, Delete
  // ---------------------------------------------------------
  addTaskForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = newTaskInput.value.trim();
    if (!name) {
      showToast("Vui lòng nhập tên task cần thêm");
      newTaskInput.focus();
      return;
    }

    const newTask = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      taskId: null,
      trackingId: trackingIdByPeriod[getPeriodKey(activeYear, activeMonth)] || null,
      name,
      color: selectedAddColor,
      checks: {}
    };

    const currentYear = activeYear;
    const currentMonth = activeMonth;
    getActiveTasks().unshift(newTask);
    saveState();
    newTaskInput.value = "";
    renderTaskList();
    showToast(`Đã thêm task "${name}"`);

    createTaskInSupabase(newTask, currentYear, currentMonth).then((inserted) => {
      if (inserted && inserted.task_id != null) {
        newTask.taskId = inserted.task_id;
        newTask.trackingId = inserted.tracking_id;
        newTask.id = String(inserted.task_id);
        saveState();
        renderTaskList();
      }
    });
  });

  function clearPendingDelete() {
    pendingDeleteId = null;
    clearTimeout(pendingDeleteTimer);
  }

  taskListEl?.addEventListener("click", (e) => {
    // 1. Toggle day checkbox
    const dayBtn = e.target.closest(".day-box");
    if (dayBtn) {
      const taskId = dayBtn.dataset.taskId;
      const dateKey = dayBtn.dataset.dateKey;
      const dayNum = dayBtn.dataset.day;
      const task = getActiveTasks().find((t) => t.id === taskId);
      if (!task) return;

      if (!task.checks) task.checks = {};
      if (task.checks[dateKey]) {
        delete task.checks[dateKey];
      } else {
        task.checks[dateKey] = true;
      }
      saveState();
      updateTaskInSupabase(task, activeYear, activeMonth);
      renderTaskList();
      const actionLabel = task.checks[dateKey] ? "Hoàn thành" : "Bỏ đánh dấu";
      showToast(`${actionLabel}: ${task.name} (${pad2(dayNum)}/${pad2(activeMonth)})`);
      return;
    }

    // 2. Edit task
    const editBtn = e.target.closest("[data-edit-task]");
    if (editBtn) {
      const taskId = editBtn.dataset.editTask;
      openEditModal(taskId);
      return;
    }

    // 3. Delete task (2-click safe confirm)
    const deleteBtn = e.target.closest("[data-delete-task]");
    if (deleteBtn) {
      const taskId = deleteBtn.dataset.deleteTask;
      const task = getActiveTasks().find((t) => t.id === taskId);
      if (!task) return;

      if (pendingDeleteId !== taskId) {
        clearPendingDelete();
        pendingDeleteId = taskId;
        renderTaskList();
        showToast(`Bấm "Chắc chắn?" để xóa task "${task.name}"`);
        pendingDeleteTimer = setTimeout(() => {
          pendingDeleteId = null;
          renderTaskList();
        }, 3500);
      } else {
        clearPendingDelete();
        if (task.taskId != null) {
          deleteTaskInSupabase(task.taskId);
        }
        setActiveTasks(getActiveTasks().filter((t) => t.id !== taskId));
        saveState();
        renderTaskList();
        showToast(`Đã xóa task "${task.name}"`);
      }
    }
  });

  // Edit Modal Logic
  function openEditModal(taskId) {
    const task = getActiveTasks().find((t) => t.id === taskId);
    if (!task) return;
    editingTaskId = task.id;
    editTaskNameInput.value = task.name;
    selectedEditColor = task.color || TASK_COLORS[0].hex;
    syncEditColorPicker();
    editTaskModal.hidden = false;
    setTimeout(() => editTaskNameInput.focus(), 40);
  }

  function closeEditModal() {
    editingTaskId = null;
    editTaskModal.hidden = true;
  }

  function commitEditTask() {
    if (!editingTaskId) return;
    const newName = editTaskNameInput.value.trim();
    if (!newName) {
      showToast("Tên task không được để trống");
      editTaskNameInput.focus();
      return;
    }

    const task = getActiveTasks().find((t) => t.id === editingTaskId);
    if (task) {
      task.name = newName;
      task.color = selectedEditColor;
      saveState();
      updateTaskInSupabase(task, activeYear, activeMonth);
      renderTaskList();
      showToast(`Đã cập nhật task "${newName}"`);
    }
    closeEditModal();
  }

  saveEditTaskBtn?.addEventListener("click", commitEditTask);
  editTaskNameInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") commitEditTask();
  });

  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.closeModal === "editTaskModal") closeEditModal();
    });
  });

  editTaskModal?.addEventListener("click", (e) => {
    if (e.target === editTaskModal) closeEditModal();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !editTaskModal.hidden) {
      closeEditModal();
    }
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
  // Initial Render & Load from Supabase
  // ---------------------------------------------------------
  syncAddColorPicker();
  renderAll();
  hydrateTrackingFromSupabase();
})();
