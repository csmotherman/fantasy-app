"""Bring ESPN league history into data/league.json, safely.

In a notebook (cookies already in ESPN_S2 and SWID):
    run(1378398, ESPN_S2, SWID)                 # writes league.json next to the notebook
From the repo:
    ESPN_S2=... SWID=... python scripts/fetch_league.py            # refresh from ESPN
    python scripts/fetch_league.py import path/to/league.json      # merge an export
    python scripts/fetch_league.py import path/to/games.csv        # add or fix games by hand
Add --dry-run to preview without writing.

Cookies are only sent to ESPN. They are never written to disk, and neither are ESPN account IDs.
A season that fails to load keeps the data it already had.
"""
import csv, datetime, hashlib, json, os, pathlib, re, sys

API = "https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl"
VIEWS = ["mTeam", "mSettings", "mStandings", "mMatchup", "mMatchupScore", "mDraftDetail"]
POSITIONS = {1: "QB", 2: "RB", 3: "WR", 4: "TE", 5: "K", 16: "D/ST"}
ROOT = pathlib.Path(__file__).resolve().parent.parent if "__file__" in globals() else pathlib.Path(".")


# Team names with slurs are never saved. Crude jokes are left alone.
SLURS = re.compile(r"n[i1!|]+[gq68]{2,}[e3a@uo]|f[a@4]gg|\bk[i1]ke|\bch[i1]nk|\bsp[i1]c\b|r[e3]t[a@4]rd|tr[a@4]nn", re.I)
HIDDEN = "Team name hidden"


def team_name(name):
    name = " ".join(name.split())
    return HIDDEN if SLURS.search(name.replace(" ", "")) or SLURS.search(name) else name


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def get(url, cookies, params=None, headers=None):
    import requests
    r = requests.get(url, params=params, cookies=cookies, headers=headers, timeout=60)
    if not r.ok:
        raise RuntimeError(f"ESPN returned HTTP {r.status_code}")
    d = r.json()
    return d[0] if isinstance(d, list) and d and "teams" in d[0] else d


def get_season(league_id, year, cookies):
    urls = [f"{API}/seasons/{year}/segments/0/leagues/{league_id}", f"{API}/leagueHistory/{league_id}"]
    error = None
    for url in urls if year >= 2018 else urls[::-1]:
        try:
            d = get(url, cookies, {"view": VIEWS, **({"seasonId": year} if "leagueHistory" in url else {})})
            if isinstance(d, dict) and d.get("teams"):
                return d
        except RuntimeError as e:
            error = error or e         # the first answer says why; the second address is only a fallback
    raise error or RuntimeError("no teams returned")


def player_names(year, cookies):
    try:
        rows = get(f"{API}/seasons/{year}/players", cookies, {"view": "players_wl"}, {"x-fantasy-filter": json.dumps({"filterActive": {"value": True}})})
        return {p["id"]: (p.get("fullName"), POSITIONS.get(p.get("defaultPositionId"))) for p in rows}
    except Exception:
        return {}


def weekly(side):
    return {int(k): round(v, 2) for k, v in (side.get("pointsByScoringPeriod") or {}).items()}


