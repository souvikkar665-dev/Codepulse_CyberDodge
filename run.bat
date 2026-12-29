@echo off
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe python -m venv .venv || goto :fail
.venv\Scripts\python.exe -m pip install -q -r requirements.txt || goto :fail
.venv\Scripts\python.exe start.py %*
if errorlevel 1 goto :fail
exit /b 0
:fail
echo.
echo Something failed. Check that Python 3.10 or newer is installed and on PATH.
pause
exit /b 1
