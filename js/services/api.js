/* =========================================================
   Life Audit — API & Supabase Data Service Layer
   Handles HTTP fetch wrapper, Supabase client & DB operations
   ========================================================= */

import {
  API_ENDPOINTS,
  DB_TABLES,
  DEFAULT_USER_ID,
  STORAGE_KEYS,
  SUPABASE_CONFIG,
} from "../config/constants.js";

// ---------------------------------------------------------
// Generic HTTP Fetch Wrapper
// ---------------------------------------------------------
export class ApiError extends Error {
  constructor(message, status = 0, payload = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
  }
}

function getAuthToken() {
  try {
    return localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN) || SUPABASE_CONFIG.ANON_KEY;
  } catch (_) {
    return SUPABASE_CONFIG.ANON_KEY;
  }
}

function buildRequestHeaders(customHeaders = {}) {
  const token = getAuthToken();
  return {
    "Content-Type": "application/json",
    apikey: SUPABASE_CONFIG.ANON_KEY,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...customHeaders,
  };
}

export async function apiRequest(endpoint, options = {}) {
  const { method = "GET", headers = {}, body, signal } = options;
  const url = endpoint.startsWith("http")
    ? endpoint
    : `${API_ENDPOINTS.REST_BASE}${endpoint}`;

  try {
    const response = await fetch(url, {
      method,
      headers: buildRequestHeaders(headers),
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });

    const contentType = response.headers.get("content-type") || "";
    const data = contentType.includes("application/json")
      ? await response.json()
      : await response.text();

    if (!response.ok) {
      const message =
        (data && typeof data === "object" && (data.message || data.error)) ||
        `HTTP Error ${response.status}`;
      throw new ApiError(message, response.status, data);
    }

    return data;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(error?.message || "Network request failed", 0, error);
  }
}

// ---------------------------------------------------------
// Supabase Client Singleton & Query Helper
// ---------------------------------------------------------
let cachedSupabaseClient = null;

export function getSupabaseClient() {
  if (cachedSupabaseClient) return cachedSupabaseClient;
  if (!window.supabase || typeof window.supabase.createClient !== "function") {
    throw new ApiError("Supabase client library is not loaded.");
  }
  cachedSupabaseClient = window.supabase.createClient(
    SUPABASE_CONFIG.URL,
    SUPABASE_CONFIG.ANON_KEY
  );
  return cachedSupabaseClient;
}

export function getSupabaseDb() {
  const client = getSupabaseClient();
  const schema = SUPABASE_CONFIG.SCHEMA || "public";
  return typeof client.schema === "function" ? client.schema(schema) : client;
}

async function runQuery(queryPromise, contextLabel) {
  try {
    const { data, error } = await queryPromise;
    if (error) {
      throw new ApiError(error.message || contextLabel, error.code || 0, error);
    }
    return data;
  } catch (error) {
    console.error(`[API] ${contextLabel}:`, error);
    throw error;
  }
}

function getCachedAccountUserId() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ACCOUNT);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.userId != null && !Number.isNaN(Number(parsed.userId))) {
      return Number(parsed.userId);
    }
  } catch (_) {
    // Ignore storage errors
  }
  return null;
}

// ---------------------------------------------------------
// Account & User Resolution APIs
// ---------------------------------------------------------
export async function resolveCurrentUserId(userIdParam = null) {
  if (userIdParam && !Number.isNaN(Number(userIdParam))) {
    return Number(userIdParam);
  }

  const cachedId = getCachedAccountUserId();
  if (cachedId != null) return cachedId;

  const db = getSupabaseDb();
  const row = await runQuery(
    db
      .from(DB_TABLES.ACCOUNTS)
      .select("user_id")
      .order("user_id", { ascending: true })
      .limit(1)
      .maybeSingle(),
    "resolveCurrentUserId"
  );

  return row && row.user_id != null ? Number(row.user_id) : DEFAULT_USER_ID;
}

export async function fetchAccountProfile(userIdParam = null) {
  const db = getSupabaseDb();
  let query = db.from(DB_TABLES.ACCOUNTS).select("user_id, email, full_name, quote");

  if (userIdParam && !Number.isNaN(Number(userIdParam))) {
    query = query.eq("user_id", Number(userIdParam));
  } else {
    const cachedId = getCachedAccountUserId();
    query =
      cachedId != null
        ? query.eq("user_id", cachedId)
        : query.order("user_id", { ascending: true }).limit(1);
  }

  const data = await runQuery(query.maybeSingle(), "fetchAccountProfile");
  if (data) return data;

  const fallbackId =
    userIdParam && !Number.isNaN(Number(userIdParam))
      ? Number(userIdParam)
      : DEFAULT_USER_ID;
  return { user_id: fallbackId, full_name: null, quote: null };
}

