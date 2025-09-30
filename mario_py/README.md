Mini Mario-like (Pygame)

Run locally
- Python 3.9+
- Create a venv and install deps:
  - python3 -m venv .venv
  - source .venv/bin/activate  # Windows: .venv\\Scripts\\activate
  - pip install -r requirements.txt
- Start the game:
  - python main.py

Controls
- Arrow keys or WASD: Move
- Space / W / Up: Jump
- R: Restart

Notes
- No external assets; everything is drawn with shapes.
- If running on a remote server without a display, you can test headlessly:
  - SDL_VIDEODRIVER=dummy python main.py
  - It will run without opening a window (not playable), useful for smoke tests.

