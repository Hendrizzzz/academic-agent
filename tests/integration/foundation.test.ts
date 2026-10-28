import { test } from 'node:test';
import assert from 'node:assert/strict';
test('engine-does-not-use-electron-node', () => assert.equal(process.versions.electron, undefined));