export async function fetchAccountAndReminders({ userIdParam = null, emailParam = null } = {}) {
  const db = getSupabaseDb();
  let accountQuery = db
    .from(DB_TABLES.ACCOUNTS)
    .select("user_id, email, full_name, quote, avatar, life_goal, work_goal, family_goal, created_at");

  if (userIdParam && !Number.isNaN(Number(userIdParam))) {
    accountQuery = accountQuery.eq("user_id", Number(userIdParam));
  } else if (emailParam) {
    accountQuery = accountQuery.eq("email", emailParam.trim());
  } else {
    accountQuery = accountQuery.order("user_id", { ascending: true }).limit(1);
  }

  const account = await runQuery(accountQuery.maybeSingle(), "fetchAccount");
  if (!account) return null;

  const reminders = await runQuery(
    db
      .from(DB_TABLES.REMINDERS)
      .select("reminder_id, user_id, title, type, reminder_date, is_read, created_at")
      .eq("user_id", account.user_id)
      .order("reminder_date", { ascending: true }),
    "fetchAccountReminders"
  );

  return {
    account,
    reminders: Array.isArray(reminders) ? reminders : [],
  };
}

export async function updateAccountFields(userId, fields) {
  if (userId == null) return;
  const db = getSupabaseDb();
  await runQuery(
    db.from(DB_TABLES.ACCOUNTS).update(fields).eq("user_id", userId),
    "updateAccountFields"
  );
}

// ---------------------------------------------------------
// Reminders APIs
// ---------------------------------------------------------
export async function fetchDueReminders(userId, endOfTodayIso) {
  const db = getSupabaseDb();
  const data = await runQuery(
    db
      .from(DB_TABLES.REMINDERS)
      .select("reminder_id, user_id, title, type, reminder_date, is_read")
      .eq("user_id", userId)
      .eq("is_read", false)
      .lte("reminder_date", endOfTodayIso)
      .order("reminder_date", { ascending: true }),
    "fetchDueReminders"
  );
  return Array.isArray(data) ? data : [];
}

export async function createReminder(payload) {
  const db = getSupabaseDb();
  const data = await runQuery(
    db.from(DB_TABLES.REMINDERS).insert(payload).select("reminder_id").single(),
    "createReminder"
  );
  return data ? data.reminder_id : null;
}

export async function updateReminder(userId, reminderId, fields) {
  const db = getSupabaseDb();
  await runQuery(
    db
      .from(DB_TABLES.REMINDERS)
      .update(fields)
      .eq("reminder_id", reminderId)
      .eq("user_id", userId),
    "updateReminder"
  );
}

export async function deleteReminder(userId, reminderId) {
  const db = getSupabaseDb();
  await runQuery(
    db
      .from(DB_TABLES.REMINDERS)
      .delete()
      .eq("reminder_id", reminderId)
      .eq("user_id", userId),
    "deleteReminder"
  );
}

export async function markReminderRead(reminderId) {
  if (reminderId == null) return;
  const db = getSupabaseDb();
  await runQuery(
    db.from(DB_TABLES.REMINDERS).update({ is_read: true }).eq("reminder_id", reminderId),
    "markReminderRead"
  );
}

// ---------------------------------------------------------
// Home Dashboard / Dailies / Schedules / Notes / Todos APIs
// ---------------------------------------------------------
export async function fetchDefaultSchedules() {
  const db = getSupabaseDb();
  const data = await runQuery(
    db
      .from(DB_TABLES.SCHEDULES)
      .select("schedule_id, daily_id, monthly_id, start_time, end_time, plan, sub_plan, is_done, schedule_date, label")
      .is("daily_id", null)
      .is("monthly_id", null)
      .order("start_time", { ascending: true })
      .order("schedule_id", { ascending: true }),
    "fetchDefaultSchedules"
  );
  return Array.isArray(data) ? data : [];
}

