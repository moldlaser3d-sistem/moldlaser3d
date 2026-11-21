@echo off
rem Instala o SIGMOL e libera o acesso pelos outros computadores da rede local.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalar.ps1" -LiberarRede
