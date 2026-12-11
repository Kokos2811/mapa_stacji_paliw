import express from 'express';
import db from './db.js';
import bcrypt from 'bcryptjs';
import session from 'express-session';

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000;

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

app.post('/api/stations/:id/prices', requireLogin, (req, res) => {
    const stationId = Number(req.params.id);
    const fuelType = req.body.fuel_type;
    const price = Math.round(Number(req.body.price) * 100) / 100;

    if (!['pb95', 'pb98', 'on', 'lpg'].includes(fuelType)) {
        return res.status(400).json({ error: 'Nieznany rodzaj paliwa' });
    }

    if (!Number.isFinite(price) || price < 2 || price > 15) {
        return res.status(400).json({ error: 'Cena musi być liczbą od 2 do 15 zł' });
    }

    const station = db.prepare('SELECT id FROM stations WHERE id = ?').get(stationId);
    if (!station) {
        return res.status(404).json({ error: 'Nie ma takiej stacji' });
    }

    const userId = req.session.userId;

    const recent = db.prepare(`
        SELECT 1 FROM price_history
        WHERE user_id = ? AND station_id = ? AND fuel_type = ?
          AND changed_at > datetime('now', '-10 minutes')
    `).get(userId, stationId, fuelType);

    if (recent) {
        return res.status(429).json({ error: 'Tę cenę możesz zmienić ponownie za kilka minut' });
    }

      try {
        setPrice(stationId, fuelType, price, userId);
    } catch (error) {
        return res.status(500).json({ error: 'Nie udało się zapisać ceny' });
    }

    res.json({ ok: true });
});

app.post('/api/admin/stations/:id/prices', requireAdmin, (req, res) => {
    const stationId = Number(req.params.id);
    const fuelType = req.body.fuel_type;
    const price = Math.round(Number(req.body.price) * 100) / 100;

    if (!['pb95', 'pb98', 'on', 'lpg'].includes(fuelType)) {
        return res.status(400).json({ error: 'Nieznany rodzaj paliwa' });
    }

    if (!Number.isFinite(price) || price < 2 || price > 15) {
        return res.status(400).json({ error: 'Cena musi być liczbą od 2 do 15 zł' });
    }

    const station = db.prepare('SELECT id FROM stations WHERE id = ?').get(stationId);
    if (!station) {
        return res.status(404).json({ error: 'Nie ma takiej stacji' });
    }

    const userId = req.session.userId;

      try {
        setPrice(stationId, fuelType, price, userId);
    } catch (error) {
        return res.status(500).json({ error: 'Nie udało się zapisać ceny' });
    }

    res.json({ ok: true });
});

app.get('/api/search', async (req, res) => {
    const q = req.query.q?.trim();
    if (!q) {
        return res.status(400).json({ error: 'Wpisz, czego szukasz' });
    }

    const params = new URLSearchParams({
        q: q,
        format: 'jsonv2',
        countrycodes: 'pl',
        limit: 40,
    });

    if (req.query.viewbox) {
        params.set('viewbox', req.query.viewbox);
    }

    const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
        headers: { 'User-Agent': 'MapaStacjiPaliw/0.1 (projekt studencki; github.com/Kokos2811)' },
    });

    if (!response.ok) {
        return res.status(502).json({ error: 'Wyszukiwarka jest chwilowo niedostępna' });
    }

    const results = await response.json();
    res.json(results.map(r => ({ name: r.display_name, lat: Number(r.lat), lon: Number(r.lon) })));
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

const REPORT_CATEGORIES = {
    price: ['pb95', 'pb98', 'on', 'lpg'],
    station: ['hours', 'fuels', 'brand', 'not_exists', 'other'],
};