export async function fetchAllDailies(userId, minDateKey, maxDateKey) {
  const db = getSupabaseDb();
  const data = await runQuery(
    db
      .from(DB_TABLES.DAILIES)
      .select("daily_id, user_id, daily_date, is_default, created_at")
      .eq("user_id", userId)
      .gte("daily_date", minDateKey)
      .lte("daily_date", maxDateKey)
      .order("daily_date", { ascending: false }),
    "fetchAllDailies"
  );
  return Array.isArray(data) ? data : [];
}

export async function fetchDailyByDate(userId, dateKey) {
  const db = getSupabaseDb();
  const data = await runQuery(
    db
      .from(DB_TABLES.DAILIES)
      .select("daily_id, user_id, daily_date, is_default, created_at")
      .eq("user_id", userId)
      .eq("daily_date", dateKey)
      .order("daily_id", { ascending: false })
      .limit(1)
      .maybeSingle(),
    "fetchDailyByDate"
  );
  return data || null;
}

export async function createDaily(userId, dateKey) {
  const db = getSupabaseDb();
  return runQuery(
    db
      .from(DB_TABLES.DAILIES)
      .insert({ user_id: userId, daily_date: dateKey, is_default: false })
      .select("daily_id, user_id, daily_date, is_default, created_at")
      .single(),
    "createDaily"
  );
}

export async function fetchDailyContents(dailyId) {
  const db = getSupabaseDb();
  const [noteRows, scheduleRows, todoRows] = await Promise.all([
    runQuery(
      db
        .from(DB_TABLES.NOTES)
        .select("note_id, daily_id, monthly_id, tag, title, content, created_at")
        .eq("daily_id", dailyId)
        .is("monthly_id", null)
        .order("note_id", { ascending: true }),
      "fetchDailyNotes"
    ),
    runQuery(
      db
        .from(DB_TABLES.SCHEDULES)
        .select("schedule_id, daily_id, monthly_id, start_time, end_time, plan, sub_plan, is_done, schedule_date, label")
        .eq("daily_id", dailyId)
        .is("monthly_id", null)
        .order("start_time", { ascending: true })
        .order("schedule_id", { ascending: true }),
      "fetchDailySchedules"
    ),
    runQuery(
      db
        .from(DB_TABLES.TODOS)
        .select("todo_id, daily_id, monthly_id, title, is_done, is_top3, rank_top3, is_goal, created_at")
        .eq("daily_id", dailyId)
        .is("monthly_id", null)
        .order("todo_id", { ascending: true }),
      "fetchDailyTodos"
    ),
  ]);

  return {
    noteRows: Array.isArray(noteRows) ? noteRows : [],
    scheduleRows: Array.isArray(scheduleRows) ? scheduleRows : [],
    todoRows: Array.isArray(todoRows) ? todoRows : [],
  };
}

export async function insertSchedulesBatch(payloads) {
  const db = getSupabaseDb();
  const data = await runQuery(
    db
      .from(DB_TABLES.SCHEDULES)
      .insert(payloads)
      .select("schedule_id, daily_id, monthly_id, start_time, end_time, plan, sub_plan, is_done, schedule_date, label"),
    "insertSchedulesBatch"
  );
  return Array.isArray(data) ? data : [];
}

export async function insertTodosBatch(payloads) {
  const db = getSupabaseDb();
  const data = await runQuery(
    db
      .from(DB_TABLES.TODOS)
      .insert(payloads)
      .select("todo_id, daily_id, monthly_id, title, is_done, is_top3, rank_top3, is_goal"),
    "insertTodosBatch"
  );
  return Array.isArray(data) ? data : [];
}

export async function insertNotesBatch(payloads) {
  const db = getSupabaseDb();
  const data = await runQuery(
    db
      .from(DB_TABLES.NOTES)
      .insert(payloads)
      .select("note_id, daily_id, monthly_id, tag, title, content"),
    "insertNotesBatch"
  );
  return Array.isArray(data) ? data : [];
}

export async function createNote(payload) {
  const db = getSupabaseDb();
  const data = await runQuery(
    db.from(DB_TABLES.NOTES).insert(payload).select("note_id").single(),
    "createNote"
  );
  return data ? data.note_id : null;
}

export async function updateNote(noteId, fields) {
  const db = getSupabaseDb();
  await runQuery(
    db.from(DB_TABLES.NOTES).update(fields).eq("note_id", noteId),
    "updateNote"
  );
}

