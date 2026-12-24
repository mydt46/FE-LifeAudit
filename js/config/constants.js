/* =========================================================
   Life Audit — Application Configuration & Constants
   ========================================================= */

export const BASE_URL = "https://gyvibqcmuphhzzxvmnbe.supabase.co";

export const SUPABASE_CONFIG = Object.freeze({
  URL: BASE_URL,
  ANON_KEY: "sb_publishable_7bVHinrfENsdK-zKgQefew_-jV_92jW",
  SCHEMA: "public",
});

export const API_ENDPOINTS = Object.freeze({
  REST_BASE: `${BASE_URL}/rest/v1`,
  ACCOUNTS: "/accounts",
  REMINDERS: "/reminders",
  TRACKINGS: "/trackings",
  TASK_TRACKINGS: "/task_trackings",
  CHECKIN_TRACKINGS: "/checkin_trackings",
  DAILIES: "/dailies",
  MONTHLIES: "/monthlies",
  NOTES: "/notes",
  PERSONAL_NOTES: "/personal_notes",
  CHALLENGES: "/challenges",
  CHALLENGE_ITEM: "/challenge_item",
  SLEEP: "/sleep",
  TASK_CLEANING: "/task_cleaning",
  TASK_CLEANING_COMPLETIONS: "/task_cleaning_completions",
  SCHEDULES: "/schedules",
  TODOS: "/todos",
});

export const DB_TABLES = Object.freeze({
  ACCOUNTS: "accounts",
  REMINDERS: "reminders",
  TRACKINGS: "trackings",
  TASK_TRACKINGS: "task_trackings",
  CHECKIN_TRACKINGS: "checkin_trackings",
  DAILIES: "dailies",
  MONTHLIES: "monthlies",
  NOTES: "notes",
  PERSONAL_NOTES: "personal_notes",
  CHALLENGES: "challenges",
  CHALLENGE_ITEM: "challenge_item",
  SLEEP: "sleep",
  TASK_CLEANING: "task_cleaning",
  TASK_CLEANING_COMPLETIONS: "task_cleaning_completions",
  SCHEDULES: "schedules",
  TODOS: "todos",
});

export const STORAGE_KEYS = Object.freeze({
  PREFIX: "life_audit_",
  ACCOUNT: "life_audit_account_v1",
  SETTINGS: "life_audit_settings_v1",
  CHECKLIST: "life_audit_checklist_v1",
  PLANNER: "life_audit_planner_v1",
  TRACKING: "life_audit_task_tracking_v1",
  COUNTDOWN: "life_audit_tracking_2027_v1",
  PERSONAL_NOTES: "life_audit_personal_notes_v1",
  CLEANING_EXTRAS: "life_audit_cleaning_extras_v1",
  AUTH_TOKEN: "life_audit_auth_token",
});

export const PAGE_NAMES = Object.freeze({
  HOME: "home",
  COUNTDOWN: "countdown",
  TRACKING: "tracking",
  PLANNER: "planner",
  CHECKLIST: "checklist",
  NOTES: "notes",
  CHALLENGE: "challenge",
  SLEEP: "sleep",
  CLEANING: "cleaning",
  SCENARIO: "scenario",
  ACCOUNT: "account",
});

export const YEAR_BOUNDS = Object.freeze({
  MIN: 2020,
  MAX: 2035,
});

export const COUNTDOWN_TARGET_YEAR = 2027;

export const TIMING_MS = Object.freeze({
  TOAST_DEFAULT: 2200,
  TOAST_SHORT: 2000,
  TOAST_LONG: 2400,
  DEBOUNCE_PROFILE: 5000,
  DEBOUNCE_ITEM_SYNC: 10000,
  DEBOUNCE_NOTES_SYNC: 5000,
  SAVED_BADGE: 1500,
  CONFIRM_DELETE_SHORT: 3200,
  CONFIRM_DELETE_LONG: 3500,
  FOCUS_DELAY: 40,
  LIVE_CLOCK_INTERVAL: 1000,
});

export const DEFAULT_USER_ID = 1;

export const WEEKDAYS_LONG_VI = Object.freeze([
  "Chủ Nhật",
  "Thứ Hai",
  "Thứ Ba",
  "Thứ Tư",
  "Thứ Năm",
  "Thứ Sáu",
  "Thứ Bảy",
]);

export const WEEKDAYS_SHORT_VI = Object.freeze([
  "CN",
  "T2",
  "T3",
  "T4",
  "T5",
  "T6",
  "T7",
]);

