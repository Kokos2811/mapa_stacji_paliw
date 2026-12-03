const map = L.map("map").setView([52, 19], 6);

L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors',
    referrerPolicy: 'strict-origin-when-cross-origin',
}).addTo(map);

L.marker([54.3086877, 18.5611371]).addTo(map).bindPopup('Orlen<br>Glazurowa 2, Kowale');