export async function createSchedule(payload) {
  const db = getSupabaseDb();
  return runQuery(
    db
      .from(DB_TABLES.SCHEDULES)
      .insert(payload)
      .select("schedule_id, daily_id, monthly_id")
      .single(),
    "createSchedule"
  );
}

export async function updateSchedule(scheduleId, fields, dailyId = null) {
  const db = getSupabaseDb();
  let query = db.from(DB_TABLES.SCHEDULES).update(fields).eq("schedule_id", scheduleId);
  if (dailyId != null) {
    query = query.eq("daily_id", dailyId);
  }
  await runQuery(query, "updateSchedule");
}

export async function deleteSchedule(scheduleId, dailyId = null) {
  const db = getSupabaseDb();
  let query = db.from(DB_TABLES.SCHEDULES).delete().eq("schedule_id", scheduleId);
  if (dailyId != null) {
    query = query.eq("daily_id", dailyId);
  }
  await runQuery(query, "deleteSchedule");
}

export async function updateDefaultSchedule(scheduleId, fields) {
  if (scheduleId == null) return;
  const db = getSupabaseDb();
  await runQuery(
    db
      .from(DB_TABLES.SCHEDULES)
      .update(fields)
      .eq("schedule_id", scheduleId)
      .is("daily_id", null)
      .is("monthly_id", null),
    "updateDefaultSchedule"
  );
}

export async function deleteDefaultSchedule(scheduleId) {
  if (scheduleId == null) return;
  const db = getSupabaseDb();
  await runQuery(
    db
      .from(DB_TABLES.SCHEDULES)
      .delete()
      .eq("schedule_id", scheduleId)
      .is("daily_id", null)
      .is("monthly_id", null),
    "deleteDefaultSchedule"
  );
}

export async function fetchMonthlyPlannerSchedulesByDate(dateKey) {
  if (!dateKey) return [];
  const db = getSupabaseDb();
  const data = await runQuery(
    db
      .from(DB_TABLES.SCHEDULES)
      .select("schedule_id, daily_id, monthly_id, start_time, end_time, plan, sub_plan, is_done, schedule_date, label")
      .not("monthly_id", "is", null)
      .eq("schedule_date", dateKey)
      .order("start_time", { ascending: true, nullsFirst: false })
      .order("schedule_id", { ascending: true }),
    "fetchMonthlyPlannerSchedulesByDate"
  );
  return Array.isArray(data) ? data : [];
}

export async function updateMonthlyPlannerSchedule(scheduleId, monthlyId, fields) {
  if (scheduleId == null || monthlyId == null) return;
  const db = getSupabaseDb();
  await runQuery(
    db
      .from(DB_TABLES.SCHEDULES)
      .update(fields)
      .eq("schedule_id", scheduleId)
      .eq("monthly_id", monthlyId),
    "updateMonthlyPlannerSchedule"
  );
}

export async function deleteMonthlyPlannerSchedule(scheduleId, monthlyId) {
  if (scheduleId == null || monthlyId == null) return;
  const db = getSupabaseDb();
  await runQuery(
    db
      .from(DB_TABLES.SCHEDULES)
      .delete()
      .eq("schedule_id", scheduleId)
      .eq("monthly_id", monthlyId),
    "deleteMonthlyPlannerSchedule"
  );
}

export async function createTodo(payload) {
  const db = getSupabaseDb();
  const data = await runQuery(
    db.from(DB_TABLES.TODOS).insert(payload).select("todo_id").single(),
    "createTodo"
  );
  return data ? data.todo_id : null;
}

export async function updateTodo(todoId, fields) {
  if (todoId == null) return;
  const db = getSupabaseDb();
  await runQuery(
    db.from(DB_TABLES.TODOS).update(fields).eq("todo_id", todoId),
    "updateTodo"
  );
}

export async function deleteTodos(todoIds) {
  const ids = (Array.isArray(todoIds) ? todoIds : [todoIds]).filter((id) => id != null);
  if (ids.length === 0) return;
  const db = getSupabaseDb();
  await runQuery(
    db.from(DB_TABLES.TODOS).delete().in("todo_id", ids),
    "deleteTodos"
  );
}

// ---------------------------------------------------------
// Monthlies (Planner, Checklist & Sleep) APIs
// ---------------------------------------------------------
export async function fetchMonthlies(userId) {
  const db = getSupabaseDb();
  const data = await runQuery(
    db
      .from(DB_TABLES.MONTHLIES)
      .select("monthly_id, user_id, month, year, created_at")
      .eq("user_id", userId)
      .order("year", { ascending: true })
      .order("month", { ascending: true }),
    "fetchMonthlies"
  );
  return Array.isArray(data) ? data : [];
}

