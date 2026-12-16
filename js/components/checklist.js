/* =========================================================
   Life Audit — Monthly Checklist Component
   (Priorities, Goals, To-do list, Notes)
   ========================================================= */

import {
  CHECKLIST_PRIORITY_PLACEHOLDERS,
  MONTHLY_TYPES,
  STORAGE_KEYS,
  SVG_ICONS,
  TIMING_MS,
  YEAR_BOUNDS,
} from "../config/constants.js";
import * as api from "../services/api.js";
import {
  byId,
  createKeyedDebouncer,
  escapeHtml,
  generateTempId,
  getPeriodKey,
  pad2,
  parseBoundedYearMonth,
  qsa,
  readStorageJson,
  showToast,
  writeStorageJson,
} from "../utils/helpers.js";

// ---------------------------------------------------------
// Pure Data Factories & Normalizers
// ---------------------------------------------------------
function createEmptyMonthData() {
  return {
    priorities: [0, 1, 2].map(() => ({ todoId: null, text: "", done: false })),
    goals: [],
    todos: [],
    noteId: null,
    notes: "",
  };
}

function createStarterState(year, month) {
  return {
    months: {
      [getPeriodKey(year, month)]: {
        priorities: [
          { todoId: null, text: "Hoàn thành kế hoạch tổng kết tháng", done: true },
          { todoId: null, text: "Duy trì thói quen học tiếng Anh 1 giờ/ngày", done: false },
          { todoId: null, text: "Sắp xếp lại tài chính & mục tiêu 2027", done: false },
        ],
        goals: [
          { id: "g-1", todoId: null, text: "Đọc xong 2 cuốn sách phát triển bản thân", done: false },
          { id: "g-2", todoId: null, text: "Tập thể dục tối thiểu 16 buổi trong tháng", done: true },
          { id: "g-3", todoId: null, text: "Ngủ trước 23h30 ít nhất 5 ngày/tuần", done: false },
        ],
        todos: [
          { id: "t-1", todoId: null, text: "Dọn dẹp lại bàn làm việc & không gian học", done: true },
          { id: "t-2", todoId: null, text: "Lên danh sách sách muốn đọc quý tới", done: false },
          { id: "t-3", todoId: null, text: "Đặt lịch khám sức khỏe định kỳ", done: false },
          { id: "t-4", todoId: null, text: "Sao lưu dữ liệu & ảnh quan trọng", done: false },
        ],
        noteId: null,
        notes:
          "• Tập trung làm xong Top 3 Priorities trước khi nhận thêm việc mới.\n• Giữ nhịp nghỉ ngơi đều đặn vào cuối tuần để nạp lại năng lượng.",
      },
    },
  };
}

function loadChecklistState(year, month) {
  const parsed = readStorageJson(STORAGE_KEYS.CHECKLIST, null);
  if (parsed && typeof parsed.months === "object") {
    return { months: parsed.months };
  }
  const starter = createStarterState(year, month);
  writeStorageJson(STORAGE_KEYS.CHECKLIST, starter);
  return starter;
}

function normalizeMonthBucket(bucket) {
  if (!Array.isArray(bucket.priorities) || bucket.priorities.length !== 3) {
    bucket.priorities = [0, 1, 2].map((i) => ({
      todoId: bucket.priorities?.[i]?.todoId ?? null,
      text: bucket.priorities?.[i]?.text || "",
      done: Boolean(bucket.priorities?.[i]?.done),
    }));
  }
  if (!Array.isArray(bucket.goals)) bucket.goals = [];
  if (!Array.isArray(bucket.todos)) bucket.todos = [];
  if (typeof bucket.notes !== "string") bucket.notes = "";
  if (bucket.noteId === undefined) bucket.noteId = null;
  return bucket;
}

