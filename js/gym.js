/* Interactive Gym Mode — one exercise at a time, set by set. */

/* What survives when the clock is against you.
   1 = the session is pointless without it, 2 = important, 3 = accessory. */
const EXERCISE_PRIORITY = {
  machine_chest_press: 1, lat_pulldown: 1, seated_cable_row: 1,
  incline_db_press: 2, lateral_raise_db: 2, reverse_pec_deck: 2,
  triceps_pushdown: 3, biceps_curl_db: 3,
  goblet_squat: 2, leg_press: 1, rdl_db: 1, leg_curl: 2,
  leg_extension: 3, calf_raise: 3, cable_crunch: 3,
  hack_squat: 1, incline_machine_press: 1, chest_supported_row: 1,
  shoulder_press_machine: 2, hip_thrust: 2, face_pull: 3, pallof_press: 3
};

function priorityOf(prescription) {
  if (prescription.isTechniqueWork) return 1;      // cheap, and it is a skill
  return EXERCISE_PRIORITY[prescription.exerciseID] || 2;
}

const Gym = {
  tickHandle: null,
  restNotified: false,
  timerNotified: false,

  get state() { return Store.state.active; },
  set state(value) { Store.state.active = value; Store.save(); },

  canResume() { return !!this.state && this.state.phase !== 'finished'; },

  /* ---- building ---- */

  /* options: { budget: 30 | 45 | null } */
  build(template, options) {
    const opts = options || {};
    const limit = opts.budget === 30 ? 1 : (opts.budget === 45 ? 2 : 3);
    const missed = Store.missedFor(template.id);
    const chosen = template.prescriptions.filter(p => {
      if (priorityOf(p) <= limit) return true;
      return missed.includes(p.exerciseID) && limit >= 2;   // owed from last time
    });
    const dropped = template.prescriptions
      .filter(p => !chosen.includes(p))
      .map(p => Store.exerciseName(p.exerciseID));

    const exercises = chosen.map(p => {
      const def = Store.exercise(p.exerciseID);
      const rec = Progression.recommend(p);
      return {
        uid: uid(), exerciseID: p.exerciseID, displayName: def ? def.name : p.exerciseID,
        prescription: p, recommendedWeight: rec.weight, recommendationReason: rec.reason,
        conservative: rec.conservative, workingWeight: rec.weight, manual: false,
        sets: Array.from({ length: p.sets }, () => ({ weight: rec.weight, reps: 0, rir: null, done: false })),
        feeling: null, notes: '', completed: false, substitutedFrom: null,
        priority: priorityOf(p), owed: missed.includes(p.exerciseID), deferred: false
      };
    });

    this.state = {
      sessionID: uid(), templateID: template.id, title: template.name, subtitle: template.subtitle,
      startedAt: null, finishedAt: null, exerciseIndex: 0, setIndex: 0,
      exercises, phase: 'overview', restEndsAt: null, restTotal: 0, restPaused: null,
      cardio: null, massage: null, rating: 2, note: '', cardioMinutes: template.cardio.minutes,
      cardioGuidance: template.cardio.guidance, records: [],
      budget: opts.budget || null, dropped,
      warmupDone: [], warmupSkipped: false, wrapDone: [],
      endedEarly: null, missedOnEnd: [],
      timer: null
    };
    if (missed.length) Store.clearMissed(template.id);
  },

  /* ---- derived ---- */

  current() {
    const s = this.state;
    return s && s.exercises[s.exerciseIndex] ? s.exercises[s.exerciseIndex] : null;
  },

  plannedSets() { return this.state.exercises.reduce((n, e) => n + e.prescription.sets, 0); },
  completedSets() { return this.state.exercises.reduce((n, e) => n + e.sets.filter(x => x.done).length, 0); },
  totalReps() {
    return this.state.exercises.reduce((n, e) => n + e.sets.filter(x => x.done).reduce((m, x) => m + x.reps, 0), 0);
  },
  totalVolume() {
    return this.state.exercises.reduce((n, e) =>
      n + e.sets.filter(x => x.done).reduce((m, x) => m + x.weight * x.reps, 0), 0);
  },
  progress() {
    const planned = this.plannedSets();
    return planned ? Math.min(1, this.completedSets() / planned) : 0;
  },
  elapsedSeconds() {
    if (!this.state || !this.state.startedAt) return 0;
    const end = this.state.finishedAt ? new Date(this.state.finishedAt) : new Date();
    return Math.max(0, Math.round((end - new Date(this.state.startedAt)) / 1000));
  },
  estimatedTotalSeconds() {
    const per = e => e.prescription.sets * 45 + Math.max(0, e.prescription.sets - 1) * e.prescription.restSeconds + 45;
    return this.state.exercises.reduce((n, e) => n + per(e), 0) + this.state.cardioMinutes * 60;
  },
  remainingSeconds() {
    const s = this.state;
    let remaining = 0;
    s.exercises.forEach((e, index) => {
      if (index < s.exerciseIndex) return;
      if (index === s.exerciseIndex) {
        const left = Math.max(0, e.prescription.sets - e.sets.filter(x => x.done).length);
        remaining += left * 45 + Math.max(0, left - 1) * e.prescription.restSeconds;
      } else {
        remaining += e.prescription.sets * 45 +
          Math.max(0, e.prescription.sets - 1) * e.prescription.restSeconds + 45;
      }
    });
    return remaining + s.cardioMinutes * 60;
  },

  /* ---- control ---- */

  begin() {
    const s = this.state;
    if (!s.startedAt) s.startedAt = new Date().toISOString();
    s.phase = Store.profile.showWarmup === false ? 'exercise' : 'warmup';
    this.state = s;
    Beeper.unlock();
    haptic(18);
    App.render();
  },

  /* ---- warm-up ---- */

  warmup() {
    return warmupFor(this.state.templateID, this.state.budget === 30);
  },

  warmupItems() {
    const out = [];
    this.warmup().parts.forEach((part, pi) => {
      part.items.forEach((item, ii) => out.push(Object.assign({ key: pi + '-' + ii, part: part.title }, item)));
    });
    return out;
  },

  toggleWarmupItem(key) {
    const s = this.state;
    const index = s.warmupDone.indexOf(key);
    if (index >= 0) s.warmupDone.splice(index, 1); else s.warmupDone.push(key);
    this.state = s;
    haptic(8);
    App.render();
  },

  finishWarmup(skipped) {
    const s = this.state;
    s.warmupSkipped = !!skipped;
    s.phase = 'exercise';
    this.clearTimer();
    this.state = s;
    haptic(18);
    App.render();
  },

  /* ---- generic countdown, used by warm-up, cooldown and the massage chair ---- */

  startTimer(key, seconds, label) {
    const s = this.state;
    s.timer = { key, label: label || '', total: seconds,
                endsAt: new Date(Date.now() + seconds * 1000).toISOString(), pausedRemaining: null };
    this.state = s;
    this.timerNotified = false;
    Beeper.unlock();
    App.render();
  },

  timerRemaining() {
    const t = this.state && this.state.timer;
    if (!t) return 0;
    if (t.pausedRemaining !== null && t.pausedRemaining !== undefined) return t.pausedRemaining;
    return Math.max(0, Math.ceil((new Date(t.endsAt) - Date.now()) / 1000));
  },

  timerPaused() {
    const t = this.state && this.state.timer;
    return !!(t && t.pausedRemaining !== null && t.pausedRemaining !== undefined);
  },

  toggleTimer() {
    const s = this.state;
    if (!s.timer) return;
    if (this.timerPaused()) {
      s.timer.endsAt = new Date(Date.now() + s.timer.pausedRemaining * 1000).toISOString();
      s.timer.pausedRemaining = null;
    } else {
      s.timer.pausedRemaining = this.timerRemaining();
      s.timer.endsAt = null;
    }
    this.state = s;
    App.render();
  },

  clearTimer() {
    const s = this.state;
    if (!s) return;
    s.timer = null;
    this.state = s;
  },

  stopTimer() {
    this.clearTimer();
    App.render();
  },

  checkTimerFinished() {
    const t = this.state && this.state.timer;
    if (!t || this.timerPaused() || !t.endsAt) return;
    if (new Date(t.endsAt) - Date.now() <= 0 && !this.timerNotified) {
      this.timerNotified = true;
      Beeper.beep(2);
      haptic([40, 80, 40]);
    }
  },

  adjustWeight(delta) {
    const s = this.state;
    const e = this.current();
    if (!e) return;
    e.workingWeight = Math.max(0, Math.round((e.workingWeight + delta) * 100) / 100);
    e.manual = true;
    e.sets.forEach(set => { if (!set.done) set.weight = e.workingWeight; });
    this.state = s;
    haptic(8);
    App.render();
  },

  setWeight(value) {
    const s = this.state;
    const e = this.current();
    if (!e || isNaN(value)) return;
    e.workingWeight = Math.max(0, value);
    e.manual = true;
    e.sets.forEach(set => { if (!set.done) set.weight = e.workingWeight; });
    this.state = s;
    App.render();
  },

  resetWeight() {
    const s = this.state;
    const e = this.current();
    if (!e) return;
    e.workingWeight = e.recommendedWeight;
    e.manual = false;
    e.sets.forEach(set => { if (!set.done) set.weight = e.workingWeight; });
    this.state = s;
    App.render();
  },

  manualNote() {
    const e = this.current();
    if (!e || !e.manual) return null;
    return Progression.assessManualChange(e.workingWeight, e.recommendedWeight, e.prescription);
  },

  substitute(newID) {
    const s = this.state;
    const e = this.current();
    const def = Store.exercise(newID);
    if (!e || !def) return;
    const prescription = Object.assign({}, e.prescription, {
      exerciseID: newID,
      coachNote: 'Swapped in for ' + e.displayName + '. Same job, different equipment.'
    });
    const rec = Progression.recommend(prescription);
    s.exercises[s.exerciseIndex] = {
      uid: uid(), exerciseID: newID, displayName: def.name, prescription,
      recommendedWeight: rec.weight, recommendationReason: rec.reason, conservative: rec.conservative,
      workingWeight: rec.weight, manual: false,
      sets: Array.from({ length: prescription.sets }, () => ({ weight: rec.weight, reps: 0, rir: null, done: false })),
      feeling: null, notes: '', completed: false, substitutedFrom: e.exerciseID
    };
    s.setIndex = 0;
    s.phase = 'exercise';
    this.state = s;
    App.render();
  },

  /* Machine occupied? Move on and come back to it, rather than waiting. */
  doLater() {
    const s = this.state;
    const index = s.exerciseIndex;
    if (s.exercises.length < 2) return;
    const [exercise] = s.exercises.splice(index, 1);
    exercise.deferred = true;
    s.exercises.push(exercise);
    if (s.exerciseIndex >= s.exercises.length) s.exerciseIndex = 0;
    s.setIndex = s.exercises[s.exerciseIndex].sets.filter(x => x.done).length;
    if (s.setIndex >= s.exercises[s.exerciseIndex].prescription.sets) s.setIndex = 0;
    s.phase = 'exercise';
    this.state = s;
    haptic(12);
    App.render();
  },

  startSet() {
    const s = this.state;
    s.phase = 'setEntry';
    this.state = s;
    Beeper.unlock();
    haptic(18);
    App.render();
  },

  completeSet(weight, reps, rir, note) {
    const s = this.state;
    const e = this.current();
    if (!e) return;
    e.sets[s.setIndex] = { weight, reps, rir, done: true };
    if (note) e.notes = e.notes ? e.notes + '\n' + note : note;
    e.workingWeight = weight;
    e.sets.forEach((set, i) => { if (i > s.setIndex && !set.done) set.weight = weight; });

    const isLast = s.setIndex >= e.prescription.sets - 1;
    if (isLast) {
      s.phase = 'exerciseSummary';
      this.state = s;
    } else {
      s.setIndex += 1;
      this.state = s;
      this.startRest(e.prescription.restSeconds);
    }
    haptic([10, 40, 10]);
    App.render();
  },

  skipSet() {
    const s = this.state;
    const e = this.current();
    if (!e) return;
    if (s.setIndex >= e.prescription.sets - 1) {
      s.phase = 'exerciseSummary';
    } else {
      s.setIndex += 1;
      s.phase = 'exercise';
    }
    this.state = s;
    App.render();
  },

  /* ---- rest ---- */

  startRest(seconds) {
    const s = this.state;
    s.restTotal = seconds;
    s.restEndsAt = new Date(Date.now() + seconds * 1000).toISOString();
    s.restPaused = null;
    s.phase = 'resting';
    this.state = s;
    this.restNotified = false;
    App.render();
  },

  restRemaining() {
    const s = this.state;
    if (!s) return 0;
    if (s.restPaused !== null && s.restPaused !== undefined) return s.restPaused;
    if (!s.restEndsAt) return 0;
    return Math.max(0, Math.ceil((new Date(s.restEndsAt) - Date.now()) / 1000));
  },

  restPausedNow() {
    return this.state && this.state.restPaused !== null && this.state.restPaused !== undefined;
  },

  pauseRest() {
    const s = this.state;
    s.restPaused = this.restRemaining();
    s.restEndsAt = null;
    this.state = s;
    App.render();
  },

  resumeRest() {
    const s = this.state;
    if (s.restPaused === null || s.restPaused === undefined) return;
    s.restEndsAt = new Date(Date.now() + s.restPaused * 1000).toISOString();
    s.restPaused = null;
    this.state = s;
    App.render();
  },

  addRest(seconds) {
    const s = this.state;
    if (this.restPausedNow()) {
      s.restPaused += seconds;
    } else {
      const remaining = this.restRemaining() + seconds;
      s.restEndsAt = new Date(Date.now() + remaining * 1000).toISOString();
    }
    s.restTotal += seconds;
    this.state = s;
    App.render();
  },

  endRest() {
    const s = this.state;
    s.restEndsAt = null;
    s.restPaused = null;
    s.phase = 'exercise';
    this.state = s;
    haptic(8);
    App.render();
  },

  checkRestFinished() {
    const s = this.state;
    if (!s || s.phase !== 'resting' || this.restPausedNow() || !s.restEndsAt) return;
    if (new Date(s.restEndsAt) - Date.now() <= 0 && !this.restNotified) {
      this.restNotified = true;
      Beeper.beep(2);
      haptic([40, 80, 40]);
    }
  },

  /* ---- exercise completion ---- */

  completeExercise(feeling, note) {
    const s = this.state;
    const e = this.current();
    if (!e) return;
    e.feeling = feeling;
    e.completed = true;
    if (note) e.notes = e.notes ? e.notes + '\n' + note : note;
    Store.recordFeedback(feeling, e.exerciseID);

    if (s.exerciseIndex + 1 < s.exercises.length) {
      s.exerciseIndex += 1;
      s.setIndex = 0;
      this.state = s;
      this.startRest(90);
    } else {
      s.phase = 'wrapup';
      this.state = s;
      this.clearTimer();
    }
    haptic([10, 40, 10]);
    App.render();
  },

  /* ---- wrap-up: cardio, cooldown, massage chair ---- */

  cooldownItems() {
    return cooldownFor(this.state.templateID).map((item, i) => Object.assign({ key: 'cd-' + i }, item));
  },

  toggleWrapItem(key) {
    const s = this.state;
    const index = s.wrapDone.indexOf(key);
    if (index >= 0) s.wrapDone.splice(index, 1); else s.wrapDone.push(key);
    this.state = s;
    haptic(8);
    App.render();
  },

  setMassage(programID, minutes) {
    const s = this.state;
    s.massage = programID ? { program: programID, minutes: minutes || 10 } : null;
    this.state = s;
    App.render();
  },

  toSummary() {
    const s = this.state;
    s.phase = 'finished';
    s.finishedAt = new Date().toISOString();
    s.records = this.computeRecords();
    this.clearTimer();
    this.state = s;
    App.render();
  },

  /* ---- ending early ---- */

  remainingExerciseIDs() {
    const s = this.state;
    return s.exercises
      .filter(e => !e.completed && e.sets.filter(x => x.done).length === 0)
      .map(e => e.exerciseID);
  },

  endEarly(reason) {
    const s = this.state;
    s.endedEarly = reason;
    s.missedOnEnd = this.remainingExerciseIDs();
    s.phase = 'wrapup';
    this.clearTimer();
    this.state = s;
    App.render();
  },

  jumpTo(index) {
    const s = this.state;
    if (!s.exercises[index]) return;
    s.exerciseIndex = index;
    const done = s.exercises[index].sets.filter(x => x.done).length;
    s.setIndex = Math.min(done, Math.max(0, s.exercises[index].prescription.sets - 1));
    s.phase = 'exercise';
    this.state = s;
    App.render();
  },

  computeRecords() {
    const out = [];
    this.state.exercises.forEach(e => {
      const log = { exerciseID: e.exerciseID, displayName: e.displayName, sets: e.sets.filter(x => x.done) };
      if (!log.sets.length) return;
      if (Progression.isPersonalRecord(log, this.state.sessionID)) {
        const top = Store.topSet(log);
        if (top && top.weight > 0) out.push(e.displayName + ' — ' + fmtWeight(top.weight) + ' × ' + top.reps);
      }
    });
    return out;
  },

  buildSessionRecord() {
    const s = this.state;
    if (!s) return null;
    const exercises = [];
    s.exercises.forEach(e => {
      const sets = e.sets.filter(x => x.done);
      if (!sets.length) return;
      let notes = e.notes;
      if (e.feeling) {
        const label = (FEELINGS.find(f => f.id === e.feeling) || {}).label || e.feeling;
        notes = notes ? notes + '\nFelt: ' + label : 'Felt: ' + label;
      }
      if (e.manual) {
        const line = 'Weight set manually (recommended ' + fmtWeight(e.recommendedWeight) + ').';
        notes = notes ? notes + '\n' + line : line;
      }
      exercises.push({ exerciseID: e.exerciseID, displayName: e.displayName, sets, notes,
                       equipmentNote: '' });
    });
    const duration = s.startedAt
      ? Math.round(((s.finishedAt ? new Date(s.finishedAt) : new Date()) - new Date(s.startedAt)) / 60000)
      : null;
    return { id: s.sessionID, date: s.startedAt || new Date().toISOString(), templateID: s.templateID,
             title: s.title, exercises, cardio: s.cardio, massage: s.massage,
             durationMinutes: duration, difficulty: s.rating, note: s.note, historical: false,
             endedEarly: s.endedEarly, budget: s.budget,
             warmupDone: s.warmupDone.length, warmupSkipped: s.warmupSkipped,
             cooldownDone: s.wrapDone.filter(k => k.indexOf('cd-') === 0).length };
  },

  finish() {
    const s = this.state;
    const session = this.buildSessionRecord();
    if (session) Store.addSession(session);

    // What was left undone is owed at the next session of this type.
    const missed = (s.missedOnEnd && s.missedOnEnd.length) ? s.missedOnEnd : this.remainingExerciseIDs();
    if (missed.length) {
      Store.recordCutShort(s.templateID, s.endedEarly || 'unfinished', missed);
    } else {
      Store.clearMissed(s.templateID);
    }

    Store.state.active = null;
    Store.save();
    haptic([10, 40, 10]);
    return session;
  },

  abandon(keepCompleted) {
    if (keepCompleted && this.completedSets() > 0) {
      const session = this.buildSessionRecord();
      if (session && session.exercises.length) {
        session.note = session.note
          ? session.note + '\nSession ended early — partial record kept.'
          : 'Session ended early — partial record kept.';
        Store.addSession(session);
      }
    }
    Store.state.active = null;
    Store.save();
  },

  /* ---- ticking ---- */

  startTicking() {
    if (this.tickHandle) return;
    this.tickHandle = setInterval(() => {
      const s = this.state;
      if (!s || s.phase === 'overview') return;
      if (App.view.name !== 'gym') return;
      this.checkRestFinished();
      this.checkTimerFinished();
      App.refreshGymTimers();
    }, 1000);
  }
};

