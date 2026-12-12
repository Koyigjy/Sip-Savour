# Sip & Savour 🧋

A 7-day food and beverage **savouring** study built for our EP0711 (Applying Positive Psychology to Personal Well-Being) CA3 group research project at Singapore Polytechnic.

Participants savour one food or drink a day for 7 days, and we measure whether their **affect balance** (good feelings minus bad feelings) is higher afterwards.

## What participants do

1. **Day 0:** answer the 12-item SPANE (Scale of Positive and Negative Experience), one feeling per screen.
2. **Days 1 to 7:** scratch open a sealed ticket to reveal the day's theme and savouring technique, rate their mood, savour for 5 to 7 minutes, then do a short check-in (mood after, what they had and why, what they noticed, how it felt, optional food photo).
3. **After Day 7:** answer the SPANE again and get a **Makan Wrapped** recap of their week.

A **My page** shows each participant their ticket collection, streak and mood so far.

## How it works

```
Participant's phone → this site (GitHub Pages) → Google Apps Script (Code.gs) → private Google Sheet
```

| File | What it does |
| --- | --- |
| `index.html` | Page structure |
| `style.css` | Design (pastel kueh lapis theme, light and dark mode) |
| `app.js` | All the logic: tickets, scratch card, check-ins, My page, Makan Wrapped |
| `Code.gs` | Google Apps Script that saves responses and builds the Results tab (not served by the site; kept here for reference) |
| `icon.png`, `manifest.json` | Home-screen shortcut icon |

Settings are at the top of `app.js`: `SCRIPT_URL`, `DAY0` (start date) and `LOCK_DAYS` (lock tickets until their date).

## Privacy

- Participants use a code (e.g. Y07), never their name.
- Responses are stored only in a Google Sheet that our group can access. Nothing personal is stored in this repo.
- The script only accepts codes on our participant list.

## Credits

SPANE: Diener, E., Wirtz, D., Tov, W., Kim-Prieto, C., Choi, D., Oishi, S., & Biswas-Diener, R. (2010). New well-being measures: Short scales to assess flourishing and positive and negative feelings. *Social Indicators Research, 97*(2), 143–156.
