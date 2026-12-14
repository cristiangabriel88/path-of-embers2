@echo off
rem ES modules need http:// (not file://). Starts a tiny local server (serve.py) and opens the game.
cd /d "%~dp0"
start "" http://localhost:8080/
python serve.py 8080
