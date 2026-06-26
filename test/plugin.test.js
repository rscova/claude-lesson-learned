var assert = require('assert');
var pj = require('../.claude-plugin/plugin.json');
assert.strictEqual(pj.version, '1.0.3', 'plugin version bumped to 1.0.3');
console.log('plugin.test OK');
