# SIGMOL — Sistema Integrado de Gestão · Moldlaser 3D

ERP/SIG da Moldlaser 3D (corte e gravação a laser em acrílico e MDF), organizado em **4 áreas corporativas**:
Comercial, Operacional, Financeira e Estratégica.

**Versão 0.1:** Módulo Comercial completo (Simulador de Orçamento + Histórico & Funil CRM) e as telas de configuração
(Matéria-Prima & Chapas, Parâmetros da Máquina, Regras de Markup & Impostos). Os demais módulos aparecem na navegação
como **Módulo Planejado**, cada um com uma página que mostra o que ele vai fazer e de quais dados atuais vai se alimentar.

## Instalação no computador da empresa (produção)

O SIGMOL é composto por **PostgreSQL** (banco de dados) e pelo **servidor SIGMOL** (Node.js), que entrega as telas e a
API no mesmo endereço. Os dois iniciam sozinhos quando o Windows liga, antes mesmo de alguém fazer login.

1. Copie a pasta do projeto para o computador que vai ser o servidor.
2. Clique duas vezes em `instalacao\windows\Instalar SIGMOL.cmd` e confirme o aviso de Administrador.
   Para outros computadores da rede acessarem, use `Instalar SIGMOL (rede).cmd`.
3. Ao final, o navegador abre em **http://localhost:3210** e um atalho **SIGMOL** é criado na Área de Trabalho.

O instalador (`instalacao/windows/instalar.ps1`) faz, nesta ordem:

