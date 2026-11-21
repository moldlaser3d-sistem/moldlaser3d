/**
 * Hash e política de senhas.
 *
 * Usa scrypt (node:crypto), um algoritmo propositalmente lento e que gasta memória:
 * mesmo que alguém copie o banco, testar senhas por força bruta fica muito caro.
 * Formato gravado: scrypt$N$r$p$salt(base64)$hash(base64)
 */
import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto';

const scrypt = (password: string, salt: Buffer, keylen: number, options: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) =>
    scryptCb(password, salt, keylen, options, (err, key) => (err ? reject(err) : resolve(key))),
  );

const N = 2 ** 15;
const R = 8;
const P = 1;
const KEYLEN = 64;
const MAXMEM = 128 * N * R * 2;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password.normalize('NFKC'), salt, KEYLEN, { N, r: R, p: P, maxmem: MAXMEM });
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [n, r, p] = parts.slice(1, 4).map(Number);
  const salt = Buffer.from(parts[4], 'base64');
  const expected = Buffer.from(parts[5], 'base64');
  if (!n || !r || !p || n > 2 ** 20 || !expected.length) return false;
  const key = await scrypt(password.normalize('NFKC'), salt, expected.length, {
    N: n,
    r,
    p,
    maxmem: 128 * n * r * 2,
  });
  return timingSafeEqual(key, expected);
}

/** Hash "isca": usado quando o usuário não existe, para o tempo de resposta ser igual. */
let dummyHash: Promise<string> | null = null;
export const getDummyHash = () => (dummyHash ??= hashPassword(randomBytes(16).toString('hex')));

/** Senhas fáceis demais, recusadas mesmo que atendam ao tamanho mínimo. */
const COMMON = new Set([
  '12345678',
  '123456789',
  '1234567890',
  '87654321',
  '11111111',
  '00000000',
  'password',
  'senha123',
  'senha1234',
  'mudar123',
  'abc12345',
  'qwerty123',
  'moldlaser',
  'moldlaser3d',
  'sigmol123',
  'admin123',
]);

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

/** Devolve a mensagem de erro, ou null se a senha é aceitável. */
export function checkPasswordPolicy(password: string, username: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) return `A senha precisa ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`;
  if (password.length > PASSWORD_MAX_LENGTH) return `A senha pode ter no máximo ${PASSWORD_MAX_LENGTH} caracteres.`;
  if (!/[A-Za-zÀ-ÿ]/.test(password) || !/\d/.test(password)) return 'A senha precisa ter letras e números.';
  const lower = password.toLowerCase();
  if (COMMON.has(lower)) return 'Essa senha é muito comum. Escolha outra.';
  const user = username.toLowerCase();
  const nameParts = user.split(/[._-]/).filter((part) => part.length >= 4);
  if (lower.includes(user) || nameParts.some((part) => lower.includes(part))) {
    return 'A senha não pode conter o seu nome de usuário.';
  }
  if (/^(.)\1+$/.test(password)) return 'A senha não pode ser um único caractere repetido.';
  return null;
}
