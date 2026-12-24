/* Small helpers shared across the app. */

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const LONG_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function uid() {
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
}

function fmtWeight(value) {
  const n = Number(value) || 0;
  return (Math.abs(n % 1) < 0.001 ? n.toFixed(0) : n.toFixed(1)) + ' kg';
}

function fmtNumber(value) {
  const n = Number(value) || 0;
  return Math.abs(n % 1) < 0.001 ? n.toFixed(0) : n.toFixed(1);
}

function fmtDuration(seconds) {
  const s = Math.max(0, Math.round(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

function fmtShortDate(date) {
  const d = new Date(date);
  return d.getDate() + ' ' + MONTHS[d.getMonth()];
}

function fmtLongDate(date) {
  const d = new Date(date);
  return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
}

function dayKey(date) {
  const d = new Date(date);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' +
         String(d.getDate()).padStart(2, '0');
}

function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/* "45s" or "5 min" — a button label, not a countdown. */
function timerLabel(seconds) {
  if (seconds < 60) return seconds + 's';
  const minutes = seconds / 60;
  return (Math.round(minutes * 10) / 10) + ' min';
}

/* A single number when the range has no spread, e.g. technique sets. */
function repRange(p) {
  return p.repLow === p.repHigh ? String(p.repLow) : p.repLow + '\u2013' + p.repHigh;
}

function roundTo(value, increment) {
  if (!increment) return value;
  return Math.round(value / increment) * increment;
}

function est1RM(set) {
  if (!set || !set.reps || !set.weight) return 0;
  return set.weight * (1 + set.reps / 30);
}

function readiness(log) {
  const sleep = Math.min(Math.max((log.sleepHours - 4) / 4, 0), 1) * 30;
  const energy = (log.energy - 1) / 4 * 30;
  const sore = (5 - log.soreness) / 4 * 20;
  const fatigue = (5 - log.fatigue) / 4 * 20;
  return Math.round(sleep + energy + sore + fatigue);
}

/* Escape anything that came from user input before it reaches innerHTML. */
function esc(text) {
  return String(text === null || text === undefined ? '' : text)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function nl2br(text) { return esc(text).replace(/\n/g, '<br>'); }

function $(selector, root) { return (root || document).querySelector(selector); }
function $$(selector, root) { return Array.from((root || document).querySelectorAll(selector)); }

function haptic(pattern) {
  if (navigator.vibrate) {
    try { navigator.vibrate(pattern || 12); } catch (e) { /* ignore */ }
  }
}

/* Short beep for the rest timer. iOS needs the audio context unlocked by a tap first. */
const Beeper = {
  ctx: null,
  unlock() {
    if (this.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    try {
      this.ctx = new Ctx();
      const buffer = this.ctx.createBuffer(1, 1, 22050);
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(this.ctx.destination);
      source.start(0);
    } catch (e) { this.ctx = null; }
  },
  beep(times) {
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const count = times || 2;
    for (let i = 0; i < count; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
      const at = this.ctx.currentTime + i * 0.3;
      gain.gain.exponentialRampToValueAtTime(0.25, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(at);
      osc.stop(at + 0.25);
    }
  }
};

/* Progress photos are too big for localStorage, so they live in IndexedDB. */
const PhotoDB = {
  db: null,
  open() {
    return new Promise(resolve => {
      if (this.db) return resolve(this.db);
      if (!window.indexedDB) return resolve(null);
      const request = indexedDB.open('zeegym-photos', 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('photos')) {
          db.createObjectStore('photos', { keyPath: 'id' });
        }
      };
      request.onsuccess = () => { this.db = request.result; resolve(this.db); };
      request.onerror = () => resolve(null);
    });
  },
  async put(photo) {
    const db = await this.open();
    if (!db) return false;
    return new Promise(resolve => {
      const tx = db.transaction('photos', 'readwrite');
      tx.objectStore('photos').put(photo);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  },
  async allRaw() {
    const db = await this.open();
    if (!db) return [];
    return new Promise(resolve => {
      const tx = db.transaction('photos', 'readonly');
      const request = tx.objectStore('photos').getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => resolve([]);
    });
  },

  /* Decrypted for display. A photo that cannot be decrypted is left out
     rather than shown broken. */
  async all() {
    const raw = await this.allRaw();
    const out = [];
    for (const record of raw) {
      const data = await PhotoVault.unwrap(record);
      if (data) out.push({ id: record.id, date: record.date, pose: record.pose, data });
    }
    return out;
  },
  async remove(id) {
    const db = await this.open();
    if (!db) return;
    const tx = db.transaction('photos', 'readwrite');
    tx.objectStore('photos').delete(id);
  }
};