| Etapa | O que acontece |
| --- | --- |
| Node.js | Verifica (≥ 20.12); se faltar, instala a versão LTS pelo `winget` |
| PostgreSQL 18 | Se não houver PostgreSQL, instala pelo `winget` com senha forte gerada para o superusuário `postgres` |
| Serviço do banco | Deixa o serviço do PostgreSQL com inicialização **Automática** |
| Banco e usuário | Cria o banco `sigmol` (UTF-8) e o usuário `sigmol`, dono do banco, com senha gerada |
| Configuração | Grava `.env` na raiz (acesso só para Administradores) |
| Compilação | `npm ci` + `npm run build` |
| Inicialização automática | Tarefa agendada **SIGMOL Servidor** (ao ligar o PC, conta SYSTEM, reinicia sozinha se cair) |
| Backup | Tarefa agendada **SIGMOL Backup diario** (12:30 e 23:00), guarda os 60 últimos em `backups\` |
| Rede (opcional) | Regra no Firewall para a porta 3210 (redes Privadas/Domínio) |

O script pode ser executado de novo sem perder dados (ex.: para liberar a rede depois). Parâmetros:
`-LiberarRede`, `-Porta 3210`, `-AbrirNoLogon` (abre o navegador ao entrar no Windows), `-DadosExemplo`.

### Dados do banco

| Item | Valor |
| --- | --- |
| SGBD | PostgreSQL 18 |
| Servidor / porta | `127.0.0.1` / `5432` (aceita só conexões locais) |
| Banco | `sigmol` |
| Usuário do sistema | `sigmol`, com senha em `.env` → `DATABASE_URL` |
| Superusuário | `postgres`, com senha em `credenciais-postgres.txt` (guarde num cofre de senhas) |
| Ferramenta visual | pgAdmin 4 (instalado junto com o PostgreSQL) |

**Tabelas:** `materials`, `settings`, `quotes`, `quote_status_history`, `app_meta`, `users`, `user_sessions`,
`password_resets`, `audit_log` e `schema_migrations`
(controle de versão do esquema), mais a sequência `quote_number_seq` (numeração ORC-001…). O esquema fica em
`server/db/migrations.ts` e é aplicado automaticamente quando o servidor inicia. Para mudar o banco no futuro,
**acrescente** uma migração nova; nunca edite uma já aplicada.

### Usuários, acesso e auditoria

Ninguém usa o SIGMOL sem login. Na primeira inicialização após a atualização, o servidor cria:

| Usuário | Função | Recuperação já cadastrada |
| --- | --- | --- |
| `claudio.sousa` | Administrador | e-mail e WhatsApp |
| `talles.tavares` | Usuário padrão | — (cadastra no 1º acesso) |
| `vanessa.lima` | Usuário padrão | — (cadastra no 1º acesso) |

A senha inicial de todos é `12345678`. No primeiro acesso o sistema **obriga** a trocar a senha e a informar pelo
menos um contato de recuperação (e-mail ou celular com WhatsApp). O administrador cria novos usuários, promove ou
rebaixa administradores, desativa contas, desbloqueia e redefine senhas em **Administração → Usuários e acessos**.

**Proteções:**
- Senhas guardadas só como hash scrypt; regras mínimas (8+ caracteres, letras e números, sem o nome do usuário,
  sem senhas óbvias).
- 5 senhas erradas seguidas bloqueiam a conta por 15 min (o bloqueio dobra a cada reincidência, até 24 h), e há
  limite de tentativas por computador.
- Sessão em cookie `HttpOnly`/`SameSite=Strict`, que expira após 4 h sem uso ou 12 h após o login. Trocar a senha,
  desativar a conta ou mudar a função derruba as sessões abertas.
- Proteção contra requisições forjadas (CSRF), cabeçalhos de segurança (CSP, anti-iframe) e mensagens de erro que
  não revelam se um usuário existe.
- O sistema precisa ter sempre pelo menos um administrador ativo; ninguém consegue tirar o próprio acesso de
  administrador.

**Auditoria** (**Administração → Auditoria**): logins (inclusive os que falharam), trocas de senha, alterações em
usuários, orçamentos, materiais e configurações, com usuário, data/hora e IP. A tabela `audit_log` é
somente-inclusão: o próprio PostgreSQL recusa alterar ou apagar registros.

**Recuperação de senha por e-mail ou WhatsApp:** fica desligada até ser configurada no `.env` (exemplos comentados
no próprio arquivo e em `.env.example`). Para o Gmail, crie uma *senha de app* na conta Google que vai enviar os
e-mails. Para o WhatsApp, é preciso uma conta na API oficial WhatsApp Cloud (Meta) com um modelo de mensagem da
categoria *Autenticação* aprovado. Reinicie o SIGMOL depois de editar o `.env`. Enquanto não houver canal
configurado, quem esquecer a senha pede ao administrador para redefini-la.

> Na rede local o SIGMOL roda em HTTP, então a senha trafega sem criptografia dentro da rede da empresa. Não exponha
> o SIGMOL na internet sem antes colocar HTTPS na frente dele.

### Manutenção

- **Atualizar após mudar o código:** `instalacao\windows\Atualizar SIGMOL.cmd` (faz backup, recompila e reinicia).
- **Backup manual:** `powershell -ExecutionPolicy Bypass -File instalacao\windows\backup.ps1`.
- **Restaurar um backup** (substitui os dados atuais):
  `pg_restore --clean --if-exists --no-owner --role=sigmol -d "<DATABASE_URL>" backups\arquivo.dump`.
- **Logs:** pasta `logs\` (um arquivo por dia, 30 dias).
- **Remover a inicialização automática:** `instalacao\windows\desinstalar.ps1` (não apaga o banco).

> Copie a pasta `backups\` para fora do computador (pendrive, nuvem ou outro PC) com frequência. Um backup na
> mesma máquina não protege contra defeito no disco.

## Desenvolvimento

Requer Node.js 20.12 ou superior.

```powershell
npm install
npm run dev:embutido   # terminal 1: PostgreSQL embutido (PGlite) + API em :3210, sem instalar nada
npm run dev            # terminal 2: telas em http://localhost:5173 (o Vite repassa /api para :3210)
npm test               # motor de cálculo + API contra PostgreSQL (Vitest)
npm run build          # type-check + build das telas (dist) e do servidor (dist-server)
```

Com o PostgreSQL de verdade instalado, use `npm run dev:server` no lugar de `dev:embutido`. Ele lê o `DATABASE_URL`
do `.env` (modelo em `.env.example`). O banco embutido serve só para desenvolvimento: os dados ficam em
`.pgdata-dev\` (apague a pasta para recomeçar) e podem corromper se o processo for morto à força.

Na primeira inicialização o banco recebe 4 materiais e os parâmetros padrão. Em desenvolvimento entram também 2
orçamentos de exemplo. O botão **Reset**, no rodapé da sidebar, só aparece quando `SIGMOL_PERMITIR_RESET=true`
(desligado em produção).

## Stack

React 19 + Vite + TypeScript (strict) · Tailwind CSS 3 (paleta da marca em `tailwind.config.js`) · Lucide Icons ·
react-three-fiber + drei (visualização 3D, carregada sob demanda) · Vitest.
**Servidor:** Node.js + Express 5 · PostgreSQL 18 (driver `pg`) · avisos em tempo real por Server-Sent Events.

## Arquitetura

```
server/                             ← servidor Node.js (API REST + entrega das telas)
├── main.ts                         ← inicialização: espera o banco, migra, faz o seed e sobe o HTTP
├── config.ts · logger.ts           ← .env e logs diários
├── db/
│   ├── migrations.ts               ← ESQUEMA DO BANCO (migrações versionadas)
│   ├── repositories.ts             ← implementação PostgreSQL dos contratos
│   ├── seed.ts                     ← dados iniciais
│   └── pool.ts · migrate.ts
├── http/app.ts · events.ts         ← rotas /api/* e avisos em tempo real (/api/events)
└── api.test.ts                     ← testes da API contra PostgreSQL
instalacao/windows/                 ← instalar, atualizar, backup e desinstalar (PowerShell)
src/
├── domain/                         ← regras de negócio PURAS (sem React, sem banco)
│   ├── types.ts                    ← contratos serializáveis (Material, PricingInput, PricingResult, Quote…)
│   ├── pricingEngine.ts            ← motor de cálculo: custos, markup, desconto, pedido mínimo, Raio-X
│   ├── pricingEngine.test.ts       ← 14 testes das fórmulas
│   ├── integration/jobPayload.ts   ← contrato JSON `sigmol.job/v1` (software estilo LightBurn → motor)
│   ├── defaults.ts · money.ts · quoteStatus.ts
├── services/
│   ├── database/
│   │   ├── contracts.ts            ← interfaces dos repositórios (o que a UI enxerga)
│   │   ├── http/                   ← cliente da API + implementação HTTP dos contratos
│   │   ├── index.ts                ← ponto único de acesso aos repositórios
│   │   └── hooks.ts                ← useMaterials / useSettings / useQuotes (recarregam sozinhos)
│   ├── quotes/quoteService.ts      ← salvar com snapshot, duplicar, mudar status
│   └── whatsapp/whatsappService.ts ← mensagem comercial, link api.whatsapp.com, copiar texto
├── modules/                        ← espelha as 4 áreas
│   ├── comercial/   simulador/ · crm/ · planned.ts (Clientes)
│   ├── operacional/ materiais/ · maquina/ · planned.ts (Fila de Produção, Estoque)
│   ├── financeiro/  markup/ · planned.ts (Fluxo de Caixa, DAS & NF)
│   └── estrategico/ planned.ts (Dashboard Executivo, Metas)
├── shared/                         ← UI, layout, pré-visualização 3D, página de módulo futuro
└── app/                            ← rotas e mapa de navegação das 4 áreas
```

**Regras de dependência:** `domain` não importa nada de fora. `services` importa `domain`. As telas (`modules`)
usam `services` e `domain`, nunca a API ou o banco diretamente. O servidor reaproveita `domain` e os mesmos
contratos de `services/database/contracts.ts`.

## Motor de cálculo (`src/domain/pricingEngine.ts`)

| Etapa | Fórmula |
| --- | --- |
| Custo por cm² | preço da chapa ÷ (largura × altura) |
| Matéria-prima | Σ camadas (área × (1 + perda%) × custo/cm²) × quantidade |
| Máquina | (tempo LightBurn por peça × quantidade) × R$/min (depreciação + tubo + óticas + manutenção + energia) |
| Mão de obra | (setup + acabamento por peça × quantidade) ÷ 60 × R$/h |
| Custo de produção | matéria-prima + máquina + mão de obra + insumos extras |
| Markup divisor | (100 − (impostos/taxas% + margem desejada%)) ÷ 100 |
| Preço sugerido | custo ÷ divisor (ou custo × multiplicador) |
| Final | − desconto → piso do pedido mínimo (com override) → unitário arredondado para cima ao centavo |
| Lucro líquido | preço final − custo de produção − (preço final × impostos/taxas%) |

O resultado traz o Raio-X (5 fatias que somam exatamente o preço final), o comparativo divisor × multiplicador,
o desconto máximo antes do prejuízo e alertas tipados (`warnings[]`).

Cada orçamento salvo guarda um **snapshot** do resultado, das configurações e dos materiais usados. Se o preço
de uma chapa mudar depois, o histórico continua mostrando o valor original.

## Integração com o futuro software de desenho (estilo LightBurn)

O software exporta um JSON no contrato `sigmol.job/v1`:

```json
{
  "schema": "sigmol.job/v1",
  "units": "mm",
  "source": { "app": "Moldlaser CAM", "version": "0.1", "file": "topo-de-bolo.lbrn2" },
  "client": { "name": "Ana Paula", "phone": "21988776655" },
  "project": { "name": "Topo de Bolo 15 Anos", "quantity": 3 },
  "job": {
    "machineTime": "00:06:40",
    "finishingMinutesPerPiece": 8,
    "setupMinutes": 12,
    "layers": [
      { "material": { "type": "mdf", "thicknessMm": 3 }, "width": 180, "height": 120 },
      { "materialId": "mat-acrilico-cristal-3mm", "width": 170, "height": 110, "area": 14200,
        "outline": [[0,0],[170,0],[170,70],[130,110],[40,110],[0,70]] }
    ]
  }
}
```

```ts
const parsed = parseJobPayload(json, materiais, padroes);  // valida, converte mm→cm, resolve materiais
if (parsed.ok) {
  const resultado = calculatePricing(parsed.job.input, { materials, machine, financial });
}
```

- `materialId` é a forma preferida de identificar o material. Na falta dele, o adaptador encontra o material pelo
  tipo, pela espessura e pelo nome.
- `area` (área real calculada pelo nesting) substitui largura × altura no cálculo do material.
- `outline` é extrudado na pré-visualização 3D, com o formato real da peça.
- O tempo pode vir em `machineTimeSeconds` ou no formato que o LightBurn exibe (`"HH:MM:SS"`).

Esse fluxo já funciona hoje pelo botão **Importar JSON** do simulador. **Exportar JSON** gera o mesmo contrato a partir
da simulação atual. Para receber o job direto do software, basta criar `POST /api/jobs/price` no servidor chamando essas duas funções,
sem nenhuma mudança no motor.
