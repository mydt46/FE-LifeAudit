/* =========================================================
   Life Audit — Monthly Pastel Planner & Task Details Popup
   ========================================================= */

(() => {
  const STORAGE_KEY = "life_audit_planner_v1";
  const ACCOUNT_STORAGE_KEY = "life_audit_account_v1";
  const SETTINGS_STORAGE_KEY = "life_audit_settings_v1";
  const MONTHLY_TYPE_PLANNER = "PLANNER";

  const WEEKDAYS_FULL_VI = [
    "Chủ Nhật",
    "Thứ Hai",
    "Thứ Ba",
    "Thứ Tư",
    "Thứ Năm",
    "Thứ Sáu",
    "Thứ Bảy"
  ];

  const CATEGORIES = {
    work: { label: "Công việc", cls: "cat-work" },
    personal: { label: "Cá nhân", cls: "cat-personal" },
    study: { label: "Học tập", cls: "cat-study" },
    health: { label: "Sức khỏe", cls: "cat-health" },
    important: { label: "Quan trọng", cls: "cat-important" }
  };

  const today = getTodayParts();
  const urlParams = new URLSearchParams(window.location.search);
  const yearParam = parseInt(urlParams.get("year"), 10);
  const monthParam = parseInt(urlParams.get("month"), 10);

  let activeYear = !Number.isNaN(yearParam) && yearParam >= 2020 && yearParam <= 2035 ? yearParam : today.year;
  let activeMonth = !Number.isNaN(monthParam) && monthParam >= 1 && monthParam <= 12 ? monthParam : today.month; // 1..12

  // Modal state
  let formDateKey = null;
  let editingTaskId = null;
  let activeDetailRef = null; // { dateKey, taskId }
  let pendingDeleteConfirm = false;
  let pendingDeleteTimer = null;
  let toastTimer = null;

  let currentUserId = null;
  let monthlyIdByPeriod = {}; // { ["YYYY-MM"]: monthly_id }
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
      day: now.getDate()
    };
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function getPeriodKey(year, month) {
    return `${year}-${pad2(month)}`;
  }

  function getDateKey(year, month, day) {
    return `${year}-${pad2(month)}-${pad2(day)}`;
  }

  function parseDateKey(key) {
    const [y, m, d] = key.split("-").map(Number);
    return { year: y, month: m, day: d };
  }

  function formatFullDateFromKey(key) {
    const { year, month, day } = parseDateKey(key);
    const dt = new Date(year, month - 1, day);
    return `${WEEKDAYS_FULL_VI[dt.getDay()]}, ${pad2(day)}/${pad2(month)}/${year}`;
  }

  function getDaysInMonth(year, month) {
    return new Date(year, month, 0).getDate();
  }

  function createStarterState() {
    const y = today.year;
    const m = today.month;
    const daysInCurrentMonth = getDaysInMonth(y, m);
    const d1 = today.day;
    const d2 = Math.min(daysInCurrentMonth, today.day + 2);
    const d3 = Math.max(1, today.day - 2);

    const byDate = {};
    const addSample = (dayNum, item) => {
      const k = getDateKey(y, m, dayNum);
      if (!byDate[k]) byDate[k] = [];
      byDate[k].push(item);
    };

    addSample(d1, {
      id: "plan-sample-1",
      title: "Review kế hoạch tuần",
      time: "09:00",
      category: "work",
      details: "Kiểm tra lại các đầu việc ưu tiên trong tuần này, chốt mục tiêu quan trọng và sắp xếp lịch làm việc hợp lý.",
      done: false
    });

    addSample(d1, {
      id: "plan-sample-2",
      title: "Đọc sách 30 phút",
      time: "21:00",
      category: "study",
      details: "Đọc chương tiếp theo và ghi lại 3 ý chính đáng nhớ vào sổ tay.",
      done: false
    });

    addSample(d2, {
      id: "plan-sample-3",
      title: "Đi bộ & giãn cơ",
      time: "17:30",
      category: "health",
      details: "Đi bộ nhẹ 30 phút ngoài trời và tập giãn cơ vai gáy sau giờ làm.",
      done: false
    });

    if (d3 !== d1) {
      addSample(d3, {
        id: "plan-sample-4",
        title: "Tổng kết chi tiêu",
        time: "20:00",
        category: "personal",
        details: "Cập nhật bảng chi tiêu đầu tháng và đối chiếu ngân sách cá nhân.",
        done: true
      });
    }

    return { byDate };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.byDate === "object") {
          return { byDate: parsed.byDate };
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

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      // Ignore storage errors
    }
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

  function formatDbTimeToHHMM(dbTime) {
    if (!dbTime) return "";
    const str = String(dbTime).trim();
    const match = str.match(/^(\d{2}:\d{2})/);
    return match ? match[1] : str;
  }

  function toDbStartTime(timeStr) {
    const trimmed = String(timeStr || "").trim();
    if (!trimmed) return null;
    if (/^\d{2}:\d{2}$/.test(trimmed)) return `${trimmed}:00`;
    return trimmed;
  }

  function normalizeCategoryFromDbLabel(dbLabel) {
    const raw = String(dbLabel || "").trim().toLowerCase();
    if (!raw) return "work";
    if (CATEGORIES[raw]) return raw;
    const stripped = raw.startsWith("cat-") ? raw.slice(4) : raw;
    if (CATEGORIES[stripped]) return stripped;
    const matched = Object.entries(CATEGORIES).find(
      ([, cfg]) => cfg.cls.toLowerCase() === raw
    );
    return matched ? matched[0] : "work";
  }

  function toDbLabelFromCategory(categoryKey) {
    return (CATEGORIES[categoryKey] || CATEGORIES.work).cls;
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

  async function fetchPlannerDataFromSupabase() {
    const db = getSupabaseDb();
    const userId = await resolveCurrentUserId(db);
    currentUserId = userId;

    const { data: monthlyRows, error: monthliesError } = await db
      .from("monthlies")
      .select("monthly_id, user_id, monthly_type, month, year, created_at")
      .eq("user_id", userId)
      .eq("monthly_type", MONTHLY_TYPE_PLANNER)
      .order("year", { ascending: true })
      .order("month", { ascending: true });

    if (monthliesError) {
      throw monthliesError;
    }

    const monthlies = Array.isArray(monthlyRows) ? monthlyRows : [];
    const nextMonthlyIdByPeriod = {};
    monthlies.forEach((row) => {
      nextMonthlyIdByPeriod[getPeriodKey(row.year, row.month)] = row.monthly_id;
    });

    const monthlyIds = monthlies.map((r) => r.monthly_id);
    let schedules = [];

    if (monthlyIds.length > 0) {
      const { data: scheduleRows, error: schedulesError } = await db
        .from("schedules")
        .select("schedule_id, daily_id, monthly_id, start_time, end_time, plan, sub_plan, is_done, schedule_date, label, created_at")
        .in("monthly_id", monthlyIds)
        .is("daily_id", null)
        .order("schedule_date", { ascending: true })
        .order("start_time", { ascending: true, nullsFirst: false })
        .order("schedule_id", { ascending: true });

      if (schedulesError) {
        throw schedulesError;
      }
      schedules = Array.isArray(scheduleRows) ? scheduleRows : [];
    }

    return {
      monthlyIdByPeriod: nextMonthlyIdByPeriod,
      schedules
    };
  }

  async function ensurePlannerMonthlyId(year, month) {
    const pKey = getPeriodKey(year, month);
    if (monthlyIdByPeriod[pKey] != null) {
      return monthlyIdByPeriod[pKey];
    }
    if (currentUserId == null) return null;

    const db = getSupabaseDb();
    const { data, error } = await db
      .from("monthlies")
      .insert({
        user_id: currentUserId,
        monthly_type: MONTHLY_TYPE_PLANNER,
        month,
        year
      })
      .select("monthly_id")
      .single();

    if (error) throw error;
    if (data && data.monthly_id != null) {
      monthlyIdByPeriod[pKey] = data.monthly_id;
      return data.monthly_id;
    }
    return null;
  }

  async function createScheduleInSupabase(dateKey, task) {
    if (currentUserId == null) return null;
    try {
      const { year, month } = parseDateKey(dateKey);
      const monthlyId = await ensurePlannerMonthlyId(year, month);
      if (monthlyId == null) return null;

      const db = getSupabaseDb();
      const { data, error } = await db
        .from("schedules")
        .insert({
          daily_id: null,
          monthly_id: monthlyId,
          start_time: toDbStartTime(task.time),
          end_time: null,
          plan: task.title,
          sub_plan: task.details || null,
          is_done: Boolean(task.done),
          schedule_date: dateKey,
          label: toDbLabelFromCategory(task.category)
        })
        .select("schedule_id, monthly_id")
        .single();

      if (error) throw error;
      return data || null;
    } catch (err) {
      console.error("[Planner] Không thể thêm schedule lên Supabase:", err);
      return null;
    }
  }

  async function updateScheduleInSupabase(task) {
    if (currentUserId == null || task.scheduleId == null) return;
    try {
      const db = getSupabaseDb();
      const { error } = await db
        .from("schedules")
        .update({
          start_time: toDbStartTime(task.time),
          plan: task.title,
          sub_plan: task.details || null,
          is_done: Boolean(task.done),
          label: toDbLabelFromCategory(task.category)
        })
        .eq("schedule_id", task.scheduleId);

      if (error) throw error;
    } catch (err) {
      console.error("[Planner] Không thể cập nhật schedule trên Supabase:", err);
    }
  }

  async function deleteScheduleInSupabase(scheduleId) {
    if (currentUserId == null || scheduleId == null) return;
    try {
      const db = getSupabaseDb();
      const { error } = await db
        .from("schedules")
        .delete()
        .eq("schedule_id", scheduleId);

      if (error) throw error;
    } catch (err) {
      console.error("[Planner] Không thể xóa schedule trên Supabase:", err);
    }
  }

  async function hydratePlannerFromSupabase() {
    try {
      const result = await fetchPlannerDataFromSupabase();
      monthlyIdByPeriod = result.monthlyIdByPeriod;

      const nextByDate = {};
      result.schedules.forEach((row) => {
        if (!row.schedule_date) return;
        const dateKey = String(row.schedule_date).slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;

        if (!nextByDate[dateKey]) {
          nextByDate[dateKey] = [];
        }

        nextByDate[dateKey].push({
          id: String(row.schedule_id),
          scheduleId: row.schedule_id,
          monthlyId: row.monthly_id,
          title: row.plan || "",
          time: formatDbTimeToHHMM(row.start_time),
          category: normalizeCategoryFromDbLabel(row.label),
          details: row.sub_plan || "",
          done: Boolean(row.is_done)
        });
      });

      Object.keys(nextByDate).forEach((k) => sortDayTasks(nextByDate[k]));

      state = { byDate: nextByDate };
      saveState();
      renderCalendar();
    } catch (err) {
      console.error("[Planner] Lỗi khi tải dữ liệu từ Supabase:", err);
      showToast("Không thể tải dữ liệu từ Supabase, đang hiển thị dữ liệu cục bộ");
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

  function sortDayTasks(tasks) {
    return tasks.sort((a, b) => {
      if (a.time && b.time) return a.time.localeCompare(b.time);
      if (a.time) return -1;
      if (b.time) return 1;
      return 0;
    });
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

  // ---------------------------------------------------------
  // DOM References
  // ---------------------------------------------------------
  const activeYearDisplay = document.getElementById("activeYearDisplay");
  const prevYearBtn = document.getElementById("prevYearBtn");
  const nextYearBtn = document.getElementById("nextYearBtn");
  const monthTabBtns = document.querySelectorAll("#plannerTabsBar .tab-btn");
  const plannerMonthSummary = document.getElementById("plannerMonthSummary");
  const calendarGridEl = document.getElementById("plannerCalendarGrid");

  // Add / Edit Form Modal
  const formModal = document.getElementById("plannerFormModal");
  const formTitleEl = document.getElementById("plannerFormTitle");
  const formDateLabelEl = document.getElementById("plannerFormDateLabel");
  const taskFormEl = document.getElementById("plannerTaskForm");
  const taskTitleInput = document.getElementById("taskTitleInput");
  const taskTimeInput = document.getElementById("taskTimeInput");
  const taskCategorySelect = document.getElementById("taskCategorySelect");
  const taskDetailInput = document.getElementById("taskDetailInput");
  const formSubmitBtn = document.getElementById("plannerFormSubmitBtn");

  // Task Details Popup Modal
  const detailModal = document.getElementById("plannerDetailModal");
  const detailCategoryBadge = document.getElementById("detailCategoryBadge");
  const detailStatusBadge = document.getElementById("detailStatusBadge");
  const detailTaskTitle = document.getElementById("detailTaskTitle");
  const detailDateText = document.getElementById("detailDateText");
  const detailTimeRow = document.getElementById("detailTimeRow");
  const detailTimeText = document.getElementById("detailTimeText");
  const detailNotesText = document.getElementById("detailNotesText");
  const detailDeleteBtn = document.getElementById("detailDeleteBtn");
  const detailEditBtn = document.getElementById("detailEditBtn");
  const detailToggleDoneBtn = document.getElementById("detailToggleDoneBtn");

  // ---------------------------------------------------------
  // Render Header & Pastel Monthly Calendar Grid
  // ---------------------------------------------------------
  function syncHeader() {
    activeYearDisplay.textContent = String(activeYear);
    monthTabBtns.forEach((btn) => {
      const m = parseInt(btn.dataset.month, 10);
      const isCurrent = m === activeMonth;
      btn.classList.toggle("active", isCurrent);
      btn.setAttribute("aria-selected", String(isCurrent));
    });
  }

  function renderCalendar() {
    syncHeader();

    const firstWeekday = new Date(activeYear, activeMonth - 1, 1).getDay(); // 0=Sun..6=Sat
    const daysInMonth = getDaysInMonth(activeYear, activeMonth);
    const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;
    const lastRowStart = totalCells - 7;

    let monthTotalTasks = 0;
    let monthDoneTasks = 0;
    let cellsHtml = "";

    for (let i = 0; i < totalCells; i++) {
      const dayNum = i - firstWeekday + 1;
      const isLastRow = i >= lastRowStart;

      if (dayNum < 1 || dayNum > daysInMonth) {
        cellsHtml += `<div class="planner-cell is-empty ${isLastRow ? "last-row" : ""}" aria-hidden="true"></div>`;
        continue;
      }

      const dateKey = getDateKey(activeYear, activeMonth, dayNum);
      const isToday =
        activeYear === today.year &&
        activeMonth === today.month &&
        dayNum === today.day;

      const dayTasks = state.byDate[dateKey] || [];
      monthTotalTasks += dayTasks.length;
      monthDoneTasks += dayTasks.filter((t) => t.done).length;

      const tasksHtml = dayTasks
        .map((task) => {
          const cat = CATEGORIES[task.category] || CATEGORIES.work;
          const timeHtml = task.time
            ? `<span class="planner-chip-time">${escapeHtml(task.time)}</span>`
            : `<span class="planner-chip-dot" aria-hidden="true"></span>`;

          return `
            <button
              type="button"
              class="planner-task-chip ${cat.cls} ${task.done ? "is-done" : ""}"
              data-open-task="${escapeHtml(task.id)}"
              data-date-key="${dateKey}"
              title="${escapeHtml(task.title)}"
            >
              ${timeHtml}
              <span class="planner-chip-title">${escapeHtml(task.title)}</span>
            </button>
          `;
        })
        .join("");

      cellsHtml += `
        <div class="planner-cell ${isToday ? "is-today" : ""} ${isLastRow ? "last-row" : ""}" role="gridcell" data-cell-date="${dateKey}">
          <div class="planner-cell-top">
            <span class="planner-day-num">${dayNum}</span>
            <button
              type="button"
              class="planner-add-btn"
              data-add-date="${dateKey}"
              title="Thêm task cho ngày ${pad2(dayNum)}/${pad2(activeMonth)}/${activeYear}"
              aria-label="Thêm task cho ngày ${pad2(dayNum)} tháng ${pad2(activeMonth)}"
            >+</button>
          </div>
          <div class="planner-cell-tasks">
            ${tasksHtml}
          </div>
        </div>
      `;
    }

    calendarGridEl.innerHTML = cellsHtml;
    plannerMonthSummary.textContent =
      monthTotalTasks === 0
        ? `M${pad2(activeMonth)}/${activeYear} · 0 task`
        : `M${pad2(activeMonth)}/${activeYear} · ${monthDoneTasks}/${monthTotalTasks} hoàn thành`;
  }

  // ---------------------------------------------------------
  // Month & Year Controls
  // ---------------------------------------------------------
  monthTabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeMonth = parseInt(btn.dataset.month, 10) || 1;
      renderCalendar();
    });
  });

  prevYearBtn?.addEventListener("click", () => {
    activeYear = Math.max(2020, activeYear - 1);
    renderCalendar();
  });

  nextYearBtn?.addEventListener("click", () => {
    activeYear = Math.min(2035, activeYear + 1);
    renderCalendar();
  });

  // ---------------------------------------------------------
  // Calendar Grid Click Delegation (+ Add & Click Task Details)
  // ---------------------------------------------------------
  calendarGridEl?.addEventListener("click", (e) => {
    const addBtn = e.target.closest("[data-add-date]");
    if (addBtn) {
      openAddModal(addBtn.dataset.addDate);
      return;
    }

    const taskChip = e.target.closest("[data-open-task]");
    if (taskChip) {
      openDetailModal(taskChip.dataset.dateKey, taskChip.dataset.openTask);
    }
  });

  // ---------------------------------------------------------
  // Modal 1: Add / Edit Task Form
  // ---------------------------------------------------------
  function openAddModal(dateKey) {
    formDateKey = dateKey;
    editingTaskId = null;
    formTitleEl.textContent = "Thêm task mới";
    formDateLabelEl.textContent = formatFullDateFromKey(dateKey);
    formSubmitBtn.textContent = "Thêm task";

    taskTitleInput.value = "";
    taskTimeInput.value = "";
    taskCategorySelect.value = "work";
    taskDetailInput.value = "";

    formModal.hidden = false;
    setTimeout(() => taskTitleInput.focus(), 40);
  }

  function openEditModal(dateKey, task) {
    formDateKey = dateKey;
    editingTaskId = task.id;
    formTitleEl.textContent = "Sửa task";
    formDateLabelEl.textContent = formatFullDateFromKey(dateKey);
    formSubmitBtn.textContent = "Lưu thay đổi";

    taskTitleInput.value = task.title || "";
    taskTimeInput.value = task.time || "";
    taskCategorySelect.value = task.category || "work";
    taskDetailInput.value = task.details || "";

    formModal.hidden = false;
    setTimeout(() => taskTitleInput.focus(), 40);
  }

  function closeFormModal() {
    formModal.hidden = true;
    formDateKey = null;
    editingTaskId = null;
  }

  taskFormEl?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!formDateKey) return;

    const title = taskTitleInput.value.trim();
    if (!title) {
      showToast("Vui lòng nhập tên task");
      taskTitleInput.focus();
      return;
    }

    const time = taskTimeInput.value.trim();
    const category = taskCategorySelect.value || "work";
    const details = taskDetailInput.value.trim();

    if (!state.byDate[formDateKey]) {
      state.byDate[formDateKey] = [];
    }

    if (editingTaskId) {
      const existing = state.byDate[formDateKey].find((t) => t.id === editingTaskId);
      if (existing) {
        existing.title = title;
        existing.time = time;
        existing.category = category;
        existing.details = details;
        updateScheduleInSupabase(existing);
      }
      sortDayTasks(state.byDate[formDateKey]);
      saveState();
      renderCalendar();
      showToast(`Đã cập nhật "${title}"`);
    } else {
      const targetDateKey = formDateKey;
      const newTask = {
        id: `plan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        scheduleId: null,
        monthlyId: null,
        title,
        time,
        category,
        details,
        done: false
      };
      state.byDate[targetDateKey].push(newTask);
      sortDayTasks(state.byDate[targetDateKey]);
      saveState();
      renderCalendar();
      showToast(`Đã thêm "${title}"`);

      createScheduleInSupabase(targetDateKey, newTask).then((inserted) => {
        if (inserted && inserted.schedule_id != null) {
          const oldId = newTask.id;
          newTask.scheduleId = inserted.schedule_id;
          newTask.monthlyId = inserted.monthly_id;
          newTask.id = String(inserted.schedule_id);
          if (activeDetailRef && activeDetailRef.taskId === oldId) {
            activeDetailRef.taskId = newTask.id;
          }
          saveState();
          renderCalendar();
        }
      });
    }

    closeFormModal();
  });

  // ---------------------------------------------------------
  // Modal 2: Task Details Popup
  // ---------------------------------------------------------
  function getActiveDetailTask() {
    if (!activeDetailRef) return null;
    const list = state.byDate[activeDetailRef.dateKey] || [];
    return list.find((t) => t.id === activeDetailRef.taskId) || null;
  }

  function resetDeleteConfirm() {
    pendingDeleteConfirm = false;
    clearTimeout(pendingDeleteTimer);
    if (detailDeleteBtn) detailDeleteBtn.textContent = "Xóa";
  }

  function renderDetailModalContent() {
    const task = getActiveDetailTask();
    if (!task || !activeDetailRef) {
      closeDetailModal();
      return;
    }

    const cat = CATEGORIES[task.category] || CATEGORIES.work;
    detailCategoryBadge.className = `detail-category-badge ${cat.cls}`;
    detailCategoryBadge.textContent = cat.label;

    detailStatusBadge.textContent = task.done ? "Đã hoàn thành" : "Đang thực hiện";
    detailStatusBadge.classList.toggle("is-done", Boolean(task.done));

    detailTaskTitle.textContent = task.title;
    detailTaskTitle.classList.toggle("is-done", Boolean(task.done));

    detailDateText.textContent = formatFullDateFromKey(activeDetailRef.dateKey);

    if (task.time) {
      detailTimeRow.hidden = false;
      detailTimeText.textContent = task.time;
    } else {
      detailTimeRow.hidden = true;
    }

    if (task.details && task.details.trim()) {
      detailNotesText.textContent = task.details.trim();
      detailNotesText.classList.remove("is-empty");
    } else {
      detailNotesText.textContent = "Chưa có mô tả chi tiết cho task này.";
      detailNotesText.classList.add("is-empty");
    }

    detailToggleDoneBtn.textContent = task.done ? "Đánh dấu chưa xong" : "Đánh dấu xong";
  }

  function openDetailModal(dateKey, taskId) {
    activeDetailRef = { dateKey, taskId };
    resetDeleteConfirm();
    renderDetailModalContent();
    detailModal.hidden = false;
  }

  function closeDetailModal() {
    detailModal.hidden = true;
    activeDetailRef = null;
    resetDeleteConfirm();
  }

  detailToggleDoneBtn?.addEventListener("click", () => {
    const task = getActiveDetailTask();
    if (!task) return;
    task.done = !task.done;
    saveState();
    updateScheduleInSupabase(task);
    renderCalendar();
    renderDetailModalContent();
    showToast(task.done ? `Đã hoàn thành "${task.title}"` : `Đã mở lại "${task.title}"`);
  });

  detailEditBtn?.addEventListener("click", () => {
    const task = getActiveDetailTask();
    if (!task || !activeDetailRef) return;
    const { dateKey } = activeDetailRef;
    closeDetailModal();
    openEditModal(dateKey, task);
  });

  detailDeleteBtn?.addEventListener("click", () => {
    const task = getActiveDetailTask();
    if (!task || !activeDetailRef) return;

    if (!pendingDeleteConfirm) {
      pendingDeleteConfirm = true;
      detailDeleteBtn.textContent = "Chắc chắn xóa?";
      pendingDeleteTimer = setTimeout(resetDeleteConfirm, 3200);
      return;
    }

    const { dateKey, taskId } = activeDetailRef;
    const title = task.title;
    if (task.scheduleId != null) {
      deleteScheduleInSupabase(task.scheduleId);
    }
    state.byDate[dateKey] = (state.byDate[dateKey] || []).filter((t) => t.id !== taskId);
    if (state.byDate[dateKey].length === 0) {
      delete state.byDate[dateKey];
    }
    saveState();
    renderCalendar();
    closeDetailModal();
    showToast(`Đã xóa task "${title}"`);
  });

  // Shared Modal Close Handlers
  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.closeModal === "plannerFormModal") closeFormModal();
      if (btn.dataset.closeModal === "plannerDetailModal") closeDetailModal();
    });
  });

  formModal?.addEventListener("click", (e) => {
    if (e.target === formModal) closeFormModal();
  });

  detailModal?.addEventListener("click", (e) => {
    if (e.target === detailModal) closeDetailModal();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!formModal.hidden) closeFormModal();
      if (!detailModal.hidden) closeDetailModal();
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
  renderCalendar();
  hydratePlannerFromSupabase();
})();
