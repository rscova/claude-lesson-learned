#!/usr/bin/env node
// SessionStart hook: ensure the lessons store exists, then inject everything after
// the marker into the new session so past lessons are always in context.
// No lessons yet -> inject nothing (zero noise).
var fs = require('fs');
var lib = require('./lib');

lib.ensureLessonsFile();

var content = '';
try { content = fs.readFileSync(lib.lessonsFile(), 'utf8'); } catch (e) { content = ''; }

var body = lib.bodyAfter(content);
if (body) {
  var out = 'LECCIONES GLOBALES APRENDIDAS (no repitas estos errores en ningun proyecto):\n\n' + body;
  var st = lib.thresholdStatus(body);
  if (st.over) {
    var tokens = Math.round(st.chars / 4);
    out += '\n\n[!] LECCIONES: archivo grande (' + st.entries + ' entradas, ~' + tokens +
      ' tokens). Esta sesion, si tienes margen, invoca lesson-learned en modo consolidar ' +
      '(despacha un subagente): agrupa por tema, fusiona duplicados, reescribe terse, poda obsoletas.';
  }
  process.stdout.write(out);
}
