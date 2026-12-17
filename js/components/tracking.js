/* =========================================================
   Life Audit — Monthly Day Timeline & Task Tracking Component
   ========================================================= */

import {
  STORAGE_KEYS,
  TIMING_MS,
  TRACKING_TASK_COLORS,
  YEAR_BOUNDS,
} from "../config/constants.js";
import * as api from "../services/api.js";
import {
  byId,
  escapeHtml,
  formatDateKey,
  formatDateVN,
  formatShortWeekdayDate,
  generateTempId,
  getDaysInMonth,
  getPeriodKey,
  getTodayParts,
  isIsoDateString,
  pad2,
  parseBoundedYearMonth,
  qsa,
  readStorageJson,
  showToast,
  writeStorageJson,
} from "../utils/helpers.js";
import { bindModals, closeModal, openModal } from "./modal.js";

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
  return { tasksByPeriod: {} };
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
    taskSectionTitle: byId("taskSectionTitle"),
    taskSummaryPill: byId("taskSummaryPill"),
    addTaskForm: byId("addTaskForm"),
    newTaskInput: byId("newTaskInput"),
    newTaskEndDateInput: byId("newTaskEndDateInput"),
    addColorPicker: byId("addColorPicker"),
    taskListEl: byId("taskList"),
    editTaskModal: byId("editTaskModal"),
    editTaskNameInput: byId("editTaskNameInput"),
    editTaskEndDateInput: byId("editTaskEndDateInput"),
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
  let periodLoadSeq = 0;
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

  function getMonthDateBounds(year, month) {
    return {
      firstDate: formatDateKey(year, month, 1),
      lastDate: formatDateKey(year, month, getDaysInMonth(year, month)),
    };
  }

  function resolveTaskEndDate(task, year, month) {
    if (task?.endDate && isIsoDateString(task.endDate)) {
      return task.endDate;
    }
    return getMonthDateBounds(year, month).lastDate;
  }

  function syncAddEndDateInput() {
    if (!dom.newTaskEndDateInput) return;
    const { firstDate, lastDate } = getMonthDateBounds(activeYear, activeMonth);
    dom.newTaskEndDateInput.min = firstDate;
    dom.newTaskEndDateInput.max = lastDate;
    dom.newTaskEndDateInput.value = lastDate;
  }

  function computeLastCheckinDate(checkinDays, year, month) {
    if (!Array.isArray(checkinDays) || checkinDays.length === 0) return null;
    const maxDay = Math.max(...checkinDays);
    return formatDateKey(year, month, maxDay);
  }

  async function createTaskInSupabase(task, year, month) {
    if (currentUserId == null) return null;
    try {
      const trackingId = await ensureTrackingIdForPeriod(year, month);
      if (trackingId == null) return null;
      const taskData = buildTaskDataJson(task, year, month);
      const endDate = resolveTaskEndDate(task, year, month);
      return await api.createTaskTracking({
        tracking_id: trackingId,
        title: task.name,
        task_data: taskData,
        last_checkin_date: computeLastCheckinDate(taskData.checkin_days, year, month),
        end_date: endDate,
        daily_reminder: Boolean(task.dailyReminder),
      });
    } catch (_) {
      return null;
    }
  }

  function updateTaskInSupabase(task, year, month) {
    if (currentUserId == null || task.taskId == null) return;
    const taskData = buildTaskDataJson(task, year, month);
    api
      .updateTaskTracking(task.taskId, {
        title: task.name,
        task_data: taskData,
        last_checkin_date: computeLastCheckinDate(taskData.checkin_days, year, month),
        end_date: resolveTaskEndDate(task, year, month),
        daily_reminder: Boolean(task.dailyReminder),
      })
      .catch(() => {});
  }

  function mapTaskRowsForPeriod(taskRows, year, month) {
    const daysCount = getDaysInMonth(year, month);
    const defaultEndDate = formatDateKey(year, month, daysCount);
    return taskRows.map((row) => {
      const parsed = parseTaskData(row.task_data);
      const checks = {};
      parsed.checkin_days.forEach((d) => {
        if (d >= 1 && d <= daysCount) checks[formatDateKey(year, month, d)] = true;
      });
      const rawEnd = row.end_date ? String(row.end_date).slice(0, 10) : "";
      return {
        id: String(row.task_id),
        taskId: row.task_id,
        trackingId: row.tracking_id,
        name: row.title || "",
        color: parsed.hex,
        endDate: isIsoDateString(rawEnd) ? rawEnd : defaultEndDate,
        dailyReminder: Boolean(row.daily_reminder),
        checks,
      };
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

      const trackings = await api.fetchTrackings(currentUserId, year, month);
      if (seq !== periodLoadSeq) return;

      const trackingIds = trackings.map((row) => row.tracking_id);
      if (trackingIds.length > 0) {
        trackingIdByPeriod[pKey] = trackingIds[0];
      } else {
        delete trackingIdByPeriod[pKey];
      }

      const taskRows =
        trackingIds.length > 0 ? await api.fetchTaskTrackings(trackingIds) : [];
      if (seq !== periodLoadSeq) return;

      state.tasksByPeriod[pKey] = mapTaskRowsForPeriod(taskRows, year, month);
      saveState();
      renderAll();
    } catch (_) {
      if (seq !== periodLoadSeq) return;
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

  function buildMatrixHeaderHtml(daysCount, today) {
    let dayColsHtml = "";
    for (let d = 1; d <= daysCount; d++) {
      const cellTime = new Date(activeYear, activeMonth - 1, d).getTime();
      const isPassed = cellTime < today.midnight;
      const isToday = cellTime === today.midnight;
      const statusLabel = isPassed ? "Đã trôi qua" : isToday ? "Hôm nay" : "Chưa tới";
      const tooltip = `${formatShortWeekdayDate(activeYear, activeMonth, d)} · ${statusLabel}`;

      const classes = ["task-day-col-head"];
      if (isPassed) classes.push("is-passed");
      if (isToday) classes.push("is-today");

      dayColsHtml += `
        <div class="${classes.join(" ")}" title="${escapeHtml(tooltip)}">
          <span class="task-day-head-num">${d}</span>
          ${isPassed ? `<span class="task-day-head-check" aria-hidden="true">✓</span>` : ""}
        </div>
      `;
    }

    return `
      <div class="task-matrix-header" role="row">
        <div class="task-info-col task-matrix-corner" aria-hidden="true"></div>
        ${dayColsHtml}
      </div>
    `;
  }

  function buildTaskRowHtml(task, daysCount, today) {
    const checks = task.checks || {};
    const taskEndDate = resolveTaskEndDate(task, activeYear, activeMonth);
    const accent = task.color || TRACKING_TASK_COLORS[0].hex;
    const isConfirming = pendingDeleteId === task.id;

    let doneCount = 0;
    let enabledDaysCount = 0;
    let pillsHtml = "";

    for (let d = 1; d <= daysCount; d++) {
      const key = formatDateKey(activeYear, activeMonth, d);
      const isDisabled = key > taskEndDate;
      const isChecked = !isDisabled && Boolean(checks[key]);
      const cellTime = new Date(activeYear, activeMonth - 1, d).getTime();

      if (!isDisabled) enabledDaysCount++;
      if (isChecked) doneCount++;

      const classes = ["day-box", "task-day-pill"];
      if (isDisabled) {
        classes.push("is-disabled");
      } else {
        if (isChecked) classes.push("checked");
        else if (cellTime < today.midnight) classes.push("past-unchecked");
        if (cellTime === today.midnight) classes.push("today");
      }

      const statusText = isDisabled
        ? `Quá ngày kết thúc (${formatDateVN(taskEndDate)})`
        : isChecked
          ? "Đã hoàn thành"
          : "Chưa đánh dấu";
      const title = `${task.name} · ${formatShortWeekdayDate(activeYear, activeMonth, d)} (${statusText})`;

      pillsHtml += `<button type="button" class="${classes.join(" ")}" data-task-id="${escapeHtml(task.id)}"
        data-date-key="${key}" data-day="${d}" title="${escapeHtml(title)}"
        aria-pressed="${isChecked}" aria-label="${escapeHtml(title)}" ${isDisabled ? "disabled" : ""}></button>`;
    }

    const isReminderOn = Boolean(task.dailyReminder);

    return {
      doneCount,
      enabledDaysCount,
      html: `
        <div class="task-matrix-row" style="--task-accent: ${escapeHtml(accent)}" data-task-row="${escapeHtml(task.id)}" role="row">
          <div class="task-info-col">
            <div class="task-item-name">${escapeHtml(task.name)}</div>
            <div class="task-meta-row">
              <span class="task-count-label">${doneCount}/${enabledDaysCount} ngày</span>
              <button type="button" class="task-text-btn" data-edit-task="${escapeHtml(task.id)}">Sửa</button>
              <button type="button" class="task-text-btn btn-delete ${isConfirming ? "is-confirming" : ""}" data-delete-task="${escapeHtml(task.id)}">
                ${isConfirming ? "Chắc chắn?" : "Xóa"}
              </button>
              <button
                type="button"
                class="task-reminder-toggle ${isReminderOn ? "is-on" : ""}"
                role="switch"
                aria-checked="${isReminderOn}"
                data-toggle-reminder="${escapeHtml(task.id)}"
                title="${isReminderOn ? "Đang bật nhắc hằng ngày trên Trang chủ" : "Bật nhắc hằng ngày trên Trang chủ"}"
                aria-label="Nhắc hằng ngày trên Trang chủ"
              >
                <span class="task-reminder-thumb" aria-hidden="true"></span>
              </button>
            </div>
          </div>
          ${pillsHtml}
        </div>
      `,
    };
  }

  function renderTaskList() {
    const daysCount = getDaysInMonth(activeYear, activeMonth);
    const today = getTodayParts();
    dom.taskSectionTitle.textContent = `Tháng ${pad2(activeMonth)}/${activeYear}`;

    const activeTasks = getActiveTasks();
    if (activeTasks.length === 0) {
      dom.taskSummaryPill.textContent = "0 task";
      dom.taskListEl.innerHTML = `
        <div class="task-empty-state">
          Chưa có task nào. Hãy nhập tên task ở ô phía dưới và bấm <strong>+ Thêm task</strong> để bắt đầu tracking!
        </div>
      `;
      return;
    }

    let totalDoneCells = 0;
    let totalPossible = 0;
    const rowsHtml = activeTasks
      .map((task) => {
        const built = buildTaskRowHtml(task, daysCount, today);
        totalDoneCells += built.doneCount;
        totalPossible += built.enabledDaysCount;
        return built.html;
      })
      .join("");

    const overallPct = totalPossible > 0 ? Math.round((totalDoneCells / totalPossible) * 100) : 0;
    dom.taskSummaryPill.textContent = `${activeTasks.length} task · ${totalDoneCells} lượt (${overallPct}%)`;
    dom.taskListEl.innerHTML = `
      <div class="task-matrix" style="--days-count: ${daysCount}" role="grid" aria-label="Bảng tracking tháng ${pad2(activeMonth)}/${activeYear}">
        ${buildMatrixHeaderHtml(daysCount, today)}
        ${rowsHtml}
      </div>
    `;
  }

  function syncHeaderControls() {
    dom.activeYearDisplay.textContent = String(activeYear);
    dom.monthTabBtns.forEach((btn) => {
      const isCurrent = parseInt(btn.dataset.month, 10) === activeMonth;
      btn.classList.toggle("active", isCurrent);
      btn.setAttribute("aria-selected", String(isCurrent));
    });
    syncAddEndDateInput();
  }

  function renderAll() {
    syncHeaderControls();
    renderTaskList();
  }

  // --- Modal & CRUD Handlers ---
  function openEditModal(taskId) {
    const task = getActiveTasks().find((t) => t.id === taskId);
    if (!task) return;
    editingTaskId = task.id;
    dom.editTaskNameInput.value = task.name;
    if (dom.editTaskEndDateInput) {
      const { firstDate, lastDate } = getMonthDateBounds(activeYear, activeMonth);
      dom.editTaskEndDateInput.min = firstDate;
      dom.editTaskEndDateInput.max = lastDate;
      dom.editTaskEndDateInput.value = resolveTaskEndDate(task, activeYear, activeMonth);
    }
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
      const { lastDate } = getMonthDateBounds(activeYear, activeMonth);
      const pickedEndDate = dom.editTaskEndDateInput?.value || "";
      task.name = newName;
      task.color = selectedEditColor;
      task.endDate = isIsoDateString(pickedEndDate) ? pickedEndDate : lastDate;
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
      api.deleteTaskTracking(task.taskId).catch(() => { });
    }
    setActiveTasks(getActiveTasks().filter((t) => t.id !== taskId));
    saveState();
    renderTaskList();
    showToast(`Đã xóa task "${task.name}"`);
  }

  function switchPeriod(nextYear, nextMonth) {
    activeYear = nextYear;
    activeMonth = nextMonth;
    clearPendingDelete();
    renderAll();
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
      const { lastDate } = getMonthDateBounds(currentYear, currentMonth);
      const pickedEndDate = dom.newTaskEndDateInput?.value || "";
      const endDate = isIsoDateString(pickedEndDate) ? pickedEndDate : lastDate;

      const newTask = {
        id: generateTempId("task"),
        taskId: null,
        trackingId: trackingIdByPeriod[getPeriodKey(currentYear, currentMonth)] || null,
        name,
        color: selectedAddColor,
        endDate,
        dailyReminder: false,
        checks: {},
      };

      getActiveTasks().unshift(newTask);
      saveState();
      dom.newTaskInput.value = "";
      syncAddEndDateInput();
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
        if (dayBtn.disabled) return;
        const { taskId, dateKey, day } = dayBtn.dataset;
        const task = getActiveTasks().find((t) => t.id === taskId);
        if (!task) return;
        if (dateKey > resolveTaskEndDate(task, activeYear, activeMonth)) return;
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

      const reminderBtn = e.target.closest("[data-toggle-reminder]");
      if (reminderBtn) {
        const task = getActiveTasks().find((t) => t.id === reminderBtn.dataset.toggleReminder);
        if (!task) return;
        task.dailyReminder = !task.dailyReminder;
        saveState();
        if (currentUserId != null && task.taskId != null) {
          api.updateTaskTracking(task.taskId, { daily_reminder: task.dailyReminder }).catch(() => {});
        }
        renderTaskList();
        showToast(
          task.dailyReminder
            ? `Đã bật nhắc hằng ngày cho "${task.name}"`
            : `Đã tắt nhắc hằng ngày cho "${task.name}"`
        );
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
  loadPeriodFromSupabase(activeYear, activeMonth);
}
