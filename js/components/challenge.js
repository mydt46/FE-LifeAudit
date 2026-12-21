/* =========================================================
   Life Audit — 30-Day Challenge Component (challenge.html)
   Views:
   1. List Grid (Image 1 style: category icon, count/total, striped bar)
   2. 30-Day Poster Detail (Image 2 style: botanical 6x5 pastel grid)
   3. Create / Edit Challenge (title + description + 30 day boxes)
   ========================================================= */

import {
  CHALLENGE_CATEGORIES,
  CHALLENGE_DAYS_COUNT,
  SVG_ICONS,
  TIMING_MS,
} from "../config/constants.js";
import * as api from "../services/api.js";
import {
  byId,
  escapeHtml,
  pad2,
  showToast,
} from "../utils/helpers.js";

const VIEWS = Object.freeze({
  LIST: "list",
  DETAIL: "detail",
  CREATE: "create",
});

const PIN_ICON_SM = `
  <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M16 3H8v2h1v5l-2 2v2h4v6l1 1 1-1v-6h4v-2l-2-2V5h1V3z" />
  </svg>
`;

const CATEGORY_ICONS = Object.freeze({
  "Lối sống": `<svg width="28" height="28" viewBox="0 0 32 32" fill="none">
    <path d="M16 25V13" stroke="#4F7D55" stroke-width="2" stroke-linecap="round"/>
    <path d="M16 17C10.5 16.5 9 11 13.5 9.5C15.5 11.5 16 14.5 16 17Z" fill="#7FB584"/>
    <path d="M16 15.5C21.5 15 23 9.5 18.5 8C16.5 10 16 13 16 15.5Z" fill="#599660"/>
    <rect x="10.5" y="22" width="11" height="6" rx="2.2" fill="#DC9871"/>
  </svg>`,
  "Sức khỏe": `<svg width="28" height="28" viewBox="0 0 32 32" fill="none">
    <rect x="6" y="10" width="20" height="15" rx="3.5" fill="#4EA383"/>
    <rect x="12" y="7" width="8" height="4" rx="1.5" stroke="#3B8267" stroke-width="1.8" fill="#E6F5EE"/>
    <path d="M16 14V21M12.5 17.5H19.5" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"/>
  </svg>`,
  "Ăn uống": `<svg width="28" height="28" viewBox="0 0 32 32" fill="none">
    <path d="M7 16H25C24.5 21.5 20.8 25 16 25C11.2 25 7.5 21.5 7 16Z" fill="#D58644"/>
    <path d="M9.5 16C10.5 13 13 11.5 16 11.5C19 11.5 21.5 13 22.5 16" fill="#F5DFAD"/>
    <line x1="18" y1="8" x2="25" y2="12" stroke="#8C5934" stroke-width="1.8" stroke-linecap="round"/>
    <line x1="20" y1="7" x2="26" y2="10.5" stroke="#A66D42" stroke-width="1.6" stroke-linecap="round"/>
  </svg>`,
  "Học tập": `<svg width="28" height="28" viewBox="0 0 32 32" fill="none">
    <path d="M16 8L27 13L16 18L5 13L16 8Z" fill="#635BA8"/>
    <path d="M10 15.5V21C10 22.8 12.7 24.5 16 24.5C19.3 24.5 22 22.8 22 21V15.5" fill="#8B83CE"/>
    <line x1="25" y1="14" x2="25" y2="21" stroke="#E5B24C" stroke-width="2" stroke-linecap="round"/>
  </svg>`,
  "Công việc": `<svg width="28" height="28" viewBox="0 0 32 32" fill="none">
    <rect x="6" y="11" width="20" height="14" rx="3" fill="#C9593B"/>
    <path d="M12 11V8.8C12 8 12.6 7.5 13.4 7.5H18.6C19.4 7.5 20 8 20 8.8V11" stroke="#99422B" stroke-width="1.8"/>
    <rect x="14" y="16" width="4" height="3" rx="1" fill="#F6D07C"/>
  </svg>`,
  "Tài chính": `<svg width="28" height="28" viewBox="0 0 32 32" fill="none">
    <rect x="6" y="9" width="16" height="11" rx="2.5" fill="#77B98A"/>
    <rect x="11" y="13" width="15" height="10" rx="2.5" fill="#7D73C2"/>
    <circle cx="14" cy="14.5" r="2.2" fill="#E3F5E8"/>
    <rect x="14" y="19" width="5" height="1.8" rx="0.9" fill="#E9E5FA"/>
  </svg>`,
  "Khác": `<svg width="28" height="28" viewBox="0 0 32 32" fill="none">
    <circle cx="16" cy="16" r="10" fill="#A6CEE3"/>
    <path d="M16 9L18 14L23 16L18 18L16 23L14 18L9 16L14 14L16 9Z" fill="#FFFDF4"/>
  </svg>`,
});

