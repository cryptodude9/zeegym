# ZeeGym — Home Screen web app

Same app as the iOS version, rebuilt to run from your Home Screen with no Mac and no Xcode.

---

## Turning it on

The code is here. Two steps and it is a Home Screen app.

### 1. Make the repo public

GitHub Pages only works on public repos with a free account.

**Settings → General → scroll to Danger Zone → Change repository visibility → Make public.**

### 2. Switch on Pages

**Settings → Pages → Source: Deploy from a branch → Branch: `main` → Folder: `/ (root)` → Save.**

Wait about a minute. The app is then at:

```
https://cryptodude9.github.io/zeegym/
```

Same as you did for `sproochentest`.

---

## Installing on the Home Screen (iPhone)

1. Open `https://cryptodude9.github.io/zeegym/` in **Safari** (not Chrome — only Safari can install on iOS).
2. Tap the **Share** button at the bottom.
3. Scroll down, tap **Add to Home Screen**.
4. Tap **Add**.

---

## What is in it

**Gym Mode** — the interactive trainer:
START MY WORKOUT → overview with estimated duration, exercise count and recommended starting
weights → BEGIN WORKOUT (the clock starts here, not before) → one exercise at a time with an
animated figure that highlights the working muscle, a front/back body map, grip, joint angles,
foot placement, machine set-up, common mistakes and breathing → weight stepper that tells you
whether your change is sensible → START SET → log weight, reps and reps-in-reserve → rest timer
with pause, +15 s, skip, sound and vibration → verdict against last time and "how did it feel"
→ COMPLETE EXERCISE → next → completion summary with records and a comparison.

Leave mid-session and nothing is lost: the Home screen offers RESUME WORKOUT at the exact set
you stopped on.

**Home** · today's session, weekly completion, weight, steps, water, protein, coaching notes.
**Workout** · schedule (editable, Friday/Sunday interchangeable), the three sessions, the full
exercise library, history including your imported records.
**Progress** · weight chart with a 7-day trend, measurements, strength per exercise, personal
records, progress photos with before/after, monthly totals.
**Activity** · steps, cardio log, six mobility routines.
**Nutrition** · protein, water, meals, cheap protein staples, meal ideas.
**Profile** (the ☰ icon on Home) · details, goals, recovery and readiness, backup, erase.

---

## Honest limitations, compared with the native app

- **No notifications.** iOS does not let a Home Screen web app schedule local reminders, so
  there are no workout or stand-up reminders. The rest timer beeps and vibrates while the app
  is open.
- **No Apple Health.** Steps are entered by hand in Activity.
- **No background step counting.**
- **Rest timer:** keeps correct time if you leave the app, because it works from a wall-clock
  end time rather than a running countdown. The sound only fires if the app is open.

Everything else — the programme, the exercise library, grip and angle detail, progression,
coaching, charts, photos — is identical to the iOS version.

---

## Your data

Stored in the browser on your phone only. No account, no server, nothing sent anywhere.

Two things to know:
- Photos live in IndexedDB, everything else in localStorage.
- Clearing Safari website data, or deleting the Home Screen app, deletes it. **Use
  Profile → Export a backup** every few weeks and keep the file or the copied text.

---

## Files

```
index.html              page shell, service-worker registration, install hint
manifest.webmanifest    name, icons, standalone display
sw.js                   offline cache
css/app.css             dark theme
js/data.js              35 exercises, technique detail, programme, mobility, foods (generated
                        from the iOS project — identical content)
js/util.js              formatting, readiness, audio, IndexedDB photos
js/store.js             persistence, progression engine, coaching engine
js/art.js               animated SVG figures, muscle maps, charts
js/gym.js               Gym Mode state machine and screens
js/ui.js                router, events, modals
js/screens.js           all other screens
test.js                 headless test suite (needs Node and `npm install jsdom`)
```

Modular on purpose: adding a feature later means touching one file, not rebuilding.
