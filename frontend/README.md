# Synthopsis — Front-End Interface System

A direct **HTML / CSS / JavaScript** implementation of the Synthopsis experimental cognitive-technology laboratory, following a narrow palette (warm gray paper, near-black ink, cool drafting gray, and one controlled Signal Red accent), a twelve-column architectural grid, archival specimen imagery, and an exact **five-section** architecture:

1. **01 / Origin** — landing composition, custom geometric SVG wordmark, archival plates, clipped Signal Red action module
2. **02 / Cognition** — split thesis statement and three scroll/click-locked idea panels with a tracking rail
3. **03 / Signals** — four horizontal instrument readouts with live waveform layers and sampling mode switches
4. **04 / Archive** — asymmetric editorial wall, three category filters (`Research`, `Prototype`, `Outcome`), maturity labels, and wide keyboard-accessible inspection overlay
5. **05 / Contact us** — calm invitation split, labelled archive-entry form, inline validation, and confirmation panel

## Running Locally

Open `synthopsis-front-end/index.html` directly in any modern browser, or serve it via a local static HTTP server:

```powershell
cd synthopsis-front-end
python -m http.server 8080
```

Then visit `http://localhost:8080`.

## Directory Structure

- `index.html` — main five-section scrolling document shell
- `html/` — standalone section routes (`origin.html` … `contact.html`), `components.html` UI inventory, `loading.html`, `legal.html`, `404.html`, and `html/partials/` reusable markup fragments
- `css/` — dependency-ordered stylesheets (`00-reset.css` → `21-print.css`)
- `js/` — initialization-ordered controllers (`00-app-entry.js` → `20-analytics-hooks.js`)
- `assets/` — fonts placeholders, bespoke archival specimen plates (`images/`), textures, icons, and vector logos
- `docs/` — content map, interaction inventory, and accessibility checklist

## Keyboard Shortcuts

- `1` – `5`: Jump directly to sections `01 Origin` – `05 Contact us`
- `Esc`: Close the Archive inspection modal or mobile menu
- `←` / `→`: Step through Archive artifacts when the inspection overlay is open
