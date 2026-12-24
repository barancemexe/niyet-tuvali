import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { yerelKarar } from '../src/niyet-yerel.js';
import { kararDogrula } from '../src/sema.js';

const { simdi, ornekler } = JSON.parse(readFileSync(new URL('./golden.json', import.meta.url)));
for (const { niyet, beklenen } of ornekler) {
  test(`golden: ${niyet}`, () => {
    const d = kararDogrula(yerelKarar({ intent: niyet, now: simdi }));
    assert.ok(d.ok, d.error);
    const { widget } = d.value.ops[0];
    for (const [k, v] of Object.entries(beklenen)) assert.deepEqual(widget[k], v, k);
    assert.deepEqual(yerelKarar({ intent: niyet, now: simdi }), yerelKarar({ intent: niyet, now: simdi }));
  });
}
