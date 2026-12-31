const fs = require('fs');
const { JSDOM } = require('jsdom');

const dom = new JSDOM('<!DOCTYPE html><body><div id="app"></div></body>', {
  url: 'https://example.org/', pretendToBeVisual: true, runScripts: 'outside-only'
});
const { window } = dom;
global.window = window;
global.document = window.document;
global.navigator = window.navigator;
global.localStorage = window.localStorage;
global.indexedDB = undefined;
global.FileReader = window.FileReader;
global.Blob = window.Blob;
global.confirm = () => true;
global.prompt = () => '42';
global.requestAnimationFrame = cb => setTimeout(() => cb(Date.now()), 16);
global.cancelAnimationFrame = id => clearTimeout(id);
global.setInterval = window.setInterval.bind(window);

// jsdom has no WebCrypto; the real browser does.
try {
  Object.defineProperty(window, 'crypto',
    { value: require('crypto').webcrypto, configurable: true, writable: true });
} catch (e) { console.log('  (no WebCrypto in this test runtime)'); }
global.btoa = s => Buffer.from(s, 'binary').toString('base64');
global.atob = s => Buffer.from(s, 'base64').toString('binary');
window.btoa = global.btoa; window.atob = global.atob;
global.TextEncoder = require('util').TextEncoder;
global.TextDecoder = require('util').TextDecoder;

const files = ['js/data.js','js/basicfit.js','js/pelvic.js','js/util.js','js/lock.js','js/store.js',
               'js/art.js','js/gym.js','js/ui.js','js/screens.js'];
const src = files.map(f => fs.readFileSync(f,'utf8')).join('\n');
const run = new Function('window','document','navigator','localStorage','requestAnimationFrame',
  'cancelAnimationFrame','prompt','confirm','FileReader','Blob','btoa','atob','TextEncoder','TextDecoder',
  src + '\n; return {App, Store, Gym, Coach, Progression, DATA, GymScreens, Figures, Vault, BASIC_FIT_KIT, kitLine, warmupFor, PelvicTrainer, PELVIC_PROTOCOL, ladderFor, snapToLadder, stepLadder, loadHint, PIN_STACK};');
const api = run(window, window.document, window.navigator, window.localStorage,
  global.requestAnimationFrame, global.cancelAnimationFrame, global.prompt, global.confirm,
  window.FileReader, window.Blob, global.btoa, global.atob, global.TextEncoder, global.TextDecoder);

const { App, Store, Gym, Coach, Progression, DATA, Vault } = api;
let failures = 0;
const check = (label, fn) => {
  try { fn(); console.log('  ok   ' + label); }
  catch (e) { failures++; console.log('  FAIL ' + label + ' → ' + e.message); }
};

console.log('— boot —');
check('App.init', () => App.init());
check('seeded history', () => { if (Store.sessions().length !== 3) throw new Error('got ' + Store.sessions().length); });

console.log('— onboarding —');
check('onboarding screen renders', () => {
  App.view = { name:'onboarding', params:{} }; App.render();
  if (!document.getElementById('o-weight')) throw new Error('fields missing');
});
check('finish onboarding', () => {
  App.finishOnboarding();
  if (!Store.profile.onboardingComplete) throw new Error('not complete');
  if (Store.profile.proteinGoalG !== 140) throw new Error('protein ' + Store.profile.proteinGoalG);
});

console.log('— screens —');
['home','workout','progress','activity','nutrition','profile','library','history','schedule'].forEach(name => {
  check(name, () => {
    App.view = { name, params:{} }; App.render();
    if (document.getElementById('app').innerHTML.length < 200) throw new Error('empty');
  });
});
check('template detail', () => { App.view={name:'template',params:{id:'lower'}}; App.render(); });
check('exercise detail (all 35)', () => {
  DATA.exercises.forEach(e => { App.view={name:'exercise',params:{id:e.id}}; App.render(); });
});
check('mobility detail', () => { App.view={name:'mobility',params:{id:'hip_flexors'}}; App.render(); });
check('session detail', () => {
  const id = Store.sessions()[0].id;
  App.view={name:'session',params:{id}}; App.render();
});

