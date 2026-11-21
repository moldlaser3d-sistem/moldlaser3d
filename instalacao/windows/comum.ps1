# Funções compartilhadas pelos scripts de instalação do SIGMOL (carregado com ". .\comum.ps1").

$ErrorActionPreference = 'Stop'

$script:Raiz = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$script:TarefaServidor = 'SIGMOL Servidor'
$script:TarefaBackup = 'SIGMOL Backup diario'
$script:RegraFirewall = 'SIGMOL (servidor web)'
$script:VersaoPostgres = '18'

function Write-Etapa([string]$Texto) {
    Write-Host ''
    Write-Host "==> $Texto" -ForegroundColor Cyan
}

function Write-Ok([string]$Texto) { Write-Host "    OK  $Texto" -ForegroundColor Green }
function Write-Aviso([string]$Texto) { Write-Host "    !   $Texto" -ForegroundColor Yellow }

function Test-Administrador {
    $id = [Security.Principal.WindowsIdentity]::GetCurrent()
    return ([Security.Principal.WindowsPrincipal]$id).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

# Reabre o script atual como Administrador (mostra o aviso do UAC) e encerra este processo.
function Invoke-ComoAdministrador([string]$Script, [string[]]$Argumentos) {
    if (Test-Administrador) { return }
    Write-Host 'Este script precisa de permissão de Administrador. Confirme no aviso do Windows...' -ForegroundColor Yellow
    $lista = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-NoExit', '-File', "`"$Script`"") + $Argumentos
    Start-Process -FilePath 'powershell.exe' -Verb RunAs -ArgumentList $lista
    exit 0
}

function New-Senha([int]$Tamanho = 24) {
    $chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'.ToCharArray()
    $bytes = New-Object byte[] $Tamanho
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    return -join ($bytes | ForEach-Object { $chars[$_ % $chars.Length] })
}

# Lê um arquivo KEY=VALOR (como o .env) para um hashtable.
function Read-ArquivoChaveValor([string]$Caminho) {
    $mapa = @{}
    if (Test-Path $Caminho) {
        foreach ($linha in Get-Content -Path $Caminho -Encoding UTF8) {
            if ($linha -match '^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$') { $mapa[$Matches[1]] = $Matches[2] }
        }
    }
    return $mapa
}

function Write-ArquivoUtf8([string]$Caminho, [string]$Conteudo) {
    [IO.File]::WriteAllText($Caminho, $Conteudo, (New-Object Text.UTF8Encoding($false)))
}

# Deixa o arquivo legível só por Administradores, SYSTEM e o usuário atual.
function Protect-Arquivo([string]$Caminho) {
    $usuario = [Security.Principal.WindowsIdentity]::GetCurrent().Name
    & icacls.exe $Caminho /inheritance:r /grant:r '*S-1-5-32-544:F' '*S-1-5-18:F' "${usuario}:F" | Out-Null
}

function Find-PostgresBin {
    $candidatos = Get-ChildItem -Path 'C:\Program Files\PostgreSQL\*\bin\psql.exe' -ErrorAction SilentlyContinue |
        Sort-Object { [int]($_.Directory.Parent.Name -replace '\D', '') } -Descending
    if ($candidatos) { return $candidatos[0].Directory.FullName }
    return $null
}

function Get-ServicoPostgres {
    return Get-Service -Name 'postgresql*' -ErrorAction SilentlyContinue | Select-Object -First 1
}

function Get-Node {
    $cmd = Get-Command node.exe -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    $padrao = 'C:\Program Files\nodejs\node.exe'
    if (Test-Path $padrao) { return $padrao }
    return $null
}

function Get-Npm {
    $node = Get-Node
    if (-not $node) { return $null }
    $npm = Join-Path (Split-Path $node) 'npm.cmd'
    if (Test-Path $npm) { return $npm }
    return 'npm.cmd'
}

function Invoke-Npm([string[]]$Argumentos) {
    $npm = Get-Npm
    Push-Location $script:Raiz
    try {
        & $npm @Argumentos
        if ($LASTEXITCODE -ne 0) { throw "npm $($Argumentos -join ' ') falhou (código $LASTEXITCODE)." }
    } finally { Pop-Location }
}

# Para o servidor SIGMOL (a tarefa agendada e o processo node que ela iniciou).
function Stop-ServidorSigmol([int]$Porta = 3210) {
    $tarefa = Get-ScheduledTask -TaskName $script:TarefaServidor -ErrorAction SilentlyContinue
    if ($tarefa) { Stop-ScheduledTask -TaskName $script:TarefaServidor -ErrorAction SilentlyContinue }
    Get-CimInstance Win32_Process -Filter "Name = 'cmd.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -like '*sigmol-servidor.cmd*' } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    $conexoes = Get-NetTCPConnection -LocalPort $Porta -State Listen -ErrorAction SilentlyContinue
    foreach ($c in $conexoes) {
        $proc = Get-Process -Id $c.OwningProcess -ErrorAction SilentlyContinue
        if ($proc -and $proc.ProcessName -eq 'node') { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue }
    }
}

function Wait-ServidorSigmol([int]$Porta = 3210, [int]$Segundos = 90) {
    $limite = (Get-Date).AddSeconds($Segundos)
    while ((Get-Date) -lt $limite) {
        try {
            $r = Invoke-RestMethod -Uri "http://127.0.0.1:$Porta/api/health" -TimeoutSec 3
            if ($r.ok) { return $true }
        } catch { Start-Sleep -Seconds 2 }
    }
    return $false
}
