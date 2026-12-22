"""Pull a league's full ESPN history into data/league.js.

Usage:
    pip install requests
    ESPN_S2=... SWID=... python scripts/fetch_league.py

The two cookies are only needed for private leagues. They are read from the
environment and never written to disk. ESPN account IDs are left out of the file.
"""
import datetime
import json
import os
import pathlib
import sys

import requests

LEAGUE_ID = int(os.environ.get("LEAGUE_ID") or 1378398)
OUT = pathlib.Path(__file__).resolve().parent.parent / "data" / "league.js"
BASE = "https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl"
VIEWS = ["mTeam", "mSettings", "mStandings", "mMatchup", "mMatchupScore"]
COOKIES = {k: v for k, v in {"espn_s2": os.environ.get("ESPN_S2"), "SWID": os.environ.get("SWID")}.items() if v}


def get_season(year):
    urls = [f"{BASE}/seasons/{year}/segments/0/leagues/{LEAGUE_ID}", f"{BASE}/leagueHistory/{LEAGUE_ID}"]
    if year < 2018:
        urls.reverse()
    status = None
    for url in urls:
        params = {"view": VIEWS}
        if "leagueHistory" in url:
            params["seasonId"] = year
        r = requests.get(url, params=params, cookies=COOKIES, timeout=60)
        status = r.status_code
        if r.ok:
            data = r.json()
            data = data[0] if isinstance(data, list) and data else data
            if data and data.get("teams"):
                return data
    raise RuntimeError(f"{year}: ESPN returned HTTP {status}")


def parse(year, data):
    """Return (teams, games). Managers are keyed by account ID until names are settled."""
    members = {m["id"]: m for m in data.get("members", [])}
    schedule = [g for g in data.get("schedule", []) if "home" in g and "away" in g]
    decided = [g for g in schedule if g.get("winner", "UNDECIDED") != "UNDECIDED"]
    bracket = [g for g in decided if g.get("playoffTierType") == "WINNERS_BRACKET"]
    playoff_teams = data["settings"]["scheduleSettings"]["playoffTeamCount"]
    finished = len(bracket) >= playoff_teams - 1  # a knockout needs one game fewer than its teams

    owner_of, teams = {}, []
    for t in data["teams"]:
        ids = t.get("owners") or []
        owner = t.get("primaryOwner") or (ids[0] if ids else f"unknown-{year}-{t['id']}")
        m = members.get(owner, {})
        name = f"{m.get('firstName', '')} {m.get('lastName', '')}".strip() or m.get("displayName") or "Unknown"
        owner_of[t["id"]] = owner
        rec = t["record"]["overall"]
        teams.append({
            "season": year, "owner": owner, "manager": " ".join(name.split()).title(),
            "team": t.get("name") or f"{t.get('location', '')} {t.get('nickname', '')}".strip(),
            "w": rec["wins"], "l": rec["losses"], "t": rec["ties"],
            "pf": round(rec["pointsFor"], 2), "pa": round(rec["pointsAgainst"], 2),
            "seed": t.get("playoffSeed") or 99,
            "finish": (t.get("rankFinal") or t.get("rankCalculatedFinal") or None) if finished else None,
        })
    games = [{
        "season": year, "week": g["matchupPeriodId"], "type": g.get("playoffTierType") or "NONE",
        "a": owner_of[g["home"]["teamId"]], "b": owner_of[g["away"]["teamId"]],
        "ap": round(g["home"]["totalPoints"], 2), "bp": round(g["away"]["totalPoints"], 2),
    } for g in decided]
    return teams, games


def shorten(names):
    """'Pat Smith' becomes 'Pat S.', unless two different people would end up the same."""
    short = {n: f"{n.split()[0]} {n.split()[-1][0]}." if " " in n else n for n in set(names.values())}
    taken = list(short.values())
    return {owner: short[n] if taken.count(short[n]) == 1 else n for owner, n in names.items()}


def settle_names(teams, games):
    """Use each person's latest name everywhere, then drop the account IDs."""
    latest = {}
    for t in sorted(teams, key=lambda t: t["season"]):
        latest[t["owner"]] = t["manager"]
    if not os.environ.get("FULL_NAMES"):
        latest = shorten(latest)
    for t in teams:
        t["manager"] = latest[t.pop("owner")]
    for g in games:
        g["a"], g["b"] = latest[g["a"]], latest[g["b"]]


def write(league):
    rows = lambda key: ",\n".join("  " + json.dumps(r, ensure_ascii=False) for r in league[key])
    head = json.dumps({k: v for k, v in league.items() if k not in ("teams", "games")}, ensure_ascii=False)[:-1]
    OUT.write_text(f'window.LEAGUE = {head},\n"teams": [\n{rows("teams")}\n],\n"games": [\n{rows("games")}\n]}};\n', encoding="utf-8")


def main():
    year = requests.get(BASE, timeout=60).json()["currentSeasonId"]
    try:
        current = get_season(year)
    except RuntimeError:  # league not renewed yet this year
        year -= 1
        current = get_season(year)
    years = sorted({y for y in current.get("status", {}).get("previousSeasons", []) if y < year} | {year})

    teams, games = [], []
    for y in years:
        t, g = parse(y, current if y == year else get_season(y))
        teams += t
        games += g
        print(f"{y}: {len(t)} teams, {len(g)} games")
    settle_names(teams, games)
    write({"name": current["settings"]["name"], "year": year, "updated": datetime.date.today().isoformat(), "teams": teams, "games": games})
    print("Wrote", OUT)


if __name__ == "__main__":
    try:
        main()
    except RuntimeError as e:
        sys.exit(f"{e}. For a private league, check that ESPN_S2 and SWID are set and not expired.")
