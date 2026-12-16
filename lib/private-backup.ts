/** Passwords stay in the current form. One random salt and IV per export.
 * V1 pins its KDF and cost instead of trusting parameters from an imported file. */
const format = "SHINROMII-PRIVATE-1";
const limit = 10_000_000;
export const MIN_BACKUP_PASSWORD_LENGTH = 8;
export const MAX_BACKUP_PASSWORD_LENGTH = 256;
const utf8 = new TextEncoder();
const associatedData = utf8.encode(format);

function encode(bytes: Uint8Array) {
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}
function decode(value: string) {
  const raw = atob(value);
  return Uint8Array.from(raw, char => char.charCodeAt(0));
}
function requireCrypto() {
  if (!globalThis.crypto?.subtle) throw new Error("このブラウザは暗号化に対応していません。安全な接続で開いてください。");
  return globalThis.crypto;
}
async function derive(passphrase: string, salt: Uint8Array<ArrayBuffer>, usage: "encrypt" | "decrypt") {
  const { subtle } = requireCrypto();
  const material = await subtle.importKey("raw", utf8.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return subtle.deriveKey({name: "PBKDF2", hash: "SHA-256", salt, iterations: 600_000},
    material, {name: "AES-GCM", length: 256}, false, [usage]);
}

export async function lockBackup(text: string, password: string) {
  // The minimum applies only to new files. Never trim or change the decryption key.
  if (Array.from(password.trim()).length < MIN_BACKUP_PASSWORD_LENGTH || password.length > MAX_BACKUP_PASSWORD_LENGTH) {
    throw new Error("パスワードは" + MIN_BACKUP_PASSWORD_LENGTH + "〜" + MAX_BACKUP_PASSWORD_LENGTH + "文字で入力してください。");
  }
  const crypto = requireCrypto();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await derive(password, salt, "encrypt");
  const bytes = await crypto.subtle.encrypt({name:"AES-GCM", iv, additionalData: associatedData}, key, utf8.encode(text));
  const wrapped = JSON.stringify({format, salt: encode(salt), iv: encode(iv), data: encode(new Uint8Array(bytes))});
  if (wrapped.length > limit) throw new Error("暗号化後のサイズが復元可能な10MBを超えています。");
  return wrapped;
}

export function isLockedBackup(text: string): boolean {
  if (text.length > limit) return false;
  try { return JSON.parse(text)?.format === format; } catch { return false; }
}

export async function unlockBackup(text: string, password: string) {
  const { subtle } = requireCrypto();
  try {
    if (text.length > limit || password.length > MAX_BACKUP_PASSWORD_LENGTH) throw new Error();
    const value = JSON.parse(text);
    if (value?.format !== format || typeof value.salt !== "string" || value.salt.length !== 24 ||
        typeof value.iv !== "string" || value.iv.length !== 16 || typeof value.data !== "string") throw new Error();
    const salt = decode(value.salt), iv = decode(value.iv);
    if (salt.length !== 16 || iv.length !== 12) throw new Error();
    const key = await derive(password, salt, "decrypt");
    const bytes = await subtle.decrypt({name:"AES-GCM", iv, additionalData: associatedData}, key, decode(value.data));
    return new TextDecoder("utf-8", {fatal:true}).decode(bytes);
  } catch {
    throw new Error("復号できませんでした。パスワードとファイルを確認してください。");
  }
}
