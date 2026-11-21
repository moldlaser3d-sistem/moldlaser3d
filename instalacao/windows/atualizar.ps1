<#
.SYNOPSIS
    Atualiza o SIGMOL já instalado depois de uma mudança no código:
    faz backup do banco, recompila e reinicia o servidor.
    As mudanças de estrutura do banco (migrações) são aplicadas sozinhas na inicialização.
#>
. (Join-Path $PSScriptRoot 'comum.ps1')
Invoke-ComoAdministrador -Script $PSCommandPath -Argumentos @()

$config = Read-ArquivoChaveValor (Join-Path $script:Raiz '.env')
$porta = if ($config['SIGMOL_PORT']) { [int]$config['SIGMOL_PORT'] } else { 3210 }

Write-Etapa 'Backup do banco antes de atualizar'
& (Join-Path $PSScriptRoot 'backup.ps1')

Write-Etapa 'Parando o servidor'
Stop-ServidorSigmol -Porta $porta
Write-Ok 'Servidor parado'

Write-Etapa 'Compilando a nova versão'
Invoke-Npm @('ci', '--no-audit', '--no-fund')
Invoke-Npm @('run', 'build')
Write-Ok 'Compilado'

Write-Etapa 'Iniciando o servidor'
Start-ScheduledTask -TaskName $script:TarefaServidor
if (Wait-ServidorSigmol -Porta $porta) { Write-Ok "SIGMOL atualizado e no ar em http://localhost:$porta" }
else { Write-Aviso "O servidor não respondeu a tempo. Veja os logs em $(Join-Path $script:Raiz 'logs')" }