export const WEEK_SHORT_MON_FIRST = Object.freeze([
  "T2",
  "T3",
  "T4",
  "T5",
  "T6",
  "T7",
  "CN",
]);

export const REMINDER_LABELS = Object.freeze({
  quarterly: Object.freeze({ text: "Quarterly", cls: "rlabel-quarterly" }),
  "semi-annual": Object.freeze({ text: "Semi-annual", cls: "rlabel-semi-annual" }),
  annual: Object.freeze({ text: "Annual", cls: "rlabel-annual" }),
});

export const PLANNER_CATEGORIES = Object.freeze({
  work: Object.freeze({ label: "Công việc", cls: "cat-work" }),
  personal: Object.freeze({ label: "Cá nhân", cls: "cat-personal" }),
  study: Object.freeze({ label: "Học tập", cls: "cat-study" }),
  health: Object.freeze({ label: "Sức khỏe", cls: "cat-health" }),
  important: Object.freeze({ label: "Quan trọng", cls: "cat-important" }),
});

export const PERSONAL_NOTE_CATEGORIES = Object.freeze([
  Object.freeze({ value: "Sức khỏe", cls: "pnote-cat-health" }),
  Object.freeze({ value: "Lối sống", cls: "pnote-cat-lifestyle" }),
  Object.freeze({ value: "Ăn uống", cls: "pnote-cat-food" }),
  Object.freeze({ value: "Mua sắm", cls: "pnote-cat-shopping" }),
  Object.freeze({ value: "Đi lại", cls: "pnote-cat-travel" }),
  Object.freeze({ value: "Khác", cls: "pnote-cat-other" }),
]);

export const CHALLENGE_DAYS_COUNT = 30;

export const CHALLENGE_CATEGORIES = Object.freeze([
  Object.freeze({ value: "Lối sống", cls: "chal-cat-lifestyle" }),
  Object.freeze({ value: "Sức khỏe", cls: "chal-cat-health" }),
  Object.freeze({ value: "Ăn uống", cls: "chal-cat-food" }),
  Object.freeze({ value: "Học tập", cls: "chal-cat-study" }),
  Object.freeze({ value: "Công việc", cls: "chal-cat-work" }),
  Object.freeze({ value: "Tài chính", cls: "chal-cat-finance" }),
  Object.freeze({ value: "Khác", cls: "chal-cat-other" }),
]);

export const CLEANING_ROOMS = Object.freeze([
  Object.freeze({ id: "kitchen", label: "KITCHEN", viLabel: "Nhà bếp", cls: "room-kitchen" }),
  Object.freeze({ id: "bathroom", label: "BATHROOM", viLabel: "Phòng tắm", cls: "room-bathroom" }),
  Object.freeze({ id: "bedroom", label: "BEDROOM", viLabel: "Phòng ngủ", cls: "room-bedroom" }),
  Object.freeze({ id: "living_room", label: "LIVING ROOM", viLabel: "Phòng khách", cls: "room-living" }),
]);

export const DEFAULT_CLEANING_SUPPLIES = Object.freeze([
  "Nước lau sàn nhà",
  "Khăn lau",
  "Cây lau nhà & xô",
  "Chuổi/đồ hốt rác",
  "Túi/thùng đựng rác",
  "Bọt biển & bàn chải",
]);

export const TRACKING_TASK_COLORS = Object.freeze([
  Object.freeze({ id: "teal", hex: "#23837b", name: "Xanh ngọc" }),
  Object.freeze({ id: "terracotta", hex: "#b85c28", name: "Cam đất" }),
  Object.freeze({ id: "rose", hex: "#c95b7a", name: "Hồng dâu" }),
  Object.freeze({ id: "lavender", hex: "#7c5db0", name: "Tím oải hương" }),
  Object.freeze({ id: "sage", hex: "#4e8257", name: "Xanh lá" }),
  Object.freeze({ id: "sky", hex: "#3b7eb5", name: "Xanh dương" }),
]);

export const ACCOUNT_TARGET_META = Object.freeze({
  personal: Object.freeze({ label: "Cá nhân", title: "Mục tiêu Cá nhân", dbColumn: "life_goal" }),
  work: Object.freeze({ label: "Work", title: "Mục tiêu Work", dbColumn: "work_goal" }),
  family: Object.freeze({ label: "Family", title: "Mục tiêu Family", dbColumn: "family_goal" }),
});

export const ACCOUNT_TAB_SECTION_MAP = Object.freeze({
  profile: "section-profile",
  goal: "section-goal",
  reminders: "section-reminders",
  account: "section-account",
});

