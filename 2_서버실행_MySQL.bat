@echo off
chcp 65001 >nul
cd /d "%~dp0server"
where node >nul 2>nul || (echo Node.js 가 설치되어 있지 않습니다. https://nodejs.org 에서 LTS 버전을 설치하세요. & pause & exit /b 1)
if not exist node_modules (
  call npm ci
  if errorlevel 1 (echo 패키지 설치 실패 & pause & exit /b 1)
)
if not exist .env (echo 먼저 1_DB연결설정.bat 을 실행해 MySQL 연결 설정을 해 주세요. & pause & exit /b 1)
rem .env 에 STORE 가 없거나 memory 여도 이 파일은 항상 MySQL 로 켠다
set "STORE=mysql"
rem 통계 화면을 열 때 실행한 SQL 을 이 창에 보여 준다 (시연용)
if "%LOG_SQL%"=="" set LOG_SQL=1
start "" http://localhost:3000
call npm start
pause
