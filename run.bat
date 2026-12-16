@echo off
setlocal
cd /d "%~dp0"

if not exist "node_modules" (
  echo Installing dependencies...
  call npm install
  if errorlevel 1 exit /b %errorlevel%
)

echo Compiling TypeScript extension...
call npm run compile
if errorlevel 1 exit /b %errorlevel%

echo Running verification test...
call npm test
if errorlevel 1 exit /b %errorlevel%

where code >nul 2>&1
if %errorlevel%==0 (
  echo Launching VS Code Extension Development Host...
  start "" code --extensionDevelopmentPath="%~dp0."
) else (
  echo Build and tests succeeded. Open this folder in VS Code and press F5 to launch the Extension Development Host.
)