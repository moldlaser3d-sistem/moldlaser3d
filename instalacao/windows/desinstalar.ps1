<#
.SYNOPSIS
    Remove a inicialização automática do SIGMOL (tarefas agendadas, regra de firewall e atalhos).
    NÃO apaga o PostgreSQL, o banco "sigmol" nem os backups.
#>
. (Join-Path $PSScriptRoot 'comum.ps1')
Invoke-ComoAdministrador -Script $PSCommandPath -Argumentos @()

$config = Read-ArquivoChaveValor (Join-Path $script:Raiz '.env')
$porta = if ($config['SIGMOL_PORT']) { [int]$config['SIGMOL_PORT'] } else { 3210 }

Write-Etapa 'Parando e removendo o servidor SIGMOL'
Stop-ServidorSigmol -Porta $porta
foreach ($tarefa in @($script:TarefaServidor, $script:TarefaBackup)) {
    Unregister-ScheduledTask -TaskName $tarefa -Confirm:$false -ErrorAction SilentlyContinue
}
Get-NetFirewallRule -DisplayName $script:RegraFirewall -ErrorAction SilentlyContinue | Remove-NetFirewallRule
foreach ($pasta in @([Environment]::GetFolderPath('CommonDesktopDirectory'), [Environment]::GetFolderPath('CommonStartup'))) {
    Remove-Item (Join-Path $pasta 'SIGMOL.url') -Force -ErrorAction SilentlyContinue
}
Write-Ok 'Tarefas, regra de firewall e atalhos removidos.'
Write-Host ''
Write-Host 'O PostgreSQL e o banco "sigmol" continuam instalados (seus dados estão preservados).'
Write-Host 'Para remover o PostgreSQL: Configurações > Aplicativos > PostgreSQL > Desinstalar.'
