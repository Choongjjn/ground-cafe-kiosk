@echo off
chcp 65001 >nul
cd /d "%~dp0server"
where node >nul 2>nul || (echo Node.js 가 설치되어 있지 않습니다. https://nodejs.org 에서 LTS 버전을 설치하세요. & pause & exit /b 1)
if not exist node_modules call npm install
call npm run db:setup
pause
