<#
.SYNOPSIS
    Instala o SIGMOL neste computador: PostgreSQL, banco de dados, servidor web
    e inicialização automática junto com o Windows.

.DESCRIPTION
    Pode ser executado de novo a qualquer momento (por exemplo, para trocar a porta
    ou liberar o acesso pela rede). Os dados do banco NUNCA são apagados por este script.

.PARAMETER LiberarRede
    Permite que outros computadores da rede local acessem o SIGMOL
    (abre a porta no Firewall do Windows, apenas para redes Privadas/Domínio).

.PARAMETER Porta
    Porta do servidor web do SIGMOL. Padrão: 3210.

.PARAMETER AbrirNoLogon
    Abre o SIGMOL no navegador automaticamente quando alguém entra no Windows.

.PARAMETER DadosExemplo
    Grava os 2 orçamentos de exemplo na primeira instalação (para demonstração).

.PARAMETER SenhaPostgres
    Senha do usuário "postgres", caso o PostgreSQL já estivesse instalado antes.
#>
param(
    [switch]$LiberarRede,
    [int]$Porta = 3210,
    [switch]$AbrirNoLogon,
    [switch]$DadosExemplo,
    [string]$SenhaPostgres
)

. (Join-Path $PSScriptRoot 'comum.ps1')

$repassar = @()
if ($LiberarRede) { $repassar += '-LiberarRede' }
if ($AbrirNoLogon) { $repassar += '-AbrirNoLogon' }
if ($DadosExemplo) { $repassar += '-DadosExemplo' }
if ($Porta -ne 3210) { $repassar += @('-Porta', "$Porta") }
Invoke-ComoAdministrador -Script $PSCommandPath -Argumentos $repassar

$Raiz = $script:Raiz
$arquivoEnv = Join-Path $Raiz '.env'
$arquivoCredenciais = Join-Path $Raiz 'credenciais-postgres.txt'

Write-Host ''
Write-Host '  SIGMOL - Instalação do servidor' -ForegroundColor White
Write-Host "  Pasta: $Raiz"
Write-Host ''

# ---------------------------------------------------------------- 1. Node.js
Write-Etapa 'Verificando o Node.js'
$node = Get-Node
if (-not $node) {
    Write-Aviso 'Node.js não encontrado. Instalando a versão LTS pelo winget...'
    winget install --id OpenJS.NodeJS.LTS -e --source winget --accept-source-agreements --accept-package-agreements --silent
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
    $node = Get-Node
    if (-not $node) { throw 'Não foi possível instalar o Node.js. Instale manualmente (https://nodejs.org) e rode este script de novo.' }
}
$versaoNode = (& $node -v).TrimStart('v')
if ([version]$versaoNode -lt [version]'20.12.0') { throw "Node.js $versaoNode é antigo demais. Instale a versão 20.12 ou superior." }
Write-Ok "Node.js $versaoNode em $node"

# ------------------------------------------------------------- 2. PostgreSQL
Write-Etapa "Verificando o PostgreSQL"
$credenciais = Read-ArquivoChaveValor $arquivoCredenciais
$servico = Get-ServicoPostgres
if (-not $servico) {
    $senhaSuper = New-Senha 24
    Write-Aviso "PostgreSQL não encontrado. Instalando o PostgreSQL $($script:VersaoPostgres) (pode levar alguns minutos)..."
    Install-PostgresOficial -SenhaSuper $senhaSuper
    $servico = Get-ServicoPostgres
    if (-not $servico) { throw 'A instalação do PostgreSQL não terminou corretamente. Veja as mensagens acima.' }
    Write-ArquivoUtf8 $arquivoCredenciais @"
# Senha do SUPERUSUÁRIO do PostgreSQL (administração do banco).
# Guarde em local seguro (gerenciador de senhas). O SIGMOL não usa esta senha no dia a dia.
POSTGRES_USUARIO=postgres
POSTGRES_SENHA=$senhaSuper
"@
    Protect-Arquivo $arquivoCredenciais
    Write-Ok "PostgreSQL instalado. Senha do superusuário salva em $arquivoCredenciais"
} else {
    if ($SenhaPostgres) { $senhaSuper = $SenhaPostgres }
    elseif ($credenciais['POSTGRES_SENHA']) { $senhaSuper = $credenciais['POSTGRES_SENHA'] }
    else {
        $seguro = Read-Host -AsSecureString 'PostgreSQL já instalado. Digite a senha do usuário "postgres"'
        $senhaSuper = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($seguro))
    }
    Write-Ok "PostgreSQL já instalado (serviço $($servico.Name))"
}

# Garante que o banco inicia junto com o Windows.
Set-Service -Name $servico.Name -StartupType Automatic
if ((Get-Service -Name $servico.Name).Status -ne 'Running') { Start-Service -Name $servico.Name }
Write-Ok "Serviço $($servico.Name): inicialização Automática, em execução"

$bin = Find-PostgresBin
if (-not $bin) { throw 'psql.exe não encontrado em C:\Program Files\PostgreSQL\*\bin.' }
$psql = Join-Path $bin 'psql.exe'

