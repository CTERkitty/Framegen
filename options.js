(function framegenOptions() {
  'use strict';

  const Profiles = globalThis.FramegenProfiles;
  if (!Profiles) throw new Error('Framegen 配置存储不可用');

  const $ = (id) => document.getElementById(id);
  const BOOLEAN_FIELDS = Object.freeze([
    'fg', 'sr', 'srWithFg', 'hdr', 'anime', 'guard', 'fillDisplay', 'hoverReveal', 'showBar',
    'showFps', 'showWatermark', 'showWarnings', 'subtitleOverlay', 'compare', 'debug',
    'autoStart', 'periodicRepair', 'cadenceSmoothing', 'renderCubic', 'motionAdaptive', 'limitToDisplay',
  ]);
  // The advanced switches sit inside the collapsed group of options.html; only their state is counted here.
  const ADVANCED_ENHANCEMENT_FIELDS = Object.freeze([
    'anime', 'guard', 'periodicRepair', 'cadenceSmoothing', 'renderCubic', 'motionAdaptive', 'limitToDisplay',
  ]);
  const FPS_LIMIT_PRESETS = Profiles.FPS_LIMIT_PRESETS;
  const STORE_MUTATION_CONTROLS = Object.freeze([
    'profileSelect', 'newProfile', 'duplicateProfile', 'renameProfile',
    'deleteProfile', 'saveProfile', 'resetDraft', 'applySettings',
  ]);
  let storageSnapshot = {};
  let store = null;
  let runtimeSettings = null;
  let selectedProfileId = null;
  let draftSettings = null;
  let draftOrigin = null;
  let draftSource = 'current';
  let dialogMode = null;
  let externalChangeNotice = false;
  let lastMessage = '';
  let profileStoreReadOnly = false;
  let profileStoreError = '';

  function enterProfileStoreReadOnly(error, status = '配置存储为只读') {
    profileStoreReadOnly = true;
    profileStoreError = error?.message || '配置为只读';
    $('runtimeStatus').textContent = status;
    $('editState').textContent = profileStoreError;
    for (const id of STORE_MUTATION_CONTROLS) $(id).disabled = true;
    for (const id of ['profileDialog', 'deleteDialog']) {
      const dialog = $(id);
      if (dialog.open) dialog.close();
    }
  }

  function leaveProfileStoreReadOnly() {
    profileStoreReadOnly = false;
    profileStoreError = '';
    for (const id of STORE_MUTATION_CONTROLS) $(id).disabled = false;
  }

  function settingsCopy(settings) {
    return { ...Profiles.sanitizeSettings(settings) };
  }

  function currentProfile() {
    return selectedProfileId ? Profiles.getProfile(store, selectedProfileId) : null;
  }

  function loadCurrentDraft() {
    selectedProfileId = null;
    draftSettings = settingsCopy(runtimeSettings);
    draftOrigin = settingsCopy(runtimeSettings);
    draftSource = 'current';
  }

  function loadProfileDraft(profileId) {
    const selection = Profiles.resolveProfileSelection(store, profileId, runtimeSettings);
    if (selection.source === 'current') {
      loadCurrentDraft();
      return;
    }
    selectedProfileId = selection.selectedProfileId;
    draftSettings = settingsCopy(selection.settings);
    draftOrigin = settingsCopy(selection.settings);
    draftSource = 'profile';
  }

  function createProfileId() {
    const token = globalThis.crypto?.randomUUID
      ? globalThis.crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
    return `custom-${token}`.slice(0, 63);
  }

  function fpsLimitFromSlider() {
    const index = Math.max(0, Math.min(
      FPS_LIMIT_PRESETS.length - 1,
      Math.round(Number($('fpsLimit').value) || 0),
    ));
    return FPS_LIMIT_PRESETS[index];
  }

  function updateFpsLimitPresentation() {
    const input = $('fpsLimit');
    const value = fpsLimitFromSlider();
    const label = value === null ? '不限' : `${value} FPS`;
    const ratio = Number(input.value) / Math.max(1, FPS_LIMIT_PRESETS.length - 1);
    input.style.setProperty('--fill', `${ratio * 100}%`);
    input.setAttribute('aria-valuetext', label);
    $('fpsLimitValue').value = label;
    $('fpsLimitValue').textContent = label;
  }

  function renderFpsLimitScale() {
    const values = [15, 60, 120, 240, null];
    const maxIndex = FPS_LIMIT_PRESETS.length - 1;
    $('fpsLimitScale').replaceChildren(...values.map(value => {
      const mark = document.createElement('span');
      const position = Profiles.fpsLimitPresetIndex(value) / maxIndex * 100;
      const offset = Number((7.5 * (1 - 2 * position / 100)).toFixed(3));
      mark.textContent = value === null ? '∞' : String(value);
      mark.style.setProperty('--position', `${position}%`);
      mark.style.setProperty('--offset', `${offset}px`);
      return mark;
    }));
  }

  function updateRateControlVisibility(factor) {
    const custom = factor === 'target';
    const auto = factor === 'auto';
    $('targetFpsRow').hidden = !custom;
    $('targetFps').disabled = !custom;
    $('targetFps').required = custom;
    $('fpsLimitRow').hidden = !auto;
    $('fpsLimit').disabled = !auto;
    $('fillDisplayRow').hidden = factor !== 'hz' && factor !== 'target';
  }

  function validateVisibleRateControl() {
    if (draftSettings.factor !== 'target') return true;
    if ($('targetFps').checkValidity()) return true;
    $('targetFps').reportValidity();
    lastMessage = '请输入 2–1000 的自定义帧率';
    renderStatus();
    return false;
  }

  function updateAutoStartControls() {
    $('autoStartMaxFps').disabled = !$('autoStart').checked;
  }

  // The options page previews the theme immediately; the value is saved like any other setting.
  function applyTheme(theme) {
    const root = document.documentElement;
    if (theme === 'light' || theme === 'dark') root.dataset.theme = theme;
    else delete root.dataset.theme;
  }

  function readThemePicker() {
    const picked = document.querySelector('.theme-option[aria-checked="true"]');
    return picked ? picked.dataset.value : 'auto';
  }

  function writeThemePicker(theme) {
    for (const option of document.querySelectorAll('.theme-option')) {
      option.setAttribute('aria-checked', String(option.dataset.value === theme));
    }
  }

  function readForm() {
    const candidate = {
      theme: readThemePicker(),
      factor: $('factor').value,
      targetFps: Number($('targetFps').value),
      autoStartMaxFps: Number($('autoStartMaxFps').value),
      fpsLimit: fpsLimitFromSlider(),
      res: Number($('res').value),
      model: $('model').value,
      flowUpsample: $('flowUpsample').value,
      sharpness: Number($('sharpness').value),
    };
    for (const key of BOOLEAN_FIELDS) candidate[key] = $(key).checked;
    draftSettings = settingsCopy(candidate);
    applyTheme(draftSettings.theme);
    updateRateControlVisibility(draftSettings.factor);
    updateAutoStartControls();
  }

  function updateAdvancedEnhancementCount() {
    const badge = $('advancedEnhancementCount');
    if (!badge) return;
    const enabled = ADVANCED_ENHANCEMENT_FIELDS.filter((key) => $(key).checked).length;
    badge.textContent = `已开启 ${enabled} 项`;
    badge.classList.toggle('is-active', enabled > 0);
  }

  function writeForm(settings) {
    const clean = Profiles.sanitizeSettings(settings);
    $('factor').value = String(clean.factor);
    $('targetFps').value = String(clean.targetFps);
    $('autoStartMaxFps').value = String(clean.autoStartMaxFps);
    $('fpsLimit').value = String(Profiles.fpsLimitPresetIndex(clean.fpsLimit));
    updateFpsLimitPresentation();
    $('res').value = String(clean.res);
    $('model').value = clean.model;
    $('flowUpsample').value = clean.flowUpsample;
    $('sharpness').value = String(clean.sharpness);
    writeThemePicker(clean.theme);
    for (const key of BOOLEAN_FIELDS) $(key).checked = clean[key];
    updateRateControlVisibility(clean.factor);
    updateAutoStartControls();
    updateAdvancedEnhancementCount();
  }

  function renderProfileSelect() {
    const current = document.createElement('option');
    current.value = '';
    current.textContent = '当前设置';
    const children = [current];
    const profiles = Profiles.profileList(store);
    if (profiles.length > 0) {
      const group = document.createElement('optgroup');
      group.label = '我的配置';
      for (const profile of profiles) {
        const option = document.createElement('option');
        option.value = profile.id;
        option.textContent = profile.name;
        group.append(option);
      }
      children.push(group);
    }
    $('profileSelect').replaceChildren(...children);
    $('profileSelect').value = selectedProfileId || '';
  }

  function renderStatus() {
    if (profileStoreReadOnly) {
      $('runtimeStatus').textContent = '配置存储为只读';
      $('editState').textContent = profileStoreError || '配置为只读';
      for (const id of STORE_MUTATION_CONTROLS) $(id).disabled = true;
      return;
    }
    const selected = currentProfile();
    const lastApplied = Profiles.getProfile(store, store.lastAppliedProfileId);
    const lastAppliedMatches = lastApplied
      && Profiles.settingsEqual(lastApplied.settings, runtimeSettings);

    if (lastAppliedMatches) {
      $('runtimeStatus').innerHTML = `当前: <strong>${escapeHtml(lastApplied.name)}</strong>`;
    } else if (lastApplied) {
      $('runtimeStatus').innerHTML = `<strong>当前设置</strong> · 在 ${escapeHtml(lastApplied.name)} 之后已修改`;
    } else {
      $('runtimeStatus').innerHTML = '当前: <strong>自定义设置</strong>';
    }

    const hasDraftEdits = !Profiles.settingsEqual(draftSettings, draftOrigin);
    const pendingRuntimeChange = !Profiles.settingsEqual(draftSettings, runtimeSettings);
    const pendingProfileChange = !!selected
      && selected.id !== store.lastAppliedProfileId;
    const pendingApply = pendingRuntimeChange || pendingProfileChange;
    const selectedModified = selected
      ? !Profiles.settingsEqual(draftSettings, selected.settings)
      : pendingRuntimeChange;

    if (externalChangeNotice) {
      $('editState').textContent = '已在另一个标签页中修改';
    } else if (lastMessage) {
      $('editState').textContent = lastMessage;
    } else if (hasDraftEdits || selectedModified) {
      $('editState').textContent = '未保存的预览';
    } else if (selected && pendingApply) {
      $('editState').textContent = `正在预览 ${selected.name}`;
    } else {
      $('editState').textContent = '已是最新';
    }

    // 重置是"恢复默认设置"，不是"撤销未保存的修改"：只要不是只读就必须能按。
    // 旧逻辑在没有草稿改动时把按钮禁用，导致已应用非默认设置的用户按不动它。
    $('resetDraft').disabled = false;
    $('applySettings').disabled = !pendingApply;
    $('saveProfile').hidden = !selected;
    $('saveProfile').disabled = !selected || !selectedModified;
    $('saveProfile').textContent = '保存配置';
    for (const id of ['renameProfile', 'deleteProfile', 'duplicateProfile']) {
      $(id).disabled = !selected;
      $(id).hidden = !selected;
    }
  }

  function escapeHtml(value) {
    const span = document.createElement('span');
    span.textContent = String(value);
    return span.innerHTML;
  }

  function renderAll({ write = false } = {}) {
    if (write) writeForm(draftSettings);
    renderProfileSelect();
    renderStatus();
  }

  function selectProfile(id) {
    if (!id) loadCurrentDraft();
    else loadProfileDraft(id);
    externalChangeNotice = false;
    lastMessage = '';
    renderAll({ write: true });
  }

  async function persistStore(nextStore = store) {
    if (profileStoreReadOnly) throw new Profiles.ProfileStoreError('配置为只读');
    await chrome.storage.local.set({ [Profiles.STORE_KEY]: nextStore });
    store = nextStore;
    storageSnapshot[Profiles.STORE_KEY] = nextStore;
    return nextStore;
  }

  async function applyDraft() {
    if (profileStoreReadOnly) return;
    if (!validateVisibleRateControl()) return;
    const selected = currentProfile();
    const pendingRuntimeChange = !Profiles.settingsEqual(draftSettings, runtimeSettings);
    const pendingProfileChange = !!selected
      && selected.id !== store.lastAppliedProfileId;
    if (!pendingRuntimeChange && !pendingProfileChange) return;
    try {
      const nextStore = Profiles.setLastAppliedProfile(store, selected?.id || null);
      const payload = Profiles.toStoragePayload(nextStore, draftSettings);
      await chrome.storage.local.set(payload);
      Object.assign(storageSnapshot, payload);
      runtimeSettings = settingsCopy(draftSettings);
      store = payload[Profiles.STORE_KEY];
      draftOrigin = selected
        ? settingsCopy(selected.settings)
        : settingsCopy(draftSettings);
      draftSource = selected ? 'profile' : 'current';
      externalChangeNotice = false;
      lastMessage = '设置已应用';
      renderAll();
    } catch {
      lastMessage = '无法应用设置';
      renderStatus();
    }
  }

  function openProfileDialog(mode) {
    if (profileStoreReadOnly) return;
    if ((mode === 'new' || mode === 'duplicate') && !validateVisibleRateControl()) return;
    const selected = currentProfile();
    dialogMode = mode;
    const titles = {
      new: ['新建配置', '创建', '自定义配置'],
      duplicate: ['复制配置', '创建副本', selected ? `${selected.name} 副本` : '配置副本'],
      rename: ['重命名配置', '重命名', selected?.name || '自定义配置'],
    };
    const [title, action, value] = titles[mode];
    $('profileDialogTitle').textContent = title;
    $('confirmProfile').textContent = action;
    $('profileName').value = value.slice(0, 48);
    $('profileName').setCustomValidity('');
    $('profileDialog').showModal();
    $('profileName').select();
  }

  async function submitProfileDialog(event) {
    event.preventDefault();
    if (profileStoreReadOnly) return;
    const name = Profiles.normalizeName($('profileName').value, '');
    if (!name) {
      $('profileName').setCustomValidity('请输入配置名称。');
      $('profileName').reportValidity();
      return;
    }
    const selected = currentProfile();
    try {
      let nextStore;
      let createdProfileId = null;
      if (dialogMode === 'rename') {
        if (!selected) throw new TypeError('profile does not exist');
        nextStore = Profiles.renameProfile(store, selected.id, name);
      } else {
        const id = createProfileId();
        nextStore = Profiles.upsertProfile(store, {
          id,
          name,
          description: '',
          settings: draftSettings,
        });
        createdProfileId = id;
      }
      await persistStore(nextStore);
      if (createdProfileId) {
        selectedProfileId = createdProfileId;
        draftOrigin = settingsCopy(draftSettings);
        draftSource = 'profile';
      }
      $('profileDialog').close();
      lastMessage = dialogMode === 'rename' ? '配置已重命名' : '配置已保存';
      externalChangeNotice = false;
      renderAll({ write: true });
      $('profileSelect').focus();
    } catch (error) {
      $('profileName').setCustomValidity(error?.message || '无法保存此配置。');
      $('profileName').reportValidity();
    }
  }

  async function saveSelectedProfile() {
    if (profileStoreReadOnly) return;
    if (!validateVisibleRateControl()) return;
    const selected = currentProfile();
    if (!selected) {
      openProfileDialog('new');
      return;
    }
    try {
      const nextStore = Profiles.upsertProfile(store, {
        ...selected,
        settings: draftSettings,
      });
      await persistStore(nextStore);
      draftOrigin = settingsCopy(draftSettings);
      draftSource = 'profile';
      externalChangeNotice = false;
      lastMessage = '配置已保存';
      renderAll();
    } catch {
      lastMessage = '无法保存配置';
      renderStatus();
    }
  }

  function openDeleteDialog() {
    if (profileStoreReadOnly) return;
    const selected = currentProfile();
    if (!selected) return;
    $('deleteDialogCopy').textContent = `“${selected.name}” 将被移除。当前视频设置保持不变。`;
    $('deleteDialog').showModal();
    $('cancelDelete').focus();
  }

  async function deleteSelectedProfile(event) {
    event.preventDefault();
    if (profileStoreReadOnly) return;
    const selected = currentProfile();
    if (!selected) return;
    try {
      const nextStore = Profiles.deleteProfile(store, selected.id);
      await persistStore(nextStore);
      loadCurrentDraft();
      $('deleteDialog').close();
      externalChangeNotice = false;
      lastMessage = '配置已删除';
      renderAll({ write: true });
      $('profileSelect').focus();
    } catch {
      lastMessage = '无法删除配置';
      renderStatus();
    }
  }

  // 重置 = 恢复默认设置：表单与已保存的设置都回到 DEFAULT_SETTINGS。
  // 旧实现只是重新加载"当前设置"（runtimeSettings），若没有草稿改动就完全无变化；
  // 而没有草稿改动时按钮本身还是禁用的，所以用户按了等于没按。
  async function resetDraft() {
    if (profileStoreReadOnly) return;
    const defaults = settingsCopy(Profiles.DEFAULT_SETTINGS);
    selectedProfileId = null;
    draftSettings = defaults;
    draftOrigin = settingsCopy(defaults);
    draftSource = 'current';
    externalChangeNotice = false;
    lastMessage = '';
    applyTheme(defaults.theme);
    renderAll({ write: true });
    await applyDraft();
    lastMessage = lastMessage === '无法应用设置' ? '无法恢复默认设置' : '已恢复默认设置';
    renderStatus();
  }

  function storageChanged(changes, areaName) {
    if (areaName !== 'local') return;
    let settingsChanged = false;
    const storeChanged = Profiles.STORE_KEY in changes;
    for (const [key, change] of Object.entries(changes)) {
      if (typeof change.newValue === 'undefined') delete storageSnapshot[key];
      else storageSnapshot[key] = change.newValue;
      if (Profiles.SETTINGS_KEYS.includes(key)) settingsChanged = true;
    }

    const hadLocalEdits = !Profiles.settingsEqual(draftSettings, draftOrigin);
    runtimeSettings = Profiles.pickFlatSettings(storageSnapshot);
    if (storeChanged) {
      try {
        const loaded = Profiles.loadStore(
          storageSnapshot[Profiles.STORE_KEY],
          runtimeSettings,
        );
        store = loaded.store;
        leaveProfileStoreReadOnly();
        if (loaded.needsWrite) {
          const migratedStore = loaded.store;
          chrome.storage.local.set({ [Profiles.STORE_KEY]: migratedStore })
            .catch(error => enterProfileStoreReadOnly(error, '无法更新配置'));
        }
      } catch (error) {
        enterProfileStoreReadOnly(error);
        return;
      }
    }

    let writeFormAfterChange = false;
    const selected = currentProfile();
    if (selectedProfileId && !selected) {
      loadCurrentDraft();
      externalChangeNotice = false;
      writeFormAfterChange = true;
    } else if (storeChanged && selected && draftSource === 'profile'
      && !Profiles.settingsEqual(selected.settings, draftOrigin)) {
      if (hadLocalEdits) {
        externalChangeNotice = true;
      } else {
        loadProfileDraft(selected.id);
        externalChangeNotice = false;
        writeFormAfterChange = true;
      }
    }

    if (settingsChanged) {
      if (selectedProfileId === null && !hadLocalEdits) {
        loadCurrentDraft();
        externalChangeNotice = false;
        writeFormAfterChange = true;
      } else if (!Profiles.settingsEqual(draftSettings, runtimeSettings)) {
        externalChangeNotice = true;
      }
    }
    lastMessage = '';
    renderAll({ write: writeFormAfterChange });
  }

  function bindEvents() {
    $('fpsLimit').addEventListener('input', updateFpsLimitPresentation);
    $('theme').addEventListener('click', event => {
      const option = event.target.closest('.theme-option');
      if (!option) return;
      writeThemePicker(option.dataset.value);
      readForm();
      externalChangeNotice = false;
      lastMessage = '';
      renderStatus();
    });
    $('settingsForm').addEventListener('input', () => {
      readForm();
      updateAdvancedEnhancementCount();
      externalChangeNotice = false;
      lastMessage = '';
      renderStatus();
    });
    $('settingsForm').addEventListener('change', updateAdvancedEnhancementCount);
    $('profileSelect').addEventListener('change', event => selectProfile(event.target.value));
    $('newProfile').addEventListener('click', () => openProfileDialog('new'));
    $('duplicateProfile').addEventListener('click', () => openProfileDialog('duplicate'));
    $('renameProfile').addEventListener('click', () => openProfileDialog('rename'));
    $('deleteProfile').addEventListener('click', openDeleteDialog);
    $('saveProfile').addEventListener('click', saveSelectedProfile);
    $('resetDraft').addEventListener('click', resetDraft);
    $('applySettings').addEventListener('click', applyDraft);
    $('profileDialogForm').addEventListener('submit', submitProfileDialog);
    $('confirmDelete').addEventListener('click', deleteSelectedProfile);
    for (const closeButton of document.querySelectorAll('[data-close-dialog]')) {
      closeButton.addEventListener('click', () => closeButton.closest('dialog').close());
    }
    chrome.storage.onChanged.addListener(storageChanged);
  }

  async function initialize() {
    try {
      storageSnapshot = await chrome.storage.local.get(null);
      runtimeSettings = Profiles.pickFlatSettings(storageSnapshot);
      const loaded = Profiles.loadStore(storageSnapshot[Profiles.STORE_KEY], runtimeSettings);
      store = loaded.store;
      loadCurrentDraft();
      renderFpsLimitScale();
      writeForm(draftSettings);
      bindEvents();
      renderAll();
      if (loaded.needsWrite) await persistStore();
    } catch (error) {
      enterProfileStoreReadOnly(error, '设置不可用');
    }
  }

  initialize();
})();
