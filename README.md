# BigQuery Release Pulse 🚀

A premium dashboard application built with **Python Flask** and vanilla **HTML, CSS, and JavaScript** that aggregates, parses, and formats BigQuery release notes. It enables developers to easily track Google Cloud updates and compose clean or highly engaging social announcements.

## Features

- **Granular Update Parsing**: Automatically splits Cloud feed notes (which group all changes by day) into individual, selectable cards (e.g., Features, Fixes, Changes, Deprecations) using inline HTML parsing.
- **Filtering & Instant Search**: Instantly filter updates by type (Features, Fixes, Changes, Deprecations) and search content in real time.
- **Smart Syncing & Caching**: Access notes rapidly via an automated local XML cache that updates every hour. Trigger an on-demand feed refresh with a single click (accompanied by a loading spinner and custom toast notifications).
- **Social Sharing Suite**:
  - **Single Share**: Instantly draft a post for a specific feature, with clean formatting or auto-generated emojis.
  - **Weekly Digest (Multi-select)**: Toggle multi-select mode to choose multiple updates, compile a summarized digest list, and draft it into a single tweet.
  - **Twitter / X Web Intent Integration**: Automatically opens drafts directly inside the Twitter/X tweet editor in a new browser window (no developer accounts or logins required!).
- **Char-limit Circular Progress Meter**: Highlights length limits dynamically as you edit (warning colors at 250+ characters, error block at 280+).
- **Modern Premium Design System**: Responsive CSS grid & flex layouts built around an immersive dark theme using custom HSL slate balances, Outfit & Inter typography, glassmorphism elements, custom inline SVGs, and transition micro-animations.

## Directory Structure

```text
bq-releases-notes/
├── app.py                     # Flask application entry point with parsing & XML caching logic
├── templates/
│   └── index.html             # Vanilla HTML5 responsive template containing SVG icons and layout
└── static/
    ├── css/
    │   └── styles.css         # Premium CSS stylesheet with dark mode layout and transitions
    └── js/
        └── app.js             # Frontend controller managing states, parsing, search, and drafts
```

## How to Run

1. **Activate Virtual Environment**:
   ```bash
   source venv/bin/activate
   ```

2. **Start Flask Server**:
   ```bash
   python app.py
   ```

3. **Open App**:
   Visit [http://127.0.0.1:5001](http://127.0.0.1:5001) in your browser.
