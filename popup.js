// Framegen toolbar popup: READ-ONLY status/metadata for the active tab.
// All controls live in the in-player UI by design.
const $ = (id) => document.getElementById(id);

// The popup follows the theme setting, like the options page and the in-player panel. 'auto' is left to the
// stylesheet's media query.
(async () => {
  try {
    const { theme } = await chrome.storage.local.get('theme');
    const root = document.documentElement;
    if (theme === 'light' || theme === 'dark') root.dataset.theme = theme;
  } catch { /* storage unavailable */ }
})();

let tabId = null;

async function askStatus() {
  if (tabId == null) return null;
  try {
    return await chrome.tabs.sendMessage(tabId, { type: 'fcStatus' });
  } catch { return null; } // no content script (chrome:// pages, store, etc.)
}

function render(s) {
  const dot = $('dot'), state = $('state'), stat = $('stat'), sys = $('sys');
  if (!s) {
    dot.classList.remove('on');
    state.textContent = '未启用';
    state.className = '';
    stat.textContent = '';
    sys.textContent = '';
    return;
  }
  $('ver').textContent = 'v' + s.version;
  dot.classList.toggle('on', s.running);
  state.textContent = s.running ? '运行中' : '未启用';
  state.className = s.running ? 'on' : '';
  const outputRate = s.targetState && !['factor', 'active'].includes(s.targetState)
    ? `${s.rateLabel} · ${s.targetWarning || s.targetState}`
    : s.rateClamped
      ? `${s.rateLabel} → ${s.effectiveTargetHz} FPS (${s.targetReason})`
      : s.rateLabel || (s.factor === 'auto' ? '自动' : `${s.factor}× 源帧率`);
  stat.textContent = s.running
    ? `输出: ${s.fps} fps · 目标: ${outputRate}\n`
      + `中间帧: ${s.ms} ms @ ${s.res}p\n`
      + `丢帧: ${s.drops} · 模型: ${s.model}`
    : '';
  const auto = s.autoStart;
  sys.textContent = `GPU: ${s.gpu || '-'}${s.integrated ? '\n⚠ 核显运行 - 请把 Chrome 指定到独立显卡\n(设置 → 显示 → 图形)' : ''}\nf16: ${s.f16 ? '是' : '否'}`
    + (auto
      ? `\n自动开始: ${auto.enabled ? '开' : '关'} · 上限 ${auto.maxFps} FPS`
        + (auto.lastHz > 0 && !s.running ? ` · 上次源帧率 ${auto.lastHz} FPS` : '')
      : '');
  sys.className = s.integrated ? 'warn' : '';
}

const showTab = (help) => {
  $('status').style.display = help ? 'none' : 'block';
  $('help').style.display = help ? 'block' : 'none';
  $('tabStatus').classList.toggle('act', !help);
  $('tabHelp').classList.toggle('act', help);
};
$('tabStatus').onclick = () => showTab(false);
$('tabHelp').onclick = () => showTab(true);
$('fullSettings').onclick = async () => {
  try {
    await chrome.runtime.openOptionsPage();
    window.close();
  } catch { /* leave the popup open if Chrome rejects the options request */ }
};

(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  tabId = tab ? tab.id : null;
  const first = await askStatus();
  render(first);
  if (first && first.integrated) showTab(true); // dual-GPU case: open the fix guide
  setInterval(async () => render(await askStatus()), 1000);
})();
