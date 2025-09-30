Mini Mario-like Platformer (Vanilla JS)

How to run
- Serve this folder with any static server (or open `index.html` directly).
- Example with Python 3:
  - `cd mario`
  - `python3 -m http.server 8080`
  - Open `http://localhost:8080` in your browser.

Controls
- Arrow keys or WASD: Move
- Space / W / Up: Jump
- R: Restart

Features
- Basic physics and platform collisions
- Camera following the player
- Coins (+100) and Goomba-like enemies (+200 when stomped)
- Lives and game over
- Goal flag and simple win condition

Notes
- Everything is drawn with canvas shapes (no external assets).
- Code is intentionally compact and dependency-free.

