# League archive UX audit — December 2026

## Findings and changes
The archive contained extensive statistics already. Discoverability, not a lack of statistics, was the primary issue. The original home page mixed nine top-five lists, results, standings, facts, current records and directories. It now leads with current competitive status and the reigning champion, then key journeys, recent games and compact summaries. The other rankings are still available through their canonical destinations.

The desktop navigation is now Home, Seasons, Managers, Hall of Fame, Record Book, GOAT Debate, Explore. Explore groups legacy/history, matchups/competition, and research. Feature names are included in global search. Existing historical links remain functional.

- GOAT Debate: a transparent, adjustable percentile model, including custom weights; original legacy ranking remains separate.
- Rivalry Center: scoped head-to-head matrix and leaderboards, scoped pair histories, streaks, championship-bracket eliminations.
- Unluckiness Index: schedule deficit, deficit per 13 played games, top-three and above-median scoring losses.
- Record Watch: active chases, career milestones, and new/tied records. No implied prediction.
- Triple Crown Club: completed-season winners and two-crown near misses; no premature winner credit.
- Dynasty Tracker: consecutive completed three/five-season windows, best per manager or all windows.
- What If?: median game, random weekly matchups and swapped schedules, with hypothetical playoff cutoff comparisons.
- Personal Hall of Fame: manager directory with trophies and personal records, grouped profile navigation; detailed legacy breakdown remains under performance.
- Stat Finder: starting questions and progressively disclosed filters for game context, score, margin, opponent, seed, weekly rank, season honors and scoring finish.
- Record Book: categories-first entry and searchable full archive; champion timeline and championship table are separate Hall of Fame views.

The previous status label treated eliminated semifinalists as still alive. The standings now distinguish championship finalists and eliminated managers. Title conversion uses completed playoff trips, which is also now explicit in labels.

## Guardrails
All new calculations use the shared engine; data files and official records are not modified by these features. Raw point totals can be influenced by scoring changes; compare with era-adjusted scoring and all-play rates. GOAT weighting and eligibility are subjective product decisions, not objective historical facts. Schedule scenarios retain weekly scores and are not alternative playoff forecasts. Ranking rules are stated in the UI.

## Next audit priorities
1. Deepen Record Watch with display of exact tied holders, surpassed thresholds, current rank changes, and season-week record categories. Add an explicit historical record progression view.
2. Add era-adjusted record views and side-by-side season-length/scoring-setting comparisons, especially for raw totals across formats.
3. Add a draft class explorer and pick-level value metrics once reliable player fantasy production and team ownership history are available.
4. Collect and verify historical lineup, bench, waivers, trades, projections and player scores before adding start/sit efficiency, roster management, trade impact and draft ROI. Do not invent missing history.
5. Extend What If with schedule replacement restrictions, alternate playoff qualification rules and exact exhaustive schedules when feasible. Keep hypothetical results separate from the official archive.
6. Add real-device responsive checks and keyboard/accessibility regression tests; keep table horizontal scroll localized and avoid repeated navigation at narrower widths.
7. Maintain automated data checks after every import and test bracket completion and multi-week matchups before adding any new historical metrics.

# Organization audit, 22 December 2026

## What was wrong
- Phones and computers had different menus: seven destinations on a computer, five on a phone. The Hall of Fame wasn't in the phone bar or on Explore.
- Nine of 28 ordinary searches found nothing ("2025 draft", "record book", "who is the best"), and "hall of fame" didn't find the Hall of Fame.
- The same subject lived in several places under different names: trophies in three, champions in two Hall of Fame views, luck in two, career rankings in two unlinked sections.
- On a phone, up to 8 of 11 tabs sat off the edge of the screen.

## The rule now
`src/map.js` is the only list of pages. The menus, section links, All pages, and search are all built from it, and `tests/map.test.js` fails if a page is missing from it.

- **Seasons:** All seasons, Luck, What If?, League trends
- **Managers:** All managers, Rivalries, Compare, Trophy cabinets
- **Hall of Fame:** Titles and awards, GOAT Debate, All-time rankings, Dynasties, Triple Crown
- **Records:** Record Book, Record Watch, Milestones, Stat Finder

Every page shows its section's links at the top. On phones, tabs are one dropdown that shows every choice.

## Merged or renamed (old links redirect)
- Championship history is now under the champions timeline; award definitions are under Statistical honors.
- The old Trophy cabinets tab and Personal Hall of Fame are one page, Trophy cabinets.
- Unluckiness Index and Luck and schedule are two tabs of Luck.
- Removed from home: the Scoring leader panel. Points are in the standings beside it.

### Organization follow-up
- Dashboard prioritizes active matchups and standings, links directly to standings / weekly results or playoffs, and shows a single compact archive navigation area.
- Trophy Room defaults to one season ledger; history timeline is a separate view. Regular-season awards appear as soon as earned, with unfinished podiums pending. Award winners can be filtered by year, manager and category; linked manager cabinets group years by award.
- Manager profiles use five groups; Legacy, balanced GOAT and Elo remain explicitly distinct measures.
- Search is a testable module with manager-specific intent, exact week and season routes, grouped results with supporting values, and both meanings of playoff streak. Unknown words no longer silently disappear.
- The scenario simulator shows before/after rank and score and weighted category changes. The official data and ranking methodology are not modified.
- Tests crawl generated links, exercise every valid current playoff winner combination, and validate the league. Browser smoke QA covers seven widths in Chromium and WebKit, including sticky identity columns, sharing images and search result navigation. Run it with `python scripts/browser_smoke.py --browser chromium` after installing Playwright and its browser.
