import { Router } from 'express';
import { User } from './models.js';

export const requireAuth = (req, res, next) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Unauthorized' });
  next();
};

const router = Router();

router.post('/register', async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) return res.status(400).json({ error: 'All fields required' });
  if (password.length < 6) return res.status(400).json({ error: 'Password too short' });
  if (await User.findOne({ email })) return res.status(409).json({ error: 'Email already registered' });

  const user = new User({ name, email });
  await user.setPassword(password);
  await user.save();

  req.session.userId = user._id.toString();
  res.json({ user: { id: user._id, name: user.name, email: user.email, discreet: user.discreet } });
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email });
  if (!user || !(await user.verifyPassword(password))) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  req.session.userId = user._id.toString();
  res.json({ user: { id: user._id, name: user.name, email: user.email, discreet: user.discreet } });
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

router.get('/me', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not logged in' });
  const user = await User.findById(req.session.userId).select('-passwordHash');
  res.json({ user });
});

export default router;