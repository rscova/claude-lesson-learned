#!/usr/bin/env node
// Stop hook: auto-reflection on close, ONLY if this turn had a user correction.
// Reads the marker dropped by lesson-detect.js. If present: ask for a final
// self-reflection and delete the marker. The stop_hook_active guard prevents loops.
var fs = require('fs');
var lib = require('./lib');

lib.readStdin().then(function (raw) {
  try {
    if (!raw) return;
    var d;
    try { d = JSON.parse(raw); } catch (e) { return; }
    if (d.stop_hook_active === true) return; // already re-prompted once this turn
    var m = lib.markerFor(d.session_id);
    if (fs.existsSync(m)) {
      try { fs.unlinkSync(m); } catch (e) { /* ignore */ }
      var reason = 'REFLEXION FINAL: este turno el usuario te corrigio. Antes de terminar, ' +
        'evalua honestamente si cometiste un error real. Si si, invoca el skill ' +
        'lesson-learned para registrar la leccion y no repetirla. Si tras revisar no ' +
        'hubo error tuyo (cambio de requisito, fallo esperado), termina normalmente sin ' +
        'registrar nada.';
      process.stdout.write(JSON.stringify({ decision: 'block', reason: reason }));
    }
  } catch (e) { /* silent fail — never block stopping */ }
});
