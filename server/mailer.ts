import nodemailer from 'nodemailer';
import { config } from './config.js';

export type CodePurpose = 'register' | 'reset';
export type SendCode = (email: string, code: string, purpose: CodePurpose) => Promise<void>;

const SUBJECTS: Record<CodePurpose, string> = {
  register: 'Mã xác nhận đăng ký - Tỷ Phú Góc Phố',
  reset: 'Mã đặt lại mật khẩu - Tỷ Phú Góc Phố',
};

export function createMailer(): { send: SendCode; live: boolean } {
  if (!config.gmailUser || !config.gmailAppPassword) {
    return {
      live: false,
      send: async (email, code, purpose) => {
        console.log(`\n[DEV MAIL] ${purpose} code for ${email}: ${code}\n`);
      },
    };
  }

  const transport = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: config.gmailUser, pass: config.gmailAppPassword },
  });

  return {
    live: true,
    send: async (email, code, purpose) => {
      await transport.sendMail({
        from: { name: 'Tỷ Phú Góc Phố', address: config.gmailUser },
        to: email,
        subject: SUBJECTS[purpose],
        text: `Mã của bạn là ${code}. Mã hết hạn sau 10 phút.\nNếu bạn không yêu cầu, hãy bỏ qua email này.`,
        html: `<div style="font-family:sans-serif"><p>Mã của bạn là</p>
<p style="font-size:32px;letter-spacing:8px;font-weight:bold">${code}</p>
<p>Mã hết hạn sau 10 phút. Nếu bạn không yêu cầu, hãy bỏ qua email này.</p></div>`,
      });
    },
  };
}
