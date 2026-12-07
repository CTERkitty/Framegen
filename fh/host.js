// Glue between the fork's content script and upstream 2.0.10's FlyHigh pipeline. The old
// controls/HUD/bar stay where they are; this module owns one Player built from the copied
// engine and maps the fork's settings onto the new engine's option names.
import { Player } from './player.js';
import { Overlay } from './overlay.js';
import { Subtitles } from './subtitles.js';
import { log } from './log.js';

export function createHost({ getCfg, candidateVideo, splitX, version, ui }) {
  const settingsCfg = {};
  const settings = {
    get cfg() { return settingsCfg; },
    ready: Promise.resolve(),
  };

  function syncCfg() {
    const c = getCfg();
    settingsCfg.factor = c.factor === 'native' ? 2 : c.factor;
    settingsCfg.targetFps = c.targetFps;
    settingsCfg.fpsLimit = c.fpsLimit;
    settingsCfg.res = c.res;
    settingsCfg.model = c.model;
    settingsCfg.anime = !!c.anime;
    settingsCfg.guard = c.guard !== false;
    settingsCfg.periodicRepair = c.periodicRepair !== false;
    settingsCfg.cadenceSmoothing = c.cadenceSmoothing === true;
    settingsCfg.renderCubic = c.renderCubic === true;
    settingsCfg.motionAdaptive = c.motionAdaptive !== false;
    settingsCfg.limitToDisplay = c.limitToDisplay !== false;
    settingsCfg.fillDisplay = c.fillDisplay === true;
    settingsCfg.fg = c.fg !== false;
    // srWithFg is the fork's "upscale whenever frame generation runs" switch
    settingsCfg.sr = !!(c.sr || (c.srWithFg !== false && c.fg));
    settingsCfg.hdr = !!c.hdr;
    settingsCfg.sharpness = Number(c.sharpness) || 0;
    settingsCfg.pictureMode = 'original';
    settingsCfg.compare = !!c.compare;
    settingsCfg.debug = !!c.debug;
    settingsCfg.showFps = c.showFps !== false;
    settingsCfg.showWatermark = c.showWatermark !== false;
    settingsCfg.showWarnings = c.showWarnings !== false;
    settingsCfg.subtitleOverlay = c.subtitleOverlay !== false;
  }
  syncCfg();

  const notices = {
    watermark: { style: {} },
    setHud(text, visible) { ui.setHud(text, visible); },
    hudVisible(visible) { ui.hudVisible(visible); },
    hideWarnings() { ui.hideWarnings(); },
    hideAll() { ui.hideAll(); },
    advise(message, ms) { ui.advise(message, ms); },
    showCritical(message) { ui.critical(message); },
  };

  const overlay = new Overlay({ log });
  overlay.onClick = () => ui.overlayClick?.();
  overlay.onDblClick = () => ui.overlayDblClick?.();
  const subtitles = new Subtitles();
  const player = new Player({
    settings,
    overlay,
    subtitles,
    notices,
    hooks: {
      version,
      splitX,
      candidateVideo,
      onStateChange: running => ui.onStateChange(running),
      onPreparing: preparing => ui.onPreparing(preparing),
      onStatus: () => ui.onStatus(),
      onVideoGone: () => ui.onVideoGone(),
      onUiTick: (now, rect) => ui.onUiTick(now, rect),
    },
  });

  function applySettings(changed) {
    syncCfg();
    const keys = new Set(changed);
    if (keys.has('srWithFg')) keys.add('sr');
    player.applySettings(keys);
  }

  function statusLines() {
    syncCfg();
    const lines = player.statusLines();
    if (getCfg().factor === 'native') {
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].startsWith('输出帧率: 2× 源帧率')) {
          lines[i] = lines[i].replace('2× 源帧率', '原生 ×2');
        }
      }
    }
    return lines;
  }

  function status() {
    syncCfg();
    const value = player.status();
    if (getCfg().factor === 'native') value.rateLabel = '原生 ×2';
    return value;
  }

  return {
    start(video) { syncCfg(); return player.start(video); },
    stop() { player.stop(); },
    applySettings,
    isRunning() { return player.isRunning(); },
    report() { return player.report(); },
    status,
    statusLines,
    syncCfg,
    player,
  };
}
