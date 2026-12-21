/* =========================================================
   Life Audit — Personal Notes Component (notes.html)
   Long-term health, lifestyle, food, shopping & travel notes
   with Pin-to-top and 2 API-backed tabs: "Chú ý" & "Đã nhớ"
   ========================================================= */

import {
  PERSONAL_NOTE_CATEGORIES,
  TIMING_MS,
} from "../config/constants.js";
import * as api from "../services/api.js";
import {
  byId,
  escapeHtml,
  formatDateVN,
  qsa,
  showToast,
  toLocalDateKeyFromTimestamp,
} from "../utils/helpers.js";
import { bindModals, closeModal, openModal } from "./modal.js";

const NOTE_TABS = Object.freeze({
  ATTENTION: "attention",
  REMEMBERED: "remembered",
});

const ALL_CATEGORY = "all";

const PIN_ICON_SVG = `
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M16 3H8v2h1v5l-2 2v2h4v6l1 1 1-1v-6h4v-2l-2-2V5h1V3z" />
  </svg>
`;

const LINK_ICON_SVG = `
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
  </svg>
`;

const INFO_ICON_SVG = `
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <line x1="12" y1="16" x2="12" y2="12" />
    <line x1="12" y1="8" x2="12.01" y2="8" />
  </svg>
`;

// ---------------------------------------------------------
// Pure Data Mappers & Formatters
// ---------------------------------------------------------
function getCategoryClass(category) {
  const found = PERSONAL_NOTE_CATEGORIES.find((c) => c.value === category);
  return found ? found.cls : "pnote-cat-other";
}

function isHttpUrl(value) {
  return /^https?:\/\/\S+$/i.test(String(value || "").trim());
}

