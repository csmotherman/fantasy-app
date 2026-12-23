"""The latest from ESPN, merged into the saved history. Used by api/live.py on every visit (nothing is written)."""
import concurrent.futures as cf, datetime, json, os, threading, time
import fetch_league as L, fetch_moves as M

KEEP = 60                              # seconds an answer is reused
memory, lock = {}, threading.Lock()


def answer(part):
    with lock:                         # visitors who arrive together share one trip to ESPN
        at, body = memory.get(part, (0, None))
        if time.time() - at > KEEP:
            body = {"league": league, "moves": moves}[part]()
            memory[part] = (time.time(), body)
        return body


def reason(e):
    if "401" in str(e) or "403" in str(e):
        return "ESPN refused. The cookies are " + ("expired or wrong." if os.environ.get("ESPN_S2") else "not set up on Vercel.")
    return "ESPN didn't answer as expected."


def saved(name):
    f = L.ROOT / "data" / name
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else {}


def cookies():
    return {k: v.strip() for k, v in {"espn_s2": os.environ.get("ESPN_S2"), "SWID": os.environ.get("SWID")}.items() if v}


def league_id():
    return int(os.environ.get("LEAGUE_ID") or 1378398)


def stamp():
    return datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")


def league():
    """The whole history: saved seasons as they are, unfinished and new ones straight from ESPN."""
    old, jar = saved("league.json"), cookies()
    year = L.get(L.API, {})["currentSeasonId"]
    try:
        now = L.get_season(league_id(), year, jar)
    except RuntimeError as e:          # not renewed yet this year
        if "404" not in str(e):
            raise
        year -= 1
        now = L.get_season(league_id(), year, jar)
    years = {s["year"] for s in old["seasons"] if s["status"] != "complete"} | {year}
    years |= {y for y in now.get("status", {}).get("previousSeasons", []) if y not in {s["year"] for s in old["seasons"]}}

    def part(y):
        got = L.parse(y, now if y == year else L.get_season(league_id(), y, jar), names := L.player_names(y, jar))
        return got if names else (*got[:3], [], got[4])          # without names the saved draft is better
    with cf.ThreadPoolExecutor(4) as pool:
        parts = list(pool.map(part, sorted(years)))
    out, _ = L.merge(old, L.finish(now["settings"]["name"], year, parts, bool(os.environ.get("FULL_NAMES"))))
    return {**L.correct(out, saved("corrections.json") or []), "live": stamp()}


def moves():
    """Only the seasons that can still change. The page adds them to the saved file."""
    teams, old, out = answer_league()["teams"], saved("moves.json").get("seasons", {}), {"schema": M.FORMAT, "seasons": {}, "players": {}, "live": stamp()}
    for y in sorted({t["s"] for t in teams if not (old.get(str(t["s"])) or {}).get("final")}):
        url = f"{L.API}/seasons/{y}/segments/0/leagues/{league_id()}"
        season, players = M.read_season(y, lambda view, flt=None, **p: M.ask(url, cookies(), view, flt, **p), L.player_names(y, cookies()), {t["tid"]: t["m"] for t in teams if t["s"] == y and "tid" in t})
        problem = M.check(y, season)
        if problem:
            print(f"{y}: {problem}")
            continue
        out["seasons"][str(y)] = season
        out["players"].update(players)
    return out


def answer_league():                   # called while the lock is held
    at, body = memory.get("league", (0, None))
    if time.time() - at > KEEP:
        memory["league"] = (time.time(), league())
    return memory["league"][1]
