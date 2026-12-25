@echo off
cd /d "%~dp0.."
node uploader\sync.mjs %*
if "%1"=="" timeout /t 15
