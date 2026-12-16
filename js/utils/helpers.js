/* =========================================================
   Life Audit — Pure Utilities, Formatters & DOM Helpers
   ========================================================= */

import {
  REMINDER_LABELS,
  STORAGE_KEYS,
  TIMING_MS,
  WEEKDAYS_LONG_VI,
  WEEKDAYS_SHORT_VI,
  YEAR_BOUNDS,
} from "../config/constants.js";

// ---------------------------------------------------------
// String & HTML Utilities
// ---------------------------------------------------------
const HTML_ESCAPE_MAP = Object.freeze({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
});

export function pad2(num) {
  return String(num).padStart(2, "0");
}

export function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

export function normalizeWhitespace(str) {
  return String(str || "").replace(/\s+/g, " ").trim();
}

export function generateTempId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

// ---------------------------------------------------------
// Validation Utilities
// ---------------------------------------------------------
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isValidEmail(email) {
  return EMAIL_REGEX.test(String(email || "").trim());
}

export function isIsoDateString(value) {
  return ISO_DATE_REGEX.test(String(value || "").trim());
}

export function parseBoundedYearMonth(searchParams, fallbackYear, fallbackMonth) {
  const yearParam = parseInt(searchParams.get("year"), 10);
  const monthParam = parseInt(searchParams.get("month"), 10);

  const year =
    !Number.isNaN(yearParam) && yearParam >= YEAR_BOUNDS.MIN && yearParam <= YEAR_BOUNDS.MAX
      ? yearParam
      : fallbackYear;

  const month =
    !Number.isNaN(monthParam) && monthParam >= 1 && monthParam <= 12
      ? monthParam
      : fallbackMonth;

  return { year, month };
}

// ---------------------------------------------------------
// Date & Time Utilities
// ---------------------------------------------------------
export function getTodayMidnight() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export function getTodayParts() {
  const now = new Date();
  return {
    now,
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
    midnight: new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime(),
  };
}

export function dateKeyOf(dt) {
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}

export function formatDateKey(year, month, day) {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function getPeriodKey(year, month) {
  return `${year}-${pad2(month)}`;
}

export function getTodayKey() {
  return dateKeyOf(getTodayMidnight());
}

export function getEndOfTodayIso() {
  const today = getTodayMidnight();
  return new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
    23,
    59,
    59,
    999
  ).toISOString();
}

export function getLimit3Months() {
  const todayMidnight = getTodayMidnight();
  const year = todayMidnight.getFullYear();
  const month = todayMidnight.getMonth();
  const minMonthStart = new Date(year, month - 1, 1);
  const maxMonthEnd = new Date(year, month + 2, 0);

  return {
    minDateKey: dateKeyOf(minMonthStart),
    maxDateKey: dateKeyOf(maxMonthEnd),
  };
}

