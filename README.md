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

**Gym Mode** — the interactive trainer, in the order a session actually happens:

1. **Overview** — estimated duration, exercises, sets, recommended starting weights. Pick
   **Full / 45 min / 30 min** before you begin and the session is trimmed from the bottom up,
   so the main lifts survive and only accessories are dropped. It tells you what it left out.
2. **BEGIN** starts the clock and opens the **warm-up**: raise (5 min easy cardio), mobilise
   (drills specific to the day), rehearse (two light sets of the first lift). Every item has
   its own timer. About 9–10 minutes.
3. **One exercise at a time** — which Basic-Fit machine to use and which zone it is in, or
   plainly "no machine" and what to pick up instead; an animated figure with the working
   muscle highlighted; grip, joint angles, foot placement, machine set-up, mistakes, breathing.
4. **Machine taken?** Swap it for something that trains the same thing, or **Do this later** —
   the exercise moves to the end of the queue and you carry on.
5. **Set by set** — weight stepper that says whether your change is sensible, reps, reps in
   reserve, then an automatic rest timer with pause, +15 s and skip.
6. **Wrap-up** — cardio, timed cooldown stretches, and the **massage chair** (Relax & Recover
   zone, 10-minute programmes, with a 10-minute timer).
7. **END SESSION — I'VE LEFT THE GYM** — saves everything. Total gym time is counted from BEGIN
   to that press.

**Going back.** The chevron at the top of Gym Mode steps back one move: to the previous set, the
previous exercise, or out of the finishing screen into the last exercise. The set it returns to is
un-logged so you can enter it again — useful when you tap DONE with the wrong weight on screen.

**Still have time?** The finishing screen lists anything today'''s session has not finished and
anything the 30- or 45-minute version left out. *Resume* picks an exercise up where it stopped,
*+ Add* puts a dropped one back. Either way the session carries on and everything already logged
stays as it is.

**Cut short?** Pause → *Finish early*, pick a reason (gym closing, out of time, tired, injury).
Everything done is kept, the untouched exercises are recorded as owed, and they come back at the
start of your next session of that type — where a shorter session will not drop them.

**No fixed gym days.** Go three or four times a week, whichever days suit you. The programme is a
rotation — Upper, Lower, Full — and each visit picks up the next one in the cycle, so the balance
between them stays right however the week falls. Nothing is ever "missed": a session is only not
done yet. If you trained yesterday, the app brings forward whichever session does not work the
same muscles again, and after two days running it suggests a rest day instead.

**Home** · the next session in the rotation, sessions done this week against your target, weight,
steps, water, protein, coaching notes, anything owed from a cut-short session.
**Workout** · the rotation and where you are in it, sessions per week, the three sessions with
machine names, the exercise library, history.
**Progress** · weight chart with a 7-day trend, measurements, strength per exercise, personal
records, progress photos with before/after, monthly totals.
**Activity** · steps, cardio log, massage-chair log, six mobility routines, and a guided
pelvic-floor trainer (slow holds then quick flicks, with a countdown ring, a daily target and a
streak). The pelvic floor is part of the core and trains like any other muscle.
**Nutrition** · protein, water, meals, cheap protein staples, meal ideas.
**Profile** (the ☰ icon on Home) · details, goals, recovery and readiness, **security**, backup, erase.

---

## Security

The code is public. Your data is not — it never leaves the phone.

**Turn on the app lock** (Profile → Security) and everything stored is encrypted with a key
derived from your PIN:

- AES-GCM 256, key stretched from the PIN with PBKDF2-SHA256, 310,000 iterations, random salt,
  fresh IV on every save
- Covers the training history, bodyweight, measurements, notes **and the progress photos** in
  IndexedDB
- Auto-locks after a set time in the background (never / 1 / 5 / 15 / 60 min), plus Lock now
- Five wrong tries triggers a 30-second pause

What it does **not** do, stated plainly:

- It cannot protect you while the app is open and unlocked.
- A 6-digit PIN stops a person who picks up your phone. It will not stop someone who copies the
  encrypted blob off the phone and grinds at it offline — use a passphrase if that worries you.
- **There is no recovery.** Forget the PIN and the data is gone. Export a backup first.
- Exported backups are plain text. Keep them somewhere you trust.

Other hardening in the app:

- A strict Content-Security-Policy: scripts only from the app's own files, no inline script,
  no external connections of any kind
- Every piece of text you type is escaped before it reaches the page, so a pasted backup or an
  odd exercise note cannot inject markup or script
- Imported backups are shape-checked and unknown fields are discarded
- `referrer: no-referrer`, no analytics, no trackers, no third-party code, no fonts or scripts
  from a CDN

---

## Honest limitations, compared with the native app

- **No notifications.** iOS does not let a Home Screen web app schedule local reminders, so
  there are no workout or stand-up reminders. The rest and step timers beep and vibrate while
  the app is open.
- **Massage chairs** are included with Premium and Ultimate memberships; on Comfort they are a
  small paid add-on. The app never assumes you have access — skip the step if you do not.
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
js/basicfit.js          which machine and which zone per exercise, warm-ups, cooldowns,
                        massage-chair programmes
js/lock.js              PIN lock, AES-GCM encryption, auto-lock
js/pelvic.js            pelvic-floor protocol and guided trainer
js/util.js              formatting, readiness, audio, IndexedDB photos
js/store.js             persistence, progression engine, coaching engine
js/art.js               animated SVG figures, muscle maps, charts
js/gym.js               Gym Mode state machine and screens
js/ui.js                router, events, modals
js/screens.js           all other screens
js/boot.js              start-up (kept separate so no inline script is needed)
test.js                 headless test suite (needs Node and `npm install jsdom`)
```

Modular on purpose: adding a feature later means touching one file, not rebuilding.