console.log('— gym mode full run —');
check('build session', () => {
  Gym.build(Store.template('lower'));
  if (Gym.state.exercises.length !== 7) throw new Error('exercises ' + Gym.state.exercises.length);
});
check('overview renders', () => { App.view={name:'gym',params:{}}; App.render(); });
check('recommendations present', () => {
  const noRec = Gym.state.exercises.filter(e => e.recommendedWeight === undefined);
  if (noRec.length) throw new Error('missing recs');
  const legPress = Gym.state.exercises.find(e => e.exerciseID === 'leg_press');
  if (!legPress.recommendationReason.includes('old records')) throw new Error('bad reason: ' + legPress.recommendationReason);
});
check('begin goes to the warm-up and starts the clock', () => {
  Gym.begin();
  if (!Gym.state.startedAt) throw new Error('no start time');
  if (Gym.state.phase !== 'warmup') throw new Error('phase ' + Gym.state.phase);
});
check('logging a set takes two steps, not three', () => {
  const probe = JSON.parse(JSON.stringify(Gym.state));
  Gym.finishWarmup(true);
  if (Gym.state.phase !== 'exercise') throw new Error('phase ' + Gym.state.phase);
  const e = Gym.current();
  Gym.completeSet(e.workingWeight, 10, 2, '');
  if (Gym.state.phase !== 'resting') throw new Error('a set should go straight to rest, got ' + Gym.state.phase);
  Gym.endRest();
  if (Gym.state.phase !== 'exercise') throw new Error('rest should return to the exercise');
  Gym.state = probe;
});
check('warm-up has raise, mobilise and rehearse', () => {
  const parts = Gym.warmup().parts.map(p => p.title);
  if (parts.join() !== 'Raise,Mobilise,Rehearse') throw new Error(parts.join());
  if (!Gym.warmupItems().length) throw new Error('no items');
  App.render();
});
check('warm-up item ticks off', () => {
  const key = Gym.warmupItems()[0].key;
  Gym.toggleWarmupItem(key);
  if (!Gym.state.warmupDone.includes(key)) throw new Error('not recorded');
});
check('step timer runs', () => {
  Gym.startTimer('step', 60, 'Easy bike');
  if (Gym.timerRemaining() <= 0) throw new Error('no time');
  Gym.toggleTimer();
  if (!Gym.timerPaused()) throw new Error('not paused');
  Gym.toggleTimer(); Gym.stopTimer();
  if (Gym.state.timer) throw new Error('not cleared');
});
check('warm-up finishes into lifting', () => {
  Gym.finishWarmup(false);
  if (Gym.state.phase !== 'exercise') throw new Error('phase ' + Gym.state.phase);
});
check('machine named for every exercise', () => {
  const missing = DATA.exercises.filter(e => !api.BASIC_FIT_KIT[e.id]);
  if (missing.length) throw new Error('no kit for ' + missing.map(m => m.id).join(', '));
  const line = api.kitLine('rdl_db');
  if (!line.startsWith('No machine')) throw new Error('dumbbell RDL should need no machine: ' + line);
  if (!api.kitLine('leg_press').startsWith('Leg Press machine')) throw new Error('leg press machine name');
});
check('machine busy: do this later', () => {
  const first = Gym.current().exerciseID;
  Gym.doLater();
  if (Gym.current().exerciseID === first) throw new Error('did not move on');
  if (Gym.state.exercises[Gym.state.exercises.length - 1].exerciseID !== first) throw new Error('not requeued');
});
check('weight steps one notch of the real equipment', () => {
  const before = Gym.current().workingWeight;
  Gym.adjustWeight(1);
  const after = Gym.current().workingWeight;
  if (after === before) throw new Error('did not move');
  const ladder = api.ladderFor(Gym.current().exerciseID);
  if (ladder && !ladder.includes(after)) throw new Error(after + ' is not on the equipment: ' + ladder.slice(0, 6));
  Gym.resetWeight();
  if (Gym.current().manual) throw new Error('reset failed');
});
check('pin-loaded stack matches the machine in the photo', () => {
  const stack = api.ladderFor('machine_chest_press');
  [4.5, 11, 18, 25, 32, 39, 45, 52, 59, 66, 134].forEach(v => {
    if (!stack.includes(v)) throw new Error(v + ' kg missing from the stack');
  });
  if (api.snapToLadder(20, stack) !== 18) throw new Error('20 kg should snap to 18');
  if (api.stepLadder(39, stack, 1) !== 45) throw new Error('39 should step to 45');
  if (api.stepLadder(39, stack, -1) !== 32) throw new Error('39 should step down to 32');
  const hint = api.loadHint('machine_chest_press', 39);
  if (hint !== 'pin 6 · 85 lb') throw new Error('hint reads ' + hint);
});
check('dumbbells and barbells use their own numbers', () => {
  if (api.stepLadder(6, api.ladderFor('biceps_curl_db'), 1) !== 7) throw new Error('dumbbell step');
  if (api.ladderFor('biceps_curl_db').includes(39)) throw new Error('dumbbells should not use stack numbers');
  if (api.loadHint('biceps_curl_db', 6) !== 'each hand') throw new Error('dumbbell hint');
});
check('recommendations land on real equipment', () => {
  Store.template('upper').prescriptions.forEach(p => {
    const ladder = api.ladderFor(p.exerciseID);
    if (!ladder) return;
    const rec = Progression.recommend(p);
    if (rec.weight > 0 && !ladder.includes(rec.weight)) {
      throw new Error(p.exerciseID + ' recommended ' + rec.weight + ', not on the equipment');
    }
  });
});
check('warm-up names the machine and the real warm-up weight', () => {
  const rehearse = Gym.warmupItems().filter(i => i.part === 'Rehearse');
  if (!rehearse.length) throw new Error('no rehearse items');
  rehearse.forEach(item => {
    if (!item.weight && item.weight !== 0) throw new Error('no weight computed');
    if (!item.machine) throw new Error('no machine named for ' + item.name);
    const ladder = api.ladderFor(Gym.state.exercises[0].exerciseID);
    if (ladder && !ladder.includes(item.weight)) throw new Error('warm-up weight off the equipment');
  });
  const cardio = Gym.warmupItems().find(i => i.part === 'Raise');
  if (!cardio.machine) throw new Error('the cardio warm-up should say which machine');
});
check('info is behind a button, not on the screen', () => {
  App.view = { name: 'gym', params: {} };
  Gym.state.phase = 'exercise';
  App.render();
  const html = document.getElementById('app').innerHTML;
  if (!html.includes('exercise-info')) throw new Error('no info button');
  const def = Store.exercise(Gym.current().exerciseID);
  if (html.includes(def.why)) throw new Error('the long rationale is still on the main screen');
  if (def.mistakes.some(m => html.includes(m))) throw new Error('mistakes are still on the main screen');
});
check('swap exercise', () => {
  const sheet = api.GymScreens.swapSheet();
  if (!sheet.includes('do-swap')) throw new Error('no swap options');
});
check('full workout: every set of every exercise', () => {
  let guard = 0;
  while (Gym.state.phase !== 'wrapup' && guard++ < 300) {
    const phase = Gym.state.phase;
    if (phase === 'exercise') {
      const e = Gym.current();
      Gym.completeSet(e.workingWeight, e.prescription.repHigh, 2, '');
    } else if (phase === 'resting') {
      if (Gym.state.endOfExercise) Gym.completeExercise('comfortable', '');
      else Gym.endRest();
    } else if (phase === 'warmup') {
      Gym.finishWarmup(true);
    } else throw new Error('unexpected phase ' + phase);
    App.render();
  }
  if (Gym.state.phase !== 'wrapup') throw new Error('never reached wrap-up, guard=' + guard);
});
check('wrap-up: cooldown, massage, summary', () => {
  App.render();
  const cooldown = Gym.cooldownItems();
  if (!cooldown.length) throw new Error('no cooldown');
  Gym.toggleWrapItem(cooldown[0].key);
  Gym.setMassage('wellness', 10);
  if (!Gym.state.massage) throw new Error('massage not set');
  Gym.state.cardio = { modality: 'Incline treadmill walk', minutes: 15 };
  Gym.toSummary();
  if (Gym.state.phase !== 'finished') throw new Error('phase ' + Gym.state.phase);
  App.render();
});
check('summary counts', () => {
  if (Gym.completedSets() !== Gym.plannedSets()) throw new Error(Gym.completedSets() + '/' + Gym.plannedSets());
  if (Gym.totalReps() <= 0) throw new Error('no reps');
});
check('finish saves session with extras', () => {
  const before = Store.completedSessions().length;
  Gym.finish();
  if (Store.completedSessions().length !== before + 1) throw new Error('not saved');
  if (Store.state.active !== null) throw new Error('active not cleared');
  const saved = Store.completedSessions()[0];
  if (!saved.massage) throw new Error('massage not saved');
  if (!saved.cardio) throw new Error('cardio not saved');
  if (Store.missedFor('lower').length) throw new Error('nothing should be owed');
});

