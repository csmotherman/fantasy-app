"""Importer tests: python -m unittest discover tests"""
import copy, json, pathlib, sys, tempfile, unittest
sys.dont_write_bytecode = True
sys.path.insert(0, str(pathlib.Path(__file__).parent.parent / "scripts"))
import fetch_league as F


def espn(year, final=True):
    side = lambda t, a, b=None: {"teamId": t, "totalPoints": round(a + (b or 0), 2), "pointsByScoringPeriod": {"1": a} if b is None else {"2": a, "3": b}}
    g = lambda i, p, tier, a, b, w: {"id": i, "matchupPeriodId": p, "playoffTierType": tier, "home": a, "away": b, "winner": w}
    s = [g(1, 1, "NONE", side(1, 100), side(2, 90), "HOME"), g(2, 1, "NONE", side(3, 80), side(4, 70), "HOME"),
         g(3, 2, "WINNERS_BRACKET", side(1, 50, 60), side(4, 40, 41), "HOME"), g(4, 2, "WINNERS_BRACKET", side(2, 50, 50), side(3, 40, 41), "HOME"),
         g(5, 3, "WINNERS_BRACKET", side(1, 99), side(2, 101), "AWAY" if final else "UNDECIDED"), g(6, 3, "WINNERS_CONSOLATION_LADDER", side(3, 60), side(4, 61), "AWAY"), {"id": 7, "matchupPeriodId": 1, "home": side(1, 5)}]
    who = [("{A}", "pat", "smith"), ("{B}" if year < 2021 else "{B2}", "Lee", "Jones"), ("{C}", "Sam", "Ray"), ("{D}", "Sam", "Roe")]
    return {"teams": [{"id": i + 1, "name": f"T{i}", "owners": [w[0]] + (["{A}"] if i == 3 else []), "primaryOwner": w[0], "playoffSeed": i + 1, "record": {"overall": {"wins": i % 2 == 0 and 1 or 0, "losses": i % 2, "ties": 0, "pointsFor": 1, "pointsAgainst": 1}}} for i, w in enumerate(who)],
            "members": [{"id": w[0], "firstName": w[1], "lastName": w[2]} for w in who], "schedule": s,
            "settings": {"name": "X", "scheduleSettings": {"playoffTeamCount": 4, "matchupPeriodCount": 1, "matchupPeriods": {"1": [1], "2": [2, 3], "3": [4]}}, "scoringSettings": {"scoringItems": [{"statId": 53, "points": 1}]}}}


class Import(unittest.TestCase):
    def setUp(self):
        self.d = F.finish("X", 2021, [F.parse(2020, espn(2020)), F.parse(2021, espn(2021, False))])

    def test_accounts_never_leave(self):
        self.assertNotIn("{", F.dump(self.d).replace("{\"", "").replace("{\n", ""))

    def test_identity(self):
        self.assertEqual({m["name"] for m in self.d["managers"]}, {"Pat S.", "Lee J.", "Sam Ray", "Sam Roe"})   # Lee changed accounts; two Sams stay apart
        self.assertEqual([t["co"] for t in self.d["teams"] if "co" in t], [["Pat S."], ["Pat S."]])

    def test_classification(self):
        g = {x["id"]: x for x in self.d["games"]}
        self.assertEqual([g[f"2020-{k}"]["type"] for k in ("1-1", "2-3", "3-5", "3-6")], ["REG", "WB", "WB", "3P"])
        self.assertEqual(g["2020-2-3"]["weeks"], [[2, 50, 40], [3, 60, 41]]); self.assertEqual(g["2020-2-3"]["len"], 2)
        self.assertIs(g["2021-3-5"]["done"], False); self.assertEqual([s["status"] for s in self.d["seasons"]], ["complete", "in progress"]); self.assertEqual(len(g), 12)

    def test_merge_is_safe(self):
        once, r1 = F.merge({}, copy.deepcopy(self.d)); twice, r2 = F.merge(once, copy.deepcopy(self.d))
        self.assertEqual((r2["added"], r2["updated"]), (0, 0)); self.assertEqual(once["games"], twice["games"])
        partial = {**self.d, "games": [], "teams": [], "seasons": []}; kept, _ = F.merge(once, partial); self.assertEqual(len(kept["games"]), 12)
        bad = {"managers": [], "games": [{**self.d["games"][0], "as": None}, {**self.d["games"][1], "a": "nobody"}, self.d["games"][2], self.d["games"][2]]}
        self.assertEqual(len(F.merge(once, bad)[1]["rejected"]), 3)

    def test_slurs_are_never_saved(self):
        for n in ("N1gger x", "a nigg a", "Nig8er", "f4ggs"):
            self.assertEqual(F.team_name(n), F.HIDDEN)
        for n in ("Nigua", "Snigglers"[:4] + "ow", "Spicy Tacos", "Chicken Kiev", "Get the  Kamara"):
            self.assertEqual(F.team_name(n), " ".join(n.split()))

    def test_corrections_and_csv(self):
        d = F.correct(copy.deepcopy(self.d), [{"id": "2020-1-1", "as": 105, "reason": "stat fix"}])
        self.assertEqual(d["games"][0]["as"], 105); self.assertEqual(d["corrections"][0]["was"], {"as": 100})
        with tempfile.TemporaryDirectory() as t:
            p = pathlib.Path(t) / "g.csv"; p.write_text("season,week,type,manager_a,manager_b,score_a,score_b\n2020,9,REG,Pat S.,lee-j,88.5,90\n")
            self.assertEqual(F.from_csv(p, self.d)["games"][0]["b"], "lee-j")
            out = pathlib.Path(t) / "league.json"; F.save(self.d, out); F.save(F.from_csv(p, self.d), out); self.assertEqual(len(json.loads(out.read_text())["games"]), 13)


if __name__ == "__main__":
    unittest.main()
