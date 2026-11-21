/**
 * Envio do código de recuperação de senha por e-mail (Gmail/SMTP) ou WhatsApp
 * (API oficial WhatsApp Cloud, da Meta). Os canais são ligados no arquivo .env;
 * um canal sem configuração simplesmente não aparece na tela de recuperação.
 */
import nodemailer from 'nodemailer';

export type RecoveryChannel = 'email' | 'whatsapp';

export interface RecoveryNotifier {
  /** Canais configurados neste servidor. */
  channels(): RecoveryChannel[];
  send(channel: RecoveryChannel, to: string, code: string, fullName: string): Promise<void>;
}

export interface NotifierConfig {
  smtp?: { host: string; port: number; user: string; pass: string; from: string };
  whatsapp?: { token: string; phoneId: string; template: string; language: string };
  /** Só para desenvolvimento: escreve o código no console do servidor. */
  logToConsole?: boolean;
}

export function loadNotifierConfig(env: NodeJS.ProcessEnv = process.env): NotifierConfig {
  const config: NotifierConfig = {};
  if (env.SIGMOL_SMTP_USUARIO && env.SIGMOL_SMTP_SENHA) {
    config.smtp = {
      host: env.SIGMOL_SMTP_HOST || 'smtp.gmail.com',
      port: Number(env.SIGMOL_SMTP_PORTA || 465),
      user: env.SIGMOL_SMTP_USUARIO,
      pass: env.SIGMOL_SMTP_SENHA,
      from: env.SIGMOL_SMTP_REMETENTE || `SIGMOL Moldlaser 3D <${env.SIGMOL_SMTP_USUARIO}>`,
    };
  }
  if (env.SIGMOL_WHATSAPP_TOKEN && env.SIGMOL_WHATSAPP_TELEFONE_ID && env.SIGMOL_WHATSAPP_MODELO) {
    config.whatsapp = {
      token: env.SIGMOL_WHATSAPP_TOKEN,
      phoneId: env.SIGMOL_WHATSAPP_TELEFONE_ID,
      template: env.SIGMOL_WHATSAPP_MODELO,
      language: env.SIGMOL_WHATSAPP_IDIOMA || 'pt_BR',
    };
  }
  config.logToConsole = ['1', 'true', 'sim'].includes((env.SIGMOL_RECUPERACAO_CONSOLE ?? '').toLowerCase());
  return config;
}

/** (82) 9 9341-5158 → 5582993415158 (formato internacional exigido pelo WhatsApp). */
export function toWhatsAppNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.length <= 11 ? `55${digits}` : digits;
}

export function createNotifier(config: NotifierConfig): RecoveryNotifier {
  const mailer = config.smtp
    ? nodemailer.createTransport({
        host: config.smtp.host,
        port: config.smtp.port,
        secure: config.smtp.port === 465,
        auth: { user: config.smtp.user, pass: config.smtp.pass },
      })
    : null;

  return {
    channels() {
      const list: RecoveryChannel[] = [];
      if (mailer || config.logToConsole) list.push('email');
      if (config.whatsapp || config.logToConsole) list.push('whatsapp');
      return list;
    },

    async send(channel, to, code, fullName) {
      const firstName = fullName.trim().split(/\s+/)[0] || 'olá';
      if (config.logToConsole && !(channel === 'email' ? mailer : config.whatsapp)) {
        console.log(`[recuperação] (modo desenvolvimento) código ${code} para ${channel} ${to}`);
        return;
      }

      if (channel === 'email') {
        if (!mailer || !config.smtp) throw new Error('E-mail de recuperação não configurado.');
        await mailer.sendMail({
          from: config.smtp.from,
          to,
          subject: `SIGMOL · código de recuperação: ${code}`,
          text:
            `Olá, ${firstName}!\n\nSeu código para redefinir a senha do SIGMOL é: ${code}\n\n` +
            'Ele vale por 15 minutos e só pode ser usado uma vez.\n' +
            'Se não foi você que pediu, ignore esta mensagem e avise o administrador do sistema.\n\n' +
            '— SIGMOL · Moldlaser 3D',
          html:
            `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#0F172A">` +
            `<h2 style="color:#E60067;margin-bottom:4px">SIGMOL · Moldlaser 3D</h2>` +
            `<p>Olá, ${escapeHtml(firstName)}!</p><p>Seu código para redefinir a senha é:</p>` +
            `<p style="font-size:32px;font-weight:bold;letter-spacing:8px;margin:16px 0">${code}</p>` +
            `<p>Ele vale por <b>15 minutos</b> e só pode ser usado uma vez.</p>` +
            `<p style="color:#64748B;font-size:13px">Se não foi você que pediu, ignore esta mensagem e avise o administrador do sistema.</p></div>`,
        });
        return;
      }

      if (!config.whatsapp) throw new Error('WhatsApp de recuperação não configurado.');
      const { token, phoneId, template, language } = config.whatsapp;
      // Modelo do tipo "Autenticação" aprovado na Meta: corpo com o código + botão "copiar código".
      const response = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(phoneId)}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: toWhatsAppNumber(to),
          type: 'template',
          template: {
            name: template,
            language: { code: language },
            components: [
              { type: 'body', parameters: [{ type: 'text', text: code }] },
              { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: code }] },
            ],
          },
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw new Error(`WhatsApp respondeu ${response.status}: ${detail.slice(0, 300)}`);
      }
    },
  };
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
