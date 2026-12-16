/* =========================================================
   Life Audit — Monthly Checklist (Priorities, Goals, To-do, Notes)
   ========================================================= */

(() => {
  const STORAGE_KEY = "life_audit_checklist_v1";
  const ACCOUNT_STORAGE_KEY = "life_audit_account_v1";
  const SETTINGS_STORAGE_KEY = "life_audit_settings_v1";
  const MONTHLY_TYPE_CHECKLIST = "CHECKLIST";

  const now = new Date();
  const urlParams = new URLSearchParams(window.location.search);
  const yearParam = parseInt(urlParams.get("year"), 10);
  const monthParam = parseInt(urlParams.get("month"), 10);

  let activeYear = !Number.isNaN(yearParam) && yearParam >= 2020 && yearParam <= 2035 ? yearParam : now.getFullYear();
  let activeMonth = !Number.isNaN(monthParam) && monthParam >= 1 && monthParam <= 12 ? monthParam : now.getMonth() + 1; // 1..12
  let activeTodoFilter = "all"; // all | active | done
  let notesSaveTimer = null;
  let toastTimer = null;
  const itemSaveTimers = new Map();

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

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function getMonthKey(year, month) {
    return `${year}-${pad2(month)}`;
  }

  function createEmptyMonthData() {
    return {
      priorities: [
        { todoId: null, text: "", done: false },
        { todoId: null, text: "", done: false },
        { todoId: null, text: "", done: false }
      ],
      goals: [],
      todos: [],
      noteId: null,
      notes: ""
    };
  }

  function createStarterState() {
    const key = getMonthKey(activeYear, activeMonth);
    return {
      months: {
        [key]: {
          priorities: [
            { text: "Hoàn thành kế hoạch tổng kết tháng", done: true },
            { text: "Duy trì thói quen học tiếng Anh 1 giờ/ngày", done: false },
            { text: "Sắp xếp lại tài chính & mục tiêu 2027", done: false }
          ],
          goals: [
            { id: "g-1", text: "Đọc xong 2 cuốn sách phát triển bản thân", done: false },
            { id: "g-2", text: "Tập thể dục tối thiểu 16 buổi trong tháng", done: true },
            { id: "g-3", text: "Ngủ trước 23h30 ít nhất 5 ngày/tuần", done: false }
          ],
          todos: [
            { id: "t-1", text: "Dọn dẹp lại bàn làm việc & không gian học", done: true },
            { id: "t-2", text: "Lên danh sách sách muốn đọc quý tới", done: false },
            { id: "t-3", text: "Đặt lịch khám sức khỏe định kỳ", done: false },
            { id: "t-4", text: "Sao lưu dữ liệu & ảnh quan trọng", done: false }
          ],
          notes:
            "• Tập trung làm xong Top 3 Priorities trước khi nhận thêm việc mới.\n• Giữ nhịp nghỉ ngơi đều đặn vào cuối tuần để nạp lại năng lượng."
        }
      }
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.months === "object") {
          return { months: parsed.months };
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

  function getActiveMonthData() {
    const key = getMonthKey(activeYear, activeMonth);
    if (!state.months[key]) {
      state.months[key] = createEmptyMonthData();
    }
    // Ensure 3 priority slots always exist
    const data = state.months[key];
    if (!Array.isArray(data.priorities) || data.priorities.length !== 3) {
      data.priorities = [0, 1, 2].map((i) => ({
        todoId: data.priorities?.[i]?.todoId ?? null,
        text: data.priorities?.[i]?.text || "",
        done: Boolean(data.priorities?.[i]?.done)
      }));
    }
    if (!Array.isArray(data.goals)) data.goals = [];
    if (!Array.isArray(data.todos)) data.todos = [];
    if (typeof data.notes !== "string") data.notes = "";
    if (data.noteId === undefined) data.noteId = null;
    return data;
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

  async function fetchChecklistDataFromSupabase() {
    const db = getSupabaseDb();
    const userId = await resolveCurrentUserId(db);
    currentUserId = userId;

    const { data: monthlyRows, error: monthliesError } = await db
      .from("monthlies")
      .select("monthly_id, user_id, monthly_type, month, year, created_at")
      .eq("user_id", userId)
      .eq("monthly_type", MONTHLY_TYPE_CHECKLIST)
      .order("year", { ascending: true })
      .order("month", { ascending: true });

    if (monthliesError) {
      throw monthliesError;
    }

    const monthlies = Array.isArray(monthlyRows) ? monthlyRows : [];
    const nextMonthlyIdByPeriod = {};
    const periodKeyByMonthlyId = {};

    monthlies.forEach((row) => {
      const mKey = getMonthKey(row.year, row.month);
      nextMonthlyIdByPeriod[mKey] = row.monthly_id;
      periodKeyByMonthlyId[row.monthly_id] = mKey;
    });

    const monthlyIds = monthlies.map((r) => r.monthly_id);
    let todoRows = [];
    let noteRows = [];

    if (monthlyIds.length > 0) {
      const [todosRes, notesRes] = await Promise.all([
        db
          .from("todos")
          .select("todo_id, daily_id, monthly_id, title, is_done, is_top3, rank_top3, is_goal, created_at")
          .in("monthly_id", monthlyIds)
          .is("daily_id", null)
          .order("todo_id", { ascending: true }),
        db
          .from("notes")
          .select("note_id, daily_id, monthly_id, tag, title, content, created_at")
          .in("monthly_id", monthlyIds)
          .is("daily_id", null)
          .order("note_id", { ascending: true })
      ]);

      if (todosRes.error) throw todosRes.error;
      if (notesRes.error) throw notesRes.error;

      todoRows = Array.isArray(todosRes.data) ? todosRes.data : [];
      noteRows = Array.isArray(notesRes.data) ? notesRes.data : [];
    }

    return {
      monthlyIdByPeriod: nextMonthlyIdByPeriod,
      periodKeyByMonthlyId,
      todoRows,
      noteRows
    };
  }

  async function ensureChecklistMonthlyId(year, month) {
    const mKey = getMonthKey(year, month);
    if (monthlyIdByPeriod[mKey] != null) {
      return monthlyIdByPeriod[mKey];
    }
    if (currentUserId == null) return null;

    const db = getSupabaseDb();
    const { data, error } = await db
      .from("monthlies")
      .insert({
        user_id: currentUserId,
        monthly_type: MONTHLY_TYPE_CHECKLIST,
        month,
        year
      })
      .select("monthly_id")
      .single();

    if (error) throw error;
    if (data && data.monthly_id != null) {
      monthlyIdByPeriod[mKey] = data.monthly_id;
      return data.monthly_id;
    }
    return null;
  }

  async function createTodoRowInSupabase(year, month, payload) {
    if (currentUserId == null) return null;
    try {
      const monthlyId = await ensureChecklistMonthlyId(year, month);
      if (monthlyId == null) return null;

      const db = getSupabaseDb();
      const { data, error } = await db
        .from("todos")
        .insert({
          daily_id: null,
          monthly_id: monthlyId,
          title: payload.title,
          is_done: Boolean(payload.is_done),
          is_top3: Boolean(payload.is_top3),
          rank_top3: payload.rank_top3 ?? null,
          is_goal: Boolean(payload.is_goal)
        })
        .select("todo_id")
        .single();

      if (error) throw error;
      return data ? data.todo_id : null;
    } catch (err) {
      console.error("[Checklist] Không thể thêm todo lên Supabase:", err);
      return null;
    }
  }

  async function updateTodoRowInSupabase(todoId, fields) {
    if (currentUserId == null || todoId == null) return;
    try {
      const db = getSupabaseDb();
      const { error } = await db
        .from("todos")
        .update(fields)
        .eq("todo_id", todoId);

      if (error) throw error;
    } catch (err) {
      console.error("[Checklist] Không thể cập nhật todo trên Supabase:", err);
    }
  }

  async function deleteTodoRowsInSupabase(todoIds) {
    const validIds = (Array.isArray(todoIds) ? todoIds : [todoIds]).filter((id) => id != null);
    if (currentUserId == null || validIds.length === 0) return;
    try {
      const db = getSupabaseDb();
      const { error } = await db
        .from("todos")
        .delete()
        .in("todo_id", validIds);

      if (error) throw error;
    } catch (err) {
      console.error("[Checklist] Không thể xóa todo trên Supabase:", err);
    }
  }

  async function syncPrioritySlotToSupabase(year, month, idx, slot) {
    if (currentUserId == null || !slot) return;
    const trimmed = (slot.text || "").trim();

    if (slot.todoId != null) {
      if (!trimmed) {
        const oldId = slot.todoId;
        slot.todoId = null;
        saveState();
        await deleteTodoRowsInSupabase(oldId);
      } else {
        await updateTodoRowInSupabase(slot.todoId, {
          title: trimmed,
          is_done: Boolean(slot.done),
          is_top3: true,
          rank_top3: idx + 1,
          is_goal: false
        });
      }
    } else if (trimmed) {
      const newTodoId = await createTodoRowInSupabase(year, month, {
        title: trimmed,
        is_done: Boolean(slot.done),
        is_top3: true,
        rank_top3: idx + 1,
        is_goal: false
      });
      if (newTodoId != null) {
        slot.todoId = newTodoId;
        saveState();
      }
    }
  }

  async function syncMonthlyNoteToSupabase(year, month, monthData) {
    if (currentUserId == null || !monthData) return;
    const content = monthData.notes || "";
    try {
      const db = getSupabaseDb();
      if (monthData.noteId != null) {
        const { error } = await db
          .from("notes")
          .update({ content })
          .eq("note_id", monthData.noteId);
        if (error) throw error;
      } else if (content.trim() !== "") {
        const monthlyId = await ensureChecklistMonthlyId(year, month);
        if (monthlyId == null) return;
        const { data, error } = await db
          .from("notes")
          .insert({
            daily_id: null,
            monthly_id: monthlyId,
            content
          })
          .select("note_id")
          .single();
        if (error) throw error;
        if (data && data.note_id != null) {
          monthData.noteId = data.note_id;
          saveState();
        }
      }
    } catch (err) {
      console.error("[Checklist] Không thể đồng bộ note lên Supabase:", err);
    }
  }

  function scheduleDebouncedSync(timerKey, fn, delayMs = 10000) {
    if (itemSaveTimers.has(timerKey)) {
      clearTimeout(itemSaveTimers.get(timerKey));
    }
    itemSaveTimers.set(
      timerKey,
      setTimeout(() => {
        itemSaveTimers.delete(timerKey);
        fn();
      }, delayMs)
    );
  }

  async function hydrateChecklistFromSupabase() {
    try {
      const result = await fetchChecklistDataFromSupabase();
      monthlyIdByPeriod = result.monthlyIdByPeriod;

      const nextMonths = {};
      const ensureMonthBucket = (mKey) => {
        if (!nextMonths[mKey]) {
          nextMonths[mKey] = createEmptyMonthData();
        }
        return nextMonths[mKey];
      };

      Object.keys(monthlyIdByPeriod).forEach((mKey) => {
        ensureMonthBucket(mKey);
      });

      result.todoRows.forEach((row) => {
        const mKey = result.periodKeyByMonthlyId[row.monthly_id];
        if (!mKey) return;
        const bucket = ensureMonthBucket(mKey);

        if (row.is_top3) {
          let targetIdx =
            row.rank_top3 != null && row.rank_top3 >= 1 && row.rank_top3 <= 3
              ? row.rank_top3 - 1
              : bucket.priorities.findIndex((p) => !p.text);
          if (targetIdx < 0 || targetIdx > 2) targetIdx = 0;

          bucket.priorities[targetIdx] = {
            todoId: row.todo_id,
            text: row.title || "",
            done: Boolean(row.is_done)
          };
        } else if (row.is_goal) {
          bucket.goals.push({
            id: String(row.todo_id),
            todoId: row.todo_id,
            text: row.title || "",
            done: Boolean(row.is_done)
          });
        } else {
          bucket.todos.push({
            id: String(row.todo_id),
            todoId: row.todo_id,
            text: row.title || "",
            done: Boolean(row.is_done)
          });
        }
      });

      result.noteRows.forEach((row) => {
        const mKey = result.periodKeyByMonthlyId[row.monthly_id];
        if (!mKey) return;
        const bucket = ensureMonthBucket(mKey);
        bucket.noteId = row.note_id;
        bucket.notes = row.content || "";
      });

      state = { months: nextMonths };
      saveState();
      renderAll();
    } catch (err) {
      console.error("[Checklist] Lỗi khi tải dữ liệu từ Supabase:", err);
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

  const ICON_CHECK = `
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M3.2 8.4L6.4 11.6L12.8 4.8" />
    </svg>
  `;

  // Toast helper
  const toastEl = document.getElementById("toast");
  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("show");
    }, 2000);
  }

  // ---------------------------------------------------------
  // DOM References
  // ---------------------------------------------------------
  const activeYearDisplay = document.getElementById("activeYearDisplay");
  const prevYearBtn = document.getElementById("prevYearBtn");
  const nextYearBtn = document.getElementById("nextYearBtn");
  const monthTabBtns = document.querySelectorAll("#checklistTabsBar .tab-btn");
  const checklistMonthSummary = document.getElementById("checklistMonthSummary");

  // Priorities
  const prioritiesListEl = document.getElementById("prioritiesList");
  const prioritiesCountPill = document.getElementById("prioritiesCountPill");

  // Goals
  const addGoalForm = document.getElementById("addGoalForm");
  const newGoalInput = document.getElementById("newGoalInput");
  const goalsListEl = document.getElementById("goalsList");
  const goalsCountPill = document.getElementById("goalsCountPill");

  // To-do list
  const addTodoForm = document.getElementById("addTodoForm");
  const newTodoInput = document.getElementById("newTodoInput");
  const todosListEl = document.getElementById("todosList");
  const todosCountPill = document.getElementById("todosCountPill");
  const todoFilterBtns = document.querySelectorAll("#todoFilters .todo-filter-btn");
  const clearDoneTodosBtn = document.getElementById("clearDoneTodosBtn");

  // Notes
  const monthlyNotesInput = document.getElementById("monthlyNotesInput");
  const notesSavedPill = document.getElementById("notesSavedPill");
  const notesMonthLabel = document.getElementById("notesMonthLabel");
  const notesCharCount = document.getElementById("notesCharCount");

  // ---------------------------------------------------------
  // Summary & Counters
  // ---------------------------------------------------------
  function updateCounters() {
    const data = getActiveMonthData();

    const filledPriorities = data.priorities.filter((p) => p.text.trim() !== "");
    const donePriorities = data.priorities.filter((p) => p.done && p.text.trim() !== "").length;
    prioritiesCountPill.textContent = `${donePriorities}/3 xong`;

    const doneGoals = data.goals.filter((g) => g.done).length;
    goalsCountPill.textContent = `${doneGoals}/${data.goals.length} đạt`;

    const doneTodos = data.todos.filter((t) => t.done).length;
    todosCountPill.textContent = `${doneTodos}/${data.todos.length} xong`;

    const totalAll = filledPriorities.length + data.goals.length + data.todos.length;
    const doneAll = donePriorities + doneGoals + doneTodos;
    checklistMonthSummary.textContent =
      totalAll === 0
        ? `M${pad2(activeMonth)}/${activeYear} · Trống`
        : `M${pad2(activeMonth)}/${activeYear} · ${doneAll}/${totalAll} hoàn thành`;
  }

  // ---------------------------------------------------------
  // Render Sections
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

  function renderPriorities() {
    const data = getActiveMonthData();
    const placeholders = [
      "Ưu tiên quan trọng nhất #1...",
      "Ưu tiên quan trọng #2...",
      "Ưu tiên quan trọng #3..."
    ];

    prioritiesListEl.innerHTML = data.priorities
      .map(
        (item, idx) => `
        <div class="priority-row ${item.done ? "is-done" : ""}" data-priority-idx="${idx}">
          <span class="priority-rank">0${idx + 1}</span>
          <button
            type="button"
            class="check-circle-btn check-pink ${item.done ? "checked" : ""}"
            data-toggle-priority="${idx}"
            aria-pressed="${item.done}"
            aria-label="Đánh dấu hoàn thành ưu tiên ${idx + 1}"
          >${ICON_CHECK}</button>
          <input
            type="text"
            class="priority-input"
            data-priority-input="${idx}"
            value="${escapeHtml(item.text)}"
            placeholder="${placeholders[idx]}"
            maxlength="100"
          />
        </div>
      `
      )
      .join("");
  }

  function renderGoals() {
    const data = getActiveMonthData();
    if (data.goals.length === 0) {
      goalsListEl.innerHTML = `<li class="checklist-empty-msg">Chưa có mục tiêu nào cho tháng ${pad2(activeMonth)}. Thêm mục tiêu đầu tiên nhé!</li>`;
      return;
    }

    goalsListEl.innerHTML = data.goals
      .map(
        (goal) => `
        <li class="checklist-item-row ${goal.done ? "is-done" : ""}" data-goal-id="${escapeHtml(goal.id)}">
          <button
            type="button"
            class="check-circle-btn check-peach ${goal.done ? "checked" : ""}"
            data-toggle-goal="${escapeHtml(goal.id)}"
            aria-pressed="${goal.done}"
            aria-label="Đánh dấu mục tiêu"
          >${ICON_CHECK}</button>
          <input
            type="text"
            class="checklist-item-text"
            data-edit-goal="${escapeHtml(goal.id)}"
            value="${escapeHtml(goal.text)}"
            maxlength="100"
            aria-label="Nội dung mục tiêu"
          />
          <button
            type="button"
            class="checklist-del-btn"
            data-delete-goal="${escapeHtml(goal.id)}"
            title="Xóa mục tiêu"
            aria-label="Xóa mục tiêu"
          >×</button>
        </li>
      `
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

    todoFilterBtns.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.filter === activeTodoFilter);
    });

    const hasDone = data.todos.some((t) => t.done);
    clearDoneTodosBtn.hidden = !hasDone;

    if (filtered.length === 0) {
      const emptyLabel =
        data.todos.length === 0
          ? `Chưa có công việc nào trong tháng ${pad2(activeMonth)}.`
          : activeTodoFilter === "active"
            ? "Tuyệt vời! Bạn đã hoàn thành hết các việc cần làm."
            : "Chưa có công việc nào được đánh dấu hoàn thành.";
      todosListEl.innerHTML = `<li class="checklist-empty-msg">${emptyLabel}</li>`;
      return;
    }

    todosListEl.innerHTML = filtered
      .map(
        (todo) => `
        <li class="checklist-item-row ${todo.done ? "is-done" : ""}" data-todo-id="${escapeHtml(todo.id)}">
          <button
            type="button"
            class="check-circle-btn check-sage ${todo.done ? "checked" : ""}"
            data-toggle-todo="${escapeHtml(todo.id)}"
            aria-pressed="${todo.done}"
            aria-label="Đánh dấu công việc"
          >${ICON_CHECK}</button>
          <input
            type="text"
            class="checklist-item-text"
            data-edit-todo="${escapeHtml(todo.id)}"
            value="${escapeHtml(todo.text)}"
            maxlength="120"
            aria-label="Nội dung công việc"
          />
          <button
            type="button"
            class="checklist-del-btn"
            data-delete-todo="${escapeHtml(todo.id)}"
            title="Xóa công việc"
            aria-label="Xóa công việc"
          >×</button>
        </li>
      `
      )
      .join("");
  }

  function renderNotes() {
    const data = getActiveMonthData();
    monthlyNotesInput.value = data.notes;
    notesMonthLabel.textContent = `Tháng ${pad2(activeMonth)} · ${activeYear}`;
    notesCharCount.textContent = `${data.notes.length} ký tự`;
    notesSavedPill.textContent = "Tự động lưu";
  }

  function renderAll() {
    syncHeader();
    renderPriorities();
    renderGoals();
    renderTodos();
    renderNotes();
    updateCounters();
  }

  // ---------------------------------------------------------
  // Header Month & Year Controls
  // ---------------------------------------------------------
  monthTabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeMonth = parseInt(btn.dataset.month, 10) || 1;
      renderAll();
    });
  });

  prevYearBtn?.addEventListener("click", () => {
    activeYear = Math.max(2020, activeYear - 1);
    renderAll();
  });

  nextYearBtn?.addEventListener("click", () => {
    activeYear = Math.min(2035, activeYear + 1);
    renderAll();
  });

  // ---------------------------------------------------------
  // Top 3 Priorities Events
  // ---------------------------------------------------------
  prioritiesListEl?.addEventListener("click", (e) => {
    const toggleBtn = e.target.closest("[data-toggle-priority]");
    if (!toggleBtn) return;
    const idx = parseInt(toggleBtn.dataset.togglePriority, 10);
    const data = getActiveMonthData();
    const slot = data.priorities[idx];
    if (!slot) return;

    slot.done = !slot.done;
    saveState();
    syncPrioritySlotToSupabase(activeYear, activeMonth, idx, slot);
    renderPriorities();
    updateCounters();
  });

  prioritiesListEl?.addEventListener("input", (e) => {
    const input = e.target.closest("[data-priority-input]");
    if (!input) return;
    const idx = parseInt(input.dataset.priorityInput, 10);
    const y = activeYear;
    const m = activeMonth;
    const data = getActiveMonthData();
    const slot = data.priorities[idx];
    if (!slot) return;

    slot.text = input.value;
    saveState();
    updateCounters();
    scheduleDebouncedSync(`priority-${y}-${m}-${idx}`, () => {
      syncPrioritySlotToSupabase(y, m, idx, slot);
    });
  });

  // ---------------------------------------------------------
  // Goals Events
  // ---------------------------------------------------------
  addGoalForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = newGoalInput.value.trim();
    if (!text) {
      newGoalInput.focus();
      return;
    }
    const y = activeYear;
    const m = activeMonth;
    const data = getActiveMonthData();
    const newGoal = {
      id: `g-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      todoId: null,
      text,
      done: false
    };
    data.goals.unshift(newGoal);
    saveState();
    newGoalInput.value = "";
    renderGoals();
    updateCounters();
    showToast("Đã thêm mục tiêu mới");

    createTodoRowInSupabase(y, m, {
      title: text,
      is_done: false,
      is_top3: false,
      rank_top3: null,
      is_goal: true
    }).then((todoId) => {
      if (todoId != null) {
        newGoal.todoId = todoId;
        newGoal.id = String(todoId);
        saveState();
        renderGoals();
      }
    });
  });

  goalsListEl?.addEventListener("click", (e) => {
    const toggleBtn = e.target.closest("[data-toggle-goal]");
    if (toggleBtn) {
      const id = toggleBtn.dataset.toggleGoal;
      const data = getActiveMonthData();
      const item = data.goals.find((g) => g.id === id);
      if (item) {
        item.done = !item.done;
        saveState();
        updateTodoRowInSupabase(item.todoId, { is_done: item.done });
        renderGoals();
        updateCounters();
      }
      return;
    }

    const delBtn = e.target.closest("[data-delete-goal]");
    if (delBtn) {
      const id = delBtn.dataset.deleteGoal;
      const data = getActiveMonthData();
      const target = data.goals.find((g) => g.id === id);
      if (target && target.todoId != null) {
        deleteTodoRowsInSupabase(target.todoId);
      }
      data.goals = data.goals.filter((g) => g.id !== id);
      saveState();
      renderGoals();
      updateCounters();
      showToast("Đã xóa mục tiêu");
    }
  });

  goalsListEl?.addEventListener("input", (e) => {
    const input = e.target.closest("[data-edit-goal]");
    if (!input) return;
    const id = input.dataset.editGoal;
    const data = getActiveMonthData();
    const item = data.goals.find((g) => g.id === id);
    if (item) {
      item.text = input.value;
      saveState();
      scheduleDebouncedSync(`goal-${id}`, () => {
        if (item.todoId != null && item.text.trim()) {
          updateTodoRowInSupabase(item.todoId, { title: item.text.trim() });
        }
      });
    }
  });

  // ---------------------------------------------------------
  // To-do List Events
  // ---------------------------------------------------------
  addTodoForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = newTodoInput.value.trim();
    if (!text) {
      newTodoInput.focus();
      return;
    }
    const y = activeYear;
    const m = activeMonth;
    const data = getActiveMonthData();
    const newTodo = {
      id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      todoId: null,
      text,
      done: false
    };
    data.todos.unshift(newTodo);
    saveState();
    newTodoInput.value = "";
    if (activeTodoFilter === "done") activeTodoFilter = "all";
    renderTodos();
    updateCounters();
    showToast("Đã thêm công việc mới");

    createTodoRowInSupabase(y, m, {
      title: text,
      is_done: false,
      is_top3: false,
      rank_top3: null,
      is_goal: false
    }).then((todoId) => {
      if (todoId != null) {
        newTodo.todoId = todoId;
        newTodo.id = String(todoId);
        saveState();
        renderTodos();
      }
    });
  });

  todosListEl?.addEventListener("click", (e) => {
    const toggleBtn = e.target.closest("[data-toggle-todo]");
    if (toggleBtn) {
      const id = toggleBtn.dataset.toggleTodo;
      const data = getActiveMonthData();
      const item = data.todos.find((t) => t.id === id);
      if (item) {
        item.done = !item.done;
        saveState();
        updateTodoRowInSupabase(item.todoId, { is_done: item.done });
        renderTodos();
        updateCounters();
      }
      return;
    }

    const delBtn = e.target.closest("[data-delete-todo]");
    if (delBtn) {
      const id = delBtn.dataset.deleteTodo;
      const data = getActiveMonthData();
      const target = data.todos.find((t) => t.id === id);
      if (target && target.todoId != null) {
        deleteTodoRowsInSupabase(target.todoId);
      }
      data.todos = data.todos.filter((t) => t.id !== id);
      saveState();
      renderTodos();
      updateCounters();
      showToast("Đã xóa công việc");
    }
  });

  todosListEl?.addEventListener("input", (e) => {
    const input = e.target.closest("[data-edit-todo]");
    if (!input) return;
    const id = input.dataset.editTodo;
    const data = getActiveMonthData();
    const item = data.todos.find((t) => t.id === id);
    if (item) {
      item.text = input.value;
      saveState();
      scheduleDebouncedSync(`todo-${id}`, () => {
        if (item.todoId != null && item.text.trim()) {
          updateTodoRowInSupabase(item.todoId, { title: item.text.trim() });
        }
      });
    }
  });

  todoFilterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeTodoFilter = btn.dataset.filter || "all";
      renderTodos();
    });
  });

  clearDoneTodosBtn?.addEventListener("click", () => {
    const data = getActiveMonthData();
    const doneItems = data.todos.filter((t) => t.done);
    const removed = doneItems.length;
    if (removed === 0) return;
    const doneTodoIds = doneItems.map((t) => t.todoId).filter((id) => id != null);
    if (doneTodoIds.length > 0) {
      deleteTodoRowsInSupabase(doneTodoIds);
    }
    data.todos = data.todos.filter((t) => !t.done);
    saveState();
    renderTodos();
    updateCounters();
    showToast(`Đã xóa ${removed} công việc hoàn thành`);
  });

  // ---------------------------------------------------------
  // Monthly Notes Auto-save
  // ---------------------------------------------------------
  monthlyNotesInput?.addEventListener("input", () => {
    const y = activeYear;
    const m = activeMonth;
    const data = getActiveMonthData();
    data.notes = monthlyNotesInput.value;
    notesCharCount.textContent = `${data.notes.length} ký tự`;
    notesSavedPill.textContent = "Đang lưu...";

    clearTimeout(notesSaveTimer);
    notesSaveTimer = setTimeout(async () => {
      saveState();
      await syncMonthlyNoteToSupabase(y, m, data);
      notesSavedPill.textContent = "Đã lưu ✓";
    }, 15000);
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
  renderAll();
  hydrateChecklistFromSupabase();
})();