def parse(year, d, players=None):
    """Turn one ESPN season into our format, with managers still keyed by ESPN account."""
    sched, scoring = d["settings"]["scheduleSettings"], d["settings"].get("scoringSettings", {})
    size, spots = sched["playoffTeamCount"], {int(k): v for k, v in (sched.get("matchupPeriods") or {}).items()}
    members = {m["id"]: m for m in d.get("members", [])}

    def person(i):
        m = members.get(i, {})
        return " ".join(f"{m.get('firstName', '')} {m.get('lastName', '')}".split()).title() or m.get("displayName") or "Unknown"

    owner, teams, people = {}, [], {}
    for t in d["teams"]:
        ids = t.get("owners") or []
        main = t.get("primaryOwner") or (ids[0] if ids else f"unknown-{year}-{t['id']}")
        owner[t["id"]], people[main] = main, person(main)
        for i in ids:
            people[i] = person(i)
        r = t["record"]["overall"]
        teams.append({"s": year, "tid": t["id"], "m": main, "name": team_name(t.get("name") or f"{t.get('location', '')} {t.get('nickname', '')}"), "w": r["wins"], "l": r["losses"], "t": r["ties"],
                      "pf": round(r["pointsFor"], 2), "pa": round(r["pointsAgainst"], 2), "seed": t.get("playoffSeed") or 99, "finish": t.get("rankFinal") or t.get("rankCalculatedFinal") or None, "co": [i for i in ids if i != main]})

    raw = [g for g in d.get("schedule", []) if g.get("home", {}).get("teamId") in owner and g.get("away", {}).get("teamId") in owner]
    decided = lambda g: g.get("winner", "UNDECIDED") != "UNDECIDED"
    bracket = [g for g in raw if g.get("playoffTierType") == "WINNERS_BRACKET"]
    finished = len([g for g in bracket if decided(g)]) >= size - 1          # a knockout needs one game fewer than its teams
    periods = sorted({g["matchupPeriodId"] for g in bracket})
    out = {t for g in bracket if decided(g) and len(periods) > 1 and g["matchupPeriodId"] == periods[-2] for t in [g["away" if g["winner"] == "HOME" else "home"]["teamId"]]}

    games = []
    for g in raw:
        tier, a, b, p = g.get("playoffTierType") or "NONE", g["home"], g["away"], g["matchupPeriodId"]
        kind = "REG" if tier == "NONE" else "WB" if tier == "WINNERS_BRACKET" else "3P" if periods and p == periods[-1] and {a["teamId"], b["teamId"]} == out else "CONS"
        wa, wb = weekly(a), weekly(b)
        wks = [w for w in spots.get(p, sorted(wa)) if w in wa and w in wb]
        row = {"id": f"{year}-{p}-{g['id']}", "s": year, "p": p, "type": kind, "a": owner[a["teamId"]], "b": owner[b["teamId"]], "as": round(a.get("totalPoints", 0), 2), "bs": round(b.get("totalPoints", 0), 2)}
        if not decided(g):
            row["done"] = False
        else:
            row["win"] = {"HOME": "a", "AWAY": "b"}.get(g["winner"], "t")
            span = len(spots.get(p, [])) or 1
            if span > 1:
                row["len"] = span
                if len(wks) == span and abs(sum(wa[w] for w in wks) - row["as"]) < 0.02 and abs(sum(wb[w] for w in wks) - row["bs"]) < 0.02:
                    row["weeks"] = [[w, wa[w], wb[w]] for w in wks]
        games.append(row)

    items = {i["statId"]: i.get("points", 0) for i in scoring.get("scoringItems", [])}
    season = {"year": year, "size": len(teams), "status": "complete" if finished else "in progress", "playoffTeams": size, "regWeeks": sched.get("matchupPeriodCount"), "rounds": len(periods) or None,
              "roundWeeks": sched.get("playoffMatchupPeriodLength"), "ppr": items.get(53, 0), "scoringId": hashlib.md5(json.dumps(sorted(items.items())).encode()).hexdigest()[:6] if items else None, "tiebreak": sched.get("playoffSeedingRule")}
    draft = []
    for q in (d.get("draftDetail") or {}).get("picks") or []:
        name, pos = (players or {}).get(q.get("playerId"), (None, None))
        if q.get("teamId") in owner:
            draft.append({"s": year, "r": q["roundId"], "p": q["roundPickNumber"], "o": q.get("overallPickNumber"), "m": owner[q["teamId"]], "player": name or f"Player {q.get('playerId')}", "pos": pos, **({"bid": q["bidAmount"]} if q.get("bidAmount") else {}), **({"keeper": True} if q.get("keeper") else {})})
    return season, teams, games, draft, people


