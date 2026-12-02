# Bill's Simple Checkers

A fast, dependency-free English Draughts (Checkers) engine and browser game written in vanilla JavaScript.

## Engine & Technical Highlights
- **32-Square Board Representation:** Uses a 32-square array with precomputed directional lookup tables (`nw`, `ne`, `sw`, `se`, and jump squares) for rapid move generation.
- **Alpha-Beta Search:** Features `MakeMove`/`UnMakeMove` Principal Variation (`PV`) tracking, capture extensions, and history-heuristic move ordering.
- **Positional Evaluation:** Uses piece-square tables.
- **Tournament Rules:** Enforces mandatory captures, multi-jump obstacle rules, promotion turn termination, threefold repetition draws, and the 40-move without a capture or man move draw rule.

## Running on Github
Open Github Pages. Click on the link below Github-pages. index.html will open and you play against the computer or watch the computer play itself.

## Running Locally
Open `index.html` directly in any modern web browser—no build tools or dependencies required.
