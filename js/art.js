/* Animated exercise figures, muscle maps and charts — all hand-drawn SVG,
   so everything works offline with no image downloads. */

const SEGMENT_FOR_MUSCLE = {
  chest: ['torsoUpper'], back: ['torsoUpper'], lats: ['torsoUpper'],
  shoulders: ['shoulder'], rearDelts: ['shoulder'],
  biceps: ['upperArm'], triceps: ['upperArm'],
  core: ['torsoLower'], quads: ['thigh'], hamstrings: ['thigh'],
  glutes: ['hipJoint'], adductors: ['thigh'], calves: ['shin'],
  cardio: [], mobility: []
};

const ACCENT = '#49de80';
const ACCENT2 = '#53bbf9';
const BONE = 'rgba(255,255,255,0.80)';
const IMPLEMENT = '#fabb4a';

function segmentsFor(muscles) {
  const out = new Set();
  (muscles || []).forEach(m => (SEGMENT_FOR_MUSCLE[m] || []).forEach(s => out.add(s)));
  return out;
}

/* ---------- Animated figure ---------- */

class FigureAnimator {
  constructor(container, def) {
    this.container = container;
    this.def = def;
    this.blueprint = DATA.blueprints[def.pattern];
    this.primary = segmentsFor(def.primary);
    this.secondary = new Set([...segmentsFor(def.secondary)].filter(s => !this.primary.has(s)));
    this.phase = 0;
    this.direction = 1;
    this.playing = true;
    this.raf = null;
    this.last = 0;
    this.build();
  }

  colour(segment) {
    if (this.primary.has(segment)) return ACCENT;
    if (this.secondary.has(segment)) return ACCENT2;
    return BONE;
  }

  width(segment) {
    if (this.primary.has(segment)) return 8.5;
    if (this.secondary.has(segment)) return 6.6;
    return 5.5;
  }

  build() {
    const bp = this.blueprint;
    const front = bp.start.frontView;
    const sides = front ? ['a', 'b'] : ['a'];
    let svg = '<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" class="figure-svg">';

    if (bp.support) {
      svg += `<line x1="${bp.support[0][0] * 100}" y1="${bp.support[0][1] * 100}" ` +
             `x2="${bp.support[1][0] * 100}" y2="${bp.support[1][1] * 100}" ` +
             `stroke="rgba(255,255,255,0.16)" stroke-width="4.5" stroke-linecap="round"/>`;
    }

    const segs = [
      ['torsoUpper', 'shoulder', 'mid'],
      ['torsoLower', 'mid', 'hip'],
      ['upperArm', 'shoulder', 'elbow'],
      ['forearm', 'elbow', 'hand'],
      ['thigh', 'hip', 'knee'],
      ['shin', 'knee', 'ankle']
    ];

    sides.forEach(side => {
      // Glow underlay for the worked muscles.
      segs.forEach(([segment]) => {
        if (this.primary.has(segment)) {
          svg += `<line class="glow" data-side="${side}" data-seg="${segment}" ` +
                 `stroke="${ACCENT}" stroke-opacity="0.26" stroke-width="${this.width(segment) * 2.3}" stroke-linecap="round"/>`;
        } else if (this.secondary.has(segment)) {
          svg += `<line class="glow" data-side="${side}" data-seg="${segment}" ` +
                 `stroke="${ACCENT2}" stroke-opacity="0.16" stroke-width="${this.width(segment) * 1.8}" stroke-linecap="round"/>`;
        }
      });
      segs.forEach(([segment]) => {
        svg += `<line class="bone" data-side="${side}" data-seg="${segment}" ` +
               `stroke="${this.colour(segment)}" stroke-width="${this.width(segment)}" ` +
               `stroke-linecap="round"/>`;
      });
      if (this.primary.has('shoulder')) {
        svg += `<circle class="joint-glow" data-side="${side}" data-joint="shoulder" r="7" fill="${ACCENT}" fill-opacity="0.25"/>`;
      }
      svg += `<circle class="joint" data-side="${side}" data-joint="shoulder" r="${this.width('shoulder') * 0.75}" fill="${this.colour('shoulder')}"/>`;
      if (this.primary.has('hipJoint')) {
        svg += `<circle class="joint-glow" data-side="${side}" data-joint="hip" r="7" fill="${ACCENT}" fill-opacity="0.25"/>`;
      }
      svg += `<circle class="joint" data-side="${side}" data-joint="hip" r="${this.width('hipJoint') * 0.72}" fill="${this.colour('hipJoint')}"/>`;
      if (bp.implement) {
        svg += `<line class="implement" data-side="${side}" stroke="${IMPLEMENT}" stroke-width="4" stroke-linecap="round"/>`;
      }
    });

    svg += `<circle class="head" r="5.5" fill="${BONE}"/>`;
    svg += '</svg>';

    this.container.innerHTML = svg;
    this.svg = this.container.querySelector('svg');
    this.update();
  }

