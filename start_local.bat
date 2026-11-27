@echo off
echo ========================================================
echo   ChurnGuard AI - Starting Local React + FastAPI App
echo   Zero AWS Cost Mode (USE_S3=False)
echo ========================================================
echo.
echo   Web UI:   http://localhost:8000
echo   API Docs: http://localhost:8000/docs
echo.
cd /d "%~dp0"
python src/api.py
pause
