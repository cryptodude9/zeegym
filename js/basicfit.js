/* Basic-Fit specifics: where each exercise lives in the club, the warm-up and
   cooldown sequences, and the massage chairs.

   Club layout facts (basic-fit.com): clubs are split into zones — Strength,
   Cardio, Free weight, Functional, Stretch — with Matrix or Technogym kit.
   Massage chairs sit in the Relax & Recover zone, run 10-minute programmes and
   are in every club. Exact machines vary club to club, so each entry names the
   station as it is signed, and says plainly when there is no machine at all. */

const ZONE = {
  strength: 'Strength zone',
  free: 'Free weight zone',
  cardio: 'Cardio zone',
  functional: 'Functional zone',
  stretch: 'Stretch zone'
};

/* machine: null means no machine — the kit is in `kit`. */
const BASIC_FIT_KIT = {
  machine_chest_press:    { machine: 'Chest Press machine', zone: ZONE.strength, kit: 'Seated, pin-loaded stack' , load: 'stack' },
  incline_machine_press:  { machine: 'Incline Chest Press machine', zone: ZONE.strength, kit: 'Seated, pin-loaded stack', varies: 'Not every club has a separate incline press. If yours does not, use the Smith machine with a bench set to 30°.' , load: 'stack' },
  incline_db_press:       { machine: null, zone: ZONE.free, kit: 'Adjustable bench + dumbbells' , load: 'dumbbell' },
  pec_deck:               { machine: 'Pec Deck (Butterfly) machine', zone: ZONE.strength, kit: 'Seated, pin-loaded stack' , load: 'stack' },
  bench_press:            { machine: null, zone: ZONE.free, kit: 'Flat bench + Olympic barbell in a rack' , load: 'barbell' },
  pushup:                 { machine: null, zone: ZONE.functional, kit: 'Floor or a mat' , load: 'none' },
  lat_pulldown:           { machine: 'Lat Pulldown station', zone: ZONE.strength, kit: 'Cable, wide bar' , load: 'stack' },
  seated_cable_row:       { machine: 'Seated Row (low cable row)', zone: ZONE.strength, kit: 'Cable, V-handle' , load: 'stack' },
  chest_supported_row:    { machine: 'Chest-Supported Row machine', zone: ZONE.strength, kit: 'Seated, chest pad', varies: 'Some clubs do not have one. The seated cable row covers the same job.' , load: 'stack' },
  db_row:                 { machine: null, zone: ZONE.free, kit: 'Flat bench + one dumbbell' , load: 'dumbbell' },
  lateral_raise_db:       { machine: null, zone: ZONE.free, kit: 'Dumbbells, 5–8 kg to start' , load: 'dumbbell' },
  lateral_raise_machine:  { machine: 'Lateral Raise machine', zone: ZONE.strength, kit: 'Seated, arm pads', varies: 'Not in every club. Dumbbells or the cable do the same job.' , load: 'stack' },
  shoulder_press_machine: { machine: 'Shoulder Press machine', zone: ZONE.strength, kit: 'Seated, pin-loaded stack' , load: 'stack' },
  reverse_pec_deck:       { machine: 'Reverse Pec Deck (rear delt fly)', zone: ZONE.strength, kit: 'Often the same machine as the pec deck, used facing the pad' , load: 'stack' },
  face_pull:              { machine: null, zone: ZONE.strength, kit: 'Rope on an adjustable cable, set at face height' , load: 'stack' },
  biceps_curl_db:         { machine: null, zone: ZONE.free, kit: 'Dumbbells' , load: 'dumbbell' },
  biceps_curl_machine:    { machine: 'Biceps Curl machine', zone: ZONE.strength, kit: 'Seated, arm pad' , load: 'stack' },
  triceps_pushdown:       { machine: null, zone: ZONE.strength, kit: 'Rope or straight bar on the high cable' , load: 'stack' },
  goblet_squat:           { machine: null, zone: ZONE.free, kit: 'One dumbbell held at the chest' , load: 'dumbbell' },
  hack_squat:             { machine: 'Hack Squat machine', zone: ZONE.strength, kit: 'Angled sled, shoulder pads', varies: 'If the club has no hack squat, use the Smith machine for squats instead.' , load: 'plate' },
  leg_press:              { machine: 'Leg Press machine', zone: ZONE.strength, kit: 'Seated sled, plate- or pin-loaded' , load: 'plate' },
  leg_extension:          { machine: 'Leg Extension machine', zone: ZONE.strength, kit: 'Seated, ankle pad' , load: 'stack' },
  rdl_db:                 { machine: null, zone: ZONE.free, kit: 'Two dumbbells' , load: 'dumbbell' },
  leg_curl:               { machine: 'Leg Curl machine', zone: ZONE.strength, kit: 'Seated or lying, depending on the club' , load: 'stack' },
  hip_thrust:             { machine: 'Glute Drive / Hip Thrust machine', zone: ZONE.strength, kit: 'Seated, hip pad', varies: 'No glute machine in your club? Use a flat bench with a padded barbell across the hips, in the free weight zone.' , load: 'plate' },
  back_extension:         { machine: '45° Back Extension bench', zone: ZONE.functional, kit: 'Hyperextension bench, bodyweight to start' , load: 'none' },
  calf_raise:             { machine: 'Calf Raise machine', zone: ZONE.strength, kit: 'Standing or seated', varies: 'No calf machine? Do them standing on the edge of the leg press platform.' , load: 'stack' },
  cable_crunch:           { machine: null, zone: ZONE.strength, kit: 'Rope on the high cable, kneeling' , load: 'stack' },
  plank:                  { machine: null, zone: ZONE.stretch, kit: 'Mat' , load: 'none' },
  pallof_press:           { machine: null, zone: ZONE.strength, kit: 'Adjustable cable at chest height, D-handle' , load: 'stack' },
  hanging_knee_raise:     { machine: "Captain's chair (vertical knee raise)", zone: ZONE.functional, kit: 'Forearm pads, or a pull-up bar' , load: 'none' },
  incline_walk:           { machine: 'Treadmill', zone: ZONE.cardio, kit: 'Matrix treadmill, incline up to 15%' , load: 'none' },
  treadmill_run:          { machine: 'Treadmill', zone: ZONE.cardio, kit: 'Matrix treadmill' , load: 'none' },
  cycling:                { machine: 'Upright or recumbent bike', zone: ZONE.cardio, kit: 'Also the Virtual Cycling zone if your club has one' , load: 'none' },
  elliptical:             { machine: 'Cross trainer (elliptical)', zone: ZONE.cardio, kit: 'Moving handles' , load: 'none' }
};


