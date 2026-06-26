// Shared helpers for the lesson-learned hooks.
// Cross-platform: uses Node only (no shell, no OS-specific paths).
const fs = require('fs');
const path = require('path');
const os = require('os');

// The user's Claude config dir. CLAUDE_CONFIG_DIR is set by Claude Code; fall
// back to ~/.claude. The lessons store lives HERE (outside the plugin) so it
// survives plugin updates/uninstall.
function claudeDir() {
  return process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
}
function lessonsDir() { return path.join(claudeDir(), 'lessons'); }
function lessonsFile() { return path.join(lessonsDir(), 'lessons.md'); }
function markersDir() { return path.join(lessonsDir(), '.markers'); }

// Per-session correction marker. Sanitize the session id for use in a filename.
function markerFor(sessionId) {
  var safe = String(sessionId || 'session').replace(/[^A-Za-z0-9_-]/g, '_') || 'session';
  return path.join(markersDir(), 'correction-' + safe + '.flag');
}

// Everything AFTER this marker in lessons.md is injected at session start.
var MARKER = '<!-- lessons-start -->';

var SEED = [
  '# Global lessons for Claude',
  '',
  'Log of mistakes made and the rule to avoid repeating them. Managed by the',
  '`lesson-learned` skill. The `lesson-recall` hook injects everything AFTER the',
  'marker below at the start of every session, in every project.',
  '',
  'Format: one terse bullet per lesson under `##` theme groups —',
  '`- **trigger:** rule with the why folded in`. No dates, no titles.',
  'Consolidation (group/merge/compress/prune) runs via `/lesson-compact` or an',
  'auto-reminder when the file grows. A bloated list stops being read.',
  '',
  MARKER,
  ''
].join('\n');

// Create the lessons store on first run if missing. Self-bootstrapping so a
// fresh install just works.
function ensureLessonsFile() {
  try {
    fs.mkdirSync(lessonsDir(), { recursive: true });
    if (!fs.existsSync(lessonsFile())) {
      fs.writeFileSync(lessonsFile(), SEED, 'utf8');
    }
  } catch (e) { /* never block a hook over IO */ }
}

// Read the JSON payload Claude Code pipes to the hook on stdin.
function readStdin() {
  return new Promise(function (resolve) {
    var raw = '';
    try {
      process.stdin.setEncoding('utf8');
      process.stdin.on('data', function (c) { raw += c; });
      process.stdin.on('end', function () { resolve(raw); });
      process.stdin.on('error', function () { resolve(raw); });
    } catch (e) { resolve(raw); }
  });
}

// Env-backed integer with a positive-default fallback.
function envInt(name, dflt) {
  var v = parseInt(process.env[name], 10);
  return (isFinite(v) && v > 0) ? v : dflt;
}
function maxChars() { return envInt('LESSONS_MAX_CHARS', 6000); }
function maxEntries() { return envInt('LESSONS_MAX_ENTRIES', 30); }

// Trimmed text after the marker. '' if marker missing or nothing follows.
function bodyAfter(content) {
  var s = String(content || '');
  var idx = s.indexOf(MARKER);
  if (idx < 0) return '';
  return s.slice(idx + MARKER.length).trim();
}

// Count lesson bullets: lines starting with '- ' (optionally indented).
// NOTE: terse lessons are one bullet each, so this == lesson count. Legacy
// verbose lessons (multi-bullet: Error/Root cause/Rule/Context) over-count
// until consolidated — transient and self-correcting after /lesson-compact.
// The char threshold is the reliable guard; entry count is a secondary nudge.
function countEntries(body) {
  var m = String(body || '').match(/^[ \t]*- /gm);
  return m ? m.length : 0;
}

// Size/entry status for the injection body vs the configured thresholds.
function thresholdStatus(body) {
  var s = String(body || '');
  var chars = s.length;
  var entries = countEntries(s);
  return { chars: chars, entries: entries, over: chars > maxChars() || entries > maxEntries() };
}

module.exports = {
  claudeDir: claudeDir,
  lessonsDir: lessonsDir,
  lessonsFile: lessonsFile,
  markersDir: markersDir,
  markerFor: markerFor,
  ensureLessonsFile: ensureLessonsFile,
  readStdin: readStdin,
  maxChars: maxChars,
  maxEntries: maxEntries,
  bodyAfter: bodyAfter,
  countEntries: countEntries,
  thresholdStatus: thresholdStatus,
  MARKER: MARKER,
  SEED: SEED
};
