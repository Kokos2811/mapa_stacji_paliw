import { formatDate, escapeHtml } from './utils.js';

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

const FUELS = [
  { code: 'pb95', label: 'PB95' },
  { code: 'pb98', label: 'PB98' },
  { code: 'on', label: 'ON' },
  { code: 'lpg', label: 'LPG' },
];

const DAYS = {
    Mo: 'Pn', Tu: 'Wt', We: 'Śr', Th: 'Cz', Fr: 'Pt', Sa: 'Sb', Su: 'Nd',
    PH: 'święta',
    off: 'nieczynne',
};

function createIcon(brand, selected = false) {
    const style = BRAND_STYLES[brand] || BRAND_STYLES['Inne'];
    return L.divIcon({
        className: selected ? 'station-icon selected' : 'station-icon',
        html: `<div style="background: ${style.color}">${style.label}</div>`,
        iconSize: [26, 26],
    });
}

function formatFuel(value) {
    if (value === 1) {
        return '<span class="fuel-yes">✓</span>';
    }
    if (value === 0) {
        return '<span class="fuel-no">✗</span>';
    }
    return '<span class="fuel-unknown">?</span>';
}

function formatPrice(prices, fuelType) {
    if (!prices) {
        return 'ładowanie...';
    }
    const entry = prices.find(p => p.fuel_type === fuelType);
    if (!entry) {
        return '<span class="price-missing">Brak danych</span>';
    }
    return `<strong>${entry.price.toFixed(2)} zł</strong><br><small class="price-date">${formatDate(entry.updated_at)}</small>`;
}

