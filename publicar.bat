@echo off
title Publicar version nueva
cd /d "%~dp0"
if not exist node_modules call npm install --no-audit --no-fund
node scripts\publicar.mjs
pause
