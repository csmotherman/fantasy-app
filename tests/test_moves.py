"""Run with: python tests/test_moves.py"""
import pathlib, sys, unittest
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "scripts"))
import fetch_moves as F


def tx(id, type, status="EXECUTED", ref=None, team=1, items=(), how="EXECUTE", week=3):
    return {"id": id, "type": type, "status": status, "relatedTransactionId": ref, "teamId": team, "scoringPeriodId": week, "proposedDate": 1, "executionType": how,
            "items": [{"playerId": p, "type": k, "fromTeamId": a, "toTeamId": b} for p, k, a, b in items]}


SWAP = [(10, "TRADE", 1, 2), (20, "TRADE", 2, 1)]


class Trades(unittest.TestCase):
    def count(self, *t):
        return F.completed_trades(list(t))

    def test_one_trade_logged_three_ways_counts_once(self):
        got = self.count(tx("offer", "TRADE_PROPOSAL", "PENDING", items=SWAP), tx("a", "TRADE_ACCEPT", ref="offer"), tx("b", "TRADE_ACCEPT", ref="offer", how="PROCESS", items=SWAP), tx("c", "TRADE_UPHOLD", ref="offer"))
        self.assertEqual(len(got), 1)
        self.assertEqual(got[0]["legs"], {(10, 1, 2), (20, 2, 1)})

    def test_offers_that_went_nowhere_are_ignored(self):
        self.assertEqual(self.count(tx("o", "TRADE_PROPOSAL", "CANCELED", items=SWAP), tx("d", "TRADE_DECLINE", ref="o")), [])

    def test_vetoed_and_cancelled_trades_do_not_count(self):
        self.assertEqual(self.count(tx("a", "TRADE_ACCEPT", ref="o"), tx("v", "TRADE_VETO", ref="o")), [])
        self.assertEqual(self.count(tx("a", "TRADE_ACCEPT", "CANCELED", ref="o")), [])

    def test_a_vote_against_does_not_stop_an_upheld_trade(self):
        self.assertEqual(len(self.count(tx("a", "TRADE_ACCEPT", ref="o"), tx("v", "TRADE_VETO", ref="o"), tx("u", "TRADE_UPHOLD", ref="o"))), 1)

    def test_2018_trades_live_on_the_review_entry(self):
        self.assertEqual(self.count(tx("u", "TRADE_UPHOLD", items=SWAP))[0]["legs"], {(10, 1, 2), (20, 2, 1)})

    def test_players_come_from_cards_when_the_log_hides_them(self):
        cards = [{"id": 10, "transactions": [tx("b", "TRADE_ACCEPT", ref="o", items=SWAP)]}, {"id": 5, "transactions": [tx("z", "TRADE_ACCEPT", "PENDING", ref="q", items=SWAP)]}]
        self.assertEqual(F.card_legs(cards)["o"], {(10, 1, 2), (20, 2, 1)})
        self.assertNotIn("q", F.card_legs(cards))

    def test_a_season_that_disagrees_with_espn_is_not_saved(self):
        self.assertIn("ESPN counts 2", F.check(2025, {"trades": [1], "official": {"trades": 2}, "lineups": {"a": 1}}))


if __name__ == "__main__":
    unittest.main()
