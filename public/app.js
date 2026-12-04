function formatFuel(value) {
    if (value === 1) {
        return 'dostępne';
    }
    if (value === 0) {
        return 'niedostępne';
    }
    return 'brak informacji';
}

function formatPrice(prices, fuelType) {
    if (!prices) {
        return 'ładowanie...';
    }
    const entry = prices.find(p => p.fuel_type === fuelType);
    if (!entry) {
        return 'Brak danych';
    }
    return `${entry.price.toFixed(2)} zł (${formatDate(entry.updated_at)})`;
}

function formatDate(text) {
    const date = new Date(text.replace(' ', 'T') + 'Z');
    return date.toLocaleString('pl-PL', {
        dateStyle: 'short',
        timeStyle: 'short',
    });
}

function createPopup(station, prices) {
    return `
        <b>${station.name}</b><br>
        Sieć: ${station.brand}<br>
        Adres: ${station.address || 'Brak adresu'}<br>
        Godziny: ${station.opening_hours || 'Brak informacji'}<br>
        <br>
        PB95: ${formatFuel(station.fuel_pb95)}, ${formatPrice(prices, 'pb95')}<br>
        PB98: ${formatFuel(station.fuel_pb98)}, ${formatPrice(prices, 'pb98')}<br>
        ON: ${formatFuel(station.fuel_on)}, ${formatPrice(prices, 'on')}<br>
        LPG: ${formatFuel(station.fuel_lpg)}, ${formatPrice(prices, 'lpg')}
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
    const marker = L.marker([station.lat, station.lon])
        .addTo(cluster)
        .bindPopup(createPopup(station));

    marker.on('popupopen', async () => {
        const response = await fetch(`/api/stations/${station.id}/prices`);
        const prices = await response.json();
        marker.setPopupContent(createPopup(station, prices));
    });
}

cluster.addTo(map);