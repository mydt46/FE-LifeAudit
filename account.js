/* =========================================================
   Life Audit — Account Page Logic
   (Hồ sơ, Mục tiêu 3 targets, Nhắc nhở CRUD, Tài khoản)
   ========================================================= */

(() => {
  const ACCOUNT_STORAGE_KEY = "life_audit_account_v1";
  const SETTINGS_STORAGE_KEY = "life_audit_settings_v1";

  const PRESET_AVATARS = [
    {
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
      </svg>`
    },
    {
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
      </svg>`
    },
    {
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
      </svg>`
    },
    {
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
      </svg>`
    }
  ];

  const TARGET_META = {
    personal: { label: "Cá nhân", title: "Mục tiêu Cá nhân" },
    work: { label: "Work", title: "Mục tiêu Work" },
    family: { label: "Family", title: "Mục tiêu Family" }
  };

  const REMINDER_LABELS = {
    quarterly: { text: "Quarterly", cls: "rlabel-quarterly" },
    "semi-annual": { text: "Semi-annual", cls: "rlabel-semi-annual" },
    annual: { text: "Annual", cls: "rlabel-annual" }
  };

  const DEFAULT_STATE = {
    displayName: "Mỹ Đào Thị",
    bio: "Mỗi ngày tiến bộ thêm 1% ✨",
    avatarType: "preset",
    avatarValue: "bunny",
    targets: {
      personal: "TOEIC 785 & Đọc 24 cuốn sách",
      work: "Hoàn thành KPI & nâng cấp kỹ năng chuyên môn",
      family: "Du lịch cùng gia đình 2 chuyến/năm"
    },
    reminders: [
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
    ],
    email: "mydaothi@lifeaudit.app"
  };

  let state = loadState();
  let activeReminderFilter = "all";
  let editingTargetKey = null;
  let editingReminderId = null;
  let pendingDeleteReminderId = null;
  let pendingDeleteTimer = null;
  let pendingConfirmMode = null; // "logout" | "delete"
  let saveNameTimer = null;
  let saveBioTimer = null;
  let toastTimer = null;

  function loadState() {
    let base = JSON.parse(JSON.stringify(DEFAULT_STATE));

    // Sync profile & paperFx from shared settings if present
    try {
      const settingsRaw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (settingsRaw) {
        const s = JSON.parse(settingsRaw);
        if (s.paperFx === false) document.body.classList.add("no-paper-fx");
        if (s.displayName) base.displayName = s.displayName;
        if (s.avatarType) base.avatarType = s.avatarType;
        if (s.avatarValue) base.avatarValue = s.avatarValue;
      }
    } catch (_) {
      // Ignore
    }

    try {
      const accRaw = localStorage.getItem(ACCOUNT_STORAGE_KEY);
      if (accRaw) {
        const parsed = JSON.parse(accRaw);
        base = {
          ...base,
          ...parsed,
          targets: { ...base.targets, ...(parsed.targets || {}) },
          reminders: Array.isArray(parsed.reminders) ? parsed.reminders : base.reminders
        };
      }
    } catch (_) {
      // Ignore
    }

    return base;
  }

  function saveState() {
    try {
      localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(state));
      // Keep shared profile synced with index.html
      const existingSettings = JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) || "{}");
      localStorage.setItem(
        SETTINGS_STORAGE_KEY,
        JSON.stringify({
          ...existingSettings,
          displayName: state.displayName,
          avatarType: state.avatarType,
          avatarValue: state.avatarValue
        })
      );
    } catch (_) {
      // Ignore storage errors
    }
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

  function formatDateVN(isoDate) {
    if (!isoDate || !isoDate.includes("-")) return isoDate || "";
    const [y, m, d] = isoDate.split("-");
    return `${d}/${m}/${y}`;
  }

  const toastEl = document.getElementById("toast");
  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("show");
    }, 2200);
  }

  const ICON_CALENDAR_SM = `
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="18" rx="3" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  `;

  const ICON_EDIT = `
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
      <path d="m15 5 4 4" />
    </svg>
  `;

  const ICON_TRASH = `
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  `;

  // ---------------------------------------------------------
  // 1. Top Tabs Navigation
  // ---------------------------------------------------------
  const tabBtns = document.querySelectorAll("#accountTabsBar .tab-btn");
  const TAB_SECTION_MAP = {
    profile: "section-profile",
    goal: "section-goal",
    reminders: "section-reminders",
    account: "section-account"
  };

  tabBtns.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabBtns.forEach((t) => {
        t.classList.remove("active");
        t.setAttribute("aria-selected", "false");
      });
      tab.classList.add("active");
      tab.setAttribute("aria-selected", "true");

      const targetId = TAB_SECTION_MAP[tab.dataset.tab];
      const card = targetId ? document.getElementById(targetId) : null;
      if (card) {
        card.scrollIntoView({ behavior: "smooth", block: "nearest" });
        card.classList.remove("highlight-pulse");
        void card.offsetWidth;
        card.classList.add("highlight-pulse");
      }
    });
  });

  // ---------------------------------------------------------
  // 2. Hồ sơ (Avatar, Display Name, Bio)
  // ---------------------------------------------------------
  const avatarDisplay = document.getElementById("avatarDisplay");
  const changeAvatarBtn = document.getElementById("changeAvatarBtn");
  const avatarModal = document.getElementById("avatarModal");
  const presetAvatarsEl = document.getElementById("presetAvatars");
  const avatarFileInput = document.getElementById("avatarFileInput");
  const displayNameInput = document.getElementById("displayNameInput");
  const nameSavedBadge = document.getElementById("nameSavedBadge");
  const profileBioInput = document.getElementById("profileBioInput");
  const bioSavedBadge = document.getElementById("bioSavedBadge");

  function renderAvatar() {
    if (state.avatarType === "upload" && state.avatarValue) {
      avatarDisplay.innerHTML = `<img src="${state.avatarValue}" alt="Ảnh đại diện của ${escapeHtml(state.displayName)}" />`;
    } else {
      const preset = PRESET_AVATARS.find((a) => a.id === state.avatarValue) || PRESET_AVATARS[0];
      avatarDisplay.innerHTML = preset.svg;
    }
  }

  function renderPresetGrid() {
    presetAvatarsEl.innerHTML = "";
    PRESET_AVATARS.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className =
        "preset-avatar-btn" +
        (state.avatarType === "preset" && state.avatarValue === item.id ? " selected" : "");
      btn.title = item.label;
      btn.innerHTML = item.svg;
      btn.addEventListener("click", () => {
        state.avatarType = "preset";
        state.avatarValue = item.id;
        saveState();
        renderAvatar();
        renderPresetGrid();
        showToast(`Đã đổi ảnh đại diện thành ${item.label}`);
      });
      presetAvatarsEl.appendChild(btn);
    });
  }

  function openAvatarModal() {
    renderPresetGrid();
    avatarModal.hidden = false;
  }

  changeAvatarBtn?.addEventListener("click", openAvatarModal);
  avatarDisplay?.addEventListener("click", openAvatarModal);

  avatarFileInput?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast("Vui lòng chọn tệp hình ảnh hợp lệ");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      state.avatarType = "upload";
      state.avatarValue = String(reader.result);
      saveState();
      renderAvatar();
      renderPresetGrid();
      avatarModal.hidden = true;
      showToast("Đã cập nhật ảnh đại diện mới!");
    };
    reader.readAsDataURL(file);
  });

  displayNameInput.value = state.displayName;
  displayNameInput.addEventListener("input", () => {
    clearTimeout(saveNameTimer);
    saveNameTimer = setTimeout(() => {
      state.displayName = displayNameInput.value.trim() || "Bạn";
      saveState();
      nameSavedBadge.classList.add("visible");
      setTimeout(() => nameSavedBadge.classList.remove("visible"), 1500);
    }, 400);
  });

  profileBioInput.value = state.bio;
  profileBioInput.addEventListener("input", () => {
    clearTimeout(saveBioTimer);
    saveBioTimer = setTimeout(() => {
      state.bio = profileBioInput.value.trim();
      saveState();
      bioSavedBadge.classList.add("visible");
      setTimeout(() => bioSavedBadge.classList.remove("visible"), 1500);
    }, 400);
  });

  // ---------------------------------------------------------
  // 3. Mục tiêu (3 Targets: Cá nhân, Work, Family)
  // ---------------------------------------------------------
  const targetPersonalValue = document.getElementById("targetPersonalValue");
  const targetWorkValue = document.getElementById("targetWorkValue");
  const targetFamilyValue = document.getElementById("targetFamilyValue");
  const targetEditModal = document.getElementById("targetEditModal");
  const targetEditModalTitle = document.getElementById("targetEditModalTitle");
  const targetEditFieldLabel = document.getElementById("targetEditFieldLabel");
  const targetEditInput = document.getElementById("targetEditInput");
  const saveTargetEditBtn = document.getElementById("saveTargetEditBtn");

  function renderTargets() {
    targetPersonalValue.textContent = state.targets.personal;
    targetWorkValue.textContent = state.targets.work;
    targetFamilyValue.textContent = state.targets.family;
  }

  document.querySelectorAll("[data-edit-target]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.editTarget;
      const meta = TARGET_META[key];
      if (!meta) return;
      editingTargetKey = key;
      targetEditModalTitle.textContent = meta.title;
      targetEditFieldLabel.textContent = `Nội dung mục tiêu (${meta.label})`;
      targetEditInput.value = state.targets[key] || "";
      targetEditModal.hidden = false;
      setTimeout(() => targetEditInput.focus(), 40);
    });
  });

  function commitTargetEdit() {
    if (!editingTargetKey) return;
    const val = targetEditInput.value.trim();
    if (!val) {
      showToast("Vui lòng nhập nội dung mục tiêu");
      targetEditInput.focus();
      return;
    }
    state.targets[editingTargetKey] = val;
    saveState();
    renderTargets();
    targetEditModal.hidden = true;
    showToast(`Đã cập nhật mục tiêu ${TARGET_META[editingTargetKey].label}`);
    editingTargetKey = null;
  }

  saveTargetEditBtn?.addEventListener("click", commitTargetEdit);
  targetEditInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") commitTargetEdit();
  });

  // ---------------------------------------------------------
  // 4. Nhắc nhở (CRUD + Filter: Quarterly, Semi-annual, Annual)
  // ---------------------------------------------------------
  const addReminderBtn = document.getElementById("addReminderBtn");
  const reminderFilterBtns = document.querySelectorAll("#reminderFilterBar .todo-filter-btn");
  const remindersListEl = document.getElementById("remindersList");

  const reminderModal = document.getElementById("reminderModal");
  const reminderModalTitle = document.getElementById("reminderModalTitle");
  const reminderForm = document.getElementById("reminderForm");
  const reminderTitleInput = document.getElementById("reminderTitleInput");
  const reminderDateInput = document.getElementById("reminderDateInput");
  const reminderLabelSelect = document.getElementById("reminderLabelSelect");
  const saveReminderBtn = document.getElementById("saveReminderBtn");
  const toggleReminderReadBtn = document.getElementById("toggleReminderReadBtn");
  const toggleReminderReadText = document.getElementById("toggleReminderReadText");
  let draftReminderRead = false;

  function syncReadButtonUI(isRead) {
    if (!toggleReminderReadBtn || !toggleReminderReadText) return;
    toggleReminderReadBtn.classList.toggle("is-read", Boolean(isRead));
    toggleReminderReadBtn.setAttribute("aria-pressed", String(Boolean(isRead)));
    toggleReminderReadText.textContent = isRead ? "Đã đọc ✓" : "Đã đọc";
  }

  function clearPendingDeleteReminder() {
    pendingDeleteReminderId = null;
    clearTimeout(pendingDeleteTimer);
  }

  function renderReminders() {
    reminderFilterBtns.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.rfilter === activeReminderFilter);
    });

    const sorted = [...state.reminders].sort((a, b) => (a.date || "").localeCompare(b.date || ""));
    const filtered =
      activeReminderFilter === "all"
        ? sorted
        : sorted.filter((r) => r.label === activeReminderFilter);

    if (filtered.length === 0) {
      remindersListEl.innerHTML = `<div class="checklist-empty-msg">Chưa có nhắc nhở nào trong mục này. Bấm <strong>+ Thêm</strong> để tạo nhắc nhở mới!</div>`;
      return;
    }

    remindersListEl.innerHTML = filtered
      .map((rem) => {
        const meta = REMINDER_LABELS[rem.label] || REMINDER_LABELS.quarterly;
        const isConfirming = pendingDeleteReminderId === rem.id;
        const isRead = Boolean(rem.read);
        return `
          <div class="reminder-item ${isRead ? "is-read" : ""}" data-reminder-id="${escapeHtml(rem.id)}">
            <div class="reminder-main" data-open-reminder="${escapeHtml(rem.id)}" title="Bấm để xem hoặc sửa nhắc nhở">
              <span class="reminder-title">${escapeHtml(rem.title)}</span>
              <div class="reminder-meta">
                <span class="reminder-date">${ICON_CALENDAR_SM}${escapeHtml(formatDateVN(rem.date))}</span>
                <span class="reminder-label-pill ${meta.cls}">${meta.text}</span>
                ${isRead ? `<span class="reminder-read-tag">Đã đọc</span>` : ""}
              </div>
            </div>
            <div class="reminder-actions">
              <button type="button" class="task-icon-btn" data-edit-reminder="${escapeHtml(rem.id)}">
                ${ICON_EDIT}
                <span>Sửa</span>
              </button>
              <button type="button" class="task-icon-btn btn-delete" data-delete-reminder="${escapeHtml(rem.id)}">
                ${ICON_TRASH}
                <span>${isConfirming ? "Chắc chắn?" : "Xóa"}</span>
              </button>
            </div>
          </div>
        `;
      })
      .join("");
  }

  reminderFilterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeReminderFilter = btn.dataset.rfilter || "all";
      clearPendingDeleteReminder();
      renderReminders();
    });
  });

  function openAddReminderModal() {
    editingReminderId = null;
    draftReminderRead = false;
    reminderModalTitle.textContent = "Thêm nhắc nhở mới";
    saveReminderBtn.textContent = "Thêm nhắc nhở";
    reminderTitleInput.value = "";
    reminderDateInput.value = new Date().toISOString().slice(0, 10);
    reminderLabelSelect.value = activeReminderFilter === "all" ? "quarterly" : activeReminderFilter;
    syncReadButtonUI(false);
    reminderModal.hidden = false;
    setTimeout(() => reminderTitleInput.focus(), 40);
  }

  function openEditReminderModal(id) {
    const rem = state.reminders.find((r) => r.id === id);
    if (!rem) return;
    editingReminderId = rem.id;
    draftReminderRead = Boolean(rem.read);
    reminderModalTitle.textContent = "Chi tiết & Sửa nhắc nhở";
    saveReminderBtn.textContent = "Lưu thay đổi";
    reminderTitleInput.value = rem.title;
    reminderDateInput.value = rem.date;
    reminderLabelSelect.value = rem.label || "quarterly";
    syncReadButtonUI(draftReminderRead);
    reminderModal.hidden = false;
    setTimeout(() => reminderTitleInput.focus(), 40);
  }

  toggleReminderReadBtn?.addEventListener("click", () => {
    draftReminderRead = !draftReminderRead;
    syncReadButtonUI(draftReminderRead);

    if (editingReminderId) {
      const rem = state.reminders.find((r) => r.id === editingReminderId);
      if (rem) {
        rem.read = draftReminderRead;
        saveState();
        renderReminders();
        showToast(rem.read ? `Đã đánh dấu đã đọc "${rem.title}"` : `Đã chuyển về chưa đọc "${rem.title}"`);
      }
    }
  });

  addReminderBtn?.addEventListener("click", openAddReminderModal);

  reminderForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = reminderTitleInput.value.trim();
    const date = reminderDateInput.value;
    const label = reminderLabelSelect.value || "quarterly";

    if (!title || !date) {
      showToast("Vui lòng nhập đầy đủ tiêu đề và ngày nhắc nhở");
      return;
    }

    if (editingReminderId) {
      const rem = state.reminders.find((r) => r.id === editingReminderId);
      if (rem) {
        rem.title = title;
        rem.date = date;
        rem.label = label;
        rem.read = draftReminderRead;
      }
      showToast(`Đã cập nhật nhắc nhở "${title}"`);
    } else {
      state.reminders.push({
        id: `rem-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        title,
        date,
        label,
        read: draftReminderRead
      });
      showToast(`Đã thêm nhắc nhở "${title}"`);
    }

    saveState();
    renderReminders();
    reminderModal.hidden = true;
    editingReminderId = null;
  });

  remindersListEl?.addEventListener("click", (e) => {
    const editBtn = e.target.closest("[data-edit-reminder]");
    if (editBtn) {
      openEditReminderModal(editBtn.dataset.editReminder);
      return;
    }

    const delBtn = e.target.closest("[data-delete-reminder]");
    if (delBtn) {
      const id = delBtn.dataset.deleteReminder;
      const rem = state.reminders.find((r) => r.id === id);
      if (!rem) return;

      if (pendingDeleteReminderId !== id) {
        clearPendingDeleteReminder();
        pendingDeleteReminderId = id;
        renderReminders();
        showToast(`Bấm "Chắc chắn?" để xóa nhắc nhở "${rem.title}"`);
        pendingDeleteTimer = setTimeout(() => {
          pendingDeleteReminderId = null;
          renderReminders();
        }, 3200);
      } else {
        clearPendingDeleteReminder();
        state.reminders = state.reminders.filter((r) => r.id !== id);
        saveState();
        renderReminders();
        showToast(`Đã xóa nhắc nhở "${rem.title}"`);
      }
      return;
    }

    const openMain = e.target.closest("[data-open-reminder]");
    if (openMain) {
      openEditReminderModal(openMain.dataset.openReminder);
    }
  });

  // ---------------------------------------------------------
  // 5. Tài khoản (Email, Đăng xuất, Xóa tài khoản)
  // ---------------------------------------------------------
  const accountEmailInput = document.getElementById("accountEmailInput");
  const saveEmailBtn = document.getElementById("saveEmailBtn");
  const logoutBtn = document.getElementById("logoutBtn");
  const deleteAccountBtn = document.getElementById("deleteAccountBtn");

  const confirmAccountModal = document.getElementById("confirmAccountModal");
  const confirmAccountTitle = document.getElementById("confirmAccountTitle");
  const confirmAccountDesc = document.getElementById("confirmAccountDesc");
  const confirmAccountActionBtn = document.getElementById("confirmAccountActionBtn");

  accountEmailInput.value = state.email;

  function commitEmail() {
    const email = accountEmailInput.value.trim();
    const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    if (!valid) {
      showToast("Vui lòng nhập địa chỉ email hợp lệ");
      accountEmailInput.focus();
      return;
    }
    state.email = email;
    saveState();
    showToast(`Đã cập nhật email: ${email}`);
  }

  saveEmailBtn?.addEventListener("click", commitEmail);
  accountEmailInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") commitEmail();
  });

  function openConfirmModal(mode) {
    pendingConfirmMode = mode;
    if (mode === "logout") {
      confirmAccountTitle.textContent = "Đăng xuất tài khoản?";
      confirmAccountDesc.textContent = `Bạn có chắc muốn đăng xuất khỏi tài khoản ${state.email} trên trình duyệt này không? Dữ liệu cục bộ của bạn vẫn sẽ được giữ an toàn.`;
      confirmAccountActionBtn.textContent = "Đăng xuất";
      confirmAccountActionBtn.className = "btn-primary-brown";
    } else {
      confirmAccountTitle.textContent = "Xóa tài khoản vĩnh viễn?";
      confirmAccountDesc.textContent =
        "Hành động này sẽ xóa toàn bộ thông tin tài khoản, mục tiêu, nhắc nhở và dữ liệu Life Audit đã lưu trên trình duyệt này. Bạn không thể hoàn tác sau khi xóa.";
      confirmAccountActionBtn.textContent = "Xóa vĩnh viễn";
      confirmAccountActionBtn.className = "btn-danger-solid";
    }
    confirmAccountModal.hidden = false;
  }

  logoutBtn?.addEventListener("click", () => openConfirmModal("logout"));
  deleteAccountBtn?.addEventListener("click", () => openConfirmModal("delete"));

  confirmAccountActionBtn?.addEventListener("click", () => {
    if (pendingConfirmMode === "logout") {
      confirmAccountModal.hidden = true;
      showToast("Đã đăng xuất khỏi phiên làm việc!");
    } else if (pendingConfirmMode === "delete") {
      try {
        Object.keys(localStorage).forEach((k) => {
          if (k.startsWith("life_audit_")) localStorage.removeItem(k);
        });
      } catch (_) {
        // Ignore
      }
      state = JSON.parse(JSON.stringify(DEFAULT_STATE));
      displayNameInput.value = state.displayName;
      profileBioInput.value = state.bio;
      accountEmailInput.value = state.email;
      renderAvatar();
      renderTargets();
      renderReminders();
      confirmAccountModal.hidden = true;
      showToast("Đã xóa tài khoản và đặt lại dữ liệu về mặc định");
    }
    pendingConfirmMode = null;
  });

  // ---------------------------------------------------------
  // Modal Close Handlers
  // ---------------------------------------------------------
  const allModals = [avatarModal, targetEditModal, reminderModal, confirmAccountModal];

  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const m = document.getElementById(btn.dataset.closeModal);
      if (m) m.hidden = true;
    });
  });

  allModals.forEach((modal) => {
    modal?.addEventListener("click", (e) => {
      if (e.target === modal) modal.hidden = true;
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      allModals.forEach((m) => {
        if (m) m.hidden = true;
      });
    }
  });

  // ---------------------------------------------------------
  // Mobile Sidebar & Placeholder Nav Buttons
  // ---------------------------------------------------------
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
  renderAvatar();
  renderTargets();
  renderReminders();
})();
