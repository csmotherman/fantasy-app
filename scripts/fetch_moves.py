"""Bring trades, pickups and weekly player scores from ESPN into data/moves.json.

Runs right after fetch_league.py, with the same ESPN_S2 and SWID secrets:
    ESPN_S2=... SWID=... python scripts/fetch_moves.py            # finished seasons already saved are skipped
    ESPN_S2=... SWID=... python scripts/fetch_moves.py --all      # fetch every season again

What is saved: completed trades, completed pickups, and who was on each roster each week.
What is never saved: cookies, ESPN account IDs, and offers that were declined, cancelled or never answered.
A season that fails to load keeps the data it already had.

ESPN lists the players only for trades the cookie's owner was part of. The rest come from its player cards,
and if a trade isn't there either, from which players changed rosters that week, when only one answer fits.
Every trade says where its players came from: "espn", "card", "roster", or no source when they aren't known.
"""
import collections, datetime, json, os, pathlib, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from fetch_league import API, POSITIONS, ROOT, player_names

BENCH = {20, 21}                       # bench and injured reserve


def ask(url, cookies, view, flt=None, **params):
    import requests
    why = ""
    for wait in (0, 2, 6):
        time.sleep(wait)
        try:
            r = requests.get(url, params={"view": view, **params}, cookies=cookies, headers={"x-fantasy-filter": json.dumps(flt)} if flt else {}, timeout=60)
            if r.ok:
                d = r.json()
                return d[0] if isinstance(d, list) and d else d
            why = f"HTTP {r.status_code}"
            if r.status_code in (400, 401, 403, 404):
                break
        except (requests.RequestException, ValueError) as e:
            why = type(e).__name__
    raise RuntimeError(why)


def when(t):
    return t.get("processDate") or t.get("proposedDate") or 0


def legs(t):
    return {(i["playerId"], i["fromTeamId"], i["toTeamId"]) for i in t.get("items") or [] if i.get("type") == "TRADE" and i.get("playerId")}


def completed_trades(txs):
    """One row per trade that went through. ESPN logs each as an offer, an acceptance and sometimes a league review."""
    by_id, groups, refused, upheld = {t["id"]: t for t in txs}, collections.defaultdict(list), set(), {}
    alone = []
    for t in txs:
        kind, ref = t.get("type"), t.get("relatedTransactionId")
        if kind == "TRADE_ACCEPT" and ref:
            groups[ref].append(t)
        elif kind == "TRADE_VETO" and ref:
            refused.add(ref)
        elif kind == "TRADE_UPHOLD" and ref:
            upheld[ref] = max(upheld.get(ref, 0), when(t))
        elif kind == "TRADE_UPHOLD" and t.get("status") == "EXECUTED" and legs(t):
            alone.append(t)            # 2018 keeps the whole trade on the review entry
    out = [{"id": t["id"][:8], "ref": t["id"], "team": t["teamId"], "w": t.get("scoringPeriodId") or 0, "at": when(t), "legs": legs(t), "src": "espn"} for t in alone]
    for ref, g in groups.items():
        if ref in refused and ref not in upheld:
            continue                   # a single vote against doesn't stop a trade that was then upheld
        if all(str(t.get("status")).startswith("CANCEL") for t in g):
            continue
        done = [t for t in g if t.get("executionType") == "PROCESS" and t.get("status") == "EXECUTED"]
        said = next((t for t in g if t.get("executionType") == "EXECUTE"), g[0])
        found = next((legs(t) for t in done + g if legs(t)), None) or legs(by_id.get(ref, {}))
        weeks = [t.get("scoringPeriodId") or 0 for t in g] + [t.get("scoringPeriodId") or 0 for t in txs if t.get("type") == "TRADE_UPHOLD" and t.get("relatedTransactionId") == ref]
        out.append({"id": ref[:8], "ref": ref, "team": said["teamId"], "w": max(weeks), "w0": min(weeks), "at": max([when(t) for t in g] + [upheld.get(ref, 0)]), "legs": found or set(), "src": "espn" if found else None})
    return sorted(out, key=lambda t: t["at"])


def card_legs(cards):
    """Trades as they appear on player cards, by offer id."""
    best = {}
    for c in cards:
        for t in (c.get("transactions") or []) + ((c.get("player") or {}).get("transactions") or []):
            if t.get("type") in ("TRADE_ACCEPT", "TRADE_UPHOLD") and t.get("status") == "EXECUTED":
                for key in {t.get("relatedTransactionId"), t.get("id")} - {None}:
                    best[key] = best.get(key, set()) | legs(t)
    return best


