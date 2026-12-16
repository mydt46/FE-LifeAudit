/* =========================================================
   Life Audit — Monthly Pastel Planner Component
   ========================================================= */

import {
  MONTHLY_TYPES,
  PLANNER_CATEGORIES,
  STORAGE_KEYS,
  TIMING_MS,
  YEAR_BOUNDS,
} from "../config/constants.js";
import * as api from "../services/api.js";
import {
  byId,
  escapeHtml,
  formatDateKey,
  formatDbTimeToHHMM,
  formatFullDateFromKey,
  generateTempId,
  getDaysInMonth,
  getPeriodKey,
  getTodayParts,
  isIsoDateString,
  pad2,
  parseBoundedYearMonth,
  parseDateKeyParts,
  qsa,
  readStorageJson,
  showToast,
  sortDayTasksByTime,
  toDbTime,
  writeStorageJson,
} from "../utils/helpers.js";
import { bindModals, closeModal, openModal } from "./modal.js";

// ---------------------------------------------------------
// Pure Data Helpers & Mappers
// ---------------------------------------------------------
function createStarterState(today) {
  const { year: y, month: m, day } = today;
  const daysInCurrentMonth = getDaysInMonth(y, m);
  const d1 = day;
  const d2 = Math.min(daysInCurrentMonth, day + 2);
  const d3 = Math.max(1, day - 2);

  const byDate = {};
  const addSample = (dayNum, item) => {
    const k = formatDateKey(y, m, dayNum);
    if (!byDate[k]) byDate[k] = [];
    byDate[k].push(item);
  };

  addSample(d1, {
    id: "plan-sample-1",
    title: "Review kế hoạch tuần",
    time: "09:00",
    category: "work",
    details:
      "Kiểm tra lại các đầu việc ưu tiên trong tuần này, chốt mục tiêu quan trọng và sắp xếp lịch làm việc hợp lý.",
    done: false,
  });
  addSample(d1, {
    id: "plan-sample-2",
    title: "Đọc sách 30 phút",
    time: "21:00",
    category: "study",
    details: "Đọc chương tiếp theo và ghi lại 3 ý chính đáng nhớ vào sổ tay.",
    done: false,
  });
  addSample(d2, {
    id: "plan-sample-3",
    title: "Đi bộ & giãn cơ",
    time: "17:30",
    category: "health",
    details: "Đi bộ nhẹ 30 phút ngoài trời và tập giãn cơ vai gáy sau giờ làm.",
    done: false,
  });
  if (d3 !== d1) {
    addSample(d3, {
      id: "plan-sample-4",
      title: "Tổng kết chi tiêu",
      time: "20:00",
      category: "personal",
      details: "Cập nhật bảng chi tiêu đầu tháng và đối chiếu ngân sách cá nhân.",
      done: true,
    });
  }

  return { byDate };
}

function loadPlannerState(today) {
  const parsed = readStorageJson(STORAGE_KEYS.PLANNER, null);
  if (parsed && typeof parsed.byDate === "object") {
    return { byDate: parsed.byDate };
  }
  const starter = createStarterState(today);
  writeStorageJson(STORAGE_KEYS.PLANNER, starter);
  return starter;
}

function normalizeCategoryFromDbLabel(dbLabel) {
  const raw = String(dbLabel || "").trim().toLowerCase();
  if (!raw) return "work";
  if (PLANNER_CATEGORIES[raw]) return raw;
  const stripped = raw.startsWith("cat-") ? raw.slice(4) : raw;
  if (PLANNER_CATEGORIES[stripped]) return stripped;
  const matched = Object.entries(PLANNER_CATEGORIES).find(
    ([, cfg]) => cfg.cls.toLowerCase() === raw
  );
  return matched ? matched[0] : "work";
}

function toDbLabelFromCategory(categoryKey) {
  return (PLANNER_CATEGORIES[categoryKey] || PLANNER_CATEGORIES.work).cls;
}

