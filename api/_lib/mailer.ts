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

export async function sendCustomEmail(opts: SendMailOptions): Promise<SendMailResult> {
  if (process.env.RESEND_API_KEY?.trim()) {
    return sendViaResend(opts);
  }
  if (process.env.BREVO_API_KEY?.trim()) {
    return sendViaBrevo(opts);
  }
  if (process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim()) {
    return sendViaGmailSmtp(opts);
  }
  return {
    sent: false,
    provider: 'none',
    error: 'Máy chủ chưa cấu hình SMTP/Resend/Brevo để gửi email.',
  };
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

  const headlineTop = isReset ? 'Mã OTP Mới Trong' : 'Mã Đăng Nhập Trong';
  const headlineBottom = 'Hộp Thư Của Bạn!';
  const subtitleLine1 = isReset
    ? 'Mã đặt lại mật khẩu F3DN vừa được gửi tới.'
    : 'Mã đăng nhập tài khoản F3DN vừa được gửi tới.';
  const subtitleLine2 = 'Nhập mã bên dưới và hoàn tất trong 10 phút.';
  const formattedCode = code.length === 6 ? `${code.slice(0, 3)}&nbsp;${code.slice(3)}` : code;
  const siteBase = (process.env.PUBLIC_SITE_URL || 'https://f3dn-25152-website.vercel.app').replace(/\/+$/, '');
  const logoUrl = `${siteBase}/Images/Web%20images/F3DN%20logo.jpg`;

  const text = `${headlineTop} ${headlineBottom}\n\n${subtitleLine1} ${subtitleLine2}\n\nMã OTP của bạn là: ${code}\nMã có hiệu lực trong 10 phút. Không chia sẻ mã này cho bất kỳ ai.\n\n— Đội tuyển FTC FPT 3 Da Nang (F3DN #25152) · ${siteBase}`;

  const html = `
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${subject}</title>
</head>
<body style="margin: 0; padding: 20px 12px; background-color: #040a1f; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width: 540px; margin: 0 auto;">
    <tr>
      <td align="center" style="border-radius: 28px; overflow: hidden; background-color: #07133a; background-image: radial-gradient(circle at 50% 82%, #2457d6 0%, #0d2266 48%, #050d29 100%); box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);">
        <!-- Top Brand Header -->
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
          <tr>
            <td align="center" style="padding: 32px 24px 18px;">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="vertical-align: middle; padding-right: 10px;">
                    <img src="${logoUrl}" alt="F3DN #25152" width="36" height="36" style="display: block; width: 36px; height: 36px; border-radius: 50%; background-color: #ffffff; border: 2px solid #5b9dff; object-fit: cover;" />
                  </td>
                  <td style="vertical-align: middle; font-size: 20px; font-weight: 800; letter-spacing: 0.02em; color: #f4f8ff;">
                    F3DN <span style="font-weight: 600; color: #93c5fd; font-size: 14px;">#25152</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Hero Display Headline -->
          <tr>
            <td align="center" style="padding: 6px 28px 24px;">
              <h1 style="margin: 0; font-size: 36px; line-height: 1.15; font-weight: 800; letter-spacing: -0.025em; color: #eef4ff;">
                ${headlineTop}<br />${headlineBottom}
              </h1>
            </td>
          </tr>

          <!-- Layered Ice-Blue Message Card -->
          <tr>
            <td align="center" style="padding: 0 20px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width: 456px;">
                <tr>
                  <td align="center" style="background-color: #dce8ff; border-radius: 20px; padding: 18px 20px; box-shadow: 0 14px 32px rgba(4, 14, 48, 0.35);">
                    <p style="margin: 0; font-size: 14px; line-height: 1.65; font-weight: 600; color: #142a66;">
                      <span style="display: inline-block; white-space: nowrap;">${subtitleLine1}</span><br />
                      <span style="display: inline-block; white-space: nowrap;">${subtitleLine2}</span>
                    </p>
                  </td>
                </tr>
                <!-- Stacked translucent layers beneath card -->
                <tr>
                  <td align="center" style="padding: 0 18px;">
                    <div style="height: 10px; background-color: rgba(186, 212, 255, 0.36); border-radius: 0 0 14px 14px;">&nbsp;</div>
                  </td>
                </tr>
                <tr>
                  <td align="center" style="padding: 0 38px;">
                    <div style="height: 9px; background-color: rgba(154, 192, 255, 0.22); border-radius: 0 0 12px 12px;">&nbsp;</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Envelope + OTP Letter Sheet -->
          <tr>
            <td align="center" style="padding: 22px 28px 0;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width: 340px;">
                <!-- Envelope Inner Back + White Letter Card with OTP -->
                <tr>
                  <td align="center" style="background-color: #1f55d8; background-image: linear-gradient(180deg, #1b49c4 0%, #2d6ef6 100%); border-radius: 26px 26px 0 0; padding: 18px 18px 0; border-top: 1px solid rgba(191, 219, 254, 0.35);">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                      <tr>
                        <td align="center" style="background-color: #f3f7ff; background-image: linear-gradient(180deg, #ffffff 0%, #e4eeff 100%); border-radius: 14px 14px 4px 4px; padding: 22px 16px 20px; box-shadow: 0 -4px 18px rgba(8, 24, 72, 0.25);">
                          <div style="font-size: 10px; font-weight: 800; letter-spacing: 0.2em; text-transform: uppercase; color: #47639e; margin-bottom: 10px;">
                            MÃ XÁC THỰC 6 SỐ
                          </div>
                          <div style="font-family: 'Courier New', Courier, monospace; font-size: 36px; font-weight: 900; letter-spacing: 0.16em; color: #081845; line-height: 1.1; padding: 4px 0; user-select: all; -webkit-user-select: all;">
                            ${formattedCode}
                          </div>
                          <div style="margin-top: 12px;">
                            <a href="${siteBase}/?copyOtp=${encodeURIComponent(code)}" target="_blank" rel="noopener noreferrer" style="display: inline-block; background-color: #1d4ed8; background-image: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%); color: #ffffff; font-size: 12px; font-weight: 700; text-decoration: none; padding: 8px 18px; border-radius: 999px; letter-spacing: 0.02em; box-shadow: 0 6px 16px rgba(37, 99, 235, 0.35);">
                              Sao chép mã
                            </a>
                          </div>
                          <div style="margin-top: 10px; font-size: 11px; font-weight: 600; color: #5b74a8;">
                            Hiệu lực 10 phút · Không chia sẻ mã này
                          </div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <!-- Envelope Front Pocket -->
                <tr>
                  <td align="center" style="background-color: #4b8df8; background-image: linear-gradient(180deg, #3b82f6 0%, #6aa6ff 100%); height: 42px; border-top: 2px solid rgba(255, 255, 255, 0.28); font-size: 11px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: rgba(255, 255, 255, 0.9);">
                    FPT 3 DA NANG · FTC #25152
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Bottom White Curved Footer with Centered Pill -->
          <tr>
            <td align="center" style="padding: 0;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td align="center" style="background-color: #ffffff; border-radius: 30px 30px 0 0; padding: 20px 24px 24px;">
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin: 0 auto 12px;">
                      <tr>
                        <td align="center" style="background-color: #dce8ff; border-radius: 999px; padding: 8px 20px;">
                          <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                            <tr>
                              <td style="vertical-align: middle; padding-right: 8px;">
                                <img src="${logoUrl}" alt="F3DN" width="20" height="20" style="display: block; width: 20px; height: 20px; border-radius: 50%; background-color: #ffffff; border: 1px solid #93c5fd; object-fit: cover;" />
                              </td>
                              <td style="vertical-align: middle;">
                                <a href="${siteBase}" style="font-size: 13px; font-weight: 700; color: #142a66; text-decoration: none; letter-spacing: 0.01em;">
                                  25152.vn
                                </a>
                                <span style="color: #6b88c9; padding: 0 7px;">·</span>
                                <a href="${siteBase}/#/community" style="font-size: 13px; font-weight: 700; color: #142a66; text-decoration: none; letter-spacing: 0.01em;">
                                  @f3dn.25152
                                </a>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>
                    <p style="margin: 0; font-size: 11.5px; line-height: 1.5; color: #64748b;">
                      Nếu bạn không yêu cầu mã xác thực này, hãy bỏ qua email này.<br />
                      Đội tuyển Robotics FPT 3 Da Nang · FIRST Tech Challenge #25152
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();

  const result = await sendCustomEmail({ to, subject, html, text });
  if (!result.sent && result.provider === 'none') {
    return {
      sent: false,
      provider: 'none',
      error: 'Máy chủ chưa cấu hình SMTP/Resend để gửi email OTP.',
    };
  }
  return result;
}
