/* Persistence, progression and coaching. Everything lives on this phone. */

const STORAGE_KEY = 'zeegym.v1';

const Store = {
  state: null,

  /* ---- lifecycle ---- */

  /* `decrypted` is passed in when the vault handed us the state already. */
  load(decrypted) {
    if (decrypted) {
      this.state = decrypted;
    } else {
      let raw = null;
      try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) { raw = null; }
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          this.state = (parsed && parsed.zeegymEncrypted) ? null : parsed;
        } catch (e) { this.state = null; }
      }
    }
    if (!this.state) this.state = this.blank();
    this.migrate();
    if (!this.state.seeded) {
      this.state.sessions = seedSessions();
      this.state.seeded = true;
      this.save();
    }
    return this.state;
  },

  blank() {
    return {
      version: 1,
      profile: {
        name: 'Zaheer', age: 25, heightCm: 180, currentWeightKg: 77, startWeightKg: 77,
        targetWeightKg: null, experience: 'returning', injuries: '', medicalNotes: '',
        gymName: 'Basic-Fit', dislikedExercises: [], massageDefault: 'wellness', showWarmup: true,
        pelvicHold: 5,
        preferredCardio: ['Incline treadmill walk', 'Treadmill run'],
        dailyActivityNote: 'Mostly sitting', stepGoal: 8000, waterGoalML: 3000,
        proteinGoalG: 140, calorieTargetEnabled: false, calorieTarget: 2300,
        barWeightKg: null, onboardingComplete: false, schedule: DEFAULT_SCHEDULE
      },
      sessions: [], measurements: [], nutrition: {}, activity: {}, recovery: [],
      dismissed: [], feedback: {}, painFlags: [], active: null, seeded: false,
      missed: {}, cutShort: {}
    };
  },

  save() {
    return Vault.save(this.state);
  },

  /* Fills in anything added after this phone first saved its data. */
  migrate() {
    const s = this.state;
    if (!s.missed) s.missed = {};              // templateID -> [exerciseID]
    if (!s.cutShort) s.cutShort = {};          // templateID -> { date, reason, left }
    if (s.profile && s.profile.massageDefault === undefined) s.profile.massageDefault = 'wellness';
    if (s.profile && s.profile.showWarmup === undefined) s.profile.showWarmup = true;
    if (s.profile && s.profile.pelvicHold === undefined) s.profile.pelvicHold = 5;
  },

  export() {
    return JSON.stringify(this.state, null, 2);
  },

  /* A backup file is just text, and it may not be one of ours. Check the shape
     before trusting it, and keep only the fields we know. Everything is escaped
     at render time as well, so odd strings cannot become markup. */
  import(text) {
    let parsed;
    try { parsed = JSON.parse(text); } catch (e) { return false; }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
    if (!parsed.profile || typeof parsed.profile !== 'object') return false;
    if (parsed.zeegymEncrypted) return false;

    const blank = this.blank();
    const clean = { version: 1 };
    const arrays = ['sessions', 'measurements', 'recovery', 'dismissed', 'painFlags'];
    const objects = ['nutrition', 'activity', 'feedback', 'missed', 'cutShort'];

    clean.profile = Object.assign({}, blank.profile);
    Object.keys(blank.profile).forEach(key => {
      const value = parsed.profile[key];
      if (value === undefined || value === null) return;
      if (typeof value === typeof blank.profile[key] || blank.profile[key] === null) {
        clean.profile[key] = value;
      }
    });

    arrays.forEach(key => { clean[key] = Array.isArray(parsed[key]) ? parsed[key] : []; });
    objects.forEach(key => {
      clean[key] = (parsed[key] && typeof parsed[key] === 'object' && !Array.isArray(parsed[key]))
        ? parsed[key] : {};
    });
    clean.active = (parsed.active && typeof parsed.active === 'object') ? parsed.active : null;
    clean.seeded = true;

    this.state = clean;
    this.migrate();
    this.save();
    return true;
  },

  reset() {
    this.state = this.blank();
    this.state.sessions = seedSessions();
    this.state.seeded = true;
    this.save();
  },

  /* ---- helpers ---- */

  get profile() { return this.state.profile; },

  template(id) { return DATA.templates.find(t => t.id === id) || null; },

  exercise(id) { return DATA.exercises.find(e => e.id === id) || null; },

  technique(id) { return DATA.technique[id] || null; },

  exerciseName(id) { const e = this.exercise(id); return e ? e.name : id; },

  sessions() {
    return [...this.state.sessions].sort((a, b) => new Date(b.date) - new Date(a.date));
  },

  completedSessions() { return this.sessions().filter(s => !s.historical); },

  addSession(session) {
    const i = this.state.sessions.findIndex(s => s.id === session.id);
    if (i >= 0) this.state.sessions[i] = session; else this.state.sessions.push(session);
    this.save();
  },

  deleteSession(id) {
    this.state.sessions = this.state.sessions.filter(s => s.id !== id);
    this.save();
  },

  sessionVolume(session) {
    let total = 0;
    (session.exercises || []).forEach(log => {
      (log.sets || []).forEach(s => { if (s.done) total += (s.weight || 0) * (s.reps || 0); });
    });
    return total;
  },

  workingSets(log) { return (log.sets || []).filter(s => s.done); },

  summaryLine(log) {
    return this.workingSets(log).map(s =>
      s.weight > 0 ? fmtWeight(s.weight) + '×' + s.reps : 'BW×' + s.reps).join(', ');
  },

  topSet(log) {
    const sets = this.workingSets(log).filter(s => s.weight > 0);
    if (!sets.length) return null;
    return sets.reduce((best, s) => est1RM(s) > est1RM(best) ? s : best, sets[0]);
  },

  lastPerformance(exerciseID, excludeSessionID) {
    const ordered = this.sessions().filter(s => s.id !== excludeSessionID);
    for (const s of ordered.filter(s => !s.historical)) {
      const log = (s.exercises || []).find(l => l.exerciseID === exerciseID);
      if (log && this.workingSets(log).length) return { session: s, log };
    }
    for (const s of ordered.filter(s => s.historical)) {
      const log = (s.exercises || []).find(l => l.exerciseID === exerciseID);
      if (log && this.workingSets(log).length) return { session: s, log };
    }
    return null;
  },

  history(exerciseID) {
    const out = [];
    this.sessions().forEach(s => {
      const log = (s.exercises || []).find(l => l.exerciseID === exerciseID);
      if (log) out.push({ session: s, log });
    });
    return out;
  },

  daysSince(exerciseID) {
    const last = this.lastPerformance(exerciseID);
    if (!last) return null;
    return Math.floor((Date.now() - new Date(last.session.date)) / 86400000);
  },

  daysSinceLastWorkout() {
    const last = this.completedSessions()[0];
    if (!last) return null;
    return Math.floor((Date.now() - new Date(last.date)) / 86400000);
  },

  personalRecords() {
    const best = {};
    this.sessions().forEach(s => {
      (s.exercises || []).forEach(log => {
        const top = this.topSet(log);
        if (!top) return;
        const record = { exerciseID: log.exerciseID, name: log.displayName,
                         weight: top.weight, reps: top.reps, date: s.date, e1rm: est1RM(top) };
        if (!best[log.exerciseID] || record.e1rm > best[log.exerciseID].e1rm) {
          best[log.exerciseID] = record;
        }
      });
    });
    return Object.values(best).sort((a, b) => a.name.localeCompare(b.name));
  },

  personalRecord(exerciseID) {
    return this.personalRecords().find(r => r.exerciseID === exerciseID) || null;
  },

  /* ---- schedule ---- */

  get schedule() { return this.profile.schedule || DEFAULT_SCHEDULE; },

  setSchedule(slots) { this.profile.schedule = slots; this.save(); },

  scheduledTemplate(date) {
    const weekday = date.getDay();
    for (const slot of this.schedule) {
      if (slot.weekday === weekday || slot.alternateWeekday === weekday) {
        return this.template(slot.templateID);
      }
    }
    return null;
  },

  todaysTemplate() { return this.scheduledTemplate(new Date()); },

  sessionLoggedOn(date) {
    return this.completedSessions().find(s => sameDay(new Date(s.date), date)) || null;
  },

  trainedToday() { return !!this.sessionLoggedOn(new Date()); },

  nextScheduled() {
    for (let offset = 0; offset < 14; offset++) {
      const day = new Date();
      day.setDate(day.getDate() + offset);
      if (offset === 0 && this.trainedToday()) continue;
      const template = this.scheduledTemplate(day);
      if (!template) continue;
      if (this.sessionLoggedOn(day)) continue;
      return { date: day, template };
    }
    return null;
  },

  weekStart() {
    const d = new Date();
    const diff = (d.getDay() + 6) % 7;        // Monday-first
    d.setDate(d.getDate() - diff);
    d.setHours(0, 0, 0, 0);
    return d;
  },

  weeklyPlan() {
    const start = this.weekStart();
    const order = w => (w === 0 ? 7 : w);
    return [...this.schedule]
      .sort((a, b) => order(a.weekday) - order(b.weekday))
      .map(slot => {
        const template = this.template(slot.templateID);
        if (!template) return null;
        let done = false;
        for (let offset = 0; offset < 7; offset++) {
          const day = new Date(start);
          day.setDate(day.getDate() + offset);
          const weekday = day.getDay();
          if (weekday === slot.weekday || weekday === slot.alternateWeekday) {
            const logged = this.sessionLoggedOn(day);
            if (logged && logged.templateID === slot.templateID) done = true;
          }
        }
        let label = SHORT_DAYS[slot.weekday];
        if (slot.alternateWeekday !== null && slot.alternateWeekday !== undefined) {
          label += ' / ' + SHORT_DAYS[slot.alternateWeekday];
        }
        return { template, done, day: label, slot };
      })
      .filter(Boolean);
  },

  weeklyCompletion() {
    const plan = this.weeklyPlan();
    return { done: plan.filter(p => p.done).length, total: plan.length };
  },

  cardioLogs() {
    return this.sessions().filter(s => s.cardio).map(s => ({ ...s.cardio, date: s.date }));
  },

  cardioMinutesThisWeek() {
    const start = this.weekStart();
    return this.cardioLogs()
      .filter(c => new Date(c.date) >= start)
      .reduce((sum, c) => sum + (c.minutes || 0), 0);
  },

  /* ---- measurements ---- */

  measurements() {
    return [...this.state.measurements].sort((a, b) => new Date(b.date) - new Date(a.date));
  },

  addMeasurement(m) {
    m.id = m.id || uid();
    this.state.measurements.push(m);
    if (m.weightKg) this.profile.currentWeightKg = m.weightKg;
    this.save();
  },

  deleteMeasurement(id) {
    this.state.measurements = this.state.measurements.filter(m => m.id !== id);
    this.save();
  },

  weightSeries() {
    return this.state.measurements
      .filter(m => m.weightKg)
      .map(m => ({ date: new Date(m.date), value: m.weightKg }))
      .sort((a, b) => a.date - b.date);
  },

  weightTrend() {
    const series = this.weightSeries();
    return series.map((point, index) => {
      const window = series.slice(Math.max(0, index - 6), index + 1);
      const avg = window.reduce((s, p) => s + p.value, 0) / window.length;
      return { date: point.date, value: avg };
    });
  },

  weeklyWeightChange() {
    const now = Date.now();
    const series = this.weightSeries();
    const recent = series.filter(p => now - p.date <= 7 * 86400000);
    const previous = series.filter(p => now - p.date > 7 * 86400000 && now - p.date <= 14 * 86400000);
    if (!recent.length || !previous.length) return null;
    const avg = arr => arr.reduce((s, p) => s + p.value, 0) / arr.length;
    return avg(recent) - avg(previous);
  },

  latestMeasurement(key) {
    for (const m of this.measurements()) {
      if (m[key] !== undefined && m[key] !== null && m[key] !== '') {
        return { value: m[key], date: m.date };
      }
    }
    return null;
  },

  /* ---- nutrition ---- */

  nutritionDay(date) {
    const key = dayKey(date || new Date());
    if (!this.state.nutrition[key]) this.state.nutrition[key] = { waterML: 0, meals: [] };
    return this.state.nutrition[key];
  },

  dayProtein(day) { return (day.meals || []).reduce((s, m) => s + (m.proteinG || 0), 0); },
  dayCalories(day) { return (day.meals || []).reduce((s, m) => s + (m.calories || 0), 0); },

  addWater(ml) {
    const day = this.nutritionDay();
    day.waterML = Math.max(0, day.waterML + ml);
    this.save();
  },

  addMeal(meal) {
    const day = this.nutritionDay();
    day.meals.push({ id: uid(), ...meal });
    this.save();
  },

  removeMeal(id) {
    const day = this.nutritionDay();
    day.meals = day.meals.filter(m => m.id !== id);
    this.save();
  },

  proteinLast7Days() {
    const out = [];
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date();
      d.setDate(d.getDate() - offset);
      const day = this.state.nutrition[dayKey(d)];
      out.push({ date: d, value: day ? this.dayProtein(day) : 0 });
    }
    return out;
  },

  /* ---- activity ---- */

  activityDay(date) {
    const key = dayKey(date || new Date());
    if (!this.state.activity[key]) {
      this.state.activity[key] = { steps: 0, activeMinutes: 0, mobilityDone: [] };
    }
    return this.state.activity[key];
  },

  setSteps(steps) { this.activityDay().steps = Math.max(0, steps); this.save(); },

  /* ---- pelvic floor ---- */

  recordPelvicSession(date) {
    const day = this.activityDay(date);
    day.pelvic = (day.pelvic || 0) + 1;
    this.save();
  },

  pelvicToday() { return this.activityDay().pelvic || 0; },

  pelvicLast7Days() {
    const out = [];
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date();
      d.setDate(d.getDate() - offset);
      const day = this.state.activity[dayKey(d)];
      out.push({ date: d, value: day && day.pelvic ? day.pelvic : 0 });
    }
    return out;
  },

  /* Days in a row with at least one session, counting back from today. */
  pelvicStreak() {
    let streak = 0;
    for (let offset = 0; offset < 400; offset++) {
      const d = new Date();
      d.setDate(d.getDate() - offset);
      const day = this.state.activity[dayKey(d)];
      const done = day && day.pelvic ? day.pelvic : 0;
      if (done > 0) { streak++; continue; }
      if (offset === 0) continue;        // today may simply not have started yet
      break;
    }
    return streak;
  },

  markMobilityDone(routineID) {
    const day = this.activityDay();
    if (!day.mobilityDone.includes(routineID)) {
      day.mobilityDone.push(routineID);
      const routine = DATA.mobility.find(r => r.id === routineID);
      day.activeMinutes += routine ? routine.minutes : 5;
    }
    this.save();
  },

  stepsLast7Days() {
    const out = [];
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date();
      d.setDate(d.getDate() - offset);
      const day = this.state.activity[dayKey(d)];
      out.push({ date: d, value: day ? day.steps : 0 });
    }
    return out;
  },

  /* ---- recovery ---- */

  addRecovery(log) {
    this.state.recovery = this.state.recovery.filter(r => !sameDay(new Date(r.date), new Date(log.date)));
    this.state.recovery.push(log);
    this.save();
  },

  latestRecovery() {
    const sorted = [...this.state.recovery].sort((a, b) => new Date(b.date) - new Date(a.date));
    if (!sorted.length) return null;
    const days = Math.floor((Date.now() - new Date(sorted[0].date)) / 86400000);
    return days <= 2 ? sorted[0] : null;
  },

  /* ---- feedback ---- */

  recordFeedback(feeling, exerciseID) {
    this.state.feedback[exerciseID] = feeling;
    if (feeling === 'pain') {
      if (!this.state.painFlags.includes(exerciseID)) this.state.painFlags.push(exerciseID);
    } else {
      this.state.painFlags = this.state.painFlags.filter(id => id !== exerciseID);
    }
    this.save();
  },

  lastFeedback(exerciseID) { return this.state.feedback[exerciseID] || null; },

  /* ---- old-record questions ---- */

  openQuestions() {
    return OPEN_QUESTIONS.filter(q => !this.state.dismissed.includes(q.id));
  },

  dismissQuestion(id) {
    if (!this.state.dismissed.includes(id)) this.state.dismissed.push(id);
    this.save();
  },

  applyBarWeight(barWeight) {
    this.profile.barWeightKg = barWeight;
    const total = barWeight + 15;
    this.state.sessions.forEach(session => {
      if (!session.historical) return;
      (session.exercises || []).forEach(log => {
        if (log.exerciseID !== 'bench_press') return;
        log.sets.forEach(s => { s.weight = total; });
        log.notes = '7.5 kg per side on a ' + fmtWeight(barWeight) + ' bar = ' + fmtWeight(total) + ' total.';
        log.equipmentNote = 'Barbell (' + fmtWeight(barWeight) + ' bar)';
      });
    });
    this.dismissQuestion('bar_weight');
    this.save();
  },

  /* ---- cut-short sessions ---- */

  recordCutShort(templateID, reason, missedIDs) {
    this.state.cutShort[templateID] = { date: new Date().toISOString(), reason, left: missedIDs.length };
    this.state.missed[templateID] = missedIDs;
    this.save();
  },

  missedFor(templateID) { return this.state.missed[templateID] || []; },

  clearMissed(templateID) {
    delete this.state.missed[templateID];
    delete this.state.cutShort[templateID];
    this.save();
  },

  cutShortFor(templateID) { return this.state.cutShort[templateID] || null; },

  /* ---- massage chair ---- */

  massageSessions() {
    return this.sessions().filter(s => s.massage).map(s => ({ ...s.massage, date: s.date }));
  },

  massageMinutesThisWeek() {
    const start = this.weekStart();
    return this.massageSessions()
      .filter(m => new Date(m.date) >= start)
      .reduce((sum, m) => sum + (m.minutes || 0), 0);
  },

  recommendedProtein() { return Math.round(this.profile.currentWeightKg * 1.8 / 5) * 5; },
  recommendedWater() { return Math.round(this.profile.currentWeightKg * 35 / 100) * 100; },
  bmi() {
    const m = this.profile.heightCm / 100;
    return m > 0 ? this.profile.currentWeightKg / (m * m) : 0;
  }
};

