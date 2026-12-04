import express from 'express';
import db from './db.js';

const app = express();
const PORT = 3000;

app.use(express.static('public'));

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

app.listen(PORT, (error) => {
  if (error) {
    throw error;
  }
  console.log(`Serwer działa na porcie ${PORT}`);
});