def from_rosters(trades, rosters, adds):
    """Fill the trades nobody lists, using players who changed teams without a pickup. Only when one answer fits."""
    explained = {(k, p, a, b) for t in trades for p, a, b in t["legs"] for k in range(max(0, t.get("w0", t["w"])), t["w"] + 3)}
    swaps = collections.defaultdict(set)
    for k in sorted(rosters):
        for p, a in rosters.get(k - 1, {}).items():
            b = rosters[k].get(p)
            if b and b != a and not any(w in (k - 1, k) and to == b for w, to in adds.get(p, [])) and (k, p, a, b) not in explained:
                swaps[(k, frozenset((a, b)))].add((p, a, b))
    swaps = {s: v for s, v in swaps.items() if len({a for _, a, _ in v}) == 2}          # something went each way
    todo = [t for t in trades if not t["legs"]]
    fits = {id(t): {s for s in swaps if t["team"] in s[1] and t.get("w0", t["w"]) <= s[0] <= t["w"] + 1} for t in todo}
    moved = True
    while moved:
        moved = False
        for t in todo:
            if t["legs"]:
                continue
            mine = fits[id(t)]
            only = [s for s in mine if not any(s in fits[id(o)] for o in todo if o is not t and not o["legs"])]
            pick = next(iter(mine)) if len(mine) == 1 and only else only[0] if len(only) == 1 else None
            if pick:
                t["legs"], t["src"], moved = set(swaps[pick]), "roster", True
                for o in todo:
                    fits[id(o)].discard(pick)
    return trades


