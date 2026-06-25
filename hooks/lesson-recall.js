#!/usr/bin/env node
// SessionStart hook: ensure the lessons store exists, then inject everything after
// the marker into the new session so past lessons are always in context.
// No lessons yet -> inject nothing (zero noise).
var fs = require('fs');
var lib = require('./lib');

lib.ensureLessonsFile();

var content = '';
try { content = fs.readFileSync(lib.lessonsFile(), 'utf8'); } catch (e) { content = ''; }

var idx = content.indexOf(lib.MARKER);
if (idx >= 0) {
  var body = content.slice(idx + lib.MARKER.length).trim();
  if (body) {
    process.stdout.write(
      'LECCIONES GLOBALES APRENDIDAS (no repitas estos errores en ningun proyecto):\n\n' + body
    );
  }
}
