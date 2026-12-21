/* =========================================================
   Life Audit — Scenario Page Component (scenario.html)
   Split-screen daily setup: Monthly Checklist reference (left)
   + 3 vertical slides (FOCUS Note, Top 3 Priorities, To-do) (right)
   ========================================================= */

import {
  HOME_PRIORITY_PLACEHOLDERS,
  MONTHLY_TYPES,
  STORAGE_KEYS,
  TIMING_MS,
} from "../config/constants.js";
import * as api from "../services/api.js";
import {
  byId,
  escapeHtml,
  formatDbTimeToHHMM,
  formatFullDateFromKey,
  generateTempId,
  getPeriodKey,
  getTodayKey,
  getTodayParts,
  pad2,
  qsa,
  readStorageJson,
  showToast,
  toDbTime,
} from "../utils/helpers.js";

const FOCUS_NOTE_TAG = "FOCUS";
const SLIDE_COUNT = 3;

const SLIDE_META = Object.freeze([
  Object.freeze({
    kicker: "TODAY 1 / 3",
    title: "Notes (FOCUS)",
    pickHint: "Chế độ tham khảo · Chuyển sang Slide 2 hoặc Slide 3 để chọn task",
    isPicking: false,
  }),
  Object.freeze({
    kicker: "TODAY 2 / 3",
    title: "Top 3 Priorities",
    pickHint: "Bấm vào các task bên dưới để chọn nhanh vào Top 3 Priorities",
    isPicking: true,
  }),
  Object.freeze({
    kicker: "TODAY 3 / 3",
    title: "To-do list",
    pickHint: "Bấm vào các task bên dưới để chọn nhanh vào To-do list",
    isPicking: true,
  }),
]);

// ---------------------------------------------------------
// Pure Data Factories & Mappers
// ---------------------------------------------------------
function createEmptySourceData() {
  return {
    notes: [],
    goals: [],
    priorities: [],
    todos: [],
  };
}

function normalizeTitleKey(text) {
  return String(text || "").trim().toLowerCase();
}

function mapChecklistRowsToSource(todoRows, noteRows) {
  const source = createEmptySourceData();

  (noteRows || []).forEach((row) => {
    const title = String(row.title || "").trim();
    const content = String(row.content || "").trim();
    if (!title && !content) return;
    source.notes.push({
      id: String(row.note_id ?? generateTempId("ref-note")),
      title,
      content,
    });
  });

  const rawPriorities = [];
  (todoRows || []).forEach((row) => {
    const text = String(row.title || "").trim();
    if (!text) return;
    const item = {
      id: String(row.todo_id ?? generateTempId("ref-todo")),
      text,
      done: Boolean(row.is_done),
    };
    if (row.is_top3) {
      rawPriorities.push({ ...item, rank: Number(row.rank_top3) || 99 });
    } else if (row.is_goal) {
      source.goals.push(item);
    } else {
      source.todos.push(item);
    }
  });

  source.priorities = rawPriorities
    .sort((a, b) => a.rank - b.rank)
    .map((item, idx) => ({ ...item, rank: item.rank <= 3 ? item.rank : idx + 1 }));

  return source;
}

function loadLocalChecklistSource(year, month) {
  const cached = readStorageJson(STORAGE_KEYS.CHECKLIST, null);
  const bucket = cached?.months?.[getPeriodKey(year, month)];
  if (!bucket) return createEmptySourceData();

  const source = createEmptySourceData();
  const noteContent = String(bucket.notes || "").trim();
  if (noteContent) {
    source.notes.push({ id: "local-note-1", title: "", content: noteContent });
  }

  (bucket.goals || []).forEach((g, idx) => {
    const text = String(g.text || "").trim();
    if (text) source.goals.push({ id: g.id || `lg-${idx}`, text, done: Boolean(g.done) });
  });

  (bucket.priorities || []).forEach((p, idx) => {
    const text = String(p.text || "").trim();
    if (text) {
      source.priorities.push({ id: `lp-${idx}`, text, done: Boolean(p.done), rank: idx + 1 });
    }
  });

  (bucket.todos || []).forEach((t, idx) => {
    const text = String(t.text || "").trim();
    if (text) source.todos.push({ id: t.id || `lt-${idx}`, text, done: Boolean(t.done) });
  });

  return source;
}