export function parseDateKeyToDate(dateKey) {
  const [y, m, d] = String(dateKey).split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function parseDateKeyParts(dateKey) {
  const [year, month, day] = String(dateKey).split("-").map(Number);
  return { year, month, day };
}

export function addDaysToKey(dateKey, delta) {
  const dt = parseDateKeyToDate(dateKey);
  dt.setDate(dt.getDate() + delta);
  return dateKeyOf(dt);
}

export function getDaysInMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

export function formatDateVN(isoDate) {
  if (!isoDate || !String(isoDate).includes("-")) return isoDate || "";
  const [y, m, d] = String(isoDate).slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

export function formatFullDateFromKey(dateKey) {
  const { year, month, day } = parseDateKeyParts(dateKey);
  const dt = new Date(year, month - 1, day);
  return `${WEEKDAYS_LONG_VI[dt.getDay()]}, ${pad2(day)}/${pad2(month)}/${year}`;
}

export function formatShortWeekdayDate(year, month, day) {
  const dt = new Date(year, month - 1, day);
  return `${WEEKDAYS_SHORT_VI[dt.getDay()]}, ${pad2(day)}/${pad2(month)}/${year}`;
}

export function toLocalDateKeyFromTimestamp(ts) {
  if (!ts) return "";
  const str = String(ts).trim();
  if (isIsoDateString(str)) return str;
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return str.slice(0, 10);
  return dateKeyOf(d);
}

export function toLocalIsoTimestamp(year, month, day, hours = 9, minutes = 0) {
  return new Date(year, month - 1, day, hours, minutes, 0).toISOString();
}

export function toDbDateTimestamp(dateStr, hours = 9) {
  if (!dateStr) return null;
  const parts = String(dateStr).split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const [y, m, d] = parts;
  return toLocalIsoTimestamp(y, m, d, hours, 0);
}

export function formatDbTimeToHHMM(dbTime) {
  if (!dbTime) return "";
  const str = String(dbTime).trim();
  const match = str.match(/^(\d{2}:\d{2})/);
  return match ? match[1] : str;
}

export function toDbTime(hhmm) {
  const trimmed = String(hhmm || "").trim();
  if (!trimmed) return null;
  if (/^\d{2}:\d{2}$/.test(trimmed)) return `${trimmed}:00`;
  return trimmed;
}

export function formatTime12Part(hhmm) {
  if (!hhmm || !hhmm.includes(":")) return { text: hhmm || "", period: "" };
  const [h24, m] = hhmm.split(":").map(Number);
  const period = h24 >= 12 ? "pm" : "am";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { text: `${h12}:${pad2(m)}`, period };
}

export function formatScheduleRange(startTime, endTime) {
  if (!startTime && !endTime) return "—";
  if (!endTime || startTime === endTime) {
    const start = formatTime12Part(startTime);
    return `${start.text} ${start.period}`;
  }
  const start = formatTime12Part(startTime);
  const end = formatTime12Part(endTime);
  if (start.period === end.period) {
    return `${start.text} - ${end.text} ${end.period}`;
  }
  return `${start.text} ${start.period} - ${end.text} ${end.period}`;
}

export function splitDurationMs(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { days, hours, minutes, seconds };
}

// ---------------------------------------------------------
// Domain Normalizers & Sorters
// ---------------------------------------------------------
export function normalizeReminderType(type) {
  const val = String(type || "").trim().toLowerCase();
  if (val === "quarterly" || val === "semi-annual" || val === "annual") {
    return val;
  }
  return "quarterly";
}

export function toDbReminderType(label) {
  return (REMINDER_LABELS[label] || REMINDER_LABELS.quarterly).text;
}

export function sortScheduleList(list) {
  return [...list].sort((a, b) => {
    const cmpStart = (a.startTime || "").localeCompare(b.startTime || "");
    if (cmpStart !== 0) return cmpStart;
    return (a.endTime || "").localeCompare(b.endTime || "");
  });
}

export function sortDayTasksByTime(tasks) {
  return tasks.sort((a, b) => {
    if (a.time && b.time) return a.time.localeCompare(b.time);
    if (a.time) return -1;
    if (b.time) return 1;
    return 0;
  });
}

// ---------------------------------------------------------
// Storage & Preferences Helpers
// ---------------------------------------------------------
export function readStorageJson(key, fallback = null) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (_) {
    return fallback;
  }
}

export function writeStorageJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (_) {
    // Ignore storage quota/access errors
  }
}

export function clearStorageByPrefix(prefix) {
  try {
    Object.keys(localStorage).forEach((key) => {
      if (key.startsWith(prefix)) localStorage.removeItem(key);
    });
  } catch (_) {
    // Ignore storage errors
  }
}

export function applyPaperFxPreference() {
  const settings = readStorageJson(STORAGE_KEYS.SETTINGS, {});
  if (settings && settings.paperFx === false) {
    document.body.classList.add("no-paper-fx");
  }
}

// ---------------------------------------------------------
// Debounce & DOM / Toast Helpers
// ---------------------------------------------------------
export function createKeyedDebouncer(defaultDelayMs = TIMING_MS.DEBOUNCE_ITEM_SYNC) {
  const timers = new Map();
  return function schedule(key, fn, delayMs = defaultDelayMs) {
    if (timers.has(key)) clearTimeout(timers.get(key));
    timers.set(
      key,
      setTimeout(() => {
        timers.delete(key);
        fn();
      }, delayMs)
    );
  };
}

export function byId(id) {
  return document.getElementById(id);
}

export function qs(selector, root = document) {
  return root.querySelector(selector);
}

export function qsa(selector, root = document) {
  return root.querySelectorAll(selector);
}

let toastTimer = null;

export function showToast(message, durationMs = TIMING_MS.TOAST_DEFAULT) {
  const toastEl = byId("toast");
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove("show");
  }, durationMs);
}
