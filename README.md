# Curated Wonders — Zero-Build 3D Gallery

A modular, zero-build GitHub Pages gallery featuring a 3D cylindrical carousel, ambient nebula backdrop, Grid view toggle, and isolated Shadow DOM navigation.

## Folder Structure

```text
.
├── index.html          # Main 3D carousel + grid gallery
├── gallery.css         # Styles & 3D ring perspective
├── gallery.js          # Manifest loader, 3D ring physics, fallback cover art
├── projects.json       # Single source of truth for all projects
├── shared/
│   └── back-btn.js     # Drop-in Shadow DOM "← Gallery" floating pill
└── projects/
    └── <slug>/
        ├── index.html  # Your standalone piece
        ├── thumb.webp  # Optional cover image
        └── preview.mp4 # Optional 3–5s muted hover video
```

## Add a New Project (3 Steps)

1. Create `projects/<your-slug>/index.html` and add this one line before `</body>`:
   ```html
   <script src="../../shared/back-btn.js"></script>
   ```
2. Add an entry to `projects.json` (set `thumb` to `"projects/<your-slug>/thumb.webp"` once you grab a screenshot; if left empty, a procedural cover renders automatically).
3. `git add . && git commit -m "Add <your-slug>" && git push`.

## Local Preview

```bash
python -m http.server 8080
```
Open `http://localhost:8080` in your browser.
