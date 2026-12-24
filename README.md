# Brandon High School fantasy football history

A statistics site and archive for one ESPN fantasy football league. Plain HTML, CSS and JavaScript modules: no build step, no dependencies.

## Load or refresh the data

**In a notebook** that already has your cookies in `ESPN_S2` and `SWID`:

    import requests
    exec(requests.get("https://raw.githubusercontent.com/csmotherman/fantasy-app/main/scripts/fetch_league.py").text)
    run(1378398, ESPN_S2, SWID)

That saves `league.json` next to the notebook. Then, in this project:

    python scripts/fetch_league.py import path/to/league.json --dry-run   # preview
    python scripts/fetch_league.py import path/to/league.json             # save
    npm run validate                                                      # check it against official standings

**Straight from the command line:** `ESPN_S2='...' SWID='{...}' python scripts/fetch_league.py`

- Imports add and update; they never delete. Running one twice changes nothing.
- A season that fails to load keeps its saved data.
- The cookies work like a password. Never put them in a file here. ESPN account IDs are never saved, and last names are shortened to an initial (`FULL_NAMES=1` keeps them).

**By hand:** import a CSV with the columns `season,week,type,manager_a,manager_b,score_a,score_b`. Types are `REG`, `WB` (championship bracket), `3P` (third-place game) and `CONS`.

**Corrections:** add to `data/corrections.json`, for example `[{"id": "2021-3-14", "as": 101.2, "reason": "stat correction", "date": "2026-12-22"}]`. They're reapplied on every import and listed on the Data coverage page.

**Historical championships without statistics:** `config.js` contains league-member-confirmed champions for years missing from the ESPN export (2017: Jett H.). These count for trophies and title-based rankings, but never create standings, matchup scores, playoff trips, or detailed career statistics. If ESPN later supplies that season, the imported record takes precedence.

**Automatic updates (optional):** `.github/workflows/update.yml` refreshes the data on Tuesdays in season once you add `ESPN_S2` and `SWID` under Settings, Secrets and variables, Actions. It won't publish data that fails validation.

Only people who can push to this repository can publish data. There's no admin login on the site, so there's nothing there to break into.

## Run and test

    npm start        # http://localhost:8000
    npm test         # statistics engine and importer
    npm run validate # the real data

## Where things are

| Path | What it does |
|---|---|
| `src/engine.js` | Every calculation: records, all-play, expected wins, luck, playoffs, awards, ratings, simulations, validation |
| `src/records.js` | The record book: one definition per record |
| `src/insights.js` | Recaps, scouting reports, facts and record watch, written from the numbers |
| `src/pages.js`, `src/ui.js`, `src/app.js` | Pages; tables, charts and art; routing, search and sharing |
| `src/guide.js` | The stats guide |
| `config.js` | Legacy weights and minimum sample sizes |
| `data/league.json` | The league |
| `docs/PLAN.md` | Audit, plan and what's left |

Pushing to `main` deploys to Vercel.

## Trades and pickups

The same update job runs `scripts/fetch_moves.py` after the scores and writes `data/moves.json`: completed trades, completed pickups, and every weekly roster with player scores. It uses the same `ESPN_S2` and `SWID` secrets.

- Finished seasons are fetched once and then skipped. Use `python scripts/fetch_moves.py --all` to fetch them again.
- A season is saved only if its number of trades matches ESPN's own count.
- Offers that were declined, cancelled or never answered are not saved, and neither are cookies or ESPN account IDs.
- If this step fails, the scores still update and the saved trades stay as they were.

## Live updates

Opening or refreshing the site asks ESPN for the latest. The saved files in `data/` show first; then `/api/live` (a Vercel function, `api/live.py`) fetches every unfinished season and the page updates itself. Answers are shared for 60 seconds. If ESPN is down, or the new numbers don't add up, the saved copy stays on screen and the page says so.

**One-time setup:** in Vercel, open the project's Settings, then Environment Variables, and add `ESPN_S2` and `SWID` for Production and Preview. Then redeploy. When the cookies expire, replace the values and redeploy.

The Tuesday GitHub job is now only a backup that refreshes the saved copy. The site doesn't depend on it.

### Start/sit accuracy

The Start/sit accuracy page (`#lineups`) uses the saved weekly rosters and the official completed weekly scores. An exact roster optimizer considers the season’s configured starting slots, recorded player positions and FLEX, excludes IR, maximizes actual points, and breaks ties by retaining actual starters. Accuracy = actual starters in that optimal lineup / optimal starters; a fillable open slot counts against the manager. Weekly results also show points left on the bench, perfect lineups, and points efficiency. Career rates are weighted by starter opportunities. By default the leaderboard includes the regular season and championship bracket; its game filter can include all games. It measures hindsight, not pre-kickoff predictability, and historical multi-position eligibility is approximated by stored player positions and observed starting slots.

### Current-manager view

The production UI ranks and displays only managers marked active in the most recent ESPN league data. Former manager profiles, search entries, roster pages, standalone leaderboards, draft rows and manager selectors are excluded. Relevant historic matchups and trades retain their results with former participants labelled generically. The original league data and engine calculations retain all historical opponents: official standings, wins, losses, eligibility, titles, Elo, league averages and schedule simulations are not rewritten. Record rankings and GOAT percentiles are computed among current managers only. 
