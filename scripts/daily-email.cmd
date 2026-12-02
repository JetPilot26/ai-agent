@echo off
setlocal
cd /d "C:\Users\ka4li\My_Projects\ai-agent"
"C:\Program Files\nodejs\node.exe" daily.js --email
exit /b %ERRORLEVEL%