/* ================= Progression ================= */

const Progression = {
  recommend(prescription, excludeSessionID) {
    const id = prescription.exerciseID;
    const def = Store.exercise(id);
    const increment = def ? def.increment : 2.5;
    const ladder = ladderFor(id);
    /* A pin stack cannot be set to 21.5 kg. Round every suggestion onto the
       real equipment, and make sure "go up" means at least the next notch. */
    const fit = (kg, from) => {
      if (!ladder) return kg;
      let snapped = snapToLadder(kg, ladder);
      if (from !== undefined && kg > from && snapped <= from) snapped = stepLadder(from, ladder, 1);
      if (from !== undefined && kg < from && snapped >= from) snapped = stepLadder(from, ladder, -1);
      return snapped;
    };

    if (!increment) {
      return { weight: 0, reason: 'Bodyweight movement — log reps, or seconds for holds.',
               source: 'firstTime', conservative: false };
    }

    const last = Store.lastPerformance(id, excludeSessionID);
    if (!last) {
      const start = fit(FIRST_TIME_WEIGHTS[id] !== undefined ? FIRST_TIME_WEIGHTS[id] : 10);
      return { weight: start, source: 'firstTime', conservative: true,
               reason: 'First time doing this. Start here, keep 3–4 reps in reserve and adjust once you feel the movement.' };
    }

    const sets = Store.workingSets(last.log);
    const topWeight = Math.max(...sets.map(s => s.weight || 0));
    const daysSince = Math.floor((Date.now() - new Date(last.session.date)) / 86400000);
    const feeling = Store.lastFeedback(id);

    if (last.session.historical) {
      let reason = 'From your old records: ' + Store.summaryLine(last.log) +
        '. Starting about 10% lighter so you can re-learn the movement and build from a clean base.';
      if (def && def.loadNote && def.loadNote.indexOf('machine') >= 0) {
        reason += ' Check it is the same machine before trusting the number.';
      }
      return { weight: fit(Math.max(roundTo(topWeight * 0.9, increment), increment), topWeight),
               reason, source: 'importedHistory', conservative: true };
    }

    if (daysSince >= 21) {
      const factor = daysSince >= 56 ? 0.80 : 0.90;
      return { weight: fit(Math.max(roundTo(topWeight * factor, increment), increment), topWeight),
               source: 'deload', conservative: true,
               reason: daysSince + ' days since you last did this. Coming back ' +
                 Math.round((1 - factor) * 100) + '% lighter for one session, then straight back up.' };
    }

    if (feeling === 'pain') {
      return { weight: fit(Math.max(roundTo(topWeight * 0.8, increment), increment), topWeight),
               source: 'deload', conservative: true,
               reason: 'You reported discomfort here last time. Much lighter today, and stop immediately if it returns — consider the alternative exercise instead.' };
    }

    const lowestReps = Math.min(...sets.map(s => s.reps || 0));
    const hitTop = sets.every(s => (s.reps || 0) >= prescription.repHigh);
    const rirValues = sets.map(s => s.rir).filter(v => v !== null && v !== undefined);
    const avgRIR = rirValues.length ? rirValues.reduce((a, b) => a + b, 0) / rirValues.length : null;

    if (feeling === 'tooHard' || lowestReps < prescription.repLow) {
      return { weight: fit(Math.max(roundTo(topWeight * 0.9, increment), increment), topWeight),
               source: 'lastSession', conservative: false,
               reason: 'Last time you managed ' + Store.summaryLine(last.log) + ', which fell short of ' +
                 repRange(prescription) +
                 ' reps. Dropping about 10% so you can own the full range.' };
    }

    if ((hitTop && (avgRIR === null || avgRIR >= 1)) || feeling === 'tooEasy') {
      const suggested = ladder ? stepLadder(topWeight, ladder, 1) : roundTo(topWeight + increment, increment);
      const why = feeling === 'tooEasy'
        ? 'You said it felt too easy last time'
        : 'You hit the top of the range (' + prescription.repHigh + ' reps) on every set';
      return { weight: suggested, source: 'lastSession', conservative: false,
               reason: why + ', so the weight goes up one step: ' + fmtWeight(topWeight) + ' → ' +
                 fmtWeight(suggested) + '. Expect the reps to drop back towards ' +
                 prescription.repLow + ' — that is normal.' };
    }

    return { weight: fit(topWeight), source: 'lastSession', conservative: false,
             reason: 'Same weight as last time (' + Store.summaryLine(last.log) +
               '). Add reps before adding weight — once all sets reach ' +
               prescription.repHigh + ', the load goes up.' };
  },

  assessManualChange(chosen, recommended, prescription) {
    if (!recommended || !chosen) return null;
    const diff = chosen - recommended;
    if (Math.abs(diff) < 0.5) return null;
    const percent = Math.round(Math.abs(diff) / recommended * 100);

    if (diff > 0) {
      if (percent > 20) {
        return 'That is ' + percent + '% above the recommendation. A jump that size usually costs you reps and form — if you cannot hold ' +
          repRange(prescription) + ' with 1–2 in reserve, come back down.';
      }
      if (percent > 10) {
        return 'A ' + percent + '% increase is on the ambitious side. Fine to try, but stop the set if the technique changes.';
      }
      return 'A small increase. Reasonable if last session felt comfortable.';
    }
    if (percent > 20) {
      return 'Well below the recommendation. Sensible if you are working on technique or coming back from a break.';
    }
    return 'A little lighter than recommended. Useful if you want a cleaner, stricter set.';
  },

  verdict(log, prescription, previous) {
    const sets = Store.workingSets(log);
    if (!sets.length) {
      return { headline: 'Nothing logged', detail: 'No completed sets recorded.', up: false, down: false };
    }
    const allTop = sets.every(s => s.reps >= prescription.repHigh);
    const lowest = Math.min(...sets.map(s => s.reps));
    const rirValues = sets.map(s => s.rir).filter(v => v !== null && v !== undefined);
    const avgRIR = rirValues.length ? rirValues.reduce((a, b) => a + b, 0) / rirValues.length : null;

    let detail = 'You did ' + Store.summaryLine(log) + '.';
    if (previous && Store.workingSets(previous).length) {
      const prevVolume = Store.workingSets(previous).reduce((s, x) => s + x.weight * x.reps, 0);
      const volume = sets.reduce((s, x) => s + x.weight * x.reps, 0);
      if (prevVolume > 0) {
        const change = (volume - prevVolume) / prevVolume * 100;
        detail += Math.abs(change) >= 2
          ? ' Total work is ' + (change > 0 ? 'up ' : 'down ') + Math.abs(Math.round(change)) + '% on last time.'
          : ' Almost identical workload to last time.';
      }
    }

    if (allTop && (avgRIR === null || avgRIR >= 1)) {
      return { headline: 'Earned a weight increase', up: true, down: false,
               detail: detail + ' Every set reached ' + prescription.repHigh +
                 ' reps with something left, so add one step next session.' };
    }
    if (lowest < prescription.repLow) {
      return { headline: 'Drop the weight slightly', up: false, down: true,
               detail: detail + ' A set fell below ' + prescription.repLow +
                 ' reps. Take about 10% off next time and build the reps back up.' };
    }
    if (avgRIR !== null && avgRIR <= 0.2) {
      return { headline: 'Hold this weight', up: false, down: false,
               detail: detail + ' You finished with nothing in reserve, which is harder than it needs to be. Stay here until it feels like 1–2 reps spare.' };
    }
    return { headline: 'On track — build reps', up: false, down: false,
             detail: detail + ' Stay at this weight and add reps until all sets reach ' + prescription.repHigh + '.' };
  },

  isPersonalRecord(log, sessionID) {
    const top = Store.topSet(log);
    if (!top) return false;
    let best = null;
    Store.sessions().filter(s => s.id !== sessionID).forEach(s => {
      const other = (s.exercises || []).find(l => l.exerciseID === log.exerciseID);
      if (!other) return;
      const otherTop = Store.topSet(other);
      if (otherTop && (best === null || est1RM(otherTop) > best)) best = est1RM(otherTop);
    });
    return best === null || est1RM(top) > best + 0.01;
  },

  estimatedCalories(session, bodyWeightKg) {
    const minutes = session.durationMinutes || 50;
    const lifting = 5.0 * 3.5 * bodyWeightKg / 200 * minutes;
    let cardio = 0;
    if (session.cardio) {
      const name = (session.cardio.modality || '').toLowerCase();
      let met = 5.5;
      if (name.includes('run')) met = 8.5;
      else if (name.includes('incline')) met = 6.5;
      else if (name.includes('cycl')) met = 6.0;
      cardio = met * 3.5 * bodyWeightKg / 200 * (session.cardio.minutes || 0);
    }
    return Math.round(lifting + cardio);
  }
};