/* ---------------- How much the weight actually moves ----------------

   Photographed from the stack in his club: 15 lb plates, labelled in both
   units. Pin-loaded machines can only be set to these values, so the app steps
   through them pin by pin instead of pretending 2.5 kg jumps exist. */

const PIN_STACK = [
  { pin: 1, lb: 10, kg: 4.5 },  { pin: 2, lb: 25, kg: 11 },  { pin: 3, lb: 40, kg: 18 },
  { pin: 4, lb: 55, kg: 25 },   { pin: 5, lb: 70, kg: 32 },  { pin: 6, lb: 85, kg: 39 },
  { pin: 7, lb: 100, kg: 45 },  { pin: 8, lb: 115, kg: 52 }, { pin: 9, lb: 130, kg: 59 },
  { pin: 10, lb: 145, kg: 66 }, { pin: 11, lb: 160, kg: 73 }, { pin: 12, lb: 175, kg: 79 },
  { pin: 13, lb: 190, kg: 86 }, { pin: 14, lb: 205, kg: 93 }, { pin: 15, lb: 220, kg: 100 },
  { pin: 16, lb: 235, kg: 107 }, { pin: 17, lb: 250, kg: 113 }, { pin: 18, lb: 265, kg: 120 },
  { pin: 19, lb: 280, kg: 127 }, { pin: 20, lb: 295, kg: 134 }
];