export async function fetchMonthlyByPeriod(userId, year, month) {
  const db = getSupabaseDb();
  const data = await runQuery(
    db
      .from(DB_TABLES.MONTHLIES)
      .select("monthly_id, user_id, month, year, created_at")
      .eq("user_id", userId)
      .eq("year", year)
      .eq("month", month)
      .limit(1)
      .maybeSingle(),
    "fetchMonthlyByPeriod"
  );
  return data || null;
}

export async function createMonthly(userId, year, month) {
  const db = getSupabaseDb();
  const data = await runQuery(
    db
      .from(DB_TABLES.MONTHLIES)
      .insert({ user_id: userId, month, year })
      .select("monthly_id")
      .single(),
    "createMonthly"
  );
  return data ? data.monthly_id : null;
}

export async function fetchPlannerSchedules(monthlyId) {
  if (monthlyId == null) return [];
  const db = getSupabaseDb();
  const data = await runQuery(
    db
      .from(DB_TABLES.SCHEDULES)
      .select("schedule_id, daily_id, monthly_id, start_time, end_time, plan, sub_plan, is_done, schedule_date, label, created_at")
      .eq("monthly_id", monthlyId)
      .is("daily_id", null)
      .order("schedule_date", { ascending: true })
      .order("start_time", { ascending: true, nullsFirst: false })
      .order("schedule_id", { ascending: true }),
    "fetchPlannerSchedules"
  );
  return Array.isArray(data) ? data : [];
}

export async function fetchChecklistContents(monthlyId) {
  if (monthlyId == null) {
    return { todoRows: [], noteRows: [] };
  }
  const db = getSupabaseDb();
  const [todoRows, noteRows] = await Promise.all([
    runQuery(
      db
        .from(DB_TABLES.TODOS)
        .select("todo_id, daily_id, monthly_id, title, is_done, is_top3, rank_top3, is_goal, created_at")
        .eq("monthly_id", monthlyId)
        .is("daily_id", null)
        .order("todo_id", { ascending: true }),
      "fetchChecklistTodos"
    ),
    runQuery(
      db
        .from(DB_TABLES.NOTES)
        .select("note_id, daily_id, monthly_id, tag, title, content, created_at")
        .eq("monthly_id", monthlyId)
        .is("daily_id", null)
        .order("note_id", { ascending: true }),
      "fetchChecklistNotes"
    ),
  ]);

  return {
    todoRows: Array.isArray(todoRows) ? todoRows : [],
    noteRows: Array.isArray(noteRows) ? noteRows : [],
  };
}

// ---------------------------------------------------------
// Trackings (Countdown & Monthly Habit Tracking) APIs
// ---------------------------------------------------------
export async function fetchTrackings(userId, year = null, month = null) {
  const db = getSupabaseDb();
  let query = db
    .from(DB_TABLES.TRACKINGS)
    .select("tracking_id, user_id, month, year, created_at")
    .eq("user_id", userId);

  if (year != null) {
    query = query.eq("year", year);
  } else {
    query = query.order("year", { ascending: true });
  }

  if (month != null) {
    query = query.eq("month", month);
  }

  const data = await runQuery(
    query.order("month", { ascending: true }),
    "fetchTrackings"
  );
  return Array.isArray(data) ? data : [];
}

export async function createTracking(userId, year, month) {
  const db = getSupabaseDb();
  const data = await runQuery(
    db
      .from(DB_TABLES.TRACKINGS)
      .insert({ user_id: userId, month, year })
      .select("tracking_id")
      .single(),
    "createTracking"
  );
  return data ? data.tracking_id : null;
}

export async function fetchCheckinTrackings(trackingIds) {
  if (!Array.isArray(trackingIds) || trackingIds.length === 0) return [];
  const db = getSupabaseDb();
  const data = await runQuery(
    db
      .from(DB_TABLES.CHECKIN_TRACKINGS)
      .select("checkin_id, tracking_id, checkin_date_time, is_checkin, quick_note, created_at")
      .in("tracking_id", trackingIds)
      .order("checkin_date_time", { ascending: true })
      .order("checkin_id", { ascending: true }),
    "fetchCheckinTrackings"
  );
  return Array.isArray(data) ? data : [];
}

