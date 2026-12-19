# Real Food Verified

Real Food Verified is a mobile-first discovery app for seed-oil-free kitchens, organic restaurants, raw dairies, farms, farmers markets, and organic grocery stores. The slogan is Real Food. Real Transparency.

## Run locally

```bash
npm install
npm run build
npm start
```

The app serves on [http://127.0.0.1:8787](http://127.0.0.1:8787). The main screens are Discover, Map, Scan, Saved, and Profile. Scan checks a barcode or a pasted ingredient list for the listed seed oils and does not invent product data.

For development with hot reload:

```bash
npm run dev
```

Then open the Vite URL (usually `http://127.0.0.1:5173`). The API stays on port 8787.

## Logo

The official Real Food Verified mark lives at `client/public/real-food-verified-logo.png`. The header and favicon use that file. The Home Screen icon is `client/public/apple-touch-icon.png`.

## iPhone Home Screen and GitHub Pages

`npm run build` writes a static site in `dist/` with relative paths, so the same build works in the iOS app and on GitHub Pages at `https://<user>.github.io/<repo>/`.

On iPhone, open the HTTPS Pages link in Safari, tap Share, then Add to Home Screen. The installed name is Real Food.

The Pages workflow in `.github/workflows/deploy-pages.yml` publishes `dist/` after a push to `main`. In the GitHub repository, set Pages to GitHub Actions.

## Data

- Curated places live in `server/data/curated.json`
- Verified US restaurants and bakeries live in `server/data/us-verified.json`, with coordinates from an offline ZIP and city lookup
- Verified US farms live in `server/data/us-farms.json`, imported from `server/data/us-regenerative-farms.json`, using each farm's coordinates and a ZIP fallback when a farm has none
- Farm product text tags raw milk, grass-fed beef, pork, chicken, corn- and soy-free eggs, and wild or pasture game meat so those farms can be filtered and shown with matching map icons
- Verified US organic grocery stores live in `server/data/us-grocers.json`, using each store's coordinates and a ZIP or city fallback when coordinates are missing
- The map asks for pins in the current view, and the scroll feed loads 24 spots at a time
- Community submissions and the Overpass cache are stored in `data/real-food-verified.db`
- **Near Me** and city search query OpenStreetMap Overpass for nearby markets, farm shops, and organic spots, then fall back to the curated map if live discovery is slow

Cooking fats and raw dairy availability change. Treat listings as a starting point and confirm before you visit.

Each spot shows whether the information is Business Confirmed, Community Reported, or Public Directory / Unverified, plus the source and last-verified date. Visitors and business owners can use Submit a Correction / Update Info.

## Accounts

Browsing, search, scanning, and the map stay open without an account. Saving collections to an account, syncing food preferences, commenting, and managing Real Food Verified Plus use **Sign in with Google**.

The web app uses the public Google Web Client ID, overridable with `VITE_GOOGLE_CLIENT_ID`. Google Identity Services returns the account profile in the browser, and the signed-in Google profile is stored on this device. The native iOS app uses the public iOS Client ID with OAuth PKCE. No Google client secret belongs in this repo.

**Continue with Email** stays available under Sign in with Google if Google sign-in cannot finish. Guest saved spots are merged into the account on sign-in. The owner account unlocks when the signed-in email is `lightfootchapman@gmail.com`.

## Membership

Browsing, search, filters, Near Me, and the scroll feed are open to everyone. Adding a restaurant or spot requires Real Food Verified Plus at $3.99/month or $25/year. The annual plan saves about 48% compared with paying monthly, about $2.08/mo. Both plans start with a 3-day free trial. The trial is free for 3 days, then $3.99/month or $25/year. Cancel anytime in one click in Profile before the trial ends and you will not be charged.

Preview mode uses demo membership so the paywall and unlocked submission flow can be tested without payment keys. Membership is stored on the signed-in account. The API rejects unauthenticated `POST /api/places` requests. Stripe checkout is scaffolded at `POST /api/billing/checkout` and stays inactive until `STRIPE_SECRET_KEY` is set.

Subscriber submissions must include a **How do you know?** verification: at least one source tag and a note about what was checked. Every spot detail view shows a **How We Know** note and a persisted comments thread.