function buildScenarioTodoPayloads(dailyId, priorities, todos) {
  const payloads = [];

  priorities.forEach((rawText, idx) => {
    const title = String(rawText || "").trim();
    if (!title) return;
    payloads.push({
      daily_id: dailyId,
      monthly_id: null,
      title,
      is_done: false,
      is_top3: true,
      rank_top3: idx + 1,
      is_goal: false,
    });
  });

  todos.forEach((item) => {
    const title = String(item.text || "").trim();
    if (!title) return;
    payloads.push({
      daily_id: dailyId,
      monthly_id: null,
      title,
      is_done: false,
      is_top3: false,
      rank_top3: null,
      is_goal: false,
    });
  });

  return payloads;
}

function buildDefaultSchedulePayloads(dailyId, todayKey, defaultRows) {
  return (defaultRows || []).map((row) => ({
    daily_id: dailyId,
    monthly_id: null,
    start_time: toDbTime(formatDbTimeToHHMM(row.start_time)),
    end_time: toDbTime(formatDbTimeToHHMM(row.end_time)),
    plan: row.plan || "",
    sub_plan: row.sub_plan || null,
    is_done: false,
    schedule_date: todayKey,
    label: row.label || null,
  }));
}

// ---------------------------------------------------------
// DOM Cache
// ---------------------------------------------------------
function collectScenarioDom() {
  return {
    todayLabel: byId("scenarioTodayLabel"),
    monthRefBadge: byId("scenarioMonthRefBadge"),
    pickModeHint: byId("scenarioPickModeHint"),
    refNotesBox: byId("scenarioRefNotesBox"),
    refNotesCount: byId("scenarioRefNotesCount"),
    refGoalsList: byId("scenarioRefGoalsList"),
    refGoalsCount: byId("scenarioRefGoalsCount"),
    refPrioritiesList: byId("scenarioRefPrioritiesList"),
    refPrioritiesCount: byId("scenarioRefPrioritiesCount"),
    refTodosList: byId("scenarioRefTodosList"),
    refTodosCount: byId("scenarioRefTodosCount"),
    leftPanel: document.querySelector(".scenario-left-panel"),
    stepKicker: byId("scenarioStepKicker"),
    stepTitle: byId("scenarioStepTitle"),
    slidePrevBtn: byId("scenarioSlidePrevBtn"),
    slideNextBtn: byId("scenarioSlideNextBtn"),
    slideDots: qsa(".scenario-slide-dot"),
    slidesTrack: byId("scenarioSlidesTrack"),
    slides: qsa(".scenario-slide"),
    focusTitleInput: byId("scenarioFocusTitle"),
    focusContentInput: byId("scenarioFocusContent"),
    selectedPrioritiesCount: byId("scenarioSelectedPrioritiesCount"),
    prioritiesSlotsEl: byId("scenarioPrioritiesSlots"),
    selectedTodosCount: byId("scenarioSelectedTodosCount"),
    addTodoForm: byId("scenarioAddTodoForm"),
    newTodoInput: byId("scenarioNewTodoInput"),
    todosListEl: byId("scenarioTodosList"),
    completeBtn: byId("completeScenarioBtn"),
    completeBtnLabel: byId("completeScenarioBtnLabel"),
  };
}

