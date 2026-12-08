# Bourne Breakfast Club: Setup Guide

Static website (plain HTML/CSS/JS, no build step). All editable content lives in `content/*.json`.
Live site: https://bourne-breakfast-club.vercel.app  ·  Repo: https://github.com/platinum00001/bourne-breakfast-club

| Want to change… | Edit this file (or use the CMS at `/admin`) |
|--|--|
| Menu items, photos | `content/menu.json` |
| Hours | `content/hours.json` |
| Daily specials | `content/specials.json` |
| Phone, address, Facebook, DoorDash, **Square link**, rewards text | `content/settings.json` |
| Ask Us answers and quick-suggestion chips | `content/ask-kb.json` |

---

## 1. Square Online ordering

The Order Online section already has two **"Order direct"** buttons (Pickup and Delivery). They are disabled and labeled *Coming soon* until you set **one config value**: `squareOnlineUrl` in `content/settings.json`. When it is filled in, both buttons turn on, open that link, and the "coming soon" label disappears. DoorDash keeps working either way.

### Option A (easiest, recommended): Square Online store link
1. Sign in to the diner's Square account at squareup.com/dashboard. (Use the account that owns the diner's location.)
2. **Items → Item Library:** add the menu items, categories, modifiers (egg style, toast, sides) and prices. Mark gluten-free items in the description.
3. **Online → Square Online → Get started** (or **Website**). Create a free site. In **Fulfillment** turn on **Pickup** (and **Delivery** if you want it). Set pickup hours and prep time. The diner's real hours should match `content/hours.json`.
4. **Publish** the Square site. Then copy the ordering link: **Online → Website → Settings → Domains** shows the `*.square.site` address, and your order page is usually `https://YOUR-STORE.square.site/s/order`. Open it in a browser to confirm it shows the menu and Pickup works.
5. Paste that URL into `squareOnlineUrl` (CMS: **Contact, links & ordering → Square Online ordering link**), commit. The site updates in about a minute.
6. Do a real test order (a small one), confirm it appears on the Square Dashboard / Square for Restaurants, then refund it.

Square fees and plan limits change. Check Square's current pricing before launching.

### Option B: Payment link / Buy Button (no Square website)
Square Dashboard → **Payments → Online Checkout → Payment links** lets you create a link for a fixed item (for example a gift card or a catering deposit). Paste that link in `squareOnlineUrl`, or add extra buttons in `index.html`.

### Option C: Custom ordering with the Square APIs (developer, optional)
Only needed if you want the cart on this website itself.
1. Create an app at https://developer.squareup.com/apps. Note **Application ID**, **Access token** and your **Location ID**. Start in **Sandbox**.
2. In Vercel: Project → Settings → **Environment Variables** add `SQUARE_ACCESS_TOKEN`, `SQUARE_LOCATION_ID`, `SQUARE_APPLICATION_ID` (and `SQUARE_ENV=sandbox` while testing). **Never commit these to git.**
3. Copy `docs/examples/square-payment-link.js` to `api/square-payment-link.js`. It creates a Square-hosted checkout page for a cart (Orders + Checkout API) and returns the URL, so card data never touches this site. Always take prices from your own server-side price list, not from the browser.
4. For an on-page card form use the **Web Payments SDK** (`https://web.squarecdn.com/v1/square.js`) with `SQUARE_APPLICATION_ID` and `SQUARE_LOCATION_ID` in the page and the **Payments API** (`/v2/payments`) from a serverless function. Go to Production credentials only after sandbox tests pass.

---

## 2. Expanding the Ask Us helper

The helper (floating **Ask Us** button and `/ask.html`) runs fully in the browser. It matches the guest's words against `content/ask-kb.json`, plus live menu, hours and specials from the other JSON files. No server and no API key.

**Add or change an answer:** open `content/ask-kb.json` and edit or add an object in `intents`:
```json
{ "id": "parking", "keywords": ["parking", "park", "lot"],
  "answer": "Free parking is available right outside the diner.",
  "speak": "Free parking is available right outside the diner.",
  "actions": [ { "label": "Get directions", "href": "directions", "ext": true } ] }
```
- `keywords`: words or phrases people might say (single words are stemmed and fuzzy-matched; phrases must appear in order).
- `answer`: HTML shown in chat. `speak`: plain text read aloud. You can use placeholders like `{phone}`, `{address}`, `{hours_today}`, `{hours_list}`, `{specials}`, `{rewards_stamp}`, `{price_note}`.
- `actions`: buttons. `href` can be `tel`, `facebook`, `doordash`, `directions`, a `#section`, or a full URL.
- Quick-suggestion chips are the `chips` list at the top of the file.
Only add facts you have confirmed with the owner. Menu questions are answered automatically from `menu.json`.

**Voice:** the microphone uses the browser's Web Speech API (`SpeechRecognition`; works in Chrome, Edge, Safari). Where it is missing, the mic is disabled with a hint and typing still works. Spoken answers use `speechSynthesis` (the *Read aloud* toggle, or *Listen* on each answer; answers are also spoken automatically after a voice question).

**Optional AI fallback:** to let an LLM answer questions the keyword helper cannot:
1. Copy `docs/examples/ask-llm.js` to `api/ask.js`.
2. Add to `vercel.json`: `"functions": { "api/ask.js": { "includeFiles": "content/**" } }`.
3. In Vercel set env vars `LLM_API_KEY` (and `LLM_URL`, `LLM_MODEL` for your provider). Never commit keys.
4. Set `llmEndpoint` in `content/settings.json` to `https://YOUR-SITE/api/ask`. Leave it blank to switch the AI off.
The prompt tells the model to answer only from the diner's JSON facts and never invent prices.

---

## 3. Custom domain

Checked 2026-12-08 with RDAP (the public registry lookup):

