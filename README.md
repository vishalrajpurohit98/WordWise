# WordWise

Learn practical English, one word a day: a built-in library of 1,000 workplace words (nearly three years of daily words), grammar lessons, workplace phrases, interview practice, spaced revision, daily reminders, and an optional AI tutor powered by Groq.

WordWise is a static web app. It has no server, so it hosts for free on GitHub Pages, installs like a normal app (PWA), works offline, and uses Google sign-in (Firebase) so each person's progress is private and synced across their devices.

---

## 1. Run it on your computer

You need [Node.js 20 or newer](https://nodejs.org).

```bash
npm install
npm run dev        # opens a dev server at http://localhost:5173
```

Other commands:

| Command | What it does |
|---|---|
| `npm run build` | Builds the finished site into the `site/` folder |
| `npm run preview` | Serves `site/` at http://localhost:4173 (to test install and offline mode) |
| `npm run typecheck` | Checks the TypeScript code |
| `npm test` | Runs the automated tests (sync, accounts, goals, revision, history limits, the word library, Groq calls) |
| `npm run check:words` | Checks the word library for format errors and duplicates, and every built-in quiz question |

---

## 2. Deploy to GitHub Pages

The repository already contains `.github/workflows/deploy.yml`. Every time you push to the `main` branch, GitHub builds the app and publishes it.

### Step 1: Create a GitHub repository

1. Sign in at [github.com](https://github.com) and click **New repository**.
2. Name it, for example `wordwise`. Choose **Public** (GitHub Pages is free for public repositories).
3. Don't add a README or .gitignore (the project already has them). Click **Create repository**.

### Step 2: Upload the code

Unzip the project, open a terminal in the `wordwise` folder and run (replace `YOUR-USERNAME`):

```bash
git init
git add .
git commit -m "First version of WordWise"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/wordwise.git
git push -u origin main
```

> **Not using git?** On the empty repository page, click **uploading an existing file** and drag in everything from the unzipped folder. Make sure the hidden `.github` folder is included (on macOS press Cmd+Shift+. in Finder to show hidden files; on Windows enable View → Hidden items). Without it, nothing gets deployed.

### Step 3: Turn on GitHub Pages

1. In your repository, open **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.

### Step 4: Wait for the first deployment

1. Open the **Actions** tab. A run called "Deploy WordWise to GitHub Pages" starts (if it didn't, click it and choose **Run workflow**).
2. When it shows a green tick (about 1–2 minutes), your app is live at:

   **https://YOUR-USERNAME.github.io/wordwise/**

From now on, every push to `main` updates the site automatically. Installed copies of the app show an "Update" button when a new version is ready.

---

## 3. Daily words and reminders

### A new word every day, no setup needed

WordWise includes **1,000 workplace words**: enough for nearly three years of daily words. The first 366 are advanced (mitigate, contingent, caveat, reconcile, notwithstanding…); the rest cover everyday professional English for meetings, planning, problem solving, people, customers, money, technology and writing. Each has a plain meaning, pronunciation, when to use it (and when not to), five examples (at work, in meetings, in emails, in daily life), synonyms, opposites, common mistakes and a quiz.

- A new word appears the first time you open the app each day (it changes at midnight).
- Words never repeat.
- **Already know a word?** Tap **I know this word** on today's word and you get a different one straight away. To clear many at once, open **Words → Sort new words** and answer *I know it* or *Teach me* for each word (keys: K, L, and Z to undo). Known words are never given as a daily word; the ones you chose to learn are taught first. A word marked by mistake can be brought back from the same screen.
- After all 1,000, or if you prefer, choose **Settings → Daily words → AI-chosen words** to let Groq pick new words.

To add or edit words, change the files in `src/data/library/` (one word per line; the format is described at the top of `words1.ts`), then run `npm run check:words`.

### Daily goal, streak target and weekly summary

- **Daily goal:** one word, one sentence, one revision. The dashboard shows the three parts and ticks them off. If no revision is due that day, that part is already done. Writing a sentence with the day's word, fixing a sentence in **Fix a sentence**, or answering an interview question all count as the sentence.
- **Streak target:** next to the streak you see the next milestone to aim for (3, 7, 14, 30, 60, 100 days and so on) and how many days are left.
- **Weekly summary:** the dashboard shows the week so far, and **Me → Progress** compares it with last week (days the goal was met, days studied, words, revisions, sentences, quiz accuracy). The first time you open the app in a new week, a short recap of last week appears.

### Five sections

The app has five sections, in the side menu on a computer and along the bottom on a phone. Each one shows its screens as tabs at the top:

| Section | Screens |
|---|---|
| **Today** | Overview, Today's word |
| **Words** | My words, Revision, Sort new words |
| **Learn** | Grammar, Phrases |
| **Practise** | AI tutor, Fix a sentence, Interview |
| **Me** | Progress, Settings |

The list is in `src/components/layout/nav.ts`.

### Daily reminders

Open **Settings → Reminders** (or the bell on the dashboard), switch on **Daily reminder**, and choose a time and days.

- **Notifications** appear at your chosen time if you haven't learned today's word yet. Allow notifications when your browser asks.
- Browsers can only show these while WordWise is open or running in the background. For a reminder that always arrives, even when the app is closed, use **Google Calendar** or **Apple / Outlook (.ics)** in the same card to add a repeating calendar reminder.

---

## 4. Connect your Groq key (optional AI features)

Daily words, grammar lessons, phrases, quizzes and revision all work without AI. A Groq key adds the AI tutor, instant sentence correction, interview feedback, new grammar lessons and AI-chosen words.

1. Get a free key at [console.groq.com/keys](https://console.groq.com/keys).
2. Open WordWise, go to **Settings → AI (Groq)**, paste the key and click **Validate and save**.

When you're signed in, the key is saved to your own account, so it works on all your devices. Without an account it's saved in that browser only. It's never included in backups.

---

## 5. Set up Google sign-in (Firebase)

With Firebase connected, everyone signs in with their own Google account. **Each person's words, lessons, chats, progress and Groq key are stored separately**, synced across their devices, and nobody can see anyone else's data. Firebase's free **Spark plan** is enough.

Without Firebase, WordWise still works fully, but without accounts (progress stays in the browser).

### Step 1: Create a Firebase project

1. Go to [console.firebase.google.com](https://console.firebase.google.com) and click **Create a project** (or **Add project**).
2. Enter a name, for example `wordwise`. You can turn off Google Analytics.
3. Click **Create project**, then **Continue**.

### Step 2: Register a web app and copy its config

1. On the project overview, click the **Web** icon (`</>`).
2. Enter a nickname, for example `WordWise web`. Leave "Firebase Hosting" unticked. Click **Register app**.
3. Copy the whole `const firebaseConfig = { … }` block that Firebase shows. You can find it again later in **Project settings (gear icon) → General → Your apps**.

### Step 3: Turn on Google sign-in

1. In the left menu open **Build → Authentication** and click **Get started**.
2. On the **Sign-in method** tab, click **Google**, switch it to **Enable**, choose a **support email**, and click **Save**.

### Step 4: Allow your website to sign in

1. Still in Authentication, open the **Settings** tab → **Authorized domains**.
2. Click **Add domain** and enter your GitHub Pages domain, for example `your-username.github.io` (just the domain, no `https://` or path).
3. `localhost` is already listed, so sign-in also works when you run the app on your computer.

### Step 5: Create the Firestore database

1. Open **Build → Firestore Database** and click **Create database**.
2. Choose a location close to you (for India, `asia-south1 (Mumbai)`). It can't be changed later.
3. Choose **Start in production mode** and click **Create**.

### Step 6: Add the WordWise rules

1. In Firestore, open the **Rules** tab.
2. Delete everything there, paste the contents of `firestore.rules` from this project, and click **Publish**.

These rules let each signed-in user read and write **only their own data** (`users/{their user ID}`). Signed-out visitors and other users are refused, and nobody can list the users.

### Step 7: Give the config to WordWise

Choose **one** of these:

- **Recommended: build it into your site.** In GitHub, open **Settings → Secrets and variables → Actions → New repository secret**. Name it `FIREBASE_CONFIG` and paste the `firebaseConfig = { … }` block as the value. Then re-run the deployment (**Actions → Deploy WordWise to GitHub Pages → Run workflow**). Everyone who opens your site sees the Google sign-in screen straight away.
- **Or paste it in the app:** open WordWise → **Settings → Account and cloud sync**, paste the config and click **Save config**. This only applies to that browser, so you'd repeat it on each device.

### Step 8: Sign in

Open your site and click **Continue with Google**. If you used WordWise before without an account, it asks whether to bring that progress into your account.

- Sign in with the same Google account on your phone, tablet or other computers. Your progress and Groq key appear automatically, and changes sync within seconds.
- Use the avatar in the top-right corner to sign out. On shared computers, tick **Also remove my data from this browser** when signing out.
- **Use without an account** is still available on the sign-in screen. That progress stays in the browser only.

You can see who has signed up in the Firebase console under **Authentication → Users**, and each user's data under **Firestore → users**.

> **Good to know:** Firebase web config values (including `apiKey`) are meant to be public. They identify your project but don't grant access; the Firestore rules decide who can read what.

---

## 6. Install WordWise as an app (PWA)

Open your GitHub Pages address (installing needs `https`, which GitHub Pages provides).

| Device | How to install |
|---|---|
| **Chrome or Edge on a computer** | Click **Install app** in WordWise's top bar, or the install icon at the right end of the address bar |
| **Chrome on Android** | Tap **Install app** in the top bar, or ⋮ menu → **Install app** / **Add to Home screen** |
| **Safari on iPhone / iPad** | Tap **Install app** in the top bar for instructions: Share button → **Add to Home Screen** → **Add** |

The installed app opens full screen with its own icon, works offline (AI features and sync need internet), and offers shortcuts to Today's word, AI Tutor and Revision on long-press.

Note: each browser and installed app keeps its own data. Sign in with Google to share progress between them.

---

## 7. Troubleshooting

| Problem | Fix |
|---|---|
| Site shows 404 after deploying | Settings → Pages → Source must be **GitHub Actions**, and the Actions run must be green. Check the `.github` folder was uploaded. |
| Actions run fails at `npm ci` | Make sure `package-lock.json` was uploaded. |
| "This site isn't allowed to sign in yet" | Add your GitHub Pages domain under Authentication → Settings → Authorized domains (section 5, step 4). |
| "Google sign-in isn't turned on" | Enable the Google provider (section 5, step 3). |
| Sign-in pop-up closes or is blocked | Allow pop-ups for your site. WordWise falls back to a full-page sign-in if pop-ups are blocked. |
| "Firebase refused access" | The Firestore rules weren't published. Repeat section 5, step 6. |
| "No Firestore database was found" | Create the database (section 5, step 5). |
| Sign-in screen doesn't appear after adding the GitHub secret | Re-run the deployment after adding `FIREBASE_CONFIG`, then reload the app (click **Update** if asked). |
| No "Install app" button | Open the https GitHub Pages address (not a local file). On iPhone, use Safari. If already installed, the button is hidden. |
| Changes don't appear after an update | Click **Update** on the notice, or close and reopen the app. |
| "Groq's rate limit was reached" | Free Groq keys have per-minute limits. Wait a moment and try again. |
| No reminder notification | Allow notifications for the site (browser site settings), keep WordWise open or installed, or add the calendar reminder instead. |

---

## Project structure

```
.github/workflows/deploy.yml   GitHub Pages deployment
firestore.rules                Firestore rules to paste into Firebase
firebase.json                  Lets the Firebase CLI deploy rules or run the emulator (optional)
public/                        Manifest and app icons
scripts/build.mjs              Build script (esbuild + Tailwind), creates site/ and the service worker
scripts/sw-template.js         Service worker (offline app shell, update flow)
src/main.tsx                   App entry and routes
src/pages/                     One folder per screen
src/components/                Layout, UI kit, word, chat and grammar components
src/lib/ai/                    Groq calls (groq.ts), central tutor prompt, model selection
src/lib/account.ts             Google sign-in flow and switching to each user's data
src/lib/sync/                  Firebase auth + per-user Firestore sync (loaded only when configured)
src/lib/namespace.ts           Keeps each account's local data separate on shared devices
src/lib/pwa.ts                 Install prompt and service worker registration
src/lib/learning/              Spaced repetition, quizzes, statistics, daily goal, weekly summary
src/lib/chatArchive.ts         Moves old chats to the on-device archive
tests/                         Automated tests (npm test)
src/store/                     Saved learning data (Zustand + localStorage)
src/data/library/              The 1,000-word library (words1–16.ts) and its parser/quiz builder
src/data/                      Grammar lessons, phrases, scenarios
src/lib/reminders.ts           Reminder notifications and calendar export
```

## How it works

- **AI:** the app calls Groq directly from the browser. It reads Groq's live model list, removes non-chat models, and picks the best model for each task (daily word, grammar, tutoring, sentence correction, quizzes). You can override the model in Settings. If a model is retired, another is chosen automatically.
- **Daily word:** comes from the built-in library in a fixed order, so it never repeats and is the same on every device. With AI-chosen words, every word you've seen is sent to the AI so it never repeats one.
- **Revision:** after you mark a word as learned, revisions are due on day 2, 4, 7, 14 and 30. Scoring under 70% repeats that step the next day. Passing the day-30 test marks the word as Mastered.
- **Data:** stored in the browser (localStorage), separately for each account on the device. To keep it small, activity older than about two months is kept as daily totals (streaks, counts and charts are unchanged), and chats not used for two months move to an **Archived** list in the tutor. The archive stays on that device (it is included in backups but not synced); open an archived chat to bring it back. When signed in, it's also stored in Firestore under `users/{uid}`, split into a few documents (each must stay under 1 MB). Changes upload about two seconds after you make them; if two devices changed the same area while offline, the newer change wins. Export/import a JSON backup in Settings; export vocabulary as CSV from the Vocabulary Library.

## Security policy

The built page includes a Content-Security-Policy: it only runs WordWise's own scripts and only connects to Groq, Google sign-in, Firestore and Google Fonts. This protects the Groq key saved in the browser. If you serve sign-in from a custom domain (an `authDomain` that doesn't end in `firebaseapp.com` or `web.app`), set it in the `FIREBASE_CONFIG` secret so the build can allow it. To build without the policy while investigating a problem, run `CSP=off npm run build`.

## Tests

`npm test` runs the automated tests in `tests/` (they use an in-memory stand-in for Firebase, so no account or network is needed). The deployment workflow runs the type check, the word check and the tests before every build.

## Testing sign-in and sync locally (developers)

```bash
npx firebase-tools emulators:start --only auth,firestore --project demo-wordwise
```

On your local WordWise page, run this in the browser console, then reload:

```js
localStorage.setItem("ww-firebase-emulator", "1");
localStorage.setItem("ww-firebase-config", JSON.stringify({ apiKey: "demo-key", authDomain: "demo-wordwise.firebaseapp.com", projectId: "demo-wordwise", appId: "1:1:web:1" }));
```

The emulator shows a fake Google account picker, and enforces `firestore.rules`.