def read_season(year, get, names, owner, draft_rosters=None):
    """get(view, filter, **params) returns ESPN's answer; owner maps team ids to manager ids."""
    info = get(["mTeam", "mSettings", "mStatus"])
    status = info.get("status") or {}
    last = min(18, status.get("finalScoringPeriod") or 18, status.get("latestScoringPeriod") or 18)
    txs, rosters, lineups, people = {}, {}, collections.defaultdict(dict), dict(names)
    for week in range(0, 19):
        for t in get(["mTransactions2"], scoringPeriodId=week).get("transactions") or []:
            txs[t["id"]] = t
    for week in range(1, last + 1):
        rosters[week] = {}
        for g in get(["mMatchup", "mMatchupScore"], scoringPeriodId=week).get("schedule") or []:
            for side in ("home", "away"):
                s = g.get(side) or {}
                for e in (s.get("rosterForCurrentScoringPeriod") or {}).get("entries") or []:
                    pool, p = e.get("playerPoolEntry") or {}, e.get("playerId")
                    who = pool.get("player") or {}
                    if who.get("fullName"):
                        people[p] = (who["fullName"], POSITIONS.get(who.get("defaultPositionId")))
                    if p not in rosters[week] and s["teamId"] in owner:
                        rosters[week][p] = s["teamId"]
                        lineups[owner[s["teamId"]]].setdefault(week, []).extend([p, 0 if e.get("lineupSlotId") in BENCH else 1, round(pool.get("appliedStatTotal") or 0, 2)])
    txs = list(txs.values())
    picks = (get(["mDraftDetail"]).get("draftDetail") or {}).get("picks") or []
    rosters[0] = {q["playerId"]: q["teamId"] for q in picks if q.get("playerId")} or draft_rosters or {}

    adds, pickups = [], collections.defaultdict(list)
    for t in sorted(txs, key=when):
        if t.get("type") in ("FREEAGENT", "WAIVER") and t.get("status") == "EXECUTED":
            for i in t.get("items") or []:
                if i.get("type") == "ADD" and i.get("toTeamId") in owner:
                    adds.append([t.get("scoringPeriodId") or 0, day(when(t)), owner[i["toTeamId"]], i["playerId"], "W" if t["type"] == "WAIVER" else "F"])
                    pickups[i["playerId"]].append((t.get("scoringPeriodId") or 0, i["toTeamId"]))

    trades = completed_trades(txs)
    if any(not t["legs"] for t in trades):
        ids, cards = sorted({p for r in rosters.values() for p in r} | {i["playerId"] for t in txs for i in t.get("items") or [] if i.get("playerId")}), []
        try:
            for k in range(0, len(ids), 40):
                cards += get(["kona_playercard"], {"players": {"filterIds": {"value": ids[k:k + 40]}, "filterStatsForTopScoringPeriodIds": {"value": last, "additionalValue": [f"00{year}", f"10{year}"]}}}).get("players") or []
        except RuntimeError as e:
            print(f"{year}: player cards stopped at {len(cards)} ({e})")
        known = card_legs(cards)
        for c in cards:
            who = c.get("player") or {}
            if who.get("fullName"):
                people.setdefault(c.get("id"), (who["fullName"], POSITIONS.get(who.get("defaultPositionId"))))
        for t in trades:
            if not t["legs"] and known.get(t["ref"]):
                t["legs"], t["src"] = known[t["ref"]], "card"
        from_rosters(trades, rosters, pickups)

    rows = []
    for t in trades:
        items = sorted([p, owner[a], owner[b]] for p, a, b in t["legs"] if a in owner and b in owner)
        sides = sorted({x for _, a, b in items for x in (a, b)}) or [owner.get(t["team"])]
        rows.append({"id": f"{year}-{t['id']}", "w": t["w"], "d": day(t["at"]), "m": sides, "items": items, **({"src": t["src"]} if t["src"] else {})})
    count = lambda k: sum((x.get("transactionCounter") or {}).get(k) or 0 for x in info.get("teams", []))
    used = {p for x in rows for p, _, _ in x["items"]} | {a[3] for a in adds} | {p for r in rosters.values() for p in r}
    slots = ((info.get("settings") or {}).get("rosterSettings") or {}).get("lineupSlotCounts") or {}
    over = bool(status.get("finalScoringPeriod")) and (status.get("latestScoringPeriod") or 0) > status["finalScoringPeriod"]
    season = {"final": over or not status.get("isActive", True), "official": {"trades": count("trades") // 2, "adds": count("acquisitions")}, "slots": {k: v for k, v in slots.items() if v},
              "trades": rows, "adds": adds, "lineups": {m: {str(w): v for w, v in sorted(x.items())} for m, x in sorted(lineups.items())}}
    return season, {str(p): list(people.get(p) or (f"Player {p}", None)) for p in used}


def day(ms):
    return datetime.datetime.fromtimestamp(ms / 1000, datetime.timezone(datetime.timedelta(hours=-5))).date().isoformat() if ms else None


def check(year, s):
    """Problems that mean a season shouldn't be saved."""
    got, want = len(s["trades"]), s["official"]["trades"]
    if got != want:
        return f"found {got} trades, but ESPN counts {want}"
    if not s["lineups"]:
        return "no weekly rosters"
    return None


def main(everything=False):
    target, league = ROOT / "data" / "moves.json", json.loads((ROOT / "data" / "league.json").read_text(encoding="utf-8"))
    old = json.loads(target.read_text(encoding="utf-8")) if target.exists() else {"schema": 1, "players": {}, "seasons": {}}
    cookies, league_id = {"espn_s2": os.environ.get("ESPN_S2"), "SWID": os.environ.get("SWID")}, int(os.environ.get("LEAGUE_ID") or 1378398)
    cookies = {k: v for k, v in cookies.items() if v}
    changed = False
    for year in sorted({t["s"] for t in league["teams"]}):
        saved = old["seasons"].get(str(year))
        if saved and saved.get("final") and not everything:
            print(f"{year}: already saved")
            continue
        owner = {t["tid"]: t["m"] for t in league["teams"] if t["s"] == year and "tid" in t}
        try:
            if not owner:
                raise RuntimeError("run fetch_league.py first, so teams can be matched to managers")
            url = f"{API}/seasons/{year}/segments/0/leagues/{league_id}"
            season, players = read_season(year, lambda view, flt=None, **p: ask(url, cookies, view, flt, **p), player_names(year, cookies), owner)
            problem = check(year, season)
            src = collections.Counter(t.get("src") or "players unknown" for t in season["trades"])
            print(f"{year}: {len(season['trades'])} trades {dict(src)}, {len(season['adds'])} pickups" + (f". Not saved: {problem}" if problem else ""))
            if not problem:
                old["seasons"][str(year)] = season; old["players"].update(players); changed = True
        except Exception as e:
            print(f"{year}: could not load ({type(e).__name__}: {e}); any saved data for this season is kept")
    if not old["seasons"]:
        sys.exit("No season could be loaded. Nothing was changed.")
    if changed:
        old["refreshed"] = datetime.date.today().isoformat()
        tmp = target.with_suffix(".tmp"); tmp.write_text(dump(old), encoding="utf-8"); json.loads(tmp.read_text(encoding="utf-8")); tmp.replace(target)
        print("Wrote", target)


def dump(d):
    j = lambda x: json.dumps(x, ensure_ascii=False, separators=(",", ":"))
    return '{"schema":1,"refreshed":' + j(d["refreshed"]) + ',\n"players":' + j(dict(sorted(d["players"].items()))) + ',\n"seasons":{\n' + ",\n".join(f'"{y}":' + j(s) for y, s in sorted(d["seasons"].items())) + "\n}}\n"


if __name__ == "__main__":
    main("--all" in sys.argv)