export const DEFAULT_PROFILE = Object.freeze({
  displayName: "",
  bio: "",
  email: "",
});

export const DEFAULT_HOME_NOTES = Object.freeze([
  Object.freeze({ tag: "FOCUS", title: "", body: "" }),
  Object.freeze({ tag: "SÁCH HAY", title: "", body: "" }),
  Object.freeze({ tag: "WORK", title: "", body: "" }),
  Object.freeze({ tag: "TÀI CHÍNH", title: "", body: "" }),
  Object.freeze({ tag: "SỨC KHỎE", title: "", body: "" }),
]);

export const HOME_PRIORITY_PLACEHOLDERS = Object.freeze([
  "Ưu tiên quan trọng #1 hôm nay...",
  "Ưu tiên quan trọng #2 hôm nay...",
  "Ưu tiên quan trọng #3 hôm nay...",
]);

export const CHECKLIST_PRIORITY_PLACEHOLDERS = Object.freeze([
  "Ưu tiên quan trọng nhất #1...",
  "Ưu tiên quan trọng #2...",
  "Ưu tiên quan trọng #3...",
]);

export const DEFAULT_ACCOUNT_STATE = Object.freeze({
  userId: null,
  displayName: DEFAULT_PROFILE.displayName,
  bio: DEFAULT_PROFILE.bio,
  avatarType: "preset",
  avatarValue: "bunny",
  targets: Object.freeze({
    personal: "",
    work: "",
    family: "",
  }),
  reminders: Object.freeze([]),
  email: DEFAULT_PROFILE.email,
});

export const SVG_ICONS = Object.freeze({
  CHECK_WHITE_SM: `
    <svg width="9" height="9" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M2 6.2L4.7 9L10 3.2" />
    </svg>
  `,
  CHECK_MINI: `
    <svg width="8" height="8" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M2.2 6.3L4.8 8.9L9.8 3.5" />
    </svg>
  `,
  CHECK_BOX: `
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M3.2 8.4L6.4 11.6L12.8 4.8" />
    </svg>
  `,
  HOURGLASS: `
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M5 22h14" />
      <path d="M5 2h14" />
      <path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22" />
      <path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2" />
    </svg>
  `,
  CALENDAR: `
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="3" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  `,
  CALENDAR_SM: `
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="18" rx="3" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  `,
  NOTE: `
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  `,
  EDIT: `
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
      <path d="m15 5 4 4" />
    </svg>
  `,
  TRASH: `
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  `,
});

export const HOME_NOTE_THEMES = Object.freeze([
  Object.freeze({
    cls: "note-sky",
    icon: `<svg width="34" height="34" viewBox="0 0 36 36" fill="none">
      <rect x="6" y="8" width="24" height="19" rx="4" fill="#FFFFFF" stroke="#5A96C8" stroke-width="1.6"/>
      <line x1="11" y1="14" x2="25" y2="14" stroke="#7CB2DF" stroke-width="2" stroke-linecap="round"/>
      <line x1="11" y1="19" x2="21" y2="19" stroke="#A6CCE9" stroke-width="2" stroke-linecap="round"/>
      <circle cx="24" cy="22" r="2.5" fill="#F2B85E"/>
    </svg>`,
  }),
  Object.freeze({
    cls: "note-lavender",
    icon: `<svg width="34" height="34" viewBox="0 0 36 36" fill="none">
      <rect x="7" y="7" width="16" height="21" rx="3.5" fill="#F4ECFF" stroke="#8C66BE" stroke-width="1.5"/>
      <rect x="13" y="10" width="16" height="19" rx="3.5" fill="#FFFFFF" stroke="#8C66BE" stroke-width="1.5"/>
      <line x1="17" y1="16" x2="25" y2="16" stroke="#9B77CE" stroke-width="1.8" stroke-linecap="round"/>
      <line x1="17" y1="21" x2="23" y2="21" stroke="#C4A9E8" stroke-width="1.8" stroke-linecap="round"/>
    </svg>`,
  }),
  Object.freeze({
    cls: "note-peach",
    icon: `<svg width="34" height="34" viewBox="0 0 36 36" fill="none">
      <rect x="7" y="6" width="19" height="23" rx="3.5" fill="#FFFFFF" stroke="#D28246" stroke-width="1.5"/>
      <path d="M11 13L13 15L16 11.5" stroke="#4D965C" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      <line x1="18.5" y1="13.5" x2="23" y2="13.5" stroke="#E09B63" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M11 20L13 22L16 18.5" stroke="#D28246" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      <line x1="18.5" y1="20.5" x2="22" y2="20.5" stroke="#EAB78C" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M23.5 25.5L29 20L31 22L25.5 27.5L22.5 28.5L23.5 25.5Z" fill="#E68A3C" stroke="#B66926" stroke-width="1.1"/>
    </svg>`,
  }),
  Object.freeze({
    cls: "note-sand",
    icon: `<svg width="34" height="34" viewBox="0 0 36 36" fill="none">
      <path d="M6 11C6 9.8 7 9 8.2 9.1C11.5 9.4 15.5 10.6 18 12.6C20.5 10.6 24.5 9.4 27.8 9.1C29 9 30 9.8 30 11V24.5C30 25.5 29.1 26.3 28.1 26.4C24.8 26.7 20.8 27.8 18 29.4C15.2 27.8 11.2 26.7 7.9 26.4C6.9 26.3 6 25.5 6 24.5V11Z" fill="#FFFFFF" stroke="#A68240" stroke-width="1.5" stroke-linejoin="round"/>
      <line x1="18" y1="12.6" x2="18" y2="29" stroke="#C29F5B" stroke-width="1.4"/>
      <rect x="23" y="10" width="3" height="9" rx="1" fill="#C95B7A"/>
    </svg>`,
  }),
  Object.freeze({
    cls: "note-mint",
    icon: `<svg width="34" height="34" viewBox="0 0 36 36" fill="none">
      <circle cx="18" cy="18" r="10.5" fill="#FFFFFF" stroke="#4D965C" stroke-width="1.6"/>
      <path d="M18 12V18L22 20.5" stroke="#4D965C" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="25.5" cy="10.5" r="3" fill="#82C994"/>
    </svg>`,
  }),
]);

