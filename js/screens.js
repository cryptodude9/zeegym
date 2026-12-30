/* All screens other than Gym Mode. */

App.fillPhotos = function () {
  const strip = document.getElementById('photo-strip');
  if (!strip) return;
  PhotoDB.all().then(photos => {
    const pose = (document.getElementById('photo-pose') || {}).value || 'Front';
    const mine = photos.filter(p => p.pose === pose).sort((a, b) => new Date(a.date) - new Date(b.date));
    const cards = mine.map(p => `
      <figure class="photo">
        <img src="${p.data}" alt="${esc(p.pose)} photo">
        <figcaption>${fmtShortDate(p.date)}
          <button class="link danger" data-action="delete-photo" data-id="${esc(p.id)}">delete</button>
        </figcaption>
      </figure>`).join('');
    const compare = mine.length >= 2 ? `
      <div class="compare">
        <div><span class="label-key">BEFORE</span><img src="${mine[0].data}" alt="Before"></div>
        <div><span class="label-key">NOW</span><img src="${mine[mine.length - 1].data}" alt="Now"></div>
      </div>
      <p class="muted small center">${Math.round((new Date(mine[mine.length - 1].date) - new Date(mine[0].date)) / 86400000)} days apart</p>` : '';
    strip.innerHTML = `<div class="photo-row">${cards || '<p class="muted small">No photos in this pose yet.</p>'}</div>${compare}`;
  });
};

/* ---------------- Home ---------------- */

App.screens.home = function () {
  const profile = Store.profile;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : (hour < 18 ? 'Good afternoon' : 'Good evening');
  const completion = Store.weeklyCompletion();
  const activity = Store.activityDay();
  const nutrition = Store.nutritionDay();
  const insights = Coach.insights().slice(0, 3);
  const questions = Store.openQuestions();
  const weekChange = Store.weeklyWeightChange();
  const week = Store.thisWeek();

  let startCard;
  if (Gym.canResume()) {
    const s = Gym.state;
    startCard = `
      <div class="card">
        <span class="pill pill-warn">In progress</span>
        <h2>${esc(s.title)}</h2>
        <p class="muted">${Gym.completedSets()} of ${Gym.plannedSets()} sets done · ${Math.round(Gym.progress() * 100)}% complete</p>
        <div class="bar"><span style="width:${Gym.progress() * 100}%"></span></div>
        <button class="btn warn-btn" data-action="resume-workout">RESUME WORKOUT</button>
      </div>`;
  } else {
    const advice = Store.todaysAdvice();
    const t = advice.template;
    const sets = x => x.prescriptions.reduce((n, p) => n + p.sets, 0);
    if (advice.state === 'doneToday') {
      startCard = `
        <div class="card">
          <span class="pill pill-accent">Done today</span>
          <h2>Session complete</h2>
          <p class="muted">Next up: ${esc(t.name)}, whenever you are next in.</p>
          <button class="btn ghost" data-action="start-workout" data-id="${t.id}">Train again anyway</button>
        </div>`;
    } else if (advice.state === 'twoInARow') {
      startCard = `
        <div class="card">
          <span class="pill pill-blue">Rest suggested</span>
          <h2>Two days in a row</h2>
          <p class="muted">You have trained two days running. A rest day now is worth more than a third session.</p>
          <p class="muted tiny">${esc(t.name)} is next whenever you are ready.</p>
          <button class="btn ghost" data-action="start-workout" data-id="${t.id}">Train anyway</button>
        </div>`;
    } else if (advice.state === 'overlap' && advice.alternate) {
      const alt = advice.alternate;
      startCard = `
        <div class="card">
          <span class="pill pill-accent">Next up</span>
          <h2>${esc(alt.name)}</h2>
          <p class="muted">${esc(alt.subtitle)}</p>
          <p class="muted tiny">Brought forward — you trained ${esc(advice.lastName.toLowerCase())} yesterday.</p>
          <button class="btn primary" data-action="start-workout" data-id="${alt.id}">START MY WORKOUT</button>
          <button class="link" data-action="start-workout" data-id="${t.id}">Do ${esc(t.name)} instead</button>
        </div>`;
    } else {
      startCard = `
        <div class="card">
          <span class="pill pill-accent">Next up</span>
          <h2>${esc(t.name)}</h2>
          <p class="muted">${esc(t.subtitle)}</p>
          <p class="muted tiny">${t.prescriptions.length} exercises · ${sets(t)} sets</p>
          <button class="btn primary" data-action="start-workout" data-id="${t.id}">START MY WORKOUT</button>
        </div>`;
    }
  }

  return `
    <div class="pad">
      <p class="muted">${greeting}</p>
      <h1 class="tight">${esc(profile.name)}</h1>

      ${startCard}

      <div class="tiles two">
        <button class="tile" data-action="log-weight">
          <strong>${fmtWeight(profile.currentWeightKg)}</strong><span>Current weight</span>
          <span class="muted tiny">${weekChange !== null ? (weekChange >= 0 ? '+' : '') + weekChange.toFixed(1) + ' kg this week' : 'tap to log'}</span>
        </button>
        <button class="tile" data-action="steps-sheet">
          <strong class="blue">${activity.steps}</strong><span>Steps today</span>
          <span class="muted tiny">goal ${profile.stepGoal}</span>
        </button>
        <div class="tile"><strong class="blue">${nutrition.waterML} ml</strong><span>Water</span>
          <span class="muted tiny">goal ${profile.waterGoalML} ml</span></div>
        <div class="tile"><strong>${Math.round(Store.dayProtein(nutrition))} g</strong><span>Protein</span>
          <span class="muted tiny">goal ${Math.round(profile.proteinGoalG)} g</span></div>
      </div>

      <div class="card">
        <div class="row space"><h3>This week</h3><strong class="accent">${completion.done}/${completion.total}</strong></div>
        <div class="bar"><span style="width:${completion.total ? completion.done / completion.total * 100 : 0}%"></span></div>
        ${week.length ? week.map(s => `
          <div class="row space">
            <span>✓ ${esc(Store.templateName(s.templateID))}</span>
            <span class="muted small">${SHORT_DAYS[new Date(s.date).getDay()]}</span>
          </div>`).join('') : `<p class="muted small">Nothing logged yet this week. Any days you like — the programme rotates.</p>`}
        <hr><p class="muted small">Next up: ${esc(Store.nextTemplate().name)}</p>
        ${Store.cardioMinutesThisWeek() ? `<p class="muted small">🚶 ${Store.cardioMinutesThisWeek()} min cardio logged</p>` : ''}
      </div>

      ${insights.length ? `<div class="card">
        <h3>Your coach</h3>
        ${insights.map(i => `
          <div class="insight">
            <span class="insight-icon ${i.tone}">${i.icon}</span>
            <div><strong>${esc(i.title)}</strong><p class="muted small">${esc(i.message)}</p></div>
          </div>`).join('')}
      </div>` : ''}

      ${(() => {
        const owing = DATA.templates
          .map(t => ({ t, cut: Store.cutShortFor(t.id), missed: Store.missedFor(t.id) }))
          .filter(x => x.missed.length);
        if (!owing.length) return '';
        return owing.map(x => `
          <div class="card warn-card">
            <h3>${esc(x.t.name)} was cut short</h3>
            <p class="small">${x.cut && x.cut.reason === 'gymClosing'
              ? 'The gym closed before you finished.'
              : 'You stopped before finishing.'} Still owed:
              <strong>${esc(x.missed.map(id => Store.exerciseName(id)).join(', '))}</strong>.</p>
            <p class="muted small">They are already queued for your next ${esc(x.t.name)} and will survive
              even a 45-minute version. Nothing to do now.</p>
          </div>`).join('');
      })()}

      ${questions.length ? `<div class="card">
        <h3>Check these in the gym</h3>
        <p class="muted small">Your old records had a few gaps.</p>
        ${questions.map(q => `
          <div class="question">
            <strong>${esc(q.title)}</strong>
            <p class="muted small">${esc(q.detail)}</p>
            <div class="row gap">
              ${q.action === 'bar' ? '<button class="link accent" data-action="bar-sheet">Set bar weight</button>' : ''}
              <button class="link muted" data-action="dismiss-question" data-id="${esc(q.id)}">Dismiss</button>
            </div>
          </div>`).join('')}
      </div>` : ''}

      <div class="card">
        <h3>Recent sessions</h3>
        ${Store.sessions().slice(0, 4).map(s => `
          <button class="list-row" data-action="nav" data-screen="session" data-id="${esc(s.id)}" data-title="${esc(s.title)}">
            <div class="grow"><strong>${esc(s.title)}</strong>
              ${s.historical ? '<span class="pill pill-warn">Previous</span>' : ''}
              <span class="muted tiny">${fmtShortDate(s.date)} · ${s.exercises.length} exercises</span></div>
            <span class="muted">›</span></button>`).join('') || '<p class="muted small">Nothing logged yet.</p>'}
      </div>
    </div>`;
};

