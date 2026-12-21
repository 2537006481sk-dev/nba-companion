@echo off
setlocal
cd /d %~dp0
if not exist backend\.env copy backend\.env.example backend\.env >nul
start "NBA API" cmd /k "cd /d %~dp0backend && if not exist .venv python -m venv .venv && call .venv\Scripts\activate.bat && pip install -r requirements.txt && uvicorn app.main:app --reload --host 0.0.0.0 --port 8000"
start "NBA Web" cmd /k "cd /d %~dp0frontend && npm install && npm run dev"
echo Backend and frontend terminals have been opened.
echo Open the Vite URL shown in the frontend terminal, usually http://localhost:5173
