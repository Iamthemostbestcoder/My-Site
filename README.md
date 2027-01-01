# NextDay Stock Predictor

A static HTML/CSS/vanilla JavaScript starter dashboard for exploring stock data and an experimental next-day direction signal.

## Run locally
1. Download and extract this project.
2. Open the folder in Visual Studio Code.
3. Use the VS Code Live Server extension, or run a local static server.
4. Open `index.html`.

## Live data
This starter uses Finnhub's REST API:
- Quote: `/quote`
- Daily candles: `/stock/candle`

Create an API token with Finnhub, then open **API settings** in the site and paste the token. The token is kept in `sessionStorage` for the current browser tab; it is not hardcoded into the repository.

Important: a client-side API token can still be inspected by a visitor using browser developer tools. This is acceptable only for local experimentation with a key you are willing to expose. For a public production site, use a backend/serverless proxy and provider-side restrictions. Check the provider's current plan, rate limits, and terms before publishing.

## GitHub Pages
1. Add the contents of this folder to your existing repository.
2. Commit and push the files.
3. In GitHub, open **Settings → Pages**.
4. Select **Deploy from a branch**, choose your publishing branch (often `main`) and `/ (root)`, then save.
5. Wait for the Pages deployment URL to appear.

If the repository is a project repository, the site will usually be at `https://YOUR-USERNAME.github.io/REPOSITORY/`. A user/organization site repository can use the root GitHub Pages URL.

## Important limitations
- The demo chart values are fictional sample values and are clearly labeled as sample data.
- The first signal is a transparent rules-based indicator score, not AI or a trained model.
- The displayed score is not a calibrated probability of the next day's movement.
- No prediction is guaranteed. This is an educational research project, not financial advice.
- Finnhub may limit free-tier requests or data availability.

## Next engineering milestones
1. Add provider-safe serverless API proxy before making a public live-data deployment.
2. Add tests for indicator calculations.
3. Record predictions before the next session and compare them with actual outcomes.
4. Add a backtesting module with time-based train/test separation and no look-ahead bias.
5. Measure directional accuracy, precision, recall, and baseline performance.
