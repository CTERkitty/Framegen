// The content script installs the shared logger on globalThis before any module loads, so every module logs into
// the same ring buffer the bug-report export reads. The fallbacks keep this import usable outside a page.
const shared = globalThis.FramegenLog;

const noop = () => {};
const toConsole = (...parts) => console.log('[framegen]', ...parts);

export const log = shared ? shared.log : toConsole;
export const warn = shared ? shared.warn : toConsole;
export const errorLog = shared ? shared.errorLog : toConsole;
export const debug = shared ? shared.debug : noop;
export const errors = shared ? shared.errors : [];
export const setVerbose = shared ? shared.setVerbose : noop;
export const isVerbose = shared ? shared.isVerbose : () => false;
export const exportText = shared ? shared.exportText : () => '';
export const clear = shared ? shared.clear : noop;
