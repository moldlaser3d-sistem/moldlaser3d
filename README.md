# SIGMOL — Sistema Integrado de Gestão · Moldlaser 3D

ERP/SIG da Moldlaser 3D (corte e gravação a laser em acrílico e MDF), organizado em **4 áreas corporativas**:
Comercial, Operacional, Financeira e Estratégica.

**Versão 0.1:** Módulo Comercial completo (Simulador de Orçamento + Histórico & Funil CRM) e as telas de configuração
(Matéria-Prima & Chapas, Parâmetros da Máquina, Regras de Markup & Impostos). Os demais módulos aparecem na navegação
como **Módulo Planejado**, cada um com uma página que mostra o que ele vai fazer e de quais dados atuais vai se alimentar.

## Como rodar

Requer Node.js 20 ou superior.

```powershell
npm install
npm run dev        # http://localhost:5173
npm test           # testes do motor de cálculo (Vitest)
npm run build      # type-check (tsc) + build de produção
```

Os dados ficam no navegador (IndexedDB, via Dexie). Na primeira execução o banco é populado com 4 materiais,
parâmetros padrão e 2 orçamentos de exemplo. O botão **Reset**, no rodapé da sidebar, apaga tudo e recria esses dados.

## Stack

React 19 + Vite + TypeScript (strict) · Tailwind CSS 3 (paleta da marca em `tailwind.config.js`) · Lucide Icons ·
Dexie.js (IndexedDB) · react-three-fiber + drei (visualização 3D, carregada sob demanda) · Vitest.

## Arquitetura

```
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
│   │   ├── dexie/dexieRepositories.ts ← implementação IndexedDB
│   │   ├── db.ts · seed.ts         ← esquema e dados iniciais
│   │   ├── index.ts                ← PONTO ÚNICO DE TROCA (Dexie hoje, REST amanhã)
│   │   └── hooks.ts                ← useMaterials / useSettings / useQuotes (reativos)
│   ├── quotes/quoteService.ts      ← salvar com snapshot, duplicar, mudar status
│   └── whatsapp/whatsappService.ts ← mensagem comercial, link wa.me, copiar texto
├── modules/                        ← espelha as 4 áreas
│   ├── comercial/   simulador/ · crm/ · planned.ts (Clientes)
│   ├── operacional/ materiais/ · maquina/ · planned.ts (Fila de Produção, Estoque)
│   ├── financeiro/  markup/ · planned.ts (Fluxo de Caixa, DAS & NF)
│   └── estrategico/ planned.ts (Dashboard Executivo, Metas)
├── shared/                         ← UI, layout, pré-visualização 3D, página de módulo futuro
└── app/                            ← rotas e mapa de navegação das 4 áreas
```

**Regras de dependência:** `domain` não importa nada de fora. `services` importa `domain`. As telas (`modules`)
usam `services` e `domain`, nunca o Dexie diretamente.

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
da simulação atual. Quando houver backend, basta expor `POST /api/jobs/price` chamando essas duas funções, sem nenhuma
mudança no motor.

## Migração para backend (Node.js + PostgreSQL)

1. Criar `services/database/http/httpRepositories.ts` implementando `Repositories` (de `contracts.ts`).
2. Trocar a exportação em `services/database/index.ts`.
3. Reimplementar `hooks.ts` com React Query/SWR, mantendo as assinaturas.
4. Mover `domain/` para um pacote compartilhado, para que front e back usem o mesmo motor.
