/* Pelvic floor training.

   Why it is in a gym app: the pelvic floor is part of the core, it is trainable
   like any other muscle, and almost nobody trains it. Stronger, better-controlled
   pelvic floor muscles improve bladder control — the evidence is good for urgency
   and leakage, and reasonable for waking at night when urgency is what wakes you.

   It is not instant. Expect 8–12 weeks of near-daily work before you judge it,
   the same as any other muscle. */

const PELVIC_PROTOCOL = {
  sessionsPerDay: 3,
  defaultHold: 5,          // seconds, builds to 10
  maxHold: 10,
  slowReps: 10,
  quickReps: 10,
  betweenBlocks: 30        // seconds between the two blocks
};

const PELVIC_FIND = [
  'The muscles you want are the ones you would use to stop yourself passing wind, and to lift the base of the bladder upwards and inwards.',
  'Another way to find them: imagine stopping the flow mid-stream. Use that only once to locate the feeling — do not practise it on the toilet, because repeatedly interrupting the flow can interfere with emptying properly.',
  'You should feel a lift and a squeeze at the base of the pelvis. From the outside, almost nothing should move.',
  'Sitting, standing or lying all work. Lying down is easiest at the start because gravity is not working against you.'
];

const PELVIC_MISTAKES = [
  'Holding your breath. Breathe normally the whole time — count out loud if that helps.',
  'Squeezing the glutes, thighs or stomach instead. If your backside lifts off the chair, those are doing the work.',
  'Pushing down rather than lifting up. It is a lift inwards, never a bear-down.',
  'Going too hard too early. A weak muscle that is fatigued cannot contract properly, and sloppy reps teach nothing.',
  'Doing them only when you remember. Three short sessions a day beats one long one, and consistency is the whole game.'
];

const PELVIC_URGE = [
  'When the urge hits, stop moving. Rushing to the toilet makes the urge stronger, not weaker.',
  'Stand or sit still and do five or six quick, strong squeezes in a row.',
  'Breathe out slowly and let the urge peak and fall — it comes in waves and it does pass.',
  'Then walk to the toilet at a normal pace. You are teaching the bladder that a signal is not an order.'
];

/* Things that often matter more for night waking than the exercises do. */
const NIGHT_HABITS = [
  { title: 'Move your fluids earlier, do not cut them',
    detail: 'Drink normally through the day — your 3 litre target stands. Taper over the last two to three hours before bed rather than drinking less overall. Dehydrating yourself concentrates the urine and irritates the bladder, which makes it worse.' },
  { title: 'No caffeine or alcohol in the evening',
    detail: 'Both are diuretics and both irritate the bladder directly. Caffeine has a half-life of around five hours, so an afternoon coffee is still working at midnight.' },
  { title: 'Empty properly before bed',
    detail: 'Go, wait twenty to thirty seconds, then go again. A bladder that is not fully emptied fills to the trigger point sooner.' },
  { title: 'Put your legs up for 20–30 minutes in the early evening',
    detail: 'If fluid pools in your legs during a day of sitting, it returns to the circulation once you lie down and your kidneys clear it overnight. Elevating the legs before bed moves that earlier. This is one of the most common reasons for waking at night, and it has nothing to do with the bladder.' },
  { title: 'Watch the evening salt',
    detail: 'A salty late dinner means more fluid held and more to clear overnight.' },
  { title: 'Keep training',
    detail: 'Regular exercise and a short evening walk both help. You already have this one covered.' }
];

const PELVIC_CAVEAT = 'Pelvic floor training is worth doing and the downside is zero, but be realistic: it helps most when urgency is what wakes you. If you are still waking regularly after eight to twelve weeks of doing this properly and fixing the evening habits, go back to your doctor and ask specifically about sleep — broken sleep from something like sleep apnoea makes people notice a full bladder they would otherwise sleep through, and the usual blood and urine tests do not look for it.';

/* ---------------- Guided trainer ----------------
   Two blocks: slow holds for endurance, then quick flicks for the fast
   response you need when an urge hits. About two and a half minutes. */

