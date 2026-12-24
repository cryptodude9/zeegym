/* App lock.

   What this protects against: someone who picks up your unlocked phone and
   opens the app. With the lock on, everything ZeeGym stores — training history,
   bodyweight, measurements, notes, progress photos — is encrypted with a key
   derived from your PIN, so it is unreadable even through the browser's own
   developer tools.

   What it does not protect against: someone who copies the encrypted blob off
   the phone and attacks it offline at leisure. A six-digit PIN is a million
   guesses; that is a real obstacle to a person, not to a patient machine. If
   that is your threat model, use a passphrase rather than digits.

   Nothing here leaves the phone. There is no account, no key escrow and no
   recovery: forget the PIN and the data is gone. Export a backup first. */

const LOCK_KEY = 'zeegym.v1';
const KDF_ITERATIONS = 310000;

const Vault = {
  key: null,              // CryptoKey, held in memory only while unlocked
  envelope: null,         // the salt and settings, readable before unlock
  writeChain: Promise.resolve(),
  failedAttempts: 0,
  lockedOutUntil: 0,

  get crypto() {
    return (window.crypto && window.crypto.subtle) ? window.crypto : null;
  },

  available() { return !!this.crypto; },

  /* ---- raw storage ---- */

  readRaw() {
    try { return localStorage.getItem(LOCK_KEY); } catch (e) { return null; }
  },

  writeRaw(text) {
    try { localStorage.setItem(LOCK_KEY, text); return true; }
    catch (e) { console.warn('Save failed', e); return false; }
  },

  /* 'empty' | 'plain' | 'encrypted' */
  state() {
    const raw = this.readRaw();
    if (!raw) return 'empty';
    if (raw.indexOf('"zeegymEncrypted"') === -1) return 'plain';
    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.zeegymEncrypted) { this.envelope = parsed; return 'encrypted'; }
    } catch (e) { /* fall through */ }
    return 'plain';
  },

  get isOn() { return this.state() === 'encrypted'; },
  get isUnlocked() { return this.key !== null; },

  autoLockMinutes() {
    const env = this.envelope || (() => { try { return JSON.parse(this.readRaw() || '{}'); } catch (e) { return {}; } })();
    const value = env && env.autoLockMinutes;
    return typeof value === 'number' ? value : 5;
  },

  /* ---- primitives ---- */

  bytesToBase64(bytes) {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  },

  base64ToBytes(text) {
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  },

  async deriveKey(secret, saltBytes, iterations) {
    const material = await this.crypto.subtle.importKey(
      'raw', new TextEncoder().encode(secret), { name: 'PBKDF2' }, false, ['deriveKey']);
    return this.crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: saltBytes, iterations: iterations || KDF_ITERATIONS, hash: 'SHA-256' },
      material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  },

  async encryptString(text, key) {
    const iv = this.crypto.getRandomValues(new Uint8Array(12));
    const cipher = await this.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv }, key, new TextEncoder().encode(text));
    return { iv: this.bytesToBase64(iv), ct: this.bytesToBase64(new Uint8Array(cipher)) };
  },

  async decryptString(ivText, ctText, key) {
    const plain = await this.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: this.base64ToBytes(ivText) }, key, this.base64ToBytes(ctText));
    return new TextDecoder().decode(plain);
  },

  /* ---- turning the lock on and off ---- */

  async enable(secret, stateObject, autoLockMinutes) {
    if (!this.available()) throw new Error('This browser cannot encrypt data.');
    const salt = this.crypto.getRandomValues(new Uint8Array(16));
    const key = await this.deriveKey(secret, salt, KDF_ITERATIONS);
    const parts = await this.encryptString(JSON.stringify(stateObject), key);
    const envelope = {
      zeegymEncrypted: 1,
      kdf: 'PBKDF2-SHA256',
      iterations: KDF_ITERATIONS,
      salt: this.bytesToBase64(salt),
      iv: parts.iv,
      ct: parts.ct,
      autoLockMinutes: typeof autoLockMinutes === 'number' ? autoLockMinutes : 5
    };
    if (!this.writeRaw(JSON.stringify(envelope))) throw new Error('Could not save.');
    this.envelope = envelope;
    this.key = key;
    await PhotoVault.reencryptAll(key);
    return true;
  },

  async disable(stateObject) {
    if (!this.isUnlocked) throw new Error('Unlock first.');
    await PhotoVault.decryptAll(this.key);
    this.key = null;
    this.envelope = null;
    this.writeRaw(JSON.stringify(stateObject));
    return true;
  },

  async changeSecret(newSecret, stateObject) {
    const minutes = this.autoLockMinutes();
    this.key = null;
    return this.enable(newSecret, stateObject, minutes);
  },

  setAutoLockMinutes(minutes) {
    if (!this.envelope) return;
    this.envelope.autoLockMinutes = minutes;
    this.writeRaw(JSON.stringify(this.envelope));
  },

  /* ---- unlocking ---- */

  cooldownRemaining() {
    return Math.max(0, Math.ceil((this.lockedOutUntil - Date.now()) / 1000));
  },

  async unlock(secret) {
    if (this.cooldownRemaining() > 0) {
      return { ok: false, reason: 'cooldown', seconds: this.cooldownRemaining() };
    }
    const envelope = this.envelope || JSON.parse(this.readRaw() || '{}');
    if (!envelope || !envelope.zeegymEncrypted) return { ok: false, reason: 'notEncrypted' };
    try {
      const key = await this.deriveKey(secret, this.base64ToBytes(envelope.salt),
                                       envelope.iterations || KDF_ITERATIONS);
      const text = await this.decryptString(envelope.iv, envelope.ct, key);
      const parsed = JSON.parse(text);
      this.key = key;
      this.envelope = envelope;
      this.failedAttempts = 0;
      return { ok: true, state: parsed };
    } catch (e) {
      this.failedAttempts += 1;
      if (this.failedAttempts >= 5) {
        this.lockedOutUntil = Date.now() + 30000;
        this.failedAttempts = 0;
        return { ok: false, reason: 'cooldown', seconds: 30 };
      }
      return { ok: false, reason: 'wrong', left: 5 - this.failedAttempts };
    }
  },

  lock() {
    this.key = null;
  },

  /* ---- saving ---- */

  /* Writes are chained so two saves can never interleave and corrupt the blob. */
  save(stateObject) {
    if (!this.isUnlocked) {
      return this.writeRaw(JSON.stringify(stateObject));
    }
    const key = this.key;
    this.writeChain = this.writeChain.then(async () => {
      try {
        const parts = await this.encryptString(JSON.stringify(stateObject), key);
        const envelope = Object.assign({}, this.envelope, { iv: parts.iv, ct: parts.ct });
        this.writeRaw(JSON.stringify(envelope));
        this.envelope = envelope;
      } catch (e) {
        console.warn('Encrypted save failed', e);
      }
    });
    return true;
  }
};

