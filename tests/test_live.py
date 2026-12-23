"""Run with: python tests/test_live.py. ESPN is played by the saved data's own shape; nothing goes online."""
import json, os, pathlib, sys, unittest
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "scripts"))
import fetch_league as L, live


def season(year, wins):
    team = lambda i, w: {"id": i, "name": f"Team {i}", "owners": [f"{{ACCOUNT-{i}}}"], "primaryOwner": f"{{ACCOUNT-{i}}}", "playoffSeed": i, "record": {"overall": {"wins": w, "losses": 1 - w, "ties": 0, "pointsFor": 100.0, "pointsAgainst": 90.0}}}
    return {"teams": [team(1, wins), team(2, 1 - wins)], "members": [{"id": "{ACCOUNT-1}", "firstName": "Ann", "lastName": "Example"}, {"id": "{ACCOUNT-2}", "firstName": "Bob", "lastName": "Sample"}], "status": {"previousSeasons": []},
            "settings": {"name": "Test", "scheduleSettings": {"playoffTeamCount": 2, "matchupPeriodCount": 1, "matchupPeriods": {"1": [1]}}}, "schedule": [{"id": 1, "matchupPeriodId": 1, "winner": "HOME", "home": {"teamId": 1, "totalPoints": 100.0}, "away": {"teamId": 2, "totalPoints": 90.0}}],
            "draftDetail": {"picks": [{"teamId": 1, "roundId": 1, "roundPickNumber": 1, "overallPickNumber": 1, "playerId": 7}]}}


class Live(unittest.TestCase):
    def setUp(self):
        self.kept = (L.get, L.get_season, L.player_names, live.saved); live.memory.clear(); self.calls = 0
        base = L.finish("Test", 2025, [L.parse(2024, season(2024, 0), {7: ("Real Name", "QB")}), L.parse(2025, season(2025, 0), {7: ("Real Name", "QB")})])
        base["seasons"][0]["status"] = "complete"
        L.get = lambda *a, **k: {"currentSeasonId": 2025}
        def one(i, y, jar): self.calls += 1; self.asked = y; return season(y, 1)
        L.get_season, L.player_names, live.saved = one, lambda *a: {}, lambda n: json.loads(json.dumps(base)) if n == "league.json" else {}

    def tearDown(self):
        L.get, L.get_season, L.player_names, live.saved = self.kept

    def test_only_the_open_season_changes(self):
        out = live.answer("league"); wins = {(t["s"], t["m"]): t["w"] for t in out["teams"]}
        self.assertEqual(wins[(2025, "ann-e")], 1); self.assertEqual(wins[(2024, "ann-e")], 0); self.assertEqual(self.calls, 1); self.assertIn("live", out)

    def test_visitors_share_one_answer(self):
        live.answer("league"); live.answer("league"); self.assertEqual(self.calls, 1)

    def test_missing_player_names_never_replace_the_saved_draft(self):
        self.assertEqual({d["player"] for d in live.answer("league")["draft"]}, {"Real Name"})

    def test_nothing_private_goes_out(self):
        os.environ["ESPN_S2"], os.environ["SWID"] = "SECRET-COOKIE", "{SECRET-SWID}"
        try: text = json.dumps(live.answer("league")) + live.reason(RuntimeError("ESPN returned HTTP 401"))
        finally: del os.environ["ESPN_S2"], os.environ["SWID"]
        for bad in ("SECRET", "ACCOUNT", "Example", "Sample"): self.assertNotIn(bad, text)


if __name__ == "__main__":
    unittest.main()
