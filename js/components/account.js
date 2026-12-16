/* =========================================================
   Life Audit — Account Page Component
   (Hồ sơ, Mục tiêu 3 targets, Nhắc nhở CRUD, Tài khoản)
   ========================================================= */

import {
  ACCOUNT_TAB_SECTION_MAP,
  ACCOUNT_TARGET_META,
  DEFAULT_ACCOUNT_STATE,
  PRESET_AVATARS,
  REMINDER_LABELS,
  STORAGE_KEYS,
  SVG_ICONS,
  TIMING_MS,
} from "../config/constants.js";
import * as api from "../services/api.js";
import {
  byId,
  clearStorageByPrefix,
  escapeHtml,
  formatDateVN,
  generateTempId,
  isValidEmail,
  normalizeReminderType,
  normalizeWhitespace,
  qsa,
  readStorageJson,
  showToast,
  toDbDateTimestamp,
  toDbReminderType,
  toLocalDateKeyFromTimestamp,
  writeStorageJson,
} from "../utils/helpers.js";
import { bindModals, closeModal, openModal } from "./modal.js";

// ---------------------------------------------------------
// Pure Data Helpers & Avatar Mappers
// ---------------------------------------------------------
function cloneDefaultAccountState() {
  return JSON.parse(JSON.stringify(DEFAULT_ACCOUNT_STATE));
}

function loadAccountState() {
  let base = cloneDefaultAccountState();
  const settings = readStorageJson(STORAGE_KEYS.SETTINGS, null);
  if (settings) {
    if (settings.displayName) base.displayName = settings.displayName;
    if (settings.avatarType) base.avatarType = settings.avatarType;
    if (settings.avatarValue) base.avatarValue = settings.avatarValue;
  }

  const parsed = readStorageJson(STORAGE_KEYS.ACCOUNT, null);
  if (parsed) {
    base = {
      ...base,
      ...parsed,
      targets: { ...base.targets, ...(parsed.targets || {}) },
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : base.reminders,
    };
  }
  return base;
}

function persistAccountState(state) {
  writeStorageJson(STORAGE_KEYS.ACCOUNT, state);
  const existingSettings = readStorageJson(STORAGE_KEYS.SETTINGS, {}) || {};
  writeStorageJson(STORAGE_KEYS.SETTINGS, {
    ...existingSettings,
    displayName: state.displayName,
    avatarType: state.avatarType,
    avatarValue: state.avatarValue,
  });
}

function parseAvatarFromDb(rawAvatar) {
  const trimmed = String(rawAvatar || "").trim();
  if (!trimmed) return { avatarType: "preset", avatarValue: "bunny" };

  if (trimmed.startsWith("<svg")) {
    const normalized = normalizeWhitespace(trimmed);
    const matched = PRESET_AVATARS.find((a) => normalizeWhitespace(a.svg) === normalized);
    return matched
      ? { avatarType: "preset", avatarValue: matched.id }
      : { avatarType: "svg", avatarValue: trimmed };
  }

  if (
    trimmed.startsWith("data:image/") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("/")
  ) {
    return { avatarType: "upload", avatarValue: trimmed };
  }

  const byIdMatch = PRESET_AVATARS.find((a) => a.id === trimmed);
  return { avatarType: "preset", avatarValue: byIdMatch ? byIdMatch.id : "bunny" };
}

function serializeAvatarForDb(state) {
  if (state.avatarType === "upload" || state.avatarType === "svg") {
    return state.avatarValue || "";
  }
  const preset = PRESET_AVATARS.find((a) => a.id === state.avatarValue) || PRESET_AVATARS[0];
  return preset.svg;
}