/* ---------------- Workout ---------------- */

App.screens.workout = function () {
  return `
    <div class="pad">
      <div class="card">
        <div class="row space"><h3>Your rotation</h3>
          <button class="link accent" data-action="nav" data-screen="schedule" data-title="Training rhythm">Edit</button></div>
        <p class="muted small">${Store.weeklyTarget} sessions a week, on any days that suit you.
          Each visit picks up the next one in the cycle.</p>
        ${Store.rotation.map(id => {
          const t = Store.template(id);
          if (!t) return '';
          const now = Store.nextTemplate().id === id;
          return `
          <div class="row space">
            <div class="grow"><strong>${now ? '→ ' : ''}${esc(t.name)}</strong>
              <span class="muted tiny">${esc(t.subtitle)}</span></div>
            ${now ? '<span class="muted small accent">next</span>' : ''}
          </div>`;
        }).join('')}
      </div>

      <div class="card">
        <h3>Your sessions</h3>
        ${DATA.templates.map(t => `
          <button class="list-row" data-action="nav" data-screen="template" data-id="${t.id}" data-title="${esc(t.name)}">
            <div class="grow"><strong>${esc(t.name)}</strong>
              <span class="muted tiny">${t.prescriptions.length} exercises · ${t.prescriptions.reduce((n, p) => n + p.sets, 0)} sets</span></div>
            <span class="muted">›</span></button>`).join('')}
      </div>

      <button class="card list-row" data-action="nav" data-screen="library" data-title="Exercises">
        <div class="grow"><strong>Exercise library</strong>
          <span class="muted tiny">Every movement, with grip, angles and animation</span></div>
        <span class="muted">›</span></button>

      <button class="card list-row" data-action="nav" data-screen="history" data-title="History">
        <div class="grow"><strong>Workout history</strong>
          <span class="muted tiny">${Store.sessions().length} sessions, previous records included</span></div>
        <span class="muted">›</span></button>
    </div>`;
};

App.screens.template = function (params) {
  const t = Store.template(params.id);
  if (!t) return '<div class="pad">Not found</div>';
  return `
    <div class="pad">
      <div class="card">
        <p class="accent strong">${esc(t.subtitle)}</p>
        <p class="muted">${esc(t.focus)}</p>
      </div>
      <div class="card"><h3>Warm-up</h3>
        <ul class="bullets">${t.warmup.map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>
      <div class="card">
        <h3>Exercises</h3>
        ${t.prescriptions.map((p, i) => {
          const def = Store.exercise(p.exerciseID);
          if (!def) return '';
          return `<button class="list-row" data-action="open-exercise" data-id="${esc(def.id)}">
            <span class="num">${i + 1}</span>
            <div class="grow"><strong>${esc(def.name)}</strong>
              <span class="muted tiny">${p.sets} × ${repRange(p)} · ${p.restSeconds}s rest · RIR ${esc(p.rirTarget)}</span>
              <span class="accent tiny">${def.primary.map(m => MUSCLE_LABEL[m]).join(', ')}</span>
              <span class="muted tiny">${esc(kitLine(def.id))}</span>
              ${p.isTechniqueWork ? '<span class="pill pill-blue">Technique work</span>' : ''}
            </div><span class="muted">›</span></button>`;
        }).join('')}
      </div>
      <div class="card"><h3>Cardio</h3>
        <p class="muted">${t.cardio.minutes} minutes — ${esc(t.cardio.guidance)}</p></div>
      <div class="card"><h3>Cooldown</h3>
        <ul class="bullets">${t.cooldown.map(c => `<li>${esc(c)}</li>`).join('')}</ul></div>
      <button class="btn primary" data-action="start-workout" data-id="${t.id}">START THIS WORKOUT</button>
    </div>`;
};

App.screens.library = function () {
  setTimeout(() => App.renderLibraryResults(''), 0);
  return `
    <div class="pad">
      <input type="search" id="library-search" placeholder="Search exercises">
      <div id="library-results" class="card"></div>
    </div>`;
};

