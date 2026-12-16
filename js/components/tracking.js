/* =========================================================
   Life Audit — Monthly Day Timeline & Task Tracking Component
   ========================================================= */

import {
  STORAGE_KEYS,
  SVG_ICONS,
  TIMING_MS,
  TRACKING_TASK_COLORS,
  YEAR_BOUNDS,
} from "../config/constants.js";
import * as api from "../services/api.js";
import {
  byId,
  escapeHtml,
  formatDateKey,
  formatShortWeekdayDate,
  generateTempId,
  getDaysInMonth,
  getPeriodKey,
  getTodayParts,
  pad2,
  parseBoundedYearMonth,
  qsa,
  readStorageJson,
  showToast,
  writeStorageJson,
} from "../utils/helpers.js";
import { bindModals, closeModal, openModal } from "./modal.js";

// ---------------------------------------------------------
// Pure Data Helpers & Mappers
// ---------------------------------------------------------
function createStarterState(todayInfo) {
  const { year: y, month: m, day } = todayInfo;
  const maxSampleDay = Math.max(1, Math.min(day - 1, 12));

  const makeChecks = (patternFn) => {
    const map = {};
    for (let d = 1; d <= maxSampleDay; d++) {
      if (patternFn(d)) map[formatDateKey(y, m, d)] = true;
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
          checks: makeChecks((d) => d % 3 !== 0),
        },
        {
          id: "task-workout",
          taskId: null,
          trackingId: null,
          name: "Tập thể dục / Đi bộ",
          color: "#b85c28",
          checks: makeChecks((d) => d % 2 === 1),
        },
        {
          id: "task-journal",
          taskId: null,
          trackingId: null,
          name: "Viết nhật ký & tổng kết ngày",
          color: "#c95b7a",
          checks: makeChecks((d) => d <= Math.max(2, maxSampleDay - 2)),
        },
      ],
    },
  };
}

function loadTrackingState(todayInfo) {
  const parsed = readStorageJson(STORAGE_KEYS.TRACKING, null);
  if (parsed && parsed.tasksByPeriod && typeof parsed.tasksByPeriod === "object") {
    return { tasksByPeriod: parsed.tasksByPeriod };
  }
  if (parsed && Array.isArray(parsed.tasks)) {
    return {
      tasksByPeriod: { [getPeriodKey(todayInfo.year, todayInfo.month)]: parsed.tasks },
    };
  }
  const starter = createStarterState(todayInfo);
  writeStorageJson(STORAGE_KEYS.TRACKING, starter);
  return starter;
}

