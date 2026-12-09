@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo Error: Node.js is not installed or not in PATH.
  pause
  exit /b 1
)

if not exist "backend\node_modules" (
  echo Installing backend dependencies...
  call npm --prefix backend install
  if errorlevel 1 exit /b 1
)

if not exist "frontend\node_modules" (
  echo Installing frontend dependencies...
  call npm --prefix frontend install
  if errorlevel 1 exit /b 1
)

echo Starting Monitoring the Situation...
start "MTS Backend (3001)" cmd /k "cd /d "%~dp0backend" && npm run dev"
start "MTS Frontend (5173)" cmd /k "cd /d "%~dp0frontend" && npm run dev"

timeout /t 3 /nobreak >nul
start "" "http://localhost:5173"

echo.
echo Backend:  http://localhost:3001
echo Frontend: http://localhost:5173
echo Close the two server windows to stop the app.
endlocal
