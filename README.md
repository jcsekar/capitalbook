# CapitalBook — Lending & Interest Ledger

A fast, mobile-first, zero-backend web application ready to host directly on **GitHub Pages**.  
All data is stored privately on your own device (`localStorage`) with one-tap JSON backup/restore and built-in **Excel (`.xlsx`) export** (no external libraries or CDN needed — works completely offline!).

## Features

- **Multiple Clients & Custom Rates**: Every client has their own monthly interest rate (`% / month`). Individual capital lots can also override the rate if needed.
- **Additional Capital Anytime**: Add new or additional capital on any date. Each capital entry tracks its own monthly anniversary date, payment mode (`Cash` / `GPay` / `Bank`), and **from which account** the capital was given.
- **Monthly Anniversary Interest Posting**: Interest is automatically posted every month on the exact date the capital was given (end-of-month dates like the 31st safely clamp to Feb 28/29 and restore to Mar 31 without drifting).
- **Principal Returns Anytime**: Record partial or full capital returns on any date. Auto-allocates FIFO (oldest open capital first) or pick a specific capital lot.
- **Collections & Payment Accounts**: Record interest collections, principal returns, or combined payments with date, mode (`Cash` / `GPay` / `Bank`), **whose bank / account received it**, reference/UTR, and notes.
- **Pending Interest Everywhere**: Clearly displays `Posted Interest − Collected Interest = Pending Interest` on the Dashboard, client cards, client ledger formula banner, and Excel reports.
- **Excel Export (`.xlsx`)**: Export for **Full Transaction Period** or any **Full Year** (supports both **Financial Year Apr–Mar** and **Calendar Year Jan–Dec**), for all clients or a single client. Generates 6 formatted sheets:
  1. `Summary` (with Opening/Closing Principal & Pending Interest)
  2. `Transactions` (full chronological ledger with running balances)
  3. `Capital Given`
  4. `Interest Postings`
  5. `Collections & Returns`
  6. `Account Summary` (Cash / GPay / Bank cash flow by holder)
- **Mobile Browser Friendly**: Responsive bottom navigation bar, large touch targets, iOS/Android safe-area support, numeric keypads, and "Add to Home Screen" manifest.

## Deploy to GitHub Pages (2 Minutes)

1. Create a new repository on GitHub (e.g., `capitalbook`).
2. Upload all files from this folder to the root of the repository (`index.html`, `styles.css`, `manifest.json`, `js/`, `icons/`).
3. Go to **Settings → Pages**.
4. Under **Build and deployment → Source**, choose **Deploy from a branch**.
5. Select branch **`main`** and folder **`/ (root)`**, then click **Save**.
6. Wait ~30–60 seconds and open your live URL: `https://<your-username>.github.io/<repo-name>/`.

> **Tip (Mobile):** Open your GitHub Pages link in Chrome (Android) or Safari (iPhone) and tap **Add to Home Screen** to use it like an app!

## Important: Data Backup

Because all data is stored locally in your browser's `localStorage`, clearing browser site data or switching phones will NOT carry your data automatically. Open **Export → Backup Data (`.json`)** periodically and save the file to Google Drive, Files, or WhatsApp so you can restore it anytime.

## Interest Calculation Modes (in Settings)

- **Balance on Monthly Posting Date (default):** On each monthly anniversary of a capital lot, `Remaining Principal on Posting Date × Rate %`.
- **Daily Pro-Rata within Month:** Day-weighted average principal across that monthly cycle × `Rate %` (ideal when partial returns occur mid-month).
