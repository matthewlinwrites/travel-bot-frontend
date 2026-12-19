# Travel Bot

A chat assistant for planning trips. Ask it about a trip; it recommends real places
(pinned on a map) and puts plans on your Google Calendar.

> **Running doc.** This describes what the app can do *today*. Update it in the same
> PR as any change to features or workflows. Last updated: 2026-12-18 (Google Docs and Sheets).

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

**Google Docs and Sheets from a conversation**
- **Create Doc** / **Create Sheet** at the top right of the chat writes the trip plan
  into your Google Drive. You can also ask in chat: "put this in a Google Sheet".
- The right side shows **Map**, **Doc** or **Sheet** tabs (one per file this
  conversation has). It opens on the Map, and switches to a file when one is made.
  **Open in Google ↗** opens the file in a new tab.
- **Sheet format:** Date · Time · Activity · Notes · $ · Points. Bold date on a day's
  first row with its area beneath, a blank row between days, meals in green, places
  linked to Google Maps, gray frozen header, and a `$` header that totals the trip
  (`=SUM(E2:E)`). The tab is named after the destination (e.g. "Tokyo").
- **Doc format:** a heading per day ("Dec 27 (Sun) — Arrival in Tokyo 🇯🇵"), an
  italic aside and a bold highlight, **Travel:** with options, each stop as a bold
  title (⭐ for must-sees) with bullets ("Why it matters: …", hours, prices), meal
  ideas with bold names, **Stay:**, and a divider between days.
- How it's built: when the chat's latest itinerary is written as sections and
  bullets (the usual case), it's **read directly**: every section and stop, verbatim,
  instantly, nothing invented. Section headings like "December 26 – December 30:
  Tokyo" keep their date range. Only unstructured replies, or a change still to make
  ("move Hakone… in the doc"), go to the model: pass 1 extracts every stop, pass 2
  adds detail only when the plan has more to say, and anything pass 2 adds must be
  grounded in the conversation (its words and every number) or it's dropped.
- Each conversation has at most one Doc and one Sheet. **Update** rewrites the same
  file, so your Drive doesn't fill up with copies. If you delete the file in Drive,
  the next update makes a new one.
- Files are named after the chat. **Unlink** (next to *Open in Google*) detaches a
  file from the chat without deleting it from Drive; the next **Create** makes a new one.
- Uses Google's `drive.file` permission: the app can only see files it created.
  Accounts connected before this feature need to **reconnect Google** once.

```mermaid
flowchart LR
  A[Create Doc / Sheet<br/>or ask in chat] --> B[Conversation +<br/>saved places]
  B --> C[llama3.2 writes a structured<br/>itinerary JSON: days → items]
  C --> D{kind}
  D -->|doc| E[Docs API: title,<br/>day headings, bullets]
  D -->|sheet| F[Sheets API: Date, Day, Time,<br/>Activity, Location, Notes]
  E & F --> G[thread_document row<br/>one per thread + kind]
  G --> H[Right panel tab<br/>embeds the file]
```

- **🔗 Link** (top right of the chat) attaches an existing Google Doc or Sheet by its
  URL, with an optional name. It gets a 🔗 tab, where you edit it in Google's editor
  as yourself. **Unlink** detaches it (the file stays in Drive). The app never writes to linked files: its `drive.file` permission
  only covers files it created, and *Update* would overwrite your content. Linked
  files live in their own `linked_document` table.
- **A linked file is the source of truth.** Once a Doc is linked, the chat won't
  create or update its own Doc (the header shows **🔗 Linked Doc**, which opens it,
  and asking in chat points you to it). Same for Sheets. Linking a Doc also unlinks a
  Doc the app made for this chat (it stays in Drive). Unlink to go back.
- **One Doc and one Sheet per chat**, linked or generated. Linking a second Doc asks
  whether to replace the current one (which stays in Drive); the server refuses
  without that OK, so a chat never has two.
- Asking for a change ("move Hakone to the Tokyo days", "…in the doc") rewrites the
  plan with the change applied. Everyday verbs like *add* or *move* only count as
  calendar changes next to a time or date ("move dinner to 8pm"), or with words
  like *calendar*, *event*, *book* or *cancel*.

One-time setup in the Google Cloud console (the project behind `GOOGLE_CLIENT_ID`):
enable the **Google Docs API** and **Google Sheets API** (and the **Google Drive API**, used only to
rename a Doc when its chat is renamed), and add
the `.../auth/drive.file` scope to the OAuth consent screen.

**Home base** (your home address)
- Set, change or remove it in **Settings → Home base** by searching for your address.
  Changes save immediately.
- It's always shown as a 🏠 pin on the chat map and the Passport map. A conversation
  with no places yet opens the chat map centered on your home.
- The assistant uses it as the default starting point for trips, flights and travel
  times. It only sees your **city and country**, never your street address.
- It's stored in its own `home_base` table: one row per user, holding Google's
  canonical address. The server looks the place up by its Google id, like passport
  places.

**Passport** (places you've been and want to go)
- Mark any place as **✓ Been here** or **★ Want to go**: from a map pin's details
  panel, or from the Passport page's search ("Japan", "Lisbon", "Louvre Museum").
  Countries, cities and individual places all work. Click again to remove it.
- The Passport page (sidebar) shows:
  - counts of countries, cities and places you've been, and how many you want to go to;
  - a flag **stamp** for each country, with the year of your first visit if you add dates;
  - your lists grouped by country, with optional visit dates;
  - a map of green ✓ (been) and amber ★ (want to go) pins.
- A place you've been counts toward its city and country, so a ramen shop in Kyoto
  earns the Japan stamp.
- **Removing:**
  - **Stamp:** the ✕ on a stamp removes it. That deletes that country's "been" places,
    with their logged visits. A confirm dialog lists exactly what goes.
  - **"Dreaming of":** the ✕ on a country removes that country's want-to-go places.
  - **Place:** the ✕ on a row deletes that one place.
- The assistant knows your passport. It favors your want-to-go places and avoids
  re-recommending places you've been.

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

### Passport

```mermaid
flowchart TD
    A[Map pin details panel] -->|Been here / Want to go| P
    B[Passport page search] -->|autocomplete| G1[Google Places Autocomplete]
    G1 --> B
    B -->|Been / Want| P["PUT /api/passport/places/{place_id}"]
    P --> L{Already saved?}
    L -- no --> G2[Look up place in Google<br/>name, location, country, region, city]
    G2 --> R[(saved_place<br/>one row per user + place)]
    L -- yes --> R
    R --> S[Passport: stats, stamps, lists]
    S --> UI[Passport page + map]
    R --> C[Summary in the assistant's instructions]
```

Architecture notes:
- **One row per user and place**, with status `been` or `want`. Moving a place
  between lists updates its row.
- **The server looks every place up in Google by its id.** It doesn't trust
  names or coordinates sent by the browser, and rejects malformed ids.
- **Country, region and city are copied onto the row when it's saved**, so the
  stats are plain database queries and the passport still loads if Google is down.
- **Some capital cities are regions in Google's data.** Tokyo, Seoul, Berlin and
  others are filed as a region, not a city. They're treated as cities, so a
  Shibuya ramen shop counts toward Tokyo instead of its ward.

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
