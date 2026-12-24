// League rules and display choices. Edit this file, not the engine.
export default {
  // Original legacy formula ("v1"). Kept exactly as it was so old rankings stay comparable.
  points: { title: 10, runnerUp: 5, third: 2, playoffs: 3, topScorer: 3, lastPlace: -3, netWin: 0.25 },
  // Version 2 adds this for finishing as the top seed.
  pointsV2: { regTitle: 4 },
  // League-member-confirmed results missing from ESPN exports. Keep these separate from imported stats.
  historicalChampions: [{ year: 2017, champion: "jett-h", source: "League member confirmed" }],
  // Smallest samples allowed on rate-based leaderboards.
  minimums: { careerGames: 26, seasons: 2, playoffGames: 3, rivalryGames: 5 },
};
