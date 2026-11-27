@echo off
setlocal enabledelayedexpansion
title ChurnGuard AI - Local Launcher
cd /d "%~dp0"

echo ========================================================
echo   ChurnGuard AI - Customer Retention ^& Churn MLOps
echo   One-Click Local Launcher (Owner: Aleem)
echo ========================================================
echo.

:: Pick virtual environment Python if present, otherwise system Python
set "PY_CMD=python"
if exist "venv\Scripts\python.exe" (
    set "PY_CMD=venv\Scripts\python.exe"
)

where !PY_CMD! >nul 2>&1
if errorlevel 1 (
    if not exist "venv\Scripts\python.exe" (
        echo [ERROR] Python was not found in PATH.
        echo Please install Python 3.12+ or create a venv in this folder.
        pause
        exit /b 1
    )
)

set "USE_S3=False"
set "PORT=8000"

:: Check if port 8000 is already listening
netstat -ano | findstr ":8000 " | findstr "LISTENING" >nul 2>&1
if not errorlevel 1 (
    echo [INFO] ChurnGuard AI is already running on http://localhost:8000
    echo Opening browser...
    start "" "http://localhost:8000"
    timeout /t 2 /nobreak >nul
    exit /b 0
)

echo   Web UI:   http://localhost:8000
echo   API Docs: http://localhost:8000/docs
echo.
echo   Starting server and opening browser in 3 seconds...
echo   (Close this window or press Ctrl+C to stop the server)
echo ========================================================
echo.

:: Open browser automatically once FastAPI finishes booting
start "" /b cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:8000"

"!PY_CMD!" app.py

if errorlevel 1 (
    echo.
    echo [ERROR] Server stopped unexpectedly. Check the error message above.
    pause
)
endlocal
