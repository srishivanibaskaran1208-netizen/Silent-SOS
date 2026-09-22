import 'dotenv/config';
import express from 'express';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import cors from 'cors';
import mongoose from 'mongoose';

import { User, Contact, Alert } from './models.js';
import authRoutes, { requireAuth } from './auth.js';
import { sendSms, sendEmail } from './notify.js';

/* ---------- DB ---------- */
await mongoose.connect(process.env.MONGO_URI);
console.log('✅ MongoDB connected');

/* ---------- Seed demo user ---------- */
if (!(await User.findOne({ email: 'demo@silent-sos.app' }))) {
  const u = new User({ name: 'Demo User', email: 'demo@silent-sos.app' });
  await u.setPassword('demo123');
  await u.save();
  console.log('✅ Demo user: demo@silent-sos.app / demo123');
}

/* ---------- App ---------- */
const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(cors({ origin: process.env.CLIENT_ORIGIN, credentials: true }));
app.use(
  session({
    name: 'sos.sid',
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({ mongoUrl: process.env.MONGO_URI }),
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 1000 * 60 * 60 * 24 * 14
    }
  })
);

/* ---------- Auth ---------- */
app.use('/api/auth', authRoutes);

/* ---------- Contacts ---------- */
app.get('/api/contacts', requireAuth, async (req, res) => {
  const contacts = await Contact.find({ user: req.session.userId }).sort({ createdAt: 1 });
  res.json({ contacts });
});

app.post('/api/contacts', requireAuth, async (req, res) => {
  const { name, phone, email } = req.body;
  if (!name || (!phone && !email)) {
    return res.status(400).json({ error: 'Name and either phone or email required' });
  }
  const contact = await Contact.create({ user: req.session.userId, name, phone, email });
  res.status(201).json({ contact });
});

app.delete('/api/contacts/:id', requireAuth, async (req, res) => {
  await Contact.deleteOne({ _id: req.params.id, user: req.session.userId });
  res.json({ ok: true });
});

/* ---------- Alerts ---------- */
const makePublicId = () =>
  'A' + Date.now().toString(36).toUpperCase().slice(-5) + Math.random().toString(36).slice(2, 4).toUpperCase();

app.post('/api/alerts', requireAuth, async (req, res) => {
  const t0 = Date.now();
  const user = await User.findById(req.session.userId);
  const contacts = await Contact.find({ user: user._id });

  const alert = new Alert({
    user: user._id,
    publicId: makePublicId(),
    status: 'sent',
    log: [{ message: 'Alert created' }]
  });

  if (!contacts.length) alert.log.push({ message: 'No contacts configured' });

  await Promise.all(
    contacts.map(async (c) => {
      const body = `SOS from ${user.name}. Live location: ${process.env.CLIENT_ORIGIN}/track/${alert.publicId}`;
      const tasks = [];
      if (c.phone) tasks.push(sendSms({ to: c.phone, body }));
      if (c.email) tasks.push(sendEmail({ to: c.email, subject: `SOS from ${user.name}`, text: body }));
      const results = await Promise.all(tasks);
      const ok = results.some((r) => r.ok);
      const channels = [c.phone && 'SMS', c.email && 'email'].filter(Boolean).join(' & ');
      alert.log.push({
        message: `${ok ? 'Notified' : 'Failed to notify'} ${c.name} via ${channels}`
      });
    })
  );

  alert.deliveryMs = Date.now() - t0;
  await alert.save();
  res.status(201).json({ alert });
});

app.get('/api/alerts', requireAuth, async (req, res) => {
  const alerts = await Alert.find({ user: req.session.userId }).sort({ createdAt: -1 }).limit(100);
  res.json({ alerts });
});

app.patch('/api/alerts/:id/location', requireAuth, async (req, res) => {
  const { lat, lng, accuracy, demo } = req.body;
  const alert = await Alert.findOne({
    publicId: req.params.id,
    user: req.session.userId,
    status: { $ne: 'resolved' }
  });
  if (!alert) return res.status(404).json({ error: 'Alert not found or resolved' });

  if (!alert.location) alert.log.push({ message: `First location shared${demo ? ' (demo)' : ''}` });
  alert.location = { lat, lng, accuracy, demo, updatedAt: new Date() };
  await alert.save();
  res.json({ alert });
});

app.patch('/api/alerts/:id/ack', requireAuth, async (req, res) => {
  const alert = await Alert.findOne({ publicId: req.params.id, user: req.session.userId });
  if (!alert || alert.status !== 'sent') return res.status(400).json({ error: 'Cannot acknowledge' });
  alert.status = 'acknowledged';
  alert.acknowledgedAt = new Date();
  alert.log.push({ message: 'Acknowledged (simulated)' });
  await alert.save();
  res.json({ alert });
});

app.patch('/api/alerts/:id/resolve', requireAuth, async (req, res) => {
  const alert = await Alert.findOne({ publicId: req.params.id, user: req.session.userId });
  if (!alert || alert.status === 'resolved') return res.status(400).json({ error: 'Already resolved' });
  alert.status = 'resolved';
  alert.resolvedAt = new Date();
  alert.log.push({ message: 'Marked resolved; location sharing stopped' });
  await alert.save();
  res.json({ alert });
});

app.delete('/api/alerts', requireAuth, async (req, res) => {
  await Alert.deleteMany({ user: req.session.userId });
  res.json({ ok: true });
});

/* ---------- Health ---------- */
app.get('/health', (_req, res) => res.json({ ok: true }));

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`🚀 Server on http://localhost:${PORT}`));