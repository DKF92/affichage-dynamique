@echo off
title Affichage dynamique - developpement
call "%~dp0outils\preparer.bat" || exit /b 1
echo La page de saisie s'ouvrira toute seule : http://localhost:4200
call npm run dev
pause