/* Progress photos live in IndexedDB, so they are encrypted the same way —
   otherwise the lock would be a door with the window left open. */
const PhotoVault = {
  async wrap(dataUrl) {
    if (!Vault.isUnlocked) return { enc: false, data: dataUrl };
    const parts = await Vault.encryptString(dataUrl, Vault.key);
    return { enc: true, iv: parts.iv, ct: parts.ct };
  },

  async unwrap(record) {
    if (!record) return null;
    if (!record.enc) return record.data;
    if (!Vault.isUnlocked) return null;
    try { return await Vault.decryptString(record.iv, record.ct, Vault.key); }
    catch (e) { return null; }
  },

  async reencryptAll(key) {
    const photos = await PhotoDB.allRaw();
    for (const photo of photos) {
      if (photo.enc || !photo.data) continue;
      const parts = await Vault.encryptString(photo.data, key);
      await PhotoDB.put({ id: photo.id, date: photo.date, pose: photo.pose,
                          enc: true, iv: parts.iv, ct: parts.ct });
    }
  },

  async decryptAll(key) {
    const photos = await PhotoDB.allRaw();
    for (const photo of photos) {
      if (!photo.enc) continue;
      try {
        const data = await Vault.decryptString(photo.iv, photo.ct, key);
        await PhotoDB.put({ id: photo.id, date: photo.date, pose: photo.pose, enc: false, data });
      } catch (e) { /* leave it as it is rather than lose it */ }
    }
  }
};

/* Auto-lock: locks after the app has been in the background long enough. */
const AutoLock = {
  hiddenSince: null,

  watch() {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.hiddenSince = Date.now();
        return;
      }
      if (!Vault.isUnlocked || this.hiddenSince === null) { this.hiddenSince = null; return; }
      const minutes = Vault.autoLockMinutes();
      const away = (Date.now() - this.hiddenSince) / 60000;
      this.hiddenSince = null;
      if (minutes > 0 && away >= minutes) {
        Vault.lock();
        if (window.App) App.showLockScreen();
      }
    });
  }
};
