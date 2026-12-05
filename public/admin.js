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
    loadReports();
}

async function loadReports() {
    const res = await fetch('/api/admin/reports');
    if (!res.ok) {
        adminError.textContent = 'Brak dostępu. Zaloguj się na koncie admina na stronie głównej.';
        document.getElementById('reports-table').hidden = true;
        document.getElementById('admin-panel-header').hidden = true;
        return;
    }
    const reports = await res.json();
    tbody.innerHTML = '';

    for (const r of reports) {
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
                loadReports();
            });
            actions.appendChild(btn);
        }

        tbody.appendChild(row);
    }
}

loadReports();