function setPrice(stationId, fuelType, newPrice, userId) {
    const old = db.prepare('SELECT price FROM prices WHERE station_id = ? AND fuel_type = ?')
        .get(stationId, fuelType);

    db.exec('BEGIN');
    try {
        if (newPrice === null) {
            db.prepare('DELETE FROM prices WHERE station_id = ? AND fuel_type = ?')
                .run(stationId, fuelType);
        } else {
            db.prepare(`
                INSERT INTO prices (station_id, fuel_type, price, updated_at, user_id)
                VALUES (?, ?, ?, datetime('now'), ?)
                ON CONFLICT(station_id, fuel_type) DO UPDATE SET
                    price = excluded.price,
                    updated_at = excluded.updated_at,
                    user_id = excluded.user_id
            `).run(stationId, fuelType, newPrice, userId);
        }

        db.prepare(`
            INSERT INTO price_history (station_id, fuel_type, old_price, new_price, user_id)
            VALUES (?, ?, ?, ?, ?)
        `).run(stationId, fuelType, old ? old.price : null, newPrice, userId);

        db.exec('COMMIT');
    } catch (error) {
        db.exec('ROLLBACK');
        throw error;
    }
}

app.post('/api/stations/:id/reports', (req, res) => {
    const stationId = Number(req.params.id);
    const type = req.body.type;
    const category = req.body.category;
    const comment = req.body.comment?.trim() || null;

    if (!REPORT_CATEGORIES[type]?.includes(category)) {
        return res.status(400).json({ error: 'Nieprawidłowy rodzaj zgłoszenia' });
    }
    if (comment && comment.length > 500) {
        return res.status(400).json({ error: 'Komentarz może mieć maks. 500 znaków' });
    }

    const station = db.prepare('SELECT id FROM stations WHERE id = ?').get(stationId);
    if (!station) {
        return res.status(404).json({ error: 'Nie ma takiej stacji' });
    }

    const recent = db.prepare(`
        SELECT COUNT(*) AS count FROM reports
        WHERE ip = ? AND created_at > datetime('now', '-1 hour')
    `).get(req.ip);
    if (recent.count >= 5) {
        return res.status(429).json({ error: 'Za dużo zgłoszeń, spróbuj później' });
    }

    db.prepare(`
        INSERT INTO reports (station_id, type, category, comment, user_id, ip)
        VALUES (?, ?, ?, ?, ?, ?)
    `).run(stationId, type, category, comment, req.session.userId || null, req.ip);

    res.status(201).json({ ok: true });
});

const BRANDS = ['Orlen', 'BP', 'Shell', 'Circle K', 'MOL', 'Moya', 'Avia', 'Amic', 'Inne'];

app.post('/api/reports/missing', (req, res) => {
    const lat = Number(req.body.lat);
    const lon = Number(req.body.lon);
    const brand = req.body.brand;
    const comment = req.body.comment?.trim() || null;
    const name = brand === 'Inne' ? (req.body.name?.trim() || null) : null;

    if (!(lat >= 49.0 && lat <= 54.9 && lon >= 14.1 && lon <= 24.2)) {
        return res.status(400).json({ error: 'Zaznacz miejsce w Polsce' });
    }
    if (!BRANDS.includes(brand)) {
        return res.status(400).json({ error: 'Nieznana sieć' });
    }
    if (comment && comment.length > 500) {
        return res.status(400).json({ error: 'Komentarz może mieć maksymalnie 500 znaków' });
    }
    if (name && name.length > 100) {
        return res.status(400).json({ error: 'Nazwa może mieć maksymalnie 100 znaków' });
    }

    const recent = db.prepare(`
        SELECT COUNT(*) AS count FROM reports
        WHERE ip = ? AND created_at > datetime('now', '-1 hour')
    `).get(req.ip).count;
    if (recent >= 5) {
        return res.status(429).json({ error: 'Za dużo zgłoszeń. Spróbuj ponownie później' });
    }

    db.prepare(`
        INSERT INTO reports (lat, lon, name, type, category, comment, user_id, ip)
        VALUES (?, ?, ?, 'missing', ?, ?, ?, ?)
    `).run(lat, lon, name, brand, comment, req.session.userId ?? null, req.ip);

    res.status(201).json({ ok: true });
});

