@echo off
rem Clique duas vezes para instalar o SIGMOL (pede permissao de Administrador).
rem Para liberar o acesso de outros computadores da rede, use "Instalar SIGMOL (rede).cmd".
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalar.ps1"
