# Crown & Rose Airways Flight Operations Portal

Open `index.html` in a modern browser. The portal uses plain HTML, CSS, and JavaScript. There are no dependencies or build steps. An internet connection is needed only when you request a SimBrief import.

- **In Flight:** the normal checklist is on its own screen at `index.html#checklist`. It has 11 simulator practice phases. When you tick the last item, the phase shows **✓ Complete**, closes, and the portal opens and scrolls to the next unfinished phase. If needed it wraps back to an earlier unfinished phase. Completed phases can still be reopened. **Reset section** clears that phase only.
- **Before Flight:** the approach briefing and SimBrief import open at `index.html` or `index.html#briefing`. Enter any applicable simulator values, then **Generate briefing**. Copy or print the generated text. **Clear briefing** leaves checklist progress intact.
- **Persistence:** both views use the same local file and storage key. Progress and inputs are stored in the current browser profile. Browsers may restrict local storage and clipboard access for files opened directly. The portal warns if storage is unavailable and offers manual copying if clipboard access fails.

For predictable browser storage, run `python3 -m http.server 8000 --bind 127.0.0.1` from this folder and visit `http://127.0.0.1:8000`. Use the same address and port each time to retain progress. Data is not synced between browsers, computers, or origins.

The checklist is an original draft for Fenix A320 practice in Microsoft Flight Simulator. It is not the official FS2Crew checklist and is not for real-world flight.

## Import from SimBrief

1. Generate an operational flight plan in SimBrief.
2. Open **Import from SimBrief** in the approach briefing and enter your Navigraph Alias or SimBrief Pilot ID. Do not enter a password or a SimBrief airframe ID.
3. Click **Import latest SimBrief plan**, review the preview, and choose **Apply to briefing** or **Discard preview**.

Applying updates only the fields listed in the preview. Other briefing fields and checklist progress stay unchanged. For a different flight, use **Clear briefing** before importing if you don't want to keep manual values from the previous flight. All imported fields remain editable. The portal doesn't fetch automatically, upload changes to SimBrief, or set minima or approach settings for you. After a successful lookup, it remembers the Alias or Pilot ID in the current browser profile.

### SimBrief weather snapshot

When the flight plan includes them, the same import brings in departure, arrival and alternate METARs and TAFs. The preview shows the reports and their issue times where available. CRA fills in the arrival wind, visibility, ceiling and QNH only where it can read the METAR unambiguously. ATIS stays manual. These are plan-time snapshots, not live weather; compare them with current conditions in your simulator.

The preview lists old reports that will be cleared if the new plan has no replacement. It also clears unchanged values derived from those reports when the new plan cannot supply them. Other briefing fields and the in-flight checklist stay unchanged.

## Source files

- `index.html`: page layout and controls
- `styles.css`: responsive and print layouts
- `model.js`: checklist content, briefing fields, and data logic
- `app.js`: interaction, browser storage, and rendering

Run `node --test model.test.cjs` for the data-logic tests.
