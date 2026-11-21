@echo off
rem Gerado por instalar.ps1 - reinicia o servidor automaticamente se ele cair.
cd /d "C:\Projetos IA\moldlaser3d"
set SIGMOL_LOG_DIR=C:\Projetos IA\moldlaser3d\logs
:inicio
"C:\Program Files\nodejs\node.exe" dist-server\main.js
ping -n 6 127.0.0.1 >nul
goto inicio