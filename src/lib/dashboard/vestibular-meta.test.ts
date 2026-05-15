import assert from 'node:assert/strict';
import {
  DEFAULT_VESTIBULAR_META_TOTAL,
  VESTIBULAR_META_CONFIG_KEY,
  resolveVestibularMeta,
} from './vestibular-meta';

const configured = resolveVestibularMeta({
  [VESTIBULAR_META_CONFIG_KEY]: '210',
});

assert.equal(configured.total, 210);
assert.equal(configured.source, 'config');
assert.equal(configured.sourceLabel, 'Planilha config');
assert.equal(configured.sourceDetail, VESTIBULAR_META_CONFIG_KEY);

const fallbackMissing = resolveVestibularMeta({});
assert.equal(fallbackMissing.total, DEFAULT_VESTIBULAR_META_TOTAL);
assert.equal(fallbackMissing.source, 'fallback');

const fallbackInvalid = resolveVestibularMeta({
  [VESTIBULAR_META_CONFIG_KEY]: '0',
});
assert.equal(fallbackInvalid.total, DEFAULT_VESTIBULAR_META_TOTAL);
assert.equal(fallbackInvalid.sourceDetail, `${VESTIBULAR_META_CONFIG_KEY} ausente ou invalido`);

console.log('vestibular-meta.test.ts passed');
