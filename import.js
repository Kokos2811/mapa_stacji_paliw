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

console.log(response.status);

const json = await response.json();

console.log(json.elements.length);

console.log(getBrand(json.elements[0].tags));