function parseTaskData(rawTaskData) {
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

function buildTaskDataJson(task, year, month) {
  const daysCount = getDaysInMonth(year, month);
  const checks = task.checks || {};
  const checkinDays = [];
  for (let d = 1; d <= daysCount; d++) {
    if (checks[formatDateKey(year, month, d)]) checkinDays.push(d);
  }
  return { checkin_days: checkinDays, hex: task.color || TRACKING_TASK_COLORS[0].hex };
}

function countTaskChecksInMonth(task, year, month, daysCount) {
  const checks = task.checks || {};
  let count = 0;
  for (let d = 1; d <= daysCount; d++) {
    if (checks[formatDateKey(year, month, d)]) count++;
  }
  return count;
}

function renderColorPicker(containerEl, activeHex, onPick) {
  if (!containerEl) return;
  const normalizedActive = String(activeHex || "").toLowerCase();
  containerEl.innerHTML = TRACKING_TASK_COLORS.map((c) => {
    const isSelected = c.hex.toLowerCase() === normalizedActive;
    return `
      <button type="button" class="color-swatch-btn ${isSelected ? "selected" : ""}"
        style="--swatch-color: ${c.hex}" data-color="${c.hex}" title="${c.name}"
        aria-label="Chọn màu ${c.name}" aria-checked="${isSelected}" role="radio"></button>
    `;
  }).join("");

  containerEl.querySelectorAll(".color-swatch-btn").forEach((btn) => {
    btn.addEventListener("click", () => onPick(btn.dataset.color));
  });
}

// ---------------------------------------------------------
// Main Tracking Controller
// ---------------------------------------------------------
export function initTrackingPage() {
  const todayInfo = getTodayParts();
  const urlParams = new URLSearchParams(window.location.search);
  const initialPeriod = parseBoundedYearMonth(urlParams, todayInfo.year, todayInfo.month);

  const dom = {
    activeYearDisplay: byId("activeYearDisplay"),
    prevYearBtn: byId("prevYearBtn"),
    nextYearBtn: byId("nextYearBtn"),
    monthTabBtns: qsa("#monthTabsBar .tab-btn"),
    monthDaysCard: byId("monthDaysCard"),
    taskSectionTitle: byId("taskSectionTitle"),
    taskSummaryPill: byId("taskSummaryPill"),
    addTaskForm: byId("addTaskForm"),
    newTaskInput: byId("newTaskInput"),
    addColorPicker: byId("addColorPicker"),
    taskListEl: byId("taskList"),
    editTaskModal: byId("editTaskModal"),
    editTaskNameInput: byId("editTaskNameInput"),
    editColorPicker: byId("editColorPicker"),
    saveEditTaskBtn: byId("saveEditTaskBtn"),
  };

  let activeYear = initialPeriod.year;
  let activeMonth = initialPeriod.month;
  let selectedAddColor = TRACKING_TASK_COLORS[0].hex;
  let editingTaskId = null;
  let selectedEditColor = TRACKING_TASK_COLORS[0].hex;
  let pendingDeleteId = null;
  let pendingDeleteTimer = null;
  let currentUserId = null;
  let trackingIdByPeriod = {};
  let state = loadTrackingState(todayInfo);

  const saveState = () => writeStorageJson(STORAGE_KEYS.TRACKING, state);

  function getActiveTasks() {
    const key = getPeriodKey(activeYear, activeMonth);
    if (!state.tasksByPeriod[key]) state.tasksByPeriod[key] = [];
    return state.tasksByPeriod[key];
  }

  function setActiveTasks(tasks) {
    state.tasksByPeriod[getPeriodKey(activeYear, activeMonth)] = tasks;
  }

  function clearPendingDelete() {
    pendingDeleteId = null;
    clearTimeout(pendingDeleteTimer);
  }

  // --- Supabase Sync ---
  async function ensureTrackingIdForPeriod(year, month) {
    const pKey = getPeriodKey(year, month);
    if (trackingIdByPeriod[pKey] != null) return trackingIdByPeriod[pKey];
    if (currentUserId == null) return null;
    const trackingId = await api.createTracking(currentUserId, year, month);
    if (trackingId != null) trackingIdByPeriod[pKey] = trackingId;
    return trackingId;
  }

  async function createTaskInSupabase(task, year, month) {
    if (currentUserId == null) return null;
    try {
      const trackingId = await ensureTrackingIdForPeriod(year, month);
      if (trackingId == null) return null;
      return await api.createTaskTracking({
        tracking_id: trackingId,
        title: task.name,
        task_data: buildTaskDataJson(task, year, month),
      });
    } catch (_) {
      return null;
    }
  }

  function updateTaskInSupabase(task, year, month) {
    if (currentUserId == null || task.taskId == null) return;
    api
      .updateTaskTracking(task.taskId, {
        title: task.name,
        task_data: buildTaskDataJson(task, year, month),
      })
      .catch(() => {});
  }

  async function hydrateFromSupabase() {
    try {
      currentUserId = await api.resolveCurrentUserId(urlParams.get("user_id"));
      const trackings = await api.fetchTrackings(currentUserId);
      const nextTrackingIdByPeriod = {};
      const periodInfoByTrackingId = {};

      trackings.forEach((row) => {
        const pKey = getPeriodKey(row.year, row.month);
        nextTrackingIdByPeriod[pKey] = row.tracking_id;
        periodInfoByTrackingId[row.tracking_id] = { year: row.year, month: row.month, key: pKey };
      });
      trackingIdByPeriod = nextTrackingIdByPeriod;

      const taskRows = await api.fetchTaskTrackings(trackings.map((r) => r.tracking_id));
      const nextTasksByPeriod = {};
      Object.keys(trackingIdByPeriod).forEach((pKey) => {
        nextTasksByPeriod[pKey] = [];
      });

      taskRows.forEach((row) => {
        const info = periodInfoByTrackingId[row.tracking_id];
        if (!info) return;
        const daysCount = getDaysInMonth(info.year, info.month);
        const parsed = parseTaskData(row.task_data);
        const checks = {};
        parsed.checkin_days.forEach((d) => {
          if (d >= 1 && d <= daysCount) checks[formatDateKey(info.year, info.month, d)] = true;
        });
        if (!nextTasksByPeriod[info.key]) nextTasksByPeriod[info.key] = [];
        nextTasksByPeriod[info.key].push({
          id: String(row.task_id),
          taskId: row.task_id,
          trackingId: row.tracking_id,
          name: row.title || "",
          color: parsed.hex,
          checks,
        });
      });

      state = { tasksByPeriod: nextTasksByPeriod };
      saveState();
      renderAll();
    } catch (_) {
      showToast("Không thể tải dữ liệu từ Supabase, đang hiển thị dữ liệu cục bộ");
    }
  }

  // --- Render Functions ---
  function syncAddColorPicker() {
    renderColorPicker(dom.addColorPicker, selectedAddColor, (hex) => {
      selectedAddColor = hex;
      syncAddColorPicker();
    });
  }

  function syncEditColorPicker() {
    renderColorPicker(dom.editColorPicker, selectedEditColor, (hex) => {
      selectedEditColor = hex;
      syncEditColorPicker();
    });
  }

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
      const tooltip = `${formatShortWeekdayDate(activeYear, activeMonth, d)} · ${statusLabel}`;

      boxesHtml += `
        <div class="${classes.join(" ")}" role="checkbox" aria-checked="${isPassed}"
          aria-readonly="true" title="${escapeHtml(tooltip)}">
          <span class="day-num">${d}</span>
          <span class="day-check-dot">${isPassed ? SVG_ICONS.CHECK_MINI : ""}</span>
        </div>
      `;
    }

    const remainingCount = daysCount - passedCount;
    const passedPct = Math.round((passedCount / daysCount) * 100);

    dom.monthDaysCard.innerHTML = `
      <div class="countdown-card-header">
        <div class="countdown-title-group">
          <div class="countdown-icon-tile" aria-hidden="true">${SVG_ICONS.CALENDAR}</div>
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

  function buildTaskRowHtml(task, daysCount, today) {
    const checks = task.checks || {};
    const doneCount = countTaskChecksInMonth(task, activeYear, activeMonth, daysCount);
    const pct = Math.round((doneCount / daysCount) * 100);
    const accent = task.color || TRACKING_TASK_COLORS[0].hex;
    const isConfirming = pendingDeleteId === task.id;

    let boxesHtml = "";
    for (let d = 1; d <= daysCount; d++) {
      const key = formatDateKey(activeYear, activeMonth, d);
      const isChecked = Boolean(checks[key]);
      const cellTime = new Date(activeYear, activeMonth - 1, d).getTime();
      const classes = ["day-box"];
      if (isChecked) classes.push("checked");
      else if (cellTime < today.midnight) classes.push("past-unchecked");
      if (cellTime === today.midnight) classes.push("today");

      const title = `${task.name} · ${formatShortWeekdayDate(activeYear, activeMonth, d)} (${isChecked ? "Đã hoàn thành" : "Chưa đánh dấu"})`;
      boxesHtml += `<button type="button" class="${classes.join(" ")}" data-task-id="${escapeHtml(task.id)}"
        data-date-key="${key}" data-day="${d}" title="${escapeHtml(title)}"
        aria-pressed="${isChecked}" aria-label="${escapeHtml(title)}">${d}</button>`;
    }

    return {
      doneCount,
      html: `
        <div class="task-item" style="--task-accent: ${escapeHtml(accent)}" data-task-row="${escapeHtml(task.id)}">
          <div class="task-item-header">
            <div class="task-item-title-wrap">
              <span class="task-color-dot" aria-hidden="true"></span>
              <span class="task-item-name">${escapeHtml(task.name)}</span>
            </div>
            <div class="task-item-actions">
              <span class="task-stat-pill">${doneCount}/${daysCount} ngày · ${pct}%</span>
              <button type="button" class="task-icon-btn" data-edit-task="${escapeHtml(task.id)}">
                ${SVG_ICONS.EDIT}<span>Sửa</span>
              </button>
              <button type="button" class="task-icon-btn btn-delete" data-delete-task="${escapeHtml(task.id)}">
                ${SVG_ICONS.TRASH}<span>${isConfirming ? "Chắc chắn?" : "Xóa"}</span>
              </button>
            </div>
          </div>
          <div class="day-boxes task-day-boxes" aria-label="Các ô tracking của ${escapeHtml(task.name)}">${boxesHtml}</div>
        </div>
      `,
    };
  }

  function renderTaskList() {
    const daysCount = getDaysInMonth(activeYear, activeMonth);
    const today = getTodayParts();
    dom.taskSectionTitle.textContent = `Danh sách Task · M${pad2(activeMonth)}/${activeYear}`;

    const activeTasks = getActiveTasks();
    if (activeTasks.length === 0) {
      dom.taskSummaryPill.textContent = "0 task";
      dom.taskListEl.innerHTML = `
        <div class="task-empty-state">
          Chưa có task nào. Hãy nhập tên task ở ô phía trên và bấm <strong>+ Thêm task</strong> để bắt đầu tracking!
        </div>
      `;
      return;
    }

    let totalDoneCells = 0;
    const rowsHtml = activeTasks
      .map((task) => {
        const built = buildTaskRowHtml(task, daysCount, today);
        totalDoneCells += built.doneCount;
        return built.html;
      })
      .join("");

    const totalPossible = activeTasks.length * daysCount;
    const overallPct = totalPossible > 0 ? Math.round((totalDoneCells / totalPossible) * 100) : 0;
    dom.taskSummaryPill.textContent = `${activeTasks.length} task · ${totalDoneCells} lượt (${overallPct}%)`;
    dom.taskListEl.innerHTML = rowsHtml;
  }

  function syncHeaderControls() {
    dom.activeYearDisplay.textContent = String(activeYear);
    dom.monthTabBtns.forEach((btn) => {
      const isCurrent = parseInt(btn.dataset.month, 10) === activeMonth;
      btn.classList.toggle("active", isCurrent);
      btn.setAttribute("aria-selected", String(isCurrent));
    });
  }

  function renderAll() {
    syncHeaderControls();
    renderMonthTimeline();
    renderTaskList();
  }

  // --- Modal & CRUD Handlers ---
  function openEditModal(taskId) {
    const task = getActiveTasks().find((t) => t.id === taskId);
    if (!task) return;
    editingTaskId = task.id;
    dom.editTaskNameInput.value = task.name;
    selectedEditColor = task.color || TRACKING_TASK_COLORS[0].hex;
    syncEditColorPicker();
    openModal(dom.editTaskModal, dom.editTaskNameInput);
  }

  function closeEditModal() {
    editingTaskId = null;
    closeModal(dom.editTaskModal);
  }

  function commitEditTask() {
    if (!editingTaskId) return;
    const newName = dom.editTaskNameInput.value.trim();
    if (!newName) {
      showToast("Tên task không được để trống");
      dom.editTaskNameInput.focus();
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

  function handleDeleteTaskClick(taskId) {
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
      }, TIMING_MS.CONFIRM_DELETE_LONG);
      return;
    }

    clearPendingDelete();
    if (task.taskId != null && currentUserId != null) {
      api.deleteTaskTracking(task.taskId).catch(() => {});
    }
    setActiveTasks(getActiveTasks().filter((t) => t.id !== taskId));
    saveState();
    renderTaskList();
    showToast(`Đã xóa task "${task.name}"`);
  }

  function bindEvents() {
    dom.monthTabBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        activeMonth = parseInt(btn.dataset.month, 10) || 1;
        clearPendingDelete();
        renderAll();
      });
    });

    dom.prevYearBtn?.addEventListener("click", () => {
      activeYear = Math.max(YEAR_BOUNDS.MIN, activeYear - 1);
      clearPendingDelete();
      renderAll();
    });

    dom.nextYearBtn?.addEventListener("click", () => {
      activeYear = Math.min(YEAR_BOUNDS.MAX, activeYear + 1);
      clearPendingDelete();
      renderAll();
    });

    dom.addTaskForm?.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = dom.newTaskInput.value.trim();
      if (!name) {
        showToast("Vui lòng nhập tên task cần thêm");
        dom.newTaskInput.focus();
        return;
      }

      const currentYear = activeYear;
      const currentMonth = activeMonth;
      const newTask = {
        id: generateTempId("task"),
        taskId: null,
        trackingId: trackingIdByPeriod[getPeriodKey(currentYear, currentMonth)] || null,
        name,
        color: selectedAddColor,
        checks: {},
      };

      getActiveTasks().unshift(newTask);
      saveState();
      dom.newTaskInput.value = "";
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

    dom.taskListEl?.addEventListener("click", (e) => {
      const dayBtn = e.target.closest(".day-box");
      if (dayBtn) {
        const { taskId, dateKey, day } = dayBtn.dataset;
        const task = getActiveTasks().find((t) => t.id === taskId);
        if (!task) return;
        if (!task.checks) task.checks = {};
        if (task.checks[dateKey]) delete task.checks[dateKey];
        else task.checks[dateKey] = true;

        saveState();
        updateTaskInSupabase(task, activeYear, activeMonth);
        renderTaskList();
        const label = task.checks[dateKey] ? "Hoàn thành" : "Bỏ đánh dấu";
        showToast(`${label}: ${task.name} (${pad2(day)}/${pad2(activeMonth)})`);
        return;
      }

      const editBtn = e.target.closest("[data-edit-task]");
      if (editBtn) return openEditModal(editBtn.dataset.editTask);

      const deleteBtn = e.target.closest("[data-delete-task]");
      if (deleteBtn) handleDeleteTaskClick(deleteBtn.dataset.deleteTask);
    });

    dom.saveEditTaskBtn?.addEventListener("click", commitEditTask);
    dom.editTaskNameInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") commitEditTask();
    });

    bindModals({
      modals: [dom.editTaskModal],
      onCloseMap: { editTaskModal: closeEditModal },
    });
  }

  bindEvents();
  syncAddColorPicker();
  renderAll();
  hydrateFromSupabase();
}
