// @ts-check
const BackupCrypto = (() => {
  const format = 'punchly-encrypted-backup';
  const version = 1;
  const iterations = 600000;
  const maxBytes = 10 * 1024 * 1024;
  const maxFileBytes = Math.ceil((maxBytes + 16) / 3) * 4 + 1024;
  const encoder = new TextEncoder();
  const aad = encoder.encode(`${format}:${version}`);
  const available = () => Boolean(globalThis.crypto?.subtle);

  /** @param {Uint8Array} bytes */
  function encode(bytes) {
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 16384) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 16384));
    }
    return btoa(binary);
  }

  /** @param {unknown} value */
  function decode(value) {
    if (typeof value !== 'string') throw new Error('Invalid encrypted backup.');
    return Uint8Array.from(atob(value), character => character.charCodeAt(0));
  }

  /** @param {string} password @param {Uint8Array<ArrayBuffer>} salt @param {KeyUsage} usage */
  async function key(password, salt, usage) {
    if (!available()) throw new Error('Open Punchly on HTTPS or localhost to unlock encrypted backups.');
    if (!password || password.length > 1024) throw new Error('Enter your backup password.');
    const secret = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, secret,
      { name: 'AES-GCM', length: 256 }, false, [usage]);
  }

  /** @param {string} content @param {string} password */
  async function encrypt(content, password) {
    return encryptWith(content, await prepare(password));
  }

  /** @param {string} password */
  async function prepare(password) {
    if (password.length < 8) throw new Error('Use a password of at least eight characters.');
    const salt = crypto.getRandomValues(new Uint8Array(16));
    return { salt: encode(salt), key: await key(password, salt, 'encrypt') };
  }

  /** @param {string} content @param {{salt: string, key: CryptoKey}} protection */
  async function encryptWith(content, protection) {
    const bytes = encoder.encode(content);
    if (bytes.length > maxBytes) throw new Error('This backup exceeds the 10 MB restore limit.');
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const payload = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, protection.key, bytes);
    return JSON.stringify({ format, version, salt: protection.salt, iv: encode(iv), data: encode(new Uint8Array(payload)) });
  }

  /** @param {{format?: unknown, version?: unknown, salt?: unknown, iv?: unknown, data?: unknown}} backup @param {string} password */
  async function decrypt(backup, password) {
    if (backup.format !== format || backup.version !== version ||
        typeof backup.data !== 'string' || backup.data.length > maxFileBytes ||
        typeof backup.salt !== 'string' || backup.salt.length !== 24 ||
        typeof backup.iv !== 'string' || backup.iv.length !== 16) {
      throw new Error('This file is not a supported encrypted Punchly backup.');
    }
    const salt = decode(backup.salt);
    const iv = decode(backup.iv);
    const payload = decode(backup.data);
    if (salt.length !== 16 || iv.length !== 12 || payload.length <= 16 || payload.length > maxBytes + 16) {
      throw new Error('Invalid encrypted backup.');
    }
    const unlockKey = await key(password, salt, 'decrypt');
    try {
      const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: aad }, unlockKey, payload);
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      throw new Error('The password is incorrect or the encrypted backup is damaged.');
    }
  }

  return { format, maxBytes, maxFileBytes, available, prepare, encryptWith, encrypt, decrypt };
})();