console.log('— short sessions and cut-short recovery —');
check('30-minute version keeps only the main lifts', () => {
  Gym.build(Store.template('upper'), { budget: 30 });
  const ids = Gym.state.exercises.map(e => e.exerciseID);
  if (ids.includes('biceps_curl_db')) throw new Error('accessory survived: ' + ids.join(','));
  if (!ids.includes('machine_chest_press')) throw new Error('dropped a main lift');
  if (!Gym.state.dropped.length) throw new Error('nothing reported as dropped');
});
check('45-minute version keeps the key accessories', () => {
  Gym.build(Store.template('upper'), { budget: 45 });
  const ids = Gym.state.exercises.map(e => e.exerciseID);
  if (!ids.includes('lateral_raise_db')) throw new Error('lost the lateral raise');
  if (ids.includes('triceps_pushdown')) throw new Error('kept an accessory it should drop');
});
check('gym closing early: what is left is recorded', () => {
  Gym.build(Store.template('upper'));
  Gym.begin();
  Gym.finishWarmup(true);
  Gym.completeSet(20, 10, 2, '');
  Gym.endRest();
  Gym.endEarly('gymClosing');
  if (Gym.state.phase !== 'wrapup') throw new Error('phase ' + Gym.state.phase);
  if (!Gym.state.missedOnEnd.length) throw new Error('nothing recorded as missed');
  Gym.toSummary();
  Gym.finish();
  const owed = Store.missedFor('upper');
  if (!owed.length) throw new Error('nothing owed afterwards');
  if (Store.cutShortFor('upper').reason !== 'gymClosing') throw new Error('reason lost');
});
check('owed exercises come back and survive a short session', () => {
  Gym.build(Store.template('upper'), { budget: 45 });
  const owed = Gym.state.exercises.filter(e => e.owed);
  if (!owed.length) throw new Error('owed work not carried into the next session');
  Store.state.active = null;
});
check('coach mentions the cut-short session', () => {
  Store.recordCutShort('upper', 'gymClosing', ['triceps_pushdown', 'biceps_curl_db']);
  const insight = Coach.insights().find(i => i.id === 'owed_upper');
  if (!insight) throw new Error('no insight');
  if (!insight.message.includes('gym closed early')) throw new Error('wrong reason: ' + insight.message);
  Store.clearMissed('upper');
});
check('progression reacts to the logged session', () => {
  const p = Store.template('lower').prescriptions.find(x => x.exerciseID === 'leg_press');
  const rec = Progression.recommend(p);
  if (!rec.reason.includes('top of the range')) throw new Error('expected an increase: ' + rec.reason);
});

