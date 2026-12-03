import express from 'express';

const app = express();
const PORT = 3000;

app.use(express.static('public'));

app.get('/api/stations', (req, res) => {
  res.json([{
    name: 'Orlen',
    lat: 54.3086877,
    lon: 18.5611371,
  },
  {
    name: 'BP Port',
    lat: 54.3429363,
    lon: 18.6938555,
  }]);
});

app.listen(PORT, () => {
  console.log(`Serwer działa na porcie ${PORT}`);
});