| Domain | Registry result | Status |
|--|--|--|
| `bournebreakfastclub.com` | Verisign RDAP: 404 "not found" | **Appears available** |
| `bournebreakfast.club` | `.club` registry RDAP: 404 "not found" | **Appears available** |

Recommendation: **bournebreakfastclub.com**. People expect `.com`, it matches the business name exactly, and it works well on a business card and in email. Buy `bournebreakfast.club` too only if you want to protect the name (it can redirect to the `.com`). RDAP can lag, so confirm at checkout. Prices vary by registrar and are not listed here.

### Connect the domain on Vercel
1. Vercel → project **bourne-breakfast-club** → **Settings → Domains → Add** `bournebreakfastclub.com` (and `www.bournebreakfastclub.com`, set to redirect to the apex).
2. At the registrar's DNS page add:
   | Type | Name/Host | Value |
   |--|--|--|
   | A | `@` | `76.76.21.21` |
   | CNAME | `www` | `cname.vercel-dns.com` |
   (Vercel's Domains page shows the exact current values; use those if they differ.)
3. Wait for Vercel to show **Valid Configuration** (minutes to a few hours). HTTPS is automatic.
4. After it is live, update the URL in `content/settings.json` (`siteUrl`), the `canonical`/`og:url` tags and JSON-LD in `index.html`/`ask.html`/`privacy.html`, `sitemap.xml`, `robots.txt` and `admin/config.yml`. Search the repo for `bourne-breakfast-club.vercel.app`.

### If you host on Netlify instead
Add the domain in Netlify → Domain management. DNS: `A @ 75.2.60.5` and `CNAME www YOUR-SITE.netlify.app`. Use the values Netlify shows.

### Free business email on the domain (optional)
Cloudflare Email Routing or ImprovMX can forward `hello@bournebreakfastclub.com` to a Gmail inbox for free. The diner's current Gmail address is not published on the site on purpose.

---

## 4. Sveltia CMS login (`/admin`)

The editor lives at **https://bourne-breakfast-club.vercel.app/admin/**. It edits the JSON files and commits to GitHub. **Important:** the Vercel project is currently deployed from the command line and is *not yet connected to GitHub*, so a CMS save does not go live until you finish step 0 below (one-time). Config: `admin/config.yml`.

Sveltia needs a way to prove who may write to the GitHub repo. Two options:

### Option 1: Personal access token (simplest, no server)
1. The editor needs a GitHub account that is a **collaborator with write access** on `platinum00001/bourne-breakfast-club` (Repo → Settings → Collaborators → Add people).
2. As that GitHub user: Settings → Developer settings → **Personal access tokens → Fine-grained tokens → Generate new token**. Resource owner: `platinum00001`. Repository access: **Only select repositories → bourne-breakfast-club**. Permissions: **Contents: Read and write** (Metadata: Read is added automatically). Choose an expiry and copy the token.
3. Open `/admin/`, click **Sign in with GitHub using token**, and paste it. The token stays in that browser only. Do not share it or put it in the repo.

### Option 2: "Sign in with GitHub" button (OAuth)
1. GitHub → Settings → Developer settings → **OAuth Apps → New OAuth App**. Homepage = the site URL; callback = `https://YOUR-OAUTH-PROXY/callback`.
2. Deploy a free OAuth proxy such as **sveltia-cms-auth** (Cloudflare Workers; https://github.com/sveltia/sveltia-cms-auth) with the app's Client ID and Secret as its environment variables.
3. In `admin/config.yml` under `backend:` add `base_url: https://YOUR-OAUTH-PROXY`, commit.
Editors still need write access to the repo.

**Editing tips:** pick *Menu*, *Daily specials*, *Hours* or *Contact, links & ordering*; edit; press **Save**. Do not put prices in descriptions unless the owner wants them. Images go in `img/` (use WebP or JPG under ~150 KB).

### Step 0 (one-time): make GitHub saves deploy automatically
Vercel could not link the repo itself because the Vercel account has no GitHub *Login Connection* yet. Fix (about 2 minutes, owner of the Vercel account):
1. Vercel → **Account Settings → Authentication → Login Connections → Connect GitHub** (sign in as `platinum00001`).
2. Vercel → project **bourne-breakfast-club → Settings → Git → Connect Git Repository → `platinum00001/bourne-breakfast-club`** (branch `main`).
From then on every push to `main` (including CMS saves) deploys in about a minute.
Until then, an admin can publish with `npx vercel deploy --prod --scope platinumlimollc-8104` from a checkout of the repo.

---

## 5. Placeholders and facts to confirm with the owner
- **Hours** in `hours.json` are typical (Mon, Wed to Sun 7 AM to 1 PM; closed Tuesday). Public directory and Facebook listings show *fall/winter* variations (some days closing at noon, and Wednesday sometimes closed). Confirm with Dawn and edit the table.
- **Facebook URL** `https://www.facebook.com/311366432063450` comes from a public business directory listing (page ID). Not verified while logged in. If Facebook has a friendly URL (facebook.com/yourpage), replace it.
- **DoorDash URL** comes from DoorDash's own public store page (`.../bourne-breakfast-club-bourne-29608799/`). It is listed there as a "Virtual Brand". Confirm that is the diner's active store.
- **Menu items** came from the owner's brief plus the public DoorDash/Order Online listings. No prices are shown. All photos on the site are AI-generated illustrations, not photos of the real food or building.
- **Square link** is empty until the diner's Square Online store exists.
- **Email**: none shown. Add `email` in settings if the owner wants one displayed.

## 6. Local preview and tests
```bash
python3 -m http.server 8765        # then open http://localhost:8765
NODE_PATH=/path/to/node_modules node tests/site-check.js http://localhost:8765 ./out   # needs playwright-core + Chrome
```