def finish(name, year, parts, full_names=False):
    """Settle names, swap ESPN accounts for stable public IDs, and assemble the file."""
    latest = {}
    for part in sorted(parts, key=lambda p: p[0]["year"]):
        latest.update(part[4])
    short = {n: f"{n.split()[0]} {n.split()[-1][0]}." if " " in n and not full_names else n for n in set(latest.values())}
    clash = {s for s in short.values() if list(short.values()).count(s) > 1}
    show = {acct: n if short[n] in clash else short[n] for acct, n in latest.items()}     # the same full name on two accounts is one person
    ident = {acct: slug(n) for acct, n in show.items()}
    teams, games, draft, seasons = [], [], [], []
    for s, t, g, dr, _ in parts:
        seasons.append(s)
        teams += [{**x, "m": ident[x["m"]], "co": [show[c] for c in x["co"] if ident[c] != ident[x["m"]]]} for x in t]
        games += [{**x, "a": ident[x["a"]], "b": ident[x["b"]]} for x in g]
        draft += [{**x, "m": ident[x["m"]]} for x in dr]
    for t in teams:
        if not t["co"]:
            del t["co"]
    ids = {t["m"] for t in teams}
    active = {t["m"] for t in teams if t["s"] == year}
    people = {ident[a]: show[a] for a in latest if ident[a] in ids}
    return {"schema": 2, "name": name, "year": year, "source": "ESPN Fantasy", "refreshed": datetime.date.today().isoformat(),
            "managers": [{"id": i, "name": n, "active": i in active} for i, n in sorted(people.items())], "seasons": seasons, "teams": teams, "games": games, "draft": draft}


def fetch(league_id, espn_s2=None, swid=None, full_names=False):
    cookies = {k: v for k, v in {"espn_s2": espn_s2, "SWID": swid}.items() if v}
    year = get(API, {})["currentSeasonId"]
    try:
        now = get_season(league_id, year, cookies)
    except RuntimeError:                      # not renewed yet this year
        year -= 1
        now = get_season(league_id, year, cookies)
    parts, failed = [], []
    for y in sorted({y for y in now.get("status", {}).get("previousSeasons", []) if y < year} | {year}):
        try:
            d = now if y == year else get_season(league_id, y, cookies)
            part = parse(y, d, player_names(y, cookies))
            parts.append(part)
            wk = [g for g in part[2] if g.get("len", 1) > 1]
            print(f"{y}: {len(part[1])} teams, {len(part[2])} games, {len(part[3])} draft picks" + (f", weekly scores for {sum('weeks' in g for g in wk)} of {len(wk)} multi-week games" if wk else ""))
        except Exception as e:
            failed.append(y)
            print(f"{y}: could not load ({e}); any saved data for this season is kept")
    if not parts:
        raise RuntimeError("no seasons could be loaded")
    out = finish(now["settings"]["name"], year, parts, full_names)
    out["failed"] = failed
    return out


# ---------- Merging ----------
KEYS = {"seasons": lambda x: x["year"], "teams": lambda x: (x["s"], x["m"]), "games": lambda x: x["id"], "draft": lambda x: (x["s"], x["r"], x["p"]), "managers": lambda x: x["id"]}


def check(row, kind, managers):
    if kind == "games":
        if row.get("type") not in ("REG", "WB", "3P", "CONS"):
            return "unknown game type"
        if row["a"] == row["b"] or row["a"] not in managers or row["b"] not in managers:
            return "unknown or repeated manager"
        if not all(isinstance(row.get(k), (int, float)) and 0 <= row[k] < 1000 for k in ("as", "bs")):
            return "score missing or out of range"
    if kind == "teams" and (row["m"] not in managers or min(row["w"], row["l"], row["t"]) < 0):
        return "unknown manager or bad record"
    return None


def merge(old, new):
    """Add and update by key; never delete. Running the same import twice changes nothing."""
    out, report = {**old, **{k: v for k, v in new.items() if k not in KEYS and k != "failed"}}, {"added": 0, "updated": 0, "same": 0, "rejected": []}
    managers = {m["id"] for m in old.get("managers", []) + new.get("managers", [])}
    for kind, key in KEYS.items():
        rows, seen = {key(x): x for x in old.get(kind, [])}, set()
        for x in new.get(kind, []):
            k, why = key(x), check(x, kind, managers)
            if k in seen:
                why = "duplicate in the import"
            seen.add(k)
            if why:
                report["rejected"].append(f"{kind} {k}: {why}")
            elif k not in rows:
                rows[k] = x; report["added"] += 1
            else:
                merged = {**rows[k], **x}
                report["same" if merged == rows[k] else "updated"] += 1
                rows[k] = merged
        out[kind] = list(rows.values())
    if "managers" in new and new.get("teams"):
        now = {t["m"] for t in out["teams"] if t["s"] == out["year"]}
        for m in out["managers"]:
            m["active"] = m["id"] in now
    if out.get("teams"):                      # the hand-reported totals are only needed until real standings exist
        out.pop("summary", None); out.pop("current", None)
        for s in out["seasons"]:
            s.pop("podium", None)
    return out, report


