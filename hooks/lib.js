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
  'Do not edit by hand except to prune/merge entries. Keep the list short and sharp',
  '(a bloated list stops being read).',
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

module.exports = {
  claudeDir: claudeDir,
  lessonsDir: lessonsDir,
  lessonsFile: lessonsFile,
  markersDir: markersDir,
  markerFor: markerFor,
  ensureLessonsFile: ensureLessonsFile,
  readStdin: readStdin,
  MARKER: MARKER,
  SEED: SEED
};
