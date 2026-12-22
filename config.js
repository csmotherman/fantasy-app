// League rules and display choices. Edit this file, not app.js.
window.CONFIG = {
  // Legacy points. Visitors can also change these with the sliders on the page.
  points: { title: 10, runnerUp: 5, third: 2, playoffs: 3, topScorer: 3, lastPlace: -3, netWin: 0.25 },

  // This many teams make the playoffs. Everyone below is placed by regular-season seed.
  playoffTeams: 4,

  // One person listed under two different names: { "Old Name": "Name to show" }
  aliases: {},

  // Seasons ESPN doesn't have: { 2017: ["Champion", "Runner-up", "Third"] }
  extraSeasons: {},
};