function buildChecklistItemRowHtml(item, { checkClass, toggleAttr, editAttr, deleteAttr, maxLen, ariaLabel, delLabel }) {
  return `
    <li class="checklist-item-row ${item.done ? "is-done" : ""}">
      <button type="button" class="check-circle-btn ${checkClass} ${item.done ? "checked" : ""}"
        ${toggleAttr}="${escapeHtml(item.id)}" aria-pressed="${item.done}" aria-label="Đánh dấu ${ariaLabel}">
        ${SVG_ICONS.CHECK_BOX}
      </button>
      <input type="text" class="checklist-item-text" ${editAttr}="${escapeHtml(item.id)}"
        value="${escapeHtml(item.text)}" maxlength="${maxLen}" aria-label="Nội dung ${ariaLabel}" />
      <button type="button" class="checklist-del-btn" ${deleteAttr}="${escapeHtml(item.id)}"
        title="${delLabel}" aria-label="${delLabel}">×</button>
    </li>
  `;
}

function collectChecklistDom() {
  return {
    activeYearDisplay: byId("activeYearDisplay"),
    prevYearBtn: byId("prevYearBtn"),
    nextYearBtn: byId("nextYearBtn"),
    monthTabBtns: qsa("#checklistTabsBar .tab-btn"),
    checklistMonthSummary: byId("checklistMonthSummary"),
    prioritiesListEl: byId("prioritiesList"),
    prioritiesCountPill: byId("prioritiesCountPill"),
    addGoalForm: byId("addGoalForm"),
    newGoalInput: byId("newGoalInput"),
    goalsListEl: byId("goalsList"),
    goalsCountPill: byId("goalsCountPill"),
    addTodoForm: byId("addTodoForm"),
    newTodoInput: byId("newTodoInput"),
    todosListEl: byId("todosList"),
    todosCountPill: byId("todosCountPill"),
    todoFilterBtns: qsa("#todoFilters .todo-filter-btn"),
    clearDoneTodosBtn: byId("clearDoneTodosBtn"),
    monthlyNotesInput: byId("monthlyNotesInput"),
    notesSavedPill: byId("notesSavedPill"),
    notesMonthLabel: byId("notesMonthLabel"),
    notesCharCount: byId("notesCharCount"),
  };
}