const STACK_KG = PIN_STACK.map(p => p.kg);
const DUMBBELL_KG = [1,2,3,4,5,6,7,8,9,10,12,14,16,18,20,22,24,26,28,30,32,34,36,38,40,42,44,46,48,50];
const BARBELL_KG = (() => { const out = []; for (let w = 20; w <= 120; w += 2.5) out.push(w); return out; })();
const PLATE_KG = (() => { const out = []; for (let w = 0; w <= 300; w += 5) out.push(w); return out; })();

function ladderFor(exerciseID) {
  const kit = BASIC_FIT_KIT[exerciseID];
  switch (kit && kit.load) {
    case 'stack': return STACK_KG;
    case 'dumbbell': return DUMBBELL_KG;
    case 'barbell': return BARBELL_KG;
    case 'plate': return PLATE_KG;
    default: return null;
  }
}

function snapToLadder(kg, ladder) {
  if (!ladder || !ladder.length) return kg;
  return ladder.reduce((best, v) => Math.abs(v - kg) < Math.abs(best - kg) ? v : best, ladder[0]);
}

/* One notch up or down the real equipment, not an arbitrary number. */
function stepLadder(kg, ladder, direction) {
  if (!ladder || !ladder.length) return Math.max(0, kg + direction * 2.5);
  const snapped = snapToLadder(kg, ladder);
  let index = ladder.indexOf(snapped);
  if (index === -1) index = 0;
  index = Math.min(ladder.length - 1, Math.max(0, index + direction));
  return ladder[index];
}

/* "pin 7 · 100 lb" under the kg figure, so it matches what he is looking at. */
function loadHint(exerciseID, kg) {
  const kit = BASIC_FIT_KIT[exerciseID];
  if (!kit) return '';
  if (kit.load === 'stack') {
    const match = PIN_STACK.reduce((best, p) => Math.abs(p.kg - kg) < Math.abs(best.kg - kg) ? p : best, PIN_STACK[0]);
    return Math.abs(match.kg - kg) < 0.6 ? 'pin ' + match.pin + ' · ' + match.lb + ' lb' : 'off-stack';
  }
  if (kit.load === 'dumbbell') return 'each hand';
  if (kit.load === 'barbell') return 'bar included';
  return '';
}

function kitFor(exerciseID) {
  return BASIC_FIT_KIT[exerciseID] || null;
}

/* One short line for the exercise card. */
function kitLine(exerciseID) {
  const k = kitFor(exerciseID);
  if (!k) return '';
  return k.machine ? k.machine + ' · ' + k.zone : 'No machine — ' + k.kit + ' · ' + k.zone;
}

/* ---------------- Warm-up ----------------

   Three parts, in this order, because that is the order that works:
   raise the temperature, open the joints you are about to load, then rehearse
   the first lift with light weight. About 9 minutes in total. */