export async function createCheckinTracking(payload) {
  const db = getSupabaseDb();
  const data = await runQuery(
    db.from(DB_TABLES.CHECKIN_TRACKINGS).insert(payload).select("checkin_id").single(),
    "createCheckinTracking"
  );
  return data ? data.checkin_id : null;
}

export async function updateCheckinTracking(checkinId, fields) {
  const db = getSupabaseDb();
  await runQuery(
    db.from(DB_TABLES.CHECKIN_TRACKINGS).update(fields).eq("checkin_id", checkinId),
    "updateCheckinTracking"
  );
}

export async function deleteCheckinTracking(checkinId) {
  const db = getSupabaseDb();
  await runQuery(
    db.from(DB_TABLES.CHECKIN_TRACKINGS).delete().eq("checkin_id", checkinId),
    "deleteCheckinTracking"
  );
}

export async function fetchTaskTrackings(trackingIds) {
  if (!Array.isArray(trackingIds) || trackingIds.length === 0) return [];
  const db = getSupabaseDb();
  const data = await runQuery(
    db
      .from(DB_TABLES.TASK_TRACKINGS)
      .select("task_id, tracking_id, title, task_data, last_checkin_date, end_date, daily_reminder, created_at")
      .in("tracking_id", trackingIds)
      .order("task_id", { ascending: true }),
    "fetchTaskTrackings"
  );
  return Array.isArray(data) ? data : [];
}

export async function fetchPendingTaskTrackingsToday(userId, todayKey) {
  if (userId == null || !todayKey) return [];
  const db = getSupabaseDb();
  const data = await runQuery(
    db
      .from(DB_TABLES.TASK_TRACKINGS)
      .select(
        "task_id, tracking_id, title, task_data, last_checkin_date, end_date, daily_reminder, trackings!inner(user_id, year, month)"
      )
      .eq("trackings.user_id", userId)
      .eq("daily_reminder", true)
      .gte("end_date", todayKey)
      .or(`last_checkin_date.lt.${todayKey},last_checkin_date.is.null`)
      .order("task_id", { ascending: true }),
    "fetchPendingTaskTrackingsToday"
  );
  return Array.isArray(data) ? data : [];
}

export async function createTaskTracking(payload) {
  const db = getSupabaseDb();
  return runQuery(
    db.from(DB_TABLES.TASK_TRACKINGS).insert(payload).select("task_id, tracking_id").single(),
    "createTaskTracking"
  );
}

export async function updateTaskTracking(taskId, fields) {
  const db = getSupabaseDb();
  await runQuery(
    db.from(DB_TABLES.TASK_TRACKINGS).update(fields).eq("task_id", taskId),
    "updateTaskTracking"
  );
}

export async function deleteTaskTracking(taskId) {
  const db = getSupabaseDb();
  await runQuery(
    db.from(DB_TABLES.TASK_TRACKINGS).delete().eq("task_id", taskId),
    "deleteTaskTracking"
  );
}

// ---------------------------------------------------------
// Personal Notes (Long-term Health, Lifestyle & Life Tips) APIs
// ---------------------------------------------------------
export async function fetchPersonalNotesByStatus(userId, isRemembered = false) {
  if (userId == null) return [];
  const db = getSupabaseDb();
  const data = await runQuery(
    db
      .from(DB_TABLES.PERSONAL_NOTES)
      .select("id, user_id, title, category, body, link, tags, pinned, is_remembered, created_at")
      .eq("user_id", userId)
      .eq("is_remembered", Boolean(isRemembered))
      .order("pinned", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false }),
    isRemembered ? "fetchRememberedPersonalNotes" : "fetchAttentionPersonalNotes"
  );
  return Array.isArray(data) ? data : [];
}

export async function createPersonalNote(payload) {
  const db = getSupabaseDb();
  return runQuery(
    db
      .from(DB_TABLES.PERSONAL_NOTES)
      .insert(payload)
      .select("id, user_id, title, category, body, link, tags, pinned, is_remembered, created_at")
      .single(),
    "createPersonalNote"
  );
}