export const PRESET_AVATARS = Object.freeze([
  Object.freeze({
    id: "bunny",
    label: "Thỏ trắng",
    svg: `<svg viewBox="0 0 100 100" class="avatar-svg" xmlns="http://www.w3.org/2000/svg">
      <circle cx="50" cy="50" r="50" fill="#E6DFC8" />
      <path d="M35 45 C31 24 33 8 41 8 C47 8 48 24 46 42 Z" fill="#FFFFFF" stroke="#2D2622" stroke-width="3" stroke-linejoin="round" />
      <path d="M38 38 C36 24 37.5 14 41 14 C43.5 14 44.2 24 43 37 Z" fill="#F6B8C9" />
      <path d="M65 45 C69 24 67 8 59 8 C53 8 52 24 54 42 Z" fill="#FFFFFF" stroke="#2D2622" stroke-width="3" stroke-linejoin="round" />
      <path d="M62 38 C64 24 62.5 14 59 14 C56.5 14 55.8 24 57 37 Z" fill="#F6B8C9" />
      <ellipse cx="50" cy="63" rx="31" ry="25" fill="#FFFFFF" stroke="#2D2622" stroke-width="3" />
      <ellipse cx="30" cy="68" rx="5.5" ry="3.5" fill="#F9B5C7" opacity="0.85" />
      <ellipse cx="70" cy="68" rx="5.5" ry="3.5" fill="#F9B5C7" opacity="0.85" />
      <ellipse cx="37.5" cy="61" rx="3.4" ry="4.4" fill="#2A221F" />
      <circle cx="38.7" cy="59.5" r="1.2" fill="#FFFFFF" />
      <ellipse cx="62.5" cy="61" rx="3.4" ry="4.4" fill="#2A221F" />
      <circle cx="63.7" cy="59.5" r="1.2" fill="#FFFFFF" />
      <ellipse cx="50" cy="66.5" rx="2.6" ry="1.8" fill="#463732" />
      <path d="M45.5 70.5 Q50 74 50 68.5 Q50 74 54.5 70.5" fill="none" stroke="#2D2622" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
      <line x1="21" y1="64" x2="27" y2="65.5" stroke="#2D2622" stroke-width="1.8" stroke-linecap="round" />
      <line x1="21" y1="70" x2="27" y2="69.5" stroke="#2D2622" stroke-width="1.8" stroke-linecap="round" />
      <line x1="79" y1="64" x2="73" y2="65.5" stroke="#2D2622" stroke-width="1.8" stroke-linecap="round" />
      <line x1="79" y1="70" x2="73" y2="69.5" stroke="#2D2622" stroke-width="1.8" stroke-linecap="round" />
    </svg>`,
  }),
  Object.freeze({
    id: "bear",
    label: "Gấu nâu",
    svg: `<svg viewBox="0 0 100 100" class="avatar-svg" xmlns="http://www.w3.org/2000/svg">
      <circle cx="50" cy="50" r="50" fill="#F4E2CC" />
      <circle cx="28" cy="34" r="12" fill="#C79263" stroke="#36281E" stroke-width="3" />
      <circle cx="28" cy="34" r="6" fill="#E8BE9A" />
      <circle cx="72" cy="34" r="12" fill="#C79263" stroke="#36281E" stroke-width="3" />
      <circle cx="72" cy="34" r="6" fill="#E8BE9A" />
      <ellipse cx="50" cy="58" rx="31" ry="27" fill="#C79263" stroke="#36281E" stroke-width="3" />
      <ellipse cx="50" cy="65" rx="14" ry="11" fill="#F2D7BC" />
      <circle cx="37" cy="54" r="3.5" fill="#2A2019" />
      <circle cx="63" cy="54" r="3.5" fill="#2A2019" />
      <ellipse cx="29" cy="62" rx="5" ry="3" fill="#F29E95" opacity="0.7" />
      <ellipse cx="71" cy="62" rx="5" ry="3" fill="#F29E95" opacity="0.7" />
      <ellipse cx="50" cy="61" rx="4" ry="2.8" fill="#36281E" />
      <path d="M45 67 Q50 71 55 67" fill="none" stroke="#36281E" stroke-width="2.2" stroke-linecap="round" />
    </svg>`,
  }),
  Object.freeze({
    id: "cat",
    label: "Mèo kem",
    svg: `<svg viewBox="0 0 100 100" class="avatar-svg" xmlns="http://www.w3.org/2000/svg">
      <circle cx="50" cy="50" r="50" fill="#DCECF4" />
      <path d="M24 50 L27 22 L45 36 Z" fill="#FFF7E6" stroke="#2D2622" stroke-width="3" stroke-linejoin="round" />
      <path d="M76 50 L73 22 L55 36 Z" fill="#FFF7E6" stroke="#2D2622" stroke-width="3" stroke-linejoin="round" />
      <ellipse cx="50" cy="60" rx="31" ry="26" fill="#FFF7E6" stroke="#2D2622" stroke-width="3" />
      <path d="M44 35 L46 43 M50 34 L50 43 M56 35 L54 43" stroke="#E0B882" stroke-width="3" stroke-linecap="round" />
      <circle cx="37" cy="58" r="3.6" fill="#2A221F" />
      <circle cx="63" cy="58" r="3.6" fill="#2A221F" />
      <ellipse cx="29" cy="64" rx="5" ry="3" fill="#F7B3C2" opacity="0.8" />
      <ellipse cx="71" cy="64" rx="5" ry="3" fill="#F7B3C2" opacity="0.8" />
      <polygon points="47,62 53,62 50,65.5" fill="#E8889A" />
      <path d="M45 68 Q50 71.5 50 66 Q50 71.5 55 68" fill="none" stroke="#2D2622" stroke-width="2.1" stroke-linecap="round" />
    </svg>`,
  }),
  Object.freeze({
    id: "shiba",
    label: "Cún Shiba",
    svg: `<svg viewBox="0 0 100 100" class="avatar-svg" xmlns="http://www.w3.org/2000/svg">
      <circle cx="50" cy="50" r="50" fill="#E3ECD9" />
      <path d="M24 49 L29 22 L45 37 Z" fill="#E3A45B" stroke="#36281E" stroke-width="3" stroke-linejoin="round" />
      <path d="M76 49 L71 22 L55 37 Z" fill="#E3A45B" stroke="#36281E" stroke-width="3" stroke-linejoin="round" />
      <ellipse cx="50" cy="60" rx="31" ry="26" fill="#E3A45B" stroke="#36281E" stroke-width="3" />
      <path d="M23 64 C28 53 40 53 50 58 C60 53 72 53 77 64 C74 79 63 85 50 85 C37 85 26 79 23 64 Z" fill="#FFF8EE" />
      <circle cx="38" cy="49" r="3.2" fill="#FFF8EE" />
      <circle cx="62" cy="49" r="3.2" fill="#FFF8EE" />
      <circle cx="38" cy="57" r="3.4" fill="#2A2019" />
      <circle cx="62" cy="57" r="3.4" fill="#2A2019" />
      <ellipse cx="50" cy="63" rx="4" ry="2.8" fill="#2A2019" />
      <path d="M45 69 Q50 73 55 69" fill="none" stroke="#36281E" stroke-width="2.2" stroke-linecap="round" />
    </svg>`,
  }),
]);