// ---------------------------------------------------------
// Main Checklist Controller
// ---------------------------------------------------------
export function initChecklistPage() {
  const now = new Date();
  const urlParams = new URLSearchParams(window.location.search);
  const initialPeriod = parseBoundedYearMonth(urlParams, now.getFullYear(), now.getMonth() + 1);
  const dom = collectChecklistDom();
  const scheduleDebouncedSync = createKeyedDebouncer(TIMING_MS.DEBOUNCE_ITEM_SYNC);

  let activeYear = initialPeriod.year;
  let activeMonth = initialPeriod.month;
  let activeTodoFilter = "all";
  let notesSaveTimer = null;
  let currentUserId = null;
  let monthlyIdByPeriod = {};
  let periodLoadSeq = 0;
  let state = loadChecklistState(activeYear, activeMonth);

  const saveState = () => writeStorageJson(STORAGE_KEYS.CHECKLIST, state);

  function getActiveMonthData() {
    const key = getPeriodKey(activeYear, activeMonth);
    if (!state.months[key]) state.months[key] = createEmptyMonthData();
    return normalizeMonthBucket(state.months[key]);
  }

  // --- Supabase Sync ---
  async function ensureChecklistMonthlyId(year, month) {
    const mKey = getPeriodKey(year, month);
    if (monthlyIdByPeriod[mKey] != null) return monthlyIdByPeriod[mKey];
    if (currentUserId == null) return null;
    const monthlyId = await api.createMonthly(currentUserId, MONTHLY_TYPES.CHECKLIST, year, month);
    if (monthlyId != null) monthlyIdByPeriod[mKey] = monthlyId;
    return monthlyId;
  }

  async function createTodoRow(year, month, payload) {
    if (currentUserId == null) return null;
    try {
      const monthlyId = await ensureChecklistMonthlyId(year, month);
      if (monthlyId == null) return null;
      return await api.createTodo({
        daily_id: null,
        monthly_id: monthlyId,
        title: payload.title,
        is_done: Boolean(payload.is_done),
        is_top3: Boolean(payload.is_top3),
        rank_top3: payload.rank_top3 ?? null,
        is_goal: Boolean(payload.is_goal),
      });
    } catch (_) {
      return null;
    }
  }

  async function syncPrioritySlot(year, month, idx, slot) {
    if (currentUserId == null || !slot) return;
    const trimmed = (slot.text || "").trim();

    try {
      if (slot.todoId != null) {
        if (!trimmed) {
          const oldId = slot.todoId;
          slot.todoId = null;
          saveState();
          await api.deleteTodos(oldId);
        } else {
          await api.updateTodo(slot.todoId, {
            title: trimmed,
            is_done: Boolean(slot.done),
            is_top3: true,
            rank_top3: idx + 1,
            is_goal: false,
          });
        }
      } else if (trimmed) {
        const newTodoId = await createTodoRow(year, month, {
          title: trimmed,
          is_done: Boolean(slot.done),
          is_top3: true,
          rank_top3: idx + 1,
          is_goal: false,
        });
        if (newTodoId != null) {
          slot.todoId = newTodoId;
          saveState();
        }
      }
    } catch (_) {
      // Logged in api.js
    }
  }

  async function syncMonthlyNote(year, month, monthData) {
    if (currentUserId == null || !monthData) return;
    const content = monthData.notes || "";
    try {
      if (monthData.noteId != null) {
        await api.updateNote(monthData.noteId, { content });
      } else if (content.trim() !== "") {
        const monthlyId = await ensureChecklistMonthlyId(year, month);
        if (monthlyId == null) return;
        const noteId = await api.createNote({ daily_id: null, monthly_id: monthlyId, content });
        if (noteId != null) {
          monthData.noteId = noteId;
          saveState();
        }
      }
    } catch (_) {
      // Logged in api.js
    }
  }

  function mapMonthBucketFromRows(todoRows, noteRows) {
    const bucket = createEmptyMonthData();

    todoRows.forEach((row) => {
      if (row.is_top3) {
        let idx =
          row.rank_top3 != null && row.rank_top3 >= 1 && row.rank_top3 <= 3
            ? row.rank_top3 - 1
            : bucket.priorities.findIndex((p) => !p.text);
        if (idx < 0 || idx > 2) idx = 0;
        bucket.priorities[idx] = {
          todoId: row.todo_id,
          text: row.title || "",
          done: Boolean(row.is_done),
        };
      } else if (row.is_goal) {
        bucket.goals.push({
          id: String(row.todo_id),
          todoId: row.todo_id,
          text: row.title || "",
          done: Boolean(row.is_done),
        });
      } else {
        bucket.todos.push({
          id: String(row.todo_id),
          todoId: row.todo_id,
          text: row.title || "",
          done: Boolean(row.is_done),
        });
      }
    });

    noteRows.forEach((row) => {
      bucket.noteId = row.note_id;
      bucket.notes = row.content || "";
    });

    return bucket;
  }

  async function loadPeriodFromSupabase(year, month) {
    const seq = ++periodLoadSeq;
    const mKey = getPeriodKey(year, month);

    try {
      if (currentUserId == null) {
        currentUserId = await api.resolveCurrentUserId(urlParams.get("user_id"));
        if (seq !== periodLoadSeq) return;
      }

      const monthlyRow = await api.fetchMonthlyByPeriod(
        currentUserId,
        MONTHLY_TYPES.CHECKLIST,
        year,
        month
      );
      if (seq !== periodLoadSeq) return;

      if (monthlyRow && monthlyRow.monthly_id != null) {
        monthlyIdByPeriod[mKey] = monthlyRow.monthly_id;
      } else {
        delete monthlyIdByPeriod[mKey];
      }

      const { todoRows, noteRows } =
        monthlyRow && monthlyRow.monthly_id != null
          ? await api.fetchChecklistContents(monthlyRow.monthly_id)
          : { todoRows: [], noteRows: [] };
      if (seq !== periodLoadSeq) return;

      state.months[mKey] = mapMonthBucketFromRows(todoRows, noteRows);
      saveState();
      renderAll();
    } catch (_) {
      if (seq !== periodLoadSeq) return;
      showToast("Không thể tải dữ liệu từ Supabase, đang hiển thị dữ liệu cục bộ", TIMING_MS.TOAST_SHORT);
    }
  }

  // --- Render Functions ---
  function updateCounters() {
    const data = getActiveMonthData();
    const filledPriorities = data.priorities.filter((p) => p.text.trim() !== "");
    const donePriorities = data.priorities.filter((p) => p.done && p.text.trim() !== "").length;
    const doneGoals = data.goals.filter((g) => g.done).length;
    const doneTodos = data.todos.filter((t) => t.done).length;

    dom.prioritiesCountPill.textContent = `${donePriorities}/3 xong`;
    dom.goalsCountPill.textContent = `${doneGoals}/${data.goals.length} đạt`;
    dom.todosCountPill.textContent = `${doneTodos}/${data.todos.length} xong`;

    const totalAll = filledPriorities.length + data.goals.length + data.todos.length;
    const doneAll = donePriorities + doneGoals + doneTodos;
    dom.checklistMonthSummary.textContent =
      totalAll === 0
        ? `M${pad2(activeMonth)}/${activeYear} · Trống`
        : `M${pad2(activeMonth)}/${activeYear} · ${doneAll}/${totalAll} hoàn thành`;
  }

  function syncHeader() {
    dom.activeYearDisplay.textContent = String(activeYear);
    dom.monthTabBtns.forEach((btn) => {
      const isCurrent = parseInt(btn.dataset.month, 10) === activeMonth;
      btn.classList.toggle("active", isCurrent);
      btn.setAttribute("aria-selected", String(isCurrent));
    });
  }

  function renderPriorities() {
    const data = getActiveMonthData();
    dom.prioritiesListEl.innerHTML = data.priorities
      .map(
        (item, idx) => `
        <div class="priority-row ${item.done ? "is-done" : ""}" data-priority-idx="${idx}">
          <span class="priority-rank">0${idx + 1}</span>
          <button type="button" class="check-circle-btn check-pink ${item.done ? "checked" : ""}"
            data-toggle-priority="${idx}" aria-pressed="${item.done}"
            aria-label="Đánh dấu hoàn thành ưu tiên ${idx + 1}">${SVG_ICONS.CHECK_BOX}</button>
          <input type="text" class="priority-input" data-priority-input="${idx}"
            value="${escapeHtml(item.text)}" placeholder="${CHECKLIST_PRIORITY_PLACEHOLDERS[idx]}" maxlength="100" />
        </div>
      `
      )
      .join("");
  }

  function renderGoals() {
    const data = getActiveMonthData();
    if (data.goals.length === 0) {
      dom.goalsListEl.innerHTML = `<li class="checklist-empty-msg">Chưa có mục tiêu nào cho tháng ${pad2(activeMonth)}. Thêm mục tiêu đầu tiên nhé!</li>`;
      return;
    }

    dom.goalsListEl.innerHTML = data.goals
      .map((goal) =>
        buildChecklistItemRowHtml(goal, {
          checkClass: "check-peach",
          toggleAttr: "data-toggle-goal",
          editAttr: "data-edit-goal",
          deleteAttr: "data-delete-goal",
          maxLen: 100,
          ariaLabel: "mục tiêu",
          delLabel: "Xóa mục tiêu",
        })
      )
      .join("");
  }

  function renderTodos() {
    const data = getActiveMonthData();
    const filtered = data.todos.filter((t) => {
      if (activeTodoFilter === "active") return !t.done;
      if (activeTodoFilter === "done") return t.done;
      return true;
    });

    dom.todoFilterBtns.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.filter === activeTodoFilter);
    });
    dom.clearDoneTodosBtn.hidden = !data.todos.some((t) => t.done);

    if (filtered.length === 0) {
      const emptyLabel =
        data.todos.length === 0
          ? `Chưa có công việc nào trong tháng ${pad2(activeMonth)}.`
          : activeTodoFilter === "active"
            ? "Tuyệt vời! Bạn đã hoàn thành hết các việc cần làm."
            : "Chưa có công việc nào được đánh dấu hoàn thành.";
      dom.todosListEl.innerHTML = `<li class="checklist-empty-msg">${emptyLabel}</li>`;
      return;
    }

    dom.todosListEl.innerHTML = filtered
      .map((todo) =>
        buildChecklistItemRowHtml(todo, {
          checkClass: "check-sage",
          toggleAttr: "data-toggle-todo",
          editAttr: "data-edit-todo",
          deleteAttr: "data-delete-todo",
          maxLen: 120,
          ariaLabel: "công việc",
          delLabel: "Xóa công việc",
        })
      )
      .join("");
  }

  function renderNotes() {
    const data = getActiveMonthData();
    dom.monthlyNotesInput.value = data.notes;
    dom.notesMonthLabel.textContent = `Tháng ${pad2(activeMonth)} · ${activeYear}`;
    dom.notesCharCount.textContent = `${data.notes.length} ký tự`;
    dom.notesSavedPill.textContent = "Tự động lưu";
  }

  function renderAll() {
    syncHeader();
    renderPriorities();
    renderGoals();
    renderTodos();
    renderNotes();
    updateCounters();
  }

  // --- Shared List Event Binder (DRY for Goals & Todos) ---
  function bindChecklistSection({ formEl, inputEl, listEl, listKey, isGoal, prefix, attrs, renderFn, toastAdd, toastDel }) {
    formEl?.addEventListener("submit", (e) => {
      e.preventDefault();
      const text = inputEl.value.trim();
      if (!text) return inputEl.focus();

      const y = activeYear;
      const m = activeMonth;
      const data = getActiveMonthData();
      const newItem = { id: generateTempId(prefix), todoId: null, text, done: false };
      data[listKey].unshift(newItem);
      saveState();
      inputEl.value = "";
      if (!isGoal && activeTodoFilter === "done") activeTodoFilter = "all";
      renderFn();
      updateCounters();
      showToast(toastAdd, TIMING_MS.TOAST_SHORT);

      createTodoRow(y, m, { title: text, is_done: false, is_top3: false, rank_top3: null, is_goal: isGoal }).then(
        (todoId) => {
          if (todoId != null) {
            newItem.todoId = todoId;
            newItem.id = String(todoId);
            saveState();
            renderFn();
          }
        }
      );
    });

    listEl?.addEventListener("click", (e) => {
      const toggleBtn = e.target.closest(`[${attrs.toggle}]`);
      if (toggleBtn) {
        const id = toggleBtn.getAttribute(attrs.toggle);
        const item = getActiveMonthData()[listKey].find((it) => it.id === id);
        if (item) {
          item.done = !item.done;
          saveState();
          if (currentUserId != null && item.todoId != null) {
            api.updateTodo(item.todoId, { is_done: item.done }).catch(() => {});
          }
          renderFn();
          updateCounters();
        }
        return;
      }

      const delBtn = e.target.closest(`[${attrs.del}]`);
      if (delBtn) {
        const id = delBtn.getAttribute(attrs.del);
        const data = getActiveMonthData();
        const target = data[listKey].find((it) => it.id === id);
        if (target && target.todoId != null && currentUserId != null) {
          api.deleteTodos(target.todoId).catch(() => {});
        }
        data[listKey] = data[listKey].filter((it) => it.id !== id);
        saveState();
        renderFn();
        updateCounters();
        showToast(toastDel, TIMING_MS.TOAST_SHORT);
      }
    });

    listEl?.addEventListener("input", (e) => {
      const input = e.target.closest(`[${attrs.edit}]`);
      if (!input) return;
      const id = input.getAttribute(attrs.edit);
      const item = getActiveMonthData()[listKey].find((it) => it.id === id);
      if (!item) return;

      item.text = input.value;
      saveState();
      scheduleDebouncedSync(`${listKey}-${id}`, () => {
        if (currentUserId != null && item.todoId != null && item.text.trim()) {
          api.updateTodo(item.todoId, { title: item.text.trim() }).catch(() => {});
        }
      });
    });
  }

  function switchPeriod(nextYear, nextMonth) {
    activeYear = nextYear;
    activeMonth = nextMonth;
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

    dom.prioritiesListEl?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-toggle-priority]");
      if (!btn) return;
      const idx = parseInt(btn.dataset.togglePriority, 10);
      const slot = getActiveMonthData().priorities[idx];
      if (!slot) return;
      slot.done = !slot.done;
      saveState();
      syncPrioritySlot(activeYear, activeMonth, idx, slot);
      renderPriorities();
      updateCounters();
    });

    dom.prioritiesListEl?.addEventListener("input", (e) => {
      const input = e.target.closest("[data-priority-input]");
      if (!input) return;
      const idx = parseInt(input.dataset.priorityInput, 10);
      const y = activeYear;
      const m = activeMonth;
      const slot = getActiveMonthData().priorities[idx];
      if (!slot) return;
      slot.text = input.value;
      saveState();
      updateCounters();
      scheduleDebouncedSync(`priority-${y}-${m}-${idx}`, () => syncPrioritySlot(y, m, idx, slot));
    });

    bindChecklistSection({
      formEl: dom.addGoalForm,
      inputEl: dom.newGoalInput,
      listEl: dom.goalsListEl,
      listKey: "goals",
      isGoal: true,
      prefix: "g",
      attrs: { toggle: "data-toggle-goal", edit: "data-edit-goal", del: "data-delete-goal" },
      renderFn: renderGoals,
      toastAdd: "Đã thêm mục tiêu mới",
      toastDel: "Đã xóa mục tiêu",
    });

    bindChecklistSection({
      formEl: dom.addTodoForm,
      inputEl: dom.newTodoInput,
      listEl: dom.todosListEl,
      listKey: "todos",
      isGoal: false,
      prefix: "t",
      attrs: { toggle: "data-toggle-todo", edit: "data-edit-todo", del: "data-delete-todo" },
      renderFn: renderTodos,
      toastAdd: "Đã thêm công việc mới",
      toastDel: "Đã xóa công việc",
    });

    dom.todoFilterBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        activeTodoFilter = btn.dataset.filter || "all";
        renderTodos();
      });
    });

    dom.clearDoneTodosBtn?.addEventListener("click", () => {
      const data = getActiveMonthData();
      const doneItems = data.todos.filter((t) => t.done);
      if (doneItems.length === 0) return;
      const doneIds = doneItems.map((t) => t.todoId).filter((id) => id != null);
      if (doneIds.length > 0 && currentUserId != null) api.deleteTodos(doneIds).catch(() => {});
      data.todos = data.todos.filter((t) => !t.done);
      saveState();
      renderTodos();
      updateCounters();
      showToast(`Đã xóa ${doneItems.length} công việc hoàn thành`, TIMING_MS.TOAST_SHORT);
    });

    dom.monthlyNotesInput?.addEventListener("input", () => {
      const y = activeYear;
      const m = activeMonth;
      const data = getActiveMonthData();
      data.notes = dom.monthlyNotesInput.value;
      dom.notesCharCount.textContent = `${data.notes.length} ký tự`;
      dom.notesSavedPill.textContent = "Đang lưu...";

      clearTimeout(notesSaveTimer);
      notesSaveTimer = setTimeout(async () => {
        saveState();
        await syncMonthlyNote(y, m, data);
        dom.notesSavedPill.textContent = "Đã lưu ✓";
      }, TIMING_MS.DEBOUNCE_NOTES_SYNC);
    });
  }

  bindEvents();
  renderAll();
  loadPeriodFromSupabase(activeYear, activeMonth);
}
