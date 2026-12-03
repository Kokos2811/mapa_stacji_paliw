const map = L.map("map").setView([52, 19], 6);

L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors',
    referrerPolicy: 'strict-origin-when-cross-origin',
}).addTo(map);

const response = await fetch('/api/stations');
const stations = await response.json();

for (const station of stations) {
    L.marker([station.lat, station.lon]).addTo(map).bindPopup(station.name);
}