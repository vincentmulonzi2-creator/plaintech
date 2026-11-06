import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { z } from 'zod';
import { pool } from './db.js';
import nodemailer from 'nodemailer';

dotenv.config();
const app = express();
app.use(express.json());
app.use(cors({ origin: process.env.CORS_ORIGIN, credentials: true }));

app.get('/health', (_req, res) => res.json({ ok: true }));

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT),
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

const leadSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().max(180),
  phone: z.string().max(30).optional().or(z.literal('')),
  service_interest: z.enum(['it_support','website','training','security','connectivity','other']),
  message: z.string().max(2000).optional().or(z.literal('')),
});

app.post('/api/leads', async (req, res) => {
  const parsed = leadSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Please check the form and try again.' });
  }
  const { name, email, phone, service_interest, message } = parsed.data;

  try {
    const [result] = await pool.query(
      'INSERT INTO leads (name, email, phone, service_interest, message) VALUES (?, ?, ?, ?, ?)',
      [name, email, phone || null, service_interest, message || null]
    );

    transporter.sendMail({
      from: `"PlainTech Co. Website" <${process.env.SMTP_USER}>`,
      to: process.env.NOTIFY_EMAIL,
      subject: `New enquiry: ${service_interest} — ${name}`,
      text: `New lead from the PlainTech Co. website:

Name: ${name}
Email: ${email}
Phone: ${phone || '—'}
Service: ${service_interest}
Message: ${message || '—'}

Lead ID: ${result.insertId}
Time: ${new Date().toLocaleString()}
`,
    }).catch((err) => console.error('Email send failed:', err.message));

    res.status(201).json({ ok: true, id: result.insertId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error. Please email us directly.' });
  }
});

app.get('/api/leads', async (_req, res) => {
  const [rows] = await pool.query('SELECT * FROM leads ORDER BY created_at DESC');
  res.json(rows);
});

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`API running on http://localhost:${port}`));