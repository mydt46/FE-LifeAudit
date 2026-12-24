/* =========================================================
   Life Audit — Application Entry Point (ES6 Module)
   Orchestrates shared layout UI and page-specific controllers
   ========================================================= */

import { PAGE_NAMES } from "./config/constants.js";
import { applyPaperFxPreference } from "./utils/helpers.js";
import { initSidebar } from "./components/sidebar.js";
import { initHomePage } from "./components/home.js";
import { initCountdownPage } from "./components/countdown.js";
import { initTrackingPage } from "./components/tracking.js";
import { initPlannerPage } from "./components/planner.js";
import { initChecklistPage } from "./components/checklist.js";
import { initNotesPage } from "./components/notes.js";
import { initChallengePage } from "./components/challenge.js";
import { initSleepPage } from "./components/sleep.js";
import { initCleaningPage } from "./components/cleaning.js";
import { initScenarioPage } from "./components/scenario.js";
import { initAccountPage } from "./components/account.js";

const PAGE_CONTROLLERS = Object.freeze({
  [PAGE_NAMES.HOME]: initHomePage,
  [PAGE_NAMES.COUNTDOWN]: initCountdownPage,
  [PAGE_NAMES.TRACKING]: initTrackingPage,
  [PAGE_NAMES.PLANNER]: initPlannerPage,
  [PAGE_NAMES.CHECKLIST]: initChecklistPage,
  [PAGE_NAMES.NOTES]: initNotesPage,
  [PAGE_NAMES.CHALLENGE]: initChallengePage,
  [PAGE_NAMES.SLEEP]: initSleepPage,
  [PAGE_NAMES.CLEANING]: initCleaningPage,
  [PAGE_NAMES.SCENARIO]: initScenarioPage,
  [PAGE_NAMES.ACCOUNT]: initAccountPage,
});

function detectCurrentPage() {
  const declaredPage = document.body?.dataset?.page;
  if (declaredPage && PAGE_CONTROLLERS[declaredPage]) {
    return declaredPage;
  }

  const fileName = window.location.pathname.split("/").pop()?.toLowerCase() || "";
  if (fileName.includes("countdown")) return PAGE_NAMES.COUNTDOWN;
  if (fileName.includes("tracking")) return PAGE_NAMES.TRACKING;
  if (fileName.includes("planner")) return PAGE_NAMES.PLANNER;
  if (fileName.includes("checklist")) return PAGE_NAMES.CHECKLIST;
  if (fileName.includes("notes")) return PAGE_NAMES.NOTES;
  if (fileName.includes("challenge")) return PAGE_NAMES.CHALLENGE;
  if (fileName.includes("sleep")) return PAGE_NAMES.SLEEP;
  if (fileName.includes("cleaning")) return PAGE_NAMES.CLEANING;
  if (fileName.includes("scenario")) return PAGE_NAMES.SCENARIO;
  if (fileName.includes("account")) return PAGE_NAMES.ACCOUNT;
  return PAGE_NAMES.HOME;
}

function bootstrap() {
  applyPaperFxPreference();
  initSidebar();

  const currentPage = detectCurrentPage();
  const initPage = PAGE_CONTROLLERS[currentPage];
  if (typeof initPage === "function") {
    initPage();
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootstrap, { once: true });
} else {
  bootstrap();
}
