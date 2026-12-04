function formatFuel(value) {
    if (value === 1) {
        return 'dostępne';
    }
    if (value === 0) {
        return 'niedostępne';
    }
    return 'brak informacji';
}

function createPopup(station) {
    return `
        <b>${station.name}</b><br>
        Sieć: ${station.brand}<br>
        Adres: ${station.address || 'Brak adresu'}<br>
        Godziny: ${station.opening_hours || 'Brak informacji'}<br>
        <br>
        PB95: ${formatFuel(station.fuel_pb95)}<br>
        PB98: ${formatFuel(station.fuel_pb98)}<br>
        ON: ${formatFuel(station.fuel_on)}<br>
        LPG: ${formatFuel(station.fuel_lpg)}
    `;
}

const map = L.map("map").setView([52, 19], 6);

L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors',
    referrerPolicy: 'strict-origin-when-cross-origin',
}).addTo(map);

const response = await fetch('/api/stations');
const stations = await response.json();

const cluster = L.markerClusterGroup();

for (const station of stations) {
    L.marker([station.lat, station.lon]).addTo(cluster).bindPopup(createPopup(station));
}

cluster.addTo(map);