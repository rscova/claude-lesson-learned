var assert = require('assert');
var lib = require('../hooks/lib');

// bodyAfter: returns trimmed text after the marker
var doc = lib.SEED + '## Group A\n- **x:** rule one.\n- **y:** rule two.\n';
var body = lib.bodyAfter(doc);
assert.strictEqual(body.indexOf('## Group A'), 0, 'body starts right after marker');
assert.strictEqual(lib.bodyAfter('no marker here'), '', 'no marker -> empty');

// null/undefined inputs must not throw (defaults apply: 6000/30)
assert.strictEqual(lib.bodyAfter(undefined), '', 'undefined body -> empty');
assert.strictEqual(lib.countEntries(null), 0, 'null body -> 0 entries');
assert.ok(!lib.thresholdStatus(null).over, 'null body not over threshold');

// countEntries: counts bullet lines only (not ## headers)
assert.strictEqual(lib.countEntries(body), 2, 'two bullets counted');
assert.strictEqual(lib.countEntries('## H\nplain text\n'), 0, 'no bullets -> 0');

// thresholdStatus honours env, recomputed per call
process.env.LESSONS_MAX_ENTRIES = '1';
process.env.LESSONS_MAX_CHARS = '999999';
var a = lib.thresholdStatus(body);
assert.strictEqual(a.entries, 2);
assert.ok(a.over, 'over by entry count');

process.env.LESSONS_MAX_ENTRIES = '999';
process.env.LESSONS_MAX_CHARS = '5';
assert.ok(lib.thresholdStatus(body).over, 'over by char count');

process.env.LESSONS_MAX_ENTRIES = '999';
process.env.LESSONS_MAX_CHARS = '999999';
assert.ok(!lib.thresholdStatus(body).over, 'under both thresholds');

console.log('lib.test OK');