  pose() {
    const bp = this.blueprint;
    const t = this.phase;
    const mix = key => [
      bp.start[key][0] + (bp.end[key][0] - bp.start[key][0]) * t,
      bp.start[key][1] + (bp.end[key][1] - bp.start[key][1]) * t
    ];
    const pose = {};
    ['head', 'shoulder', 'hip', 'elbow', 'hand', 'knee', 'ankle'].forEach(k => { pose[k] = mix(k); });
    pose.mid = [(pose.shoulder[0] + pose.hip[0]) / 2, (pose.shoulder[1] + pose.hip[1]) / 2];
    return pose;
  }

  update() {
    if (!this.svg) return;
    const pose = this.pose();
    const map = { torsoUpper: ['shoulder', 'mid'], torsoLower: ['mid', 'hip'],
                  upperArm: ['shoulder', 'elbow'], forearm: ['elbow', 'hand'],
                  thigh: ['hip', 'knee'], shin: ['knee', 'ankle'] };

    const px = (p, side) => (side === 'b' ? (1 - p[0]) : p[0]) * 100;
    const py = p => p[1] * 100;

    this.svg.querySelectorAll('line.bone, line.glow').forEach(node => {
      const seg = node.getAttribute('data-seg');
      const side = node.getAttribute('data-side');
      const pair = map[seg];
      if (!pair) return;
      node.setAttribute('x1', px(pose[pair[0]], side));
      node.setAttribute('y1', py(pose[pair[0]]));
      node.setAttribute('x2', px(pose[pair[1]], side));
      node.setAttribute('y2', py(pose[pair[1]]));
    });

    this.svg.querySelectorAll('circle.joint, circle.joint-glow').forEach(node => {
      const joint = node.getAttribute('data-joint');
      const side = node.getAttribute('data-side');
      node.setAttribute('cx', px(pose[joint], side));
      node.setAttribute('cy', py(pose[joint]));
    });

    this.svg.querySelectorAll('line.implement').forEach(node => {
      const side = node.getAttribute('data-side');
      const x = px(pose.hand, side);
      const y = py(pose.hand);
      node.setAttribute('x1', x);
      node.setAttribute('y1', y - 8);
      node.setAttribute('x2', x);
      node.setAttribute('y2', y + 8);
    });

    const head = this.svg.querySelector('circle.head');
    if (head) { head.setAttribute('cx', px(pose.head, 'a')); head.setAttribute('cy', py(pose.head)); }
  }

  tick(now) {
    if (!this.playing) return;
    if (!this.last) this.last = now;
    const dt = Math.min(64, now - this.last);
    this.last = now;
    // 1.6 s each way, eased.
    this.phase += this.direction * dt / 1600;
    if (this.phase >= 1) { this.phase = 1; this.direction = -1; }
    if (this.phase <= 0) { this.phase = 0; this.direction = 1; }
    this.update();
    this.raf = requestAnimationFrame(this.tick.bind(this));
  }

  start() {
    if (this.raf) return;
    this.playing = true;
    this.last = 0;
    this.raf = requestAnimationFrame(this.tick.bind(this));
  }

  stop() {
    this.playing = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
  }

  toggle() {
    if (this.playing) { this.stop(); } else { this.start(); }
    return this.playing;
  }
}

/* Registry so screens can stop animations when they are replaced. */
const Figures = {
  active: [],
  mount(root) {
    this.stopAll();
    $$('[data-figure]', root || document).forEach(node => {
      const def = Store.exercise(node.getAttribute('data-figure'));
      if (!def || !DATA.blueprints[def.pattern]) return;
      const animator = new FigureAnimator(node, def);
      animator.start();
      this.active.push(animator);
      const button = node.parentElement.querySelector('[data-figure-toggle]');
      if (button) {
        button.onclick = () => {
          const playing = animator.toggle();
          button.textContent = playing ? '❚❚' : '▶';
        };
      }
    });
  },
  stopAll() {
    this.active.forEach(a => a.stop());
    this.active = [];
  }
};

