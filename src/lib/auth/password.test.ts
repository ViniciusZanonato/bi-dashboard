import assert from 'node:assert/strict';
import {
  createPasswordHash,
  PASSWORD_HASH_ALGORITHM,
  verifyPasswordHash,
} from './password';

async function run() {
  {
    const payload = await createPasswordHash('Senha Forte 123!');

    assert.equal(payload.algorithm, PASSWORD_HASH_ALGORITHM);
    assert.equal(await verifyPasswordHash('Senha Forte 123!', payload), true);
  }

  {
    const payload = await createPasswordHash('Senha Legada 456!');

    assert.equal(
      await verifyPasswordHash('Senha Legada 456!', {
        ...payload,
        algorithm: 'pbkdf2-sha256',
      }),
      true
    );
  }

  {
    const payload = await createPasswordHash('Senha Invalida 789!');

    assert.equal(
      await verifyPasswordHash('Senha Invalida 789!', {
        ...payload,
        algorithm: 'sha256',
      }),
      false
    );
  }

  console.log('password.test.ts passed');
}

run();
