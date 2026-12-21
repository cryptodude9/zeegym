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

const files = ['js/data.js','js/util.js','js/store.js','js/art.js','js/gym.js','js/ui.js','js/screens.js'];
const src = files.map(f => fs.readFileSync(f,'utf8')).join('\n');
const run = new Function('window','document','navigator','localStorage','requestAnimationFrame',
  'cancelAnimationFrame','prompt','confirm','FileReader','Blob',
  src + '\n; return {App, Store, Gym, Coach, Progression, DATA, GymScreens, Figures};');
const api = run(window, window.document, window.navigator, window.localStorage,
  global.requestAnimationFrame, global.cancelAnimationFrame, global.prompt, global.confirm,
  window.FileReader, window.Blob);

const { App, Store, Gym, Coach, Progression, DATA } = api;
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
check('begin starts clock', () => {
  Gym.begin();
  if (!Gym.state.startedAt) throw new Error('no start time');
  if (Gym.state.phase !== 'exercise') throw new Error('phase ' + Gym.state.phase);
});
check('weight adjust + manual note', () => {
  const before = Gym.current().workingWeight;
  Gym.adjustWeight(50);
  if (Gym.current().workingWeight !== before + 50) throw new Error('not adjusted');
  if (!Gym.manualNote()) throw new Error('no coaching note on manual change');
  Gym.resetWeight();
  if (Gym.current().manual) throw new Error('reset failed');
});
check('swap exercise', () => {
  const sheet = api.GymScreens.swapSheet();
  if (!sheet.includes('do-swap')) throw new Error('no swap options');
});
check('full workout: every set of every exercise', () => {
  let guard = 0;
  while (Gym.state.phase !== 'finished' && guard++ < 200) {
    const phase = Gym.state.phase;
    if (phase === 'exercise') { Gym.startSet(); }
    else if (phase === 'setEntry') {
      const e = Gym.current();
      Gym.completeSet(e.workingWeight, e.prescription.repHigh, 2, '');
    }
    else if (phase === 'resting') { Gym.endRest(); }
    else if (phase === 'exerciseSummary') { Gym.completeExercise('comfortable', ''); }
    else throw new Error('unexpected phase ' + phase);
    App.render();
  }
  if (Gym.state.phase !== 'finished') throw new Error('never finished, guard=' + guard);
});
check('summary counts', () => {
  if (Gym.completedSets() !== Gym.plannedSets()) throw new Error(Gym.completedSets() + '/' + Gym.plannedSets());
  if (Gym.totalReps() <= 0) throw new Error('no reps');
});
check('finish saves session', () => {
  const before = Store.completedSessions().length;
  Gym.finish();
  if (Store.completedSessions().length !== before + 1) throw new Error('not saved');
  if (Store.state.active !== null) throw new Error('active not cleared');
});
check('progression reacts to the logged session', () => {
  const p = Store.template('lower').prescriptions.find(x => x.exerciseID === 'leg_press');
  const rec = Progression.recommend(p);
  if (!rec.reason.includes('top of the range')) throw new Error('expected an increase: ' + rec.reason);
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
  Gym.startSet();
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

console.log('— final render pass —');
['home','progress','activity','nutrition','profile','workout'].forEach(name => {
  check('re-render ' + name, () => { App.view={name,params:{}}; App.render(); });
});

console.log(failures ? '\n' + failures + ' FAILURE(S)' : '\nAll checks passed');
process.exit(failures ? 1 : 0);