function collectAccountDom() {
  return {
    tabBtns: qsa("#accountTabsBar .tab-btn"),
    avatarDisplay: byId("avatarDisplay"),
    changeAvatarBtn: byId("changeAvatarBtn"),
    avatarModal: byId("avatarModal"),
    presetAvatarsEl: byId("presetAvatars"),
    avatarFileInput: byId("avatarFileInput"),
    displayNameInput: byId("displayNameInput"),
    nameSavedBadge: byId("nameSavedBadge"),
    profileBioInput: byId("profileBioInput"),
    bioSavedBadge: byId("bioSavedBadge"),
    targetPersonalValue: byId("targetPersonalValue"),
    targetWorkValue: byId("targetWorkValue"),
    targetFamilyValue: byId("targetFamilyValue"),
    targetEditModal: byId("targetEditModal"),
    targetEditModalTitle: byId("targetEditModalTitle"),
    targetEditFieldLabel: byId("targetEditFieldLabel"),
    targetEditInput: byId("targetEditInput"),
    saveTargetEditBtn: byId("saveTargetEditBtn"),
    addReminderBtn: byId("addReminderBtn"),
    reminderFilterBtns: qsa("#reminderFilterBar .todo-filter-btn"),
    remindersListEl: byId("remindersList"),
    reminderModal: byId("reminderModal"),
    reminderModalTitle: byId("reminderModalTitle"),
    reminderForm: byId("reminderForm"),
    reminderTitleInput: byId("reminderTitleInput"),
    reminderDateInput: byId("reminderDateInput"),
    reminderLabelSelect: byId("reminderLabelSelect"),
    saveReminderBtn: byId("saveReminderBtn"),
    toggleReminderReadBtn: byId("toggleReminderReadBtn"),
    toggleReminderReadText: byId("toggleReminderReadText"),
    accountEmailInput: byId("accountEmailInput"),
    saveEmailBtn: byId("saveEmailBtn"),
    logoutBtn: byId("logoutBtn"),
    deleteAccountBtn: byId("deleteAccountBtn"),
    confirmAccountModal: byId("confirmAccountModal"),
    confirmAccountTitle: byId("confirmAccountTitle"),
    confirmAccountDesc: byId("confirmAccountDesc"),
    confirmAccountActionBtn: byId("confirmAccountActionBtn"),
  };
}

