var assert = require('assert');
var fs = require('fs');
var os = require('os');
var path = require('path');
var cp = require('child_process');

function run(env) {
  return cp.execFileSync('node', [path.join(__dirname, '..', 'hooks', 'lesson-recall.js')], {
    env: Object.assign({}, process.env, env),
    encoding: 'utf8',
    input: ''
  });
}

var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lessons-'));
fs.mkdirSync(path.join(tmp, 'lessons'), { recursive: true });
var file = path.join(tmp, 'lessons', 'lessons.md');

var MARKER = require('../hooks/lib').MARKER;
var body = '';
for (var i = 0; i < 5; i++) { body += '- **t' + i + ':** some rule text here.\n'; }
fs.writeFileSync(file, '# header\n' + MARKER + '\n' + body, 'utf8');

try {
  // Over by entry count -> reminder present
  var out1 = run({ CLAUDE_CONFIG_DIR: tmp, LESSONS_MAX_ENTRIES: '2', LESSONS_MAX_CHARS: '999999' });
  assert.ok(out1.indexOf('LECCIONES GLOBALES') >= 0, 'injects lessons body');
  assert.ok(out1.indexOf('[!] LECCIONES: archivo grande') >= 0, 'reminder present when over');

  // Under both thresholds -> no reminder
  var out2 = run({ CLAUDE_CONFIG_DIR: tmp, LESSONS_MAX_ENTRIES: '999', LESSONS_MAX_CHARS: '999999' });
  assert.ok(out2.indexOf('LECCIONES GLOBALES') >= 0, 'still injects body');
  assert.ok(out2.indexOf('archivo grande') < 0, 'no reminder when under');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log('recall.test OK');