const WARMUPS = {
  upper: {
    minutes: 9,
    parts: [
      { title: 'Raise', note: 'Get warm and get blood moving. Easy effort — you should still be able to talk.',
        items: [
          { name: 'Easy bike or treadmill walk', machine: 'Upright bike, or a treadmill at walking pace', seconds: 300, where: 'Cardio zone',
            detail: 'Build from very easy to a light sweat over the five minutes. Do not make this hard.' }
        ] },
      { title: 'Mobilise', note: 'Opens the shoulders and upper back before you press and pull.',
        items: [
          { name: 'Arm circles', machine: null, seconds: 40, where: 'Stretch zone', detail: 'Small to large, 20 seconds forwards and 20 backwards.' },
          { name: 'Band pull-apart', machine: null, kit: 'Resistance band', reps: '15 reps', seconds: 45, where: 'Functional zone', detail: 'Light band, arms straight, squeeze the shoulder blades. Wakes up the rear delts.' },
          { name: 'Shoulder dislocates', machine: null, kit: 'Band or a broomstick', reps: '10 reps', seconds: 45, where: 'Functional zone', detail: 'Wide grip on a band or broomstick, over the head and behind, slowly. Go wider if it pinches.' },
          { name: 'Cat–cow', machine: null, kit: 'Mat', reps: '8 cycles', seconds: 45, where: 'Stretch zone', detail: 'Undoes a day of sitting before you load the spine.' }
        ] },
      { title: 'Rehearse', note: 'Two light sets of your first exercise. These are not working sets — they are the groove.',
        items: [
          { name: 'First exercise — 50% of your working weight', firstExercise: true, reps: '8 reps', seconds: 60,
            detail: 'Smooth and controlled. You are teaching the movement, not training it.' },
          { name: 'First exercise — 75% of your working weight', firstExercise: true, reps: '4 reps', seconds: 60,
            detail: 'Feel the weight, then rest a minute and start set 1 properly.' }
        ] }
    ]
  },
  lower: {
    minutes: 10,
    parts: [
      { title: 'Raise', note: 'Legs need longer than the upper body. Do not skip this one.',
        items: [
          { name: 'Easy bike', machine: 'Upright or recumbent bike', seconds: 300, where: 'Cardio zone',
            detail: 'The bike beats the treadmill here — it warms the knees and hips through a full range.' }
        ] },
      { title: 'Mobilise', note: 'Hips and ankles. This is what lets you squat to depth with a flat back.',
        items: [
          { name: 'Leg swings', machine: null, reps: '10 each leg, each direction', seconds: 60, where: 'Functional zone',
            detail: 'Front to back, then side to side. Hold something for balance.' },
          { name: 'Half-kneeling hip flexor stretch', machine: null, kit: 'Mat', seconds: 60, where: 'Stretch zone',
            detail: '30 seconds each side, glute squeezed. The single most useful 60 seconds in your week for a desk job.' },
          { name: 'Ankle rocks against a wall', machine: null, reps: '10 each side', seconds: 45, where: 'Stretch zone',
            detail: 'Knee forward over the toes, heel down. Tight ankles are why heels lift in a squat.' },
          { name: 'Bodyweight squats', machine: null, reps: '10 reps', seconds: 40, where: 'Functional zone', detail: 'Slow, to full depth.' },
          { name: 'Glute bridges', machine: null, kit: 'Mat', reps: '12 reps', seconds: 45, where: 'Stretch zone',
            detail: 'Two-second squeeze at the top. Switches the glutes on so they do their share.' }
        ] },
      { title: 'Rehearse', note: 'Light sets of the leg press before the real work.',
        items: [
          { name: 'First lift — 50% of your working weight', firstExercise: true, reps: '8 reps', seconds: 60, where: 'Strength zone', detail: 'Full range, controlled.' },
          { name: 'First lift — 75% of your working weight', firstExercise: true, reps: '4 reps', seconds: 60, where: 'Strength zone', detail: 'Then rest a minute and begin.' }
        ] }
    ]
  },
  full: {
    minutes: 9,
    parts: [
      { title: 'Raise', note: 'Whole body today, so warm the whole body.',
        items: [
          { name: 'Easy bike, cross trainer or brisk walk', machine: 'Bike, cross trainer or treadmill', seconds: 300, where: 'Cardio zone', detail: 'Light sweat, nothing more.' }
        ] },
      { title: 'Mobilise', note: 'A bit of everything, since you are training everything.',
        items: [
          { name: "World's greatest stretch", machine: null, kit: 'Mat', reps: '5 each side', seconds: 60, where: 'Stretch zone',
            detail: 'Lunge, elbow to the floor inside the front foot, then rotate up. Hips and upper back in one move.' },
          { name: 'Band pull-apart', machine: null, kit: 'Resistance band', reps: '15 reps', seconds: 45, where: 'Functional zone', detail: 'Shoulders back before pressing.' },
          { name: 'Bodyweight squats', machine: null, reps: '10 reps', seconds: 40, where: 'Functional zone', detail: 'Slow, full depth.' },
          { name: 'Glute bridges', machine: null, kit: 'Mat', reps: '12 reps', seconds: 45, where: 'Stretch zone', detail: 'Two-second squeeze at the top.' }
        ] },
      { title: 'Rehearse', note: 'Light sets of the first lift.',
        items: [
          { name: 'First exercise — 50% of your working weight', firstExercise: true, reps: '8 reps', seconds: 60, detail: 'Groove the movement.' },
          { name: 'First exercise — 75% of your working weight', firstExercise: true, reps: '4 reps', seconds: 60, detail: 'Then rest a minute and start.' }
        ] }
    ]
  }
};