const PelvicTrainer = {
  state: null,
  handle: null,

  start(hold) {
    const seconds = Math.max(3, Math.min(PELVIC_PROTOCOL.maxHold, hold || PELVIC_PROTOCOL.defaultHold));
    this.state = {
      block: 'slow', phase: 'squeeze', rep: 1, hold: seconds,
      endsAt: Date.now() + seconds * 1000, pausedRemaining: null, done: false
    };
    Beeper.unlock();
    haptic(18);
    this.run();
  },

  run() {
    if (this.handle) return;
    this.handle = setInterval(() => {
      const s = this.state;
      if (!s || s.done || s.pausedRemaining !== null) return;
      if (this.remaining() <= 0) this.advance();
      if (App.view.name === 'pelvic') App.refreshPelvic();
    }, 200);
  },

  stop() {
    if (this.handle) clearInterval(this.handle);
    this.handle = null;
  },

  remaining() {
    const s = this.state;
    if (!s) return 0;
    if (s.pausedRemaining !== null && s.pausedRemaining !== undefined) return s.pausedRemaining;
    return Math.max(0, (s.endsAt - Date.now()) / 1000);
  },

  phaseLength() {
    const s = this.state;
    if (!s) return 1;
    if (s.block === 'gap') return PELVIC_PROTOCOL.betweenBlocks;
    if (s.block === 'quick') return 1;
    return s.hold;
  },

  /* 0 at the start of a phase, 1 at its end. */
  progress() {
    const total = this.phaseLength();
    return total ? Math.min(1, Math.max(0, 1 - this.remaining() / total)) : 0;
  },

  setPhase(block, phase, seconds, rep) {
    const s = this.state;
    s.block = block;
    s.phase = phase;
    if (rep !== undefined) s.rep = rep;
    s.endsAt = Date.now() + seconds * 1000;
    haptic(phase === 'squeeze' ? [30] : [12]);
    if (block !== 'gap') Beeper.beep(1);
  },

  advance() {
    const s = this.state;
    if (s.block === 'slow') {
      if (s.phase === 'squeeze') { this.setPhase('slow', 'relax', s.hold); return; }
      if (s.rep < PELVIC_PROTOCOL.slowReps) { this.setPhase('slow', 'squeeze', s.hold, s.rep + 1); return; }
      this.setPhase('gap', 'relax', PELVIC_PROTOCOL.betweenBlocks);
      return;
    }
    if (s.block === 'gap') { this.setPhase('quick', 'squeeze', 1, 1); return; }
    if (s.phase === 'squeeze') { this.setPhase('quick', 'relax', 1); return; }
    if (s.rep < PELVIC_PROTOCOL.quickReps) { this.setPhase('quick', 'squeeze', 1, s.rep + 1); return; }
    this.finish();
  },

  togglePause() {
    const s = this.state;
    if (!s) return;
    if (s.pausedRemaining !== null && s.pausedRemaining !== undefined) {
      s.endsAt = Date.now() + s.pausedRemaining * 1000;
      s.pausedRemaining = null;
    } else {
      s.pausedRemaining = this.remaining();
    }
    App.render();
  },

  get paused() {
    return !!(this.state && this.state.pausedRemaining !== null && this.state.pausedRemaining !== undefined);
  },

  finish() {
    this.state.done = true;
    this.stop();
    Store.recordPelvicSession();
    Beeper.beep(2);
    haptic([40, 80, 40]);
    App.render();
  },

  abandon() {
    this.stop();
    this.state = null;
  },

  /* "Easy" nudges the hold up next time, "hard" eases it back. */
  rateAndClose(verdict) {
    const profile = Store.profile;
    const current = profile.pelvicHold || PELVIC_PROTOCOL.defaultHold;
    if (verdict === 'easy' && current < PELVIC_PROTOCOL.maxHold) profile.pelvicHold = current + 1;
    if (verdict === 'hard' && current > 3) profile.pelvicHold = current - 1;
    Store.save();
    this.abandon();
  },

  label() {
    const s = this.state;
    if (!s) return '';
    if (s.block === 'gap') return 'Rest';
    return s.phase === 'squeeze' ? 'Squeeze and lift' : 'Let go completely';
  },

  subLabel() {
    const s = this.state;
    if (!s) return '';
    if (s.block === 'gap') return 'Shake the legs out. Quick flicks next.';
    if (s.block === 'slow') {
      return s.phase === 'squeeze'
        ? 'Hold ' + s.hold + ' seconds · keep breathing'
        : 'Full release is part of the rep';
    }
    return s.phase === 'squeeze' ? 'Sharp squeeze' : 'Let go';
  },

  counter() {
    const s = this.state;
    if (!s) return '';
    if (s.block === 'gap') return 'Between blocks';
    if (s.block === 'slow') return 'Slow hold ' + s.rep + ' of ' + PELVIC_PROTOCOL.slowReps;
    return 'Quick flick ' + s.rep + ' of ' + PELVIC_PROTOCOL.quickReps;
  }
};