// ---------------------------------------------------------
// Main Account Controller
// ---------------------------------------------------------
export function initAccountPage() {
  const dom = collectAccountDom();
  const urlParams = new URLSearchParams(window.location.search);

  let state = loadAccountState();
  let activeReminderFilter = "all";
  let editingTargetKey = null;
  let editingReminderId = null;
  let draftReminderRead = false;
  let pendingDeleteReminderId = null;
  let pendingDeleteTimer = null;
  let pendingConfirmMode = null;
  let saveNameTimer = null;
  let saveBioTimer = null;

  const saveState = () => persistAccountState(state);

  function syncAccountFields(fields) {
    if (state.userId == null) return;
    api.updateAccountFields(state.userId, fields).catch(() => {});
  }

  function syncUpdateReminder(rem) {
    if (state.userId == null || rem.reminderId == null) return;
    api
      .updateReminder(state.userId, rem.reminderId, {
        title: rem.title,
        type: toDbReminderType(rem.label),
        reminder_date: toDbDateTimestamp(rem.date),
        is_read: Boolean(rem.read),
      })
      .catch(() => {});
  }

  function clearPendingDeleteReminder() {
    pendingDeleteReminderId = null;
    clearTimeout(pendingDeleteTimer);
  }

  // --- Render Functions ---
  function renderAvatar() {
    if (state.avatarType === "upload" && state.avatarValue) {
      dom.avatarDisplay.innerHTML = `<img src="${escapeHtml(state.avatarValue)}" alt="Ảnh đại diện của ${escapeHtml(state.displayName)}" />`;
    } else if (state.avatarType === "svg" && state.avatarValue) {
      dom.avatarDisplay.innerHTML = state.avatarValue;
    } else {
      const preset = PRESET_AVATARS.find((a) => a.id === state.avatarValue) || PRESET_AVATARS[0];
      dom.avatarDisplay.innerHTML = preset.svg;
    }
  }

  function renderPresetGrid() {
    dom.presetAvatarsEl.innerHTML = "";
    PRESET_AVATARS.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      const isSelected = state.avatarType === "preset" && state.avatarValue === item.id;
      btn.className = `preset-avatar-btn${isSelected ? " selected" : ""}`;
      btn.title = item.label;
      btn.innerHTML = item.svg;
      btn.addEventListener("click", () => {
        state.avatarType = "preset";
        state.avatarValue = item.id;
        saveState();
        syncAccountFields({ avatar: serializeAvatarForDb(state) });
        renderAvatar();
        renderPresetGrid();
        showToast(`Đã đổi ảnh đại diện thành ${item.label}`);
      });
      dom.presetAvatarsEl.appendChild(btn);
    });
  }

  function renderTargets() {
    dom.targetPersonalValue.textContent = state.targets.personal;
    dom.targetWorkValue.textContent = state.targets.work;
    dom.targetFamilyValue.textContent = state.targets.family;
  }

  function syncReadButtonUI(isRead) {
    if (!dom.toggleReminderReadBtn || !dom.toggleReminderReadText) return;
    dom.toggleReminderReadBtn.classList.toggle("is-read", Boolean(isRead));
    dom.toggleReminderReadBtn.setAttribute("aria-pressed", String(Boolean(isRead)));
    dom.toggleReminderReadText.textContent = isRead ? "Đã đọc ✓" : "Đã đọc";
  }

  function renderReminders() {
    dom.reminderFilterBtns.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.rfilter === activeReminderFilter);
    });

    const sorted = [...state.reminders].sort((a, b) => (a.date || "").localeCompare(b.date || ""));
    const filtered =
      activeReminderFilter === "all"
        ? sorted
        : sorted.filter((r) => r.label === activeReminderFilter);

    if (filtered.length === 0) {
      dom.remindersListEl.innerHTML = `<div class="checklist-empty-msg">Chưa có nhắc nhở nào trong mục này. Bấm <strong>+ Thêm</strong> để tạo nhắc nhở mới!</div>`;
      return;
    }

    dom.remindersListEl.innerHTML = filtered
      .map((rem) => {
        const meta = REMINDER_LABELS[rem.label] || REMINDER_LABELS.quarterly;
        const isConfirming = pendingDeleteReminderId === rem.id;
        const isRead = Boolean(rem.read);
        return `
          <div class="reminder-item ${isRead ? "is-read" : ""}" data-reminder-id="${escapeHtml(rem.id)}">
            <div class="reminder-main" data-open-reminder="${escapeHtml(rem.id)}" title="Bấm để xem hoặc sửa nhắc nhở">
              <span class="reminder-title">${escapeHtml(rem.title)}</span>
              <div class="reminder-meta">
                <span class="reminder-date">${SVG_ICONS.CALENDAR_SM}${escapeHtml(formatDateVN(rem.date))}</span>
                <span class="reminder-label-pill ${meta.cls}">${meta.text}</span>
                ${isRead ? `<span class="reminder-read-tag">Đã đọc</span>` : ""}
              </div>
            </div>
            <div class="reminder-actions">
              <button type="button" class="task-icon-btn" data-edit-reminder="${escapeHtml(rem.id)}">
                ${SVG_ICONS.EDIT}<span>Sửa</span>
              </button>
              <button type="button" class="task-icon-btn btn-delete" data-delete-reminder="${escapeHtml(rem.id)}">
                ${SVG_ICONS.TRASH}<span>${isConfirming ? "Chắc chắn?" : "Xóa"}</span>
              </button>
            </div>
          </div>
        `;
      })
      .join("");
  }

  function renderAll() {
    dom.displayNameInput.value = state.displayName;
    dom.profileBioInput.value = state.bio;
    dom.accountEmailInput.value = state.email;
    renderAvatar();
    renderTargets();
    renderReminders();
  }

  // --- Section Binders ---
  function bindTabs() {
    dom.tabBtns.forEach((tab) => {
      tab.addEventListener("click", () => {
        dom.tabBtns.forEach((t) => {
          t.classList.remove("active");
          t.setAttribute("aria-selected", "false");
        });
        tab.classList.add("active");
        tab.setAttribute("aria-selected", "true");

        const targetId = ACCOUNT_TAB_SECTION_MAP[tab.dataset.tab];
        const card = targetId ? byId(targetId) : null;
        if (card) {
          card.scrollIntoView({ behavior: "smooth", block: "nearest" });
          card.classList.remove("highlight-pulse");
          void card.offsetWidth;
          card.classList.add("highlight-pulse");
        }
      });
    });
  }

  function bindProfileSection() {
    const openAvatarModal = () => {
      renderPresetGrid();
      openModal(dom.avatarModal);
    };

    dom.changeAvatarBtn?.addEventListener("click", openAvatarModal);
    dom.avatarDisplay?.addEventListener("click", openAvatarModal);

    dom.avatarFileInput?.addEventListener("change", (e) => {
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
        syncAccountFields({ avatar: serializeAvatarForDb(state) });
        renderAvatar();
        renderPresetGrid();
        closeModal(dom.avatarModal);
        showToast("Đã cập nhật ảnh đại diện mới!");
      };
      reader.readAsDataURL(file);
    });

    dom.displayNameInput?.addEventListener("input", () => {
      clearTimeout(saveNameTimer);
      saveNameTimer = setTimeout(() => {
        state.displayName = dom.displayNameInput.value.trim() || "Bạn";
        saveState();
        syncAccountFields({ full_name: state.displayName });
        dom.nameSavedBadge.classList.add("visible");
        setTimeout(() => dom.nameSavedBadge.classList.remove("visible"), TIMING_MS.SAVED_BADGE);
      }, TIMING_MS.DEBOUNCE_PROFILE);
    });

    dom.profileBioInput?.addEventListener("input", () => {
      clearTimeout(saveBioTimer);
      saveBioTimer = setTimeout(() => {
        state.bio = dom.profileBioInput.value.trim();
        saveState();
        syncAccountFields({ quote: state.bio });
        dom.bioSavedBadge.classList.add("visible");
        setTimeout(() => dom.bioSavedBadge.classList.remove("visible"), TIMING_MS.SAVED_BADGE);
      }, TIMING_MS.DEBOUNCE_PROFILE);
    });
  }

  function bindTargetsSection() {
    qsa("[data-edit-target]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.editTarget;
        const meta = ACCOUNT_TARGET_META[key];
        if (!meta) return;
        editingTargetKey = key;
        dom.targetEditModalTitle.textContent = meta.title;
        dom.targetEditFieldLabel.textContent = `Nội dung mục tiêu (${meta.label})`;
        dom.targetEditInput.value = state.targets[key] || "";
        openModal(dom.targetEditModal, dom.targetEditInput);
      });
    });

    const commitTargetEdit = () => {
      if (!editingTargetKey) return;
      const val = dom.targetEditInput.value.trim();
      if (!val) {
        showToast("Vui lòng nhập nội dung mục tiêu");
        dom.targetEditInput.focus();
        return;
      }
      const meta = ACCOUNT_TARGET_META[editingTargetKey];
      state.targets[editingTargetKey] = val;
      saveState();
      if (meta?.dbColumn) syncAccountFields({ [meta.dbColumn]: val });
      renderTargets();
      closeModal(dom.targetEditModal);
      showToast(`Đã cập nhật mục tiêu ${meta.label}`);
      editingTargetKey = null;
    };

    dom.saveTargetEditBtn?.addEventListener("click", commitTargetEdit);
    dom.targetEditInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") commitTargetEdit();
    });
  }

  function openAddReminderModal() {
    editingReminderId = null;
    draftReminderRead = false;
    dom.reminderModalTitle.textContent = "Thêm nhắc nhở mới";
    dom.saveReminderBtn.textContent = "Thêm nhắc nhở";
    dom.reminderTitleInput.value = "";
    dom.reminderDateInput.value = new Date().toISOString().slice(0, 10);
    dom.reminderLabelSelect.value = activeReminderFilter === "all" ? "quarterly" : activeReminderFilter;
    syncReadButtonUI(false);
    openModal(dom.reminderModal, dom.reminderTitleInput);
  }

  function openEditReminderModal(id) {
    const rem = state.reminders.find((r) => r.id === id);
    if (!rem) return;
    editingReminderId = rem.id;
    draftReminderRead = Boolean(rem.read);
    dom.reminderModalTitle.textContent = "Chi tiết & Sửa nhắc nhở";
    dom.saveReminderBtn.textContent = "Lưu thay đổi";
    dom.reminderTitleInput.value = rem.title;
    dom.reminderDateInput.value = rem.date;
    dom.reminderLabelSelect.value = rem.label || "quarterly";
    syncReadButtonUI(draftReminderRead);
    openModal(dom.reminderModal, dom.reminderTitleInput);
  }

  function handleDeleteReminderClick(id) {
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
      }, TIMING_MS.CONFIRM_DELETE_SHORT);
      return;
    }

    clearPendingDeleteReminder();
    if (rem.reminderId != null && state.userId != null) {
      api.deleteReminder(state.userId, rem.reminderId).catch(() => {});
    }
    state.reminders = state.reminders.filter((r) => r.id !== id);
    saveState();
    renderReminders();
    showToast(`Đã xóa nhắc nhở "${rem.title}"`);
  }

  function bindRemindersSection() {
    dom.reminderFilterBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        activeReminderFilter = btn.dataset.rfilter || "all";
        clearPendingDeleteReminder();
        renderReminders();
      });
    });

    dom.addReminderBtn?.addEventListener("click", openAddReminderModal);

    dom.toggleReminderReadBtn?.addEventListener("click", () => {
      draftReminderRead = !draftReminderRead;
      syncReadButtonUI(draftReminderRead);
      if (!editingReminderId) return;
      const rem = state.reminders.find((r) => r.id === editingReminderId);
      if (rem) {
        rem.read = draftReminderRead;
        saveState();
        syncUpdateReminder(rem);
        renderReminders();
        showToast(
          rem.read ? `Đã đánh dấu đã đọc "${rem.title}"` : `Đã chuyển về chưa đọc "${rem.title}"`
        );
      }
    });

    dom.reminderForm?.addEventListener("submit", (e) => {
      e.preventDefault();
      const title = dom.reminderTitleInput.value.trim();
      const date = dom.reminderDateInput.value;
      const label = dom.reminderLabelSelect.value || "quarterly";
      if (!title || !date) {
        showToast("Vui lòng nhập đầy đủ tiêu đề và ngày nhắc nhở");
        return;
      }

      if (editingReminderId) {
        const rem = state.reminders.find((r) => r.id === editingReminderId);
        if (rem) {
          Object.assign(rem, { title, date, label, read: draftReminderRead });
          syncUpdateReminder(rem);
        }
        showToast(`Đã cập nhật nhắc nhở "${title}"`);
      } else {
        const newRem = {
          id: generateTempId("rem"),
          reminderId: null,
          title,
          date,
          label,
          read: draftReminderRead,
        };
        state.reminders.push(newRem);
        showToast(`Đã thêm nhắc nhở "${title}"`);

        if (state.userId != null) {
          api
            .createReminder({
              user_id: state.userId,
              title: newRem.title,
              type: toDbReminderType(newRem.label),
              reminder_date: toDbDateTimestamp(newRem.date),
              is_read: Boolean(newRem.read),
            })
            .then((insertedId) => {
              if (insertedId != null) {
                newRem.reminderId = insertedId;
                newRem.id = String(insertedId);
                saveState();
                renderReminders();
              }
            })
            .catch(() => {});
        }
      }

      saveState();
      renderReminders();
      closeModal(dom.reminderModal);
      editingReminderId = null;
    });

    dom.remindersListEl?.addEventListener("click", (e) => {
      const editBtn = e.target.closest("[data-edit-reminder]");
      if (editBtn) return openEditReminderModal(editBtn.dataset.editReminder);
      const delBtn = e.target.closest("[data-delete-reminder]");
      if (delBtn) return handleDeleteReminderClick(delBtn.dataset.deleteReminder);
      const openMain = e.target.closest("[data-open-reminder]");
      if (openMain) openEditReminderModal(openMain.dataset.openReminder);
    });
  }

  function bindAccountActionsSection() {
    const commitEmail = () => {
      const email = dom.accountEmailInput.value.trim();
      if (!isValidEmail(email)) {
        showToast("Vui lòng nhập địa chỉ email hợp lệ");
        dom.accountEmailInput.focus();
        return;
      }
      state.email = email;
      saveState();
      syncAccountFields({ email });
      showToast(`Đã cập nhật email: ${email}`);
    };

    dom.saveEmailBtn?.addEventListener("click", commitEmail);
    dom.accountEmailInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") commitEmail();
    });

    const openConfirmModal = (mode) => {
      pendingConfirmMode = mode;
      if (mode === "logout") {
        dom.confirmAccountTitle.textContent = "Đăng xuất tài khoản?";
        dom.confirmAccountDesc.textContent = `Bạn có chắc muốn đăng xuất khỏi tài khoản ${state.email} trên trình duyệt này không? Dữ liệu cục bộ của bạn vẫn sẽ được giữ an toàn.`;
        dom.confirmAccountActionBtn.textContent = "Đăng xuất";
        dom.confirmAccountActionBtn.className = "btn-primary-brown";
      } else {
        dom.confirmAccountTitle.textContent = "Xóa tài khoản vĩnh viễn?";
        dom.confirmAccountDesc.textContent =
          "Hành động này sẽ xóa toàn bộ thông tin tài khoản, mục tiêu, nhắc nhở và dữ liệu Life Audit đã lưu trên trình duyệt này. Bạn không thể hoàn tác sau khi xóa.";
        dom.confirmAccountActionBtn.textContent = "Xóa vĩnh viễn";
        dom.confirmAccountActionBtn.className = "btn-danger-solid";
      }
      openModal(dom.confirmAccountModal);
    };

    dom.logoutBtn?.addEventListener("click", () => openConfirmModal("logout"));
    dom.deleteAccountBtn?.addEventListener("click", () => openConfirmModal("delete"));

    dom.confirmAccountActionBtn?.addEventListener("click", () => {
      if (pendingConfirmMode === "logout") {
        closeModal(dom.confirmAccountModal);
        showToast("Đã đăng xuất khỏi phiên làm việc!");
      } else if (pendingConfirmMode === "delete") {
        clearStorageByPrefix(STORAGE_KEYS.PREFIX);
        state = cloneDefaultAccountState();
        renderAll();
        closeModal(dom.confirmAccountModal);
        showToast("Đã xóa tài khoản và đặt lại dữ liệu về mặc định");
      }
      pendingConfirmMode = null;
    });
  }

  async function hydrateFromSupabase() {
    try {
      const result = await api.fetchAccountAndReminders({
        userIdParam: urlParams.get("user_id"),
        emailParam: urlParams.get("email"),
      });
      if (!result || !result.account) {
        console.warn("[Account] Không tìm thấy bản ghi nào trong bảng public.accounts.");
        return;
      }

      const { account, reminders } = result;
      const parsedAvatar = parseAvatarFromDb(account.avatar);
      state = {
        ...state,
        userId: account.user_id,
        email: account.email || "",
        displayName: account.full_name || "",
        bio: account.quote || "",
        avatarType: parsedAvatar.avatarType,
        avatarValue: parsedAvatar.avatarValue,
        targets: {
          personal: account.life_goal || "",
          work: account.work_goal || "",
          family: account.family_goal || "",
        },
        reminders: reminders.map((row) => ({
          id: String(row.reminder_id),
          reminderId: row.reminder_id,
          title: row.title || "",
          date: toLocalDateKeyFromTimestamp(row.reminder_date),
          label: normalizeReminderType(row.type),
          read: Boolean(row.is_read),
        })),
      };

      saveState();
      renderAll();
    } catch (_) {
      showToast("Không thể tải dữ liệu từ Supabase, đang hiển thị dữ liệu cục bộ");
    }
  }

  bindTabs();
  bindProfileSection();
  bindTargetsSection();
  bindRemindersSection();
  bindAccountActionsSection();
  bindModals({
    modals: [dom.avatarModal, dom.targetEditModal, dom.reminderModal, dom.confirmAccountModal],
  });

  renderAll();
  hydrateFromSupabase();
}
