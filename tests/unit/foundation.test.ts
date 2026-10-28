import { test } from 'node:test';
import assert from 'node:assert/strict';
test('selected-engine-runtime', () => assert.equal(process.versions.node, '24.19.0'));