function collectPlannerDom() {
  return {
    activeYearDisplay: byId("activeYearDisplay"),
    prevYearBtn: byId("prevYearBtn"),
    nextYearBtn: byId("nextYearBtn"),
    monthTabBtns: qsa("#plannerTabsBar .tab-btn"),
    plannerMonthSummary: byId("plannerMonthSummary"),
    calendarGridEl: byId("plannerCalendarGrid"),
    formModal: byId("plannerFormModal"),
    formTitleEl: byId("plannerFormTitle"),
    formDateLabelEl: byId("plannerFormDateLabel"),
    taskFormEl: byId("plannerTaskForm"),
    taskTitleInput: byId("taskTitleInput"),
    taskTimeInput: byId("taskTimeInput"),
    taskCategorySelect: byId("taskCategorySelect"),
    taskDetailInput: byId("taskDetailInput"),
    formSubmitBtn: byId("plannerFormSubmitBtn"),
    detailModal: byId("plannerDetailModal"),
    detailCategoryBadge: byId("detailCategoryBadge"),
    detailStatusBadge: byId("detailStatusBadge"),
    detailTaskTitle: byId("detailTaskTitle"),
    detailDateText: byId("detailDateText"),
    detailTimeRow: byId("detailTimeRow"),
    detailTimeText: byId("detailTimeText"),
    detailNotesText: byId("detailNotesText"),
    detailDeleteBtn: byId("detailDeleteBtn"),
    detailEditBtn: byId("detailEditBtn"),
    detailToggleDoneBtn: byId("detailToggleDoneBtn"),
  };
}

