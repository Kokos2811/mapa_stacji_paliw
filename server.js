import express from 'express';

const app = express();
const PORT = 3000;

app.get('/', (req, res) => {
  res.send('Hello, stacje paliw!');
});

app.listen(PORT, () => {
  console.log(`Serwer działa na porcie ${PORT}`);
});