const POSTER_DAY_ICONS = Object.freeze([
  `<svg width="36" height="36" viewBox="0 0 36 36" fill="none">
    <path d="M18 30V16" stroke="#6B8E67" stroke-width="2" stroke-linecap="round"/>
    <circle cx="18" cy="12" r="4.2" fill="#ED9C8B"/>
    <circle cx="13" cy="15" r="3.4" fill="#F2B8A6"/>
    <circle cx="23" cy="15" r="3.4" fill="#F4C77E"/>
    <circle cx="18" cy="12" r="1.5" fill="#FFF7DF"/>
  </svg>`,
  `<svg width="36" height="36" viewBox="0 0 36 36" fill="none">
    <path d="M11 13H25L23.5 29H12.5L11 13Z" fill="#EFE4D2" stroke="#7A6552" stroke-width="1.5"/>
    <rect x="9.5" y="10" width="17" height="3.5" rx="1.5" fill="#789989" stroke="#536E61" stroke-width="1.3"/>
    <rect x="11.5" y="18" width="13" height="5" fill="#D5B08B"/>
  </svg>`,
  `<svg width="36" height="36" viewBox="0 0 36 36" fill="none">
    <circle cx="18" cy="18" r="7" fill="#F6D27E" stroke="#C9963B" stroke-width="1.5"/>
    <path d="M18 5V8M18 28V31M5 18H8M28 18H31M9 9L11.2 11.2M24.8 24.8L27 27M27 9L24.8 11.2M11.2 24.8L9 27"
      stroke="#E2AA49" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`,
  `<svg width="36" height="36" viewBox="0 0 36 36" fill="none">
    <path d="M18 7C11.5 7 7 11.8 7 18C7 24.2 11.8 28.5 18 28.5C21 28.5 22.5 26.8 22.5 25C22.5 23.6 21.5 22.6 22.4 21.4C23.2 20.4 25 20.6 26.6 19.6C28.5 18.4 29 15.8 28.2 13.5C26.9 9.5 22.8 7 18 7Z"
      fill="#E5B98E" stroke="#8C6341" stroke-width="1.5"/>
    <circle cx="13" cy="14" r="2.1" fill="#E37B7B"/>
    <circle cx="18.5" cy="12" r="2.1" fill="#F2C864"/>
    <circle cx="23.5" cy="15" r="2.1" fill="#7DA8D6"/>
    <circle cx="13.5" cy="20.5" r="2.1" fill="#82B383"/>
  </svg>`,
  `<svg width="36" height="36" viewBox="0 0 36 36" fill="none">
    <rect x="9" y="8" width="18" height="21" rx="3" fill="#C97D63" stroke="#7A4C3E" stroke-width="1.5"/>
    <path d="M18 19.5C18 19.5 14 17 14 14.5C14 13.2 15 12.3 16.2 12.3C17 12.3 17.6 12.7 18 13.4C18.4 12.7 19 12.3 19.8 12.3C21 12.3 22 13.2 22 14.5C22 17 18 19.5 18 19.5Z"
      fill="#FFF7EF"/>
    <line x1="13" y1="23.5" x2="23" y2="23.5" stroke="#F5DFD3" stroke-width="1.6" stroke-linecap="round"/>
  </svg>`,
  `<svg width="36" height="36" viewBox="0 0 36 36" fill="none">
    <path d="M14 23V11L25 9V20" stroke="#7D88B8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="11.8" cy="23.5" r="3" fill="#AEB8E0" stroke="#6E79A8" stroke-width="1.4"/>
    <circle cx="22.8" cy="20.5" r="3" fill="#AEB8E0" stroke="#6E79A8" stroke-width="1.4"/>
  </svg>`,
  `<svg width="36" height="36" viewBox="0 0 36 36" fill="none">
    <rect x="8" y="13" width="20" height="14" rx="3.5" fill="#9BB0B8" stroke="#536870" stroke-width="1.5"/>
    <rect x="13" y="10" width="10" height="3.5" rx="1.5" fill="#7D949E" stroke="#536870" stroke-width="1.4"/>
    <circle cx="18" cy="20" r="4.2" fill="#EAF2F5" stroke="#536870" stroke-width="1.5"/>
  </svg>`,
  `<svg width="36" height="36" viewBox="0 0 36 36" fill="none">
    <path d="M7 13C7 11.8 8 11 9.2 11.1C12.5 11.4 15.8 12.4 18 14.2C20.2 12.4 23.5 11.4 26.8 11.1C28 11 29 11.8 29 13V24.5C29 25.5 28.1 26.2 27.1 26.3C23.8 26.6 20.5 27.5 18 29C15.5 27.5 12.2 26.6 8.9 26.3C7.9 26.2 7 25.5 7 24.5V13Z"
      fill="#FFF9ED" stroke="#9D7D56" stroke-width="1.5"/>
    <line x1="18" y1="14.2" x2="18" y2="28.5" stroke="#C0A27A" stroke-width="1.4"/>
  </svg>`,
  `<svg width="36" height="36" viewBox="0 0 36 36" fill="none">
    <circle cx="18" cy="18" r="9.5" fill="#E3B383" stroke="#8C623B" stroke-width="1.5"/>
    <circle cx="14.5" cy="15" r="1.4" fill="#6E4728"/>
    <circle cx="21" cy="14" r="1.5" fill="#6E4728"/>
    <circle cx="19" cy="20.5" r="1.6" fill="#6E4728"/>
    <circle cx="13.5" cy="21" r="1.2" fill="#6E4728"/>
  </svg>`,
  `<svg width="36" height="36" viewBox="0 0 36 36" fill="none">
    <rect x="8" y="13" width="20" height="14" rx="3" fill="#F3D8D0" stroke="#9C6A5E" stroke-width="1.5"/>
    <path d="M8.5 14L18 21L27.5 14" stroke="#9C6A5E" stroke-width="1.5" stroke-linejoin="round"/>
    <circle cx="18" cy="19" r="2.2" fill="#E07C72"/>
  </svg>`,
  `<svg width="36" height="36" viewBox="0 0 36 36" fill="none">
    <rect x="12" y="15" width="12" height="13" rx="2.5" fill="#DCE9F0" stroke="#648394" stroke-width="1.5"/>
    <path d="M18 8C16 10.5 16 13 18 14C20 13 20 10.5 18 8Z" fill="#F2B84B"/>
  </svg>`,
  `<svg width="36" height="36" viewBox="0 0 36 36" fill="none">
    <path d="M18 28V16" stroke="#5E8560" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M18 20C12.5 19.5 11.5 14.5 15.5 13C17.2 15 18 17.5 18 20Z" fill="#92B58F"/>
    <path d="M18 18C23.5 17.5 24.5 12.5 20.5 11C18.8 13 18 15.5 18 18Z" fill="#779E74"/>
    <rect x="13" y="24" width="10" height="6" rx="2" fill="#D99870"/>
  </svg>`,
]);

