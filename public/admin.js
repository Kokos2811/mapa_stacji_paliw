import { formatDate } from './utils.js';

const CATEGORY_LABELS = {
    pb95: 'Cena PB95',
    pb98: 'Cena PB98',
    on: 'Cena ON',
    lpg: 'Cena LPG',
    hours: 'Godziny otwarcia',
    fuels: 'Dostępne paliwa',
    brand: 'Sieć',
    not_exists: 'Stacja nie istnieje',
    other: 'Inne',
};

function reportLabel(r) {
    if (r.type === 'missing') {
        return 'Brak stacji na mapie';
    }
    return CATEGORY_LABELS[r.category];
}

const userEmail = document.getElementById('user-email');
const meRes = await fetch('/api/me');
if (meRes.ok) {
    const me = await meRes.json();
    userEmail.textContent = `Zalogowany jako ${me.email}`;
} else {
    userEmail.hidden = true;
    document.getElementById('logout-btn').hidden = true;
}

document.getElementById('logout-btn').addEventListener('click', async () => {
    await fetch('/api/logout', { method: 'POST' });
    window.location.href = '/';
});

const tbody = document.querySelector('#reports-table tbody');
const adminError = document.getElementById('admin-error');
const reportsPrev = document.getElementById('reports-prev');
const reportsNext = document.getElementById('reports-next');
const reportsPageInfo = document.getElementById('reports-page-info');
let reportsPage = 1;

const dialogTitle = document.getElementById('dialog-title');
const dialog = document.getElementById('report-dialog');
const reportMapEl = document.getElementById('report-map');
let reportMap = null;
let reportMarker = null;
const detailsEl = document.getElementById('report-details');
const actionsEl = document.getElementById('report-actions');
document.getElementById('dialog-close').addEventListener('click', () => dialog.close());

dialog.addEventListener('click', (event) => {
    if (event.target === dialog) {
        dialog.close();
    }
});

function addCell(row, text) {
    const td = document.createElement('td');
    td.textContent = text;
    row.appendChild(td);
    return td;
}

function addDetail(label, text) {
    const p = document.createElement('p');
    const strong = document.createElement('strong');
    strong.textContent = label + ': ';
    p.append(strong, text);
    detailsEl.appendChild(p);
}

async function afterPriceAction(res, reportId) {
    if (!res.ok) {
        const data = await res.json();
        alert(data.error);
        return;
    }
    await fetch(`/api/admin/reports/${reportId}/close`, { method: 'POST' });
    dialog.close();
    loadReports(reportsPage);
}

function openReport(r) {
    dialogTitle.textContent = `Szczegóły zgłoszenia nr ${r.id}`;
    detailsEl.innerHTML = '';
    actionsEl.innerHTML = '';

    addDetail('Data', formatDate(r.created_at));
    addDetail('Stacja', r.station_name);
    addDetail('Zgłoszenie', reportLabel(r));
    addDetail('Komentarz', r.comment || '—');
    addDetail('Zgłaszający', r.user_email || 'gość');

    if (r.type === 'price') {
        addDetail('Obecna cena', `${r.current_price ?? 'brak'} zł`);
        if (r.last_changed_at) {
            addDetail('Poprzednia cena', `${r.last_old_price ?? 'brak'} zł`);
            addDetail('Zmienił', r.last_changed_by);
            addDetail('Kiedy', formatDate(r.last_changed_at));
        }
    }

    if (r.station_id) {
        const mapLink = document.createElement('a');
        mapLink.href = `/?station=${r.station_id}`;
        mapLink.target = '_blank';
        mapLink.className = 'button secondary';
        mapLink.textContent = 'Pokaż na mapie';
        actionsEl.appendChild(mapLink);
    }

    if (r.type === 'station' && r.status === 'open') {
        const link = document.createElement('a');
        link.href = `https://www.openstreetmap.org/edit?${r.osm_type}=${r.osm_id}`;
        link.target = '_blank';
        link.textContent = 'Edytuj w OSM';
        link.className = 'button';
        actionsEl.appendChild(link);
    }

    if (r.type === 'missing' && r.status === 'open') {
        const link = document.createElement('a');
        link.href = `https://www.openstreetmap.org/edit#map=19/${r.lat}/${r.lon}`;
        link.target = '_blank';
        link.className = 'button';
        link.textContent = 'Dodaj w OSM';
        actionsEl.appendChild(link);
    }
    
    if (r.type === 'price' && r.status === 'open') {
        const priceInput = document.createElement('input');
        priceInput.type = 'number';
        priceInput.step = '0.01';
        priceInput.placeholder = 'Nowa cena';

        const setBtn = document.createElement('button');
        setBtn.textContent = 'Ustaw';
        setBtn.addEventListener('click', async () => {
            const res = await fetch(`/api/admin/stations/${r.station_id}/prices`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ fuel_type: r.category, price: priceInput.value }),
            });
            await afterPriceAction(res, r.id);
        });
        const priceRow = document.createElement('div');
        priceRow.className = 'price-row';
        priceRow.append(priceInput, setBtn);
        actionsEl.appendChild(priceRow);

        const revertBtn = document.createElement('button');
        revertBtn.textContent = 'Cofnij ostatnią zmianę';
        revertBtn.addEventListener('click', async () => {
            const res = await fetch(`/api/admin/stations/${r.station_id}/prices/${r.category}/revert`, { method: 'POST' });
            await afterPriceAction(res, r.id);
        });
        actionsEl.appendChild(revertBtn);
    }
    
    if (r.status === 'open') {
        const btn = document.createElement('button');
        btn.textContent = 'Załatwione';
        btn.addEventListener('click', async () => {
            await fetch(`/api/admin/reports/${r.id}/close`, { method: 'POST' });
            dialog.close();
            loadReports(reportsPage);
        });
        actionsEl.appendChild(btn);
    }

    dialog.showModal();
    dialog.focus();

    if (r.type === 'missing') {
        reportMapEl.hidden = false;
        if (!reportMap) {
            reportMap = L.map('report-map');
            L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
                maxZoom: 19,
                attribution: '&copy; OpenStreetMap contributors',
                referrerPolicy: 'strict-origin-when-cross-origin',
            }).addTo(reportMap);
            reportMarker = L.marker([r.lat, r.lon]).addTo(reportMap);
        }
        reportMap.invalidateSize();
        reportMap.setView([r.lat, r.lon], 17);
        reportMarker.setLatLng([r.lat, r.lon]);
    } else {
        reportMapEl.hidden = true;
    }
}

