/* =========================================================
   Life Audit — Home Dashboard Logic (index.html)
   ========================================================= */

(() => {
  const ACCOUNT_KEY = "life_audit_account_v1";
  const SETTINGS_KEY = "life_audit_settings_v1";
  const CHECKIN_KEY = "life_audit_checkin_v1";
  const NOTES_KEY = "life_audit_home_notes_v1";
  const SCHEDULE_KEY = "life_audit_daily_schedule_v1";
  const DAILY_KEY = "life_audit_home_daily_v1";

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

  let toastTimer = null;
  let reminderIndex = 0;
  let editingNoteIdx = null;
  let editingScheduleId = null;

  // Respect paper-fx setting
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    if (s.paperFx === false) document.body.classList.add("no-paper-fx");
  } catch (_) {
    // Ignore
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function dateKeyOf(dt) {
    return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
  }

  function formatDateVN(isoDate) {
    if (!isoDate || !isoDate.includes("-")) return isoDate || "";
    const [y, m, d] = isoDate.split("-");
    return `${d}/${m}/${y}`;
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
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2200);
  }

  // ---------------------------------------------------------
  // 1. Hero Header: Greeting + Motto, Date, Weekly Check-in
  // ---------------------------------------------------------
  const heroGreeting = document.getElementById("heroGreeting");
  const heroMotto = document.getElementById("heroMotto");
  const heroDateMonth = document.getElementById("heroDateMonth");
  const heroDateDay = document.getElementById("heroDateDay");
  const heroDateWeekday = document.getElementById("heroDateWeekday");
  const streakDaysCount = document.getElementById("streakDaysCount");
  const weekDaysRow = document.getElementById("weekDaysRow");
  const weekCheckinCount = document.getElementById("weekCheckinCount");
  const checkinTodayBtn = document.getElementById("checkinTodayBtn");
  const checkinBtnLabel = document.getElementById("checkinBtnLabel");

  function loadProfileInfo() {
    let displayName = "Mỹ Đào Thị";
    let bio = "Mỗi ngày tiến bộ thêm 1% ✨";
    try {
      const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
      if (s.displayName) displayName = s.displayName;
    } catch (_) {}
    try {
      const a = JSON.parse(localStorage.getItem(ACCOUNT_KEY) || "{}");
      if (a.displayName) displayName = a.displayName;
      if (a.bio) bio = a.bio;
    } catch (_) {}
    return { displayName, bio };
  }

  function getCurrentWeekDates() {
    const now = new Date();
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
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

  function loadCheckins() {
    try {
      const raw = localStorage.getItem(CHECKIN_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch (_) {}
    // Friendly starter check-in on yesterday so streak starts alive like Image 1
    const now = new Date();
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const starter = { [dateKeyOf(yesterday)]: true };
    try {
      localStorage.setItem(CHECKIN_KEY, JSON.stringify(starter));
    } catch (_) {}
    return starter;
  }

  let checkins = loadCheckins();

  function saveCheckins() {
    try {
      localStorage.setItem(CHECKIN_KEY, JSON.stringify(checkins));
    } catch (_) {}
  }

  function computeStreak(todayMidnight) {
    let streak = 0;
    const cursor = new Date(todayMidnight);
    // If today isn't checked in yet, count streak ending yesterday
    if (!checkins[dateKeyOf(cursor)]) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (checkins[dateKeyOf(cursor)]) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }

  function renderHero() {
    const { displayName, bio } = loadProfileInfo();
    const { todayMidnight, todayKey, days } = getCurrentWeekDates();

    heroGreeting.textContent = `Chào ${displayName},`;
    heroMotto.textContent = bio;

    heroDateMonth.textContent = `Tháng ${todayMidnight.getMonth() + 1}`;
    heroDateDay.textContent = String(todayMidnight.getDate());
    heroDateWeekday.textContent = WEEKDAYS_LONG_VI[todayMidnight.getDay()];

    let weekCount = 0;
    weekDaysRow.innerHTML = days
      .map((item) => {
        const isChecked = Boolean(checkins[item.key]);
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

        return `
          <button
            type="button"
            class="${classes.join(" ")}"
            data-checkin-key="${item.key}"
            title="${item.label} (${formatDateVN(item.key)})"
            aria-pressed="${isChecked}"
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

    const checkedToday = Boolean(checkins[todayKey]);
    checkinTodayBtn.classList.toggle("checked-today", checkedToday);
    checkinBtnLabel.textContent = checkedToday ? "Đã điểm danh ✓" : "Điểm danh";
  }

  checkinTodayBtn?.addEventListener("click", () => {
    const { todayKey } = getCurrentWeekDates();
    if (checkins[todayKey]) {
      delete checkins[todayKey];
      showToast("Đã bỏ điểm danh hôm nay");
    } else {
      checkins[todayKey] = true;
      showToast("Tuyệt vời! Bạn đã điểm danh hôm nay 🔥");
    }
    saveCheckins();
    renderHero();
  });

  weekDaysRow?.addEventListener("click", (e) => {
    const slot = e.target.closest("[data-checkin-key]");
    if (!slot) return;
    const key = slot.dataset.checkinKey;
    if (checkins[key]) {
      delete checkins[key];
    } else {
      checkins[key] = true;
    }
    saveCheckins();
    renderHero();
  });

  // ---------------------------------------------------------
  // 2. Reminder Banner (Synced with Account Page Reminders)
  // ---------------------------------------------------------
  const homeReminderMeta = document.getElementById("homeReminderMeta");
  const homeReminderTitle = document.getElementById("homeReminderTitle");
  const nextReminderBtn = document.getElementById("nextReminderBtn");
  const reminderMoreBtn = document.getElementById("reminderMoreBtn");
  const reminderMoreMenu = document.getElementById("reminderMoreMenu");
  const bannerMarkReadBtn = document.getElementById("bannerMarkReadBtn");

  const DEFAULT_REMINDERS = [
    {
      id: "rem-1",
      title: "Đánh giá mục tiêu & tài chính quý",
      date: "2027-03-31",
      label: "quarterly",
      read: false
    },
    {
      id: "rem-2",
      title: "Khám sức khỏe tổng quát định kỳ",
      date: "2027-06-15",
      label: "semi-annual",
      read: false
    },
    {
      id: "rem-3",
      title: "Gia hạn bảo hiểm & tổng kết năm",
      date: "2027-12-20",
      label: "annual",
      read: false
    }
  ];

  function loadAccountReminders() {
    try {
      const raw = localStorage.getItem(ACCOUNT_KEY);
      if (raw) {
        const acc = JSON.parse(raw);
        if (Array.isArray(acc.reminders)) {
          return { acc, reminders: acc.reminders };
        }
      }
    } catch (_) {}
    return { acc: null, reminders: DEFAULT_REMINDERS.map((r) => ({ ...r })) };
  }

  function getActiveBannerReminders() {
    const { reminders } = loadAccountReminders();
    const sorted = [...reminders].sort((a, b) => (a.date || "").localeCompare(b.date || ""));
    const unread = sorted.filter((r) => !r.read);
    return { list: unread.length > 0 ? unread : sorted, hasUnread: unread.length > 0 };
  }

  function renderReminderBanner() {
    const { list, hasUnread } = getActiveBannerReminders();
    if (list.length === 0) {
      homeReminderMeta.textContent = "Nhắc nhở";
      homeReminderTitle.textContent = "Bạn chưa có nhắc nhở nào — Thêm trong mục Account";
      nextReminderBtn.hidden = true;
      bannerMarkReadBtn.hidden = true;
      return;
    }

    if (reminderIndex >= list.length) reminderIndex = 0;
    const current = list[reminderIndex];
    const meta = REMINDER_LABELS[current.label] || REMINDER_LABELS.quarterly;

    homeReminderMeta.innerHTML = `
      <span>Nhắc nhở</span>
      <span class="reminder-label-pill ${meta.cls}">${meta.text}</span>
      <span>${escapeHtml(formatDateVN(current.date))}</span>
      ${list.length > 1 ? `<span>(${reminderIndex + 1}/${list.length})</span>` : ""}
    `;
    homeReminderTitle.textContent = current.read
      ? `${current.title} • (Đã đọc)`
      : `${current.title} • ${formatDateVN(current.date)}`;

    nextReminderBtn.hidden = list.length <= 1;
    bannerMarkReadBtn.hidden = !hasUnread;
    bannerMarkReadBtn.textContent = current.read ? "Đã đọc" : "Đánh dấu đã đọc";
  }

  nextReminderBtn?.addEventListener("click", () => {
    const { list } = getActiveBannerReminders();
    if (list.length <= 1) return;
    reminderIndex = (reminderIndex + 1) % list.length;
    renderReminderBanner();
  });

  reminderMoreBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    const nextHidden = !reminderMoreMenu.hidden;
    reminderMoreMenu.hidden = nextHidden;
    reminderMoreBtn.setAttribute("aria-expanded", String(!nextHidden));
  });

  bannerMarkReadBtn?.addEventListener("click", () => {
    const { list } = getActiveBannerReminders();
    const current = list[reminderIndex];
    if (!current) return;

    try {
      const raw = localStorage.getItem(ACCOUNT_KEY);
      const acc = raw ? JSON.parse(raw) : { reminders: DEFAULT_REMINDERS.map((r) => ({ ...r })) };
      if (!Array.isArray(acc.reminders)) acc.reminders = DEFAULT_REMINDERS.map((r) => ({ ...r }));
      const target = acc.reminders.find((r) => r.id === current.id);
      if (target) target.read = true;
      localStorage.setItem(ACCOUNT_KEY, JSON.stringify(acc));
    } catch (_) {}

    reminderMoreMenu.hidden = true;
    reminderIndex = 0;
    renderReminderBanner();
    showToast(`Đã đánh dấu đã đọc "${current.title}"`);
  });

  document.addEventListener("click", () => {
    if (reminderMoreMenu && !reminderMoreMenu.hidden) {
      reminderMoreMenu.hidden = true;
      reminderMoreBtn?.setAttribute("aria-expanded", "false");
    }
  });

  // ---------------------------------------------------------
  // 3. 5 Pastel Notes Cards (Image 3 Design)
  // ---------------------------------------------------------
  const homeNotesGrid = document.getElementById("homeNotesGrid");
  const homeNoteModal = document.getElementById("homeNoteModal");
  const homeNoteForm = document.getElementById("homeNoteForm");
  const noteTagInput = document.getElementById("noteTagInput");
  const noteTitleInput = document.getElementById("noteTitleInput");
  const noteBodyInput = document.getElementById("noteBodyInput");

  const DEFAULT_NOTES = [
    {
      tag: "FOCUS",
      title: "Nguyên tắc 1%",
      body: "Làm đều đặn mỗi ngày một chút tốt hơn cố gắng quá sức rồi bỏ cuộc."
    },
    {
      tag: "SÁCH HAY",
      title: "Atomic Habits",
      body: "Thiết kế môi trường xung quanh để thói quen tốt trở nên dễ làm nhất."
    },
    {
      tag: "WORK",
      title: "Deep Work",
      body: "Tắt thông báo điện thoại 90 phút buổi sáng để hoàn thành việc khó nhất."
    },
    {
      tag: "TÀI CHÍNH",
      title: "Quỹ tiết kiệm",
      body: "Trích 20% thu nhập ngay khi nhận lương và rà soát chi tiêu cuối tuần."
    },
    {
      tag: "SỨC KHỎE",
      title: "Năng lượng",
      body: "Uống đủ 2L nước, giãn cơ sau mỗi 1 giờ ngồi máy và ngủ trước 23h30."
    }
  ];

  function loadNotes() {
    try {
      const raw = localStorage.getItem(NOTES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length === 5) return parsed;
      }
    } catch (_) {}
    return DEFAULT_NOTES.map((n) => ({ ...n }));
  }

  let notes = loadNotes();

  function saveNotes() {
    try {
      localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
    } catch (_) {}
  }

  function renderNotes() {
    homeNotesGrid.innerHTML = notes
      .map((note, idx) => {
        const theme = NOTE_THEMES[idx % NOTE_THEMES.length];
        return `
          <button type="button" class="home-note-card ${theme.cls}" data-note-idx="${idx}">
            <span class="home-note-tape" aria-hidden="true"></span>
            <div>
              <span class="home-note-tag">${escapeHtml(note.tag || `NOTE 0${idx + 1}`)}</span>
              <h3 class="home-note-title">${escapeHtml(note.title)}</h3>
              <p class="home-note-body">${escapeHtml(note.body)}</p>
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

    notes[editingNoteIdx] = {
      tag: noteTagInput.value.trim() || `NOTE 0${editingNoteIdx + 1}`,
      title,
      body: noteBodyInput.value.trim()
    };
    saveNotes();
    renderNotes();
    homeNoteModal.hidden = true;
    editingNoteIdx = null;
    showToast("Đã cập nhật ghi chú!");
  });

  // ---------------------------------------------------------
  // 4. Daily Planner Schedule Table (Image 4 Design)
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

  const DEFAULT_SCHEDULE = [
    { id: "sch-1", startTime: "05:30", endTime: "06:00", plan: "Wake up, freshen up", sub: "" },
    { id: "sch-2", startTime: "06:00", endTime: "07:30", plan: "Study", sub: "English Listening & Vocab" },
    { id: "sch-3", startTime: "07:30", endTime: "08:00", plan: "Break / Exercise", sub: "" },
    { id: "sch-4", startTime: "08:00", endTime: "10:00", plan: "Deep Work", sub: "Top Priority #1" },
    { id: "sch-5", startTime: "10:00", endTime: "10:30", plan: "Break", sub: "" },
    { id: "sch-6", startTime: "10:30", endTime: "12:00", plan: "Work / Meetings", sub: "Review tiến độ dự án" },
    { id: "sch-7", startTime: "12:00", endTime: "13:30", plan: "Lunch / Rest", sub: "" },
    { id: "sch-8", startTime: "13:30", endTime: "15:30", plan: "Focused Tasks", sub: "Hoàn thành To-do list" },
    { id: "sch-9", startTime: "15:30", endTime: "16:00", plan: "Break", sub: "" },
    { id: "sch-10", startTime: "16:00", endTime: "17:30", plan: "Wrap up & Plan", sub: "Kiểm tra email & ghi chú" },
    { id: "sch-11", startTime: "18:00", endTime: "19:00", plan: "Break / Walk", sub: "" },
    { id: "sch-12", startTime: "20:00", endTime: "21:30", plan: "Reading & Reflection", sub: "Đọc sách 30 phút & viết nhật ký" }
  ];

  function parseLegacyTimeRange(rawStr) {
    if (!rawStr) return { startTime: "08:00", endTime: "09:00" };
    const clean = String(rawStr).trim().toLowerCase();
    const isPmOverall = clean.includes("pm");
    const isAmOverall = clean.includes("am");
    const matches = clean.match(/(\d{1,2}):(\d{2})/g);
    if (!matches || matches.length === 0) return { startTime: "08:00", endTime: "09:00" };

    const to24 = (hm, usePm) => {
      let [h, m] = hm.split(":").map(Number);
      if (usePm && h < 12) h += 12;
      if (!usePm && isAmOverall && h === 12) h = 0;
      return `${pad2(h)}:${pad2(m)}`;
    };

    const startH = parseInt(matches[0].split(":")[0], 10);
    const endRaw = matches[1] || matches[0];
    const endH = parseInt(endRaw.split(":")[0], 10);
    const startPm = isPmOverall && !(startH >= 8 && startH < 12 && endH === 12);
    const endPm = isPmOverall;
    return {
      startTime: to24(matches[0], startPm),
      endTime: to24(endRaw, endPm)
    };
  }

  function normalizeScheduleItem(row) {
    if (row.startTime && row.endTime) {
      return {
        id: row.id || `sch-${Date.now()}`,
        startTime: row.startTime,
        endTime: row.endTime,
        plan: row.plan || "",
        sub: row.sub || ""
      };
    }
    const parsed = parseLegacyTimeRange(row.time);
    return {
      id: row.id || `sch-${Date.now()}`,
      startTime: row.startTime || parsed.startTime,
      endTime: row.endTime || parsed.endTime,
      plan: row.plan || "",
      sub: row.sub || ""
    };
  }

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

  function loadSchedule() {
    try {
      const raw = localStorage.getItem(SCHEDULE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return sortScheduleList(parsed.map(normalizeScheduleItem));
        }
      }
    } catch (_) {}
    return sortScheduleList(DEFAULT_SCHEDULE.map((r) => ({ ...r })));
  }

  let schedule = loadSchedule();

  function saveSchedule(listToSave = schedule) {
    const sorted = sortScheduleList(listToSave.map(normalizeScheduleItem));
    try {
      localStorage.setItem(SCHEDULE_KEY, JSON.stringify(sorted));
    } catch (_) {}
    return sorted;
  }

  function reloadSchedule() {
    schedule = loadSchedule();
    renderSchedule();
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
      }
      showToast("Đã cập nhật khung giờ!");
    } else {
      schedule.push({
        id: `sch-${Date.now()}`,
        startTime,
        endTime,
        plan,
        sub
      });
      showToast("Đã thêm khung giờ mới!");
    }

    saveSchedule(schedule);
    reloadSchedule();
    scheduleModal.hidden = true;
    editingScheduleId = null;
  });

  deleteScheduleRowBtn?.addEventListener("click", () => {
    if (!editingScheduleId) return;
    const updated = schedule.filter((r) => r.id !== editingScheduleId);
    saveSchedule(updated);
    reloadSchedule();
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

  const DEFAULT_DAILY = {
    priorities: [
      { text: "Hoàn thành công việc trọng tâm buổi sáng", done: true },
      { text: "Học tiếng Anh 1 giờ (Listening + Vocab)", done: false },
      { text: "Đi bộ 30 phút & ngủ trước 23h30", done: false }
    ],
    todos: [
      { id: "ht-1", text: "Kiểm tra email và tin nhắn quan trọng", done: true },
      { id: "ht-2", text: "Cập nhật bảng Tracking hôm nay", done: false },
      { id: "ht-3", text: "Đọc 20 trang sách buổi tối", done: false },
      { id: "ht-4", text: "Chuẩn bị kế hoạch cho ngày mai", done: false }
    ]
  };

  function loadDaily() {
    try {
      const raw = localStorage.getItem(DAILY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.priorities) && Array.isArray(parsed.todos)) {
          return parsed;
        }
      }
    } catch (_) {}
    return JSON.parse(JSON.stringify(DEFAULT_DAILY));
  }

  let daily = loadDaily();

  function saveDaily() {
    try {
      localStorage.setItem(DAILY_KEY, JSON.stringify(daily));
    } catch (_) {}
  }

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
      homeTodosList.innerHTML = `<li class="checklist-empty-msg">Chưa có công việc nào cho hôm nay. Thêm việc đầu tiên nhé!</li>`;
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
    if (!daily.priorities[idx]) return;
    daily.priorities[idx].done = !daily.priorities[idx].done;
    saveDaily();
    renderHomePriorities();
  });

  homePrioritiesList?.addEventListener("input", (e) => {
    const inp = e.target.closest("[data-home-priority-input]");
    if (!inp) return;
    const idx = parseInt(inp.dataset.homePriorityInput, 10);
    if (!daily.priorities[idx]) return;
    daily.priorities[idx].text = inp.value;
    saveDaily();
    const doneCount = daily.priorities.filter((p) => p.done && p.text.trim()).length;
    homePrioritiesPill.textContent = `${doneCount}/3 xong`;
  });

  homeAddTodoForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = homeNewTodoInput.value.trim();
    if (!text) return;
    daily.todos.unshift({
      id: `ht-${Date.now()}`,
      text,
      done: false
    });
    saveDaily();
    homeNewTodoInput.value = "";
    renderHomeTodos();
    showToast("Đã thêm việc mới!");
  });

  homeTodosList?.addEventListener("click", (e) => {
    const toggleBtn = e.target.closest("[data-home-toggle-todo]");
    if (toggleBtn) {
      const item = daily.todos.find((t) => t.id === toggleBtn.dataset.homeToggleTodo);
      if (item) {
        item.done = !item.done;
        saveDaily();
        renderHomeTodos();
      }
      return;
    }

    const delBtn = e.target.closest("[data-home-del-todo]");
    if (delBtn) {
      daily.todos = daily.todos.filter((t) => t.id !== delBtn.dataset.homeDelTodo);
      saveDaily();
      renderHomeTodos();
      showToast("Đã xóa công việc");
    }
  });

  homeTodosList?.addEventListener("input", (e) => {
    const inp = e.target.closest("[data-home-edit-todo]");
    if (!inp) return;
    const item = daily.todos.find((t) => t.id === inp.dataset.homeEditTodo);
    if (item) {
      item.text = inp.value;
      saveDaily();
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
  // Initial Render
  // ---------------------------------------------------------
  renderHero();
  renderReminderBanner();
  renderNotes();
  renderSchedule();
  renderHomePriorities();
  renderHomeTodos();
})();