function formatHours(text) {
    if (!text) {
        return 'Brak informacji';
    }
    let result = escapeHtml(text);
    for (const [en, pl] of Object.entries(DAYS)) {
        result = result.replaceAll(en, pl);
    }
    return result.replaceAll('; ', '<br>');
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

    const rows = FUELS.map(fuel => `
        <tr>
            <th>${fuel.label}</th>
            <td class="fuel-status">${formatFuel(station['fuel_' + fuel.code])}</td>
            <td>${formatPrice(prices, fuel.code)}</td>
        </tr>
    `).join('');

    const inputs = FUELS.map(fuel => `
        <label>${fuel.label}:
            <input type="number" name="${fuel.code}" step="0.01" min="2" max="15"
                placeholder="${formatPlaceholder(prices, fuel.code)}">
        </label>
    `).join('');

    return `
        <div class="popup-header">
            <strong class="popup-name">${escapeHtml(station.name)}</strong>
            <span class="brand-badge" style="background: ${style.color}">${escapeHtml(station.brand)}</span>
        </div>
        <div class="popup-info">
            <span class="info-label">Adres:</span>
            <span>${escapeHtml(station.address || 'Brak adresu')}</span>
            <span class="info-label">Godziny:</span>
            <span>${formatHours(station.opening_hours)}</span>
        </div>
        <table class="fuel-table">
            <tr><th></th><th>Dostępność</th><th>Cena</th></tr>
            ${rows}
        </table>
        <div class="popup-actions">
            <button type="button" class="price-toggle">Zmień cenę</button>
            <button type="button" class="report-toggle">Zgłoś błąd</button>
        </div>
        <form class="price-form" hidden novalidate>
            ${inputs}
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

async function refreshPopup(marker, station, message = '') {
    const response = await fetch(`/api/stations/${station.id}/prices`);
    const prices = await response.json();
    marker.setPopupContent(createPopup(station, prices));

    const popupEl = marker.getPopup().getElement();
    const toggleBtn = popupEl.querySelector('.price-toggle');
    const form = popupEl.querySelector('.price-form');
    const errorEl = popupEl.querySelector('.price-error');

    const actions = popupEl.querySelector('.popup-actions');

    if (message) {
        actions.hidden = true;
        form.hidden = false;
        errorEl.textContent = message;
    }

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

        for (const fuel of FUELS) {
            const value = form.elements[fuel.code].value;
            if (!value) {
                continue;
            }
            sent++;

            const res = await fetch(`/api/stations/${station.id}/prices`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ fuel_type: fuel.code, price: value }),
            });

            if (!res.ok) {
                const data = await res.json();
                errors.push(`${fuel.label}: ${data.error}`);
            }
        }

        if (sent === 0) {
            errorEl.textContent = 'Wpisz przynajmniej jedną cenę';
            return;
        }
        refreshPopup(marker, station, errors.join(', '));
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
        reportMessage.classList.toggle('success', res.ok);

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

L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors',
    referrerPolicy: 'strict-origin-when-cross-origin',
}).addTo(map);

const response = await fetch('/api/stations');
const stations = await response.json();

const params = new URLSearchParams(window.location.search);
const stationId = Number(params.get('station'));
const startStation = stations.find(s => s.id === stationId);

if (startStation) {
    map.setView([startStation.lat, startStation.lon], 18);
} else {
    map.fitBounds([[49.0, 14.1], [54.9, 24.2]]);
}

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

if (startStation) {
    const entry = entries.find(e => e.station === startStation);
    cluster.zoomToShowLayer(entry.marker, () => entry.marker.openPopup());
}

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
const searchBtn = searchForm.querySelector('button');

searchForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    searchError.textContent = '';
    searchResults.innerHTML = '';

    searchBtn.disabled = true;
    searchBtn.textContent = 'Szukam...';

    const q = encodeURIComponent(searchInput.value);
    const viewbox = map.getBounds().toBBoxString();
    const res = await fetch(`/api/search?q=${q}&viewbox=${viewbox}`);
    const results = await res.json();

    searchBtn.disabled = false;
    searchBtn.textContent = 'Szukaj';

    if (!res.ok) {
        searchError.textContent = results.error;
        return;
    }
    if (results.length === 0) {
        searchError.textContent = 'Nic nie znaleziono';
        return;
    }

    const seen = new Set();

    for (const result of results) {
        if (seen.has(result.name)) {
            continue;
        }
        seen.add(result.name);
        const li = document.createElement('li');
        li.textContent = result.name;
        li.addEventListener('click', () => {
            map.flyTo([result.lat, result.lon], 14);
            searchResults.innerHTML = '';
        });
        searchResults.appendChild(li);
    }
});

const sidebar = document.getElementById('sidebar');
const sidebarToggle = document.getElementById('sidebar-toggle');

sidebarToggle.addEventListener('click', () => {
    const hidden = document.getElementById('layout').classList.toggle('sidebar-hidden');
    sidebarToggle.textContent = hidden ? '▶' : '◀';
});

sidebar.addEventListener('transitionend', () => map.invalidateSize());

const reportDialog = document.getElementById('map-report-dialog');
let miniMap = null;

document.getElementById('map-report-btn').addEventListener('click', () => {
    reportDialog.showModal();
    reportDialog.focus();

    if (!miniMap) {
        miniMap = L.map('mini-map', { zoomSnap: 0, wheelPxPerZoomLevel: 30 });
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '&copy; OpenStreetMap contributors',
            referrerPolicy: 'strict-origin-when-cross-origin',
        }).addTo(miniMap);

        miniMap.on('click', (event) => {
            if (getReportMode() !== 'missing') {
                return;
            }
            setMissingPoint(event.latlng);
        });

        const miniCluster = L.markerClusterGroup();
        const miniMarkers = [];
        for (const station of stations) {
            const marker = L.marker([station.lat, station.lon], { icon: createIcon(station.brand) });
            marker.on('click', () => selectStation(station, marker));
            miniMarkers.push(marker);
        }
        miniCluster.addLayers(miniMarkers);
        miniCluster.addTo(miniMap);
    }

    miniMap.invalidateSize();
    miniMap.fitBounds(map.getBounds());
});

document.getElementById('map-report-cancel').addEventListener('click', () => reportDialog.close());

reportDialog.addEventListener('click', (event) => {
    if (event.target === reportDialog) {
        reportDialog.close();
    }
});

const reportForm2 = document.getElementById('map-report-form');
const miniMapInfo = document.getElementById('mini-map-info');
const stationFields = document.getElementById('station-fields');
const missingFields = document.getElementById('missing-fields');

for (const brand of Object.keys(BRAND_STYLES)) {
    const option = document.createElement('option');
    option.value = brand;
    option.textContent = brand;
    reportForm2.elements.brand.appendChild(option);
}

reportForm2.elements.brand.addEventListener('change', () => {
    reportForm2.elements.name.hidden = reportForm2.elements.brand.value !== 'Inne';
});

function getReportMode() {
    return document.querySelector('input[name="report-mode"]:checked').value;
}

function showModeHint() {
    miniMapInfo.textContent = getReportMode() === 'station'
        ? 'Kliknij stację na mapie'
        : 'Kliknij na mapie miejsce, w którym jest stacja';
}

document.getElementById('report-mode').addEventListener('change', () => {
    clearMapSelection();

    const mode = getReportMode();
    stationFields.hidden = mode !== 'station';
    missingFields.hidden = mode !== 'missing';
    showModeHint();
});

let missingMarker = null;

function setMissingPoint(latlng) {
    if (!missingMarker) {
        missingMarker = L.marker(latlng, { draggable: true }).addTo(miniMap);
        missingMarker.on('dragend', () => setMissingPoint(missingMarker.getLatLng()));
    } else {
        missingMarker.setLatLng(latlng);
    }
    miniMapInfo.textContent = `Wybrane miejsce: ${latlng.lat.toFixed(5)}, ${latlng.lng.toFixed(5)}`;
}

let selectedStation = null;
const mapReportMessage = document.getElementById('map-report-message');

reportForm2.addEventListener('submit', async (event) => {
    event.preventDefault();
    const comment = reportForm2.elements.comment.value;
    let url;
    let body;

    if (getReportMode() === 'missing') {
        if (!missingMarker) {
            mapReportMessage.classList.remove('success');
            mapReportMessage.textContent = 'Zaznacz miejsce na mapie';
            return;
        }
        const pos = missingMarker.getLatLng();
        url = '/api/reports/missing';
        body = {
            lat: pos.lat,
            lon: pos.lng,
            brand: reportForm2.elements.brand.value,
            name: reportForm2.elements.name.value,
            comment: comment,
        };
    } else {
        if (!selectedStation) {
            mapReportMessage.classList.remove('success');
            mapReportMessage.textContent = 'Wybierz stację na mapie';
            return;
        }
        const [type, category] = reportForm2.elements.category.value.split(':');
        url = `/api/stations/${selectedStation.id}/reports`;
        body = { type: type, category: category, comment: comment };
    }

    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
    const data = await res.json();
    mapReportMessage.classList.toggle('success', res.ok);

    if (res.ok) {
        clearMapSelection();
        showModeHint();
        mapReportMessage.textContent = 'Dziękujemy za zgłoszenie!';
        reportForm2.reset();
        reportForm2.elements.name.hidden = true;
    } else {
        mapReportMessage.textContent = data.error;
    }
});

let selectedMarker = null;

function selectStation(station, marker) {
    if (getReportMode() !== 'station') {
        return;
    }
    if (selectedMarker) {
        selectedMarker.setIcon(createIcon(selectedStation.brand));
    }
    selectedStation = station;
    selectedMarker = marker;
    marker.setIcon(createIcon(station.brand, true));
    miniMapInfo.textContent = `Wybrano: ${station.name}${station.address ? ', ' + station.address : ''}`;
}

function clearMapSelection() {
    if (selectedMarker) {
        selectedMarker.setIcon(createIcon(selectedStation.brand));
    }
    selectedStation = null;
    selectedMarker = null;
    if (missingMarker) {
        missingMarker.remove();
        missingMarker = null;
    }
    mapReportMessage.textContent = '';
}