const DECOR_CELL_SVGS = Object.freeze([
  `<svg width="24" height="24" viewBox="0 0 24 24" fill="#EBB866">
    <path d="M12 2L14.2 9.8L22 12L14.2 14.2L12 22L9.8 14.2L2 12L9.8 9.8L12 2Z" />
  </svg>`,
  `<svg width="34" height="34" viewBox="0 0 36 36" fill="none">
    <path d="M12 28C16 22 20 15 24 8" stroke="#6D8D6A" stroke-width="1.8" stroke-linecap="round"/>
    <ellipse cx="14" cy="18" rx="4.5" ry="2.2" transform="rotate(-35 14 18)" fill="#A9C4A4"/>
    <ellipse cx="21" cy="21" rx="4.5" ry="2.2" transform="rotate(20 21 21)" fill="#93B28E"/>
    <ellipse cx="22" cy="12" rx="4" ry="2" transform="rotate(-15 22 12)" fill="#B4CCA9"/>
  </svg>`,
  `<svg width="28" height="28" viewBox="0 0 28 28" fill="none">
    <path d="M14 23C14 23 5 17.2 5 11.5C5 8.5 7.4 6.3 10.2 6.3C11.9 6.3 13.3 7.2 14 8.6C14.7 7.2 16.1 6.3 17.8 6.3C20.6 6.3 23 8.5 23 11.5C23 17.2 14 23 14 23Z"
      fill="#F3ABA5" stroke="#8C5953" stroke-width="1.4"/>
  </svg>`,
]);

