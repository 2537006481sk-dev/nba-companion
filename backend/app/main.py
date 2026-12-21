from __future__ import annotations

import os
import re
from datetime import datetime, timezone

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool

from . import nba_service

load_dotenv()

app = FastAPI(
    title="NBA Companion API",
    version="0.1.0",
    description="NBA Live CDN data proxy for the NBA Companion PWA.",
)

origins = [item.strip() for item in os.getenv(
    "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
).split(",") if item.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=False,
    allow_methods=["GET"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def unexpected_error_handler(_request, exc: Exception):
    # Do not leak stack traces or upstream response bodies to the browser.
    return JSONResponse(
        status_code=502,
        content={
            "status": "upstream_error",
            "message": "NBA 数据源暂时不可用。请稍后重试，或检查后端网络/代理设置。",
            "detail": str(exc)[:240],
            "updatedAt": datetime.now(timezone.utc).isoformat(),
        },
    )


@app.get("/api/health")
async def health():
    return {
        "status": "ok",
        "service": "nba-companion-api",
        "nbaApiProxyConfigured": bool(os.getenv("NBA_API_PROXY", "").strip()),
        "time": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/api/scoreboard")
async def scoreboard():
    try:
        result = await run_in_threadpool(nba_service.get_scoreboard)
        return {"status": "ok", **result}
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail={
                "message": "暂时无法获取 NBA 实时赛程。NBA 上游可能超时或限制了当前服务器网络。",
                "reason": str(exc)[:240],
            },
        ) from exc


def validate_game_id(game_id: str) -> None:
    if not re.fullmatch(r"\d{10}", game_id):
        raise HTTPException(status_code=400, detail="game_id 必须是 10 位数字字符串。")


@app.get("/api/games/{game_id}/boxscore")
async def boxscore(game_id: str):
    validate_game_id(game_id)
    try:
        return {"status": "ok", **await run_in_threadpool(nba_service.get_boxscore, game_id)}
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail={"message": "暂时无法获取这场比赛的球员技术统计。", "reason": str(exc)[:240]},
        ) from exc


@app.get("/api/games/{game_id}/playbyplay")
async def playbyplay(game_id: str):
    validate_game_id(game_id)
    try:
        return {"status": "ok", **await run_in_threadpool(nba_service.get_playbyplay, game_id)}
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail={"message": "暂时无法获取这场比赛的文字直播。", "reason": str(exc)[:240]},
        ) from exc


# In the production container, serve the built React/PWA frontend from the
# same origin as the API. This keeps deployment simple and avoids CORS setup.
frontend_dist = os.getenv("FRONTEND_DIST", "/app/frontend_dist")
if os.path.isdir(frontend_dist):
    app.mount("/", StaticFiles(directory=frontend_dist, html=True), name="frontend")
