/* =========================================================
   Life Audit — Shared Sidebar & Mobile Drawer Component
   ========================================================= */

import { byId, qsa, showToast } from "../utils/helpers.js";

export function initSidebar() {
  const sidebar = byId("sidebar");
  const mobileMenuBtn = byId("mobileMenuBtn");
  const sidebarOverlay = byId("sidebarOverlay");

  function toggleMobileSidebar(open) {
    if (!sidebar || !sidebarOverlay) return;
    const shouldOpen =
      typeof open === "boolean" ? open : !sidebar.classList.contains("open");
    sidebar.classList.toggle("open", shouldOpen);
    sidebarOverlay.classList.toggle("open", shouldOpen);
  }

  mobileMenuBtn?.addEventListener("click", () => toggleMobileSidebar());
  sidebarOverlay?.addEventListener("click", () => toggleMobileSidebar(false));

  qsa("button.nav-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const label = btn.querySelector(".nav-label")?.textContent?.trim() || "";
      showToast(`Trang "${label}" đang được xây dựng`);
      toggleMobileSidebar(false);
    });
  });

  return { toggleMobileSidebar };
}