export async function updatePersonalNote(noteId, userId, fields) {
  if (noteId == null || userId == null) return null;
  const db = getSupabaseDb();
  return runQuery(
    db
      .from(DB_TABLES.PERSONAL_NOTES)
      .update(fields)
      .eq("id", noteId)
      .eq("user_id", userId)
      .select("id, user_id, title, category, body, link, tags, pinned, is_remembered, created_at")
      .single(),
    "updatePersonalNote"
  );
}

export async function deletePersonalNote(noteId, userId) {
  if (noteId == null || userId == null) return;
  const db = getSupabaseDb();
  await runQuery(
    db
      .from(DB_TABLES.PERSONAL_NOTES)
      .delete()
      .eq("id", noteId)
      .eq("user_id", userId),
    "deletePersonalNote"
  );
}

// ---------------------------------------------------------
// Challenges & 30-Day Challenge Items APIs
// ---------------------------------------------------------
export async function fetchChallenges(userId) {
  if (userId == null) return [];
  const db = getSupabaseDb();
  const data = await runQuery(
    db
      .from(DB_TABLES.CHALLENGES)
      .select("challenge_id, user_id, category, title, content, pinned, is_done, count, total, created_at")
      .eq("user_id", userId)
      .order("pinned", { ascending: false })
      .order("created_at", { ascending: false })
      .order("challenge_id", { ascending: false }),
    "fetchChallenges"
  );
  return Array.isArray(data) ? data : [];
}

export async function createChallenge(payload) {
  const db = getSupabaseDb();
  return runQuery(
    db
      .from(DB_TABLES.CHALLENGES)
      .insert(payload)
      .select("challenge_id, user_id, category, title, content, pinned, is_done, count, total, created_at")
      .single(),
    "createChallenge"
  );
}

export async function updateChallenge(challengeId, userId, fields) {
  if (challengeId == null || userId == null) return null;
  const db = getSupabaseDb();
  return runQuery(
    db
      .from(DB_TABLES.CHALLENGES)
      .update(fields)
      .eq("challenge_id", challengeId)
      .eq("user_id", userId)
      .select("challenge_id, user_id, category, title, content, pinned, is_done, count, total, created_at")
      .single(),
    "updateChallenge"
  );
}

export async function deleteChallenge(challengeId, userId) {
  if (challengeId == null || userId == null) return;
  const db = getSupabaseDb();
  await runQuery(
    db
      .from(DB_TABLES.CHALLENGES)
      .delete()
      .eq("challenge_id", challengeId)
      .eq("user_id", userId),
    "deleteChallenge"
  );
}

export async function fetchChallengeItems(challengeId) {
  if (challengeId == null) return [];
  const db = getSupabaseDb();
  const data = await runQuery(
    db
      .from(DB_TABLES.CHALLENGE_ITEM)
      .select("id, challenge_id, day_number, title, image_link, is_done, created_at")
      .eq("challenge_id", challengeId)
      .order("day_number", { ascending: true, nullsFirst: false })
      .order("id", { ascending: true }),
    "fetchChallengeItems"
  );
  return Array.isArray(data) ? data : [];
}

export async function insertChallengeItemsBatch(payloads) {
  if (!Array.isArray(payloads) || payloads.length === 0) return [];
  const db = getSupabaseDb();
  const data = await runQuery(
    db
      .from(DB_TABLES.CHALLENGE_ITEM)
      .insert(payloads)
      .select("id, challenge_id, day_number, title, image_link, is_done, created_at"),
    "insertChallengeItemsBatch"
  );
  return Array.isArray(data) ? data : [];
}

export async function updateChallengeItem(itemId, challengeId, fields) {
  if (itemId == null || challengeId == null) return null;
  const db = getSupabaseDb();
  return runQuery(
    db
      .from(DB_TABLES.CHALLENGE_ITEM)
      .update(fields)
      .eq("id", itemId)
      .eq("challenge_id", challengeId)
      .select("id, challenge_id, day_number, title, image_link, is_done, created_at")
      .single(),
    "updateChallengeItem"
  );
}

export async function replaceChallengeItems(challengeId, payloads) {
  if (challengeId == null) return [];
  const db = getSupabaseDb();
  await runQuery(
    db.from(DB_TABLES.CHALLENGE_ITEM).delete().eq("challenge_id", challengeId),
    "deleteChallengeItemsForReplace"
  );
  return insertChallengeItemsBatch(payloads);
}

