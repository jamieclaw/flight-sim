# flight-sim

Mobile-friendly 3D flight simulator built with [Three.js](https://threejs.org/) — runs entirely in the browser, no build step.

🛫 **Live demo:** https://jamieclaw.github.io/flight-sim/

## Controls

**Desktop**
- `W` / `S` — pitch down / up
- `A` / `D` — roll left / right
- `Q` / `E` — yaw left / right
- `↑` / `↓` — throttle up / down
- `R` — reset · `C` — cycle camera

**Mobile** (touch)
- Left joystick — pitch / roll
- Right joystick — throttle (▲▼) / yaw (◀▶)
- Tap screen — cycle camera

Three camera modes: chase · cockpit · orbit.

## Stack

- Pure ES modules, no bundler
- Three.js loaded from `unpkg.com` via importmap
- Single `index.html` + `src/main.js`
- Procedural terrain, instanced trees, gradient sky shader
- Quaternion-based flight dynamics with simplified aerodynamics

## Run locally

Any static file server works:

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Deploy

Auto-deployed to GitHub Pages from `main` branch. Just push.
