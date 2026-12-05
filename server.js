import express from 'express';
import db from './db.js';
import bcrypt from 'bcryptjs';
import session from 'express-session';

const app = express();
const PORT = 3000;

app.use(express.static('public'));
app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax' },
}));

app.get('/api/stations', (req, res) => {
  const stations = db.prepare( `
    SELECT 
      id, name, lat, lon, brand, address, opening_hours, 
      fuel_pb95, fuel_pb98, fuel_on, fuel_lpg 
    FROM stations;
    ` ).all();
  res.json(stations);
});

app.get('/api/stations/:id/prices', (req, res) => {
  const prices = db.prepare(`
    SELECT fuel_type, price, updated_at
    FROM prices
    WHERE station_id = ?
  `).all(req.params.id);

  res.json(prices);
});

app.post('/api/register', (req, res) => {
  const email = req.body.email?.trim().toLowerCase();
  const password = req.body.password;

  if (!email || !password || password.length < 8) {
    return res.status(400).json({ error: 'Podaj e-mail i hasło (min. 8 znaków)' });
  }

  const hash = bcrypt.hashSync(password, 10);

  try {
    db.prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)').run(email, hash);
  } catch (error) {
    return res.status(409).json({ error: 'Konto z tym e-mailem już istnieje' });
  }

  res.status(201).json({ ok: true });
});

app.post('/api/login', (req, res) => {
  const email = req.body.email?.trim().toLowerCase();
  const password = req.body.password;

  const user = db.prepare('SELECT id, email, password_hash, role FROM users WHERE email = ?').get(email);

  if (!password || !user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Nieprawidłowy e-mail lub hasło' });
  }

  req.session.userId = user.id;
  req.session.role = user.role;

  res.json({ email: user.email, role: user.role });
});

app.get('/api/me', (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Niezalogowany' });
  }
  const user = db.prepare('SELECT email, role FROM users WHERE id = ?').get(req.session.userId);
  res.json(user);
});

app.post('/api/logout', (req, res) => {
  req.session.destroy(() => {
    res.json({ ok: true });
  });
});

app.listen(PORT, (error) => {
  if (error) {
    throw error;
  }
  console.log(`Serwer działa na porcie ${PORT}`);
});