// ---------------------------------------------------------
// Sleep Tracker APIs (Monthly-based, Multiple Intervals/Day)
// ---------------------------------------------------------
export async function fetchSleepRecords(monthlyId) {
  if (monthlyId == null) return [];
  const db = getSupabaseDb();
  const data = await runQuery(
    db
      .from(DB_TABLES.SLEEP)
      .select("sleep_id, monthly_id, sleep_date, sleep_start, sleep_end, total, created_at")
      .eq("monthly_id", monthlyId)
      .order("sleep_date", { ascending: true })
      .order("sleep_id", { ascending: true }),
    "fetchSleepRecords"
  );
  return Array.isArray(data) ? data : [];
}

export async function replaceSleepRecordsForDate(monthlyId, sleepDate, intervals) {
  if (monthlyId == null || !sleepDate) return [];
  const db = getSupabaseDb();
  await runQuery(
    db
      .from(DB_TABLES.SLEEP)
      .delete()
      .eq("monthly_id", monthlyId)
      .eq("sleep_date", sleepDate),
    "deleteSleepRecordsForDate"
  );

  if (!Array.isArray(intervals) || intervals.length === 0) {
    return [];
  }

  const payloads = intervals.map((item) => ({
    monthly_id: monthlyId,
    sleep_date: sleepDate,
    sleep_start: item.sleep_start,
    sleep_end: item.sleep_end,
    total: item.total,
  }));

  const data = await runQuery(
    db
      .from(DB_TABLES.SLEEP)
      .insert(payloads)
      .select("sleep_id, monthly_id, sleep_date, sleep_start, sleep_end, total, created_at"),
    "insertSleepRecordsForDate"
  );
  return Array.isArray(data) ? data : [];
}

// ---------------------------------------------------------
// Cleaning Checklist & Completions APIs
// ---------------------------------------------------------
export async function fetchCleaningTasks(userId) {
  if (userId == null) return [];
  const db = getSupabaseDb();
  const data = await runQuery(
    db
      .from(DB_TABLES.TASK_CLEANING)
      .select("cleaning_id, user_id, title, frequency, room, is_done, created_at")
      .eq("user_id", userId)
      .order("cleaning_id", { ascending: true }),
    "fetchCleaningTasks"
  );
  return Array.isArray(data) ? data : [];
}

export async function createCleaningTask(payload) {
  const db = getSupabaseDb();
  return runQuery(
    db
      .from(DB_TABLES.TASK_CLEANING)
      .insert(payload)
      .select("cleaning_id, user_id, title, frequency, room, is_done, created_at")
      .single(),
    "createCleaningTask"
  );
}

export async function deleteCleaningTask(cleaningId, userId) {
  if (cleaningId == null || userId == null) return;
  const db = getSupabaseDb();
  await runQuery(
    db
      .from(DB_TABLES.TASK_CLEANING)
      .delete()
      .eq("cleaning_id", cleaningId)
      .eq("user_id", userId),
    "deleteCleaningTask"
  );
}

export async function fetchCleaningCompletions(cleaningIds, startDateKey, endDateKey) {
  if (!Array.isArray(cleaningIds) || cleaningIds.length === 0) return [];
  const db = getSupabaseDb();
  const data = await runQuery(
    db
      .from(DB_TABLES.TASK_CLEANING_COMPLETIONS)
      .select("id, cleaning_id, period_type, period_start, completed_at")
      .in("cleaning_id", cleaningIds)
      .gte("period_start", startDateKey)
      .lte("period_start", endDateKey),
    "fetchCleaningCompletions"
  );
  return Array.isArray(data) ? data : [];
}

export async function addCleaningCompletion(cleaningId, periodType, periodStart) {
  const db = getSupabaseDb();
  return runQuery(
    db
      .from(DB_TABLES.TASK_CLEANING_COMPLETIONS)
      .upsert(
        {
          cleaning_id: cleaningId,
          period_type: periodType,
          period_start: periodStart,
        },
        { onConflict: "cleaning_id,period_type,period_start" }
      )
      .select("id, cleaning_id, period_type, period_start")
      .single(),
    "addCleaningCompletion"
  );
}

export async function removeCleaningCompletion(cleaningId, periodType, periodStart) {
  const db = getSupabaseDb();
  await runQuery(
    db
      .from(DB_TABLES.TASK_CLEANING_COMPLETIONS)
      .delete()
      .eq("cleaning_id", cleaningId)
      .eq("period_type", periodType)
      .eq("period_start", periodStart),
    "removeCleaningCompletion"
  );
}
