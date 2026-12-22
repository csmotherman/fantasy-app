# Audit and plan

## What the audit found (22 December 2026)

- **Real:** top three for 2018 to 2025; career records, playoff trips and scoring titles for 14 managers through the 2026 regular season; 2026 team names and records. All came from ESPN through the league's own notebook.
- **Missing at the time, loaded since:** season standings, weekly scores, brackets, drafts. The live site hid the features that needed them.
- **Made up:** nothing on the live site. An earlier preview used stand-in scores and said so. This version has no sample data.
- **Calculations:** duplicated between the notebook and the old `stats.js`; now in one engine with tests.
- **Identity:** three people changed ESPN accounts. They're matched by name and given stable IDs that don't depend on the account or team name.
- **Format changes:** 8 teams in 2018 and 10 since. Four playoff teams every year. The regular season was 13 weeks in 2018, 12 in 2019 and 2020, and 13 since. Playoff rounds were one week in 2018 and two weeks from 2019 on. Scoring settings changed after 2018, 2019 and 2024.

## Decisions

- **No framework or database.** The full league is a few hundred kilobytes and changes weekly at most, so a static site with one validated JSON file is faster and simpler to look after.
- **The original legacy formula is untouched.** Version 2 adds regular-season titles, and both can be viewed.
- **Fifth place and below follow the regular season**, by league rule.
- **Old links redirect** to the new pages.
- **Admin access is repository access**, rather than a login on a public page.

## Built, and filled in by the ESPN import

Game logs, matchup pages, brackets, weekly results, all-play, luck, schedule strength, era-adjusted scoring, streaks, single-game records, milestones, rivalries, trend charts, simulations, strength ratings, scouting reports, Stat Finder, draft boards.

## Not built

| Feature | What it needs |
|---|---|
| Lineup efficiency, bench points, best players | Weekly rosters with player scores for each season |
| Draft value, steals and busts | Season points for every drafted player |
| Trades, waivers, FAAB | ESPN transaction history, which may not exist for older seasons |
| Projection error, comebacks | Projections or in-game scores saved at the time. ESPN doesn't provide these afterwards |