console.log('— going back and extending —');

check('back from the rest screen undoes the set just logged', () => {
  Gym.build(Store.template('upper'));
  Gym.begin();
  Gym.finishWarmup(true);
  Gym.completeSet(20, 10, 2, '');
  if (Gym.state.phase !== 'resting') throw new Error('phase ' + Gym.state.phase);
  Gym.goBack();
  if (Gym.state.phase !== 'exercise') throw new Error('phase after back: ' + Gym.state.phase);
  if (Gym.state.setIndex !== 0) throw new Error('setIndex ' + Gym.state.setIndex);
  if (Gym.current().sets[0].done) throw new Error('set still marked done');
});

check('back on the first set of exercise two returns to exercise one', () => {
  Gym.build(Store.template('upper'));
  Gym.begin();
  Gym.finishWarmup(true);
  const first = Gym.current().prescription.sets;
  for (let i = 0; i < first; i++) { Gym.completeSet(20, 10, 2, ''); Gym.endRest(); }
  Gym.completeExercise('comfortable', '');
  if (Gym.state.exerciseIndex !== 1) throw new Error('did not advance: ' + Gym.state.exerciseIndex);
  Gym.goBack();
  if (Gym.state.exerciseIndex !== 0) throw new Error('back landed on ' + Gym.state.exerciseIndex);
  if (Gym.state.phase !== 'exercise') throw new Error('phase ' + Gym.state.phase);
  const e = Gym.current();
  if (e.completed) throw new Error('exercise still marked complete');
  if (e.sets[Gym.state.setIndex].done) throw new Error('set still marked done');
});

