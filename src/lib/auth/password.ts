import 'server-only';

export const PASSWORD_HASH_ALGORITHM = 'pbkdf2_sha256';
const PASSWORD_HASH_ALGORITHM_LEGACY = 'pbkdf2-sha256';
const PASSWORD_HASH_ALGORITHM_ALIASES = new Set([
  PASSWORD_HASH_ALGORITHM,
  PASSWORD_HASH_ALGORITHM_LEGACY,
]);
const PASSWORD_HASH_ITERATIONS = 310000;
const MIN_PASSWORD_HASH_ITERATIONS = 100000;
const PASSWORD_HASH_BYTES = 32;

const encoder = new TextEncoder();

const bytesToBase64 = (bytes: Uint8Array) => {
  let binary = '';
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary);
};

const randomSalt = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return bytesToBase64(bytes);
};

const base64ToBytes = (value: string) => Uint8Array.from(atob(value), (char) => char.charCodeAt(0));

const derivePasswordBytes = async (password: string, saltBase64: string, iterations: number) => {
  const passwordKey = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const saltBytes = base64ToBytes(saltBase64);
  const derivedBits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: saltBytes, iterations },
    passwordKey,
    PASSWORD_HASH_BYTES * 8
  );
  return new Uint8Array(derivedBits);
};

export interface PasswordHashPayload {
  hash: string;
  salt: string;
  algorithm: string;
  iterations: number;
}

export const createPasswordHash = async (password: string): Promise<PasswordHashPayload> => {
  const salt = randomSalt();
  const derivedBytes = await derivePasswordBytes(password, salt, PASSWORD_HASH_ITERATIONS);
  return {
    hash: bytesToBase64(derivedBytes),
    salt,
    algorithm: PASSWORD_HASH_ALGORITHM,
    iterations: PASSWORD_HASH_ITERATIONS,
  };
};

export const verifyPasswordHash = async (
  password: string,
  payload: PasswordHashPayload
): Promise<boolean> => {
  const normalizedAlgorithm = String(payload.algorithm || '').trim().toLowerCase();
  if (!PASSWORD_HASH_ALGORITHM_ALIASES.has(normalizedAlgorithm) || !payload.hash || !payload.salt) return false;
  const iterations = Number(payload.iterations || 0);
  if (!Number.isFinite(iterations) || iterations < MIN_PASSWORD_HASH_ITERATIONS) return false;

  const expected = base64ToBytes(payload.hash);
  const actual = await derivePasswordBytes(password, payload.salt, iterations);
  if (actual.length !== expected.length) return false;

  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
  return diff === 0;
};
