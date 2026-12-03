import express from 'express';
import db from './db.js';

const app = express();
const PORT = 3000;

app.use(express.static('public'));

app.get('/api/stations', (req, res) => {
  const stations = db.prepare( 'SELECT name, lat, lon FROM stations;' ).all();
  res.json(stations);
});

app.listen(PORT, () => {
  console.log(`Serwer działa na porcie ${PORT}`);
});