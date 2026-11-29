@echo off
chcp 65001 >nul
cd /d "%~dp0server"
if not exist node_modules call npm install
start "" http://localhost:3000
call npm start
pause
