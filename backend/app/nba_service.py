from __future__ import annotations

import os
import re
import threading
import time
from datetime import datetime, timezone
from typing import Any

from nba_api.live.nba.endpoints import scoreboard, boxscore, playbyplay


TEAM_NAMES = {
    "ATL": "亚特兰大老鹰", "BOS": "波士顿凯尔特人", "BKN": "布鲁克林篮网",
    "CHA": "夏洛特黄蜂", "CHI": "芝加哥公牛", "CLE": "克利夫兰骑士",
    "DAL": "达拉斯独行侠", "DEN": "丹佛掘金", "DET": "底特律活塞",
    "GSW": "金州勇士", "HOU": "休斯敦火箭", "IND": "印第安纳步行者",
    "LAC": "洛杉矶快船", "LAL": "洛杉矶湖人", "MEM": "孟菲斯灰熊",
    "MIA": "迈阿密热火", "MIL": "密尔沃基雄鹿", "MIN": "明尼苏达森林狼",
    "NOP": "新奥尔良鹈鹕", "NYK": "纽约尼克斯", "OKC": "俄克拉荷马雷霆",
    "ORL": "奥兰多魔术", "PHI": "费城76人", "PHX": "菲尼克斯太阳",
    "POR": "波特兰开拓者", "SAC": "萨克拉门托国王", "SAS": "圣安东尼奥马刺",
    "TOR": "多伦多猛龙", "UTA": "犹他爵士", "WAS": "华盛顿奇才",
}

_CACHE: dict[str, tuple[float, Any]] = {}
_CACHE_LOCK = threading.Lock()


def _cache_get(key: str) -> Any | None:
    with _CACHE_LOCK:
        item = _CACHE.get(key)
        if not item:
            return None
        expires_at, value = item
        if time.monotonic() >= expires_at:
            _CACHE.pop(key, None)
            return None
        return value


def _cache_set(key: str, value: Any, ttl: int) -> None:
    with _CACHE_LOCK:
        _CACHE[key] = (time.monotonic() + max(1, ttl), value)


def _ttl(name: str, default: int) -> int:
    try:
        return max(1, int(os.getenv(name, default)))
    except ValueError:
        return default


def _get_proxy() -> str | None:
    proxy = os.getenv("NBA_API_PROXY", "").strip()
    return proxy or None


def _endpoint_kwargs() -> dict[str, Any]:
    proxy = _get_proxy()
    return {"timeout": 15, **({"proxy": proxy} if proxy else {})}


def _dict_from_endpoint(endpoint: Any) -> dict[str, Any]:
    value = endpoint.get_dict()
    return value if isinstance(value, dict) else {}


def _number(value: Any, default: int = 0) -> int:
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


def _truthy(value: Any) -> bool:
    # The live feed returns "1"/"0" strings, so bool("0") would be True.
    if isinstance(value, str):
        return value.strip().lower() in {"1", "true", "yes", "y"}
    return bool(value)


_ISO_CLOCK = re.compile(r"^PT(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$")


def _iso_clock(value: Any) -> str:
    # "PT08M31.00S" -> "08:31", "PT25M" -> "25:00", anything else kept as-is.
    if not isinstance(value, str):
        return ""
    text = value.strip()
    if not text:
        return ""
    match = _ISO_CLOCK.match(text)
    if not match:
        return text
    minutes = int(match.group(1) or 0)
    seconds = int(float(match.group(2) or 0))
    return f"{minutes:02d}:{seconds:02d}"


def _normalize_game(game: dict[str, Any]) -> dict[str, Any]:
    home = game.get("homeTeam") or {}
    away = game.get("awayTeam") or {}
    home_code = home.get("teamTricode", "")
    away_code = away.get("teamTricode", "")
    status = _number(game.get("gameStatus"), 0)
    status_text = game.get("gameStatusText") or ({1: "未开始", 2: "进行中", 3: "已结束"}.get(status, "状态未知"))
    return {
        "gameId": str(game.get("gameId", "")),
        "gameStatus": status,
        "gameStatusText": status_text,
        "period": _number(game.get("period"), 0),
        "gameClock": _iso_clock(game.get("gameClock")),
        "gameTimeUTC": game.get("gameTimeUTC") or "",
        "gameEt": game.get("gameEt") or "",
        "homeTeam": {
            "teamId": home.get("teamId"), "teamTricode": home_code,
            "teamName": TEAM_NAMES.get(home_code, home.get("teamName") or home_code),
            "teamNameEn": home.get("teamName", ""), "score": _number(home.get("score")),
            "wins": home.get("wins"), "losses": home.get("losses"),
            "periods": home.get("periods") or [],
        },
        "awayTeam": {
            "teamId": away.get("teamId"), "teamTricode": away_code,
            "teamName": TEAM_NAMES.get(away_code, away.get("teamName") or away_code),
            "teamNameEn": away.get("teamName", ""), "score": _number(away.get("score")),
            "wins": away.get("wins"), "losses": away.get("losses"),
            "periods": away.get("periods") or [],
        },
    }


def get_scoreboard() -> dict[str, Any]:
    cache_key = "scoreboard:today"
    cached = _cache_get(cache_key)
    if cached is not None:
        return {**cached, "cached": True}

    raw = _dict_from_endpoint(scoreboard.ScoreBoard(**_endpoint_kwargs()))
    board = raw.get("scoreboard") or {}
    games_raw = board.get("games") or []
    games = [_normalize_game(game) for game in games_raw if isinstance(game, dict)]
    result = {
        "date": board.get("gameDate") or datetime.now(timezone.utc).date().isoformat(),
        "games": games,
        "source": "NBA Live CDN via nba_api",
        "updatedAt": datetime.now(timezone.utc).isoformat(),
        "cached": False,
    }
    _cache_set(cache_key, result, _ttl("SCOREBOARD_CACHE_TTL", 12))
    return result


