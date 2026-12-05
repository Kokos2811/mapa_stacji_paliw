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

const tbody = document.querySelector('#reports-table tbody');
const adminError = document.getElementById('admin-error');
const reportsPrev = document.getElementById('reports-prev');
const reportsNext = document.getElementById('reports-next');
const reportsPageInfo = document.getElementById('reports-page-info');
let reportsPage = 1;

function formatDate(text) {
    const date = new Date(text.replace(' ', 'T') + 'Z');
    return date.toLocaleString('pl-PL', {
        dateStyle: 'short',
        timeStyle: 'short',
    });
}

function addCell(row, text) {
    const td = document.createElement('td');
    td.textContent = text;
    row.appendChild(td);
    return td;
}

async function afterPriceAction(res, reportId) {
    if (!res.ok) {
        const data = await res.json();
        alert(data.error);
        return;
    }
    await fetch(`/api/admin/reports/${reportId}/close`, { method: 'POST' });
    loadReports(reportsPage);
}

async function loadReports(page) {
    const res = await fetch(`/api/admin/reports?page=${page}`);
    if (!res.ok) {
        adminError.textContent = 'Brak dostępu. Zaloguj się na koncie admina na stronie głównej.';
        document.getElementById('reports-table').hidden = true;
        document.getElementById('admin-panel-header').hidden = true;
        document.getElementById('admin-tabs').hidden = true;
        return;
    }
    const data = await res.json();
    reportsPage = data.page;
    tbody.innerHTML = '';

    for (const r of data.items) {
        const row = document.createElement('tr');

        addCell(row, r.created_at);
        addCell(row, r.station_name);
        addCell(row, CATEGORY_LABELS[r.category]);

        let priceInfo = '';
        if (r.type === 'price') {
            priceInfo = `Obecna: ${r.current_price ?? 'brak'} zł`;
            if (r.last_changed_at) {
                priceInfo += `\nPoprzednia: ${r.last_old_price ?? 'brak'} zł`;
                priceInfo += `\nZmienił: ${r.last_changed_by}`;
                priceInfo += `\n${formatDate(r.last_changed_at)}`;
            }
        }
        addCell(row, priceInfo);

        addCell(row, r.comment || '');
        addCell(row, r.user_email || 'gość');
        addCell(row, r.status === 'open' ? 'otwarte' : 'załatwione');

        const actions = addCell(row, '');

        if (r.type === 'station') {
            const link = document.createElement('a');
            link.href = `https://www.openstreetmap.org/edit?${r.osm_type}=${r.osm_id}`;
            link.target = '_blank';
            link.textContent = 'Edytuj w OSM';
            actions.appendChild(link);
        }

        if (r.type === 'price' && r.status === 'open') {
            const revertBtn = document.createElement('button');
            revertBtn.textContent = 'Cofnij ostatnią zmianę';
            revertBtn.addEventListener('click', async () => {
                const res = await fetch(`/api/admin/stations/${r.station_id}/prices/${r.category}/revert`, { method: 'POST' });
                await afterPriceAction(res, r.id);
            });
            actions.appendChild(revertBtn);

            const priceInput = document.createElement('input');
            priceInput.type = 'number';
            priceInput.step = '0.01';
            priceInput.placeholder = 'Nowa cena';
            actions.appendChild(document.createElement('br'));
            actions.appendChild(priceInput);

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
            actions.appendChild(setBtn);
        }

        if (r.status === 'open') {
            const btn = document.createElement('button');
            btn.textContent = 'Załatwione';
            btn.addEventListener('click', async () => {
                await fetch(`/api/admin/reports/${r.id}/close`, { method: 'POST' });
                loadReports(reportsPage);
            });
            actions.appendChild(btn);
        }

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
        addCell(row, h.station_name);
        addCell(row, h.fuel_type.toUpperCase());
        addCell(row, h.old_price ?? '—');
        addCell(row, h.new_price ?? 'usunięta');
        addCell(row, h.user_email || 'system');
        historyBody.appendChild(row);
    }

    const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));
    pageInfo.textContent = `Strona ${data.page} z ${totalPages}`;
    prevBtn.disabled = data.page <= 1;
    nextBtn.disabled = data.page >= totalPages;
}

prevBtn.addEventListener('click', () => loadHistory(currentPage - 1));
nextBtn.addEventListener('click', () => loadHistory(currentPage + 1));