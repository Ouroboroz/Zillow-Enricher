# Zillow Enricher

A personal Chrome extension that adds Boston transit and grocery data directly to Zillow listing pages, so you can evaluate a property without switching tabs.

## What it shows

For any listing you open, the extension automatically displays:

- **Commute times** — transit and walking duration to your configured destinations (via Google Maps)
- **Nearest MBTA stop per line** — Red, Orange, Blue, and Green lines with distance in miles
- **Nearby grocery stores** — sourced from OpenStreetMap

Transit and grocery data load independently, so T info appears as soon as it's ready.

## Setup

**Requirements**
- Google Maps Distance Matrix API key (for commute times)
- Node.js (to build)

**Install**
1. Clone the repo
2. Run `npm install && npm run build` inside the `zillow-enricher` folder
3. Go to `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select the `zillow-enricher` folder
4. Click the extension icon and enter your Google Maps API key and the destinations you commute to

**Package for sharing**
```bash
./scripts/package-zillow-enricher.sh
```
This builds and zips the extension into `zillow-enricher.zip`. The recipient extracts it and follows steps 3–4 above.

## Legal & usage

> **This extension is strictly for personal, non-commercial use.**

- This is an independent personal tool and is **not affiliated with, endorsed by, or associated with Zillow Group in any way**.
- It does not scrape, store, or transmit any Zillow listing data. It only reads data already loaded in your browser to display supplementary information alongside it.
- It is intended solely to enhance the personal home-browsing experience of the individual user.
- **Do not use this extension for any commercial purpose**, including but not limited to real estate analysis, lead generation, market research, or any business application.
- Use is at your own discretion. Zillow's Terms of Service govern your use of their platform independently of this tool.
