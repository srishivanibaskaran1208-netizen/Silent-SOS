import twilio from 'twilio';
import nodemailer from 'nodemailer';

/* ---------- SMS (Twilio) ---------- */
const twilioReady = process.env.TWILIO_SID && process.env.TWILIO_TOKEN;
const twilioClient = twilioReady
  ? twilio(process.env.TWILIO_SID, process.env.TWILIO_TOKEN)
  : null;

export const sendSms = async ({ to, body }) => {
  if (!twilioClient) {
    console.log(`[SMS simulated] → ${to}: ${body}`);
    return { ok: true, simulated: true };
  }
  try {
    await twilioClient.messages.create({ from: process.env.TWILIO_FROM, to, body });
    return { ok: true };
  } catch (err) {
    console.error('SMS error:', err.message);
    return { ok: false, error: err.message };
  }
};

/* ---------- Email (SMTP) ---------- */
const smtpReady = process.env.SMTP_HOST && process.env.SMTP_USER;
const transporter = smtpReady
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT),
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
    })
  : null;

export const sendEmail = async ({ to, subject, text }) => {
  if (!transporter) {
    console.log(`[Email simulated] → ${to}: ${subject}\n${text}`);
    return { ok: true, simulated: true };
  }
  try {
    await transporter.sendMail({ from: process.env.MAIL_FROM, to, subject, text });
    return { ok: true };
  } catch (err) {
    console.error('Email error:', err.message);
    return { ok: false, error: err.message };
  }
};