// ---------------------------------------------------------
// Main Planner Controller
// ---------------------------------------------------------
export function initPlannerPage() {
  const today = getTodayParts();
  const urlParams = new URLSearchParams(window.location.search);
  const initialPeriod = parseBoundedYearMonth(urlParams, today.year, today.month);
  const dom = collectPlannerDom();

  let activeYear = initialPeriod.year;
  let activeMonth = initialPeriod.month;
  let formDateKey = null;
  let editingTaskId = null;
  let activeDetailRef = null;
  let pendingDeleteConfirm = false;
  let pendingDeleteTimer = null;
  let currentUserId = null;
  let monthlyIdByPeriod = {};
  let periodLoadSeq = 0;
  let state = loadPlannerState(today);

  const saveState = () => writeStorageJson(STORAGE_KEYS.PLANNER, state);

  // --- Supabase Sync ---
  async function ensurePlannerMonthlyId(year, month) {
    const pKey = getPeriodKey(year, month);
    if (monthlyIdByPeriod[pKey] != null) return monthlyIdByPeriod[pKey];
    if (currentUserId == null) return null;
    const monthlyId = await api.createMonthly(currentUserId, MONTHLY_TYPES.PLANNER, year, month);
    if (monthlyId != null) monthlyIdByPeriod[pKey] = monthlyId;
    return monthlyId;
  }

  async function createScheduleInSupabase(dateKey, task) {
    if (currentUserId == null) return null;
    try {
      const { year, month } = parseDateKeyParts(dateKey);
      const monthlyId = await ensurePlannerMonthlyId(year, month);
      if (monthlyId == null) return null;
      return await api.createSchedule({
        daily_id: null,
        monthly_id: monthlyId,
        start_time: toDbTime(task.time),
        end_time: null,
        plan: task.title,
        sub_plan: task.details || null,
        is_done: Boolean(task.done),
        schedule_date: dateKey,
        label: toDbLabelFromCategory(task.category),
      });
    } catch (_) {
      return null;
    }
  }

  function updateScheduleInSupabase(task) {
    if (currentUserId == null || task.scheduleId == null) return;
    api
      .updateSchedule(task.scheduleId, {
        start_time: toDbTime(task.time),
        plan: task.title,
        sub_plan: task.details || null,
        is_done: Boolean(task.done),
        label: toDbLabelFromCategory(task.category),
      })
      .catch(() => {});
  }

  function clearCachedPeriodTasks(periodKey) {
    const prefix = `${periodKey}-`;
    Object.keys(state.byDate).forEach((dateKey) => {
      if (dateKey.startsWith(prefix)) delete state.byDate[dateKey];
    });
  }

  async function loadPeriodFromSupabase(year, month) {
    const seq = ++periodLoadSeq;
    const pKey = getPeriodKey(year, month);

    try {
      if (currentUserId == null) {
        currentUserId = await api.resolveCurrentUserId(urlParams.get("user_id"));
        if (seq !== periodLoadSeq) return;
      }

      const monthlyRow = await api.fetchMonthlyByPeriod(
        currentUserId,
        MONTHLY_TYPES.PLANNER,
        year,
        month
      );
      if (seq !== periodLoadSeq) return;

      if (monthlyRow && monthlyRow.monthly_id != null) {
        monthlyIdByPeriod[pKey] = monthlyRow.monthly_id;
      } else {
        delete monthlyIdByPeriod[pKey];
      }

      const scheduleRows =
        monthlyRow && monthlyRow.monthly_id != null
          ? await api.fetchPlannerSchedules(monthlyRow.monthly_id)
          : [];
      if (seq !== periodLoadSeq) return;

      clearCachedPeriodTasks(pKey);
      const updatedKeys = new Set();

      scheduleRows.forEach((row) => {
        if (!row.schedule_date) return;
        const dateKey = String(row.schedule_date).slice(0, 10);
        if (!isIsoDateString(dateKey)) return;
        if (!state.byDate[dateKey]) state.byDate[dateKey] = [];
        state.byDate[dateKey].push({
          id: String(row.schedule_id),
          scheduleId: row.schedule_id,
          monthlyId: row.monthly_id,
          title: row.plan || "",
          time: formatDbTimeToHHMM(row.start_time),
          category: normalizeCategoryFromDbLabel(row.label),
          details: row.sub_plan || "",
          done: Boolean(row.is_done),
        });
        updatedKeys.add(dateKey);
      });

      updatedKeys.forEach((k) => sortDayTasksByTime(state.byDate[k]));
      saveState();
      renderCalendar();
    } catch (_) {
      if (seq !== periodLoadSeq) return;
      showToast("Không thể tải dữ liệu từ Supabase, đang hiển thị dữ liệu cục bộ");
    }
  }

  // --- Render Functions ---
  function syncHeader() {
    dom.activeYearDisplay.textContent = String(activeYear);
    dom.monthTabBtns.forEach((btn) => {
      const isCurrent = parseInt(btn.dataset.month, 10) === activeMonth;
      btn.classList.toggle("active", isCurrent);
      btn.setAttribute("aria-selected", String(isCurrent));
    });
  }

  function buildTaskChipHtml(task, dateKey) {
    const cat = PLANNER_CATEGORIES[task.category] || PLANNER_CATEGORIES.work;
    const timeHtml = task.time
      ? `<span class="planner-chip-time">${escapeHtml(task.time)}</span>`
      : `<span class="planner-chip-dot" aria-hidden="true"></span>`;
    return `
      <button type="button" class="planner-task-chip ${cat.cls} ${task.done ? "is-done" : ""}"
        data-open-task="${escapeHtml(task.id)}" data-date-key="${dateKey}" title="${escapeHtml(task.title)}">
        ${timeHtml}
        <span class="planner-chip-title">${escapeHtml(task.title)}</span>
      </button>
    `;
  }

  function renderCalendar() {
    syncHeader();
    const firstWeekday = new Date(activeYear, activeMonth - 1, 1).getDay();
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

      const dateKey = formatDateKey(activeYear, activeMonth, dayNum);
      const isToday = activeYear === today.year && activeMonth === today.month && dayNum === today.day;
      const dayTasks = state.byDate[dateKey] || [];
      monthTotalTasks += dayTasks.length;
      monthDoneTasks += dayTasks.filter((t) => t.done).length;

      cellsHtml += `
        <div class="planner-cell ${isToday ? "is-today" : ""} ${isLastRow ? "last-row" : ""}" role="gridcell" data-cell-date="${dateKey}">
          <div class="planner-cell-top">
            <span class="planner-day-num">${dayNum}</span>
            <button type="button" class="planner-add-btn" data-add-date="${dateKey}"
              title="Thêm task cho ngày ${pad2(dayNum)}/${pad2(activeMonth)}/${activeYear}"
              aria-label="Thêm task cho ngày ${pad2(dayNum)} tháng ${pad2(activeMonth)}">+</button>
          </div>
          <div class="planner-cell-tasks">${dayTasks.map((t) => buildTaskChipHtml(t, dateKey)).join("")}</div>
        </div>
      `;
    }

    dom.calendarGridEl.innerHTML = cellsHtml;
    dom.plannerMonthSummary.textContent =
      monthTotalTasks === 0
        ? `M${pad2(activeMonth)}/${activeYear} · 0 task`
        : `M${pad2(activeMonth)}/${activeYear} · ${monthDoneTasks}/${monthTotalTasks} hoàn thành`;
  }

  // --- Form & Detail Modals ---
  function openAddModal(dateKey) {
    formDateKey = dateKey;
    editingTaskId = null;
    dom.formTitleEl.textContent = "Thêm task mới";
    dom.formDateLabelEl.textContent = formatFullDateFromKey(dateKey);
    dom.formSubmitBtn.textContent = "Thêm task";
    dom.taskTitleInput.value = "";
    dom.taskTimeInput.value = "";
    dom.taskCategorySelect.value = "work";
    dom.taskDetailInput.value = "";
    openModal(dom.formModal, dom.taskTitleInput);
  }

  function openEditModal(dateKey, task) {
    formDateKey = dateKey;
    editingTaskId = task.id;
    dom.formTitleEl.textContent = "Sửa task";
    dom.formDateLabelEl.textContent = formatFullDateFromKey(dateKey);
    dom.formSubmitBtn.textContent = "Lưu thay đổi";
    dom.taskTitleInput.value = task.title || "";
    dom.taskTimeInput.value = task.time || "";
    dom.taskCategorySelect.value = task.category || "work";
    dom.taskDetailInput.value = task.details || "";
    openModal(dom.formModal, dom.taskTitleInput);
  }

  function closeFormModal() {
    closeModal(dom.formModal);
    formDateKey = null;
    editingTaskId = null;
  }

  function getActiveDetailTask() {
    if (!activeDetailRef) return null;
    return (state.byDate[activeDetailRef.dateKey] || []).find((t) => t.id === activeDetailRef.taskId) || null;
  }

  function resetDeleteConfirm() {
    pendingDeleteConfirm = false;
    clearTimeout(pendingDeleteTimer);
    if (dom.detailDeleteBtn) dom.detailDeleteBtn.textContent = "Xóa";
  }

  function closeDetailModal() {
    closeModal(dom.detailModal);
    activeDetailRef = null;
    resetDeleteConfirm();
  }

  function renderDetailModalContent() {
    const task = getActiveDetailTask();
    if (!task || !activeDetailRef) return closeDetailModal();

    const cat = PLANNER_CATEGORIES[task.category] || PLANNER_CATEGORIES.work;
    dom.detailCategoryBadge.className = `detail-category-badge ${cat.cls}`;
    dom.detailCategoryBadge.textContent = cat.label;
    dom.detailStatusBadge.textContent = task.done ? "Đã hoàn thành" : "Đang thực hiện";
    dom.detailStatusBadge.classList.toggle("is-done", Boolean(task.done));
    dom.detailTaskTitle.textContent = task.title;
    dom.detailTaskTitle.classList.toggle("is-done", Boolean(task.done));
    dom.detailDateText.textContent = formatFullDateFromKey(activeDetailRef.dateKey);

    dom.detailTimeRow.hidden = !task.time;
    if (task.time) dom.detailTimeText.textContent = task.time;

    const hasDetails = Boolean(task.details && task.details.trim());
    dom.detailNotesText.textContent = hasDetails
      ? task.details.trim()
      : "Chưa có mô tả chi tiết cho task này.";
    dom.detailNotesText.classList.toggle("is-empty", !hasDetails);
    dom.detailToggleDoneBtn.textContent = task.done ? "Đánh dấu chưa xong" : "Đánh dấu xong";
  }

  function openDetailModal(dateKey, taskId) {
    activeDetailRef = { dateKey, taskId };
    resetDeleteConfirm();
    renderDetailModalContent();
    openModal(dom.detailModal);
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    if (!formDateKey) return;
    const title = dom.taskTitleInput.value.trim();
    if (!title) {
      showToast("Vui lòng nhập tên task");
      dom.taskTitleInput.focus();
      return;
    }

    const time = dom.taskTimeInput.value.trim();
    const category = dom.taskCategorySelect.value || "work";
    const details = dom.taskDetailInput.value.trim();
    if (!state.byDate[formDateKey]) state.byDate[formDateKey] = [];

    if (editingTaskId) {
      const existing = state.byDate[formDateKey].find((t) => t.id === editingTaskId);
      if (existing) {
        Object.assign(existing, { title, time, category, details });
        updateScheduleInSupabase(existing);
      }
      sortDayTasksByTime(state.byDate[formDateKey]);
      saveState();
      renderCalendar();
      showToast(`Đã cập nhật "${title}"`);
    } else {
      const targetDateKey = formDateKey;
      const newTask = {
        id: generateTempId("plan"),
        scheduleId: null,
        monthlyId: null,
        title,
        time,
        category,
        details,
        done: false,
      };
      state.byDate[targetDateKey].push(newTask);
      sortDayTasksByTime(state.byDate[targetDateKey]);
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
  }

  function switchPeriod(nextYear, nextMonth) {
    activeYear = nextYear;
    activeMonth = nextMonth;
    renderCalendar();
    loadPeriodFromSupabase(activeYear, activeMonth);
  }

  function bindEvents() {
    dom.monthTabBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetMonth = parseInt(btn.dataset.month, 10) || 1;
        switchPeriod(activeYear, targetMonth);
      });
    });

    dom.prevYearBtn?.addEventListener("click", () => {
      switchPeriod(Math.max(YEAR_BOUNDS.MIN, activeYear - 1), 12);
    });

    dom.nextYearBtn?.addEventListener("click", () => {
      switchPeriod(Math.min(YEAR_BOUNDS.MAX, activeYear + 1), 1);
    });

    dom.calendarGridEl?.addEventListener("click", (e) => {
      const addBtn = e.target.closest("[data-add-date]");
      if (addBtn) return openAddModal(addBtn.dataset.addDate);
      const taskChip = e.target.closest("[data-open-task]");
      if (taskChip) openDetailModal(taskChip.dataset.dateKey, taskChip.dataset.openTask);
    });

    dom.taskFormEl?.addEventListener("submit", handleFormSubmit);

    dom.detailToggleDoneBtn?.addEventListener("click", () => {
      const task = getActiveDetailTask();
      if (!task) return;
      task.done = !task.done;
      saveState();
      updateScheduleInSupabase(task);
      renderCalendar();
      renderDetailModalContent();
      showToast(task.done ? `Đã hoàn thành "${task.title}"` : `Đã mở lại "${task.title}"`);
    });

    dom.detailEditBtn?.addEventListener("click", () => {
      const task = getActiveDetailTask();
      if (!task || !activeDetailRef) return;
      const { dateKey } = activeDetailRef;
      closeDetailModal();
      openEditModal(dateKey, task);
    });

    dom.detailDeleteBtn?.addEventListener("click", () => {
      const task = getActiveDetailTask();
      if (!task || !activeDetailRef) return;
      if (!pendingDeleteConfirm) {
        pendingDeleteConfirm = true;
        dom.detailDeleteBtn.textContent = "Chắc chắn xóa?";
        pendingDeleteTimer = setTimeout(resetDeleteConfirm, TIMING_MS.CONFIRM_DELETE_SHORT);
        return;
      }

      const { dateKey, taskId } = activeDetailRef;
      const title = task.title;
      if (task.scheduleId != null && currentUserId != null) {
        api.deleteSchedule(task.scheduleId).catch(() => {});
      }
      state.byDate[dateKey] = (state.byDate[dateKey] || []).filter((t) => t.id !== taskId);
      if (state.byDate[dateKey].length === 0) delete state.byDate[dateKey];
      saveState();
      renderCalendar();
      closeDetailModal();
      showToast(`Đã xóa task "${title}"`);
    });

    bindModals({
      modals: [dom.formModal, dom.detailModal],
      onCloseMap: {
        plannerFormModal: closeFormModal,
        plannerDetailModal: closeDetailModal,
      },
    });
  }

  bindEvents();
  renderCalendar();
  loadPeriodFromSupabase(activeYear, activeMonth);
}