# ------------------------------------------------- 3. Banco e usuário sigmol
Write-Etapa 'Criando o banco de dados "sigmol" e o usuário "sigmol"'
$senhaApp = New-Senha 24
$sqlUsuario = @'
DO $do$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'sigmol') THEN
    CREATE ROLE sigmol LOGIN PASSWORD '__SENHA__';
  ELSE
    ALTER ROLE sigmol WITH LOGIN PASSWORD '__SENHA__';
  END IF;
END
$do$;
'@.Replace('__SENHA__', $senhaApp)

$env:PGPASSWORD = $senhaSuper
try {
    $tmp = Join-Path $env:TEMP "sigmol-$([guid]::NewGuid()).sql"
    Write-ArquivoUtf8 $tmp $sqlUsuario
    & $psql -h 127.0.0.1 -p 5432 -U postgres -d postgres -v ON_ERROR_STOP=1 -q -f $tmp
    $codigo = $LASTEXITCODE
    Remove-Item $tmp -Force -ErrorAction SilentlyContinue
    if ($codigo -ne 0) { throw 'Falha ao criar o usuário "sigmol" (senha do postgres correta?).' }

    $existe = & $psql -h 127.0.0.1 -p 5432 -U postgres -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = 'sigmol'"
    if ("$existe".Trim() -ne '1') {
        & $psql -h 127.0.0.1 -p 5432 -U postgres -d postgres -v ON_ERROR_STOP=1 -q `
            -c "CREATE DATABASE sigmol OWNER sigmol ENCODING 'UTF8' TEMPLATE template0"
        if ($LASTEXITCODE -ne 0) { throw 'Falha ao criar o banco "sigmol".' }
        Write-Ok 'Banco "sigmol" criado'
    } else {
        Write-Ok 'Banco "sigmol" já existia (dados preservados)'
    }
    & $psql -h 127.0.0.1 -p 5432 -U postgres -d sigmol -v ON_ERROR_STOP=1 -q `
        -c "REVOKE ALL ON DATABASE sigmol FROM PUBLIC; GRANT ALL ON DATABASE sigmol TO sigmol; ALTER SCHEMA public OWNER TO sigmol;"
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao ajustar permissões do banco.' }

    # O banco só precisa aceitar conexões deste computador (o SIGMOL roda aqui).
    $escuta = & $psql -h 127.0.0.1 -p 5432 -U postgres -d postgres -tAc 'SHOW listen_addresses'
    if ("$escuta".Trim() -ne 'localhost') {
        & $psql -h 127.0.0.1 -p 5432 -U postgres -d postgres -v ON_ERROR_STOP=1 -q -c "ALTER SYSTEM SET listen_addresses = 'localhost'"
        if ($LASTEXITCODE -ne 0) { throw 'Falha ao restringir o PostgreSQL a conexões locais.' }
        Restart-Service -Name $servico.Name
        Start-Sleep -Seconds 3
        Write-Ok 'PostgreSQL aceita conexões apenas deste computador (localhost)'
    }
} finally {
    Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue
}
Write-Ok 'Usuário "sigmol" pronto (senha nova gerada)'

# ------------------------------------------------------------ 4. Arquivo .env
Write-Etapa 'Gravando a configuração (.env)'
$hostServidor = if ($LiberarRede) { '0.0.0.0' } else { '127.0.0.1' }
$exemplo = if ($DadosExemplo) { 'true' } else { 'false' }
Write-ArquivoUtf8 $arquivoEnv @"
# Configuração do servidor SIGMOL - gerado por instalacao\windows\instalar.ps1
DATABASE_URL=postgres://sigmol:$senhaApp@127.0.0.1:5432/sigmol
SIGMOL_HOST=$hostServidor
SIGMOL_PORT=$Porta
SIGMOL_PERMITIR_RESET=false
SIGMOL_DADOS_EXEMPLO=$exemplo

# Recuperação de senha (opcional; veja o README). Sem isto, só o administrador redefine senhas.
# E-mail via Gmail (use uma "senha de app" do Google, não a senha normal da conta):
#SIGMOL_SMTP_USUARIO=conta@gmail.com
#SIGMOL_SMTP_SENHA=senha-de-app-de-16-letras
# WhatsApp via API oficial WhatsApp Cloud (Meta), com modelo de mensagem do tipo Autenticação aprovado:
#SIGMOL_WHATSAPP_TOKEN=
#SIGMOL_WHATSAPP_TELEFONE_ID=
#SIGMOL_WHATSAPP_MODELO=
"@
Protect-Arquivo $arquivoEnv
Write-Ok "$arquivoEnv (acesso restrito a Administradores)"

# ------------------------------------------------------ 5. Compilar o sistema
Write-Etapa 'Instalando dependências e compilando o SIGMOL (alguns minutos)'
Stop-ServidorSigmol -Porta $Porta
Invoke-Npm @('ci', '--no-audit', '--no-fund')
Invoke-Npm @('run', 'build')
Write-Ok 'Sistema compilado (dist e dist-server)'

# --------------------------------------------- 6. Inicialização automática
Write-Etapa 'Configurando a inicialização automática com o Windows'
$logs = Join-Path $Raiz 'logs'
New-Item -ItemType Directory -Force -Path $logs | Out-Null
$cmdServidor = Join-Path $Raiz 'sigmol-servidor.cmd'
Write-ArquivoUtf8 $cmdServidor @"
@echo off
rem Gerado por instalar.ps1 - reinicia o servidor automaticamente se ele cair.
cd /d "$Raiz"
set SIGMOL_LOG_DIR=$logs
:inicio
"$node" dist-server\main.js
ping -n 6 127.0.0.1 >nul
goto inicio
"@

$acao = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument "/c `"$cmdServidor`"" -WorkingDirectory $Raiz
$gatilho = New-ScheduledTaskTrigger -AtStartup
$principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
$config = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
    -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $script:TarefaServidor -Action $acao -Trigger $gatilho -Principal $principal -Settings $config `
    -Description 'Servidor web do SIGMOL (Moldlaser 3D). Inicia junto com o Windows.' -Force | Out-Null
Write-Ok "Tarefa agendada '$($script:TarefaServidor)' (ao iniciar o Windows, conta SYSTEM)"

# Backup diário às 12:30 e às 23:00 (se o PC estiver desligado, roda assim que ligar).
$scriptBackup = Join-Path $PSScriptRoot 'backup.ps1'
$acaoBackup = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$scriptBackup`"" -WorkingDirectory $Raiz
$gatilhosBackup = @((New-ScheduledTaskTrigger -Daily -At '12:30'), (New-ScheduledTaskTrigger -Daily -At '23:00'))
$configBackup = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
    -ExecutionTimeLimit (New-TimeSpan -Hours 1) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $script:TarefaBackup -Action $acaoBackup -Trigger $gatilhosBackup -Principal $principal -Settings $configBackup `
    -Description 'Backup do banco de dados do SIGMOL (pasta backups, últimos 60 arquivos).' -Force | Out-Null
Write-Ok "Tarefa agendada '$($script:TarefaBackup)' (12:30 e 23:00)"

# ---------------------------------------------------------- 7. Rede/Firewall
Get-NetFirewallRule -DisplayName $script:RegraFirewall -ErrorAction SilentlyContinue | Remove-NetFirewallRule
if ($LiberarRede) {
    Write-Etapa 'Liberando o acesso pela rede local'
    New-NetFirewallRule -DisplayName $script:RegraFirewall -Direction Inbound -Protocol TCP -LocalPort $Porta `
        -Action Allow -Profile Private, Domain | Out-Null
    Write-Ok "Porta $Porta liberada no Firewall (redes Privadas e de Domínio)"
}

# ------------------------------------------------------------- 8. Atalhos
$url = "http://localhost:$Porta"
$atalho = "[InternetShortcut]`r`nURL=$url`r`n"
$desktop = [Environment]::GetFolderPath('CommonDesktopDirectory')
Write-ArquivoUtf8 (Join-Path $desktop 'SIGMOL.url') $atalho
$inicializar = Join-Path ([Environment]::GetFolderPath('CommonStartup')) 'SIGMOL.url'
if ($AbrirNoLogon) { Write-ArquivoUtf8 $inicializar $atalho }
elseif (Test-Path $inicializar) { Remove-Item $inicializar -Force }

# ------------------------------------------------------------- 9. Iniciar
Write-Etapa 'Iniciando o servidor'
Start-ScheduledTask -TaskName $script:TarefaServidor
if (Wait-ServidorSigmol -Porta $Porta) {
    Write-Ok "SIGMOL no ar em $url"
} else {
    Write-Aviso "O servidor não respondeu a tempo. Veja os logs em $logs"
}

$ips = @()
if ($LiberarRede) {
    $ips = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
        Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } |
        ForEach-Object { "http://$($_.IPAddress):$Porta" }
}

Write-Host ''
Write-Host '======================================================================' -ForegroundColor Green
Write-Host '  SIGMOL instalado' -ForegroundColor Green
Write-Host '======================================================================' -ForegroundColor Green
Write-Host "  Acesse neste computador:   $url  (atalho 'SIGMOL' na Área de Trabalho)"
foreach ($ip in $ips) { Write-Host "  Acesse de outro computador: $ip" }
Write-Host ''
Write-Host '  Banco de dados PostgreSQL'
Write-Host '    Servidor ........ 127.0.0.1 (localhost)'
Write-Host '    Porta ........... 5432'
Write-Host '    Banco ........... sigmol'
Write-Host '    Usuário ......... sigmol'
Write-Host "    Senha ........... gravada em $arquivoEnv (DATABASE_URL)"
Write-Host "    Superusuário .... postgres (senha em $arquivoCredenciais)"
Write-Host ''
Write-Host "  Logs ............ $logs"
Write-Host "  Backups ......... $(Join-Path $Raiz 'backups')"
Write-Host '  O banco e o sistema iniciam sozinhos quando o computador liga.'
Write-Host ''
Start-Process $url