async function loadReports(page) {
    const res = await fetch(`/api/admin/reports?page=${page}`);
    if (!res.ok) {
        adminError.textContent = 'Brak dostępu. Zaloguj się na koncie admina na stronie głównej.';
        document.getElementById('tab-reports').hidden = true;
        document.getElementById('admin-panel-header').hidden = true;
        document.getElementById('admin-tabs').hidden = true;
        return;
    }
    const data = await res.json();
    reportsPage = data.page;
    tbody.innerHTML = '';

    for (const r of data.items) {
        const row = document.createElement('tr');

        addCell(row, r.id);
        addCell(row, formatDate(r.created_at));
        addCell(row, r.station_name);
        addCell(row, reportLabel(r));
        addCell(row, r.user_email || 'gość');
        const statusCell = addCell(row, '');
        const badge = document.createElement('span');
        badge.className = 'status-badge ' + r.status;
        badge.textContent = r.status === 'open' ? 'otwarte' : 'załatwione';
        statusCell.appendChild(badge);

        row.addEventListener('click', () => openReport(r));
        tbody.appendChild(row);
    }

    const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));
    reportsPageInfo.textContent = `Strona ${data.page} z ${totalPages}`;
    reportsPrev.disabled = data.page <= 1;
    reportsNext.disabled = data.page >= totalPages;
}

reportsPrev.addEventListener('click', () => loadReports(reportsPage - 1));
reportsNext.addEventListener('click', () => loadReports(reportsPage + 1));

loadReports(reportsPage);

const reportsSection = document.getElementById('tab-reports');
const historySection = document.getElementById('tab-history');
const historyBody = document.querySelector('#history-table tbody');
const pageInfo = document.getElementById('page-info');
const prevBtn = document.getElementById('prev-page');
const nextBtn = document.getElementById('next-page');

let currentPage = 1;

function showTab(name) {
    document.getElementById('tab-reports-btn').classList.toggle('active', name === 'reports');
    document.getElementById('tab-history-btn').classList.toggle('active', name === 'history');
    reportsSection.hidden = name !== 'reports';
    historySection.hidden = name !== 'history';
    if (name === 'history') {
        loadHistory(1);
    }
}

document.getElementById('tab-reports-btn').addEventListener('click', () => showTab('reports'));
document.getElementById('tab-history-btn').addEventListener('click', () => showTab('history'));

async function loadHistory(page) {
    const res = await fetch(`/api/admin/price-history?page=${page}`);
    if (!res.ok) {
        return;
    }
    const data = await res.json();
    currentPage = data.page;
    historyBody.innerHTML = '';

    for (const h of data.items) {
        const row = document.createElement('tr');
        addCell(row, formatDate(h.changed_at));
        
        const stationCell = addCell(row, '');
        const link = document.createElement('a');
        link.href = `/?station=${h.station_id}`;
        link.target = '_blank';
        link.textContent = h.station_name;
        stationCell.appendChild(link);

        if (h.station_address) {
            const small = document.createElement('small');
            small.className = 'price-date';
            small.textContent = h.station_address;
            stationCell.append(document.createElement('br'), small);
        }

        addCell(row, h.fuel_type.toUpperCase());
        addCell(row, h.old_price ?? '—');
        addCell(row, h.new_price ?? 'usunięta');
        addCell(row, h.user_email || 'system');
        const actionCell = addCell(row, '');
        if (h.is_latest) {
            const btn = document.createElement('button');
            btn.textContent = 'Cofnij';
            btn.addEventListener('click', async () => {
                if (!confirm(`Cofnąć zmianę ${h.old_price ?? 'brak'} → ${h.new_price ?? 'usunięta'}?`)) {
                    return;
                }
                const res = await fetch(`/api/admin/stations/${h.station_id}/prices/${h.fuel_type}/revert`, { method: 'POST' });
                if (!res.ok) {
                    const data = await res.json();
                    alert(data.error);
                    return;
                }
                loadHistory(page);
            });
            actionCell.appendChild(btn);
        }
        historyBody.appendChild(row);
    }

    const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));
    pageInfo.textContent = `Strona ${data.page} z ${totalPages}`;
    prevBtn.disabled = data.page <= 1;
    nextBtn.disabled = data.page >= totalPages;
}

prevBtn.addEventListener('click', () => loadHistory(currentPage - 1));
nextBtn.addEventListener('click', () => loadHistory(currentPage + 1));