def correct(league, fixes):
    """Apply data/corrections.json: [{"id": game, "as": 101.2, "bs": 99, "reason": "...", "date": "..."}]"""
    games, log = {g["id"]: g for g in league.get("games", [])}, []
    for f in fixes:
        g = games.get(f["id"])
        if g:
            was = {k: g.get(k) for k in ("as", "bs", "win") if k in f}
            g.update({k: f[k] for k in ("as", "bs", "win", "weeks") if k in f}); log.append({**f, "was": was})
    if fixes:
        league["corrections"] = log
    return league


def from_csv(path, old):
    ids, games = {m["name"].lower(): m["id"] for m in old["managers"]} | {m["id"]: m["id"] for m in old["managers"]}, []
    for r in csv.DictReader(pathlib.Path(path).read_text(encoding="utf-8").splitlines()):
        a, b = (ids.get(r[k].strip().lower(), r[k]) for k in ("manager_a", "manager_b"))
        num = lambda v: float(v) if v.strip() else None
        s, p = int(r["season"]), int(r["week"])
        games.append({"id": r.get("id") or f"{s}-{p}-{a}-{b}", "s": s, "p": p, "type": r.get("type") or "REG", "a": a, "b": b, "as": num(r["score_a"]), "bs": num(r["score_b"])})
    return {"games": games}


def dump(d):
    keep = {k: v for k, v in d.items() if k not in KEYS}
    rows = lambda k: ",\n".join(json.dumps(x, ensure_ascii=False, separators=(",", ":")) for x in d.get(k, []))
    return json.dumps(keep, ensure_ascii=False, indent=1)[:-2] + "".join(f',\n "{k}": [\n{rows(k)}\n ]' for k in KEYS) + "\n}\n"


def save(new, target, fixes=None, dry=False):
    target = pathlib.Path(target)
    old = json.loads(target.read_text(encoding="utf-8")) if target.exists() else {}
    out, rep = merge(old, new)
    out = correct(out, fixes or [])
    print(f"Added {rep['added']}, updated {rep['updated']}, unchanged {rep['same']}, rejected {len(rep['rejected'])}")
    for r in rep["rejected"][:20]:
        print("  rejected:", r)
    if not dry:
        tmp = target.with_suffix(".tmp"); tmp.write_text(dump(out), encoding="utf-8"); json.loads(tmp.read_text(encoding="utf-8")); tmp.replace(target)
        print("Wrote", target)
    return out


def run(league_id, espn_s2=None, swid=None, out="league.json", full_names=False):
    pathlib.Path(out).unlink(missing_ok=True)
    save(fetch(league_id, espn_s2, swid, full_names), out)


if __name__ == "__main__" and "__file__" in globals():
    args = [a for a in sys.argv[1:] if a != "--dry-run"]
    target, fixfile = ROOT / "data" / "league.json", ROOT / "data" / "corrections.json"
    fixes = json.loads(fixfile.read_text()) if fixfile.exists() else []
    try:
        if args[:1] == ["import"]:
            old = json.loads(target.read_text(encoding="utf-8"))
            new = from_csv(args[1], old) if args[1].endswith(".csv") else json.loads(pathlib.Path(args[1]).read_text(encoding="utf-8"))
        else:
            new = fetch(int(os.environ.get("LEAGUE_ID") or 1378398), os.environ.get("ESPN_S2"), os.environ.get("SWID"), bool(os.environ.get("FULL_NAMES")))
        save(new, target, fixes, "--dry-run" in sys.argv)
    except RuntimeError as e:
        sys.exit(f"Refresh failed: {e}. Nothing was changed. For a private league, check that ESPN_S2 and SWID are set and not expired.")