// ---------------------------------------------------------
// Pure Data Mappers & Calculators
// ---------------------------------------------------------
function mapDbChallenge(row) {
  const total = Math.max(0, Number(row.total) || 0);
  const count = Math.max(0, Number(row.count) || 0);
  const isDone = Boolean(row.is_done) || (total > 0 && count >= total);
  return {
    challengeId: Number(row.challenge_id),
    userId: Number(row.user_id),
    category: row.category || "Khác",
    title: row.title || "",
    content: row.content || "",
    pinned: Boolean(row.pinned),
    isDone,
    count,
    total,
    createdAt: row.created_at || "",
  };
}

function mapDbChallengeItem(row, fallbackIndex) {
  return {
    id: Number(row.id),
    challengeId: Number(row.challenge_id),
    dayNumber: Number(row.day_number) || fallbackIndex + 1,
    title: row.title || "",
    imageLink: row.image_link ? String(row.image_link).trim() : "",
    isDone: Boolean(row.is_done),
  };
}

function sortChallenges(list) {
  return [...list].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    if (tA !== tB) return tB - tA;
    return b.challengeId - a.challengeId;
  });
}

function getCategoryIcon(category) {
  return CATEGORY_ICONS[category] || CATEGORY_ICONS["Khác"];
}

function buildDayEditorGridHtml(values = []) {
  return Array.from({ length: CHALLENGE_DAYS_COUNT }, (_, idx) => {
    const dayNum = idx + 1;
    const value = values[idx] || "";
    const filledCls = value.trim() ? "is-filled" : "";
    return `
      <div class="challenge-day-input-box ${filledCls}" data-day-box="${dayNum}">
        <label class="challenge-day-input-label" for="challengeDayInput_${dayNum}">
          <span class="challenge-day-input-num">Ngày ${pad2(dayNum)}</span>
        </label>
        <textarea
          id="challengeDayInput_${dayNum}"
          class="challenge-day-textarea"
          data-day-input="${dayNum}"
          rows="2"
          maxlength="120"
          placeholder="Thử thách ngày ${dayNum}..."
        >${escapeHtml(value)}</textarea>
      </div>
    `;
  }).join("");
}

// ---------------------------------------------------------
// DOM Cache
// ---------------------------------------------------------
function collectChallengeDom() {
  return {
    listView: byId("challengeListView"),
    detailView: byId("challengeDetailView"),
    createView: byId("challengeCreateView"),
    totalBadge: byId("challengeTotalBadge"),
    progressSummary: byId("challengeProgressSummary"),
    openCreateBtn: byId("openCreateChallengeBtn"),
    emptyCreateBtn: byId("emptyCreateChallengeBtn"),
    loadingBanner: byId("challengeLoadingBanner"),
    cardsGrid: byId("challengeCardsGrid"),
    emptyState: byId("challengeEmptyState"),
    backFromDetailBtn: byId("backToListFromDetailBtn"),
    detailProgressPill: byId("detailProgressPill"),
    detailPinBtn: byId("detailPinChallengeBtn"),
    detailEditBtn: byId("detailEditChallengeBtn"),
    detailDeleteBtn: byId("detailDeleteChallengeBtn"),
    detailPosterCategory: byId("detailPosterCategory"),
    detailPosterTitle: byId("detailPosterTitle"),
    detailPosterSubtitle: byId("detailPosterSubtitle"),
    detailPosterGrid: byId("detailPosterGrid"),
    backFromCreateBtn: byId("backToListFromCreateBtn"),
    cancelCreateBtn: byId("cancelCreateChallengeBtn"),
    createFilledBadge: byId("createFilledCountBadge"),
    createViewTitle: byId("createViewTitle"),
    challengeForm: byId("challengeForm"),
    titleInput: byId("challengeTitleInput"),
    categorySelect: byId("challengeCategorySelect"),
    contentInput: byId("challengeContentInput"),
    daysEditorGrid: byId("challengeDaysEditorGrid"),
    submitBtn: byId("submitChallengeBtn"),
  };
}