def _normalize_player(player: dict[str, Any]) -> dict[str, Any]:
    stats = player.get("statistics") or {}
    return {
        "personId": player.get("personId"),
        "name": player.get("nameI") or player.get("name") or "未知球员",
        "nameEn": player.get("name") or "",
        "jerseyNum": player.get("jerseyNum") or "",
        "position": player.get("position") or "",
        "starter": _truthy(player.get("starter")),
        "played": _truthy(player.get("played")),
        "onCourt": _truthy(player.get("oncourt")),
        "minutes": _iso_clock(stats.get("minutes") or stats.get("minutesCalculated") or ""),
        "points": _number(stats.get("points")),
        "rebounds": _number(stats.get("reboundsTotal")),
        "assists": _number(stats.get("assists")),
        "steals": _number(stats.get("steals")),
        "blocks": _number(stats.get("blocks")),
        "turnovers": _number(stats.get("turnovers")),
        "fouls": _number(stats.get("foulsPersonal")),
        "fg": f"{_number(stats.get('fieldGoalsMade'))}/{_number(stats.get('fieldGoalsAttempted'))}",
        "fgPct": stats.get("fieldGoalsPercentage"),
        "threePt": f"{_number(stats.get('threePointersMade'))}/{_number(stats.get('threePointersAttempted'))}",
        "threePtPct": stats.get("threePointersPercentage"),
        "ft": f"{_number(stats.get('freeThrowsMade'))}/{_number(stats.get('freeThrowsAttempted'))}",
        "plusMinus": stats.get("plusMinusPoints"),
    }


def _normalize_team(team: dict[str, Any]) -> dict[str, Any]:
    code = team.get("teamTricode", "")
    stats = team.get("statistics") or {}
    players = team.get("players") or []
    return {
        "teamId": team.get("teamId"),
        "teamTricode": code,
        "teamName": TEAM_NAMES.get(code, team.get("teamName") or code),
        "score": _number(team.get("score")),
        "statistics": {
            "assists": _number(stats.get("assists")),
            "rebounds": _number(stats.get("reboundsTotal")),
            "steals": _number(stats.get("steals")),
            "blocks": _number(stats.get("blocks")),
            "turnovers": _number(stats.get("turnovers")),
            "fg": f"{_number(stats.get('fieldGoalsMade'))}/{_number(stats.get('fieldGoalsAttempted'))}",
            "threePt": f"{_number(stats.get('threePointersMade'))}/{_number(stats.get('threePointersAttempted'))}",
            "ft": f"{_number(stats.get('freeThrowsMade'))}/{_number(stats.get('freeThrowsAttempted'))}",
        },
        "players": [_normalize_player(p) for p in players if isinstance(p, dict)],
    }


def get_boxscore(game_id: str) -> dict[str, Any]:
    cache_key = f"boxscore:{game_id}"
    cached = _cache_get(cache_key)
    if cached is not None:
        return {**cached, "cached": True}

    raw = _dict_from_endpoint(boxscore.BoxScore(game_id=game_id, **_endpoint_kwargs()))
    game = raw.get("game") or {}
    home = game.get("homeTeam") or {}
    away = game.get("awayTeam") or {}
    result = {
        "gameId": game_id,
        "gameStatus": game.get("gameStatus"),
        "gameStatusText": game.get("gameStatusText") or "",
        "period": game.get("period"),
        "gameClock": game.get("gameClock") or "",
        "homeTeam": _normalize_team(home),
        "awayTeam": _normalize_team(away),
        "updatedAt": datetime.now(timezone.utc).isoformat(),
        "source": "NBA Live CDN via nba_api",
        "cached": False,
    }
    _cache_set(cache_key, result, _ttl("BOXSCORE_CACHE_TTL", 8))
    return result


def get_playbyplay(game_id: str) -> dict[str, Any]:
    cache_key = f"playbyplay:{game_id}"
    cached = _cache_get(cache_key)
    if cached is not None:
        return {**cached, "cached": True}

    raw = _dict_from_endpoint(playbyplay.PlayByPlay(game_id=game_id, **_endpoint_kwargs()))
    game = raw.get("game") or {}
    actions = game.get("actions") or []
    events = []
    for action in actions:
        if not isinstance(action, dict):
            continue
        events.append({
            "actionNumber": action.get("actionNumber"),
            "period": action.get("period"),
            "clock": _iso_clock(action.get("clock")),
            "description": action.get("description") or action.get("subType") or action.get("actionType") or "比赛事件",
            "playerName": action.get("playerName") or "",
            "teamTricode": action.get("teamTricode") or "",
            "scoreHome": action.get("scoreHome"),
            "scoreAway": action.get("scoreAway"),
            "actionType": action.get("actionType") or "",
        })
    result = {
        "gameId": game_id,
        "events": events,
        "updatedAt": datetime.now(timezone.utc).isoformat(),
        "source": "NBA Live CDN via nba_api",
        "cached": False,
    }
    _cache_set(cache_key, result, _ttl("PLAYBYPLAY_CACHE_TTL", 8))
    return result
