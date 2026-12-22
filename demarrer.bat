@echo off
title Affichage dynamique
call "%~dp0outils\preparer.bat" || exit /b 1
echo Preparation de l'application, une minute environ...
call npm run build || (pause & exit /b 1)
set OUVRIR=1
call npm start
pause