check('back on the very first set returns to the warm-up', () => {
  Gym.build(Store.template('upper'));
  Gym.begin();
  Gym.finishWarmup(true);
  Gym.goBack();
  if (Gym.state.phase !== 'warmup') throw new Error('phase ' + Gym.state.phase);
  Gym.goBack();
  if (Gym.state.phase !== 'overview') throw new Error('phase ' + Gym.state.phase);
});

check('back from the finishing screen reopens the last exercise', () => {
  Gym.build(Store.template('upper'), { budget: 30 });
  Gym.begin();
  Gym.finishWarmup(true);
  Gym.completeSet(20, 10, 2, '');
  Gym.endRest();
  Gym.endEarly('outOfTime');
  if (Gym.state.phase !== 'wrapup') throw new Error('phase ' + Gym.state.phase);
  Gym.goBack();
  if (Gym.state.phase !== 'exercise') throw new Error('phase after back: ' + Gym.state.phase);
  if (Gym.state.finishedAt) throw new Error('still marked finished');
  if (Gym.current().sets[Gym.state.setIndex].done) throw new Error('set still marked done');
});

check('there is no back button before the session starts', () => {
  Gym.build(Store.template('upper'));
  if (Gym.canGoBack()) throw new Error('offered back on the overview');
  if (Gym.goBack()) throw new Error('went back from the overview');
});

check('a dropped exercise can be added back and the session continues', () => {
  Gym.build(Store.template('upper'), { budget: 30 });
  Gym.begin();
  Gym.finishWarmup(true);
  const dropped = Gym.droppedList().filter(d => d.exerciseID);
  if (!dropped.length) throw new Error('nothing was dropped to add back');
  const id = dropped[0].exerciseID;
  const before = Gym.state.exercises.length;
  Gym.state.phase = 'wrapup';
  if (!Gym.addBackExercise(id)) throw new Error('add back refused');
  if (Gym.state.exercises.length !== before + 1) throw new Error('not added');
  if (Gym.state.phase !== 'exercise') throw new Error('phase ' + Gym.state.phase);
  if (Gym.current().exerciseID !== id) throw new Error('not pointed at it');
  if (Gym.state.finishedAt) throw new Error('still marked finished');
  if (Gym.droppedList().some(d => d.exerciseID === id)) throw new Error('still listed as dropped');
});

check('adding back an exercise keeps everything already logged', () => {
  Gym.build(Store.template('upper'), { budget: 30 });
  Gym.begin();
  Gym.finishWarmup(true);
  Gym.completeSet(22.5, 9, 2, '');
  Gym.endRest();
  const logged = Gym.state.exercises[0].sets.filter(x => x.done).length;
  Gym.state.phase = 'wrapup';
  Gym.addBackExercise(Gym.droppedList().filter(d => d.exerciseID)[0].exerciseID);
  if (Gym.state.exercises[0].sets.filter(x => x.done).length !== logged) throw new Error('lost a logged set');
  if (Gym.state.exercises[0].sets[0].weight !== 22.5) throw new Error('lost the weight');
});

check('a cut-short session can be picked up again from the finishing screen', () => {
  Gym.build(Store.template('upper'));
  Gym.begin();
  Gym.finishWarmup(true);
  Gym.completeSet(20, 10, 2, '');
  Gym.endRest();
  Gym.endEarly('gymClosing');
  const waiting = Gym.unfinishedExercises();
  if (!waiting.length) throw new Error('nothing offered to resume');
  if (!Gym.resumeExercise(waiting[0].index)) throw new Error('resume refused');
  if (Gym.state.phase !== 'exercise') throw new Error('phase ' + Gym.state.phase);
  if (Gym.state.endedEarly) throw new Error('still flagged as cut short');
  if (Gym.state.missedOnEnd.length) throw new Error('still carrying missed exercises');
  if (Gym.state.exercises[0].sets.filter(x => x.done).length !== 1) throw new Error('lost the logged set');
});

