@echo off
cd /d "%~dp0.."
git pull --ff-only --quiet & node uploader\sync.mjs %*
if "%1"=="" timeout /t 15