/* ---------- Muscle map ---------- */

const BODY_REGIONS = {
  front: [
    ['shoulders', 10, 17.5, 18, 7.5], ['shoulders', 72, 17.5, 18, 7.5],
    ['chest', 28, 19, 44, 10],
    ['biceps', 7, 26, 14, 10], ['biceps', 79, 26, 14, 10],
    ['core', 33, 30, 34, 14],
    ['quads', 30, 50, 17, 20], ['quads', 53, 50, 17, 20],
    ['adductors', 46, 48, 8, 16],
    ['calves', 31, 74, 14, 16], ['calves', 55, 74, 14, 16]
  ],
  back: [
    ['rearDelts', 10, 17.5, 18, 7.5], ['rearDelts', 72, 17.5, 18, 7.5],
    ['back', 30, 18.5, 40, 9],
    ['lats', 24, 25, 52, 11],
    ['triceps', 7, 26, 14, 11], ['triceps', 79, 26, 14, 11],
    ['glutes', 30, 42, 40, 11],
    ['hamstrings', 30, 55, 17, 17], ['hamstrings', 53, 55, 17, 17],
    ['calves', 31, 74, 14, 16], ['calves', 55, 74, 14, 16]
  ]
};

function bodyMapSVG(side, primary, secondary) {
  const prim = new Set(primary || []);
  const sec = new Set(secondary || []);
  const body = 'rgba(255,255,255,0.10)';
  let svg = '<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" class="bodymap-svg">';
  svg += `<ellipse cx="50" cy="9" rx="14" ry="6" fill="${body}"/>`;
  svg += `<rect x="26" y="16" width="48" height="30" rx="5" fill="${body}"/>`;
  svg += `<rect x="7" y="17" width="15" height="28" rx="6" fill="${body}"/>`;
  svg += `<rect x="78" y="17" width="15" height="28" rx="6" fill="${body}"/>`;
  svg += `<rect x="29" y="46" width="19" height="46" rx="7" fill="${body}"/>`;
  svg += `<rect x="52" y="46" width="19" height="46" rx="7" fill="${body}"/>`;
  (BODY_REGIONS[side] || []).forEach(([muscle, x, y, w, h]) => {
    const isPrimary = prim.has(muscle);
    const isSecondary = sec.has(muscle);
    if (!isPrimary && !isSecondary) return;
    const colour = isPrimary ? ACCENT : ACCENT2;
    svg += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${colour}" ` +
           `fill-opacity="${isPrimary ? 0.85 : 0.45}"${isPrimary ? ` stroke="${colour}" stroke-width="0.8"` : ''}/>`;
  });
  svg += '</svg>';
  return svg;
}

function muscleMapHTML(def) {
  const names = list => (list || []).map(m => MUSCLE_LABEL[m]).join(', ');
  return `
    <div class="musclemap">
      <div class="musclemap-body">
        ${bodyMapSVG('front', def.primary, def.secondary)}
        <span class="musclemap-caption">Front</span>
      </div>
      <div class="musclemap-body">
        ${bodyMapSVG('back', def.primary, def.secondary)}
        <span class="musclemap-caption">Back</span>
      </div>
      <div class="musclemap-legend">
        <div class="legend-row">
          <span class="dot" style="background:${ACCENT}"></span>
          <div><span class="legend-title">Target</span><br><strong>${esc(names(def.primary))}</strong></div>
        </div>
        ${def.secondary.length ? `<div class="legend-row">
          <span class="dot" style="background:${ACCENT2}"></span>
          <div><span class="legend-title">Assisting</span><br><strong>${esc(names(def.secondary))}</strong></div>
        </div>` : ''}
        <p class="muted small">If you feel it somewhere else, check the form notes.</p>
      </div>
    </div>`;
}

