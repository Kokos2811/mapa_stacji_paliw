const BRAND_STYLES = {
    'Orlen': { color: '#e30613', label: 'O' },
    'BP': { color: '#009b3a', label: 'BP' },
    'Shell': { color: '#f7c600', label: 'S' },
    'Circle K': { color: '#f47b20', label: 'CK' },
    'MOL': { color: '#1d4f91', label: 'M' },
    'Moya': { color: '#7b2d8e', label: 'Mo' },
    'Avia': { color: '#00a3e0', label: 'A' },
    'Amic': { color: '#00857c', label: 'Am' },
    'Inne': { color: '#808080', label: '?' },
};

function createIcon(brand) {
    const style = BRAND_STYLES[brand] || BRAND_STYLES['Inne'];
    return L.divIcon({
        className: 'station-icon',
        html: `<div style="background: ${style.color}">${style.label}</div>`,
        iconSize: [26, 26],
    });
}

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

function formatPlaceholder(prices, fuelType) {
    if (!prices) {
        return '';
    }
    const entry = prices.find(p => p.fuel_type === fuelType);
    if (!entry) {
        return '';
    }
    return entry.price.toFixed(2);
}

function createPopup(station, prices) {
    const style = BRAND_STYLES[station.brand] || BRAND_STYLES['Inne'];
    return `
        <div class="popup-header">
            <strong class="popup-name">${station.name}</strong>
            <span class="brand-badge" style="background: ${style.color}">${station.brand}</span>
        </div>
        Adres: ${station.address || 'Brak adresu'}<br>
        Godziny: ${station.opening_hours || 'Brak informacji'}<br>
        <br>
        PB95: ${formatFuel(station.fuel_pb95)}, ${formatPrice(prices, 'pb95')}<br>
        PB98: ${formatFuel(station.fuel_pb98)}, ${formatPrice(prices, 'pb98')}<br>
        ON: ${formatFuel(station.fuel_on)}, ${formatPrice(prices, 'on')}<br>
        LPG: ${formatFuel(station.fuel_lpg)}, ${formatPrice(prices, 'lpg')}
        <div class="popup-actions">
            <button type="button" class="price-toggle">Zmień cenę</button>
            <button type="button" class="report-toggle">Zgłoś błąd</button>
        </div>
        <form class="price-form" hidden>
            <label>PB95 <input type="number" name="pb95" step="0.01" min="2" max="15" placeholder="${formatPlaceholder(prices, 'pb95')}"></label>
            <label>PB98 <input type="number" name="pb98" step="0.01" min="2" max="15" placeholder="${formatPlaceholder(prices, 'pb98')}"></label>
            <label>ON <input type="number" name="on" step="0.01" min="2" max="15" placeholder="${formatPlaceholder(prices, 'on')}"></label>
            <label>LPG <input type="number" name="lpg" step="0.01" min="2" max="15" placeholder="${formatPlaceholder(prices, 'lpg')}"></label>
            <div class="form-buttons">
                <button type="submit">Zapisz</button>
                <button type="button" class="back-btn">Wróć</button>
            </div>
            <p class="price-error"></p>
        </form>
        <form class="report-form" hidden>
            <select name="category">
                <optgroup label="Błędna cena">
                    <option value="price:pb95">PB95</option>
                    <option value="price:pb98">PB98</option>
                    <option value="price:on">ON</option>
                    <option value="price:lpg">LPG</option>
                </optgroup>
                <optgroup label="Błędne dane stacji">
                    <option value="station:hours">Godziny otwarcia</option>
                    <option value="station:fuels">Dostępne paliwa</option>
                    <option value="station:brand">Sieć</option>
                    <option value="station:not_exists">Stacja nie istnieje</option>
                    <option value="station:other">Inne</option>
                </optgroup>
            </select>
            <textarea name="comment" maxlength="500" placeholder="Komentarz (opcjonalnie)"></textarea>
            <div class="form-buttons">
                <button type="submit">Wyślij zgłoszenie</button>
                <button type="button" class="back-btn">Wróć</button>
            </div>
            <p class="report-message"></p>
        </form>
    `;
}