check('a session saved with the old dropped format still reads', () => {
  Gym.build(Store.template('upper'), { budget: 30 });
  Gym.state.dropped = ['Biceps Curl', 'Triceps Pushdown'];
  const list = Gym.droppedList();
  if (list.length !== 2) throw new Error('length ' + list.length);
  if (list[0].name !== 'Biceps Curl') throw new Error('name ' + list[0].name);
  if (list.filter(d => d.exerciseID).length) throw new Error('offered to add back a nameless id');
});

console.log('— persistence —');
check('reload keeps data', () => {
  const sessions = Store.sessions().length;
  Store.state = null;
  Store.load();
  if (Store.sessions().length !== sessions) throw new Error('lost data');
});
check('interrupted session resumes', () => {
  Gym.build(Store.template('upper'));
  Gym.begin();
  Gym.finishWarmup(true);
  Gym.completeSet(20, 10, 2, '');
  const setsDone = Gym.completedSets();
  Store.state = null; Store.load();
  if (!Gym.canResume()) throw new Error('cannot resume');
  if (Gym.completedSets() !== setsDone) throw new Error('lost sets');
  Gym.abandon(false);
});

console.log('— logging —');
check('water + meals', () => {
  Store.addWater(500); Store.addMeal({ name:'Eggs', proteinG:12, calories:150 });
  if (Store.dayProtein(Store.nutritionDay()) !== 12) throw new Error('protein not logged');
});
check('steps + mobility', () => {
  Store.setSteps(7200); Store.markMobilityDone('hip_flexors');
  if (Store.activityDay().steps !== 7200) throw new Error('steps');
});
check('measurements + trend', () => {
  Store.addMeasurement({ date:new Date().toISOString(), weightKg:76.4, waistCm:88 });
  if (!Store.weightSeries().length) throw new Error('no series');
  if (!Store.weightTrend().length) throw new Error('no trend');
});
check('recovery readiness', () => {
  Store.addRecovery({ date:new Date().toISOString(), sleepHours:5, energy:2, soreness:4, fatigue:4 });
  const insights = Coach.insights();
  if (!insights.find(i => i.id === 'low_readiness')) throw new Error('no readiness insight');
});
check('bar weight fills bench history', () => {
  Store.applyBarWeight(20);
  const bench = Store.history('bench_press')[0];
  if (bench.log.sets[0].weight !== 35) throw new Error('got ' + bench.log.sets[0].weight);
});
check('coach insights all render', () => {
  Coach.insights().forEach(i => { if (!i.title || !i.message) throw new Error('empty insight ' + i.id); });
});
check('export round-trip', () => {
  const dump = Store.export();
  if (!Store.import(dump)) throw new Error('import failed');
});

console.log('— pelvic floor —');
check('screen renders', () => { App.view = { name: 'pelvic', params: {} }; App.render();
  if (!document.getElementById('app').innerHTML.includes('Slow holds')) throw new Error('protocol missing'); });
check('guided session counts through both blocks', () => {
  const T = api.PelvicTrainer, P = api.PELVIC_PROTOCOL;
  const before = Store.pelvicToday();
  T.start(5);
  App.render();
  if (T.state.block !== 'slow' || T.state.phase !== 'squeeze') throw new Error('bad start');
  let guard = 0;
  while (!T.state.done && guard++ < 200) { T.state.endsAt = Date.now() - 1; T.advance(); }
  if (!T.state.done) throw new Error('never finished');
  if (Store.pelvicToday() !== before + 1) throw new Error('session not logged');
  App.render();
  T.rateAndClose('easy');
  if (Store.profile.pelvicHold !== 6) throw new Error('hold did not progress: ' + Store.profile.pelvicHold);
  T.start(5); T.rateAndClose('hard');
  if (Store.profile.pelvicHold !== 5) throw new Error('hold did not ease back');
  T.abandon();
});
check('streak and weekly chart', () => {
  if (Store.pelvicStreak() < 1) throw new Error('no streak');
  if (Store.pelvicLast7Days().length !== 7) throw new Error('chart wrong length');
});
check('leaving the screen stops the timer', () => {
  api.PelvicTrainer.start(5);
  App.setTab('home');
  if (api.PelvicTrainer.state) throw new Error('trainer left running');
});

