# Funções compartilhadas pelos scripts de instalação do SIGMOL (carregado com ". .\comum.ps1").

$ErrorActionPreference = 'Stop'

$script:Raiz = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$script:TarefaServidor = 'SIGMOL Servidor'
$script:TarefaBackup = 'SIGMOL Backup diario'
$script:RegraFirewall = 'SIGMOL (servidor web)'
$script:VersaoPostgres = '18'
# Instalador oficial (EnterpriseDB) — mesmo arquivo e hash publicados no catálogo do winget.
$script:PostgresUrl = 'https://get.enterprisedb.com/postgresql/postgresql-18.7-2-windows-x64.exe'
$script:PostgresSha256 = '6931c6d04e57c2440bc551365958db91e79b2b041f4f221adc300a8069bb52d2'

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

# Deixa o arquivo legível só por Administradores, SYSTEM, o usuário atual e o dono da pasta do projeto
# (quem roda como Administrador pode ser outra conta, ex.: admin.local).
function Protect-Arquivo([string]$Caminho) {
    $usuarios = @([Security.Principal.WindowsIdentity]::GetCurrent().Name)
    $dono = (Get-Acl $script:Raiz).Owner
    if ($dono -and $dono -notmatch 'Administrador|BUILTIN|SYSTEM' -and $usuarios -notcontains $dono) { $usuarios += $dono }
    $concessoes = @('*S-1-5-32-544:F', '*S-1-5-18:F') + ($usuarios | ForEach-Object { "${_}:F" })
    & icacls.exe $Caminho /inheritance:r /grant:r @concessoes | Out-Null
}

function Find-PostgresBin {
    $candidatos = Get-ChildItem -Path 'C:\Program Files\PostgreSQL\*\bin\psql.exe' -ErrorAction SilentlyContinue |
        Sort-Object { [int]($_.Directory.Parent.Name -replace '\D', '') } -Descending
    if ($candidatos) { return $candidatos[0].Directory.FullName }
    return $null
}

# Baixa o instalador oficial do PostgreSQL, confere hash e assinatura digital e instala em modo silencioso
# (servidor + ferramentas de linha de comando + pgAdmin 4).
function Install-PostgresOficial([string]$SenhaSuper) {
    $destino = Join-Path $env:TEMP (Split-Path $script:PostgresUrl -Leaf)
    $valido = (Test-Path $destino) -and ((Get-FileHash $destino -Algorithm SHA256).Hash -eq $script:PostgresSha256)
    if (-not $valido) {
        Write-Host "    Baixando $($script:PostgresUrl) (~350 MB)..."
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        $anterior = $ProgressPreference
        $ProgressPreference = 'SilentlyContinue'   # a barra de progresso deixa o download muito lento no PS 5.1
        try { Invoke-WebRequest -Uri $script:PostgresUrl -OutFile $destino -UseBasicParsing }
        finally { $ProgressPreference = $anterior }
    }
    $hash = (Get-FileHash $destino -Algorithm SHA256).Hash
    if ($hash -ne $script:PostgresSha256) {
        Remove-Item $destino -Force -ErrorAction SilentlyContinue
        throw "O arquivo baixado não confere com o hash oficial (SHA-256 $hash). Instalação cancelada."
    }
    $assinatura = Get-AuthenticodeSignature $destino
    if ($assinatura.Status -ne 'Valid' -or $assinatura.SignerCertificate.Subject -notmatch 'EnterpriseDB') {
        throw "Assinatura digital do instalador inválida ($($assinatura.Status)). Instalação cancelada."
    }
    Write-Ok 'Instalador oficial verificado (hash e assinatura EnterpriseDB)'

    Write-Host '    Instalando (5 a 10 minutos, sem janelas)...'
    $argumentos = @('--mode', 'unattended', '--unattendedmodeui', 'none', '--superpassword', $SenhaSuper,
        '--serverport', '5432', '--disable-components', 'stackbuilder')
    $proc = Start-Process -FilePath $destino -ArgumentList $argumentos -Wait -PassThru
    if ($proc.ExitCode -ne 0) { throw "O instalador do PostgreSQL terminou com código $($proc.ExitCode)." }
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