/* Short version when the clock is against you: raise and rehearse only. */
function warmupFor(templateID, shortVersion) {
  const full = WARMUPS[templateID] || WARMUPS.full;
  if (!shortVersion) return full;
  return {
    minutes: 5,
    short: true,
    parts: full.parts
      .filter(p => p.title !== 'Mobilise')
      .map(p => p.title === 'Raise'
        ? Object.assign({}, p, { items: [Object.assign({}, p.items[0], { seconds: 180,
            detail: 'Three minutes today — short on time, but never zero. Cold muscles are how people get hurt.' })] })
        : p)
  };
}

/* ---------------- Cooldown ---------------- */

const COOLDOWNS = {
  upper: [
    { name: 'Doorway or cable chest stretch', seconds: 60, detail: '30 seconds each side. Opens what you just shortened.' },
    { name: 'Lat stretch holding a rack', seconds: 60, detail: '30 seconds each side, hips back, let the shoulder open.' },
    { name: 'Cross-body shoulder stretch', seconds: 60, detail: '30 seconds each side, gentle.' },
    { name: 'Easy walking', seconds: 120, detail: 'Lets the heart rate come down gradually rather than dropping off a cliff.' }
  ],
  lower: [
    { name: 'Half-kneeling hip flexor stretch', seconds: 90, detail: '45 seconds each side. The most important one for you — sitting all day shortens these.' },
    { name: 'Standing hamstring stretch', seconds: 60, detail: '30 seconds each leg, flat back, hinge from the hip.' },
    { name: 'Calf stretch against a wall', seconds: 60, detail: '30 seconds each side, back heel down.' },
    { name: 'Figure-four glute stretch', seconds: 60, detail: '30 seconds each side, seated or lying.' },
    { name: 'Easy walking', seconds: 120, detail: 'Flush the legs out.' }
  ],
  full: [
    { name: 'Half-kneeling hip flexor stretch', seconds: 90, detail: '45 seconds each side.' },
    { name: 'Chest and lat stretch', seconds: 60, detail: '30 seconds each.' },
    { name: 'Standing hamstring stretch', seconds: 60, detail: '30 seconds each leg.' },
    { name: 'Easy walking', seconds: 180, detail: 'Three minutes, bring the heart rate down.' }
  ]
};

function cooldownFor(templateID) { return COOLDOWNS[templateID] || COOLDOWNS.full; }

/* ---------------- Massage chairs ----------------

   Relax & Recover zone, in every Basic-Fit club. Each programme runs 10 minutes.
   Unlimited use is included with Premium and Ultimate; on Comfort it is a small
   add-on, so the app never assumes you have it. */

const MASSAGE_PROGRAMS = [
  { id: 'wellness', name: 'Wellness', detail: 'Balanced full-body programme. The default pick after lifting.' },
  { id: 'relax',    name: 'Relax',    detail: 'Gentle and low intensity. Best if you are tense rather than sore.' },
  { id: 'recovery', name: 'Recovery', detail: 'Firmer work through the legs and back. Good after lower body day.' },
  { id: 'energy',   name: 'Energy',   detail: 'Brisker programme if you still have the rest of the day ahead of you.' }
];

const MASSAGE_NOTE = 'Ten minutes, in the Relax & Recover zone. It is included with Premium and Ultimate — on Comfort it is a paid add-on, so skip this step if it is not on your membership.\n\nHonest version: a massage chair feels good and may take the edge off soreness, but it is not what drives recovery. Sleep, food and the day off between sessions do that. Treat it as a reward, not a requirement.';
