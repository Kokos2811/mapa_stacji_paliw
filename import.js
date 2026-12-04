import db from './db.js';

const brands = {
  'Orlen': 'Orlen',
  'BP': 'BP',
  'Moya': 'Moya',
  'Shell': 'Shell',
  'Circle K': 'Circle K',
  'MOL': 'MOL',
  'Avia': 'Avia',
  'Amic': 'Amic',
  'Amic Energy': 'Amic',
};

function getCoords(element) {
  if (element.center) {
    return element.center;
  } else {
    return { lat: element.lat, lon: element.lon };
  }
}

function getName(tags) {
  return tags.name || tags.brand || "Stacja paliw";
}

function getBrand(tags) {
  return brands[tags.brand] || 'Inne';
}

function getAddress(tags) {
  const street = tags['addr:street'] || tags['addr:place'];
  const number = tags['addr:housenumber'];
  const city = tags['addr:city'];

  const line = [street, number].filter(Boolean).join(' ');
  return [line, city].filter(Boolean).join(', ') || null;
}

function getOpeningHours(tags) {
  if (tags.opening_hours === '24/7') {
    return "Całodobowo";
  }
  return tags.opening_hours || null;
}

function getFuelStatus(value) {
  if (value === 'yes' || value === 'only') {
    return 1;
  }
  if (value === 'no') {
    return 0;
  }
  return null;
}

function isPrivate(tags) {
  return ['private', 'no', 'military'].includes(tags.access);
}

function hasOurFuel(tags) {
  return getFuelStatus(tags['fuel:octane_95']) === 1
      || getFuelStatus(tags['fuel:octane_98']) === 1
      || getFuelStatus(tags['fuel:diesel']) === 1
      || getFuelStatus(tags['fuel:lpg']) === 1;
}

function hasAnyFuel(tags) {
  for (const key of Object.keys(tags)) {
    if (key.startsWith('fuel:') && tags[key] === 'yes') {
      return true;
    }
  }
  return false;
}

function shouldSkip(tags) {
  return isPrivate(tags) || (hasAnyFuel(tags) && !hasOurFuel(tags));
}

const query = `
    [out:json][timeout:180];
    area["ISO3166-1"="PL"]->.pl;
    nwr["amenity"="fuel"](area.pl);
    out center tags;
`;

const response = await fetch( 'https://overpass-api.de/api/interpreter', {
  method: 'POST',
  body: new URLSearchParams({ data: query }),
  headers: {'User-Agent': 'MapaStacjiPaliw/0.1 (projekt studencki; github.com/Kokos2811)'},
});

console.log("Status: " + response.status);

const json = await response.json();

const insert = db.prepare(`
  INSERT INTO stations (
    osm_type, osm_id, name, lat, lon, brand, address, opening_hours, fuel_pb95, fuel_pb98, fuel_on, fuel_lpg
  )
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(osm_type, osm_id) DO UPDATE SET
    name = excluded.name,
    lat = excluded.lat,
    lon = excluded.lon,
    brand = excluded.brand,
    address = excluded.address,
    opening_hours = excluded.opening_hours,
    fuel_pb95 = excluded.fuel_pb95,
    fuel_pb98 = excluded.fuel_pb98,
    fuel_on = excluded.fuel_on,
    fuel_lpg = excluded.fuel_lpg
`);

let saved = 0;

db.exec('BEGIN');

for (const element of json.elements) {
  const tags = element.tags;

  if (shouldSkip(tags)) {
    continue;
  }

  const coords = getCoords(element);

  insert.run(
    element.type,
    element.id,
    getName(tags),
    coords.lat,
    coords.lon,
    getBrand(tags),
    getAddress(tags),
    getOpeningHours(tags),
    getFuelStatus(tags['fuel:octane_95']),
    getFuelStatus(tags['fuel:octane_98']),
    getFuelStatus(tags['fuel:diesel']),
    getFuelStatus(tags['fuel:lpg']),
  );

  saved++;
}

db.exec('COMMIT');

console.log(`Zapisano ${saved} stacji`);