// ---------------------------------------------------------
// Main Scenario Controller
// ---------------------------------------------------------
export function initScenarioPage() {
  const dom = collectScenarioDom();
  const urlParams = new URLSearchParams(window.location.search);
  const todayParts = getTodayParts();
  const todayKey = getTodayKey();

  const state = {
    currentUserId: null,
    activeSlide: 0,
    source: createEmptySourceData(),
    focusNote: { title: "", content: "" },
    priorities: ["", "", ""],
    todos: [],
    isSubmitting: false,
  };

  // --- Selection Lookup Helpers ---
  function getSelectedKeySets() {
    const priorityKeys = new Set(
      state.priorities.map(normalizeTitleKey).filter(Boolean)
    );
    const todoKeys = new Set(
      state.todos.map((item) => normalizeTitleKey(item.text)).filter(Boolean)
    );
    return { priorityKeys, todoKeys };
  }

  // --- Render Functions ---
  function renderHeader() {
    if (dom.todayLabel) {
      dom.todayLabel.textContent = `Hôm nay: ${formatFullDateFromKey(todayKey)}`;
    }
    if (dom.monthRefBadge) {
      dom.monthRefBadge.textContent = `Checklist Tháng ${pad2(todayParts.month)}/${todayParts.year}`;
    }
  }

  function renderRefNotes() {
    if (!dom.refNotesBox) return;
    const notes = state.source.notes;
    if (dom.refNotesCount) {
      dom.refNotesCount.textContent = `${notes.length} ghi chú`;
    }

    if (notes.length === 0) {
      dom.refNotesBox.innerHTML = `<p class="scenario-empty-note">Chưa có ghi chú nào cho tháng này.</p>`;
      return;
    }

    dom.refNotesBox.innerHTML = notes
      .map((note) => {
        const titleHtml = note.title
          ? `<strong class="scenario-ref-note-title">${escapeHtml(note.title)}</strong>`
          : "";
        return `
          <div class="scenario-ref-note-item">
            ${titleHtml}
            <span>${escapeHtml(note.content)}</span>
          </div>
        `;
      })
      .join("");
  }

  function buildTaskBoxHtml(item, { showRank = false, priorityKeys, todoKeys }) {
    const key = normalizeTitleKey(item.text);
    const inPriority = priorityKeys.has(key);
    const inTodo = todoKeys.has(key);
    const isActiveMatch =
      (state.activeSlide === 1 && inPriority) ||
      (state.activeSlide === 2 && inTodo);

    const classes = ["scenario-task-box"];
    if (item.done) classes.push("is-done-source");
    if (isActiveMatch) classes.push("is-picked-active");

    const leadHtml = showRank
      ? `<span class="scenario-task-rank">0${item.rank}</span>`
      : `<span class="scenario-task-dot" aria-hidden="true"></span>`;

    const badges = [];
    if (inPriority) badges.push(`<span class="scenario-picked-badge badge-top3">Top 3</span>`);
    if (inTodo) badges.push(`<span class="scenario-picked-badge badge-todo">To-do</span>`);
    if (badges.length === 0 && state.activeSlide > 0) {
      badges.push(`<span class="scenario-pick-hint">+ Chọn</span>`);
    }

    return `
      <button type="button" class="${classes.join(" ")}" data-pick-text="${escapeHtml(item.text)}">
        <span class="scenario-task-box-main">
          ${leadHtml}
          <span class="scenario-task-box-text">${escapeHtml(item.text)}</span>
        </span>
        <span class="scenario-task-badges">${badges.join("")}</span>
      </button>
    `;
  }

  function renderRefTaskList(container, items, emptyText, options) {
    if (!container) return;
    if (items.length === 0) {
      container.innerHTML = `<p class="scenario-empty-note">${escapeHtml(emptyText)}</p>`;
      return;
    }
    container.innerHTML = items.map((item) => buildTaskBoxHtml(item, options)).join("");
  }

  function renderLeftPanel() {
    const { priorityKeys, todoKeys } = getSelectedKeySets();
    renderRefNotes();

    if (dom.refGoalsCount) dom.refGoalsCount.textContent = `${state.source.goals.length} mục tiêu`;
    renderRefTaskList(dom.refGoalsList, state.source.goals, "Chưa có mục tiêu nào cho tháng này.", {
      showRank: false,
      priorityKeys,
      todoKeys,
    });

    if (dom.refPrioritiesCount) {
      dom.refPrioritiesCount.textContent = `${state.source.priorities.length}/3`;
    }
    renderRefTaskList(
      dom.refPrioritiesList,
      state.source.priorities,
      "Chưa có Top 3 Priorities cho tháng này.",
      { showRank: true, priorityKeys, todoKeys }
    );

    if (dom.refTodosCount) dom.refTodosCount.textContent = `${state.source.todos.length} việc`;
    renderRefTaskList(dom.refTodosList, state.source.todos, "Chưa có công việc nào trong tháng này.", {
      showRank: false,
      priorityKeys,
      todoKeys,
    });
  }

  function renderSlidePosition() {
    const meta = SLIDE_META[state.activeSlide] || SLIDE_META[0];
    if (dom.slidesTrack) {
      dom.slidesTrack.style.transform = `translateY(-${state.activeSlide * 100}%)`;
    }
    if (dom.stepKicker) dom.stepKicker.textContent = meta.kicker;
    if (dom.stepTitle) dom.stepTitle.textContent = meta.title;
    if (dom.pickModeHint) {
      dom.pickModeHint.textContent = meta.pickHint;
      dom.pickModeHint.classList.toggle("is-picking", meta.isPicking);
    }

    if (dom.slidePrevBtn) dom.slidePrevBtn.disabled = state.activeSlide <= 0;
    if (dom.slideNextBtn) dom.slideNextBtn.disabled = state.activeSlide >= SLIDE_COUNT - 1;

    dom.slideDots.forEach((dot) => {
      const idx = Number(dot.dataset.slideTarget);
      const isActive = idx === state.activeSlide;
      dot.classList.toggle("active", isActive);
      dot.setAttribute("aria-selected", String(isActive));
    });

    dom.slides.forEach((slide) => {
      const idx = Number(slide.dataset.slideIndex);
      slide.setAttribute("aria-hidden", String(idx !== state.activeSlide));
    });
  }

  function renderPrioritiesSlide() {
    const filledCount = state.priorities.filter((text) => text.trim()).length;
    if (dom.selectedPrioritiesCount) {
      dom.selectedPrioritiesCount.textContent = `${filledCount}/3`;
    }
    if (!dom.prioritiesSlotsEl) return;

    dom.prioritiesSlotsEl.innerHTML = state.priorities
      .map(
        (text, idx) => `
        <div class="scenario-priority-slot">
          <span class="priority-rank">0${idx + 1}</span>
          <input
            type="text"
            class="scenario-slot-input"
            data-priority-slot="${idx}"
            value="${escapeHtml(text)}"
            placeholder="${HOME_PRIORITY_PLACEHOLDERS[idx]}"
            maxlength="100"
          />
          <button
            type="button"
            class="scenario-remove-btn"
            data-clear-priority="${idx}"
            title="Xóa ưu tiên ${idx + 1}"
            aria-label="Xóa ưu tiên ${idx + 1}"
            ${text.trim() ? "" : "hidden"}
          >×</button>
        </div>
      `
      )
      .join("");
  }

  function renderTodosSlide() {
    if (dom.selectedTodosCount) {
      dom.selectedTodosCount.textContent = `${state.todos.length} việc`;
    }
    if (!dom.todosListEl) return;

    if (state.todos.length === 0) {
      dom.todosListEl.innerHTML = `<li class="scenario-empty-note">Chưa có công việc nào. Chọn từ cột bên trái hoặc nhập mới ở trên!</li>`;
      return;
    }

    dom.todosListEl.innerHTML = state.todos
      .map(
        (todo, idx) => `
        <li class="scenario-todo-row">
          <span class="scenario-todo-index">${pad2(idx + 1)}</span>
          <input
            type="text"
            class="scenario-todo-input"
            data-edit-todo="${escapeHtml(todo.id)}"
            value="${escapeHtml(todo.text)}"
            maxlength="120"
            aria-label="Nội dung công việc ${idx + 1}"
          />
          <button
            type="button"
            class="scenario-remove-btn"
            data-remove-todo="${escapeHtml(todo.id)}"
            title="Xóa công việc"
            aria-label="Xóa công việc"
          >×</button>
        </li>
      `
      )
      .join("");
  }

  function renderAll() {
    renderHeader();
    renderSlidePosition();
    renderLeftPanel();
    renderPrioritiesSlide();
    renderTodosSlide();
  }

  // --- Slide & Picking Actions ---
  function goToSlide(nextIndex) {
    const clamped = Math.max(0, Math.min(SLIDE_COUNT - 1, nextIndex));
    if (clamped === state.activeSlide) return;
    state.activeSlide = clamped;
    renderSlidePosition();
    renderLeftPanel();
  }

  function togglePickIntoPriorities(text) {
    const key = normalizeTitleKey(text);
    const existingIdx = state.priorities.findIndex((item) => normalizeTitleKey(item) === key);
    if (existingIdx !== -1) {
      state.priorities[existingIdx] = "";
      renderPrioritiesSlide();
      renderLeftPanel();
      return;
    }

    const emptyIdx = state.priorities.findIndex((item) => !item.trim());
    if (emptyIdx === -1) {
      showToast("Top 3 Priorities đã đủ 3 mục — hãy xóa bớt 1 mục để chọn thêm", TIMING_MS.TOAST_LONG);
      return;
    }

    state.priorities[emptyIdx] = text.trim();
    renderPrioritiesSlide();
    renderLeftPanel();
  }

  function togglePickIntoTodos(text) {
    const key = normalizeTitleKey(text);
    const existingIdx = state.todos.findIndex((item) => normalizeTitleKey(item.text) === key);
    if (existingIdx !== -1) {
      state.todos.splice(existingIdx, 1);
      renderTodosSlide();
      renderLeftPanel();
      return;
    }

    state.todos.push({ id: generateTempId("sc-todo"), text: text.trim() });
    renderTodosSlide();
    renderLeftPanel();
  }

  function handleLeftTaskPick(text) {
    const trimmed = String(text || "").trim();
    if (!trimmed) return;

    if (state.activeSlide === 1) {
      togglePickIntoPriorities(trimmed);
    } else if (state.activeSlide === 2) {
      togglePickIntoTodos(trimmed);
    } else {
      showToast("Chuyển sang Slide 2 hoặc Slide 3 để chọn task vào hôm nay", TIMING_MS.TOAST_SHORT);
    }
  }

  // --- Database Persistence on "Hoàn thành" ---
  async function ensureTodayDailyId() {
    const existing = await api.fetchDailyByDate(state.currentUserId, todayKey);
    if (existing) {
      return { dailyId: existing.daily_id, isNewlyCreated: false };
    }

    const created = await api.createDaily(state.currentUserId, todayKey);
    const defaultRows = await api.fetchDefaultSchedules();
    const schedulePayloads = buildDefaultSchedulePayloads(created.daily_id, todayKey, defaultRows);
    if (schedulePayloads.length > 0) {
      await api.insertSchedulesBatch(schedulePayloads);
    }

    return { dailyId: created.daily_id, isNewlyCreated: true };
  }

  async function saveFocusNote(dailyId, isNewlyCreated) {
    const title = state.focusNote.title.trim();
    const content = state.focusNote.content.trim();
    if (!title && !content) return;

    if (!isNewlyCreated) {
      const contents = await api.fetchDailyContents(dailyId);
      const existingFocus = contents.noteRows.find(
        (row) => String(row.tag || "").trim().toUpperCase() === FOCUS_NOTE_TAG
      );
      if (existingFocus) {
        await api.updateNote(existingFocus.note_id, {
          tag: FOCUS_NOTE_TAG,
          title: title || null,
          content: content || null,
        });
        return;
      }
    }

    await api.insertNotesBatch([
      {
        daily_id: dailyId,
        monthly_id: null,
        tag: FOCUS_NOTE_TAG,
        title: title || null,
        content: content || null,
      },
    ]);
  }

  async function handleCompleteScenario() {
    if (state.isSubmitting) return;
    if (state.currentUserId == null) {
      showToast("Chưa kết nối được tài khoản Supabase", TIMING_MS.TOAST_LONG);
      return;
    }

    state.isSubmitting = true;
    if (dom.completeBtn) dom.completeBtn.disabled = true;
    if (dom.completeBtnLabel) dom.completeBtnLabel.textContent = "Đang lưu...";

    try {
      const { dailyId, isNewlyCreated } = await ensureTodayDailyId();
      await saveFocusNote(dailyId, isNewlyCreated);

      const todoPayloads = buildScenarioTodoPayloads(dailyId, state.priorities, state.todos);
      if (todoPayloads.length > 0) {
        await api.insertTodosBatch(todoPayloads);
      }

      showToast("Đã tạo dữ liệu ngày hôm nay! Đang chuyển về Trang chủ...", TIMING_MS.TOAST_SHORT);
      window.location.href = "index.html";
    } catch (_) {
      showToast("Không thể lưu dữ liệu lên Supabase, vui lòng thử lại!", TIMING_MS.TOAST_LONG);
      state.isSubmitting = false;
      if (dom.completeBtn) dom.completeBtn.disabled = false;
      if (dom.completeBtnLabel) dom.completeBtnLabel.textContent = "Hoàn thành";
    }
  }

  // --- Event Bindings ---
  function bindNavigationEvents() {
    dom.slidePrevBtn?.addEventListener("click", () => goToSlide(state.activeSlide - 1));
    dom.slideNextBtn?.addEventListener("click", () => goToSlide(state.activeSlide + 1));

    dom.slideDots.forEach((dot) => {
      dot.addEventListener("click", () => goToSlide(Number(dot.dataset.slideTarget)));
    });

    qsa("[data-slide-prev]").forEach((btn) => {
      btn.addEventListener("click", () => goToSlide(state.activeSlide - 1));
    });

    qsa("[data-slide-next]").forEach((btn) => {
      btn.addEventListener("click", () => goToSlide(state.activeSlide + 1));
    });
  }

  function bindLeftPanelEvents() {
    dom.leftPanel?.addEventListener("click", (e) => {
      const box = e.target.closest("[data-pick-text]");
      if (!box) return;
      handleLeftTaskPick(box.dataset.pickText);
    });
  }

  function bindRightSlideEvents() {
    dom.focusTitleInput?.addEventListener("input", () => {
      state.focusNote.title = dom.focusTitleInput.value;
    });

    dom.focusContentInput?.addEventListener("input", () => {
      state.focusNote.content = dom.focusContentInput.value;
    });

    dom.prioritiesSlotsEl?.addEventListener("input", (e) => {
      const input = e.target.closest("[data-priority-slot]");
      if (!input) return;
      const idx = Number(input.dataset.prioritySlot);
      state.priorities[idx] = input.value;
      const clearBtn = dom.prioritiesSlotsEl.querySelector(`[data-clear-priority="${idx}"]`);
      if (clearBtn) clearBtn.hidden = !input.value.trim();
      const filledCount = state.priorities.filter((text) => text.trim()).length;
      if (dom.selectedPrioritiesCount) dom.selectedPrioritiesCount.textContent = `${filledCount}/3`;
      renderLeftPanel();
    });

    dom.prioritiesSlotsEl?.addEventListener("click", (e) => {
      const clearBtn = e.target.closest("[data-clear-priority]");
      if (!clearBtn) return;
      const idx = Number(clearBtn.dataset.clearPriority);
      state.priorities[idx] = "";
      renderPrioritiesSlide();
      renderLeftPanel();
    });

    dom.addTodoForm?.addEventListener("submit", (e) => {
      e.preventDefault();
      const text = (dom.newTodoInput?.value || "").trim();
      if (!text) return;
      state.todos.push({ id: generateTempId("sc-todo"), text });
      dom.newTodoInput.value = "";
      renderTodosSlide();
      renderLeftPanel();
    });

    dom.todosListEl?.addEventListener("input", (e) => {
      const input = e.target.closest("[data-edit-todo]");
      if (!input) return;
      const target = state.todos.find((item) => item.id === input.dataset.editTodo);
      if (!target) return;
      target.text = input.value;
      renderLeftPanel();
    });

    dom.todosListEl?.addEventListener("click", (e) => {
      const delBtn = e.target.closest("[data-remove-todo]");
      if (!delBtn) return;
      state.todos = state.todos.filter((item) => item.id !== delBtn.dataset.removeTodo);
      renderTodosSlide();
      renderLeftPanel();
    });

    dom.completeBtn?.addEventListener("click", handleCompleteScenario);
  }

  // --- Bootstrap ---
  async function loadInitialSourceData() {
    renderAll();

    try {
      state.currentUserId = await api.resolveCurrentUserId(urlParams.get("user_id"));
      const monthlyRow = await api.fetchMonthlyByPeriod(
        state.currentUserId,
        MONTHLY_TYPES.CHECKLIST,
        todayParts.year,
        todayParts.month
      );

      if (monthlyRow) {
        const { todoRows, noteRows } = await api.fetchChecklistContents(monthlyRow.monthly_id);
        state.source = mapChecklistRowsToSource(todoRows, noteRows);
      } else {
        state.source = loadLocalChecklistSource(todayParts.year, todayParts.month);
      }
    } catch (_) {
      state.source = loadLocalChecklistSource(todayParts.year, todayParts.month);
      showToast("Đang hiển thị dữ liệu Checklist cục bộ", TIMING_MS.TOAST_SHORT);
    }

    renderLeftPanel();
  }

  bindNavigationEvents();
  bindLeftPanelEvents();
  bindRightSlideEvents();
  loadInitialSourceData();
}
