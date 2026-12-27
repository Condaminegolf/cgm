
# Condamine Golf GPS V15.9 — map-first player UI

Changes in this package:
- Smart Caddie quick recommendation moved onto the map as an overlay strip.
- Hole/par and distance cards moved onto the map for a more single-screen layout.
- Bubble navigation added below the map to jump to the main collapsible panels.
- Condamine live competition no longer uses a second score entry area.
- Digital scorecard remains the single place to enter scores; live competition uploads read from that scorecard.
- Miles and Chinchilla also receive the map overlay + bubble navigation treatment.

Files changed:
- index.html
- miles.html
- chinchilla.html
- mobile-shell.css
- player-ui-v159.js
- live-competition-v159.js
- sw.js

Notes:
- The map overlay is a summary view. The full Smart Caddie detail panel still exists below the map.
- The live competition upload reads the Condamine digital scorecard on the page/local storage. Blank holes are removed from your competition card when you upload.
- I did not change the Supabase schema for this update.
