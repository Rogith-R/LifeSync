# LifeSync – Smart Personal Life Assistant

LifeSync is a premium, futuristic personal productivity app built with **HTML5, CSS3, Vanilla JavaScript, Chart.js, GSAP, and LocalStorage**. It helps you manage tasks, habits, focus sessions, expenses, moods, and goals from one dashboard — and it now installs on your phone like a native app.

## Features
- **Smart Dashboard**: greeting, live date/time, productivity score, stats, weekly productivity chart, daily progress ring, upcoming activities, today's habits.
- **Task Management**: add/edit/delete tasks, priorities, categories, deadlines, completion, filters (status/priority/category), search, overdue detection.
- **Habit Tracker**: default + custom habits, daily check-ins (tap a habit card to check it off), streaks, weekly performance chart.
- **Focus Mode**: Pomodoro timer (25/5), animated circular timer, start/pause/reset/skip, session tracking.
- **Expense Tracker**: income/expense transactions, categories, balance summary, spending chart, monthly/history list, filter.
- **Mood Tracker**: emoji mood selection, notes, history, weekly mood chart.
- **Goal Tracker**: create goals/objectives, target dates, progress updates, active/completed sections, and a Dashboard ↔ Goals shortcut.
- **Smart Assistant (real AI)**: floating chat panel backed by a server-side AI proxy. It receives a snapshot of your real tasks, habits, focus, expenses, moods and goals, keeps the conversation context, and can propose actions (create a task/habit/goal/expense, complete a task, update a goal). You confirm or reject every write, and you can edit drafts before saving. If no AI key is configured, the assistant clearly reports that instead of faking replies.
- **Smart Notifications**: in-app notification center + toast messages for reminders and actions.
- **Settings/Profile**: personalize name and focus goal, load sample data, export/import a backup, clear local data.
- **Persistence**: all data is saved in browser LocalStorage, including dismissed dashboard recommendations.

## Mobile app experience (PWA)
- **Bottom tab bar** with all 7 sections: Home, Tasks, Habits, Focus, Money, Mood, Goals.
- **Quick-add button (＋)** floats above the tab bar and opens the right form for the current page (task, habit, transaction, or goal).
- **Bottom-sheet forms** that slide up from the bottom, with large touch targets and 16px inputs (prevents iOS zoom).
- **Settings** stays reachable from the avatar pill in the top-right corner.
- **Offline support**: the app shell, styles, scripts, and charts are cached by a service worker, so it opens without internet after the first visit.
- **Installable**: add it to your home screen and it runs full-screen without browser chrome.
- **Home-screen shortcuts**: long-press the installed icon for “Add task”, “Focus”, and “Add expense”.
- **Haptics** on tab switches and completing tasks/habits (supported devices).
- Desktop layout is unchanged: sidebar and full-width dashboard.

## Project Structure
```text
smart_life_assistant/
  index.html
  manifest.webmanifest      # PWA metadata, icons, home-screen shortcuts
  sw.js                     # service worker (offline cache)
  server.js                 # zero-dependency static server + AI proxy
  .env.example              # AI configuration template (copy to .env)
  package.json              # `npm start`
  css/
    style.css               # core/desktop design
    mobile.css              # phone-only app shell overrides
  js/
    app.js
    dashboard.js
    tasks.js
    habits.js
    focus.js
    expenses.js
    mood.js
    goals.js
    assistant.js
  vendor/
    chart.umd.min.js        # bundled locally for offline use
    gsap.min.js
  assets/                   # PWA icons
  README.md
```

## Run it on your computer
Requires [Node.js](https://nodejs.org) (v18+).

```bash
npm start
```

This starts a local server and prints:

```text
Desktop:  http://localhost:5173
Phone:    http://192.168.x.x:5173   (same Wi-Fi)
```

Open the desktop URL. To use another port:

```bash
# PowerShell
$env:PORT=5174; npm start

# macOS / Linux
PORT=5174 npm start
```

You can also just open `index.html` directly, but a server is recommended so the service worker and install prompt work. The AI assistant requires the included Node server (or another host that implements the same `/api/assistant` endpoint); a static-only deployment will show the assistant as unavailable.

## AI Assistant setup
The assistant uses a real AI provider through `server.js`. The API key stays on the server and is never sent to the browser.

1. Copy `.env.example` to `.env` (the `.env` file is ignored by Git).
2. Set your provider key:
   ```ini
   AI_API_KEY=your_key_here
   # Optional (OpenAI-compatible providers):
   AI_BASE_URL=https://api.openai.com/v1
   AI_MODEL=gpt-4o-mini
   AI_TIMEOUT_MS=30000
   ```
3. Restart the server with `npm start`.
4. Open the assistant and check the status line: it should read **AI ready**.

Supported configuration:
- `AI_API_KEY` – required API key.
- `AI_BASE_URL` – any OpenAI-compatible base URL (`/chat/completions` is appended automatically).
- `AI_MODEL` – model name to request (default `gpt-4o-mini`).
- `AI_TIMEOUT_MS` – request timeout in milliseconds (default `30000`).
- `OPENAI_API_KEY` is also accepted as a fallback for `AI_API_KEY`.

The browser calls `GET /api/assistant/status` and `POST /api/assistant`. API routes are never cached by the service worker. If the key is missing, the provider is down, the request times out, or the service is unreachable, the chat shows a clear error and never falls back to simulated replies.

## Use it on your phone
1. Make sure your phone and computer are on the **same Wi-Fi**.
2. Start the server with `npm start` and open the **Phone** URL printed in the terminal.
3. In the browser menu, choose **Add to Home screen** / **Install app**.

> **Important:** installing a PWA requires **HTTPS** on phones. The LAN `http://192.168.x.x` URL is great for testing the layout, but Android/iOS will only offer a real install from an HTTPS URL. Any free static host works — drag the whole folder onto **Netlify Drop**, or deploy to **Vercel**, **GitHub Pages**, or **Cloudflare Pages**. No build step is needed. A static host serves the app and offline mode, but the AI assistant needs the included Node server (or another host exposing the same `/api/assistant` endpoints).

On iPhone, use **Safari → Share → Add to Home Screen**. On Android, use **Chrome → menu → Install app**.

## Updating the app later
There is no build step — edit the files and reload.

- **Deployed site**: upload the changed files again. The service worker fetches fresh files on each launch and keeps the cache as an offline fallback.
- **Local server**: `npm start` serves fresh files with no-cache headers. If you still see an old version, close and reopen the installed app (or hard-refresh the browser).
- **Add a new JS/CSS file?** Add it to `APP_SHELL` in `sw.js` so it is available offline too.
- Keep phone-specific tweaks in `css/mobile.css` so the desktop design in `css/style.css` stays untouched.
- If you ever want a real Play Store / App Store package, the existing folder can be wrapped with **Capacitor** (`npx cap add android`) without rewriting the UI.

## Notes
- No frontend build step is required, and the core app has no runtime dependencies.
- The AI assistant needs the included Node server plus an AI provider key (see **AI Assistant setup**).
- Data is stored locally in your browser (`LocalStorage` key: `lifesync_v1`).
- New accounts start empty. To explore with example data, go to **Settings > Load sample data**.
- To remove all saved data, go to **Settings > Clear all data**.