/* ================= Coaching ================= */

const Coach = {
  insights() {
    return [].concat(
      this.schedule(), this.recovery(), this.balance(),
      this.progress(), this.bodyweight(), this.dormant(), this.nutrition()
    );
  },

  schedule() {
    const out = [];
    const plan = Store.weeklyPlan();
    const order = w => (w === 0 ? 7 : w);
    const today = order(new Date().getDay());

    const missed = plan.filter(p => {
      const days = [p.slot.weekday, p.slot.alternateWeekday].filter(d => d !== null && d !== undefined);
      const latest = Math.max(...days.map(order));
      return !p.done && today > latest;
    });

    if (missed.length) {
      out.push({ id: 'missed', tone: 'attention', icon: '!',
                 title: missed[0].template.name + ' was missed',
                 message: this.rescheduleAdvice() });
    }

    if (plan.length && plan.every(p => p.done)) {
      out.push({ id: 'week_complete', tone: 'positive', icon: '✓', title: 'Week complete',
                 message: 'All three sessions done. That consistency is what actually drives the results you are after — not any single workout.' });
    }

    DATA.templates.forEach(t => {
      const cut = Store.cutShortFor(t.id);
      const missed = Store.missedFor(t.id);
      if (!cut || !missed.length) return;
      const why = cut.reason === 'gymClosing' ? 'the gym closed early'
        : (cut.reason === 'outOfTime' ? 'you ran out of time'
        : (cut.reason === 'injury' ? 'something hurt' : 'you stopped early'));
      out.push({ id: 'owed_' + t.id, tone: 'info', icon: '↩',
                 title: t.name + ': ' + missed.length + ' exercise' + (missed.length === 1 ? '' : 's') + ' owed',
                 message: 'Last time ' + why + '. ' + missed.map(id => Store.exerciseName(id)).join(', ') +
                   ' will be waiting at the start of your next ' + t.name.toLowerCase() +
                   ' session, and a shorter session will not drop them. One cut-short session changes nothing over a month.' });
    });

    const gap = Store.daysSinceLastWorkout();
    if (gap !== null && gap >= 10) {
      out.push({ id: 'long_gap', tone: 'info', icon: '↻', title: gap + ' days since your last session',
                 message: 'Nothing is lost — strength comes back far faster than it was built. Your first session back will be recommended 10–15% lighter, so just turn up and move.' });
    }
    return out;
  },

  rescheduleAdvice() {
    for (let offset = 0; offset < 6; offset++) {
      const day = new Date();
      day.setDate(day.getDate() + offset);
      if (Store.sessionLoggedOn(day)) continue;
      let adjacent = false;
      [-1, 1].forEach(delta => {
        const n = new Date(day);
        n.setDate(n.getDate() + delta);
        if (Store.sessionLoggedOn(n)) adjacent = true;
        if (offset > 0 && Store.scheduledTemplate(n) && !Store.sessionLoggedOn(n)) adjacent = true;
      });
      if (!adjacent) {
        return 'Do it on ' + LONG_DAYS[day.getDay()] +
          ' instead. That keeps a rest day either side, so you are not training hard twice in a row. Nothing else needs moving, and a missed session is not a failure — it is one week in a long run.';
      }
    }
    return 'Your week is tight, so rather than squeezing it in next to another session, skip it and pick the programme up as normal. Two good sessions beat three rushed ones.';
  },

  recovery() {
    const log = Store.latestRecovery();
    if (!log) return [];
    const score = readiness(log);
    if (score < 40) {
      return [{ id: 'low_readiness', tone: 'attention', icon: '☾',
                title: 'Readiness is low (' + score + '/100)',
                message: 'Based on what you logged — sleep ' + log.sleepHours.toFixed(1) + ' h, energy ' +
                  log.energy + '/5, soreness ' + log.soreness +
                  '/5. Keep the exercises, cut the last set of each, and stay two reps further from failure. A lighter session you complete beats a hard session you abandon.' }];
    }
    if (score >= 80) {
      return [{ id: 'high_readiness', tone: 'positive', icon: '⚡',
                title: 'Readiness is high (' + score + '/100)',
                message: 'Good day to attempt the top of your rep ranges, or to take a weight increase if one is suggested.' }];
    }
    return [];
  },

  balance() {
    const cutoff = Date.now() - 21 * 86400000;
    const recent = Store.completedSessions().filter(s => new Date(s.date) >= cutoff);
    if (recent.length < 3) return [];
    const counts = {};
    recent.forEach(s => (s.exercises || []).forEach(log => {
      const def = Store.exercise(log.exerciseID);
      if (!def) return;
      const n = Store.workingSets(log).length;
      def.primary.forEach(m => { counts[m] = (counts[m] || 0) + n; });
    }));
    const neglected = BALANCE_MUSCLES.filter(m => (counts[m] || 0) <= 1);
    if (!neglected.length) return [];
    return [{ id: 'imbalance', tone: 'attention', icon: '⚖',
              title: 'Under-trained: ' + neglected.map(m => MUSCLE_LABEL[m].toLowerCase()).join(', '),
              message: 'Over the last three weeks these got almost no direct work. That is how imbalances start — it is exactly what happened with your hamstrings and glutes before. Make sure the exercises that cover them are not the ones you skip when time is short.' }];
  },

  progress() {
    const sessions = Store.completedSessions();
    if (sessions.length < 4) return [];
    const keyLifts = ['machine_chest_press', 'lat_pulldown', 'leg_press', 'rdl_db', 'seated_cable_row', 'hack_squat'];
    let improving = 0;
    const stalled = [];
    keyLifts.forEach(id => {
      const hist = Store.history(id).filter(h => !h.session.historical)
        .sort((a, b) => new Date(a.session.date) - new Date(b.session.date));
      if (hist.length < 3) return;
      const vol = h => Store.workingSets(h.log).reduce((s, x) => s + x.weight * x.reps, 0);
      const first = vol(hist[Math.max(0, hist.length - 3)]);
      const last = vol(hist[hist.length - 1]);
      if (last > first * 1.02) improving++;
      else if (last <= first) stalled.push(Store.exerciseName(id));
    });
    const out = [];
    if (improving >= 2) {
      out.push({ id: 'progressing', tone: 'positive', icon: '↗', title: 'Strength is moving',
                 message: improving + ' of your main lifts have gone up over the last three sessions. That is the clearest sign the programme is working — keep the progression small and steady.' });
    }
    if (stalled.length >= 2) {
      out.push({ id: 'stalled', tone: 'info', icon: '⏸',
                 title: 'Stalled: ' + stalled.slice(0, 2).join(', '),
                 message: 'No increase in three sessions. Usually one of four things: not enough sleep, not enough food, too little rest between sets, or pushing to failure too often. Check those before changing the exercise.' });
    }
    return out;
  },

  bodyweight() {
    const change = Store.weeklyWeightChange();
    if (change === null) return [];
    const target = Store.profile.targetWeightKg;

    if (Math.abs(change) < 0.2) {
      if (!target || target >= Store.profile.currentWeightKg) return [];
      const steps = Math.round(Store.stepsLast7Days().reduce((s, p) => s + p.value, 0) / 7);
      const protein = Math.round(Store.proteinLast7Days().reduce((s, p) => s + p.value, 0) / 7);
      return [{ id: 'weight_flat', tone: 'info', icon: '⚖', title: 'Weight has not moved this week',
                message: 'Your average held steady. Before cutting food, look at the inputs: steps averaged ' + steps +
                  ' a day and protein averaged ' + protein +
                  ' g. One flat week means nothing — weight swings with water and food. If it is still flat in three weeks, trim about 200 kcal or add 1,000 steps a day.' }];
    }
    if (change < -0.9) {
      return [{ id: 'weight_fast', tone: 'attention', icon: '↓', title: 'Dropping quickly',
                message: 'Down ' + Math.abs(change).toFixed(1) +
                  ' kg on the week. Faster than about 0.7 kg a week starts costing you muscle, which is the opposite of what you want. Eat a little more and let it settle at 0.3–0.5 kg a week.' }];
    }
    if (change < -0.2) {
      return [{ id: 'weight_good', tone: 'positive', icon: '↓', title: 'Trending down steadily',
                message: 'Down ' + Math.abs(change).toFixed(1) +
                  ' kg on the weekly average. That is the right pace — slow enough to keep the muscle you are building.' }];
    }
    return [];
  },

  dormant() {
    let worst = null;
    DATA.templates.forEach(t => t.prescriptions.forEach(p => {
      const days = Store.daysSince(p.exerciseID);
      if (days !== null && days >= 21 && (!worst || days > worst.days)) {
        worst = { id: p.exerciseID, days };
      }
    }));
    if (!worst) return [];
    const last = Store.lastPerformance(worst.id);
    if (!last) return [];
    return [{ id: 'dormant', tone: 'info', icon: '⏱',
              title: Store.exerciseName(worst.id) + ': ' + worst.days + ' days away',
              message: 'Last time you did ' + Store.summaryLine(last.log) +
                '. Start back about 10% below that and rebuild — it will come back within two sessions.' }];
  },

  nutrition() {
    const days = Store.proteinLast7Days().filter(d => d.value > 0);
    if (days.length < 3) return [];
    const avg = days.reduce((s, d) => s + d.value, 0) / days.length;
    const target = Store.profile.proteinGoalG;
    if (avg < target * 0.7) {
      return [{ id: 'protein_low', tone: 'attention', icon: '🍽', title: 'Protein is running low',
                message: 'Averaging ' + Math.round(avg) + ' g against a target of ' + Math.round(target) +
                  ' g. Protein is what tells your body to keep muscle while you lose fat. Two eggs, a tub of skyr and a tin of tuna is about 55 g on its own.' }];
    }
    if (avg >= target * 0.95) {
      return [{ id: 'protein_good', tone: 'positive', icon: '✓', title: 'Protein on target',
                message: 'Averaging ' + Math.round(avg) + ' g a day. That is the single most useful nutrition habit for the physique you described.' }];
    }
    return [];
  },

  sessionAdjustment() {
    const log = Store.latestRecovery();
    if (!log) return null;
    const score = readiness(log);
    if (score < 40) return 'Readiness ' + score + '/100. Suggestion: drop the last set of each exercise and keep 3 reps in reserve.';
    if (score < 60) return 'Readiness ' + score + '/100. Keep the weights the same and stay a rep further from failure than usual.';
    return null;
  },

  motivationalIntro() {
    const c = Store.weeklyCompletion();
    if (c.done === 0) return 'First session of the week. Get the sets in, log them honestly, and the programme does the rest.';
    if (c.done + 1 === c.total) return 'Last session of the week. Finish it and you have a complete training week behind you.';
    const gap = Store.daysSinceLastWorkout();
    if (gap !== null && gap <= 2) return 'Session ' + (c.done + 1) + ' of ' + c.total + ' this week. You are on schedule — hold the pace.';
    return 'Session ' + (c.done + 1) + ' of ' + c.total + ' this week. Focus on clean reps and leaving 1–2 in reserve.';
  }
};
