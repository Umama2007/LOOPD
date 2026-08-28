@echo off
REM ===========================================================================
REM LOOPD launcher for Windows.
REM
REM Double-click this file (or run it from a command prompt) to set up a
REM local Python virtual environment, install dependencies, prepare the
REM database, start the Flask backend, and open LOOPD in your browser.
REM ===========================================================================

setlocal enabledelayedexpansion

set "SCRIPT_DIR=%~dp0"
set "BACKEND_DIR=%SCRIPT_DIR%backend"
set "VENV_DIR=%SCRIPT_DIR%.venv"
if "%PORT%"=="" set "PORT=5000"
set "URL=http://127.0.0.1:%PORT%"

echo.
echo   LOOPD
echo   Work together. Stay in the loop.
echo.

REM ---------------------------------------------------------------------
REM 1. Check Python
REM ---------------------------------------------------------------------
echo Checking Python...

set "PYTHON_BIN="
where python >nul 2>nul
if %ERRORLEVEL%==0 (
    for /f "tokens=2" %%v in ('python --version 2^>^&1') do set "PYVER=%%v"
    echo !PYVER! | findstr /b "3." >nul
    if !ERRORLEVEL!==0 set "PYTHON_BIN=python"
)

if "%PYTHON_BIN%"=="" (
    where py >nul 2>nul
    if !ERRORLEVEL!==0 (
        py -3 --version >nul 2>nul
        if !ERRORLEVEL!==0 set "PYTHON_BIN=py -3"
    )
)

if "%PYTHON_BIN%"=="" (
    echo.
    echo   X  Python 3 was not found on this system.
    echo.
    echo      LOOPD requires Python 3.9 or newer. Please install it from:
    echo        https://www.python.org/downloads/
    echo.
    echo      During installation, make sure to check "Add Python to PATH".
    echo      After installing, run this script again.
    echo.
    pause
    exit /b 1
)

for /f "tokens=*" %%v in ('%PYTHON_BIN% --version 2^>^&1') do echo   OK  Found %%v

REM ---------------------------------------------------------------------
REM 2. Create virtual environment (skip if it already exists)
REM ---------------------------------------------------------------------
if not exist "%VENV_DIR%\Scripts\activate.bat" (
    echo Creating virtual environment...
    %PYTHON_BIN% -m venv "%VENV_DIR%"
    if errorlevel 1 (
        echo   X  Could not create a virtual environment at %VENV_DIR%
        pause
        exit /b 1
    )
    echo   OK  Virtual environment created
) else (
    echo   OK  Virtual environment already exists
)

call "%VENV_DIR%\Scripts\activate.bat"

REM ---------------------------------------------------------------------
REM 3. Upgrade pip
REM ---------------------------------------------------------------------
echo Upgrading pip...
python -m pip install --upgrade pip --quiet
echo   OK  pip is up to date

REM ---------------------------------------------------------------------
REM 4. Install dependencies (only if requirements.txt changed)
REM ---------------------------------------------------------------------
set "REQUIREMENTS_FILE=%BACKEND_DIR%\requirements.txt"
set "STAMP_FILE=%VENV_DIR%\.requirements.stamp"

for /f "delims=" %%h in ('certutil -hashfile "%REQUIREMENTS_FILE%" SHA256 ^| findstr /v "hash CertUtil"') do set "REQS_HASH=%%h"

set "OLD_HASH="
if exist "%STAMP_FILE%" set /p OLD_HASH=<"%STAMP_FILE%"

if not "%REQS_HASH%"=="%OLD_HASH%" (
    echo Installing dependencies...
    pip install -r "%REQUIREMENTS_FILE%" --quiet
    if errorlevel 1 (
        echo   X  Failed to install Python dependencies.
        pause
        exit /b 1
    )
    echo %REQS_HASH%>"%STAMP_FILE%"
    echo   OK  Dependencies installed
) else (
    echo   OK  Dependencies already installed
)

REM ---------------------------------------------------------------------
REM 5. Prepare directories + database
REM ---------------------------------------------------------------------
echo Preparing database...
if not exist "%BACKEND_DIR%\data" mkdir "%BACKEND_DIR%\data"
if not exist "%BACKEND_DIR%\uploads" mkdir "%BACKEND_DIR%\uploads"

if not exist "%SCRIPT_DIR%.env" (
    if exist "%SCRIPT_DIR%.env.example" (
        copy /y "%SCRIPT_DIR%.env.example" "%SCRIPT_DIR%.env" >nul
        echo   !  Created .env from .env.example -- edit it to set a real SECRET_KEY before deploying.
    )
)

echo   OK  Database directory ready (tables are created automatically on startup)

REM ---------------------------------------------------------------------
REM 6. Start the Flask backend in a new window
REM ---------------------------------------------------------------------
echo Starting server...
cd /d "%BACKEND_DIR%"

start "LOOPD Server" /min cmd /c "set PORT=%PORT% && "%VENV_DIR%\Scripts\python.exe" app.py"

echo Waiting for the server to become ready...

set "READY="
for /l %%i in (1,1,30) do (
    if not defined READY (
        curl -s -o nul "%URL%/api/auth/me" 2>nul
        if !ERRORLEVEL!==0 set "READY=1"
        if not defined READY timeout /t 1 /nobreak >nul
    )
)

if not defined READY (
    echo   !  Server did not respond in time, but it may still be starting.
    echo      Check the "LOOPD Server" window for details.
) else (
    echo   OK  Server is running at %URL%
)

REM ---------------------------------------------------------------------
REM 7. Open the browser
REM ---------------------------------------------------------------------
echo Opening LOOPD...
start "" "%URL%"

echo.
echo   OK  LOOPD is running in a separate window titled "LOOPD Server".
echo       Close that window (or press Ctrl+C inside it) to stop the server.
echo.
pause
