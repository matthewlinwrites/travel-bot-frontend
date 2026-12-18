# Travel Bot

A chat assistant for planning trips. Ask it about a trip; it recommends real places
(pinned on a map) and puts plans on your Google Calendar.

> **Running doc.** This describes what the app can do *today*. Update it in the same
> PR as any change to features or workflows. Last updated: 2026-12-18 (reminders).

| Repo | What's in it |
| --- | --- |
| [travel-bot-frontend](https://github.com/matthewlinwrites/travel-bot-frontend) (this repo) | React + TypeScript + Vite + Tailwind UI |
| [travel-bot-backend](https://github.com/matthewlinwrites/travel-bot-backend) | FastAPI API, LLM tool calling, Google integrations, database |

## What it can do

**Accounts**
- Register and log in with email and password (JWT sessions).
- Settings page: display name, preferred language, travel style, iCal URL. *(These are
  saved, but the assistant doesn't use them yet.)*

**Conversations**
- Multiple chat threads in a sidebar: create, rename, delete. The most recent one opens
  on login.
- New threads are titled automatically by the LLM from the first message
  (e.g. "Japan: Tokyo, Kyoto | Dec 26 - Jan 4").
- Replies stream in as they are written, and every message is saved.

**Place recommendations and map**
- When you ask *where* to go ("ramen near Shibuya", "a massage in Tokyo"), the assistant
  searches Google Places and recommends only places it found, with rating and price.
- Results are pinned on the map, colored by category: food, cafe, nightlife, wellness,
  sightseeing, activity, shopping, lodging.
- Click a pin for a details panel: photo, rating and review count, price, address,
  phone, website, opening hours, and a Google Maps link.
- The map shows the latest reply's places; they're saved with the thread.
- General questions (weather, visas, best time to visit) don't trigger a search.

**Google Calendar**
- Connect or disconnect Google Calendar from Settings (OAuth, read + write access).
- Calendar page: week view showing as many days as fit on screen, event details popover,
  keyboard shortcuts `t` (today) and `d` / `w` / `m` (day / week / month view).
- From chat you can **add**, **update** (rename, move, change details), and **delete**
  events: "Add Arona Spa to Dec 27 from 3pm to 5pm", "Move dinner to 8pm",
  "Cancel the spa".
- **The assistant never guesses a time.** If you don't state the start and end time
  (or a start time and a duration), nothing is added and it asks you for them. Your
  reply ("3pm to 5pm") then completes the request.

**Reminders** (the app messages you first)
- The backend checks every 5 minutes and posts reminders as assistant messages in the
  thread they're about. That thread moves to the top of the sidebar with a blue dot
  until you open it. The app checks for new ones every minute and when you come back
  to the tab.
- **Unfinished request:** if you didn't answer "what time?" within 2 hours, it asks
  once more. Replying "3pm to 5pm" still completes the original request.
- **Upcoming event:** 24 hours before an event you created from chat:
  "⏰ Coming up: **Arona Spa**, Sun, Dec 27, 3 PM – 5 PM (Asia/Tokyo) at Shibuya, Tokyo."
  Moving the event gets a fresh reminder.
- Each reminder is sent at most once, even across restarts. If the backend was off
  (e.g. your Mac was asleep), it catches up and skips events that already started.

## Workflows

### How the pieces fit

```mermaid
flowchart LR
    U[You, in the browser] --> FE[Frontend<br/>React + Vite]
    FE -->|REST + SSE stream| BE[Backend<br/>FastAPI]
    BE --> LLM[Ollama<br/>local LLM]
    BE --> GP[Google Places API]
    BE --> GC[Google Calendar API]
    BE --> DB[(Postgres<br/>users, threads,<br/>messages, places, tokens)]
    FE --> GM[Google Maps JS<br/>map + pins]
```

### A chat turn

```mermaid
sequenceDiagram
    actor You
    participant FE as Frontend
    participant BE as Backend /api/chat
    participant LLM as Ollama
    participant Tools as Places / Calendar

    You->>FE: Type a message
    FE->>BE: POST /api/chat (history, thread id, your timezone)
    BE->>LLM: Messages + available tools
    alt LLM answers directly
        LLM-->>BE: Text
        BE-->>FE: Text
    else LLM calls a tool
        LLM-->>BE: Tool call (search_places, create/update/delete_calendar_event)
        BE->>BE: Safety checks (see below)
        BE->>Tools: Run the tool
        BE-->>FE: Status line ("Searching Google Maps…") and map pins
        BE->>LLM: Tool result
        LLM-->>BE: Reply based on the result
        BE-->>FE: Streamed reply
    end
    BE->>BE: Save messages to the thread
    FE->>You: Reply, pins on the map
```

### Finding places

```mermaid
flowchart TD
    A["You: 'Where should I get ramen in Shibuya?'"] --> B{Asking for places?}
    B -- "No (weather, visas, ...)" --> C[Plain answer, no search]
    B -- Yes --> D[Search Google Places]
    D -- error --> E["⚠️ Couldn't search Google Maps<br/>(no places listed from memory)"]
    D -- results --> F[Pins on the map, saved to the thread]
    F --> G[Assistant recommends only these places]
    G --> H[Click a pin → details panel<br/>photo, hours, phone, website]
```

### Adding something to your calendar

```mermaid
flowchart TD
    A["You: 'Add Arona Spa to my first day'"] --> B{Google Calendar<br/>connected?}
    B -- No --> X[Calendar tools not offered]
    B -- Yes --> C{"Message asks to change the calendar?<br/>(add, put, book, schedule, move, cancel, ...)"}
    C -- No --> D[Blocked: assistant is told nothing was changed]
    C -- Yes --> E{Did you state the start and end time?}
    E -- No, or the model picked a different time --> F["⏰ 'I didn't add Arona Spa ... I need an exact time'"]
    F --> G["You: '3pm to 5pm'"]
    G --> E
    E -- Yes --> H[Create event in Google Calendar]
    H -- success --> I[Assistant confirms]
    H -- error --> J["⚠️ Google Calendar wasn't changed: ..."]
```

Update and delete work the same way: the event is found by name among events from the
past 7 days to the next 90 days. A new time for a moved event must also be one you said.

### Connecting Google Calendar

```mermaid
sequenceDiagram
    actor You
    participant FE as Frontend
    participant BE as Backend
    participant G as Google

    You->>FE: Settings → Connect Google Calendar
    FE->>BE: GET /api/google/auth-url
    BE-->>FE: Google consent URL (signed state, expires in 5 min)
    FE->>G: Redirect to consent screen
    You->>G: Approve calendar access
    G->>BE: /api/google/callback?code=...
    BE->>G: Exchange code for tokens
    BE->>BE: Store tokens encrypted; mark calendar connected
    BE-->>FE: Redirect to /?google=connected
    FE->>You: Settings shows "Connected"
```

Access tokens refresh automatically when they're within 5 minutes of expiring.

### Reminders

```mermaid
flowchart TD
    T[Background loop in the backend<br/>every 5 min] --> U{Unanswered 'what time?'<br/>older than 2h?}
    T --> E{"Event from a chat<br/>starting within 24h?"}
    U -- yes --> R[(Reminders table<br/>one per dedupe key)]
    E -- yes --> R
    R --> M[Assistant message posted in the thread]
    M --> D[Thread moves to top with a blue dot]
    D --> O[You open the thread]
    O --> X[Marked read, dot clears]
```

Calendar events created from chat carry the thread's id (a hidden Google Calendar
property), which is how a reminder finds its thread.

## Running it locally

1. **Backend**: see the [backend README](https://github.com/matthewlinwrites/travel-bot-backend#readme)
   (Postgres via Docker, `uv run uvicorn app.main:app --reload --port 8000`). It needs
   [Ollama](https://ollama.com) running with the model in `OLLAMA_MODEL` (default
   `llama3.2`).
2. **Frontend**:

   ```bash
   npm install
   npm run dev        # http://localhost:5173
   ```

   `.env`:

   ```
   VITE_API_URL=http://localhost:8000/api      # optional, this is the default
   VITE_GOOGLE_MAPS_API_KEY=...                # for the map
   ```

## Testing and CI

- Backend: `uv run --extra dev pytest`, run in GitHub Actions on every push to `main` and
  every PR. It covers calendar intent detection, the explicit-time check, and the chat
  endpoint with a fake LLM and a fake Google Calendar.
- Frontend: no tests or CI yet. `npm run lint` and `tsc -b` currently report errors.

## Known limitations

- Reminders only go out while the backend is running, and only show up in the app.
  There are no push notifications or emails yet.

- The local LLM (llama3.2) can still write "event added" without calling the calendar
  tool at all; only real tool calls are checked.
- Times without am/pm ("from 3 to 5") aren't accepted as explicit; use "3pm to 5pm" or
  24-hour times.
- Profile settings (language, travel style, iCal URL) are stored but not used yet.
- After Google login, the backend redirects to `http://localhost:5173`, so the
  redirect URL must be changed before deploying.