app.get('/api/admin/reports', requireAdmin, (req, res) => {
    const pageSize = 20;
    const page = Math.max(1, Number(req.query.page) || 1);
    const offset = (page - 1) * pageSize;

    const total = db.prepare('SELECT COUNT(*) AS count FROM reports').get().count;

    const items = db.prepare(`
        SELECT r.id, r.type, r.category, r.comment, r.status, r.created_at, r.lat, r.lon,
               s.id AS station_id, COALESCE(s.name, r.name, r.category) AS station_name, s.osm_type, s.osm_id,
               u.email AS user_email,
               p.price AS current_price,
               (SELECT h.old_price FROM price_history h
                 WHERE h.station_id = r.station_id AND h.fuel_type = r.category
                 ORDER BY h.id DESC LIMIT 1) AS last_old_price,
               (SELECT hu.email FROM price_history h
                 JOIN users hu ON hu.id = h.user_id
                 WHERE h.station_id = r.station_id AND h.fuel_type = r.category
                 ORDER BY h.id DESC LIMIT 1) AS last_changed_by,
               (SELECT h.changed_at FROM price_history h
                 WHERE h.station_id = r.station_id AND h.fuel_type = r.category
                 ORDER BY h.id DESC LIMIT 1) AS last_changed_at
        FROM reports r
        LEFT JOIN stations s ON s.id = r.station_id
        LEFT JOIN users u ON u.id = r.user_id
        LEFT JOIN prices p ON p.station_id = r.station_id AND p.fuel_type = r.category
        ORDER BY r.status = 'closed', r.created_at DESC
        LIMIT ? OFFSET ?
    `).all(pageSize, offset);

    res.json({ items: items, total: total, page: page, pageSize: pageSize });
});

app.post('/api/admin/reports/:id/close', requireAdmin, (req, res) => {
    db.prepare(`UPDATE reports SET status = 'closed' WHERE id = ?`).run(req.params.id);
    res.json({ ok: true });
});

app.post('/api/admin/stations/:id/prices/:fuel/revert', requireAdmin, (req, res) => {
    const stationId = Number(req.params.id);
    const fuelType = req.params.fuel;

    const last = db.prepare(`
        SELECT old_price FROM price_history
        WHERE station_id = ? AND fuel_type = ?
        ORDER BY id DESC LIMIT 1
    `).get(stationId, fuelType);

    if (!last) {
        return res.status(404).json({ error: 'Brak historii zmian tej ceny' });
    }

    try {
        setPrice(stationId, fuelType, last.old_price, req.session.userId);
    } catch (error) {
        return res.status(500).json({ error: 'Nie udało się cofnąć zmiany' });
    }

    res.json({ ok: true });
});

app.get('/api/admin/price-history', requireAdmin, (req, res) => {
    const pageSize = 50;
    const page = Math.max(1, Number(req.query.page) || 1);
    const offset = (page - 1) * pageSize;

    const total = db.prepare('SELECT COUNT(*) AS count FROM price_history').get().count;

    const items = db.prepare(`
        SELECT h.id, h.station_id, h.fuel_type, h.old_price, h.new_price, h.changed_at,
               s.name AS station_name,
               u.email AS user_email,
                h.id = (
                    SELECT MAX(id) FROM price_history
                    WHERE station_id = h.station_id AND fuel_type = h.fuel_type
                ) AS is_latest
        FROM price_history h
        JOIN stations s ON s.id = h.station_id
        LEFT JOIN users u ON u.id = h.user_id
        ORDER BY h.id DESC
        LIMIT ? OFFSET ?
    `).all(pageSize, offset);

    res.json({ items: items, total: total, page: page, pageSize: pageSize });
});

function requireLogin(req, res, next) {
    if (!req.session.userId) {
        return res.status(401).json({ error: 'Musisz być zalogowany' });
    }
    next();
}

function requireAdmin(req, res, next) {
    if (req.session.role !== 'admin') {
        return res.status(403).json({ error: 'Brak uprawnień' });
    }
    next();
}

app.listen(PORT, (error) => {
  if (error) {
    throw error;
  }
  console.log(`Serwer działa na porcie ${PORT}`);
});