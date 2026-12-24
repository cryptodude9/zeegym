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
  machine_chest_press:    { machine: 'Chest Press machine', zone: ZONE.strength, kit: 'Seated, pin-loaded stack' },
  incline_machine_press:  { machine: 'Incline Chest Press machine', zone: ZONE.strength, kit: 'Seated, pin-loaded stack', varies: 'Not every club has a separate incline press. If yours does not, use the Smith machine with a bench set to 30°.' },
  incline_db_press:       { machine: null, zone: ZONE.free, kit: 'Adjustable bench + dumbbells' },
  pec_deck:               { machine: 'Pec Deck (Butterfly) machine', zone: ZONE.strength, kit: 'Seated, pin-loaded stack' },
  bench_press:            { machine: null, zone: ZONE.free, kit: 'Flat bench + Olympic barbell in a rack' },
  pushup:                 { machine: null, zone: ZONE.functional, kit: 'Floor or a mat' },
  lat_pulldown:           { machine: 'Lat Pulldown station', zone: ZONE.strength, kit: 'Cable, wide bar' },
  seated_cable_row:       { machine: 'Seated Row (low cable row)', zone: ZONE.strength, kit: 'Cable, V-handle' },
  chest_supported_row:    { machine: 'Chest-Supported Row machine', zone: ZONE.strength, kit: 'Seated, chest pad', varies: 'Some clubs do not have one. The seated cable row covers the same job.' },
  db_row:                 { machine: null, zone: ZONE.free, kit: 'Flat bench + one dumbbell' },
  lateral_raise_db:       { machine: null, zone: ZONE.free, kit: 'Dumbbells, 5–8 kg to start' },
  lateral_raise_machine:  { machine: 'Lateral Raise machine', zone: ZONE.strength, kit: 'Seated, arm pads', varies: 'Not in every club. Dumbbells or the cable do the same job.' },
  shoulder_press_machine: { machine: 'Shoulder Press machine', zone: ZONE.strength, kit: 'Seated, pin-loaded stack' },
  reverse_pec_deck:       { machine: 'Reverse Pec Deck (rear delt fly)', zone: ZONE.strength, kit: 'Often the same machine as the pec deck, used facing the pad' },
  face_pull:              { machine: null, zone: ZONE.strength, kit: 'Rope on an adjustable cable, set at face height' },
  biceps_curl_db:         { machine: null, zone: ZONE.free, kit: 'Dumbbells' },
  biceps_curl_machine:    { machine: 'Biceps Curl machine', zone: ZONE.strength, kit: 'Seated, arm pad' },
  triceps_pushdown:       { machine: null, zone: ZONE.strength, kit: 'Rope or straight bar on the high cable' },
  goblet_squat:           { machine: null, zone: ZONE.free, kit: 'One dumbbell held at the chest' },
  hack_squat:             { machine: 'Hack Squat machine', zone: ZONE.strength, kit: 'Angled sled, shoulder pads', varies: 'If the club has no hack squat, use the Smith machine for squats instead.' },
  leg_press:              { machine: 'Leg Press machine', zone: ZONE.strength, kit: 'Seated sled, plate- or pin-loaded' },
  leg_extension:          { machine: 'Leg Extension machine', zone: ZONE.strength, kit: 'Seated, ankle pad' },
  rdl_db:                 { machine: null, zone: ZONE.free, kit: 'Two dumbbells' },
  leg_curl:               { machine: 'Leg Curl machine', zone: ZONE.strength, kit: 'Seated or lying, depending on the club' },
  hip_thrust:             { machine: 'Glute Drive / Hip Thrust machine', zone: ZONE.strength, kit: 'Seated, hip pad', varies: 'No glute machine in your club? Use a flat bench with a padded barbell across the hips, in the free weight zone.' },
  back_extension:         { machine: '45° Back Extension bench', zone: ZONE.functional, kit: 'Hyperextension bench, bodyweight to start' },
  calf_raise:             { machine: 'Calf Raise machine', zone: ZONE.strength, kit: 'Standing or seated', varies: 'No calf machine? Do them standing on the edge of the leg press platform.' },
  cable_crunch:           { machine: null, zone: ZONE.strength, kit: 'Rope on the high cable, kneeling' },
  plank:                  { machine: null, zone: ZONE.stretch, kit: 'Mat' },
  pallof_press:           { machine: null, zone: ZONE.strength, kit: 'Adjustable cable at chest height, D-handle' },
  hanging_knee_raise:     { machine: "Captain's chair (vertical knee raise)", zone: ZONE.functional, kit: 'Forearm pads, or a pull-up bar' },
  incline_walk:           { machine: 'Treadmill', zone: ZONE.cardio, kit: 'Matrix treadmill, incline up to 15%' },
  treadmill_run:          { machine: 'Treadmill', zone: ZONE.cardio, kit: 'Matrix treadmill' },
  cycling:                { machine: 'Upright or recumbent bike', zone: ZONE.cardio, kit: 'Also the Virtual Cycling zone if your club has one' },
  elliptical:             { machine: 'Cross trainer (elliptical)', zone: ZONE.cardio, kit: 'Moving handles' }
};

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
          { name: 'Easy bike or treadmill walk', seconds: 300, where: 'Cardio zone',
            detail: 'Build from very easy to a light sweat over the five minutes. Do not make this hard.' }
        ] },
      { title: 'Mobilise', note: 'Opens the shoulders and upper back before you press and pull.',
        items: [
          { name: 'Arm circles', seconds: 40, where: 'Stretch zone', detail: 'Small to large, 20 seconds forwards and 20 backwards.' },
          { name: 'Band pull-apart', reps: '15 reps', seconds: 45, where: 'Functional zone', detail: 'Light band, arms straight, squeeze the shoulder blades. Wakes up the rear delts.' },
          { name: 'Shoulder dislocates', reps: '10 reps', seconds: 45, where: 'Functional zone', detail: 'Wide grip on a band or broomstick, over the head and behind, slowly. Go wider if it pinches.' },
          { name: 'Cat–cow', reps: '8 cycles', seconds: 45, where: 'Stretch zone', detail: 'Undoes a day of sitting before you load the spine.' }
        ] },
      { title: 'Rehearse', note: 'Two light sets of your first exercise. These are not working sets — they are the groove.',
        items: [
          { name: 'First exercise — 50% of your working weight', reps: '8 reps', seconds: 60, where: 'At the machine',
            detail: 'Smooth and controlled. You are teaching the movement, not training it.' },
          { name: 'First exercise — 75% of your working weight', reps: '4 reps', seconds: 60, where: 'At the machine',
            detail: 'Feel the weight, then rest a minute and start set 1 properly.' }
        ] }
    ]
  },
  lower: {
    minutes: 10,
    parts: [
      { title: 'Raise', note: 'Legs need longer than the upper body. Do not skip this one.',
        items: [
          { name: 'Easy bike', seconds: 300, where: 'Cardio zone',
            detail: 'The bike beats the treadmill here — it warms the knees and hips through a full range.' }
        ] },
      { title: 'Mobilise', note: 'Hips and ankles. This is what lets you squat to depth with a flat back.',
        items: [
          { name: 'Leg swings', reps: '10 each leg, each direction', seconds: 60, where: 'Functional zone',
            detail: 'Front to back, then side to side. Hold something for balance.' },
          { name: 'Half-kneeling hip flexor stretch', seconds: 60, where: 'Stretch zone',
            detail: '30 seconds each side, glute squeezed. The single most useful 60 seconds in your week for a desk job.' },
          { name: 'Ankle rocks against a wall', reps: '10 each side', seconds: 45, where: 'Stretch zone',
            detail: 'Knee forward over the toes, heel down. Tight ankles are why heels lift in a squat.' },
          { name: 'Bodyweight squats', reps: '10 reps', seconds: 40, where: 'Functional zone', detail: 'Slow, to full depth.' },
          { name: 'Glute bridges', reps: '12 reps', seconds: 45, where: 'Stretch zone',
            detail: 'Two-second squeeze at the top. Switches the glutes on so they do their share.' }
        ] },
      { title: 'Rehearse', note: 'Light sets of the leg press before the real work.',
        items: [
          { name: 'Leg press — 50% of your working weight', reps: '8 reps', seconds: 60, where: 'Strength zone', detail: 'Full range, controlled.' },
          { name: 'Leg press — 75% of your working weight', reps: '4 reps', seconds: 60, where: 'Strength zone', detail: 'Then rest a minute and begin.' }
        ] }
    ]
  },
  full: {
    minutes: 9,
    parts: [
      { title: 'Raise', note: 'Whole body today, so warm the whole body.',
        items: [
          { name: 'Easy bike, cross trainer or brisk walk', seconds: 300, where: 'Cardio zone', detail: 'Light sweat, nothing more.' }
        ] },
      { title: 'Mobilise', note: 'A bit of everything, since you are training everything.',
        items: [
          { name: "World's greatest stretch", reps: '5 each side', seconds: 60, where: 'Stretch zone',
            detail: 'Lunge, elbow to the floor inside the front foot, then rotate up. Hips and upper back in one move.' },
          { name: 'Band pull-apart', reps: '15 reps', seconds: 45, where: 'Functional zone', detail: 'Shoulders back before pressing.' },
          { name: 'Bodyweight squats', reps: '10 reps', seconds: 40, where: 'Functional zone', detail: 'Slow, full depth.' },
          { name: 'Glute bridges', reps: '12 reps', seconds: 45, where: 'Stretch zone', detail: 'Two-second squeeze at the top.' }
        ] },
      { title: 'Rehearse', note: 'Light sets of the first lift.',
        items: [
          { name: 'First exercise — 50% of your working weight', reps: '8 reps', seconds: 60, where: 'At the machine', detail: 'Groove the movement.' },
          { name: 'First exercise — 75% of your working weight', reps: '4 reps', seconds: 60, where: 'At the machine', detail: 'Then rest a minute and start.' }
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
