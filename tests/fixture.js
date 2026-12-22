// A tiny league with every awkward case: size change, name change, a missed season, a tie, two-week playoffs, a season in progress.
let n = 0; const G = (s, p, type, a, b, as, bs, o = {}) => ({ id: `${s}-${p}-${++n}`, s, p, type, a, b, as, bs, ...o });
const T = (s, m, name, w, l, t, pf, pa, seed, finish = null) => ({ s, m, name, w, l, t, pf, pa, seed, finish });
export const league = () => { n = 0; return { schema: 2, name: "Test", year: 2022, refreshed: "2022-12-01",
  managers: ["Ann A.", "Bob B.", "Cat C.", "Dan D.", "Eve E.", "Fay F."].map((name, i) => ({ id: "abcdef"[i], name, active: i !== 4 })),
  seasons: [{ year: 2020, size: 4, status: "complete", playoffTeams: 2 }, { year: 2021, size: 6, status: "complete", playoffTeams: 4 }, { year: 2022, size: 4, status: "in progress", playoffTeams: 2 }],
  teams: [T(2020, "a", "Aces", 3, 0, 0, 330, 270, 1, 2), T(2020, "b", "Bees", 2, 1, 0, 300, 290, 2, 1), T(2020, "c", "Cats", 0, 2, 1, 260, 300, 3, 4), T(2020, "d", "Dogs", 0, 2, 1, 250, 280, 4, 3),
    T(2021, "a", "Aces 2", 1, 1, 0, 200, 210, 4, 1), T(2021, "b", "Bees", 2, 0, 0, 230, 180, 1, 2), T(2021, "c", "Cats", 1, 1, 0, 215, 190, 2, 3), T(2021, "d", "Dogs", 1, 1, 0, 205, 200, 3, 4), T(2021, "e", "Eels", 1, 1, 0, 190, 200, 5, 9), T(2021, "f", "Foxes", 0, 2, 0, 160, 220, 6, 9),
    T(2022, "a", "Aces", 1, 0, 0, 100, 90, 1), T(2022, "b", "Bees", 0, 1, 0, 90, 100, 3), T(2022, "c", "Cats", 1, 0, 0, 95, 80, 2), T(2022, "f", "Foxes", 0, 1, 0, 80, 95, 4)],
  games: [G(2020, 1, "REG", "a", "b", 110, 100), G(2020, 1, "REG", "c", "d", 90, 90), G(2020, 2, "REG", "a", "c", 120, 80), G(2020, 2, "REG", "b", "d", 110, 100), G(2020, 3, "REG", "a", "d", 100, 60), G(2020, 3, "REG", "b", "c", 90, 90 - 0.0001 + 0.0001 - 0 - 0, { bs: 89.99, win: "a" }),
    G(2020, 4, "WB", "a", "b", 210, 220, { len: 2, weeks: [[4, 120, 100], [5, 90, 120]] }), G(2020, 4, "CONS", "c", "d", 300, 10),
    G(2021, 1, "REG", "a", "b", 90, 120), G(2021, 1, "REG", "c", "d", 115, 95), G(2021, 1, "REG", "e", "f", 100, 80), G(2021, 2, "REG", "a", "f", 110, 80), G(2021, 2, "REG", "b", "e", 110, 90), G(2021, 2, "REG", "c", "d", 100, 110),
    G(2021, 3, "WB", "b", "a", 90, 91), G(2021, 3, "WB", "c", "d", 80, 100), G(2021, 4, "WB", "a", "d", 130, 100, { round: null }), G(2021, 4, "3P", "b", "c", 100, 70),
    G(2022, 1, "REG", "a", "b", 100, 90), G(2022, 1, "REG", "c", "f", 95, 80), G(2022, 2, "REG", "a", "c", 0, 0, { done: false })] }; };
