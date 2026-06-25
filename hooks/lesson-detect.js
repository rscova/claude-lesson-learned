#!/usr/bin/env node
// UserPromptSubmit hook: detect a likely user correction.
// On match: drop a per-session marker file and inject a reminder to invoke the
// lesson-learned skill. This hook NEVER writes lessons itself — it only reminds.
// The model judges whether a real mistake happened and records it.
var fs = require('fs');
var lib = require('./lib');

// Correction phrases (es/en). Tunable: add/remove patterns to fit false positives.
var PATTERN = /no es eso|no era eso|eso no es|eso no era|no era asi|est[aá]s? mal|est[aá] mal|\bmal\b|te equivoc|equivocaste|equivocad[oa]|otra vez|de nuevo|incorrecto|err[oó]ne|\bwrong\b|that['’]s not|deshaz|revierte|rollback|no funciona|sigue (fallando|igual|sin)|ya te dije|te dije que|no hiciste|no era lo que|eso esta mal|^no,|, no\b/i;

lib.readStdin().then(function (raw) {
  try {
    if (!raw) return;
    var d;
    try { d = JSON.parse(raw); } catch (e) { return; }
    var prompt = String(d.prompt || '');
    if (!prompt) return;
    if (PATTERN.test(prompt)) {
      try {
        fs.mkdirSync(lib.markersDir(), { recursive: true });
        fs.writeFileSync(lib.markerFor(d.session_id), prompt, 'utf8');
      } catch (e) { /* ignore */ }
      var msg = 'AVISO LECCION: el usuario podria estar corrigiendo un error tuyo. ' +
        'Si al revisar reconoces que te equivocaste, invoca el skill lesson-learned ' +
        'para registrar la leccion (causa raiz + regla concreta para no repetirlo) ' +
        'antes de seguir. Si fue cambio de requisito o fallo esperado, ignora este aviso.';
      process.stdout.write(JSON.stringify({
        hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: msg }
      }));
    }
  } catch (e) { /* silent fail — never block the prompt */ }
});
