require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Low } = require('lowdb');
const { JSONFile } = require('lowdb/node');
const { nanoid } = require('nanoid');
const path = require('path');
const { resolveJwtSecret, corsOrigins, validateCredentials, validatePostFields, rateLimit } = require('./lib/security');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = resolveJwtSecret(); // fail closed: no known/short default

const origins = corsOrigins();
if (origins.length) app.use(cors({ origin: origins }));
app.use(express.json({ limit: '100kb' }));
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20 });
app.use(express.static(path.join(__dirname, 'public')));

const adapter = new JSONFile(path.join(__dirname, 'db.json'));
const db = new Low(adapter, { users: [], posts: [] });

async function initDB() {
  await db.read();
  db.data ||= { users: [], posts: [] };
  await db.write();
}

const DUMMY_HASH = bcrypt.hashSync('pulsepilot-dummy-password', 10);

function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  try {
    req.user = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
}

app.post('/api/auth/signup', authLimiter, async (req, res) => {
  const invalid = validateCredentials(req.body, { signup: true });
  if (invalid) return res.status(400).json({ error: invalid });
  const { name, password } = req.body;
  const email = req.body.email.trim();

  await db.read();
  const existing = db.data.users.find(u => u.email.toLowerCase() === email.toLowerCase());
  if (existing) return res.status(409).json({ error: 'Email already exists' });

  const passwordHash = await bcrypt.hash(password, 10);
  const user = { id: nanoid(), name, email, passwordHash, createdAt: new Date().toISOString() };
  db.data.users.push(user);
  await db.write();

  const token = jwt.sign({ id: user.id, email: user.email, name: user.name }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email } });
});

app.post('/api/auth/login', authLimiter, async (req, res) => {
  const invalid = validateCredentials(req.body);
  if (invalid) return res.status(400).json({ error: invalid });
  const { password } = req.body;
  const email = req.body.email.trim();

  await db.read();
  const user = db.data.users.find(u => u.email.toLowerCase() === email.toLowerCase());
  const ok = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !ok) return res.status(401).json({ error: 'Invalid credentials' });

  const token = jwt.sign({ id: user.id, email: user.email, name: user.name }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email } });
});

app.get('/api/posts', auth, async (req, res) => {
  await db.read();
  const posts = db.data.posts.filter(p => p.userId === req.user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json(posts);
});

app.post('/api/posts', auth, async (req, res) => {
  const invalid = validatePostFields(req.body);
  if (invalid) return res.status(400).json({ error: invalid });
  const { title, platform, scheduleDate, status } = req.body;

  await db.read();
  const post = {
    id: nanoid(),
    userId: req.user.id,
    title,
    platform,
    scheduleDate: scheduleDate || null,
    status: status || 'Draft',
    createdAt: new Date().toISOString()
  };
  db.data.posts.push(post);
  await db.write();
  res.status(201).json(post);
});

app.patch('/api/posts/:id', auth, async (req, res) => {
  const invalid = validatePostFields(req.body, { partial: true });
  if (invalid) return res.status(400).json({ error: invalid });
  await db.read();
  const post = db.data.posts.find(p => p.id === req.params.id && p.userId === req.user.id);
  if (!post) return res.status(404).json({ error: 'Post not found' });

  const allowed = ['title', 'platform', 'scheduleDate', 'status'];
  for (const key of allowed) {
    if (req.body[key] !== undefined) post[key] = req.body[key];
  }
  await db.write();
  res.json(post);
});

app.delete('/api/posts/:id', auth, async (req, res) => {
  await db.read();
  const before = db.data.posts.length;
  db.data.posts = db.data.posts.filter(p => !(p.id === req.params.id && p.userId === req.user.id));
  if (db.data.posts.length === before) return res.status(404).json({ error: 'Post not found' });
  await db.write();
  res.status(204).send();
});

app.get('/api/analytics', auth, async (req, res) => {
  await db.read();
  const posts = db.data.posts.filter(p => p.userId === req.user.id);
  const summary = {
    total: posts.length,
    draft: posts.filter(p => p.status === 'Draft').length,
    scheduled: posts.filter(p => p.status === 'Scheduled').length,
    published: posts.filter(p => p.status === 'Published').length
  };
  res.json(summary);
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

initDB().then(() => {
  app.listen(PORT, () => {
    console.log(`PulsePilot running on http://localhost:${PORT}`);
  });
});
