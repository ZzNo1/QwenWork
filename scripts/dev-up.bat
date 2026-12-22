@echo off
rem Windows cmd equivalent of dev-up.sh: run this checkout in isolation.
rem Usage:
rem   scripts\dev-up.bat              backend + frontend
rem   set BACKEND_ONLY=1 && scripts\dev-up.bat
rem   set FRONTEND_ONLY=1 && scripts\dev-up.bat
setlocal enabledelayedexpansion

set "ROOT=%~dp0.."
set "LOCAL_DIR=%ROOT%\.qwenpaw-local"
set "BACKEND_PORT=%QWENPAW_PORT%"
if "%BACKEND_PORT%"=="" set "BACKEND_PORT=8089"
set "FRONTEND_PORT=%VITE_PORT%"
if "%FRONTEND_PORT%"=="" set "FRONTEND_PORT=5888"

set "QWENPAW_WORKING_DIR=%LOCAL_DIR%"
set "PYTHONPATH=%ROOT%\src;%ROOT%\packages\qwenpawmail-mcp\src"
set "QWENPAW_PORT=%BACKEND_PORT%"
set "VITE_PORT=%FRONTEND_PORT%"
set "VITE_PROXY_TARGET=http://localhost:%BACKEND_PORT%"

if /i "%FRONTEND_ONLY%"=="1" goto :frontend

echo [dev-up] backend  -^> http://127.0.0.1:%BACKEND_PORT%  (data: %LOCAL_DIR%)
start "qwenpaw backend %BACKEND_PORT%" cmd /k "cd /d %ROOT% && python -m qwenpaw app --host 127.0.0.1 --port %BACKEND_PORT%"

:frontend
if /i "%BACKEND_ONLY%"=="1" goto :eof
echo [dev-up] frontend -^> http://localhost:%FRONTEND_PORT%
start "qwenpaw frontend %FRONTEND_PORT%" cmd /k "cd /d %ROOT%\console && npm run dev"
echo [dev-up] two windows launched. Close them (or Ctrl-C inside) to stop.
