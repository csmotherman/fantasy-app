# Fantasy league history

Champions, all-time rankings, luck, rivalries and records for one ESPN fantasy football league, built for phones first. It's a plain static site with no build step: open `index.html` to view it.

## Load your league's data

    pip install requests
    ESPN_S2='...' SWID='{...}' python scripts/fetch_league.py

`ESPN_S2` and `SWID` work like a password. Never put them in a file in this repository. Last names are shortened to an initial; set `FULL_NAMES=1` to keep them.

## Put it online

In the repository, open Settings, then Pages. Choose "Deploy from a branch", then `main` and `/ (root)`. A published page is visible to anyone, including managers' names. On a phone, use Add to Home Screen to open it like an app.

## Update it automatically (optional)

`.github/workflows/update.yml` refreshes the data on Tuesdays during the season. Add `ESPN_S2` and `SWID` under Settings, Secrets and variables, Actions. They expire now and then, and the job fails until you replace them.

## Change the rules

Edit `config.js` for point values, playoff size, people listed under two names, and seasons ESPN doesn't have.