App.screens.exercise = function (params) {
  const def = Store.exercise(params.id);
  if (!def) return '<div class="pad">Not found</div>';
  const tech = Store.technique(def.id);
  const history = Store.history(def.id);
  const record = Store.personalRecord(def.id);

  return `
    <div class="pad">
      ${figureHTML(def)}
      <h1>${esc(def.name)}</h1>
      <div class="row gap">
        <span class="pill pill-blue">${esc(difficultyLabel(def))}</span>
        <span class="pill">${def.equipment.map(q => EQUIPMENT_LABEL[q]).join(', ')}</span>
      </div>

      ${(() => {
        const kit = kitFor(def.id);
        if (!kit) return '';
        return `<div class="card kit-card">
          <h3>${kit.machine ? 'Machine' : 'No machine needed'}</h3>
          <strong>${esc(kit.machine || kit.kit)}</strong>
          <p class="muted small">${kit.machine ? esc(kit.kit) + ' · ' : ''}${esc(kit.zone)}</p>
          ${kit.varies ? `<p class="warn small">${esc(kit.varies)}</p>` : ''}
        </div>`;
      })()}

      <div class="card">
        <h3>Where you should feel it</h3>
        <p class="muted small">Highlighted on the body and in the animation above.</p>
        ${muscleMapHTML(def)}
      </div>

      ${tech ? `<div class="card">
        <h3>Grip and angles</h3>
        <h4>GRIP</h4><p>${esc(tech.grip)}</p>
        <h4>ANGLES</h4><ul class="bullets">${tech.angles.map(a => `<li>${esc(a)}</li>`).join('')}</ul>
        ${tech.footPosition ? `<h4>FEET</h4><p>${esc(tech.footPosition)}</p>` : ''}
        ${tech.machineSetup ? `<h4>MACHINE SET-UP</h4><p>${esc(tech.machineSetup)}</p>` : ''}
        <div class="accent-card"><p><strong>🔑 ${esc(tech.keyCue)}</strong></p></div>
      </div>` : ''}

      <div class="card"><h3>Why this is in your programme</h3><p>${esc(def.why)}</p></div>
      <div class="card"><h3>Set-up and body position</h3>
        <ul class="bullets">${def.setup.map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>
      <div class="card"><h3>How to perform it</h3>
        <ol class="numbered">${def.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol></div>
      <div class="card"><h3>Common mistakes</h3>
        <ul class="bullets danger-bullets">${def.mistakes.map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>
      <div class="card"><h3>Breathing</h3><p>${esc(def.breathing)}</p></div>

      <div class="card">
        <h3>Your history</h3>
        ${record ? `<p><strong>🏆 Best: ${fmtWeight(record.weight)} × ${record.reps}</strong>
          <span class="muted tiny">${fmtShortDate(record.date)}</span></p>` : ''}
        ${history.length ? history.slice(0, 6).map(h => `
          <div class="history-row">
            <span class="muted tiny">${fmtShortDate(h.session.date)}
              ${h.session.historical ? '<span class="pill pill-warn">Previous records</span>' : ''}</span>
            <strong>${esc(Store.summaryLine(h.log))}</strong>
            ${h.log.notes ? `<span class="muted tiny">${esc(h.log.notes)}</span>` : ''}
          </div>`).join('') : '<p class="muted small">No records yet. Your first session will set the baseline.</p>'}
        ${def.loadNote ? `<p class="muted small">ℹ ${esc(def.loadNote)}</p>` : ''}
      </div>

      <div class="card">
        ${def.easier.length ? `<h3>If it is too hard</h3>
          <ul class="bullets">${def.easier.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
        ${def.alternatives.length ? `<h3>If the machine is taken</h3>
          <ul class="bullets">${def.alternatives.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
      </div>
    </div>`;
};

function difficultyLabel(def) {
  if (def.pattern === 'hinge') return def.equipment.includes('barbell') ? 'Advanced' : 'Intermediate';
  if (def.pattern === 'squat') {
    return def.equipment.includes('machine') || def.equipment.includes('smithMachine')
      ? 'Beginner friendly' : 'Intermediate';
  }
  if (def.pattern === 'horizontalPush' && def.equipment.includes('barbell')) return 'Intermediate';
  return 'Beginner friendly';
}

App.screens.history = function () {
  return `
    <div class="pad">
      ${Store.sessions().map(s => `
        <button class="card list-row" data-action="nav" data-screen="session" data-id="${esc(s.id)}" data-title="${esc(s.title)}">
          <div class="grow">
            <strong>${esc(s.title)}</strong>
            ${s.historical ? '<span class="pill pill-warn">Previous records</span>' : ''}
            <span class="muted tiny">${fmtLongDate(s.date)}</span>
            <span class="muted small">${s.exercises.length} exercises · ${Math.round(Store.sessionVolume(s))} kg total</span>
          </div><span class="muted">›</span></button>`).join('') ||
        '<div class="empty">No sessions yet.</div>'}
    </div>`;
};

App.screens.session = function (params) {
  const s = Store.sessions().find(x => x.id === params.id);
  if (!s) return '<div class="pad">Not found</div>';
  return `
    <div class="pad">
      <div class="card">
        <p class="muted tiny">${fmtLongDate(s.date)}</p>
        ${s.historical ? '<span class="pill pill-warn">Imported from your previous records</span>' : ''}
        ${s.note ? `<p class="muted">${nl2br(s.note)}</p>` : ''}
        <p class="muted tiny">${s.durationMinutes ? '⏱ ' + s.durationMinutes + ' min · ' : ''}${Math.round(Store.sessionVolume(s))} kg total</p>
      </div>
      ${s.exercises.map(log => `
        <div class="card">
          <strong>${esc(log.displayName)}</strong>
          ${log.equipmentNote ? `<p class="blue tiny">${esc(log.equipmentNote)}</p>` : ''}
          ${log.sets.map((set, i) => `<div class="row space">
            <span class="muted small">Set ${i + 1}</span>
            <span>${set.weight > 0 ? fmtWeight(set.weight) + ' × ' + set.reps : set.reps + ' reps'}
            ${set.rir !== null && set.rir !== undefined ? '<span class="pill pill-blue">RIR ' + set.rir + '</span>' : ''}</span>
          </div>`).join('')}
          ${log.notes ? `<p class="muted tiny">${nl2br(log.notes)}</p>` : ''}
        </div>`).join('')}
      ${s.cardio ? `<div class="card"><h3>Cardio</h3>
        <strong>${esc(s.cardio.modality)} · ${s.cardio.minutes} min</strong>
        <p class="muted small">${[s.cardio.distanceKm ? s.cardio.distanceKm + ' km' : null,
          s.cardio.speedKmh ? s.cardio.speedKmh + ' km/h' : null,
          s.cardio.inclinePercent ? s.cardio.inclinePercent + '% incline' : null,
          s.cardio.averageHeartRate ? s.cardio.averageHeartRate + ' bpm' : null]
          .filter(Boolean).join(' · ')}</p></div>` : ''}
      <button class="link danger center" data-action="delete-session" data-id="${esc(s.id)}">Delete this session</button>
    </div>`;
};

App.screens.schedule = function () {
  const next = Store.nextTemplate();
  return `
    <div class="pad">
      <p class="muted">No fixed gym days. Go whichever days suit you and the app serves the next
        session in the rotation, so the balance between upper, lower and full body stays right
        however the week falls.</p>

      <div class="card">
        <h3>Sessions a week</h3>
        <div class="choice-row">
          ${[2, 3, 4, 5].map(n => `<button class="choice${Store.weeklyTarget === n ? ' on' : ''}"
            data-action="weekly-target" data-value="${n}">${n}</button>`).join('')}
        </div>
        <p class="muted small">A target, not a rule. Three is enough for what you are after; four
          moves things along a little faster if the week allows it. Five only works if you are
          sleeping and eating well, and two still holds what you have built.</p>
      </div>

      <div class="card">
        <h3>The cycle</h3>
        ${Store.rotation.map((id, i) => {
          const t = Store.template(id);
          if (!t) return '';
          return `
          <div class="row space">
            <div class="grow"><strong>${i + 1}. ${esc(t.name)}</strong>
              <span class="muted tiny">${esc(t.subtitle)}</span></div>
            ${next.id === id ? '<span class="muted small accent">next</span>' : ''}
          </div>`;
        }).join('')}
        <hr>
        <p class="muted small">It repeats. Train three times a week and each muscle group gets worked
          about twice; four times and a little more. Training two days running is fine when the
          halves differ — upper after lower — and the app moves the cycle around for you when
          they do not.</p>
      </div>

      <div class="card">
        <h3>Start the cycle at</h3>
        <p class="muted small">Only if the app has lost track, or you did a session somewhere else.</p>
        <div class="choice-row">
          ${Store.rotation.map(id => {
            const t = Store.template(id);
            return t ? `<button class="choice${next.id === id ? ' on' : ''}"
              data-action="rotation-start" data-value="${id}">${esc(t.name)}</button>` : '';
          }).join('')}
        </div>
      </div>
    </div>`;
};

/* ---------------- Progress ---------------- */

App.screens.progress = function () {
  setTimeout(() => App.fillPhotos(), 0);
  const profile = Store.profile;
  const raw = Store.weightSeries();
  const trend = Store.weightTrend();
  const change = Store.weeklyWeightChange();
  const records = Store.personalRecords();
  const month = new Date();
  month.setDate(1); month.setHours(0, 0, 0, 0);
  const monthSessions = Store.completedSessions().filter(s => new Date(s.date) >= month);
  const monthVolume = monthSessions.reduce((n, s) => n + Store.sessionVolume(s), 0);
  const monthCardio = Store.cardioLogs().filter(c => new Date(c.date) >= month).reduce((n, c) => n + c.minutes, 0);
  const avgSteps = Math.round(Store.stepsLast7Days().reduce((n, p) => n + p.value, 0) / 7);

  const measureTile = (label, key) => {
    const latest = Store.latestMeasurement(key);
    return `<div class="tile"><strong class="${latest ? 'blue' : 'muted'}">${latest ? latest.value.toFixed(1) + ' cm' : '—'}</strong>
      <span>${label}</span>${latest ? `<span class="muted tiny">${fmtShortDate(latest.date)}</span>` : ''}</div>`;
  };

  const measurements = Store.measurements();
  let comparison = '';
  if (measurements.length >= 2) {
    const newest = measurements[0], oldest = measurements[measurements.length - 1];
    const lines = [['waistCm', 'Waist'], ['chestCm', 'Chest'], ['armCm', 'Arms'], ['thighCm', 'Thighs']]
      .map(([key, label]) => (newest[key] && oldest[key])
        ? label + ' ' + (newest[key] - oldest[key] >= 0 ? '+' : '') + (newest[key] - oldest[key]).toFixed(1) + ' cm'
        : null).filter(Boolean);
    if (lines.length) {
      comparison = `<hr><p class="muted tiny">Since ${fmtShortDate(oldest.date)}</p>
        ${lines.map(l => `<p>${esc(l)}</p>`).join('')}`;
    }
  }

  const exerciseOptions = DATA.exercises.filter(e => !e.primary.includes('cardio'));
  const selected = App.view.params.exerciseID || 'machine_chest_press';
  const strengthHistory = Store.history(selected)
    .filter(h => Store.topSet(h.log))
    .sort((a, b) => new Date(a.session.date) - new Date(b.session.date));
  const strengthPoints = strengthHistory.map(h => ({ date: new Date(h.session.date), value: Store.topSet(h.log).weight }));

  return `
    <div class="pad">
      <div class="card">
        <div class="row space"><h3>Weight</h3>
          <button class="link accent" data-action="log-weight">+ log</button></div>
        <p class="muted small">Judge the trend, not single days.</p>
        <div class="tiles two">
          <div class="tile"><strong>${fmtWeight(profile.currentWeightKg)}</strong><span>Now</span></div>
          <div class="tile"><strong class="${profile.targetWeightKg ? 'blue' : 'muted'}">${profile.targetWeightKg ? fmtWeight(profile.targetWeightKg) : '—'}</strong>
            <span>Target</span>${profile.targetWeightKg ? `<span class="muted tiny">${Math.abs(profile.currentWeightKg - profile.targetWeightKg).toFixed(1)} kg to go</span>` : '<span class="muted tiny">set it in Profile</span>'}</div>
        </div>
        ${raw.length >= 2 ? lineChartSVG([
            { points: raw, colour: 'rgba(255,255,255,0.4)', type: 'points' },
            { points: trend, colour: ACCENT, type: 'line' }
          ], { target: profile.targetWeightKg })
          : '<p class="muted small">Log your weight a few times and the trend line appears here.</p>'}
        ${change !== null ? `<p class="${change <= 0 ? 'accent' : 'warn'} strong small">Weekly average ${change >= 0 ? '+' : ''}${change.toFixed(2)} kg vs the week before.</p>` : ''}
        <details><summary>Why the number jumps around</summary>
          <p class="muted small">${nl2br(TEXT.fluctuation)}</p></details>
      </div>

      <div class="card">
        <h3>Measurements</h3>
        <p class="muted small">Often more telling than the scale.</p>
        <div class="tiles two">
          ${measureTile('Waist', 'waistCm')}${measureTile('Chest', 'chestCm')}
          ${measureTile('Arms', 'armCm')}${measureTile('Thighs', 'thighCm')}
        </div>
        ${comparison}
        <button class="btn ghost" data-action="measure-sheet">Add measurements</button>
      </div>

      <div class="card">
        <h3>Strength progression</h3>
        <select id="strength-pick">
          ${exerciseOptions.map(e => `<option value="${esc(e.id)}"${e.id === selected ? ' selected' : ''}>${esc(e.name)}</option>`).join('')}
        </select>
        ${strengthPoints.length >= 2
          ? lineChartSVG([{ points: strengthPoints, colour: ACCENT, type: 'line' }], {})
          : `<p class="muted small">${strengthPoints.length === 1
              ? 'One session logged so far: ' + fmtWeight(strengthPoints[0].value) + ' top set. The chart appears from the second session.'
              : 'No loaded sets recorded for this exercise yet.'}</p>`}
        ${strengthHistory.slice().reverse().slice(0, 5).map(h => `
          <div class="row space"><span class="muted tiny">${fmtShortDate(h.session.date)}
            ${h.session.historical ? '<span class="pill pill-warn">Previous</span>' : ''}</span>
            <span>${esc(Store.summaryLine(h.log))}</span></div>`).join('')}
      </div>

      <div class="card">
        <h3>Personal records</h3>
        ${records.length ? records.map(r => `<div class="row space"><span>${esc(r.name)}</span>
          <strong class="accent">${fmtWeight(r.weight)} × ${r.reps}</strong></div>`).join('')
          : '<p class="muted small">No records yet.</p>'}
      </div>

      <div class="card">
        <h3>Progress photos</h3>
        <p class="muted small">Same light, same spot, same time of day.</p>
        <div class="row gap">
          <select id="photo-pose"><option>Front</option><option>Side</option><option>Back</option></select>
          <button class="btn ghost" data-action="add-photo">Add photo</button>
        </div>
        <input type="file" accept="image/*" id="photo-file" class="hidden">
        <div id="photo-strip"></div>
      </div>

      <div class="card">
        <h3>This month</h3>
        <div class="tiles two">
          <div class="tile"><strong>${monthSessions.length}</strong><span>Sessions</span></div>
          <div class="tile"><strong class="blue">${Math.round(monthVolume)} kg</strong><span>Weight moved</span></div>
          <div class="tile"><strong class="blue">${monthCardio} min</strong><span>Cardio</span></div>
          <div class="tile"><strong>${avgSteps}</strong><span>Avg steps/day</span></div>
        </div>
      </div>
    </div>`;
};

/* ---------------- Activity ---------------- */

App.screens.activity = function () {
  const profile = Store.profile;
  const today = Store.activityDay();
  const steps = Store.stepsLast7Days();
  const logs = Store.cardioLogs();

  return `
    <div class="pad">
      <div class="card">
        <div class="row space"><h3>Daily movement</h3>
          <button class="link accent" data-action="steps-sheet">edit</button></div>
        <p class="big">${today.steps} <span class="muted small">/ ${profile.stepGoal} steps</span></p>
        <div class="bar"><span style="width:${Math.min(100, today.steps / profile.stepGoal * 100)}%"></span></div>
        <div class="tiles two">
          <div class="tile"><strong class="blue">${today.activeMinutes}</strong><span>Active minutes</span></div>
          <div class="tile"><strong class="blue">${(today.steps * 0.0008).toFixed(1)} km</strong><span>Rough distance</span>
            <span class="muted tiny">about 0.8 m per step</span></div>
        </div>
        <p class="muted small">${today.steps < profile.stepGoal
          ? (profile.stepGoal - today.steps) + ' steps to go — roughly ' + Math.round((profile.stepGoal - today.steps) / 110) + ' minutes of walking.'
          : 'Step goal reached. For a desk job this matters as much as the gym sessions.'}</p>
      </div>

      <div class="card">
        <h3>Last 7 days</h3>
        ${barChartSVG(steps, { target: profile.stepGoal })}
        <p class="muted tiny">Dashed line is your ${profile.stepGoal}-step goal.</p>
      </div>

      <div class="card">
        <div class="row space"><h3>Cardio</h3>
          <button class="link accent" data-action="cardio-sheet">+ log</button></div>
        <p class="muted small">${Store.cardioMinutesThisWeek()} min this week</p>
        ${logs.length ? logs.slice(0, 5).map(c => `
          <div class="row space top">
            <div class="grow"><strong>${esc(c.modality)}</strong>
              <span class="muted tiny">${fmtShortDate(c.date)}${c.distanceKm ? ' · ' + c.distanceKm + ' km' : ''}${c.speedKmh ? ' · ' + c.speedKmh + ' km/h' : ''}${c.inclinePercent ? ' · ' + c.inclinePercent + '%' : ''}${c.averageHeartRate ? ' · ' + c.averageHeartRate + ' bpm' : ''}</span>
            </div><strong class="accent">${c.minutes} min</strong>
          </div>`).join('') : '<p class="muted small">Nothing logged yet. Cardio goes at the end of your lifting sessions.</p>'}
        <details><summary>Incline walking or running?</summary>
          <p class="muted small">${nl2br(TEXT.inclineVsRun)}</p></details>
      </div>

      <button class="card list-row" data-action="nav" data-screen="pelvic" data-title="Pelvic floor">
        <div class="grow">
          <strong>Pelvic floor</strong>
          <span class="muted tiny">${Store.pelvicToday()} of ${PELVIC_PROTOCOL.sessionsPerDay} sessions today${Store.pelvicStreak() > 1 ? ' · ' + Store.pelvicStreak() + '-day streak' : ''}</span>
          <span class="muted small">Two and a half minutes. Trainable like any other muscle, and almost nobody trains it.</span>
        </div>
        <span class="muted">›</span>
      </button>

      <div class="card">
        <h3>Massage chair</h3>
        <p class="muted small">Relax &amp; Recover zone, 10 minutes a programme. Logged at the end of a session.</p>
        <p class="big blue">${Store.massageMinutesThisWeek()} <span class="muted small">min this week</span></p>
        ${Store.massageSessions().length
          ? Store.massageSessions().slice(0, 4).map(m => `
              <div class="row space"><span class="muted small">${fmtShortDate(m.date)}</span>
                <span>${esc((MASSAGE_PROGRAMS.find(p => p.id === m.program) || {}).name || 'Massage')} · ${m.minutes} min</span>
              </div>`).join('')
          : '<p class="muted small">Nothing logged yet.</p>'}
        <details><summary>Does it actually help?</summary>
          <p class="muted small">${nl2br(MASSAGE_NOTE)}</p></details>
      </div>

      <div class="card">
        <h3>Mobility and posture</h3>
        <p class="muted small">5–10 minutes, any day, especially non-gym days.</p>
        ${DATA.mobility.map(r => `
          <button class="list-row" data-action="nav" data-screen="mobility" data-id="${esc(r.id)}" data-title="${esc(r.name)}">
            <div class="grow"><strong>${today.mobilityDone.includes(r.id) ? '✓ ' : '○ '}${esc(r.name)}</strong>
              <span class="muted tiny">${r.minutes} min · ${r.steps.length} movements</span></div>
            <span class="muted">›</span></button>`).join('')}
      </div>

      <div class="card">
        <h3>Sitting all day</h3>
        <p class="muted small">${nl2br(TEXT.sitting)}</p>
      </div>
    </div>`;
};

App.screens.mobility = function (params) {
  const routine = DATA.mobility.find(r => r.id === params.id);
  if (!routine) return '<div class="pad">Not found</div>';
  return `
    <div class="pad">
      <div class="card">
        <span class="pill pill-accent">${routine.minutes} minutes</span>
        <p class="muted">${esc(routine.why)}</p>
      </div>
      <div class="card">
        <h3>Routine</h3>
        <ol class="numbered">${routine.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
      </div>
      <button class="btn primary" data-action="mobility-done" data-id="${esc(routine.id)}">Mark routine as done</button>
    </div>`;
};

/* ---------------- Pelvic floor ---------------- */

App.screens.pelvic = function () {
  const t = PelvicTrainer;

  if (t.state && t.state.done) {
    return `
      <div class="pad center-stack">
        <p class="big-check">✓</p>
        <h1>Session done</h1>
        <p class="muted center">${Store.pelvicToday()} of ${PELVIC_PROTOCOL.sessionsPerDay} today.
          ${Store.pelvicToday() >= PELVIC_PROTOCOL.sessionsPerDay
            ? 'That is the day covered.'
            : 'Fit the next one in whenever — sitting at a desk works fine.'}</p>
        <div class="card">
          <h3>How was the hold?</h3>
          <p class="muted small">This sets the length next time. Right now: ${Store.profile.pelvicHold}s.</p>
          <div class="choice-row">
            <button class="choice" data-action="pelvic-rate" data-value="easy">Easy</button>
            <button class="choice on" data-action="pelvic-rate" data-value="ok">About right</button>
            <button class="choice" data-action="pelvic-rate" data-value="hard">Too hard</button>
          </div>
        </div>
      </div>`;
  }

  if (t.state) {
    const squeezing = t.state.phase === 'squeeze' && t.state.block !== 'gap';
    const radius = 92;
    const circumference = 2 * Math.PI * radius;
    const fraction = squeezing ? t.progress() : 1 - t.progress();
    return `
      <div class="pad center-stack">
        <p class="eyebrow ${squeezing ? 'accent' : 'muted'}">${esc(t.counter())}</p>
        <div class="timer">
          <svg viewBox="0 0 200 200">
            <circle cx="100" cy="100" r="${radius}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="13"/>
            <circle id="pelvic-ring" cx="100" cy="100" r="${radius}" fill="none"
                    stroke="${squeezing ? ACCENT : ACCENT2}" stroke-width="13" stroke-linecap="round"
                    transform="rotate(-90 100 100)"
                    stroke-dasharray="${circumference}"
                    stroke-dashoffset="${circumference * (1 - fraction)}"/>
          </svg>
          <div class="timer-text">
            <strong id="pelvic-count">${Math.ceil(t.remaining())}</strong>
            <span id="pelvic-label">${esc(t.label())}</span>
          </div>
        </div>
        <p class="center muted" id="pelvic-sub">${esc(t.subLabel())}</p>
        <div class="row gap">
          <button class="btn ghost" data-action="pelvic-pause">${t.paused ? 'Resume' : 'Pause'}</button>
          <button class="btn ghost" data-action="pelvic-stop">Stop</button>
        </div>
        <p class="muted tiny center">Breathe normally. Nothing should move on the outside —
          not the glutes, not the stomach, not the thighs.</p>
      </div>`;
  }

  const week = Store.pelvicLast7Days();
  return `
    <div class="pad">
      <div class="card">
        <div class="row space">
          <div class="grow">
            <h3>Today</h3>
            <p class="big">${Store.pelvicToday()} <span class="muted small">/ ${PELVIC_PROTOCOL.sessionsPerDay} sessions</span></p>
          </div>
          ${Store.pelvicStreak() > 1 ? `<div class="right"><strong class="accent">${Store.pelvicStreak()}</strong>
            <span class="muted tiny">day streak</span></div>` : ''}
        </div>
        <div class="bar"><span style="width:${Math.min(100, Store.pelvicToday() / PELVIC_PROTOCOL.sessionsPerDay * 100)}%"></span></div>
        <button class="btn primary" data-action="pelvic-start">START A SESSION · ${Store.profile.pelvicHold}s HOLDS</button>
        <p class="muted tiny center">About two and a half minutes. Sitting, standing or lying all work.</p>
      </div>

      <div class="card">
        <h3>Last 7 days</h3>
        ${barChartSVG(week, { target: PELVIC_PROTOCOL.sessionsPerDay })}
        <p class="muted small">Three short sessions a day beats one long one. Give it eight to twelve weeks
          before you judge whether it is working — it is a muscle, and muscles take that long.</p>
      </div>

      <div class="card">
        <h3>Finding the right muscles</h3>
        <ul class="bullets">${PELVIC_FIND.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      </div>

      <div class="card">
        <h3>The session</h3>
        <ol class="numbered">
          <li><strong>Slow holds</strong> — squeeze and lift, hold ${Store.profile.pelvicHold} seconds,
            then let go completely for the same time. ${PELVIC_PROTOCOL.slowReps} reps. This builds endurance.</li>
          <li><strong>Thirty seconds off.</strong></li>
          <li><strong>Quick flicks</strong> — one second on, one second off, ${PELVIC_PROTOCOL.quickReps} reps.
            This builds the fast response you need the moment an urge arrives.</li>
        </ol>
        <p class="muted small">The app counts you through both blocks with a sound and a buzz at each change,
          so you can do it with the phone in your pocket.</p>
      </div>

      <div class="card">
        <h3>Common mistakes</h3>
        <ul class="bullets danger-bullets">${PELVIC_MISTAKES.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      </div>

      <div class="card">
        <h3>When an urge hits</h3>
        <ol class="numbered">${PELVIC_URGE.map(x => `<li>${esc(x)}</li>`).join('')}</ol>
      </div>

      <div class="card">
        <h3>Evening habits</h3>
        <p class="muted small">Be honest with yourself here — these often matter more than the exercises.</p>
        ${NIGHT_HABITS.map(h => `
          <div class="history-row">
            <strong>${esc(h.title)}</strong>
            <span class="muted small">${esc(h.detail)}</span>
          </div>`).join('')}
      </div>

      <div class="card warn-card">
        <h3>Worth saying</h3>
        <p class="small">${esc(PELVIC_CAVEAT)}</p>
      </div>
    </div>`;
};

/* ---------------- Nutrition ---------------- */

App.screens.nutrition = function () {
  const profile = Store.profile;
  const day = Store.nutritionDay();
  const protein = Store.dayProtein(day);

  return `
    <div class="pad">
      <div class="card">
        <h3>Protein today</h3>
        <p class="muted small">Target ${Math.round(profile.proteinGoalG)} g — about 1.8 g per kg of bodyweight.</p>
        <p class="big">${Math.round(protein)} <span class="muted small">/ ${Math.round(profile.proteinGoalG)} g</span></p>
        <div class="bar"><span style="width:${Math.min(100, protein / profile.proteinGoalG * 100)}%"></span></div>
        <p class="muted small">${protein < profile.proteinGoalG
          ? Math.round(profile.proteinGoalG - protein) + ' g to go. This is the one nutrition number worth tracking — it is what keeps muscle while you lose fat.'
          : 'Target hit.'}</p>
        ${profile.calorieTargetEnabled ? `<hr><div class="row space"><span class="muted">Calories</span>
          <strong>${Store.dayCalories(day)} / ${profile.calorieTarget} kcal</strong></div>` : ''}
      </div>

      <div class="card">
        <h3>Water</h3>
        <p class="big blue">${day.waterML} <span class="muted small">/ ${profile.waterGoalML} ml</span></p>
        <div class="bar blue"><span style="width:${Math.min(100, day.waterML / profile.waterGoalML * 100)}%"></span></div>
        <div class="row gap">
          <button class="btn small-btn blue-btn" data-action="water" data-value="250">+250<span>Glass</span></button>
          <button class="btn small-btn blue-btn" data-action="water" data-value="500">+500<span>Bottle</span></button>
          <button class="btn small-btn blue-btn" data-action="water" data-value="750">+750<span>Large</span></button>
          <button class="btn small-btn ghost" data-action="water" data-value="-250">−</button>
        </div>
      </div>

      <div class="card">
        <div class="row space"><h3>Meals today</h3>
          <button class="link accent" data-action="meal-sheet">+ add</button></div>
        ${day.meals.length ? day.meals.map(m => `
          <div class="row space">
            <div class="grow"><strong>${esc(m.name)}</strong>
              ${m.calories ? `<span class="muted tiny">${m.calories} kcal</span>` : ''}</div>
            <strong class="accent">${Math.round(m.proteinG)} g</strong>
            <button class="link muted" data-action="remove-meal" data-id="${esc(m.id)}">✕</button>
          </div>`).join('') : '<p class="muted small">Nothing logged. Keep it simple — log the protein, not every gram of everything.</p>'}
      </div>

      <div class="card">
        <h3>Protein, last 7 days</h3>
        ${barChartSVG(Store.proteinLast7Days(), { target: profile.proteinGoalG })}
      </div>

      <div class="card">
        <h3>Cheap protein that works</h3>
        <p class="muted small">Tap to log straight away.</p>
        ${DATA.foods.map((f, i) => `
          <button class="list-row" data-action="quick-meal" data-value="${i}">
            <div class="grow"><strong>${esc(f.name)}</strong>
              <span class="muted tiny">${esc(f.portion)} · ${f.calories} kcal</span>
              <span class="muted small">${esc(f.note)}</span></div>
            <strong class="accent">${Math.round(f.proteinG)} g</strong></button>`).join('')}
        <hr>
        <h3>Meal ideas</h3>
        ${DATA.mealIdeas.map((m, i) => `
          <button class="list-row" data-action="quick-idea" data-value="${i}">
            <div class="grow"><strong>${esc(m.slot)}: ${esc(m.name)}</strong>
              <span class="muted tiny">${m.items.map(esc).join(' · ')}</span></div>
            <div class="right"><strong class="accent">${Math.round(m.proteinG)} g</strong>
              <span class="muted tiny">${m.calories} kcal</span></div></button>`).join('')}
      </div>

      <div class="card">
        <h3>How fat loss actually works</h3>
        <p class="muted small">${nl2br(TEXT.deficit)}</p>
        <hr>
        <p><strong>No crash diets, no supplement stacks. At ${Math.round(profile.currentWeightKg)} kg, eating well and lifting three times a week will do more than anything you can buy.</strong></p>
      </div>
    </div>`;
};

/* ---------------- Profile ---------------- */

App.screens.profile = function () {
  const profile = Store.profile;
  const recovery = Store.latestRecovery();

  return `
    <div class="pad">
      <div class="card">
        <h3>Personal</h3>
        <div class="field-row">
          <label>Name<input type="text" data-bind="name" value="${esc(profile.name)}"></label>
          <label>Age<input type="number" inputmode="numeric" data-bind="age" value="${profile.age}"></label>
        </div>
        <div class="field-row">
          <label>Height (cm)<input type="number" inputmode="decimal" data-bind="heightCm" value="${profile.heightCm}"></label>
          <label>Weight (kg)<input type="number" inputmode="decimal" data-bind="currentWeightKg" value="${fmtNumber(profile.currentWeightKg)}"></label>
        </div>
        <p class="muted tiny">BMI ${Store.bmi().toFixed(1)} — a crude number that cannot tell muscle from fat. Use the waist measurement and the photos instead.</p>
        <label>Injuries or limitations<textarea rows="2" data-bind="injuries" placeholder="None">${esc(profile.injuries)}</textarea></label>
        <label>Gym<input type="text" data-bind="gymName" value="${esc(profile.gymName)}"></label>
        ${profile.barWeightKg ? `<p class="muted small">Bench press bar: <strong class="accent">${fmtWeight(profile.barWeightKg)}</strong></p>`
          : '<button class="link accent" data-action="bar-sheet">Set the bench press bar weight</button>'}
      </div>

      <div class="card">
        <h3>Goals</h3>
        <div class="field-row">
          <label>Target weight (kg)<input type="number" inputmode="decimal" data-bind="targetWeightKg" value="${profile.targetWeightKg || ''}" placeholder="optional"></label>
          <label>Protein (g)<input type="number" inputmode="numeric" data-bind="proteinGoalG" value="${Math.round(profile.proteinGoalG)}"></label>
        </div>
        <div class="field-row">
          <label>Water (ml)<input type="number" inputmode="numeric" data-bind="waterGoalML" value="${profile.waterGoalML}"></label>
          <label>Steps<input type="number" inputmode="numeric" data-bind="stepGoal" value="${profile.stepGoal}"></label>
        </div>
        <p class="muted tiny">Recommended from your bodyweight: ${Store.recommendedProtein()} g protein, ${Store.recommendedWater()} ml water.</p>
        <label class="row space"><span>Show the warm-up before lifting</span>
          <input type="checkbox" data-bind-check="showWarmup" ${profile.showWarmup !== false ? 'checked' : ''}></label>
        <label class="row space"><span>Track calories too</span>
          <input type="checkbox" data-bind-check="calorieTargetEnabled" ${profile.calorieTargetEnabled ? 'checked' : ''}></label>
        ${profile.calorieTargetEnabled ? `<label>Calorie target<input type="number" inputmode="numeric" data-bind="calorieTarget" value="${profile.calorieTarget}"></label>` : ''}
      </div>

      <div class="card">
        <h3>Recovery</h3>
        ${recovery ? `<div class="tiles two">
          <div class="tile"><strong class="${readiness(recovery) >= 70 ? 'accent' : (readiness(recovery) >= 45 ? 'blue' : 'warn')}">${readiness(recovery)}</strong><span>Readiness</span><span class="muted tiny">out of 100</span></div>
          <div class="tile"><strong class="blue">${recovery.sleepHours.toFixed(1)} h</strong><span>Sleep</span></div>
        </div>` : '<p class="muted small">Log how you feel and the app adjusts the session — lighter when you are wiped out, full effort when you are fresh.</p>'}
        <button class="btn ghost" data-action="recovery-sheet">Log today's recovery</button>
      </div>

      <div class="card">
        <h3>Security</h3>
        ${Vault.isOn ? `
          <p class="accent strong">🔒 App lock is on</p>
          <p class="muted small">Everything is encrypted on this phone with a key made from your PIN.</p>
          <div class="row space">
            <span class="muted">Lock after</span>
            <span>${Vault.autoLockMinutes() === 0 ? 'Never' : Vault.autoLockMinutes() + ' min in the background'}</span>
          </div>
          <div class="choice-row scroll">
            ${[0, 1, 5, 15, 60].map(m => `<button class="choice${Vault.autoLockMinutes() === m ? ' on' : ''}"
              data-action="autolock" data-value="${m}">${m === 0 ? 'Never' : m + 'm'}</button>`).join('')}
          </div>
          <button class="btn ghost" data-action="lock-now">Lock now</button>
          <button class="btn ghost" data-action="lock-setup">Change PIN</button>
          <button class="link danger center" data-action="lock-off">Turn the lock off</button>
        ` : `
          <p class="muted small">Right now anyone who picks up your unlocked phone can open ZeeGym and read
            your training history, weight and measurements.</p>
          <button class="btn primary" data-action="lock-setup">Turn on the app lock</button>
          <p class="muted tiny">Adds a PIN and encrypts everything stored on this phone, including progress
            photos. No recovery if you forget it, so export a backup first.</p>
        `}
        <details><summary>What is and is not protected</summary>
          <div class="muted small">
            <p><strong>Your data never leaves this phone.</strong> ZeeGym has no account, no server and makes
              no network requests once it has loaded. Nothing is sent to me, to GitHub or to anyone else.</p>
            <p><strong>The code being public does not expose your data.</strong> The GitHub repository holds the
              app, not your training log. Someone opening the public address gets an empty app with their own
              blank storage.</p>
            <p><strong>With the lock on:</strong> history, bodyweight, measurements, notes and photos are
              encrypted (AES-GCM, key stretched from your PIN with PBKDF2). Unreadable without the PIN.</p>
            <p><strong>What a lock cannot do:</strong> protect you while the app is open and unlocked, or stop
              someone who copies the encrypted data off the phone and attacks it offline over days. A longer
              passphrase is the answer to that, not a 6-digit PIN.</p>
            <p><strong>Backups are plain text.</strong> An exported backup file is not encrypted — keep it
              somewhere you trust.</p>
          </div>
        </details>
      </div>

      <div class="card">
        <h3>Data</h3>
        <p class="muted small">Everything is stored on this phone only. There is no account and no server.
          Export a backup before clearing Safari data or changing phones.</p>
        <button class="btn ghost" data-action="export">Export a backup</button>
        <button class="btn ghost" data-action="import">Restore from a backup</button>
        <input type="file" accept="application/json" id="import-file" class="hidden">
        <div class="row gap muted tiny">
          <span><strong>${Store.sessions().length}</strong> sessions</span>
          <span><strong>${Store.measurements().length}</strong> measurements</span>
        </div>
        <button class="link danger center" data-action="reset-all">Erase all data</button>
      </div>

      <div class="card">
        <h3>About</h3>
        <p class="muted small">ZeeGym — built around your three-day programme, your previous records and your goal
          of a lean, strong, balanced physique.</p>
        <p class="muted tiny">This is a training tool, not medical advice. If something hurts in a sharp or unusual
          way, stop and get it looked at.</p>
        <p class="muted tiny">Notifications and background step counting are not available to a Home Screen web app
          on iOS, so reminders are not included and steps are entered by hand. The rest-timer sound and vibration
          work while the app is open.</p>
      </div>
    </div>`;
};

/* ---------------- Onboarding ---------------- */

App.screens.onboarding = function () {
  return `
    <div class="pad onboarding">
      <h1>Your programme is ready</h1>
      <p class="muted">Three sessions a week, built around a lean and balanced physique rather than bulk.
        Your previous gym records are already loaded as history.</p>

      <div class="card">
        <p><strong class="accent">Tuesday</strong> — Upper body: chest, back, shoulders, arms</p>
        <p><strong class="accent">Thursday</strong> — Lower body: the area your old routine neglected</p>
        <p><strong class="accent">Fri or Sun</strong> — Full body: different angles, no repeated workload</p>
      </div>

      <p class="muted small">A few questions so the weights and nutrition targets fit you, not an average.</p>

      <div class="card">
        <h3>You</h3>
        <div class="field-row">
          <label>Name<input type="text" id="o-name" value="Zaheer"></label>
          <label>Age<input type="number" inputmode="numeric" id="o-age" value="25"></label>
        </div>
        <div class="field-row">
          <label>Height (cm)<input type="number" inputmode="decimal" id="o-height" value="180"></label>
          <label>Weight (kg)<input type="number" inputmode="decimal" id="o-weight" value="77"></label>
        </div>
        <p class="muted tiny" id="o-protein">140 g protein · 2700 ml water</p>
        <label>Target weight (kg) — optional
          <input type="number" inputmode="decimal" id="o-target" placeholder="leave blank if none"></label>
        <label>Experience<select id="o-experience">
          <option value="beginner">New to the gym</option>
          <option value="returning" selected>Trained before, coming back</option>
          <option value="intermediate">Training consistently</option>
        </select></label>
      </div>

      <div class="card">
        <h3>Health</h3>
        <p class="muted small">Nothing is assumed — write only what applies.</p>
        <label>Injuries, pain or movements you cannot do
          <textarea rows="2" id="o-injuries" placeholder="Leave blank if none"></textarea></label>
        <label>Anything a doctor has told you to avoid
          <textarea rows="2" id="o-medical" placeholder="Leave blank if none"></textarea></label>
        <label>Exercises you dislike<input type="text" id="o-disliked" placeholder="Separate with commas"></label>
        <p class="muted tiny">This app is not a substitute for a doctor or physiotherapist. If anything hurts
          sharply, stop and get it assessed.</p>
      </div>

      <div class="card">
        <h3>Day to day</h3>
        <label>Gym<input type="text" id="o-gym" value="Basic-Fit"></label>
        <label>An average day looks like<select id="o-activity">
          <option selected>Mostly sitting</option>
          <option>Some walking</option>
          <option>On my feet most of the day</option>
        </select></label>
        <p class="label-key">CARDIO YOU WILL ACTUALLY DO</p>
        <div id="o-cardio" class="stack">
          ${['Incline treadmill walk', 'Treadmill run', 'Cycling', 'Elliptical', 'Walking outside'].map((c, i) => `
            <label class="check-row"><input type="checkbox" value="${c}"${i < 2 ? ' checked' : ''}> ${c}</label>`).join('')}
        </div>
      </div>

      <div class="card">
        <h3>Two things to check in the gym</h3>
        <ul class="bullets warn-bullets">
          <li>The bench press bar weight — your old 7.5 kg a side could be 25 kg or 35 kg total.</li>
          <li>Your old 23 kg lateral raise was a machine. Dumbbells start around 5–6 kg per hand.</li>
        </ul>
      </div>

      <button class="btn primary" data-action="finish-onboarding">START TRAINING</button>
    </div>`;
};

/* ---------------- Gym ---------------- */

App.screens.gym = function () { return GymScreens.render(); };
