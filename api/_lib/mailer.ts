import tls from 'node:tls';

export interface SendMailOptions {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface SendMailResult {
  sent: boolean;
  provider: 'resend' | 'brevo' | 'smtp' | 'none';
  error?: string;
}

export function isMailConfigured(): boolean {
  return Boolean(
    process.env.RESEND_API_KEY?.trim() ||
      process.env.BREVO_API_KEY?.trim() ||
      (process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim())
  );
}

async function sendViaResend(opts: SendMailOptions): Promise<SendMailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim() || '';
  const from = process.env.MAIL_FROM?.trim() || 'F3DN #25152 <onboarding@resend.dev>';
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [opts.to],
      subject: opts.subject,
      html: opts.html,
      text: opts.text,
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    return { sent: false, provider: 'resend', error: `Resend HTTP ${res.status}: ${body.slice(0, 160)}` };
  }
  return { sent: true, provider: 'resend' };
}

async function sendViaBrevo(opts: SendMailOptions): Promise<SendMailResult> {
  const apiKey = process.env.BREVO_API_KEY?.trim() || '';
  const senderEmail = process.env.MAIL_FROM_EMAIL?.trim() || 'f3dn43.25152@gmail.com';
  const senderName = process.env.MAIL_FROM_NAME?.trim() || 'F3DN #25152';
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender: { name: senderName, email: senderEmail },
      to: [{ email: opts.to }],
      subject: opts.subject,
      htmlContent: opts.html,
      textContent: opts.text,
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    return { sent: false, provider: 'brevo', error: `Brevo HTTP ${res.status}: ${body.slice(0, 160)}` };
  }
  return { sent: true, provider: 'brevo' };
}

function encodeBase64Header(str: string): string {
  return `=?UTF-8?B?${Buffer.from(str, 'utf8').toString('base64')}?=`;
}

async function sendViaGmailSmtp(opts: SendMailOptions): Promise<SendMailResult> {
  const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER?.trim() || '';
  const pass = (process.env.SMTP_PASS || '').replace(/\s+/g, '');
  const from = process.env.MAIL_FROM?.trim() || `F3DN #25152 <${user}>`;

  return new Promise((resolve) => {
    let settled = false;
    const done = (result: SendMailResult) => {
      if (settled) return;
      settled = true;
      try {
        socket.destroy();
      } catch {
        // ignore
      }
      resolve(result);
    };

    const socket = tls.connect({ host, port, servername: host, timeout: 15000 });
    let buffer = '';
    let step = 0;

    const boundary = `f3dn_${Date.now().toString(36)}`;
    const mimeMessage = [
      `From: ${from}`,
      `To: <${opts.to}>`,
      `Subject: ${encodeBase64Header(opts.subject)}`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(opts.text, 'utf8').toString('base64'),
      `--${boundary}`,
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(opts.html, 'utf8').toString('base64'),
      `--${boundary}--`,
      '.',
    ].join('\r\n');

    const commands = [
      `EHLO f3dn.25152.vn`,
      'AUTH LOGIN',
      Buffer.from(user, 'utf8').toString('base64'),
      Buffer.from(pass, 'utf8').toString('base64'),
      `MAIL FROM:<${user}>`,
      `RCPT TO:<${opts.to}>`,
      'DATA',
      mimeMessage,
      'QUIT',
    ];

    socket.on('timeout', () => done({ sent: false, provider: 'smtp', error: 'SMTP connection timed out' }));
    socket.on('error', (err) => done({ sent: false, provider: 'smtp', error: err.message }));

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split('\r\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        if (!line || (line.length >= 4 && line[3] === '-')) continue; // multiline response
        const code = Number(line.slice(0, 3));
        if (!Number.isFinite(code)) continue;
        if (code >= 400) {
          done({ sent: false, provider: 'smtp', error: `SMTP ${line}` });
          return;
        }
        if (step < commands.length) {
          const cmd = commands[step++];
          socket.write(`${cmd}\r\n`);
          if (cmd === 'QUIT') {
            done({ sent: true, provider: 'smtp' });
            return;
          }
        }
      }
    });
  });
}

export async function sendOtpEmail(
  to: string,
  code: string,
  purpose: 'reset' | 'login'
): Promise<SendMailResult> {
  const isReset = purpose === 'reset';
  const subject = isReset
    ? `[F3DN #25152] Mã OTP đặt lại mật khẩu: ${code}`
    : `[F3DN #25152] Mã OTP đăng nhập: ${code}`;

  const title = isReset ? 'Đặt lại mật khẩu tài khoản F3DN' : 'Mã xác thực đăng nhập F3DN';
  const subtitle = isReset
    ? 'Bạn vừa yêu cầu đặt lại mật khẩu trên website F3DN #25152. Nhập mã 6 số dưới đây để tạo mật khẩu mới:'
    : 'Nhập mã 6 số dưới đây để đăng nhập nhanh vào tài khoản F3DN #25152 của bạn:';

  const text = `${title}\n\nMã OTP của bạn là: ${code}\nMã có hiệu lực trong 10 phút. Không chia sẻ mã này cho bất kỳ ai.\n\n— Đội tuyển FTC F3DN #25152`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 28px; background: #071428; color: #f1f5f9; border-radius: 16px; border: 1px solid #1e3a5f;">
      <div style="font-size: 11px; letter-spacing: 0.16em; text-transform: uppercase; color: #38bdf8; font-weight: 700;">FPT 3 DA NANG · FTC TEAM #25152</div>
      <h2 style="margin: 10px 0 8px; font-size: 20px; color: #ffffff;">${title}</h2>
      <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.55; color: #cbd5e1;">${subtitle}</p>
      <div style="background: #0f2547; border: 1px solid #2563eb; border-radius: 12px; padding: 18px; text-align: center; margin-bottom: 20px;">
        <span style="font-family: 'Courier New', monospace; font-size: 32px; font-weight: 800; letter-spacing: 0.35em; color: #ffffff;">${code}</span>
      </div>
      <p style="margin: 0; font-size: 12px; color: #94a3b8; line-height: 1.5;">
        • Mã có hiệu lực trong <strong>10 phút</strong>.<br/>
        • Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email này và không chia sẻ mã cho bất kỳ ai.
      </p>
    </div>
  `.trim();

  if (process.env.RESEND_API_KEY?.trim()) {
    return sendViaResend({ to, subject, html, text });
  }
  if (process.env.BREVO_API_KEY?.trim()) {
    return sendViaBrevo({ to, subject, html, text });
  }
  if (process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim()) {
    return sendViaGmailSmtp({ to, subject, html, text });
  }
  return {
    sent: false,
    provider: 'none',
    error: 'Máy chủ chưa cấu hình SMTP/Resend để gửi email OTP.',
  };
}