console.log('— rotation (no fixed gym days) —');
const sessionBackup = () => ({ list: Store.state.sessions.slice(), over: Store.profile.nextOverride });
const sessionRestore = b => { Store.state.sessions = b.list; Store.profile.nextOverride = b.over; };
const onlySeeded = () => Store.state.sessions.filter(s => s.historical);
const daysBack = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString(); };

check('cycle runs upper → lower → full → upper', () => {
  const b = sessionBackup();
  Store.state.sessions = onlySeeded();
  Store.profile.nextOverride = null;
  const seen = [];
  for (let i = 0; i < 4; i++) {
    const t = Store.nextTemplate();
    seen.push(t.id);
    Store.state.sessions.push({ id: 'rot' + i, date: daysBack(20 - i), templateID: t.id, entries: [] });
  }
  sessionRestore(b);
  if (seen.join(',') !== 'upper,lower,full,upper') throw new Error(seen.join(','));
});

check('any weekday works — the cycle ignores the calendar', () => {
  const b = sessionBackup();
  Store.profile.nextOverride = null;
  /* Three sessions on three consecutive Sundays: still upper, then lower, then full. */
  Store.state.sessions = onlySeeded();
  const first = Store.nextTemplate().id;
  Store.state.sessions.push({ id: 'sun1', date: daysBack(14), templateID: first, entries: [] });
  const second = Store.nextTemplate().id;
  sessionRestore(b);
  if (first !== 'upper' || second !== 'lower') throw new Error(first + ' then ' + second);
});

check('lower yesterday holds full back and brings upper forward', () => {
  const b = sessionBackup();
  Store.profile.nextOverride = null;
  Store.state.sessions = onlySeeded()
    .concat([{ id: 'y1', date: daysBack(1), templateID: 'lower', entries: [] }]);
  const a = Store.todaysAdvice();
  sessionRestore(b);
  if (a.state !== 'overlap') throw new Error('state ' + a.state);
  if (a.template.id !== 'full') throw new Error('next ' + a.template.id);
  if (!a.alternate || a.alternate.id !== 'upper') throw new Error('alternate ' + (a.alternate || {}).id);
});

check('upper yesterday leaves lower alone — no overlap', () => {
  const b = sessionBackup();
  Store.profile.nextOverride = null;
  Store.state.sessions = onlySeeded()
    .concat([{ id: 'y2', date: daysBack(1), templateID: 'upper', entries: [] }]);
  const a = Store.todaysAdvice();
  sessionRestore(b);
  if (a.state !== 'ready') throw new Error('state ' + a.state);
  if (a.template.id !== 'lower') throw new Error('next ' + a.template.id);
});

check('two days running suggests a rest day', () => {
  const b = sessionBackup();
  Store.profile.nextOverride = null;
  Store.state.sessions = onlySeeded().concat([
    { id: 'd2', date: daysBack(2), templateID: 'upper', entries: [] },
    { id: 'd1', date: daysBack(1), templateID: 'lower', entries: [] }
  ]);
  const a = Store.todaysAdvice();
  const insights = Coach.schedule().map(i => i.id);
  sessionRestore(b);
  if (a.state !== 'twoInARow') throw new Error('state ' + a.state);
  if (insights.indexOf('two_in_a_row') === -1) throw new Error('no coach note: ' + insights.join(','));
});

check('nothing is ever reported as missed', () => {
  const b = sessionBackup();
  Store.state.sessions = onlySeeded();
  const ids = Coach.schedule().map(i => i.id).concat(Coach.insights().map(i => i.id));
  sessionRestore(b);
  if (ids.indexOf('missed') !== -1) throw new Error('a session was called missed');
});

check('weekly target sets the goal, not the number of weekdays', () => {
  const was = Store.weeklyTarget;
  Store.setWeeklyTarget(4);
  if (Store.weeklyCompletion().total !== 4) throw new Error('total ' + Store.weeklyCompletion().total);
  Store.setWeeklyTarget(was);
});

