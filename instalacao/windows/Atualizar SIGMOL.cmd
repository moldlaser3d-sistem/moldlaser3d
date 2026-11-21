@echo off
rem Recompila e reinicia o SIGMOL depois de uma atualizacao do codigo (faz backup antes).
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0atualizar.ps1"
