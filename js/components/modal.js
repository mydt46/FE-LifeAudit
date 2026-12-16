/* =========================================================
   Life Audit — Shared Modal Management Component
   ========================================================= */

import { TIMING_MS } from "../config/constants.js";
import { byId, qsa } from "../utils/helpers.js";

export function openModal(modalEl, focusEl = null) {
  if (!modalEl) return;
  modalEl.hidden = false;
  if (focusEl) {
    setTimeout(() => focusEl.focus(), TIMING_MS.FOCUS_DELAY);
  }
}

export function closeModal(modalEl) {
  if (!modalEl) return;
  modalEl.hidden = true;
}

export function bindModals({ modals = [], onCloseMap = {}, onEscape = null } = {}) {
  const closeById = (modalId) => {
    if (typeof onCloseMap[modalId] === "function") {
      onCloseMap[modalId]();
      return;
    }
    closeModal(byId(modalId));
  };

  qsa("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => closeById(btn.dataset.closeModal));
  });

  modals.filter(Boolean).forEach((modalEl) => {
    modalEl.addEventListener("click", (e) => {
      if (e.target === modalEl) closeById(modalEl.id);
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    modals.filter(Boolean).forEach((modalEl) => {
      if (!modalEl.hidden) closeById(modalEl.id);
    });
    if (typeof onEscape === "function") onEscape();
  });
}
