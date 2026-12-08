/**
 * Integração WhatsApp (api.whatsapp.com) — geração de mensagem comercial e link.
 * Mensagem voltada ao CLIENTE: não expõe custos internos, markup ou lucro.
 */
import { formatBRL } from '@/domain/money';

export interface QuoteMessageData {
  code?: string | null;
  clientName: string;
  projectName: string;
  /** Caixa/cesta: descrição com as medidas (ex.: "Caixa 20 × 10 × 15 cm com tampa"). */
  productSummary?: string;
  quantity: number;
  layers: Array<{ materialName: string; widthCm: number; heightCm: number }>;
  unitPrice: number;
  finalPrice: number;
  discountPercent: number;
  validityDays: number;
  notes?: string;
}

const cm = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

export function buildQuoteMessage(data: QuoteMessageData): string {
  const firstName = data.clientName.trim().split(/\s+/)[0];
  const greeting = firstName ? `Olá, ${firstName}! Tudo bem? 😊` : 'Olá! Tudo bem? 😊';
  const title = data.code ? `📄 *Orçamento ${data.code}*` : '📄 *Orçamento*';

  // Caixa/cesta: as camadas são peças internas de corte; ao cliente vai só o material.
  const materials = data.productSummary
    ? [...new Set(data.layers.map((l) => l.materialName))].map((name) => `   • ${name}`)
    : data.layers.map((l) => `   • ${l.materialName} — ${cm(l.widthCm)} × ${cm(l.heightCm)} cm`);

  const lines = [
    greeting,
    '',
    'Segue o seu orçamento da *Moldlaser 3D* — corte e gravação a laser personalizados.',
    '',
    title,
    data.projectName ? `📌 Projeto: ${data.projectName}` : null,
    data.productSummary ? `📦 ${data.productSummary}` : null,
    materials.length > 1 ? '🧩 Materiais:' : '🧩 Material:',
    ...materials,
    `🔢 Quantidade: ${data.quantity} ${data.quantity === 1 ? 'unidade' : 'unidades'}`,
    '',
    data.quantity > 1 ? `💲 Valor unitário: ${formatBRL(data.unitPrice)}` : null,
    `✅ *Valor total: ${formatBRL(data.finalPrice)}*`,
    data.discountPercent > 0
      ? `🏷️ Desconto especial de ${data.discountPercent.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% já aplicado.`
      : null,
    data.notes?.trim() ? `📝 Obs.: ${data.notes.trim()}` : null,
    '',
    `🗓️ Proposta válida por ${data.validityDays} dias.`,
    'Para aprovar, é só responder esta mensagem — a produção começa após a confirmação.',
    '',
    'Qualquer dúvida, estou à disposição!',
    '*Moldlaser 3D* ✨',
  ];

  return lines.filter((l): l is string => l !== null).join('\n');
}

/** Normaliza para o formato internacional sem "+": 55 + DDD + número. */
export function toWhatsAppNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) return digits;
  return `55${digits}`;
}

/**
 * https://api.whatsapp.com/send?phone=55{telefone}&text={mensagem_codificada}
 * Não usar wa.me: o redirecionamento dele troca emojis por "�" (%EF%BF%BD).
 */
export function buildWhatsAppUrl(phone: string, message: string): string {
  const number = toWhatsAppNumber(phone);
  const phoneParam = number ? `phone=${number}&` : '';
  return `https://api.whatsapp.com/send?${phoneParam}text=${encodeURIComponent(message)}`;
}

/** Copia texto para a área de transferência (com fallback para navegadores antigos). */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* tenta o fallback abaixo */
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
