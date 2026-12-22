@echo off
rem Verifie Node.js et installe les bibliotheques du projet.
cd /d "%~dp0.."
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Node.js n'est pas installe sur cet ordinateur.
  echo Installez la version LTS depuis https://nodejs.org puis relancez ce fichier.
  echo.
  pause
  exit /b 1
)
node outils\verifier-node.js
if errorlevel 1 (
  pause
  exit /b 1
)
call npm install --no-audit --no-fund
if errorlevel 1 (
  pause
  exit /b 1
)