function figureHTML(def, showLabels) {
  const bp = DATA.blueprints[def.pattern];
  const names = list => (list || []).map(m => MUSCLE_LABEL[m]).join(', ');
  return `
    <div class="figure-wrap">
      <div class="figure-pills">
        <span class="pill pill-accent">${esc(names(def.primary))}</span>
        ${def.secondary.length ? `<span class="pill pill-blue">also ${esc(names(def.secondary))}</span>` : ''}
      </div>
      <div class="figure-stage" data-figure="${esc(def.id)}"></div>
      <button class="figure-toggle" data-figure-toggle aria-label="Pause animation">❚❚</button>
    </div>
    ${showLabels === false ? '' : `
    <div class="figure-labels">
      <div><span class="label-key">START</span><p>${esc(bp.startLabel)}</p></div>
      <div><span class="label-key">FINISH</span><p>${esc(bp.endLabel)}</p></div>
    </div>`}`;
}

/* ---------- Charts ---------- */

function lineChartSVG(series, options) {
  const opts = options || {};
  const width = 320, height = 150, pad = 24;
  const all = series.flatMap(s => s.points.map(p => p.value));
  if (opts.target) all.push(opts.target);
  if (!all.length) return '<p class="muted">No data yet.</p>';
  let min = Math.min(...all), max = Math.max(...all);
  if (max - min < 1) { min -= 1; max += 1; }
  const span = max - min;
  min -= span * 0.1; max += span * 0.1;

  const times = series.flatMap(s => s.points.map(p => +p.date));
  const tMin = Math.min(...times), tMax = Math.max(...times);
  const x = t => pad + (tMax === tMin ? 0.5 : (t - tMin) / (tMax - tMin)) * (width - pad * 2);
  const y = v => height - pad - (v - min) / (max - min) * (height - pad * 2);

  let svg = `<svg viewBox="0 0 ${width} ${height}" class="chart">`;
  svg += `<line x1="${pad}" y1="${height - pad}" x2="${width - pad}" y2="${height - pad}" stroke="rgba(255,255,255,0.12)"/>`;
  if (opts.target) {
    svg += `<line x1="${pad}" y1="${y(opts.target)}" x2="${width - pad}" y2="${y(opts.target)}" ` +
           `stroke="${ACCENT2}" stroke-opacity="0.6" stroke-dasharray="5 4"/>`;
  }
  series.forEach(s => {
    if (s.type === 'points') {
      s.points.forEach(p => {
        svg += `<circle cx="${x(+p.date)}" cy="${y(p.value)}" r="2.6" fill="${s.colour}" fill-opacity="0.75"/>`;
      });
    } else {
      const d = s.points.map((p, i) => (i ? 'L' : 'M') + x(+p.date) + ' ' + y(p.value)).join(' ');
      svg += `<path d="${d}" fill="none" stroke="${s.colour}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
    }
  });
  svg += `<text x="${pad}" y="14" class="chart-label">${fmtNumber(max)}</text>`;
  svg += `<text x="${pad}" y="${height - 6}" class="chart-label">${fmtNumber(min)}</text>`;
  svg += '</svg>';
  return svg;
}

function barChartSVG(points, options) {
  const opts = options || {};
  const width = 320, height = 150, pad = 22;
  const values = points.map(p => p.value);
  const max = Math.max(opts.target || 0, ...values, 1);
  const barWidth = (width - pad * 2) / points.length * 0.68;
  const step = (width - pad * 2) / points.length;
  let svg = `<svg viewBox="0 0 ${width} ${height}" class="chart">`;
  points.forEach((p, i) => {
    const h = (p.value / max) * (height - pad * 2);
    const x = pad + i * step + (step - barWidth) / 2;
    svg += `<rect x="${x}" y="${height - pad - h}" width="${barWidth}" height="${Math.max(0, h)}" rx="3" ` +
           `fill="${ACCENT}" fill-opacity="0.85"/>`;
    svg += `<text x="${x + barWidth / 2}" y="${height - 7}" class="chart-label" text-anchor="middle">` +
           `${SHORT_DAYS[new Date(p.date).getDay()][0]}</text>`;
  });
  if (opts.target) {
    const ty = height - pad - (opts.target / max) * (height - pad * 2);
    svg += `<line x1="${pad}" y1="${ty}" x2="${width - pad}" y2="${ty}" stroke="${ACCENT2}" ` +
           `stroke-opacity="0.7" stroke-dasharray="5 4"/>`;
  }
  svg += `<line x1="${pad}" y1="${height - pad}" x2="${width - pad}" y2="${height - pad}" stroke="rgba(255,255,255,0.12)"/>`;
  svg += `<text x="${pad}" y="14" class="chart-label">${Math.round(max)}</text>`;
  svg += '</svg>';
  return svg;
}