/* ================= Gym Mode screens ================= */

const GymScreens = {
  render() {
    const s = Gym.state;
    if (!s) {
      return `<div class="pad"><div class="empty">No active workout. Start one from Home.</div></div>`;
    }
    switch (s.phase) {
      case 'overview': return this.overview();
      case 'warmup': return this.header() + this.warmupScreen();
      case 'wrapup': return this.header() + this.wrapupScreen();
      case 'exercise': return this.header() + this.exercise();
      case 'setEntry': return this.header() + this.setEntry();
      case 'resting': return this.header() + this.rest();
      case 'exerciseSummary': return this.header() + this.exerciseSummary();
      case 'finished': return this.finished();
      default: return '';
    }
  },

  header() {
    const s = Gym.state;
    return `
      <div class="gym-header">
        <div class="row space">
          <strong>Exercise ${s.exerciseIndex + 1} of ${s.exercises.length}</strong>
          <span class="accent">${Math.round(Gym.progress() * 100)}% complete</span>
        </div>
        <div class="bar"><span style="width:${Gym.progress() * 100}%"></span></div>
        <div class="row gap small muted">
          <span id="gym-elapsed">⏱ ${fmtDuration(Gym.elapsedSeconds())}</span>
          <span id="gym-remaining">⌛ ~${Math.max(0, Math.round(Gym.remainingSeconds() / 60))} min left</span>
          <span>✓ ${Gym.completedSets()}/${Gym.plannedSets()} sets</span>
        </div>
      </div>`;
  },

  overview() {
    const s = Gym.state;
    const template = Store.template(s.templateID);
    const adjustment = Coach.sessionAdjustment();
    return `
      <div class="pad">
        <p class="eyebrow">${esc(s.title)}</p>
        <h1>${esc(s.subtitle)}</h1>

        <div class="tiles three">
          <div class="tile"><strong>~${Math.round(Gym.estimatedTotalSeconds() / 60)}</strong><span>Minutes</span></div>
          <div class="tile"><strong class="blue">${s.exercises.length}</strong><span>Exercises</span></div>
          <div class="tile"><strong class="blue">${Gym.plannedSets()}</strong><span>Sets</span></div>
        </div>

        ${this.budgetBlock(template)}

        ${this.owedBlock()}

        ${template ? `<div class="card"><h3>Today's focus</h3><p class="muted">${esc(template.focus)}</p></div>` : ''}

        <div class="card accent-card"><p><strong>${esc(Coach.motivationalIntro())}</strong></p></div>

        ${adjustment ? `<div class="card warn-card"><p>☾ ${esc(adjustment)}</p></div>` : ''}

        <div class="card">
          <h3>The plan</h3>
          <p class="muted small">Starting weights are suggestions — adjust any of them during the set.</p>
          ${s.exercises.map((e, i) => `
            <div class="plan-row">
              <span class="num">${i + 1}</span>
              <div class="grow">
                <strong>${esc(e.displayName)}</strong>
                <span class="muted small">${e.prescription.sets} × ${repRange(e.prescription)} reps · ${e.prescription.restSeconds}s rest</span>
              </div>
              <div class="right">
                <strong class="accent">${e.recommendedWeight > 0 ? fmtWeight(e.recommendedWeight) : 'Bodyweight'}</strong>
                ${e.conservative ? '<span class="muted tiny">conservative</span>' : ''}
              </div>
            </div>`).join('')}
        </div>

        ${template ? `<div class="card">
          <h3>Warm-up first</h3>
          <ul class="bullets">${template.warmup.map(w => `<li>${esc(w)}</li>`).join('')}</ul>
          <hr>
          <h3>Cardio at the end</h3>
          <p class="muted">${template.cardio.minutes} min — ${esc(template.cardio.guidance)}</p>
        </div>` : ''}

        <button class="btn primary" data-action="gym-begin">BEGIN WORKOUT</button>
        <p class="muted tiny center">The clock only starts when you press this.</p>
        <button class="btn ghost" data-action="gym-close">Not now</button>
      </div>`;
  },

  budgetBlock(template) {
    if (!template) return '';
    const s = Gym.state;
    const options = [
      { value: null, label: 'Full session', note: 'everything' },
      { value: 45, label: '45 min', note: 'main lifts + key accessories' },
      { value: 30, label: '30 min', note: 'main lifts only' }
    ];
    return `
      <div class="card">
        <h3>How long have you got?</h3>
        <p class="muted small">Pick before you start and the session is cut from the bottom up, so the
          exercises that actually matter still get done.</p>
        <div class="choice-row">
          ${options.map(o => `<button class="choice${s.budget === o.value ? ' on' : ''}"
            data-action="gym-budget" data-value="${o.value === null ? '' : o.value}">${o.label}</button>`).join('')}
        </div>
        <p class="muted tiny">${esc(options.find(o => o.value === s.budget).note)}</p>
        ${s.dropped && s.dropped.length
          ? `<p class="warn small">Left out today: ${esc(s.dropped.join(', '))}.</p>` : ''}
      </div>`;
  },

  owedBlock() {
    const s = Gym.state;
    const owed = s.exercises.filter(e => e.owed);
    if (!owed.length) return '';
    const cut = Store.cutShortFor(s.templateID);
    const why = cut && cut.reason === 'gymClosing' ? 'the gym closed early'
      : (cut && cut.reason === 'outOfTime' ? 'you ran out of time' : 'last session was cut short');
    return `
      <div class="card warn-card">
        <h3>Owed from last time</h3>
        <p>${esc(owed.map(e => e.displayName).join(', '))} — missed because ${esc(why)}.
          They are in today's session and will not be dropped if you pick a shorter version.</p>
      </div>`;
  },

  warmupScreen() {
    const s = Gym.state;
    const warmup = Gym.warmup();
    const items = Gym.warmupItems();
    const doneCount = items.filter(i => s.warmupDone.includes(i.key)).length;
    const timer = s.timer;

    return `
      <div class="pad">
        <p class="eyebrow accent">WARM-UP · ABOUT ${warmup.minutes} MINUTES</p>
        <h1>Before you lift</h1>
        <p class="muted">${warmup.short
          ? 'Short version, because you are tight on time. Never skip it completely — cold muscles are how people get hurt.'
          : 'Three parts: raise your temperature, open the joints you are about to load, then rehearse the first lift. This is the part most people skip and then wonder why a shoulder hurts.'}</p>

        <div class="bar"><span style="width:${items.length ? doneCount / items.length * 100 : 0}%"></span></div>
        <p class="muted tiny">${doneCount} of ${items.length} done</p>

        ${timer ? this.timerCard() : ''}

        ${warmup.parts.map((part, pi) => `
          <div class="card">
            <h3>${esc(part.title)}</h3>
            <p class="muted small">${esc(part.note)}</p>
            ${part.items.map((item, ii) => {
              const key = pi + '-' + ii;
              const done = s.warmupDone.includes(key);
              return `
                <div class="step-row${done ? ' done' : ''}">
                  <button class="step-check" data-action="warmup-toggle" data-value="${key}">${done ? '✓' : '○'}</button>
                  <div class="grow">
                    <strong>${esc(item.name)}</strong>
                    <span class="muted tiny">${item.reps ? esc(item.reps) + ' · ' : ''}${item.seconds ? Math.round(item.seconds / 60 * 10) / 10 + ' min' : ''}${item.where ? ' · ' + esc(item.where) : ''}</span>
                    <span class="muted small">${esc(item.detail)}</span>
                  </div>
                  ${item.seconds ? `<button class="mini-btn" data-action="start-timer" data-value="${item.seconds}"
                     data-label="${esc(item.name)}">▶ ${timerLabel(item.seconds)}</button>` : ''}
                </div>`;
            }).join('')}
          </div>`).join('')}

        <button class="btn primary" data-action="warmup-done">WARM-UP DONE — START LIFTING</button>
        <button class="link muted center" data-action="warmup-skip">Skip the warm-up today</button>
      </div>`;
  },

  kitCard(e) {
    const kit = kitFor(e.exerciseID);
    if (!kit) return '';
    return `
      <div class="card kit-card">
        <div class="row gap top">
          <span class="kit-icon">${kit.machine ? '🏋' : '🤸'}</span>
          <div class="grow">
            <span class="muted tiny">${kit.machine ? 'MACHINE' : 'NO MACHINE'}</span>
            <strong>${esc(kit.machine || kit.kit)}</strong>
            <span class="muted small">${kit.machine ? esc(kit.kit) + ' · ' : ''}${esc(kit.zone)}</span>
            ${kit.varies ? `<span class="warn tiny">${esc(kit.varies)}</span>` : ''}
          </div>
        </div>
      </div>`;
  },

  timerCard() {
    const left = Gym.timerRemaining();
    const t = Gym.state.timer;
    const done = left <= 0;
    return `
      <div class="card ${done ? 'accent-card' : ''}">
        <div class="row space">
          <div class="grow">
            <span class="muted tiny">${esc(t.label || 'Timer')}</span>
            <strong class="timer-inline" id="step-timer">${fmtDuration(left)}</strong>
            <span class="muted tiny" id="step-timer-state">${done ? 'done' : (Gym.timerPaused() ? 'paused' : 'running')}</span>
          </div>
          <button class="mini-btn" data-action="timer-toggle">${Gym.timerPaused() ? '▶' : '❚❚'}</button>
          <button class="mini-btn" data-action="timer-stop">✕</button>
        </div>
      </div>`;
  },

  wrapupScreen() {
    const s = Gym.state;
    const cooldown = Gym.cooldownItems();
    const early = s.endedEarly;
    const leftOver = s.missedOnEnd || [];

    return `
      <div class="pad">
        <p class="eyebrow accent">FINISHING UP</p>
        <h1>${early ? 'Session cut short' : 'Lifting done'}</h1>

        ${early ? `
          <div class="card warn-card">
            <p>${early === 'gymClosing'
              ? 'Gym closing. Not a failure — it happens. What you did is logged, and the exercises you missed are first in the queue next time.'
              : (early === 'injury'
                ? 'Stopped because something hurt. That is the right call. If it is still sore in a few days, get it looked at before you train that movement again.'
                : 'Ended early. What you did is logged and the rest carries over to next time.')}</p>
            ${leftOver.length ? `<p class="small"><strong>Carried over:</strong> ${esc(leftOver.map(id => Store.exerciseName(id)).join(', '))}</p>` : ''}
          </div>` : ''}

        ${s.timer ? this.timerCard() : ''}

        <div class="card">
          <h3>Cardio</h3>
          <p class="muted small">${esc(s.cardioGuidance)}</p>
          <label class="row space"><span><strong>I did cardio</strong></span>
            <input type="checkbox" id="wrap-cardio-on" ${s.cardio ? 'checked' : ''}></label>
          <div id="wrap-cardio-fields" class="${s.cardio ? '' : 'hidden'}">
            <select id="wrap-cardio-type">
              ${['Incline treadmill walk', 'Treadmill run', 'Cycling', 'Elliptical', 'Other']
                .map(m => `<option${s.cardio && s.cardio.modality === m ? ' selected' : ''}>${m}</option>`).join('')}
            </select>
            <div class="field-row">
              <label>Minutes<input type="number" inputmode="numeric" id="wrap-cardio-minutes" value="${s.cardioMinutes}"></label>
              <label>km<input type="number" inputmode="decimal" id="wrap-cardio-km"></label>
            </div>
            <div class="field-row">
              <label>km/h<input type="number" inputmode="decimal" id="wrap-cardio-speed"></label>
              <label>Incline %<input type="number" inputmode="decimal" id="wrap-cardio-incline"></label>
              <label>Avg HR<input type="number" inputmode="numeric" id="wrap-cardio-hr"></label>
            </div>
          </div>
        </div>

        <div class="card">
          <h3>Cooldown</h3>
          <p class="muted small">${early === 'gymClosing'
            ? 'No time here? Do these at home — they work just as well on the living room floor.'
            : 'Five minutes. The hip flexor stretch is the one that matters most for you.'}</p>
          ${cooldown.map(item => {
            const done = s.wrapDone.includes(item.key);
            return `
              <div class="step-row${done ? ' done' : ''}">
                <button class="step-check" data-action="wrap-toggle" data-value="${item.key}">${done ? '✓' : '○'}</button>
                <div class="grow">
                  <strong>${esc(item.name)}</strong>
                  <span class="muted small">${esc(item.detail)}</span>
                </div>
                <button class="mini-btn" data-action="start-timer" data-value="${item.seconds}"
                  data-label="${esc(item.name)}">▶ ${timerLabel(item.seconds)}</button>
              </div>`;
          }).join('')}
        </div>

        <div class="card">
          <h3>Massage chair</h3>
          <p class="muted small">Relax &amp; Recover zone. Ten minutes a programme.</p>
          <div class="choice-row scroll">
            <button class="choice${!s.massage ? ' on' : ''}" data-action="massage-pick" data-value="">Skip</button>
            ${MASSAGE_PROGRAMS.map(m => `<button class="choice${s.massage && s.massage.program === m.id ? ' on' : ''}"
              data-action="massage-pick" data-value="${m.id}">${esc(m.name)}</button>`).join('')}
          </div>
          ${s.massage ? `
            <p class="muted small">${esc((MASSAGE_PROGRAMS.find(m => m.id === s.massage.program) || {}).detail || '')}</p>
            <button class="btn ghost" data-action="start-timer" data-value="600" data-label="Massage chair">Start the 10-minute timer</button>
          ` : ''}
          <details><summary>Is it worth it?</summary><p class="muted small">${nl2br(MASSAGE_NOTE)}</p></details>
        </div>

        <button class="btn primary" data-action="wrap-done">SHOW MY SUMMARY</button>
      </div>`;
  },

  exercise() {
    const s = Gym.state;
    const e = Gym.current();
    const def = Store.exercise(e.exerciseID);
    const tech = Store.technique(e.exerciseID);
    const note = Gym.manualNote();

    return `
      <div class="pad">
        <h1>${esc(e.displayName)}</h1>
        <p class="accent strong">Set ${s.setIndex + 1} of ${e.prescription.sets}</p>
        ${e.owed ? '<span class="pill pill-warn">Owed from last session</span>' : ''}
        ${e.deferred ? '<span class="pill pill-blue">Came back to this one</span>' : ''}

        ${this.kitCard(e)}

        ${figureHTML(def)}

        <div class="card">${muscleMapHTML(def)}</div>

        <div class="card">
          <div class="row space">
            <h3>${e.manual ? 'Your weight' : 'Recommended weight'}</h3>
            ${e.manual ? '<button class="link blue" data-action="gym-reset-weight">Reset</button>' : ''}
          </div>
          ${def.increment > 0 ? `
            <div class="stepper">
              <button data-action="gym-weight" data-delta="${-def.increment}">−</button>
              <button class="stepper-value" data-action="gym-weight-type">
                <strong>${fmtNumber(e.workingWeight)}</strong><span>kg · tap to type</span>
              </button>
              <button data-action="gym-weight" data-delta="${def.increment}">+</button>
            </div>` : `<p class="accent strong">Bodyweight — no load to set</p>`}
          <p class="muted small">${esc(e.recommendationReason)}</p>
          ${note ? `<div class="inline-warn"><span class="tiny">YOU CHANGED THIS YOURSELF</span><p>${esc(note)}</p></div>` : ''}
        </div>

        <div class="tiles three">
          <div class="tile"><strong>${repRange(e.prescription)}</strong><span>Target reps</span></div>
          <div class="tile"><strong class="blue">${e.prescription.restSeconds}s</strong><span>Rest after</span></div>
          <div class="tile"><strong class="blue">${esc(e.prescription.rirTarget)}</strong><span>Reps in reserve</span></div>
        </div>

        ${tech ? `<div class="card accent-card"><p><strong>🔑 ${esc(tech.keyCue)}</strong></p></div>` : ''}

        ${tech ? `<details class="card">
          <summary>Grip, angles and form</summary>
          <div class="details-body">
            <h4>GRIP</h4><p>${esc(tech.grip)}</p>
            <h4>ANGLES</h4><ul class="bullets">${tech.angles.map(a => `<li>${esc(a)}</li>`).join('')}</ul>
            ${tech.footPosition ? `<h4>FEET</h4><p>${esc(tech.footPosition)}</p>` : ''}
            ${tech.machineSetup ? `<h4>MACHINE SET-UP</h4><p>${esc(tech.machineSetup)}</p>` : ''}
            <h4 class="danger">AVOID</h4>
            <ul class="bullets danger-bullets">${def.mistakes.slice(0, 3).map(m => `<li>${esc(m)}</li>`).join('')}</ul>
            <h4>BREATHING</h4><p>${esc(def.breathing)}</p>
          </div>
        </details>` : ''}

        <div class="card">
          <h3>Sets</h3>
          ${e.sets.map((set, i) => `
            <div class="row space set-row">
              <span>${set.done ? '✓' : '○'} Set ${i + 1}</span>
              <span>${set.done
                ? (set.weight > 0 ? fmtWeight(set.weight) + ' × ' + set.reps : set.reps + ' reps') +
                  (set.rir !== null && set.rir !== undefined ? ' <span class="pill pill-blue">RIR ' + set.rir + '</span>' : '')
                : '<span class="muted">pending</span>'}</span>
            </div>`).join('')}
        </div>

        <div class="card">
          <h3>Machine taken?</h3>
          <p class="muted small">Do not stand and wait. Either swap it for something that trains the same
            thing, or move on and come back — the order inside a session matters far less than finishing it.</p>
          <div class="row gap">
            <button class="btn ghost" data-action="gym-swap">Swap exercise</button>
            <button class="btn ghost" data-action="gym-later">Do this later</button>
          </div>
        </div>

        <button class="btn ghost" data-action="open-exercise" data-id="${esc(e.exerciseID)}">Full instructions</button>

        <button class="btn primary" data-action="gym-start-set">START SET ${s.setIndex + 1}</button>
        <button class="link muted center" data-action="gym-skip-set">Skip this set</button>
      </div>`;
  },

  setEntry() {
    const s = Gym.state;
    const e = Gym.current();
    const def = Store.exercise(e.exerciseID);
    const isHold = def.pattern === 'plank';
    const defaultRIR = parseInt(e.prescription.rirTarget, 10) || 2;

    return `
      <div class="pad">
        <h2>${esc(e.displayName)} — Set ${s.setIndex + 1} of ${e.prescription.sets}</h2>
        <p class="muted">Target ${repRange(e.prescription)} reps, ${esc(e.prescription.rirTarget)} in reserve</p>

        ${def.increment > 0 ? `
        <div class="card">
          <h3>Weight actually used</h3>
          <div class="stepper">
            <button data-action="entry-weight" data-delta="${-def.increment}">−</button>
            <div class="stepper-value"><strong id="entry-weight">${fmtNumber(e.workingWeight)}</strong><span>kg</span></div>
            <button data-action="entry-weight" data-delta="${def.increment}">+</button>
          </div>
        </div>` : ''}

        <div class="card">
          <h3>${isHold ? 'Seconds held' : 'Reps completed'}</h3>
          <div class="stepper">
            <button data-action="entry-reps" data-delta="${isHold ? -5 : -1}">−</button>
            <div class="stepper-value"><strong id="entry-reps">${e.prescription.repHigh}</strong><span>${isHold ? 'sec' : 'reps'}</span></div>
            <button data-action="entry-reps" data-delta="${isHold ? 5 : 1}">+</button>
          </div>
        </div>

        <div class="card">
          <h3>How many more could you have done?</h3>
          <p class="muted small">Reps in reserve — aim for 1 to 3 on working sets.</p>
          <div class="choice-row" id="rir-row">
            ${[0, 1, 2, 3, 4].map(v => `
              <button class="choice${v === defaultRIR ? ' on' : ''}" data-action="entry-rir" data-value="${v}">${v === 4 ? '4+' : v}</button>
            `).join('')}
          </div>
          <p class="muted tiny" id="rir-note">${esc(this.rirNote(defaultRIR))}</p>
        </div>

        <div class="card">
          <h3>Note (optional)</h3>
          <textarea id="entry-note" rows="2" placeholder="e.g. machine 3, felt the right side more"></textarea>
        </div>

        <button class="btn primary" data-action="entry-done">DONE — SET COMPLETE</button>
        <button class="btn ghost" data-action="gym-back-to-exercise">Back</button>
      </div>`;
  },

  rirNote(value) {
    switch (value) {
      case 0: return 'Nothing left — went to failure. Fine occasionally, not every set.';
      case 1: return 'One more rep possible. This is a hard, productive set.';
      case 2: return 'Two more possible. The sweet spot for most working sets.';
      case 3: return 'Three more possible. Good for technique work and new movements.';
      default: return 'Four or more left — treat this as a warm-up, or go heavier next set.';
    }
  },

  rest() {
    const s = Gym.state;
    const e = Gym.current();
    const remaining = Gym.restRemaining();
    const done = remaining <= 0;
    const fraction = s.restTotal ? 1 - remaining / s.restTotal : 0;
    const radius = 92;
    const circumference = 2 * Math.PI * radius;

    return `
      <div class="pad center-stack">
        <p class="eyebrow ${done ? 'accent' : 'muted'}">${done ? 'READY FOR SET ' + (s.setIndex + 1) + '?' : 'REST'}</p>
        <div class="timer">
          <svg viewBox="0 0 200 200">
            <circle cx="100" cy="100" r="${radius}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="13"/>
            <circle id="rest-ring" cx="100" cy="100" r="${radius}" fill="none"
                    stroke="${done ? ACCENT : ACCENT2}" stroke-width="13" stroke-linecap="round"
                    transform="rotate(-90 100 100)"
                    stroke-dasharray="${circumference}"
                    stroke-dashoffset="${circumference * (1 - fraction)}"/>
          </svg>
          <div class="timer-text">
            <strong id="rest-remaining">${fmtDuration(remaining)}</strong>
            <span id="rest-state">${Gym.restPausedNow() ? 'paused' : (done ? 'go' : 'remaining')}</span>
          </div>
        </div>

        <p class="center"><strong>Next: Set ${s.setIndex + 1} of ${e.prescription.sets}</strong><br>
          <span class="muted">${fmtWeight(e.workingWeight)} · ${repRange(e.prescription)} reps</span></p>

        <div class="row gap">
          <button class="btn ghost" data-action="rest-add">+15s</button>
          <button class="btn ghost" data-action="rest-toggle">${Gym.restPausedNow() ? 'Resume' : 'Pause'}</button>
        </div>
        <button class="btn primary" data-action="rest-skip">${done ? 'START NEXT SET' : 'SKIP REST'}</button>
      </div>`;
  },

  exerciseSummary() {
    const s = Gym.state;
    const e = Gym.current();
    const log = { exerciseID: e.exerciseID, displayName: e.displayName, sets: e.sets.filter(x => x.done) };
    const prev = Store.lastPerformance(e.exerciseID, s.sessionID);
    const verdict = Progression.verdict(log, e.prescription, prev ? prev.log : null);
    const isLast = s.exerciseIndex >= s.exercises.length - 1;

    return `
      <div class="pad">
        <p class="eyebrow accent">EXERCISE COMPLETE</p>
        <h1>${esc(e.displayName)}</h1>

        <div class="card">
          <h3>What you did</h3>
          ${log.sets.map((set, i) => `
            <div class="row space">
              <span class="muted">Set ${i + 1}</span>
              <span><strong>${set.weight > 0 ? fmtWeight(set.weight) + ' × ' + set.reps : set.reps + ' reps'}</strong>
              ${set.rir !== null && set.rir !== undefined ? '<span class="pill pill-blue">RIR ' + set.rir + '</span>' : ''}</span>
            </div>`).join('')}
          ${prev ? `<hr><div class="row space"><span class="muted tiny">Last time</span>
            <span class="muted small">${esc(Store.summaryLine(prev.log))}</span></div>` : ''}
        </div>

        <div class="card">
          <h3>${verdict.up ? '↑' : (verdict.down ? '↓' : '=')} ${esc(verdict.headline)}</h3>
          <p class="muted">${esc(verdict.detail)}</p>
        </div>

        <div class="card">
          <h3>How did it feel?</h3>
          <p class="muted small">This changes what gets recommended next time.</p>
          <div class="stack" id="feeling-row">
            ${FEELINGS.map(f => `
              <button class="choice wide${f.id === 'pain' ? ' pain' : ''}" data-action="pick-feeling" data-value="${f.id}">${esc(f.label)}</button>
            `).join('')}
          </div>
          <p class="warn small hidden" id="pain-note">Sharp or unusual pain is different from muscular effort. This exercise will stop being recommended and an alternative will be suggested. If it keeps hurting, get it looked at properly.</p>
        </div>

        <div class="card">
          <h3>Note (optional)</h3>
          <textarea id="exercise-note" rows="2" placeholder="Anything worth remembering"></textarea>
        </div>

        <button class="btn primary" id="complete-exercise" data-action="complete-exercise" disabled>
          ${isLast ? 'COMPLETE EXERCISE — FINISH' : 'COMPLETE EXERCISE — NEXT'}
        </button>
        <p class="muted tiny center" id="pick-hint">Pick how it felt to continue.</p>
      </div>`;
  },

  finished() {
    const s = Gym.state;
    const session = Gym.buildSessionRecord();
    const calories = session ? Progression.estimatedCalories(session, Store.profile.currentWeightKg) : 0;
    const previous = Store.completedSessions().find(x => x.templateID === s.templateID && x.id !== s.sessionID);
    const volume = Gym.totalVolume();
    let change = null;
    if (previous) {
      const prevVolume = Store.sessionVolume(previous);
      if (prevVolume > 0) change = (volume - prevVolume) / prevVolume * 100;
    }

    return `
      <div class="pad">
        <p class="big-check">✓</p>
        <h1>Workout complete</h1>
        <p class="muted">${esc(s.title)} · ${fmtLongDate(s.startedAt || new Date())}</p>

        <div class="tiles two">
          <div class="tile"><strong>${fmtDuration(Gym.elapsedSeconds())}</strong><span>Duration</span></div>
          <div class="tile"><strong class="blue">${s.exercises.filter(e => e.completed).length}/${s.exercises.length}</strong><span>Exercises</span></div>
          <div class="tile"><strong>${Gym.completedSets()}</strong><span>Sets completed</span></div>
          <div class="tile"><strong class="blue">${Gym.totalReps()}</strong><span>Total reps</span></div>
          <div class="tile"><strong>${Math.round(volume)} kg</strong><span>Total weight lifted</span></div>
          <div class="tile"><strong class="warn">${calories}</strong><span>Est. calories</span></div>
        </div>

        ${s.records && s.records.length ? `<div class="card">
          <h3>Personal records</h3>
          ${s.records.map(r => `<p><strong>🏆 ${esc(r)}</strong></p>`).join('')}
        </div>` : ''}

        ${previous ? `<div class="card">
          <h3>Compared with last ${esc(s.title)}</h3>
          <p class="muted small">${fmtLongDate(previous.date)}</p>
          <div class="tiles two">
            <div class="tile"><strong class="muted">${Math.round(Store.sessionVolume(previous))} kg</strong><span>Last time</span></div>
            <div class="tile"><strong class="${change >= 0 ? 'accent' : 'warn'}">${change === null ? '—' : (change >= 0 ? '+' : '') + Math.round(change) + '%'}</strong><span>Change</span></div>
          </div>
          <p class="muted small">${change === null ? '' : (change >= 2
            ? 'More total work than last time. That is progressive overload doing its job.'
            : (change <= -2
              ? 'Less total work than last time. One session means little — check sleep, food and rest between sets.'
              : 'Almost the same workload as last time.'))}</p>
        </div>` : ''}

        <div class="card">
          <h3>Exercise by exercise</h3>
          ${s.exercises.filter(e => e.sets.some(x => x.done)).map(e => `
            <div class="row space top">
              <div class="grow">
                <strong>${esc(e.displayName)}</strong>
                <span class="muted small">${e.sets.filter(x => x.done).map(x =>
                  x.weight > 0 ? fmtNumber(x.weight) + '×' + x.reps : 'BW×' + x.reps).join(', ')}</span>
              </div>
              ${e.feeling ? `<span class="pill ${e.feeling === 'pain' ? 'pill-warn' : 'pill-blue'}">${esc((FEELINGS.find(f => f.id === e.feeling) || {}).label || '')}</span>` : ''}
            </div>`).join('')}
        </div>

        <div class="card">
          <h3>Session</h3>
          <div class="row space"><span class="muted">Warm-up</span>
            <span>${s.warmupSkipped ? '<span class="warn">skipped</span>' : s.warmupDone.length + ' items done'}</span></div>
          <div class="row space"><span class="muted">Cardio</span>
            <span>${s.cardio ? esc(s.cardio.modality) + ' · ' + s.cardio.minutes + ' min' : '—'}</span></div>
          <div class="row space"><span class="muted">Cooldown</span>
            <span>${s.wrapDone.filter(k => k.indexOf('cd-') === 0).length} stretches</span></div>
          <div class="row space"><span class="muted">Massage chair</span>
            <span>${s.massage ? esc((MASSAGE_PROGRAMS.find(m => m.id === s.massage.program) || {}).name || 'Yes') + ' · 10 min' : '—'}</span></div>
          ${s.budget ? `<div class="row space"><span class="muted">Planned length</span><span>${s.budget} min version</span></div>` : ''}
        </div>

        <div class="card">
          <h3>How was the session overall?</h3>
          <div class="choice-row" id="rating-row">
            ${[[1, 'Easy'], [2, 'Moderate'], [3, 'Difficult']].map(([v, label]) =>
              `<button class="choice${v === s.rating ? ' on' : ''}" data-action="pick-rating" data-value="${v}">${label}</button>`).join('')}
          </div>
        </div>

        <div class="card">
          <h3>Notes (optional)</h3>
          <textarea id="session-note" rows="2" placeholder="Anything about today"></textarea>
        </div>

        <button class="btn primary" data-action="finish-workout">END SESSION — I'VE LEFT THE GYM</button>
        <p class="muted tiny center">Saves everything and closes the session. Total gym time is counted
          from when you pressed BEGIN to now.</p>
      </div>`;
  },

  swapSheet() {
    const e = Gym.current();
    const def = Store.exercise(e.exerciseID);
    let suggested = [];
    (def.alternatives || []).forEach(name => {
      const match = DATA.exercises.find(x =>
        x.id !== def.id && (x.name.toLowerCase() === name.toLowerCase() ||
        x.name.toLowerCase().includes(name.toLowerCase()) ||
        name.toLowerCase().includes(x.name.toLowerCase())));
      if (match && !suggested.find(s => s.id === match.id)) suggested.push(match);
    });
    if (!suggested.length) {
      suggested = DATA.exercises.filter(x => x.id !== def.id &&
        x.primary.some(m => def.primary.includes(m)));
    }
    const row = x => `
      <button class="list-row" data-action="do-swap" data-id="${esc(x.id)}">
        <div class="grow"><strong>${esc(x.name)}</strong>
          <span class="muted tiny">${x.equipment.map(q => EQUIPMENT_LABEL[q]).join(', ')}</span></div>
        <span class="accent">→</span>
      </button>`;
    return `
      <div class="sheet-body">
        <p class="muted">Swapping out ${esc(e.displayName)}. Sets, reps and rest stay the same.</p>
        <div class="card"><h3>Same job, different equipment</h3>${suggested.map(row).join('')}</div>
        <div class="card">
          <h3>Anything else</h3>
          <input type="search" id="swap-search" placeholder="Search exercises">
          <div id="swap-results"></div>
        </div>
      </div>`;
  }
};
