@echo off
setlocal
node "%~dp0olw-launch.mjs" %*
exit /b %ERRORLEVEL%