check('a hand-picked next session applies once, then the cycle resumes', () => {
  const b = sessionBackup();
  Store.state.sessions = onlySeeded();
  Store.setNextTemplate('full');
  if (Store.nextTemplate().id !== 'full') throw new Error('override ignored');
  Store.addSession({ id: 'ov1', date: daysBack(0), templateID: 'full', entries: [] });
  if (Store.profile.nextOverride) throw new Error('override stuck');
  if (Store.nextTemplate().id !== 'upper') throw new Error('after full: ' + Store.nextTemplate().id);
  sessionRestore(b);
  Store.save();
});

console.log('— security —');
const asyncChecks = [];
asyncChecks.push(['app lock encrypts, unlocks and turns off', async () => {
  const before = Store.sessions().length;
  await Vault.enable('123456secret', Store.state, 5);
  const raw = localStorage.getItem('zeegym.v1');
  if (raw.includes('Machine Chest Press')) throw new Error('data left in the clear');
  if (!raw.includes('zeegymEncrypted')) throw new Error('not an encrypted envelope');
  Vault.lock();
  const bad = await Vault.unlock('wrongwrong');
  if (bad.ok) throw new Error('wrong PIN accepted');
  const good = await Vault.unlock('123456secret');
  if (!good.ok) throw new Error('right PIN refused');
  if (!good.state || !Array.isArray(good.state.sessions)) throw new Error('state not recovered');
  if (good.state.sessions.length !== before) throw new Error('lost sessions through encryption');
  Store.load(good.state);
  await Vault.disable(Store.state);
  if (localStorage.getItem('zeegym.v1').includes('zeegymEncrypted')) throw new Error('still encrypted');
}]);
asyncChecks.push(['encrypted save keeps working while unlocked', async () => {
  await Vault.enable('654321secret', Store.state, 5);
  Store.addMeasurement({ date: new Date().toISOString(), weightKg: 75.5 });
  await Vault.writeChain;
  const raw = localStorage.getItem('zeegym.v1');
  if (raw.includes('75.5')) throw new Error('plaintext leaked into storage');
  Vault.lock();
  const result = await Vault.unlock('654321secret');
  if (!result.ok) throw new Error('cannot reopen');
  if (!result.state.measurements.some(m => m.weightKg === 75.5)) throw new Error('save lost');
  Store.load(result.state);
  await Vault.disable(Store.state);
}]);

check('import rejects junk', () => {
  if (Store.import('not json')) throw new Error('accepted rubbish');
  if (Store.import('{"a":1}')) throw new Error('accepted a file with no profile');
  if (Store.import('[]')) throw new Error('accepted an array');
});
check('import keeps only known fields', () => {
  const dump = JSON.parse(Store.export());
  dump.evil = { nasty: true };
  dump.profile.evil = '<img src=x onerror=alert(1)>';
  if (!Store.import(JSON.stringify(dump))) throw new Error('rejected a good file');
  if (Store.state.evil) throw new Error('unknown top-level field kept');
  if (Store.state.profile.evil) throw new Error('unknown profile field kept');
});
check('rendered text is escaped', () => {
  Store.profile.name = '<img src=x onerror="window.pwned=1">';
  Store.addMeal({ name: '<script>window.pwned=1</script>', proteinG: 10, calories: 50 });
  App.view = { name: 'home', params: {} }; App.render();
  App.view = { name: 'nutrition', params: {} }; App.render();
  const html = document.getElementById('app').innerHTML;
  if (html.includes('onerror="window.pwned')) throw new Error('attribute injected');
  if (document.querySelector('#app script')) throw new Error('script element injected');
  if (window.pwned) throw new Error('script executed');
  Store.profile.name = 'Zaheer';
});

console.log('— final render pass —');
['home','progress','activity','nutrition','profile','workout'].forEach(name => {
  check('re-render ' + name, () => { App.view={name,params:{}}; App.render(); });
});

(async () => {
  for (const [label, fn] of asyncChecks) {
    try { await fn(); console.log('  ok   ' + label); }
    catch (e) { failures++; console.log('  FAIL ' + label + ' → ' + e.message); }
  }
  console.log(failures ? '\n' + failures + ' FAILURE(S)' : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
})();
