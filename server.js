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

app.listen(PORT, () => {
  console.log(`Serwer działa na porcie ${PORT}`);
});