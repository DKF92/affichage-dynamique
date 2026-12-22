@echo off
title Affichage dynamique - developpement
call "%~dp0outils\preparer.bat" || exit /b 1
echo Quand les trois programmes sont prets, ouvrez http://localhost:4200
call npm run dev
pause
