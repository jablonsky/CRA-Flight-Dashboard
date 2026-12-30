# Crown & Rose Airways Flight Operations Portal

Open `dashboard.html` in a modern browser for the operations dashboard, or `index.html` for the briefing. The portal uses plain HTML, CSS, and JavaScript. There are no dependencies or build steps. You need an internet connection to retrieve a SimBrief flight.

- **In Flight:** the normal checklist is on its own screen at `index.html#checklist`. It consolidates the supplied Fenix/FBW A32NX references into 12 challenge-and-response phases, from cockpit preparation through securing the aircraft. When you tick the last item, the phase shows **✓ Complete**, closes, and the portal opens and scrolls to the next unfinished phase. If needed it wraps back to an earlier unfinished phase. Completed phases can still be reopened. **Reset section** clears that phase only.
- **Before Flight:** the full flight briefing and SimBrief import open at `index.html` or `index.html#briefing`. Fill in **Takeoff & Departure**, **Climb, Cruise & Descent**, and **Approach & Landing**, then select **Generate briefing** to copy or print one document in flight order. Empty fields and phases are omitted from the generated text. Existing saved approach fields are retained. **Clear briefing** leaves checklist progress intact.
- **Flight Plan:** open the standalone `flight-plan.html` page from the top navigation to view the latest SimBrief OFP without a PDF.
- **Cold & Dark:** open `startup.html` for the Fenix A320 simulator flow from power-up through after start. Tick steps as you go. Progress is separate from the In Flight checklist and stays in the current tab session.
- **Training Flows:** open `training-flows.html` for 14 A320 simulator diagrams from cockpit preparation through after landing. The original source credit is retained.
- **Aircraft references:** dedicated A320 and E175 checklists, colour-coded quick references, and an E175 abnormal/emergency training reference.
- **Pilot tools:** fuel cross-check calculator, fuel monitor, unit converters, descent and wind tools, live VATSIM network view, and detailed SimBrief briefing with route map and optional terrain lookup.
- **Persistence:** the briefing and checklist share a browser storage key. The Flight Plan page remembers your Pilot ID but does not store the OFP text. Browsers may restrict local storage and clipboard access for files opened directly. The portal offers manual copying if clipboard access fails.

For predictable browser storage, run `python3 -m http.server 8000 --bind 127.0.0.1` from this folder and visit `http://127.0.0.1:8000`. Use the same address and port each time to retain progress. Data is not synced between browsers, computers, or origins.

The checklist is consolidated from the supplied Fenix/FBW A32NX simulator references. It is for Microsoft Flight Simulator practice only and is not for real-world flight.

## Import from SimBrief

To read a flight plan without opening a PDF, generate it in SimBrief with **LIDO** selected. Open **Flight Plan** from the top navigation, enter your Pilot ID, and select **Load latest flight**. The viewer displays the formatted text on a dark background and keeps the original columns aligned. Jump to a section from the right-hand outline, or use the **Outline** button on narrow screens. Select **Copy** to copy the whole plan. The outline uses SimBrief bookmarks when available, or recognizable text headings otherwise; PDF-only charts are not listed. Loading a flight here does not apply it to the briefing.

1. Generate an operational flight plan in SimBrief.
2. Open **Import from SimBrief** in the full flight briefing and enter your Navigraph Alias or SimBrief Pilot ID. Do not enter a password or a SimBrief airframe ID.
3. Click **Import latest SimBrief plan**, review the preview, and choose **Apply to briefing** or **Discard preview**.

Applying updates only the fields listed in the preview. Other briefing fields and checklist progress stay unchanged. For a different flight, use **Clear briefing** before importing if you don't want to keep manual values from the previous flight. All imported fields remain editable. The portal doesn't fetch automatically, upload changes to SimBrief, or set minima or approach settings for you. After a successful lookup, it remembers the Alias or Pilot ID in the current browser profile.

When supplied in the plan data, the departure runway and SID/transition appear in the preview and apply to **Takeoff & Departure**. They are planned values, not an ATC clearance. The initial cleared altitude remains manual.

The planned initial cruise altitude also appears in the preview when available and applies to **Climb, Cruise & Descent** as a flight level (for example, `FL350`). If the plan has no usable value, the existing manual entry is retained.

### SimBrief weather snapshot

When the flight plan includes them, the same import brings in departure, arrival and alternate METARs and TAFs. The preview shows the reports and their issue times where available. CRA fills in the arrival wind, visibility, ceiling and QNH only where it can read the METAR unambiguously. ATIS stays manual. These are plan-time snapshots, not live weather; compare them with current conditions in your simulator.

The preview lists old reports that will be cleared if the new plan has no replacement. It also clears unchanged values derived from those reports when the new plan cannot supply them. Other briefing fields and the in-flight checklist stay unchanged.

## Source files

- `index.html`: briefing and checklist layout and controls
- `flight-plan.html` and `cra-integrations.js`: standalone Flight Plan page and SimBrief viewer
- `styles.css`: responsive and print layouts
- `model.js`: checklist content, briefing fields, and data logic
- `app.js`: interaction, browser storage, and rendering

Run `node --test *.test.cjs` for the data-logic tests.

## Safety and privacy

This is a simulator companion only, not approved flight documentation or a QRH. Verify aircraft-specific data in the installed simulator EFB and applicable manuals. The public source does not include personal flight logs, or private documents. User-entered flight identifiers and cached data are stored in the browser; external services are queried only by the relevant features.


## Training diagram attribution

The diagrams under `assets/training-flows/` are credited to **A320 Sim Training Notes**. They are included with the project owner’s confirmation that free, non-commercial redistribution is permitted. Preserve the original credits; no commercial or unrestricted relicensing permission is claimed. This note applies separately to the images, not as an open-source software licence.