async function refreshPopup(marker, station) {
    const response = await fetch(`/api/stations/${station.id}/prices`);
    const prices = await response.json();
    marker.setPopupContent(createPopup(station, prices));

    const popupEl = marker.getPopup().getElement();
    const toggleBtn = popupEl.querySelector('.price-toggle');
    const form = popupEl.querySelector('.price-form');
    const errorEl = popupEl.querySelector('.price-error');

    const actions = popupEl.querySelector('.popup-actions');

    toggleBtn.addEventListener('click', () => {
        actions.hidden = true;
        form.hidden = false;
    });

    form.querySelector('.back-btn').addEventListener('click', () => {
        form.hidden = true;
        actions.hidden = false;
    });

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const errors = [];
        let sent = 0;

        for (const fuel of ['pb95', 'pb98', 'on', 'lpg']) {
            const value = form.elements[fuel].value;
            if (!value) {
                continue;
            }
            sent++;

            const res = await fetch(`/api/stations/${station.id}/prices`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ fuel_type: fuel, price: value }),
            });

            if (!res.ok) {
                const data = await res.json();
                errors.push(`${fuel.toUpperCase()}: ${data.error}`);
            }
        }

        if (sent === 0) {
            errorEl.textContent = 'Wpisz przynajmniej jedną cenę';
            return;
        }
        if (errors.length > 0) {
            errorEl.textContent = errors.join(' | ');
            return;
        }
        refreshPopup(marker, station);
    });

    const reportToggle = popupEl.querySelector('.report-toggle');
    const reportForm = popupEl.querySelector('.report-form');
    const reportMessage = popupEl.querySelector('.report-message');

    reportToggle.addEventListener('click', () => {
        actions.hidden = true;
        reportForm.hidden = false;
    });

    reportForm.querySelector('.back-btn').addEventListener('click', () => {
        reportForm.hidden = true;
        actions.hidden = false;
    });

    reportForm.addEventListener('submit', async (event) => {
        event.preventDefault();

        const [type, category] = reportForm.elements.category.value.split(':');
        const comment = reportForm.elements.comment.value;

        const res = await fetch(`/api/stations/${station.id}/reports`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: type, category: category, comment: comment }),
        });
        const data = await res.json();

        if (res.ok) {
            reportForm.reset();
            reportMessage.textContent = 'Dziękujemy za zgłoszenie!';
        } else {
            reportMessage.textContent = data.error;
        }
    });
}

const map = L.map("map", {
    zoomSnap: 0,
    wheelPxPerZoomLevel: 30,
    wheelDebounceTime: 20,
});

map.fitBounds([[49.0, 14.1], [54.9, 24.2]])

L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors',
    referrerPolicy: 'strict-origin-when-cross-origin',
}).addTo(map);

const response = await fetch('/api/stations');
const stations = await response.json();

const cluster = L.markerClusterGroup();

const entries = [];

for (const station of stations) {
    const marker = L.marker([station.lat, station.lon], { icon: createIcon(station.brand) })
        .bindPopup(createPopup(station));

    marker.on('popupopen', () => refreshPopup(marker, station));
    entries.push({ station: station, marker: marker });
}

const brandFilters = document.getElementById('brand-filters');

for (const brand of Object.keys(BRAND_STYLES)) {
    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = brand;
    checkbox.checked = true;
    label.appendChild(checkbox);
    label.append(` ${brand} `);
    brandFilters.appendChild(label);
}

function applyFilters() {
    const fuels = [...document.querySelectorAll('#fuel-filters input:checked')].map(cb => cb.value);
    const mode = document.querySelector('input[name="fuel-mode"]:checked').value;
    const includeUnknown = document.getElementById('include-unknown').checked;
    const brands = [...document.querySelectorAll('#brand-filters input:checked')].map(cb => cb.value);

    cluster.clearLayers();
    const visible = [];

    for (const entry of entries) {
        const s = entry.station;

        if (!brands.includes(s.brand)) {
            continue;
        }

        if (fuels.length > 0) {
            const matches = (fuel) => s[fuel] === 1 || (s[fuel] === null && includeUnknown);
            const ok = mode === 'and' ? fuels.every(matches) : fuels.some(matches);
            if (!ok) {
                continue;
            }
        }

        visible.push(entry.marker);
    }

    cluster.addLayers(visible);
}

document.getElementById('filters').addEventListener('change', applyFilters);

applyFilters();

cluster.addTo(map);

const legend = L.control({ position: 'bottomright' });

legend.onAdd = () => {
    const div = document.createElement('div');
    div.className = 'legend';

    let html = '<b>Sieci</b><br>';
    for (const [brand, style] of Object.entries(BRAND_STYLES)) {
        html += `<span class="legend-dot" style="background: ${style.color}"></span> ${brand}<br>`;
    }

    div.innerHTML = html;
    return div;
};

legend.addTo(map);

const searchForm = document.getElementById('search-form');
const searchInput = document.getElementById('search-input');
const searchError = document.getElementById('search-error');
const searchResults = document.getElementById('search-results');

searchForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    searchError.textContent = '';
    searchResults.innerHTML = '';

    const q = encodeURIComponent(searchInput.value);
    const viewbox = map.getBounds().toBBoxString();
    const res = await fetch(`/api/search?q=${q}&viewbox=${viewbox}`);
    const results = await res.json();

    if (!res.ok) {
        searchError.textContent = results.error;
        return;
    }
    if (results.length === 0) {
        searchError.textContent = 'Nic nie znaleziono';
        return;
    }

    for (const result of results) {
        const li = document.createElement('li');
        li.textContent = result.name;
        li.addEventListener('click', () => {
            map.setView([result.lat, result.lon], 14);
            searchResults.innerHTML = '';
        });
        searchResults.appendChild(li);
    }
});