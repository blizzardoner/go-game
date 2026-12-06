# Go — The Quiet Game

Premium iPhone-ready Go PWA with local two-player play and native KataGo AI.

## Features

- 9×9, 13×13, and 19×19 boards
- Capture, suicide, simple ko, pass, undo, Chinese area scoring
- Local two-player mode
- Native KataGo v1.18.1 OpenCL AI with a trained b10c384 network
- Club / Strong / Master search levels
- On-demand position judgment:
  - Black and White win rates
  - Score lead
  - Best move recommendation
  - Per-intersection ownership heatmap
- Premium kaya surface, walnut frame, metal inlay, dimensional stones
- SGF export, local game persistence, installable PWA shell

## Commands

```bash
npm install
npm test
npm run build
python -m unittest tests.test_server -v
python -u server.py
```

The production app and KataGo API are served together at `http://127.0.0.1:8080`.
For frontend development, run `npm run dev -- --host 0.0.0.0`; Vite proxies `/api` to port 8080.

## KataGo assets

Local assets live under `engine/katago/`:

- KataGo v1.18.1 OpenCL Windows x64
- Official trained `tf2-b10c384` network
- Cached AMD Radeon 780M OpenCL tuning parameters

The first run on a new GPU may spend several minutes tuning OpenCL. Later starts reuse the cached tuning file.
