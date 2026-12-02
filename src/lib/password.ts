// Pure-JS argon2id. Workers disallow runtime WebAssembly codegen, so WASM hashers
// (hash-wasm, argon2-browser) cannot run there. @noble/hashes is pure JS and works
// both in Node and workerd. The PHC string format matches @node-rs/argon2, so
// hashes created before the migration still verify.
import { argon2idAsync } from '@noble/hashes/argon2.js';

const PARAMS = {
  p: 1,
  t: 2,
  m: 19456, // 19 MiB (OWASP minimum)
  dkLen: 32,
} as const;

const toB64 = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/=+$/, '');

const fromB64 = (str: string) =>
  Uint8Array.from(atob(str), (c) => c.charCodeAt(0));

export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const derived = await argon2idAsync(password, salt, PARAMS);
  return `$argon2id$v=19$m=${PARAMS.m},t=${PARAMS.t},p=${PARAMS.p}$${toB64(salt)}$${toB64(derived)}`;
}

type Parsed = {
  version: number;
  m: number;
  t: number;
  p: number;
  salt: Uint8Array;
  hash: Uint8Array;
};

function parse(hash: string): Parsed | null {
  // $argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>
  const parts = hash.split('$');
  if (parts.length !== 6 || parts[1] !== 'argon2id') return null;
  const version = Number(parts[2].replace('v=', ''));
  const params = Object.fromEntries(
    parts[3].split(',').map((kv) => kv.split('=') as [string, string]),
  );
  const salt = fromB64(parts[4]);
  const digest = fromB64(parts[5]);
  return {
    version,
    m: Number(params.m),
    t: Number(params.t),
    p: Number(params.p ?? 1),
    salt,
    hash: digest,
  };
}

function equal(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function verifyPassword(hash: string, password: string) {
  try {
    const parsed = parse(hash);
    if (!parsed) return false;
    const derived = await argon2idAsync(password, parsed.salt, {
      version: parsed.version,
      m: parsed.m,
      t: parsed.t,
      p: parsed.p,
      dkLen: parsed.hash.length,
    });
    return equal(derived, parsed.hash);
  } catch {
    return false;
  }
}
