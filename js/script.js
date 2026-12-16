/* =========================================================
   Life Audit — Home Dashboard Logic (index.html)
   Supabase-backed Daily Check-in, Default Schedules,
   Due Reminders, Notes, Priorities, Todos & Calendar Switcher
   ========================================================= */

(() => {
  const ACCOUNT_KEY = "life_audit_account_v1";
  const SETTINGS_KEY = "life_audit_settings_v1";

  const WEEKDAYS_LONG_VI = [
    "Chủ Nhật",
    "Thứ Hai",
    "Thứ Ba",
    "Thứ Tư",
    "Thứ Năm",
    "Thứ Sáu",
    "Thứ Bảy"
  ];
  const WEEK_SHORT_MON_FIRST = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

  const REMINDER_LABELS = {
    quarterly: { text: "Quarterly", cls: "rlabel-quarterly" },
    "semi-annual": { text: "Semi-annual", cls: "rlabel-semi-annual" },
    annual: { text: "Annual", cls: "rlabel-annual" }
  };

  const NOTE_THEMES = [
    {
      cls: "note-sky",
      icon: `<svg width="34" height="34" viewBox="0 0 36 36" fill="none">
        <rect x="6" y="8" width="24" height="19" rx="4" fill="#FFFFFF" stroke="#5A96C8" stroke-width="1.6"/>
        <line x1="11" y1="14" x2="25" y2="14" stroke="#7CB2DF" stroke-width="2" stroke-linecap="round"/>
        <line x1="11" y1="19" x2="21" y2="19" stroke="#A6CCE9" stroke-width="2" stroke-linecap="round"/>
        <circle cx="24" cy="22" r="2.5" fill="#F2B85E"/>
      </svg>`
    },
    {
      cls: "note-lavender",
      icon: `<svg width="34" height="34" viewBox="0 0 36 36" fill="none">
        <rect x="7" y="7" width="16" height="21" rx="3.5" fill="#F4ECFF" stroke="#8C66BE" stroke-width="1.5"/>
        <rect x="13" y="10" width="16" height="19" rx="3.5" fill="#FFFFFF" stroke="#8C66BE" stroke-width="1.5"/>
        <line x1="17" y1="16" x2="25" y2="16" stroke="#9B77CE" stroke-width="1.8" stroke-linecap="round"/>
        <line x1="17" y1="21" x2="23" y2="21" stroke="#C4A9E8" stroke-width="1.8" stroke-linecap="round"/>
      </svg>`
    },
    {
      cls: "note-peach",
      icon: `<svg width="34" height="34" viewBox="0 0 36 36" fill="none">
        <rect x="7" y="6" width="19" height="23" rx="3.5" fill="#FFFFFF" stroke="#D28246" stroke-width="1.5"/>
        <path d="M11 13L13 15L16 11.5" stroke="#4D965C" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        <line x1="18.5" y1="13.5" x2="23" y2="13.5" stroke="#E09B63" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M11 20L13 22L16 18.5" stroke="#D28246" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        <line x1="18.5" y1="20.5" x2="22" y2="20.5" stroke="#EAB78C" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M23.5 25.5L29 20L31 22L25.5 27.5L22.5 28.5L23.5 25.5Z" fill="#E68A3C" stroke="#B66926" stroke-width="1.1"/>
      </svg>`
    },
    {
      cls: "note-sand",
      icon: `<svg width="34" height="34" viewBox="0 0 36 36" fill="none">
        <path d="M6 11C6 9.8 7 9 8.2 9.1C11.5 9.4 15.5 10.6 18 12.6C20.5 10.6 24.5 9.4 27.8 9.1C29 9 30 9.8 30 11V24.5C30 25.5 29.1 26.3 28.1 26.4C24.8 26.7 20.8 27.8 18 29.4C15.2 27.8 11.2 26.7 7.9 26.4C6.9 26.3 6 25.5 6 24.5V11Z" fill="#FFFFFF" stroke="#A68240" stroke-width="1.5" stroke-linejoin="round"/>
        <line x1="18" y1="12.6" x2="18" y2="29" stroke="#C29F5B" stroke-width="1.4"/>
        <rect x="23" y="10" width="3" height="9" rx="1" fill="#C95B7A"/>
      </svg>`
    },
    {
      cls: "note-mint",
      icon: `<svg width="34" height="34" viewBox="0 0 36 36" fill="none">
        <circle cx="18" cy="18" r="10.5" fill="#FFFFFF" stroke="#4D965C" stroke-width="1.6"/>
        <path d="M18 12V18L22 20.5" stroke="#4D965C" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="25.5" cy="10.5" r="3" fill="#82C994"/>
      </svg>`
    }
  ];

  const DEFAULT_NOTES = [
    { tag: "FOCUS", title: "", body: "" },
    { tag: "SÁCH HAY", title: "", body: "" },
    { tag: "WORK", title: "", body: "" },
    { tag: "TÀI CHÍNH", title: "", body: "" },
    { tag: "SỨC KHỎE", title: "", body: "" }
  ];

  const ICON_CHECK_WHITE = `
    <svg width="9" height="9" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M2 6.2L4.7 9L10 3.2" />
    </svg>
  `;

  const ICON_CHECK_BOX = `
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M3.2 8.4L6.4 11.6L12.8 4.8" />
    </svg>
  `;

  // Respect paper-fx setting
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    if (s.paperFx === false) document.body.classList.add("no-paper-fx");
  } catch (_) {
    // Ignore
  }

  // ---------------------------------------------------------
  // Date & Formatting Utilities
  // ---------------------------------------------------------
  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function dateKeyOf(dt) {
    return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
  }

  function parseDateKey(dateKey) {
    const [y, m, d] = String(dateKey).split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function getTodayMidnight() {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }

  function getTodayKey() {
    return dateKeyOf(getTodayMidnight());
  }

  function addDaysToKey(dateKey, delta) {
    const dt = parseDateKey(dateKey);
    dt.setDate(dt.getDate() + delta);
    return dateKeyOf(dt);
  }

  function formatDateVN(isoDate) {
    if (!isoDate || !isoDate.includes("-")) return isoDate || "";
    const [y, m, d] = isoDate.slice(0, 10).split("-");
    return `${d}/${m}/${y}`;
  }

  function toLocalDateKeyFromTimestamptz(ts) {
    if (!ts) return "";
    const str = String(ts).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    const d = new Date(str);
    if (Number.isNaN(d.getTime())) return str.slice(0, 10);
    return dateKeyOf(d);
  }

  function formatDbTimeToHHMM(dbTime) {
    if (!dbTime) return "";
    const match = String(dbTime).trim().match(/^(\d{2}:\d{2})/);
    return match ? match[1] : String(dbTime).trim();
  }

  function toDbTime(hhmm) {
    const trimmed = String(hhmm || "").trim();
    if (!trimmed) return null;
    if (/^\d{2}:\d{2}$/.test(trimmed)) return `${trimmed}:00`;
    return trimmed;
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

  const toastEl = document.getElementById("toast");
  let toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2400);
  }

  // ---------------------------------------------------------
  // Application State
  // ---------------------------------------------------------
  const urlParams = new URLSearchParams(window.location.search);
  const initialToday = getTodayMidnight();
  const initialTodayKey = dateKeyOf(initialToday);

  let currentUserId = null;
  let profileInfo = loadLocalProfileInfo();

  let selectedDateKey = initialTodayKey;
  let calViewYear = initialToday.getFullYear();
  let calViewMonth = initialToday.getMonth() + 1; // 1..12

  let dailyByDate = {}; // { ["YYYY-MM-DD"]: { daily_id, user_id, daily_date, is_default } }
  let activeDaily = null; // row from public.dailies for selectedDateKey, or null if not checked in
  let defaultSchedules = []; // template rows from public.schedules where daily_id IS NULL & monthly_id IS NULL

  let dueReminders = []; // reminders where reminder_date <= today & is_read = false
  let reminderIndex = 0;

  let notes = createEmptyTagNotes();
  let schedule = [];
  let daily = createEmptyDailyTodos();

  let editingNoteIdx = null;
  let editingScheduleId = null;
  let isCheckingIn = false;
  let dayLoadSeq = 0;
  const debounceTimers = new Map();

  function createEmptyTagNotes() {
    return DEFAULT_NOTES.map((n) => ({
      noteId: null,
      tag: n.tag,
      title: "",
      body: ""
    }));
  }

  function createEmptyDailyTodos() {
    return {
      priorities: [
        { todoId: null, text: "", done: false },
        { todoId: null, text: "", done: false },
        { todoId: null, text: "", done: false }
      ],
      todos: []
    };
  }

  function cloneDefaultSchedules() {
    return sortScheduleList(
      defaultSchedules.map((row, idx) => ({
        id: `tpl-${row.templateScheduleId ?? idx}`,
        scheduleId: null,
        dailyId: null,
        isTemplate: true,
        startTime: row.startTime,
        endTime: row.endTime,
        plan: row.plan,
        sub: row.sub,
        isDone: Boolean(row.isDone),
        label: row.label || null
      }))
    );
  }

  function scheduleDebounced(key, fn, delayMs = 10000) {
    if (debounceTimers.has(key)) {
      clearTimeout(debounceTimers.get(key));
    }
    debounceTimers.set(
      key,
      setTimeout(() => {
        debounceTimers.delete(key);
        fn();
      }, delayMs)
    );
  }

  function loadLocalProfileInfo() {
    let displayName = "Mỹ Đào Thị";
    let bio = "Mỗi ngày tiến bộ thêm 1% ✨";
    try {
      const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
      if (s.displayName) displayName = s.displayName;
    } catch (_) { }
    try {
      const a = JSON.parse(localStorage.getItem(ACCOUNT_KEY) || "{}");
      if (a.displayName) displayName = a.displayName;
      if (a.bio) bio = a.bio;
    } catch (_) { }
    return { displayName, bio };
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

  async function resolveCurrentAccount(db) {
    const userIdParam = urlParams.get("user_id");
    let query = db
      .from("accounts")
      .select("user_id, email, full_name, quote");

    if (userIdParam && !Number.isNaN(Number(userIdParam))) {
      query = query.eq("user_id", Number(userIdParam));
    } else {
      let cachedUserId = null;
      try {
        const acc = JSON.parse(localStorage.getItem(ACCOUNT_KEY) || "{}");
        if (acc && acc.userId != null && !Number.isNaN(Number(acc.userId))) {
          cachedUserId = Number(acc.userId);
        }
      } catch (_) { }

      if (cachedUserId != null) {
        query = query.eq("user_id", cachedUserId);
      } else {
        query = query.order("user_id", { ascending: true }).limit(1);
      }
    }

    const { data, error } = await query.maybeSingle();
    if (!error && data) {
      if (data.full_name) profileInfo.displayName = data.full_name;
      if (data.quote != null) profileInfo.bio = data.quote;
      return Number(data.user_id);
    }

    return userIdParam && !Number.isNaN(Number(userIdParam)) ? Number(userIdParam) : 1;
  }

  function normalizeReminderType(type) {
    const val = String(type || "").trim().toLowerCase();
    if (val === "quarterly" || val === "semi-annual" || val === "annual") return val;
    return "quarterly";
  }

  async function fetchDueRemindersFromSupabase(db, userId) {
    const today = getTodayMidnight();
    const endOfTodayIso = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate(),
      23,
      59,
      59,
      999
    ).toISOString();

    const { data, error } = await db
      .from("reminders")
      .select("reminder_id, user_id, title, type, reminder_date, is_read")
      .eq("user_id", userId)
      .eq("is_read", false)
      .lte("reminder_date", endOfTodayIso)
      .order("reminder_date", { ascending: true });

    if (error) throw error;

    return (Array.isArray(data) ? data : []).map((row) => ({
      id: String(row.reminder_id),
      reminderId: row.reminder_id,
      title: row.title || "",
      date: toLocalDateKeyFromTimestamptz(row.reminder_date),
      label: normalizeReminderType(row.type),
      read: Boolean(row.is_read)
    }));
  }

  async function fetchDefaultSchedulesFromSupabase(db) {
    const { data, error } = await db
      .from("schedules")
      .select("schedule_id, daily_id, monthly_id, start_time, end_time, plan, sub_plan, is_done, schedule_date, label")
      .is("daily_id", null)
      .is("monthly_id", null)
      .order("start_time", { ascending: true })
      .order("schedule_id", { ascending: true });

    if (error) throw error;

    return (Array.isArray(data) ? data : []).map((row) => ({
      templateScheduleId: row.schedule_id,
      startTime: formatDbTimeToHHMM(row.start_time),
      endTime: formatDbTimeToHHMM(row.end_time),
      plan: row.plan || "",
      sub: row.sub_plan || "",
      isDone: Boolean(row.is_done),
      label: row.label || null
    }));
  }

  async function fetchAllDailiesFromSupabase(db, userId) {
    const { data, error } = await db
      .from("dailies")
      .select("daily_id, user_id, daily_date, is_default, created_at")
      .eq("user_id", userId)
      .order("daily_date", { ascending: false });

    if (error) throw error;

    const map = {};
    (Array.isArray(data) ? data : []).forEach((row) => {
      if (!row.daily_date) return;
      const key = String(row.daily_date).slice(0, 10);
      if (!map[key]) {
        map[key] = row;
      }
    });
    return map;
  }

  async function fetchDailyRowForDate(db, userId, dateKey) {
    const { data, error } = await db
      .from("dailies")
      .select("daily_id, user_id, daily_date, is_default, created_at")
      .eq("user_id", userId)
      .eq("daily_date", dateKey)
      .order("daily_id", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    return data || null;
  }

  async function fetchCheckedInDayContents(db, dailyId) {
    const [notesRes, schedulesRes, todosRes] = await Promise.all([
      db
        .from("notes")
        .select("note_id, daily_id, monthly_id, tag, title, content, created_at")
        .eq("daily_id", dailyId)
        .is("monthly_id", null)
        .order("note_id", { ascending: true }),
      db
        .from("schedules")
        .select("schedule_id, daily_id, monthly_id, start_time, end_time, plan, sub_plan, is_done, schedule_date, label")
        .eq("daily_id", dailyId)
        .is("monthly_id", null)
        .order("start_time", { ascending: true })
        .order("schedule_id", { ascending: true }),
      db
        .from("todos")
        .select("todo_id, daily_id, monthly_id, title, is_done, is_top3, rank_top3, is_goal, created_at")
        .eq("daily_id", dailyId)
        .is("monthly_id", null)
        .order("todo_id", { ascending: true })
    ]);

    if (notesRes.error) throw notesRes.error;
    if (schedulesRes.error) throw schedulesRes.error;
    if (todosRes.error) throw todosRes.error;

    return {
      noteRows: Array.isArray(notesRes.data) ? notesRes.data : [],
      scheduleRows: Array.isArray(schedulesRes.data) ? schedulesRes.data : [],
      todoRows: Array.isArray(todosRes.data) ? todosRes.data : []
    };
  }

  function mapDbNotesToFiveSlots(noteRows) {
    const slots = createEmptyTagNotes();
    const assigned = new Set();

    // First pass: match saved notes by tag to DEFAULT_NOTES slots
    const unmatched = [];
    noteRows.forEach((row) => {
      const rowTag = String(row.tag || "").trim().toLowerCase();
      const idx = slots.findIndex(
        (s, i) => !assigned.has(i) && s.tag.toLowerCase() === rowTag
      );
      if (idx !== -1) {
        assigned.add(idx);
        slots[idx] = {
          noteId: row.note_id,
          tag: row.tag || slots[idx].tag,
          title: row.title || "",
          body: row.content || ""
        };
      } else {
        unmatched.push(row);
      }
    });

    // Second pass: place any remaining custom-tagged notes in free slots
    unmatched.forEach((row) => {
      const freeIdx = slots.findIndex((_, i) => !assigned.has(i));
      if (freeIdx !== -1) {
        assigned.add(freeIdx);
        slots[freeIdx] = {
          noteId: row.note_id,
          tag: row.tag || slots[freeIdx].tag,
          title: row.title || "",
          body: row.content || ""
        };
      }
    });

    return slots;
  }

  function mapDbSchedules(scheduleRows) {
    return sortScheduleList(
      scheduleRows.map((row) => ({
        id: String(row.schedule_id),
        scheduleId: row.schedule_id,
        dailyId: row.daily_id,
        isTemplate: false,
        startTime: formatDbTimeToHHMM(row.start_time),
        endTime: formatDbTimeToHHMM(row.end_time),
        plan: row.plan || "",
        sub: row.sub_plan || "",
        isDone: Boolean(row.is_done),
        label: row.label || null
      }))
    );
  }

  function mapDbTodos(todoRows) {
    const nextDaily = createEmptyDailyTodos();

    todoRows.forEach((row) => {
      if (row.is_top3) {
        let idx =
          row.rank_top3 != null && row.rank_top3 >= 1 && row.rank_top3 <= 3
            ? row.rank_top3 - 1
            : nextDaily.priorities.findIndex((p) => !p.text);
        if (idx < 0 || idx > 2) idx = 0;

        nextDaily.priorities[idx] = {
          todoId: row.todo_id,
          text: row.title || "",
          done: Boolean(row.is_done)
        };
      } else if (!row.is_goal) {
        nextDaily.todos.push({
          id: String(row.todo_id),
          todoId: row.todo_id,
          text: row.title || "",
          done: Boolean(row.is_done)
        });
      }
    });

    return nextDaily;
  }

  async function loadDayView(dateKey, { refreshDailyRow = true } = {}) {
    const seq = ++dayLoadSeq;
    selectedDateKey = dateKey;
    const pickedDt = parseDateKey(dateKey);
    calViewYear = pickedDt.getFullYear();
    calViewMonth = pickedDt.getMonth() + 1;

    try {
      const db = getSupabaseDb();
      let dailyRow = dailyByDate[dateKey] || null;

      if (refreshDailyRow && currentUserId != null) {
        dailyRow = await fetchDailyRowForDate(db, currentUserId, dateKey);
        if (seq !== dayLoadSeq) return;

        if (dailyRow) {
          dailyByDate[dateKey] = dailyRow;
        } else {
          delete dailyByDate[dateKey];
        }
      }

      activeDaily = dailyRow;

      if (activeDaily) {
        // Day ALREADY checked in -> load notes, schedules, todos by daily_id
        const { noteRows, scheduleRows, todoRows } = await fetchCheckedInDayContents(
          db,
          activeDaily.daily_id
        );
        if (seq !== dayLoadSeq) return;

        notes = mapDbNotesToFiveSlots(noteRows);
        schedule = mapDbSchedules(scheduleRows);
        daily = mapDbTodos(todoRows);
      } else {
        // Day NOT checked in yet:
        // - Notes: DEFAULT_NOTES tags only (no title & body)
        // - Schedules: default schedules (daily_id=NULL & monthly_id=NULL)
        // - Top 3 priorities & todos: empty
        notes = createEmptyTagNotes();
        schedule = cloneDefaultSchedules();
        daily = createEmptyDailyTodos();
      }
    } catch (err) {
      if (seq !== dayLoadSeq) return;
      console.error(`[Home] Lỗi khi tải dữ liệu ngày ${dateKey}:`, err);
      showToast("Không thể tải dữ liệu từ Supabase cho ngày đã chọn");
      activeDaily = dailyByDate[dateKey] || null;
      notes = createEmptyTagNotes();
      schedule = cloneDefaultSchedules();
      daily = createEmptyDailyTodos();
    }

    renderAll();
  }

  // ---------------------------------------------------------
  // Check-in Action (Insert dailies -> clone default schedules -> save todos/notes)
  // ---------------------------------------------------------
  async function handleCheckinClick() {
    if (isCheckingIn) return;

    const todayKey = getTodayKey();
    if (selectedDateKey > todayKey) {
      showToast("Không thể điểm danh cho ngày trong tương lai");
      return;
    }

    if (activeDaily) {
      showToast(`Bạn đã điểm danh ngày ${formatDateVN(selectedDateKey)} rồi ✓`);
      return;
    }

    if (currentUserId == null) {
      showToast("Chưa kết nối được tài khoản Supabase");
      return;
    }

    isCheckingIn = true;
    if (checkinTodayBtn) checkinTodayBtn.disabled = true;
    if (checkinBtnLabel) checkinBtnLabel.textContent = "Đang điểm danh...";

    try {
      const db = getSupabaseDb();
      const targetDateKey = selectedDateKey;

      // 1. Insert 1 row into public.dailies and get back daily_id
      const { data: insertedDaily, error: dailyError } = await db
        .from("dailies")
        .insert({
          user_id: currentUserId,
          daily_date: targetDateKey,
          is_default: false
        })
        .select("daily_id, user_id, daily_date, is_default, created_at")
        .single();

      if (dailyError) throw dailyError;

      const newDailyId = insertedDaily.daily_id;
      dailyByDate[targetDateKey] = insertedDaily;
      activeDaily = insertedDaily;

      // 2. Insert NEW rows into public.schedules based on default schedules
      //    (template rows with daily_id=NULL & monthly_id=NULL remain untouched)
      const sourceSchedules = schedule.length > 0 ? schedule : cloneDefaultSchedules();
      if (sourceSchedules.length > 0) {
        const schedulePayloads = sourceSchedules.map((row) => ({
          daily_id: newDailyId,
          monthly_id: null,
          start_time: toDbTime(row.startTime),
          end_time: toDbTime(row.endTime),
          plan: row.plan,
          sub_plan: row.sub || null,
          is_done: Boolean(row.isDone),
          schedule_date: targetDateKey,
          label: row.label || null
        }));

        const { data: insertedSchedules, error: scheduleError } = await db
          .from("schedules")
          .insert(schedulePayloads)
          .select("schedule_id, daily_id, monthly_id, start_time, end_time, plan, sub_plan, is_done, schedule_date, label");

        if (scheduleError) throw scheduleError;
        schedule = mapDbSchedules(Array.isArray(insertedSchedules) ? insertedSchedules : []);
      }

      // 3. Top 3 priorities & todos: if any data exists, insert with newDailyId
      const todoPayloads = [];
      daily.priorities.forEach((p, idx) => {
        const title = (p.text || "").trim();
        if (title) {
          todoPayloads.push({
            daily_id: newDailyId,
            monthly_id: null,
            title,
            is_done: Boolean(p.done),
            is_top3: true,
            rank_top3: idx + 1,
            is_goal: false
          });
        }
      });

      daily.todos.forEach((t) => {
        const title = (t.text || "").trim();
        if (title) {
          todoPayloads.push({
            daily_id: newDailyId,
            monthly_id: null,
            title,
            is_done: Boolean(t.done),
            is_top3: false,
            rank_top3: null,
            is_goal: false
          });
        }
      });

      if (todoPayloads.length > 0) {
        const { data: insertedTodos, error: todosError } = await db
          .from("todos")
          .insert(todoPayloads)
          .select("todo_id, daily_id, monthly_id, title, is_done, is_top3, rank_top3, is_goal");

        if (todosError) throw todosError;
        daily = mapDbTodos(Array.isArray(insertedTodos) ? insertedTodos : []);
      }

      // 4. If user already filled any Note card before check-in, save them with newDailyId
      const notePayloads = [];
      notes.forEach((n) => {
        if ((n.title || "").trim() || (n.body || "").trim()) {
          notePayloads.push({
            daily_id: newDailyId,
            monthly_id: null,
            tag: n.tag || null,
            title: (n.title || "").trim() || null,
            content: (n.body || "").trim() || null
          });
        }
      });

      if (notePayloads.length > 0) {
        const { data: insertedNotes, error: notesError } = await db
          .from("notes")
          .insert(notePayloads)
          .select("note_id, daily_id, monthly_id, tag, title, content");

        if (notesError) throw notesError;
        notes = mapDbNotesToFiveSlots(Array.isArray(insertedNotes) ? insertedNotes : []);
      }

      renderAll();
      showToast(`Tuyệt vời! Đã điểm danh ngày ${formatDateVN(targetDateKey)} 🔥`);
    } catch (err) {
      console.error("[Home] Lỗi khi thực hiện điểm danh:", err);
      showToast("Điểm danh thất bại, vui lòng thử lại!");
    } finally {
      isCheckingIn = false;
      if (checkinTodayBtn) checkinTodayBtn.disabled = false;
      renderHero();
    }
  }

  // ---------------------------------------------------------
  // Supabase Mutations for Checked-in Day (Notes, Schedules, Todos, Reminders)
  // ---------------------------------------------------------
  async function syncNoteToSupabase(dailyId, noteSlot) {
    if (!dailyId || !noteSlot) return;
    try {
      const db = getSupabaseDb();
      if (noteSlot.noteId != null) {
        const { error } = await db
          .from("notes")
          .update({
            tag: noteSlot.tag || null,
            title: noteSlot.title || null,
            content: noteSlot.body || null
          })
          .eq("note_id", noteSlot.noteId);
        if (error) throw error;
      } else {
        const { data, error } = await db
          .from("notes")
          .insert({
            daily_id: dailyId,
            monthly_id: null,
            tag: noteSlot.tag || null,
            title: noteSlot.title || null,
            content: noteSlot.body || null
          })
          .select("note_id")
          .single();
        if (error) throw error;
        if (data && data.note_id != null) {
          noteSlot.noteId = data.note_id;
        }
      }
    } catch (err) {
      console.error("[Home] Không thể lưu note lên Supabase:", err);
    }
  }

  async function createDailyScheduleInSupabase(dailyId, dateKey, item) {
    if (!dailyId || !item) return null;
    try {
      const db = getSupabaseDb();
      const { data, error } = await db
        .from("schedules")
        .insert({
          daily_id: dailyId,
          monthly_id: null,
          start_time: toDbTime(item.startTime),
          end_time: toDbTime(item.endTime),
          plan: item.plan,
          sub_plan: item.sub || null,
          is_done: Boolean(item.isDone),
          schedule_date: dateKey,
          label: item.label || null
        })
        .select("schedule_id, daily_id")
        .single();
      if (error) throw error;
      return data || null;
    } catch (err) {
      console.error("[Home] Không thể thêm lịch trình lên Supabase:", err);
      return null;
    }
  }

  async function updateDailyScheduleInSupabase(item) {
    if (!item || item.scheduleId == null || item.dailyId == null) return;
    try {
      const db = getSupabaseDb();
      const { error } = await db
        .from("schedules")
        .update({
          start_time: toDbTime(item.startTime),
          end_time: toDbTime(item.endTime),
          plan: item.plan,
          sub_plan: item.sub || null,
          is_done: Boolean(item.isDone)
        })
        .eq("schedule_id", item.scheduleId)
        .eq("daily_id", item.dailyId);
      if (error) throw error;
    } catch (err) {
      console.error("[Home] Không thể cập nhật lịch trình trên Supabase:", err);
    }
  }

  async function deleteDailyScheduleInSupabase(item) {
    if (!item || item.scheduleId == null || item.dailyId == null) return;
    try {
      const db = getSupabaseDb();
      const { error } = await db
        .from("schedules")
        .delete()
        .eq("schedule_id", item.scheduleId)
        .eq("daily_id", item.dailyId);
      if (error) throw error;
    } catch (err) {
      console.error("[Home] Không thể xóa lịch trình trên Supabase:", err);
    }
  }

  async function syncDailyPriorityToSupabase(dailyId, idx, slot) {
    if (!dailyId || !slot) return;
    const trimmed = (slot.text || "").trim();
    try {
      const db = getSupabaseDb();
      if (slot.todoId != null) {
        if (!trimmed) {
          const oldId = slot.todoId;
          slot.todoId = null;
          const { error } = await db.from("todos").delete().eq("todo_id", oldId);
          if (error) throw error;
        } else {
          const { error } = await db
            .from("todos")
            .update({
              title: trimmed,
              is_done: Boolean(slot.done),
              is_top3: true,
              rank_top3: idx + 1,
              is_goal: false
            })
            .eq("todo_id", slot.todoId);
          if (error) throw error;
        }
      } else if (trimmed) {
        const { data, error } = await db
          .from("todos")
          .insert({
            daily_id: dailyId,
            monthly_id: null,
            title: trimmed,
            is_done: Boolean(slot.done),
            is_top3: true,
            rank_top3: idx + 1,
            is_goal: false
          })
          .select("todo_id")
          .single();
        if (error) throw error;
        if (data && data.todo_id != null) {
          slot.todoId = data.todo_id;
        }
      }
    } catch (err) {
      console.error("[Home] Không thể đồng bộ Top 3 Priority lên Supabase:", err);
    }
  }

  async function createDailyTodoInSupabase(dailyId, todoItem) {
    if (!dailyId || !todoItem) return null;
    try {
      const db = getSupabaseDb();
      const { data, error } = await db
        .from("todos")
        .insert({
          daily_id: dailyId,
          monthly_id: null,
          title: todoItem.text,
          is_done: Boolean(todoItem.done),
          is_top3: false,
          rank_top3: null,
          is_goal: false
        })
        .select("todo_id")
        .single();
      if (error) throw error;
      return data ? data.todo_id : null;
    } catch (err) {
      console.error("[Home] Không thể thêm todo lên Supabase:", err);
      return null;
    }
  }

  async function updateDailyTodoInSupabase(todoId, fields) {
    if (todoId == null) return;
    try {
      const db = getSupabaseDb();
      const { error } = await db
        .from("todos")
        .update(fields)
        .eq("todo_id", todoId);
      if (error) throw error;
    } catch (err) {
      console.error("[Home] Không thể cập nhật todo trên Supabase:", err);
    }
  }

  async function deleteDailyTodoInSupabase(todoId) {
    if (todoId == null) return;
    try {
      const db = getSupabaseDb();
      const { error } = await db
        .from("todos")
        .delete()
        .eq("todo_id", todoId);
      if (error) throw error;
    } catch (err) {
      console.error("[Home] Không thể xóa todo trên Supabase:", err);
    }
  }

  async function markReminderReadInSupabase(reminderId) {
    if (reminderId == null) return;
    try {
      const db = getSupabaseDb();
      const { error } = await db
        .from("reminders")
        .update({ is_read: true })
        .eq("reminder_id", reminderId);
      if (error) throw error;
    } catch (err) {
      console.error("[Home] Không thể đánh dấu đã đọc reminder trên Supabase:", err);
    }
  }

  // ---------------------------------------------------------
  // 1. Hero Header + Calendar Switcher
  // ---------------------------------------------------------
  const heroGreeting = document.getElementById("heroGreeting");
  const heroMotto = document.getElementById("heroMotto");
  const miniDateCardBtn = document.getElementById("miniDateCardBtn");
  const heroDateMonth = document.getElementById("heroDateMonth");
  const heroDateDay = document.getElementById("heroDateDay");
  const heroDateWeekday = document.getElementById("heroDateWeekday");
  const streakDaysCount = document.getElementById("streakDaysCount");
  const weekDaysRow = document.getElementById("weekDaysRow");
  const weekCheckinCount = document.getElementById("weekCheckinCount");
  const checkinTodayBtn = document.getElementById("checkinTodayBtn");
  const checkinBtnLabel = document.getElementById("checkinBtnLabel");

  // Calendar Switcher DOM
  const homeCalendarSwitcher = document.getElementById("homeCalendarSwitcher");
  const prevDayBtn = document.getElementById("prevDayBtn");
  const nextDayBtn = document.getElementById("nextDayBtn");
  const calendarPickerBtn = document.getElementById("calendarPickerBtn");
  const calendarPickerLabel = document.getElementById("calendarPickerLabel");
  const goTodayBtn = document.getElementById("goTodayBtn");
  const homeCalendarPopover = document.getElementById("homeCalendarPopover");
  const calPopPrevMonth = document.getElementById("calPopPrevMonth");
  const calPopNextMonth = document.getElementById("calPopNextMonth");
  const calPopMonthTitle = document.getElementById("calPopMonthTitle");
  const calPopDaysGrid = document.getElementById("calPopDaysGrid");
  const calPopTodayBtn = document.getElementById("calPopTodayBtn");

  function getCurrentWeekDates() {
    const todayMidnight = getTodayMidnight();
    const jsDay = todayMidnight.getDay(); // 0=Sun..6=Sat
    const mondayOffset = jsDay === 0 ? -6 : 1 - jsDay;
    const monday = new Date(todayMidnight);
    monday.setDate(todayMidnight.getDate() + mondayOffset);

    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      days.push({
        label: WEEK_SHORT_MON_FIRST[i],
        date: d,
        key: dateKeyOf(d),
        isToday: d.getTime() === todayMidnight.getTime(),
        isFuture: d.getTime() > todayMidnight.getTime()
      });
    }
    return { todayMidnight, todayKey: dateKeyOf(todayMidnight), days };
  }

  function computeStreak(todayMidnight) {
    let streak = 0;
    const cursor = new Date(todayMidnight);
    if (!dailyByDate[dateKeyOf(cursor)]) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (dailyByDate[dateKeyOf(cursor)]) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }

  function renderCalendarPopover() {
    if (!calPopDaysGrid || !calPopMonthTitle) return;
    const todayMidnight = getTodayMidnight();
    const todayKey = dateKeyOf(todayMidnight);

    calPopMonthTitle.textContent = `Tháng ${calViewMonth}, ${calViewYear}`;

    const isAtCurrentMonth =
      calViewYear > todayMidnight.getFullYear() ||
      (calViewYear === todayMidnight.getFullYear() && calViewMonth >= todayMidnight.getMonth() + 1);
    if (calPopNextMonth) calPopNextMonth.disabled = isAtCurrentMonth;

    const firstJsDay = new Date(calViewYear, calViewMonth - 1, 1).getDay(); // 0=Sun..6=Sat
    const mondayStartOffset = firstJsDay === 0 ? 6 : firstJsDay - 1;
    const daysInMonth = new Date(calViewYear, calViewMonth, 0).getDate();

    let html = "";
    for (let i = 0; i < mondayStartOffset; i++) {
      html += `<span class="cal-day-empty" aria-hidden="true"></span>`;
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${calViewYear}-${pad2(calViewMonth)}-${pad2(d)}`;
      const isFuture = key > todayKey;
      const isToday = key === todayKey;
      const isSelected = key === selectedDateKey;
      const isCheckedIn = Boolean(dailyByDate[key]);

      const classes = ["cal-day-btn"];
      if (isToday) classes.push("is-today");
      if (isSelected) classes.push("is-selected");
      if (isCheckedIn) classes.push("is-checked-in");

      const statusTitle = isCheckedIn
        ? `${formatDateVN(key)} · Đã điểm danh`
        : isToday
          ? `${formatDateVN(key)} · Hôm nay`
          : formatDateVN(key);

      html += `
        <button
          type="button"
          class="${classes.join(" ")}"
          data-cal-date="${key}"
          title="${escapeHtml(statusTitle)}"
          ${isFuture ? "disabled" : ""}
        >${d}</button>
      `;
    }

    calPopDaysGrid.innerHTML = html;
  }

  function openCalendarPopover() {
    if (!homeCalendarPopover) return;
    const dt = parseDateKey(selectedDateKey);
    calViewYear = dt.getFullYear();
    calViewMonth = dt.getMonth() + 1;
    renderCalendarPopover();
    homeCalendarPopover.hidden = false;
    calendarPickerBtn?.setAttribute("aria-expanded", "true");
  }

  function closeCalendarPopover() {
    if (!homeCalendarPopover) return;
    homeCalendarPopover.hidden = true;
    calendarPickerBtn?.setAttribute("aria-expanded", "false");
  }

  function renderHero() {
    const { todayMidnight, todayKey, days } = getCurrentWeekDates();
    const viewingDate = parseDateKey(selectedDateKey);
    const isViewingToday = selectedDateKey === todayKey;

    heroGreeting.textContent = `Chào ${profileInfo.displayName},`;
    heroMotto.textContent = profileInfo.bio;

    heroDateMonth.textContent = `Tháng ${viewingDate.getMonth() + 1}`;
    heroDateDay.textContent = String(viewingDate.getDate());
    heroDateWeekday.textContent = WEEKDAYS_LONG_VI[viewingDate.getDay()];
    miniDateCardBtn?.classList.toggle("is-past", !isViewingToday);

    // Calendar switcher controls
    if (calendarPickerLabel) {
      calendarPickerLabel.textContent = isViewingToday
        ? `Hôm nay · ${formatDateVN(selectedDateKey)}`
        : formatDateVN(selectedDateKey);
    }
    calendarPickerBtn?.classList.toggle("is-past", !isViewingToday);
    if (nextDayBtn) nextDayBtn.disabled = selectedDateKey >= todayKey;
    if (goTodayBtn) goTodayBtn.hidden = isViewingToday;

    if (homeCalendarPopover && !homeCalendarPopover.hidden) {
      renderCalendarPopover();
    }

    let weekCount = 0;
    weekDaysRow.innerHTML = days
      .map((item) => {
        const isChecked = Boolean(dailyByDate[item.key]);
        const isViewing = item.key === selectedDateKey;
        if (isChecked) weekCount++;

        let dotHtml = `<span class="week-day-dot dot-future"></span>`;
        if (isChecked) {
          dotHtml = `<span class="week-day-dot dot-checked">${ICON_CHECK_WHITE}</span>`;
        } else if (item.isToday) {
          dotHtml = `<span class="week-day-dot dot-today"></span>`;
        }

        const classes = ["week-day-slot"];
        if (isChecked) classes.push("is-checked");
        if (item.isToday) classes.push("is-today");
        if (isViewing) classes.push("is-viewing");

        return `
          <button
            type="button"
            class="${classes.join(" ")}"
            data-checkin-key="${item.key}"
            title="${item.label} (${formatDateVN(item.key)})${isChecked ? " · Đã điểm danh" : ""}"
            aria-pressed="${isChecked}"
            ${item.isFuture ? "disabled" : ""}
          >
            <span class="week-day-label">${item.label}</span>
            ${dotHtml}
          </button>
        `;
      })
      .join("");

    const streak = computeStreak(todayMidnight);
    streakDaysCount.textContent = `${streak} ngày`;
    weekCheckinCount.textContent = `${weekCount}/7 ngày`;

    const isSelectedCheckedIn = Boolean(dailyByDate[selectedDateKey]);
    checkinTodayBtn.classList.toggle("checked-today", isSelectedCheckedIn);
    if (!isCheckingIn) {
      checkinBtnLabel.textContent = isSelectedCheckedIn ? "Đã điểm danh ✓" : "Điểm danh";
    }
  }

  checkinTodayBtn?.addEventListener("click", handleCheckinClick);

  weekDaysRow?.addEventListener("click", (e) => {
    const slot = e.target.closest("[data-checkin-key]");
    if (!slot || slot.disabled) return;
    const key = slot.dataset.checkinKey;
    if (!key || key > getTodayKey()) return;
    closeCalendarPopover();
    loadDayView(key);
  });

  calendarPickerBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (homeCalendarPopover.hidden) {
      openCalendarPopover();
    } else {
      closeCalendarPopover();
    }
  });

  miniDateCardBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (homeCalendarPopover.hidden) {
      openCalendarPopover();
    } else {
      closeCalendarPopover();
    }
  });

  prevDayBtn?.addEventListener("click", () => {
    closeCalendarPopover();
    loadDayView(addDaysToKey(selectedDateKey, -1));
  });

  nextDayBtn?.addEventListener("click", () => {
    const nextKey = addDaysToKey(selectedDateKey, 1);
    if (nextKey > getTodayKey()) return;
    closeCalendarPopover();
    loadDayView(nextKey);
  });

  goTodayBtn?.addEventListener("click", () => {
    closeCalendarPopover();
    loadDayView(getTodayKey());
  });

  calPopTodayBtn?.addEventListener("click", () => {
    closeCalendarPopover();
    loadDayView(getTodayKey());
  });

  calPopPrevMonth?.addEventListener("click", (e) => {
    e.stopPropagation();
    calViewMonth--;
    if (calViewMonth < 1) {
      calViewMonth = 12;
      calViewYear--;
    }
    renderCalendarPopover();
  });

  calPopNextMonth?.addEventListener("click", (e) => {
    e.stopPropagation();
    const today = getTodayMidnight();
    if (
      calViewYear > today.getFullYear() ||
      (calViewYear === today.getFullYear() && calViewMonth >= today.getMonth() + 1)
    ) {
      return;
    }
    calViewMonth++;
    if (calViewMonth > 12) {
      calViewMonth = 1;
      calViewYear++;
    }
    renderCalendarPopover();
  });

  calPopDaysGrid?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-cal-date]");
    if (!btn || btn.disabled) return;
    const pickedKey = btn.dataset.calDate;
    closeCalendarPopover();
    loadDayView(pickedKey);
  });

  homeCalendarPopover?.addEventListener("click", (e) => {
    e.stopPropagation();
  });

  // ---------------------------------------------------------
  // 2. Reminder Banner (reminder_date <= today & is_read = false)
  // ---------------------------------------------------------
  const homeReminderMeta = document.getElementById("homeReminderMeta");
  const homeReminderTitle = document.getElementById("homeReminderTitle");
  const nextReminderBtn = document.getElementById("nextReminderBtn");
  const reminderMoreBtn = document.getElementById("reminderMoreBtn");
  const reminderMoreMenu = document.getElementById("reminderMoreMenu");
  const bannerMarkReadBtn = document.getElementById("bannerMarkReadBtn");

  function renderReminderBanner() {
    if (dueReminders.length === 0) {
      homeReminderMeta.textContent = "Nhắc nhở";
      homeReminderTitle.textContent = "Không có nhắc nhở nào đến hạn hôm nay";
      nextReminderBtn.hidden = true;
      bannerMarkReadBtn.hidden = true;
      return;
    }

    if (reminderIndex >= dueReminders.length) reminderIndex = 0;
    const current = dueReminders[reminderIndex];
    const meta = REMINDER_LABELS[current.label] || REMINDER_LABELS.quarterly;

    homeReminderMeta.innerHTML = `
      <span>Nhắc nhở</span>
      <span class="reminder-label-pill ${meta.cls}">${meta.text}</span>
      <span>${escapeHtml(formatDateVN(current.date))}</span>
      ${dueReminders.length > 1 ? `<span>(${reminderIndex + 1}/${dueReminders.length})</span>` : ""}
    `;
    homeReminderTitle.textContent = `${current.title} • ${formatDateVN(current.date)}`;

    nextReminderBtn.hidden = dueReminders.length <= 1;
    bannerMarkReadBtn.hidden = false;
    bannerMarkReadBtn.textContent = "Đánh dấu đã đọc";
  }

  nextReminderBtn?.addEventListener("click", () => {
    if (dueReminders.length <= 1) return;
    reminderIndex = (reminderIndex + 1) % dueReminders.length;
    renderReminderBanner();
  });

  reminderMoreBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    const nextHidden = !reminderMoreMenu.hidden;
    reminderMoreMenu.hidden = nextHidden;
    reminderMoreBtn.setAttribute("aria-expanded", String(!nextHidden));
  });

  bannerMarkReadBtn?.addEventListener("click", async () => {
    const current = dueReminders[reminderIndex];
    if (!current) return;

    dueReminders = dueReminders.filter((r) => r.id !== current.id);
    reminderMoreMenu.hidden = true;
    reminderIndex = 0;
    renderReminderBanner();
    showToast(`Đã đánh dấu đã đọc "${current.title}"`);

    await markReminderReadInSupabase(current.reminderId);
  });

  document.addEventListener("click", (e) => {
    if (reminderMoreMenu && !reminderMoreMenu.hidden) {
      reminderMoreMenu.hidden = true;
      reminderMoreBtn?.setAttribute("aria-expanded", "false");
    }
    if (
      homeCalendarPopover &&
      !homeCalendarPopover.hidden &&
      !homeCalendarSwitcher?.contains(e.target) &&
      !miniDateCardBtn?.contains(e.target)
    ) {
      closeCalendarPopover();
    }
  });

  // ---------------------------------------------------------
  // 3. 5 Pastel Notes Cards
  // ---------------------------------------------------------
  const homeNotesGrid = document.getElementById("homeNotesGrid");
  const homeNoteModal = document.getElementById("homeNoteModal");
  const homeNoteForm = document.getElementById("homeNoteForm");
  const noteTagInput = document.getElementById("noteTagInput");
  const noteTitleInput = document.getElementById("noteTitleInput");
  const noteBodyInput = document.getElementById("noteBodyInput");

  function renderNotes() {
    homeNotesGrid.innerHTML = notes
      .map((note, idx) => {
        const theme = NOTE_THEMES[idx % NOTE_THEMES.length];
        const titleHtml = note.title
          ? `<h3 class="home-note-title">${escapeHtml(note.title)}</h3>`
          : "";
        const bodyHtml = note.body
          ? `<p class="home-note-body">${escapeHtml(note.body)}</p>`
          : "";

        return `
          <button type="button" class="home-note-card ${theme.cls}" data-note-idx="${idx}">
            <span class="home-note-tape" aria-hidden="true"></span>
            <div>
              <span class="home-note-tag">${escapeHtml(note.tag || `NOTE 0${idx + 1}`)}</span>
              ${titleHtml}
              ${bodyHtml}
            </div>
            <div class="home-note-visual" aria-hidden="true">
              <span class="home-note-halo">${theme.icon}</span>
            </div>
          </button>
        `;
      })
      .join("");
  }

  homeNotesGrid?.addEventListener("click", (e) => {
    const card = e.target.closest("[data-note-idx]");
    if (!card) return;
    editingNoteIdx = parseInt(card.dataset.noteIdx, 10);
    const note = notes[editingNoteIdx];
    if (!note) return;

    noteTagInput.value = note.tag || "";
    noteTitleInput.value = note.title || "";
    noteBodyInput.value = note.body || "";
    homeNoteModal.hidden = false;
    setTimeout(() => noteTitleInput.focus(), 40);
  });

  homeNoteForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (editingNoteIdx === null) return;
    const title = noteTitleInput.value.trim();
    if (!title) return;

    const existing = notes[editingNoteIdx] || { noteId: null };
    const updatedSlot = {
      noteId: existing.noteId ?? null,
      tag: noteTagInput.value.trim() || DEFAULT_NOTES[editingNoteIdx]?.tag || `NOTE 0${editingNoteIdx + 1}`,
      title,
      body: noteBodyInput.value.trim()
    };

    notes[editingNoteIdx] = updatedSlot;
    renderNotes();
    homeNoteModal.hidden = true;
    editingNoteIdx = null;

    if (activeDaily) {
      syncNoteToSupabase(activeDaily.daily_id, updatedSlot);
      showToast("Đã cập nhật ghi chú!");
    } else {
      showToast("Đã ghi tạm — bấm Điểm danh để lưu lên hệ thống");
    }
  });

  // ---------------------------------------------------------
  // 4. Daily Planner Schedule Table
  // ---------------------------------------------------------
  const scheduleRowsEl = document.getElementById("scheduleRows");
  const addScheduleRowBtn = document.getElementById("addScheduleRowBtn");
  const scheduleModal = document.getElementById("scheduleModal");
  const scheduleModalTitle = document.getElementById("scheduleModalTitle");
  const scheduleForm = document.getElementById("scheduleForm");
  const scheduleStartTimeInput = document.getElementById("scheduleStartTimeInput");
  const scheduleEndTimeInput = document.getElementById("scheduleEndTimeInput");
  const schedulePlanInput = document.getElementById("schedulePlanInput");
  const scheduleSubInput = document.getElementById("scheduleSubInput");
  const deleteScheduleRowBtn = document.getElementById("deleteScheduleRowBtn");

  function sortScheduleList(list) {
    return [...list].sort((a, b) => {
      const cmpStart = (a.startTime || "").localeCompare(b.startTime || "");
      if (cmpStart !== 0) return cmpStart;
      return (a.endTime || "").localeCompare(b.endTime || "");
    });
  }

  function formatTime12Part(hhmm) {
    if (!hhmm || !hhmm.includes(":")) return { text: hhmm || "", period: "" };
    const [h24, m] = hhmm.split(":").map(Number);
    const period = h24 >= 12 ? "pm" : "am";
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return { text: `${h12}:${pad2(m)}`, period };
  }

  function formatScheduleRange(startTime, endTime) {
    if (!startTime && !endTime) return "—";
    if (!endTime || startTime === endTime) {
      const s = formatTime12Part(startTime);
      return `${s.text} ${s.period}`;
    }
    const s = formatTime12Part(startTime);
    const e = formatTime12Part(endTime);
    if (s.period === e.period) {
      return `${s.text} - ${e.text} ${e.period}`;
    }
    return `${s.text} ${s.period} - ${e.text} ${e.period}`;
  }

  function renderSchedule() {
    if (schedule.length === 0) {
      scheduleRowsEl.innerHTML = `
        <div class="schedule-row">
          <div class="schedule-cell-time">—</div>
          <div class="schedule-cell-plan"><span class="schedule-plan-sub">Bấm "+ Thêm" để tạo khung giờ đầu tiên</span></div>
        </div>
      `;
      return;
    }

    scheduleRowsEl.innerHTML = schedule
      .map(
        (row) => `
        <div class="schedule-row" data-schedule-id="${escapeHtml(row.id)}" title="Bấm để chỉnh sửa khung giờ">
          <div class="schedule-cell-time">${escapeHtml(formatScheduleRange(row.startTime, row.endTime))}</div>
          <div class="schedule-cell-plan">
            <span class="schedule-plan-main">${escapeHtml(row.plan)}</span>
            ${row.sub ? `<span class="schedule-plan-sub">${escapeHtml(row.sub)}</span>` : ""}
          </div>
        </div>
      `
      )
      .join("");
  }

  addScheduleRowBtn?.addEventListener("click", () => {
    editingScheduleId = null;
    scheduleModalTitle.textContent = "Thêm khung giờ mới";
    scheduleStartTimeInput.value = "08:00";
    scheduleEndTimeInput.value = "09:00";
    schedulePlanInput.value = "";
    scheduleSubInput.value = "";
    deleteScheduleRowBtn.hidden = true;
    scheduleModal.hidden = false;
    setTimeout(() => scheduleStartTimeInput.focus(), 40);
  });

  scheduleRowsEl?.addEventListener("click", (e) => {
    const rowEl = e.target.closest("[data-schedule-id]");
    if (!rowEl) return;
    const item = schedule.find((r) => r.id === rowEl.dataset.scheduleId);
    if (!item) return;

    editingScheduleId = item.id;
    scheduleModalTitle.textContent = "Sửa khung giờ";
    scheduleStartTimeInput.value = item.startTime || "08:00";
    scheduleEndTimeInput.value = item.endTime || "09:00";
    schedulePlanInput.value = item.plan;
    scheduleSubInput.value = item.sub || "";
    deleteScheduleRowBtn.hidden = false;
    scheduleModal.hidden = false;
    setTimeout(() => scheduleStartTimeInput.focus(), 40);
  });

  scheduleForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const startTime = scheduleStartTimeInput.value;
    const endTime = scheduleEndTimeInput.value;
    const plan = schedulePlanInput.value.trim();
    const sub = scheduleSubInput.value.trim();

    if (!startTime || !endTime || !plan) {
      showToast("Vui lòng chọn đầy đủ khung giờ và kế hoạch");
      return;
    }

    if (endTime <= startTime) {
      showToast("Giờ kết thúc phải lớn hơn giờ bắt đầu");
      scheduleEndTimeInput.focus();
      return;
    }

    if (editingScheduleId) {
      const item = schedule.find((r) => r.id === editingScheduleId);
      if (item) {
        item.startTime = startTime;
        item.endTime = endTime;
        item.plan = plan;
        item.sub = sub;
        if (activeDaily && item.scheduleId != null && item.dailyId != null) {
          updateDailyScheduleInSupabase(item);
        }
      }
      showToast(activeDaily ? "Đã cập nhật khung giờ!" : "Đã sửa tạm — bấm Điểm danh để lưu ngày này");
    } else {
      const newItem = {
        id: `sch-${Date.now()}`,
        scheduleId: null,
        dailyId: activeDaily ? activeDaily.daily_id : null,
        isTemplate: !activeDaily,
        startTime,
        endTime,
        plan,
        sub,
        isDone: false,
        label: null
      };
      schedule.push(newItem);

      if (activeDaily) {
        const targetDailyId = activeDaily.daily_id;
        const targetDateKey = selectedDateKey;
        createDailyScheduleInSupabase(targetDailyId, targetDateKey, newItem).then((inserted) => {
          if (inserted && inserted.schedule_id != null) {
            newItem.scheduleId = inserted.schedule_id;
            newItem.dailyId = inserted.daily_id;
            newItem.id = String(inserted.schedule_id);
            renderSchedule();
          }
        });
        showToast("Đã thêm khung giờ mới!");
      } else {
        showToast("Đã thêm tạm — bấm Điểm danh để lưu ngày này");
      }
    }

    schedule = sortScheduleList(schedule);
    renderSchedule();
    scheduleModal.hidden = true;
    editingScheduleId = null;
  });

  deleteScheduleRowBtn?.addEventListener("click", () => {
    if (!editingScheduleId) return;
    const target = schedule.find((r) => r.id === editingScheduleId);
    if (target && activeDaily && target.scheduleId != null && target.dailyId != null) {
      deleteDailyScheduleInSupabase(target);
    }
    schedule = schedule.filter((r) => r.id !== editingScheduleId);
    renderSchedule();
    scheduleModal.hidden = true;
    editingScheduleId = null;
    showToast("Đã xóa khung giờ");
  });

  // ---------------------------------------------------------
  // 5. Right Stack: Top 3 Priorities + To-do list
  // ---------------------------------------------------------
  const homePrioritiesList = document.getElementById("homePrioritiesList");
  const homePrioritiesPill = document.getElementById("homePrioritiesPill");
  const homeAddTodoForm = document.getElementById("homeAddTodoForm");
  const homeNewTodoInput = document.getElementById("homeNewTodoInput");
  const homeTodosList = document.getElementById("homeTodosList");
  const homeTodosPill = document.getElementById("homeTodosPill");

  function renderHomePriorities() {
    const placeholders = [
      "Ưu tiên quan trọng #1 hôm nay...",
      "Ưu tiên quan trọng #2 hôm nay...",
      "Ưu tiên quan trọng #3 hôm nay..."
    ];

    const doneCount = daily.priorities.filter((p) => p.done && p.text.trim()).length;
    homePrioritiesPill.textContent = `${doneCount}/3 xong`;

    homePrioritiesList.innerHTML = daily.priorities
      .map(
        (item, idx) => `
        <div class="priority-row ${item.done ? "is-done" : ""}">
          <span class="priority-rank">0${idx + 1}</span>
          <button
            type="button"
            class="check-circle-btn check-pink ${item.done ? "checked" : ""}"
            data-home-toggle-priority="${idx}"
            aria-pressed="${item.done}"
            aria-label="Đánh dấu ưu tiên ${idx + 1}"
          >${ICON_CHECK_BOX}</button>
          <input
            type="text"
            class="priority-input"
            data-home-priority-input="${idx}"
            value="${escapeHtml(item.text)}"
            placeholder="${placeholders[idx]}"
            maxlength="100"
          />
        </div>
      `
      )
      .join("");
  }

  function renderHomeTodos() {
    const doneCount = daily.todos.filter((t) => t.done).length;
    homeTodosPill.textContent = `${doneCount}/${daily.todos.length} xong`;

    if (daily.todos.length === 0) {
      homeTodosList.innerHTML = `<li class="checklist-empty-msg">Chưa có công việc nào cho ngày này. Thêm việc đầu tiên nhé!</li>`;
      return;
    }

    homeTodosList.innerHTML = daily.todos
      .map(
        (todo) => `
        <li class="checklist-item-row ${todo.done ? "is-done" : ""}">
          <button
            type="button"
            class="check-circle-btn check-sage ${todo.done ? "checked" : ""}"
            data-home-toggle-todo="${escapeHtml(todo.id)}"
            aria-pressed="${todo.done}"
            aria-label="Đánh dấu công việc"
          >${ICON_CHECK_BOX}</button>
          <input
            type="text"
            class="checklist-item-text"
            data-home-edit-todo="${escapeHtml(todo.id)}"
            value="${escapeHtml(todo.text)}"
            maxlength="120"
            aria-label="Nội dung công việc"
          />
          <button
            type="button"
            class="checklist-del-btn"
            data-home-del-todo="${escapeHtml(todo.id)}"
            title="Xóa"
            aria-label="Xóa công việc"
          >×</button>
        </li>
      `
      )
      .join("");
  }

  homePrioritiesList?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-home-toggle-priority]");
    if (!btn) return;
    const idx = parseInt(btn.dataset.homeTogglePriority, 10);
    const slot = daily.priorities[idx];
    if (!slot) return;

    slot.done = !slot.done;
    renderHomePriorities();

    if (activeDaily) {
      syncDailyPriorityToSupabase(activeDaily.daily_id, idx, slot);
    }
  });

  homePrioritiesList?.addEventListener("input", (e) => {
    const inp = e.target.closest("[data-home-priority-input]");
    if (!inp) return;
    const idx = parseInt(inp.dataset.homePriorityInput, 10);
    const slot = daily.priorities[idx];
    if (!slot) return;

    slot.text = inp.value;
    const doneCount = daily.priorities.filter((p) => p.done && p.text.trim()).length;
    homePrioritiesPill.textContent = `${doneCount}/3 xong`;

    if (activeDaily) {
      const targetDailyId = activeDaily.daily_id;
      scheduleDebounced(`home-priority-${targetDailyId}-${idx}`, () => {
        syncDailyPriorityToSupabase(targetDailyId, idx, slot);
      });
    }
  });

  homeAddTodoForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = homeNewTodoInput.value.trim();
    if (!text) return;

    const newTodo = {
      id: `ht-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      todoId: null,
      text,
      done: false
    };
    daily.todos.unshift(newTodo);
    homeNewTodoInput.value = "";
    renderHomeTodos();

    if (activeDaily) {
      const targetDailyId = activeDaily.daily_id;
      createDailyTodoInSupabase(targetDailyId, newTodo).then((todoId) => {
        if (todoId != null) {
          newTodo.todoId = todoId;
          newTodo.id = String(todoId);
          renderHomeTodos();
        }
      });
      showToast("Đã thêm việc mới!");
    } else {
      showToast("Đã thêm tạm — bấm Điểm danh để lưu lên hệ thống");
    }
  });

  homeTodosList?.addEventListener("click", (e) => {
    const toggleBtn = e.target.closest("[data-home-toggle-todo]");
    if (toggleBtn) {
      const item = daily.todos.find((t) => t.id === toggleBtn.dataset.homeToggleTodo);
      if (item) {
        item.done = !item.done;
        renderHomeTodos();
        if (activeDaily && item.todoId != null) {
          updateDailyTodoInSupabase(item.todoId, { is_done: item.done });
        }
      }
      return;
    }

    const delBtn = e.target.closest("[data-home-del-todo]");
    if (delBtn) {
      const target = daily.todos.find((t) => t.id === delBtn.dataset.homeDelTodo);
      if (target && activeDaily && target.todoId != null) {
        deleteDailyTodoInSupabase(target.todoId);
      }
      daily.todos = daily.todos.filter((t) => t.id !== delBtn.dataset.homeDelTodo);
      renderHomeTodos();
      showToast("Đã xóa công việc");
    }
  });

  homeTodosList?.addEventListener("input", (e) => {
    const inp = e.target.closest("[data-home-edit-todo]");
    if (!inp) return;
    const item = daily.todos.find((t) => t.id === inp.dataset.homeEditTodo);
    if (!item) return;

    item.text = inp.value;
    if (activeDaily && item.todoId != null) {
      const targetTodoId = item.todoId;
      scheduleDebounced(`home-todo-${targetTodoId}`, () => {
        if (item.text.trim()) {
          updateDailyTodoInSupabase(targetTodoId, { title: item.text.trim() });
        }
      });
    }
  });

  // ---------------------------------------------------------
  // Modals Close & Mobile Sidebar
  // ---------------------------------------------------------
  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const m = document.getElementById(btn.dataset.closeModal);
      if (m) m.hidden = true;
    });
  });

  [homeNoteModal, scheduleModal].forEach((modal) => {
    modal?.addEventListener("click", (e) => {
      if (e.target === modal) modal.hidden = true;
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (homeNoteModal) homeNoteModal.hidden = true;
      if (scheduleModal) scheduleModal.hidden = true;
      closeCalendarPopover();
    }
  });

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
  // Initial Render & Hydrate from Supabase
  // ---------------------------------------------------------
  function renderAll() {
    renderHero();
    renderReminderBanner();
    renderNotes();
    renderSchedule();
    renderHomePriorities();
    renderHomeTodos();
  }

  async function hydrateHomeFromSupabase() {
    try {
      const db = getSupabaseDb();
      currentUserId = await resolveCurrentAccount(db);

      const [remindersList, defaultSchedList, allDailiesMap] = await Promise.all([
        fetchDueRemindersFromSupabase(db, currentUserId),
        fetchDefaultSchedulesFromSupabase(db),
        fetchAllDailiesFromSupabase(db, currentUserId)
      ]);

      dueReminders = remindersList;
      defaultSchedules = defaultSchedList;
      dailyByDate = allDailiesMap;

      const dateParam = urlParams.get("date");
      const todayKey = getTodayKey();
      const targetDate =
        dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) && dateParam <= todayKey
          ? dateParam
          : todayKey;

      await loadDayView(targetDate, { refreshDailyRow: false });
    } catch (err) {
      console.error("[Home] Lỗi khi tải dữ liệu trang chủ từ Supabase:", err);
      showToast("Không thể kết nối Supabase, vui lòng kiểm tra lại");
      renderAll();
    }
  }

  renderAll();
  hydrateHomeFromSupabase();
})();
