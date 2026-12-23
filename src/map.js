// The site map. Every menu, the section links, the "All pages" list and search are built from this one list,
// so a page added here shows up everywhere, on phones and computers alike.
// Each page: [address, name, what it answers, extra words people search for]
export const SECTIONS = [
  { id: "seasons", name: "Seasons", about: "What happened, year by year", pages: [
    ["seasons", "All seasons", "Pick a year to see everything that happened in it.", "year years history schedule"],
    ["unlucky", "Luck", "Who the schedule helped and who it robbed.", "luckiest unluckiest unlucky unluckiness index robbed schedule expected wins strength of schedule"],
    ["whatif", "What If?", "Replay a season with random, swapped or league-median opponents.", "simulation simulate median hypothetical swap random schedule"],
    ["analytics", "League trends", "Scoring, close games and what it takes to win a title.", "analytics charts graphs scoring average margin close games titles"]] },
  { id: "managers", name: "Managers", about: "One person, or two against each other", pages: [
    ["managers", "All managers", "Every career, with stats, history and playoffs.", "profile profiles people teams owners players"],
    ["rivalries", "Rivalries", "Head-to-head records for every pair.", "rivalry center rivals head to head h2h matchup versus record against"],
    ["lineups", "Start/sit accuracy", "Who starts the best available players, and who leaves points on the bench.", "start sit accuracy optimal lineup efficiency bench mistakes roster best starts points left on bench"],
    ["moves", "Trades and pickups", "Every trade and waiver pickup, and who came out ahead.", "trade traded trading waiver waivers wire free agent agents adds drops transactions moves best worst lopsided partner deals"],
    ["compare", "Compare", "Two to four careers side by side.", "comparison side by side managers versus"],
    ["personal", "Trophy cabinets", "Everyone's trophies and league records held.", "personal hall of fame trophies trophy case awards cabinet achievements honors"]] },
  { id: "hall", name: "Hall of Fame", about: "Champions, and who's the greatest", pages: [
    ["hall", "Trophy Room", "Every champion, plus trophies and awards by season.", "hall of fame champion championships championship history winners titles trophies trophy leaderboard awards honors runner up third"],
    ["goat", "GOAT Debate", "Rank careers by what you think matters most.", "greatest best ever manager goat ranking who is number one legacy"],
    ["analytics/rankings", "All-time rankings", "Legacy score, performance and strength rating.", "ranking best manager legacy points elo rating power leaderboard all time greatest worst"],
    ["dynasty", "Dynasties", "The best three- and five-season runs.", "dynasty tracker peak era dominance"],
    ["triple", "Triple Crown", "Title, best record and most points in one year.", "triple crown club sweep"]] },
  { id: "records", name: "Records", about: "The most, the least and the longest", pages: [
    ["records", "Record Book", "The highest, lowest, longest and worst of everything.", "record book records most least highest lowest longest streak blowout shame"],
    ["watch", "Record Watch", "Records within reach right now.", "chase chasing close to breaking upcoming"],
    ["records/milestones", "Milestones", "First and fastest to 50 wins, 10,000 points and more.", "milestone first fastest career wins points games"],
    ["finder", "Stat Finder", "Build your own search of every game and season.", "query search filter database custom statistics stats games"]] }
];
export const HELP = [["explore", "All pages", "Every page on the site, in one list.", "site map menu index"], ["guide", "Stats guide", "What every number means.", "glossary definitions help explain formula how calculated meaning"], ["coverage", "Data coverage", "What the site knows, season by season.", "data missing sources updated refresh espn"]];
export const ALL = [...SECTIONS.flatMap(s => s.pages), ...HELP];

// Pages that belong to a menu item without living under its address.
const UNDER = [[/^analytics\/luck/, "unlucky"], [/^matchups/, "seasons"], [/^teams/, "seasons"]];
/** Which section and menu item an address belongs to. */
export function locate(path) {
  const p = UNDER.find(([r]) => r.test(path))?.[1] || path;
  const hit = ALL.filter(([h]) => p === h || p.startsWith(h + "/")).sort((a, b) => b[0].length - a[0].length)[0];
  return { section: SECTIONS.find(s => s.pages.includes(hit)) || null, item: hit?.[0] || null };
}
