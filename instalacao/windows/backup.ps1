<#
.SYNOPSIS
    Gera um backup do banco do SIGMOL em backups\sigmol-AAAA-MM-DD_HHMM.dump
    e mantém apenas os 60 mais recentes.

    Restaurar (CUIDADO: substitui os dados atuais):
      pg_restore --clean --if-exists --no-owner --role=sigmol -d "<DATABASE_URL do .env>" backups\arquivo.dump
#>
param([int]$Manter = 60)

. (Join-Path $PSScriptRoot 'comum.ps1')

$Raiz = $script:Raiz
$config = Read-ArquivoChaveValor (Join-Path $Raiz '.env')
if (-not $config['DATABASE_URL']) { throw 'DATABASE_URL não encontrado no .env. Rode o instalar.ps1 primeiro.' }

$bin = Find-PostgresBin
if (-not $bin) { throw 'pg_dump.exe não encontrado (PostgreSQL instalado?).' }

$pasta = Join-Path $Raiz 'backups'
New-Item -ItemType Directory -Force -Path $pasta | Out-Null
$arquivo = Join-Path $pasta ("sigmol-{0:yyyy-MM-dd_HHmm}.dump" -f (Get-Date))

& (Join-Path $bin 'pg_dump.exe') --format=custom --no-owner --file="$arquivo" --dbname="$($config['DATABASE_URL'])"
if ($LASTEXITCODE -ne 0) { throw "pg_dump falhou (código $LASTEXITCODE)." }
Write-Host "Backup gravado: $arquivo"

Get-ChildItem -Path $pasta -Filter 'sigmol-*.dump' | Sort-Object LastWriteTime -Descending |
    Select-Object -Skip $Manter | Remove-Item -Force