function parseTagsInput(raw) {
  const seen = new Set();
  return String(raw || "")
    .split(",")
    .map((item) => item.replace(/^#+/, "").trim())
    .filter((tag) => {
      if (!tag) return false;
      const key = tag.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 12);
}

function mapDbPersonalNote(row) {
  return {
    id: Number(row.id),
    userId: Number(row.user_id),
    title: row.title || "",
    category: row.category || "Khác",
    body: row.body || "",
    link: row.link ? String(row.link).trim() : "",
    tags: Array.isArray(row.tags) ? row.tags.filter(Boolean) : [],
    pinned: Boolean(row.pinned),
    isRemembered: Boolean(row.is_remembered),
    createdAt: row.created_at || "",
  };
}

function sortPersonalNotes(notes) {
  return [...notes].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    if (timeA !== timeB) return timeB - timeA;
    return b.id - a.id;
  });
}

function formatNoteDate(createdAt) {
  if (!createdAt) return "";
  return formatDateVN(toLocalDateKeyFromTimestamp(createdAt));
}

function matchesNoteFilters(note, categoryFilter, query) {
  if (categoryFilter !== ALL_CATEGORY && note.category !== categoryFilter) {
    return false;
  }
  const needle = String(query || "").trim().toLowerCase().replace(/^#+/, "");
  if (!needle) return true;

  const haystack = [
    note.title,
    note.body,
    note.category,
    note.link,
    ...(note.tags || []),
  ]
    .join(" ")
    .toLowerCase();

  return haystack.includes(needle);
}

function buildExtraInfoHtml(link) {
  if (!link) return "";
  if (isHttpUrl(link)) {
    const label = link.replace(/^https?:\/\//i, "").replace(/\/$/, "");
    return `
      <a href="${escapeHtml(link)}" class="pnote-extra-chip" target="_blank" rel="noopener noreferrer"
        data-stop-card="true" title="${escapeHtml(link)}">
        ${LINK_ICON_SVG}
        <span>${escapeHtml(label)}</span>
      </a>
    `;
  }
  return `
    <span class="pnote-extra-chip" title="${escapeHtml(link)}">
      ${INFO_ICON_SVG}
      <span>${escapeHtml(link)}</span>
    </span>
  `;
}

// ---------------------------------------------------------
// DOM Cache
// ---------------------------------------------------------
function collectNotesDom() {
  return {
    countBadge: byId("pnotesCountBadge"),
    addBtn: byId("addPersonalNoteBtn"),
    tabBtns: qsa("#pnotesTabsBar .tab-btn"),
    searchInput: byId("pnotesSearchInput"),
    clearSearchBtn: byId("pnotesClearSearchBtn"),
    categoryFiltersEl: byId("pnotesCategoryFilters"),
    loadingBanner: byId("pnotesLoadingBanner"),
    pinnedSection: byId("pnotesPinnedSection"),
    pinnedCount: byId("pnotesPinnedCount"),
    pinnedGrid: byId("pnotesPinnedGrid"),
    regularSection: byId("pnotesRegularSection"),
    regularHead: byId("pnotesRegularHead"),
    listHeading: byId("pnotesListHeading"),
    regularCount: byId("pnotesRegularCount"),
    listGrid: byId("pnotesListGrid"),
    emptyState: byId("pnotesEmptyState"),
    emptyTitle: byId("pnotesEmptyTitle"),
    emptyDesc: byId("pnotesEmptyDesc"),
    emptyAddBtn: byId("pnotesEmptyAddBtn"),
    formModal: byId("personalNoteModal"),
    formModalTitle: byId("personalNoteModalTitle"),
    form: byId("personalNoteForm"),
    titleInput: byId("pnoteTitleInput"),
    categorySelect: byId("pnoteCategorySelect"),
    bodyInput: byId("pnoteBodyInput"),
    linkInput: byId("pnoteLinkInput"),
    tagsInput: byId("pnoteTagsInput"),
    pinnedInput: byId("pnotePinnedInput"),
    submitBtn: byId("pnoteSubmitBtn"),
    detailModal: byId("personalNoteDetailModal"),
    detailCategory: byId("pnoteDetailCategory"),
    detailPinned: byId("pnoteDetailPinned"),
    detailStatus: byId("pnoteDetailStatus"),
    detailTitle: byId("personalNoteDetailTitle"),
    detailDate: byId("pnoteDetailDate"),
    detailBody: byId("pnoteDetailBody"),
    detailLinkWrap: byId("pnoteDetailLinkWrap"),
    detailLinkContent: byId("pnoteDetailLinkContent"),
    detailTags: byId("pnoteDetailTags"),
    detailPinBtn: byId("pnoteDetailPinBtn"),
    detailRememberBtn: byId("pnoteDetailRememberBtn"),
    detailEditBtn: byId("pnoteDetailEditBtn"),
    detailDeleteBtn: byId("pnoteDetailDeleteBtn"),
  };
}

// ---------------------------------------------------------
// Main Personal Notes Controller
// ---------------------------------------------------------
export function initNotesPage() {
  const dom = collectNotesDom();
  const urlParams = new URLSearchParams(window.location.search);

  const state = {
    currentUserId: null,
    activeTab: NOTE_TABS.ATTENTION,
    activeCategory: ALL_CATEGORY,
    searchQuery: "",
    notes: [],
    isLoading: false,
    isSaving: false,
    editingNoteId: null,
    viewingNoteId: null,
    pendingDeleteId: null,
    pendingDeleteTimer: null,
    tabLoadSeq: 0,
  };

  function isRememberedTab() {
    return state.activeTab === NOTE_TABS.REMEMBERED;
  }

  function findNoteById(noteId) {
    return state.notes.find((n) => n.id === Number(noteId)) || null;
  }

  function clearPendingDelete() {
    state.pendingDeleteId = null;
    clearTimeout(state.pendingDeleteTimer);
    state.pendingDeleteTimer = null;
  }

  // --- Render Functions ---
  function renderTabs() {
    dom.tabBtns.forEach((btn) => {
      const isActive = btn.dataset.noteTab === state.activeTab;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-selected", String(isActive));
    });
  }

  function renderCategoryFilters() {
    if (!dom.categoryFiltersEl) return;
    const countByCat = {};
    state.notes.forEach((note) => {
      countByCat[note.category] = (countByCat[note.category] || 0) + 1;
    });

    const chips = [
      { value: ALL_CATEGORY, label: "Tất cả", count: state.notes.length },
      ...PERSONAL_NOTE_CATEGORIES.map((cat) => ({
        value: cat.value,
        label: cat.value,
        count: countByCat[cat.value] || 0,
      })),
    ];

    dom.categoryFiltersEl.innerHTML = chips
      .map(
        (chip) => `
        <button
          type="button"
          class="pnote-filter-chip ${state.activeCategory === chip.value ? "active" : ""}"
          data-filter-cat="${escapeHtml(chip.value)}"
          aria-pressed="${state.activeCategory === chip.value}"
        >
          <span>${escapeHtml(chip.label)}</span>
          <span class="pnote-filter-chip-count">${chip.count}</span>
        </button>
      `
      )
      .join("");
  }

  function buildNoteCardHtml(note) {
    const catCls = getCategoryClass(note.category);
    const isConfirmingDelete = state.pendingDeleteId === note.id;
    const statusBtnHtml = isRememberedTab()
      ? `<button type="button" class="pnote-action-btn btn-restore" data-toggle-remember="${note.id}"
          data-stop-card="true" title="Đưa lại sang mục Chú ý">Chú ý lại</button>`
      : `<button type="button" class="pnote-action-btn btn-remember" data-toggle-remember="${note.id}"
          data-stop-card="true" title="Đánh dấu đã nhớ">Đã nhớ ✓</button>`;

    const tagsHtml =
      note.tags.length > 0
        ? `<div class="pnote-tags-row">${note.tags
            .map(
              (tag) =>
                `<button type="button" class="pnote-tag-chip" data-filter-tag="${escapeHtml(tag)}" data-stop-card="true">#${escapeHtml(tag)}</button>`
            )
            .join("")}</div>`
        : "";

    const bodyHtml = note.body
      ? `<p class="pnote-card-body">${escapeHtml(note.body)}</p>`
      : `<p class="pnote-card-body is-empty">Chưa có mô tả chi tiết.</p>`;

    return `
      <article class="pnote-card ${note.pinned ? "is-pinned" : ""}" data-open-note="${note.id}">
        <div class="pnote-card-head">
          <span class="pnote-cat-pill ${catCls}">${escapeHtml(note.category)}</span>
          <button
            type="button"
            class="pnote-pin-btn ${note.pinned ? "is-active" : ""}"
            data-toggle-pin="${note.id}"
            data-stop-card="true"
            title="${note.pinned ? "Bỏ ghim" : "Ghim lên đầu"}"
            aria-label="${note.pinned ? "Bỏ ghim ghi chú" : "Ghim ghi chú lên đầu"}"
            aria-pressed="${note.pinned}"
          >${PIN_ICON_SVG}</button>
        </div>

        <h3 class="pnote-card-title">${escapeHtml(note.title)}</h3>
        ${bodyHtml}
        ${buildExtraInfoHtml(note.link)}
        ${tagsHtml}

        <div class="pnote-card-footer">
          <span class="pnote-date">${escapeHtml(formatNoteDate(note.createdAt))}</span>
          <div class="pnote-card-actions">
            ${statusBtnHtml}
            <button type="button" class="pnote-action-btn" data-edit-note="${note.id}"
              data-stop-card="true">Sửa</button>
            <button type="button" class="pnote-action-btn btn-delete-inline ${isConfirmingDelete ? "is-confirming" : ""}"
              data-delete-note="${note.id}" data-stop-card="true">${isConfirmingDelete ? "Xác nhận?" : "Xóa"}</button>
          </div>
        </div>
      </article>
    `;
  }

  function renderEmptyState(hasActiveFilter) {
    if (!dom.emptyState) return;
    dom.emptyState.hidden = false;

    if (hasActiveFilter) {
      dom.emptyTitle.textContent = "Không tìm thấy ghi chú phù hợp";
      dom.emptyDesc.textContent = "Thử đổi từ khóa tìm kiếm hoặc chọn lại chuyên mục khác.";
      if (dom.emptyAddBtn) dom.emptyAddBtn.hidden = true;
      return;
    }

    if (isRememberedTab()) {
      dom.emptyTitle.textContent = "Chưa có ghi chú nào trong mục Đã nhớ";
      dom.emptyDesc.textContent =
        "Khi bạn đánh dấu \"Đã nhớ\" một ghi chú ở tab Chú ý, ghi chú đó sẽ được lưu trữ dài hạn tại đây.";
      if (dom.emptyAddBtn) dom.emptyAddBtn.hidden = true;
    } else {
      dom.emptyTitle.textContent = "Chưa có ghi chú cần chú ý nào";
      dom.emptyDesc.textContent =
        "Lưu lại những chú ý về sức khỏe, ăn uống, lối sống, mua sắm, đi lại để xem lại bất cứ lúc nào.";
      if (dom.emptyAddBtn) dom.emptyAddBtn.hidden = false;
    }
  }

  function renderNotesList() {
    const filtered = sortPersonalNotes(
      state.notes.filter((n) => matchesNoteFilters(n, state.activeCategory, state.searchQuery))
    );
    const pinnedNotes = filtered.filter((n) => n.pinned);
    const regularNotes = filtered.filter((n) => !n.pinned);
    const hasFilter = state.activeCategory !== ALL_CATEGORY || Boolean(state.searchQuery.trim());

    if (dom.countBadge) {
      dom.countBadge.textContent = `${filtered.length} ghi chú`;
    }
    if (dom.loadingBanner) {
      dom.loadingBanner.hidden = !state.isLoading;
    }
    if (dom.clearSearchBtn) {
      dom.clearSearchBtn.hidden = !state.searchQuery;
    }

    if (state.isLoading) {
      if (dom.pinnedSection) dom.pinnedSection.hidden = true;
      if (dom.regularSection) dom.regularSection.hidden = true;
      if (dom.emptyState) dom.emptyState.hidden = true;
      return;
    }

    if (filtered.length === 0) {
      if (dom.pinnedSection) dom.pinnedSection.hidden = true;
      if (dom.regularSection) dom.regularSection.hidden = true;
      renderEmptyState(hasFilter);
      return;
    }

    if (dom.emptyState) dom.emptyState.hidden = true;

    if (pinnedNotes.length > 0) {
      dom.pinnedSection.hidden = false;
      dom.pinnedCount.textContent = String(pinnedNotes.length);
      dom.pinnedGrid.innerHTML = pinnedNotes.map(buildNoteCardHtml).join("");
    } else {
      dom.pinnedSection.hidden = true;
      dom.pinnedGrid.innerHTML = "";
    }

    if (regularNotes.length > 0) {
      dom.regularSection.hidden = false;
      dom.listHeading.textContent =
        pinnedNotes.length > 0
          ? "Ghi chú khác"
          : isRememberedTab()
            ? "Ghi chú đã nhớ"
            : "Ghi chú đang chú ý";
      dom.regularCount.textContent = String(regularNotes.length);
      dom.listGrid.innerHTML = regularNotes.map(buildNoteCardHtml).join("");
    } else {
      dom.regularSection.hidden = true;
      dom.listGrid.innerHTML = "";
    }
  }

  function renderAll() {
    renderTabs();
    renderCategoryFilters();
    renderNotesList();
  }

  // --- API Loading Per Tab ---
  async function loadTabNotes(tabName) {
    const seq = ++state.tabLoadSeq;
    state.activeTab = tabName;
    state.isLoading = true;
    clearPendingDelete();
    renderAll();

    try {
      if (state.currentUserId == null) {
        state.currentUserId = await api.resolveCurrentUserId(urlParams.get("user_id"));
      }
      const isRemembered = tabName === NOTE_TABS.REMEMBERED;
      const rows = await api.fetchPersonalNotesByStatus(state.currentUserId, isRemembered);
      if (seq !== state.tabLoadSeq) return;
      state.notes = sortPersonalNotes(rows.map(mapDbPersonalNote));
    } catch (_) {
      if (seq !== state.tabLoadSeq) return;
      state.notes = [];
      showToast("Không thể tải ghi chú từ Supabase (kiểm tra bảng personal_notes)", TIMING_MS.TOAST_LONG);
    } finally {
      if (seq === state.tabLoadSeq) {
        state.isLoading = false;
        renderAll();
      }
    }
  }

  // --- Modals ---
  function openCreateModal() {
    state.editingNoteId = null;
    dom.formModalTitle.textContent = "Thêm ghi chú mới";
    dom.submitBtn.textContent = "Lưu ghi chú";
    dom.form.reset();
    dom.categorySelect.value =
      state.activeCategory !== ALL_CATEGORY ? state.activeCategory : PERSONAL_NOTE_CATEGORIES[0].value;
    dom.pinnedInput.checked = false;
    openModal(dom.formModal);
    setTimeout(() => dom.titleInput?.focus(), TIMING_MS.FOCUS_DELAY);
  }

  function openEditModal(note) {
    state.editingNoteId = note.id;
    dom.formModalTitle.textContent = "Chỉnh sửa ghi chú";
    dom.submitBtn.textContent = "Cập nhật";
    dom.titleInput.value = note.title;
    dom.categorySelect.value = PERSONAL_NOTE_CATEGORIES.some((c) => c.value === note.category)
      ? note.category
      : "Khác";
    dom.bodyInput.value = note.body;
    dom.linkInput.value = note.link;
    dom.tagsInput.value = note.tags.join(", ");
    dom.pinnedInput.checked = note.pinned;
    openModal(dom.formModal);
    setTimeout(() => dom.titleInput?.focus(), TIMING_MS.FOCUS_DELAY);
  }

  function openDetailModal(note) {
    state.viewingNoteId = note.id;
    dom.detailCategory.textContent = note.category;
    dom.detailCategory.className = `pnote-cat-pill ${getCategoryClass(note.category)}`;
    dom.detailPinned.hidden = !note.pinned;
    dom.detailStatus.textContent = note.isRemembered ? "Đã nhớ" : "Đang chú ý";
    dom.detailStatus.classList.toggle("is-done", note.isRemembered);
    dom.detailTitle.textContent = note.title;
    dom.detailDate.textContent = note.createdAt ? `Tạo ngày ${formatNoteDate(note.createdAt)}` : "";

    if (note.body) {
      dom.detailBody.textContent = note.body;
      dom.detailBody.classList.remove("is-empty");
    } else {
      dom.detailBody.textContent = "Chưa có nội dung chi tiết.";
      dom.detailBody.classList.add("is-empty");
    }

    if (note.link) {
      dom.detailLinkWrap.hidden = false;
      dom.detailLinkContent.innerHTML = buildExtraInfoHtml(note.link);
    } else {
      dom.detailLinkWrap.hidden = true;
      dom.detailLinkContent.innerHTML = "";
    }

    if (note.tags.length > 0) {
      dom.detailTags.hidden = false;
      dom.detailTags.innerHTML = note.tags
        .map((tag) => `<span class="pnote-tag-chip">#${escapeHtml(tag)}</span>`)
        .join("");
    } else {
      dom.detailTags.hidden = true;
      dom.detailTags.innerHTML = "";
    }

    dom.detailPinBtn.textContent = note.pinned ? "Bỏ ghim" : "Ghim lên đầu";
    dom.detailRememberBtn.textContent = note.isRemembered ? "Chú ý lại" : "Đã nhớ ✓";
    openModal(dom.detailModal);
  }

  // --- CRUD Actions ---
  async function handleFormSubmit(e) {
    e.preventDefault();
    if (state.isSaving) return;

    const title = dom.titleInput.value.trim();
    if (!title) return;
    if (state.currentUserId == null) {
      showToast("Chưa kết nối được tài khoản Supabase", TIMING_MS.TOAST_LONG);
      return;
    }

    const payload = {
      title,
      category: dom.categorySelect.value || "Khác",
      body: dom.bodyInput.value.trim(),
      link: dom.linkInput.value.trim() || null,
      tags: parseTagsInput(dom.tagsInput.value),
      pinned: Boolean(dom.pinnedInput.checked),
    };

    state.isSaving = true;
    dom.submitBtn.disabled = true;

    try {
      if (state.editingNoteId != null) {
        const updatedRow = await api.updatePersonalNote(state.editingNoteId, state.currentUserId, payload);
        if (updatedRow) {
          const mapped = mapDbPersonalNote(updatedRow);
          state.notes = sortPersonalNotes(
            state.notes.map((item) => (item.id === mapped.id ? mapped : item))
          );
        }
        showToast("Đã cập nhật ghi chú ✓");
      } else {
        const createdRow = await api.createPersonalNote({
          user_id: state.currentUserId,
          is_remembered: isRememberedTab(),
          ...payload,
        });
        if (createdRow) {
          state.notes = sortPersonalNotes([mapDbPersonalNote(createdRow), ...state.notes]);
        }
        showToast("Đã thêm ghi chú mới ✓");
      }

      closeModal(dom.formModal);
      renderAll();
    } catch (_) {
      showToast("Lưu ghi chú thất bại, vui lòng thử lại!", TIMING_MS.TOAST_LONG);
    } finally {
      state.isSaving = false;
      dom.submitBtn.disabled = false;
    }
  }

  async function handleTogglePin(noteId) {
    const note = findNoteById(noteId);
    if (!note || state.currentUserId == null) return;
    const nextPinned = !note.pinned;

    try {
      const updated = await api.updatePersonalNote(note.id, state.currentUserId, { pinned: nextPinned });
      if (updated) {
        note.pinned = Boolean(updated.pinned);
      } else {
        note.pinned = nextPinned;
      }
      state.notes = sortPersonalNotes(state.notes);
      renderAll();
      if (!dom.detailModal.hidden && state.viewingNoteId === note.id) {
        openDetailModal(note);
      }
      showToast(nextPinned ? "Đã ghim ghi chú lên đầu 📌" : "Đã bỏ ghim ghi chú");
    } catch (_) {
      showToast("Không thể cập nhật trạng thái ghim", TIMING_MS.TOAST_LONG);
    }
  }

  async function handleToggleRemember(noteId) {
    const note = findNoteById(noteId);
    if (!note || state.currentUserId == null) return;
    const nextRemembered = !note.isRemembered;

    try {
      await api.updatePersonalNote(note.id, state.currentUserId, {
        is_remembered: nextRemembered,
        ...(nextRemembered ? { pinned: false } : {}),
      });
      state.notes = state.notes.filter((item) => item.id !== note.id);
      if (!dom.detailModal.hidden && state.viewingNoteId === note.id) {
        closeModal(dom.detailModal);
      }
      renderAll();
      showToast(
        nextRemembered ? "Đã chuyển sang tab Đã nhớ ✓" : "Đã đưa ghi chú về tab Chú ý",
        TIMING_MS.TOAST_DEFAULT
      );
    } catch (_) {
      showToast("Không thể cập nhật trạng thái ghi chú", TIMING_MS.TOAST_LONG);
    }
  }

  async function executeDeleteNote(noteId) {
    if (state.currentUserId == null) return;
    try {
      await api.deletePersonalNote(noteId, state.currentUserId);
      clearPendingDelete();
      state.notes = state.notes.filter((item) => item.id !== Number(noteId));
      if (!dom.detailModal.hidden && state.viewingNoteId === Number(noteId)) {
        closeModal(dom.detailModal);
      }
      renderAll();
      showToast("Đã xóa ghi chú");
    } catch (_) {
      showToast("Xóa ghi chú thất bại!", TIMING_MS.TOAST_LONG);
    }
  }

  function handleInlineDeleteClick(noteId) {
    const id = Number(noteId);
    if (state.pendingDeleteId === id) {
      executeDeleteNote(id);
      return;
    }

    clearPendingDelete();
    state.pendingDeleteId = id;
    renderNotesList();
    state.pendingDeleteTimer = setTimeout(() => {
      clearPendingDelete();
      renderNotesList();
    }, TIMING_MS.CONFIRM_DELETE_SHORT);
  }

  // --- Event Bindings ---
  function handleGridClick(e) {
    const pinBtn = e.target.closest("[data-toggle-pin]");
    if (pinBtn) {
      handleTogglePin(Number(pinBtn.dataset.togglePin));
      return;
    }

    const rememberBtn = e.target.closest("[data-toggle-remember]");
    if (rememberBtn) {
      handleToggleRemember(Number(rememberBtn.dataset.toggleRemember));
      return;
    }

    const editBtn = e.target.closest("[data-edit-note]");
    if (editBtn) {
      const note = findNoteById(editBtn.dataset.editNote);
      if (note) openEditModal(note);
      return;
    }

    const deleteBtn = e.target.closest("[data-delete-note]");
    if (deleteBtn) {
      handleInlineDeleteClick(deleteBtn.dataset.deleteNote);
      return;
    }

    const tagBtn = e.target.closest("[data-filter-tag]");
    if (tagBtn) {
      state.searchQuery = tagBtn.dataset.filterTag || "";
      if (dom.searchInput) dom.searchInput.value = state.searchQuery;
      renderNotesList();
      return;
    }

    if (e.target.closest("[data-stop-card]")) return;

    const card = e.target.closest("[data-open-note]");
    if (card) {
      const note = findNoteById(card.dataset.openNote);
      if (note) openDetailModal(note);
    }
  }

  function bindEvents() {
    dom.addBtn?.addEventListener("click", openCreateModal);
    dom.emptyAddBtn?.addEventListener("click", openCreateModal);
    dom.form?.addEventListener("submit", handleFormSubmit);

    dom.tabBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextTab = btn.dataset.noteTab;
        if (!nextTab) return;
        loadTabNotes(nextTab);
      });
    });

    dom.searchInput?.addEventListener("input", () => {
      state.searchQuery = dom.searchInput.value;
      renderNotesList();
    });

    dom.clearSearchBtn?.addEventListener("click", () => {
      state.searchQuery = "";
      if (dom.searchInput) {
        dom.searchInput.value = "";
        dom.searchInput.focus();
      }
      renderNotesList();
    });

    dom.categoryFiltersEl?.addEventListener("click", (e) => {
      const chip = e.target.closest("[data-filter-cat]");
      if (!chip) return;
      state.activeCategory = chip.dataset.filterCat || ALL_CATEGORY;
      renderCategoryFilters();
      renderNotesList();
    });

    dom.pinnedGrid?.addEventListener("click", handleGridClick);
    dom.listGrid?.addEventListener("click", handleGridClick);

    dom.detailPinBtn?.addEventListener("click", () => {
      if (state.viewingNoteId != null) handleTogglePin(state.viewingNoteId);
    });

    dom.detailRememberBtn?.addEventListener("click", () => {
      if (state.viewingNoteId != null) handleToggleRemember(state.viewingNoteId);
    });

    dom.detailEditBtn?.addEventListener("click", () => {
      const note = findNoteById(state.viewingNoteId);
      if (!note) return;
      closeModal(dom.detailModal);
      openEditModal(note);
    });

    dom.detailDeleteBtn?.addEventListener("click", () => {
      if (state.viewingNoteId != null) executeDeleteNote(state.viewingNoteId);
    });

    bindModals({
      modals: [dom.formModal, dom.detailModal],
    });
  }

  bindEvents();
  loadTabNotes(NOTE_TABS.ATTENTION);
}