// ---------------------------------------------------------
// Main Challenge Controller
// ---------------------------------------------------------
export function initChallengePage() {
  const dom = collectChallengeDom();
  const urlParams = new URLSearchParams(window.location.search);

  const state = {
    currentUserId: null,
    activeView: VIEWS.LIST,
    challenges: [],
    activeChallenge: null,
    activeItems: [],
    editingChallengeId: null,
    isLoadingList: false,
    isLoadingDetail: false,
    isSubmitting: false,
    confirmDeletePending: false,
    confirmDeleteTimer: null,
  };

  function clearDeleteConfirm() {
    state.confirmDeletePending = false;
    clearTimeout(state.confirmDeleteTimer);
    state.confirmDeleteTimer = null;
    if (dom.detailDeleteBtn) dom.detailDeleteBtn.textContent = "Xóa";
  }

  // --- View Switcher ---
  function switchView(viewName) {
    state.activeView = viewName;
    clearDeleteConfirm();
    if (dom.listView) dom.listView.hidden = viewName !== VIEWS.LIST;
    if (dom.detailView) dom.detailView.hidden = viewName !== VIEWS.DETAIL;
    if (dom.createView) dom.createView.hidden = viewName !== VIEWS.CREATE;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // --- Render View 1: Challenge List (Image 1) ---
  function buildChallengeCardHtml(challenge) {
    const pct =
      challenge.total > 0
        ? Math.min(100, Math.round((challenge.count / challenge.total) * 100))
        : challenge.isDone
          ? 100
          : 0;

    const statusHtml = challenge.isDone
      ? `<span class="challenge-done-badge">
          <span class="challenge-done-check">${SVG_ICONS.CHECK_WHITE_SM}</span>
          <span>Đã xong</span>
        </span>`
      : `<span class="challenge-card-meta">${challenge.count} / ${challenge.total} ngày</span>`;

    const pinHtml = challenge.pinned
      ? `<span class="challenge-card-pin-dot" title="Đang ghim">${PIN_ICON_SM}</span>`
      : "";

    return `
      <button type="button" class="challenge-card ${challenge.pinned ? "is-pinned" : ""}"
        data-open-challenge="${challenge.challengeId}">
        ${pinHtml}
        <div class="challenge-card-top">
          <span class="challenge-card-icon" aria-hidden="true">${getCategoryIcon(challenge.category)}</span>
          <div class="challenge-card-info">
            <strong class="challenge-card-title" title="${escapeHtml(challenge.title)}">${escapeHtml(challenge.title)}</strong>
            ${statusHtml}
          </div>
        </div>
        <div class="challenge-progress-track" aria-hidden="true">
          <div class="challenge-progress-fill ${challenge.isDone ? "is-complete" : ""}" style="width: ${pct}%"></div>
        </div>
      </button>
    `;
  }

  function renderListView() {
    const totalCount = state.challenges.length;
    const sumDoneDays = state.challenges.reduce((acc, c) => acc + c.count, 0);
    const sumTotalDays = state.challenges.reduce((acc, c) => acc + c.total, 0);

    if (dom.totalBadge) dom.totalBadge.textContent = `${totalCount} thử thách`;
    if (dom.progressSummary) {
      dom.progressSummary.textContent = `Đã hoàn thành ${sumDoneDays} trên ${sumTotalDays} ngày`;
    }
    if (dom.loadingBanner) dom.loadingBanner.hidden = !state.isLoadingList;

    if (state.isLoadingList) {
      if (dom.cardsGrid) dom.cardsGrid.innerHTML = "";
      if (dom.emptyState) dom.emptyState.hidden = true;
      return;
    }

    if (totalCount === 0) {
      if (dom.cardsGrid) dom.cardsGrid.innerHTML = "";
      if (dom.emptyState) dom.emptyState.hidden = false;
      return;
    }

    if (dom.emptyState) dom.emptyState.hidden = true;
    if (dom.cardsGrid) {
      dom.cardsGrid.innerHTML = sortChallenges(state.challenges)
        .map(buildChallengeCardHtml)
        .join("");
    }
  }

  // --- Render View 2: 30-Day Poster Detail (Image 2) ---
  function buildPosterCellHtml(item, idx) {
    const tintIdx = idx % 6;
    const illusHtml = item.imageLink
      ? `<img src="${escapeHtml(item.imageLink)}" alt="" loading="lazy" />`
      : POSTER_DAY_ICONS[idx % POSTER_DAY_ICONS.length];

    return `
      <button
        type="button"
        class="poster-day-cell tint-${tintIdx} ${item.isDone ? "is-done" : ""}"
        data-toggle-item="${item.id}"
        aria-pressed="${item.isDone}"
        title="Ngày ${item.dayNumber}: ${escapeHtml(item.title)}"
      >
        <div class="poster-day-top">
          <span class="poster-day-num">${item.dayNumber}</span>
          <span class="poster-day-check" aria-hidden="true">${SVG_ICONS.CHECK_WHITE_SM}</span>
        </div>
        <span class="poster-day-illus" aria-hidden="true">${illusHtml}</span>
        <span class="poster-day-title">${escapeHtml(item.title)}</span>
      </button>
    `;
  }

  function renderDetailView() {
    const challenge = state.activeChallenge;
    if (!challenge) return;

    const doneCount = state.activeItems.filter((item) => item.isDone).length;
    const totalCount = state.activeItems.length || challenge.total;

    if (dom.detailProgressPill) {
      dom.detailProgressPill.textContent = `${doneCount} / ${totalCount} ngày`;
    }
    if (dom.detailPinBtn) {
      dom.detailPinBtn.textContent = challenge.pinned ? "Đã ghim" : "Ghim";
      dom.detailPinBtn.classList.toggle("is-pinned-active", challenge.pinned);
    }
    if (dom.detailPosterCategory) dom.detailPosterCategory.textContent = challenge.category;
    if (dom.detailPosterTitle) dom.detailPosterTitle.textContent = challenge.title;
    if (dom.detailPosterSubtitle) {
      dom.detailPosterSubtitle.textContent =
        challenge.content || `${totalCount} ngày thử thách cùng bản thân`;
    }

    if (!dom.detailPosterGrid) return;
    if (state.isLoadingDetail) {
      dom.detailPosterGrid.innerHTML = `<div class="challenge-loading-banner" style="grid-column: 1 / -1;">Đang tải nội dung thử thách...</div>`;
      return;
    }

    if (state.activeItems.length === 0) {
      dom.detailPosterGrid.innerHTML = `<div class="challenge-loading-banner" style="grid-column: 1 / -1;">Chưa có mục ngày nào. Bấm "Chỉnh sửa" để thêm 30 ngày thử thách!</div>`;
      return;
    }

    let html = state.activeItems.map(buildPosterCellHtml).join("");
    const remainder = state.activeItems.length % 6;
    if (remainder !== 0) {
      const fillerCount = 6 - remainder;
      for (let i = 0; i < fillerCount; i++) {
        html += `<div class="poster-decor-cell" aria-hidden="true">${DECOR_CELL_SVGS[i % DECOR_CELL_SVGS.length]}</div>`;
      }
    }
    dom.detailPosterGrid.innerHTML = html;
  }

  // --- Render View 3: Create / Edit 30-Day Grid ---
  function updateFilledDaysCounter() {
    if (!dom.daysEditorGrid || !dom.createFilledBadge) return;
    const textareas = dom.daysEditorGrid.querySelectorAll("[data-day-input]");
    let filled = 0;
    textareas.forEach((ta) => {
      const hasVal = Boolean(ta.value.trim());
      if (hasVal) filled++;
      ta.closest("[data-day-box]")?.classList.toggle("is-filled", hasVal);
    });
    dom.createFilledBadge.textContent = `Đã điền ${filled} / ${CHALLENGE_DAYS_COUNT} ngày`;
  }

  function openCreateView(editChallenge = null, editItems = []) {
    state.editingChallengeId = editChallenge ? editChallenge.challengeId : null;
    const isEdit = state.editingChallengeId != null;

    if (dom.createViewTitle) {
      dom.createViewTitle.textContent = isEdit
        ? "Chỉnh sửa Challenge 30 ngày"
        : "Tạo mới Challenge 30 ngày";
    }
    if (dom.submitBtn) {
      dom.submitBtn.textContent = isEdit ? "Lưu thay đổi" : "Tạo Challenge";
    }

    dom.titleInput.value = editChallenge ? editChallenge.title : "";
    dom.categorySelect.value =
      editChallenge && CHALLENGE_CATEGORIES.some((c) => c.value === editChallenge.category)
        ? editChallenge.category
        : CHALLENGE_CATEGORIES[0].value;
    dom.contentInput.value = editChallenge ? editChallenge.content : "";

    const dayValues = Array(CHALLENGE_DAYS_COUNT).fill("");
    editItems.forEach((item, idx) => {
      const slot = item.dayNumber >= 1 && item.dayNumber <= CHALLENGE_DAYS_COUNT
        ? item.dayNumber - 1
        : idx;
      if (slot >= 0 && slot < CHALLENGE_DAYS_COUNT) {
        dayValues[slot] = item.title;
      }
    });

    if (dom.daysEditorGrid) {
      dom.daysEditorGrid.innerHTML = buildDayEditorGridHtml(dayValues);
    }
    updateFilledDaysCounter();
    switchView(VIEWS.CREATE);
    setTimeout(() => dom.titleInput?.focus(), TIMING_MS.FOCUS_DELAY);
  }

  // --- Data Actions ---
  async function loadChallengesList() {
    state.isLoadingList = true;
    renderListView();

    try {
      if (state.currentUserId == null) {
        state.currentUserId = await api.resolveCurrentUserId(urlParams.get("user_id"));
      }
      const rows = await api.fetchChallenges(state.currentUserId);
      state.challenges = sortChallenges(rows.map(mapDbChallenge));
    } catch (_) {
      state.challenges = [];
      showToast("Không thể tải danh sách Challenge từ Supabase", TIMING_MS.TOAST_LONG);
    } finally {
      state.isLoadingList = false;
      renderListView();
    }
  }

  async function openChallengeDetail(challengeId) {
    const target = state.challenges.find((c) => c.challengeId === Number(challengeId));
    if (!target) return;

    state.activeChallenge = target;
    state.activeItems = [];
    state.isLoadingDetail = true;
    switchView(VIEWS.DETAIL);
    renderDetailView();

    try {
      const rows = await api.fetchChallengeItems(target.challengeId);
      state.activeItems = rows.map(mapDbChallengeItem);
    } catch (_) {
      showToast("Không thể tải chi tiết 30 ngày thử thách", TIMING_MS.TOAST_LONG);
    } finally {
      state.isLoadingDetail = false;
      renderDetailView();
    }
  }

  async function handleToggleDayItem(itemId) {
    const challenge = state.activeChallenge;
    const item = state.activeItems.find((entry) => entry.id === Number(itemId));
    if (!challenge || !item || state.currentUserId == null) return;

    const nextDone = !item.isDone;
    item.isDone = nextDone;
    const doneCount = state.activeItems.filter((entry) => entry.isDone).length;
    const totalCount = state.activeItems.length;
    const allDone = totalCount > 0 && doneCount >= totalCount;

    challenge.count = doneCount;
    challenge.total = totalCount;
    challenge.isDone = allDone;
    renderDetailView();

    try {
      await Promise.all([
        api.updateChallengeItem(item.id, challenge.challengeId, { is_done: nextDone }),
        api.updateChallenge(challenge.challengeId, state.currentUserId, {
          count: doneCount,
          total: totalCount,
          is_done: allDone,
        }),
      ]);
      if (allDone) {
        showToast(`Tuyệt vời! Bạn đã hoàn thành toàn bộ "${challenge.title}" 🎉`, TIMING_MS.TOAST_LONG);
      }
    } catch (_) {
      item.isDone = !nextDone;
      showToast("Cập nhật trạng thái ngày thất bại (kiểm tra cột is_done trong challenge_item)", TIMING_MS.TOAST_LONG);
      renderDetailView();
    }
  }

  async function handleTogglePinActive() {
    const challenge = state.activeChallenge;
    if (!challenge || state.currentUserId == null) return;
    const nextPinned = !challenge.pinned;

    try {
      await api.updateChallenge(challenge.challengeId, state.currentUserId, { pinned: nextPinned });
      challenge.pinned = nextPinned;
      state.challenges = sortChallenges(state.challenges);
      renderDetailView();
      showToast(nextPinned ? "Đã ghim Challenge lên đầu 📌" : "Đã bỏ ghim Challenge");
    } catch (_) {
      showToast("Không thể cập nhật trạng thái ghim", TIMING_MS.TOAST_LONG);
    }
  }

  async function handleDeleteActiveChallenge() {
    const challenge = state.activeChallenge;
    if (!challenge || state.currentUserId == null) return;

    if (!state.confirmDeletePending) {
      state.confirmDeletePending = true;
      if (dom.detailDeleteBtn) dom.detailDeleteBtn.textContent = "Xác nhận xóa?";
      state.confirmDeleteTimer = setTimeout(clearDeleteConfirm, TIMING_MS.CONFIRM_DELETE_SHORT);
      return;
    }

    try {
      await api.deleteChallenge(challenge.challengeId, state.currentUserId);
      state.challenges = state.challenges.filter((c) => c.challengeId !== challenge.challengeId);
      state.activeChallenge = null;
      state.activeItems = [];
      switchView(VIEWS.LIST);
      renderListView();
      showToast("Đã xóa Challenge");
    } catch (_) {
      showToast("Xóa Challenge thất bại!", TIMING_MS.TOAST_LONG);
      clearDeleteConfirm();
    }
  }

  function collectFilledDayEntries() {
    const textareas = dom.daysEditorGrid?.querySelectorAll("[data-day-input]") || [];
    const entries = [];
    textareas.forEach((ta) => {
      const title = ta.value.trim();
      if (!title) return;
      entries.push({
        dayNumber: Number(ta.dataset.dayInput),
        title,
      });
    });
    return entries;
  }

  async function handleChallengeSubmit(e) {
    e.preventDefault();
    if (state.isSubmitting) return;

    const title = dom.titleInput.value.trim();
    const category = dom.categorySelect.value || "Khác";
    const content = dom.contentInput.value.trim();
    const filledEntries = collectFilledDayEntries();

    if (!title) {
      showToast("Vui lòng nhập tiêu đề Challenge", TIMING_MS.TOAST_SHORT);
      dom.titleInput.focus();
      return;
    }
    if (filledEntries.length === 0) {
      showToast("Hãy điền ít nhất 1 ô ngày thử thách trước khi lưu", TIMING_MS.TOAST_LONG);
      return;
    }
    if (state.currentUserId == null) {
      showToast("Chưa kết nối được tài khoản Supabase", TIMING_MS.TOAST_LONG);
      return;
    }

    state.isSubmitting = true;
    if (dom.submitBtn) {
      dom.submitBtn.disabled = true;
      dom.submitBtn.textContent = "Đang lưu...";
    }

    try {
      if (state.editingChallengeId != null) {
        const doneByDay = new Map(
          state.activeItems.map((item) => [item.dayNumber, item.isDone])
        );
        const itemPayloads = filledEntries.map((entry) => ({
          challenge_id: state.editingChallengeId,
          day_number: entry.dayNumber,
          title: entry.title,
          image_link: null,
          is_done: Boolean(doneByDay.get(entry.dayNumber)),
        }));
        const doneCount = itemPayloads.filter((p) => p.is_done).length;
        const allDone = itemPayloads.length > 0 && doneCount >= itemPayloads.length;

        await api.updateChallenge(state.editingChallengeId, state.currentUserId, {
          title,
          category,
          content,
          count: doneCount,
          total: itemPayloads.length,
          is_done: allDone,
        });
        await api.replaceChallengeItems(state.editingChallengeId, itemPayloads);
        showToast("Đã cập nhật Challenge ✓");
      } else {
        const created = await api.createChallenge({
          user_id: state.currentUserId,
          category,
          title,
          content,
          pinned: false,
          is_done: false,
          count: 0,
          total: filledEntries.length,
        });

        const itemPayloads = filledEntries.map((entry) => ({
          challenge_id: created.challenge_id,
          day_number: entry.dayNumber,
          title: entry.title,
          image_link: null,
          is_done: false,
        }));
        await api.insertChallengeItemsBatch(itemPayloads);
        showToast(`Đã tạo Challenge "${title}" thành công! 🔥`);
      }

      switchView(VIEWS.LIST);
      await loadChallengesList();
    } catch (_) {
      showToast("Lưu Challenge thất bại, vui lòng thử lại!", TIMING_MS.TOAST_LONG);
    } finally {
      state.isSubmitting = false;
      if (dom.submitBtn) {
        dom.submitBtn.disabled = false;
        dom.submitBtn.textContent =
          state.editingChallengeId != null ? "Lưu thay đổi" : "Tạo Challenge";
      }
    }
  }

  // --- Event Bindings ---
  function bindEvents() {
    dom.openCreateBtn?.addEventListener("click", () => openCreateView());
    dom.emptyCreateBtn?.addEventListener("click", () => openCreateView());

    dom.cardsGrid?.addEventListener("click", (e) => {
      const card = e.target.closest("[data-open-challenge]");
      if (!card) return;
      openChallengeDetail(card.dataset.openChallenge);
    });

    dom.backFromDetailBtn?.addEventListener("click", () => {
      switchView(VIEWS.LIST);
      renderListView();
    });

    dom.detailPinBtn?.addEventListener("click", handleTogglePinActive);
    dom.detailEditBtn?.addEventListener("click", () => {
      if (state.activeChallenge) {
        openCreateView(state.activeChallenge, state.activeItems);
      }
    });
    dom.detailDeleteBtn?.addEventListener("click", handleDeleteActiveChallenge);

    dom.detailPosterGrid?.addEventListener("click", (e) => {
      const cell = e.target.closest("[data-toggle-item]");
      if (!cell) return;
      handleToggleDayItem(cell.dataset.toggleItem);
    });

    const returnToList = () => {
      switchView(VIEWS.LIST);
      renderListView();
    };
    dom.backFromCreateBtn?.addEventListener("click", returnToList);
    dom.cancelCreateBtn?.addEventListener("click", returnToList);

    dom.daysEditorGrid?.addEventListener("input", (e) => {
      if (e.target.closest("[data-day-input]")) {
        updateFilledDaysCounter();
      }
    });

    dom.challengeForm?.addEventListener("submit", handleChallengeSubmit);
  }

  bindEvents();
  loadChallengesList();
}
