-- Dane demonstracyjne: ceny, historia zmian i zgłoszenia.
-- UWAGA: kasuje obecne ceny, historię i zgłoszenia (stacje i konta zostają).
-- Uruchomienie: sqlite3 data.db < demo.sql

BEGIN;

-- Indeks przyspiesza szukanie najnowszej zmiany danej ceny (tu i w panelu admina)
CREATE INDEX IF NOT EXISTS idx_history_station_fuel ON price_history (station_id, fuel_type);

DELETE FROM reports;
DELETE FROM price_history;
DELETE FROM prices;

-- Dodatkowe konta użytkowników (hasło jak test@test.pl: haslo1234)
INSERT OR IGNORE INTO users (email, password_hash, role, created_at)
SELECT 'jan.kowalski@test.pl', password_hash, 'user', datetime('now', '-30 days') FROM users WHERE email = 'test@test.pl';
INSERT OR IGNORE INTO users (email, password_hash, role, created_at)
SELECT 'anna.nowak@test.pl', password_hash, 'user', datetime('now', '-25 days') FROM users WHERE email = 'test@test.pl';
INSERT OR IGNORE INTO users (email, password_hash, role, created_at)
SELECT 'piotr.wisniewski@test.pl', password_hash, 'user', datetime('now', '-20 days') FROM users WHERE email = 'test@test.pl';

-- Stacje z cenami: wszystkie w Trójmieście, ~85% w reszcie Polski, zawsze Carrefour (4739)
DROP TABLE IF EXISTS temp.demo_stations;
CREATE TEMP TABLE demo_stations AS
SELECT id AS station_id, brand, fuel_pb95, fuel_pb98, fuel_on, fuel_lpg
FROM stations
WHERE id = 4739
   OR (lat BETWEEN 54.30 AND 54.60 AND lon BETWEEN 18.40 AND 18.80)
   OR abs(random()) % 100 < 85
ORDER BY random();

-- Średnie ceny paliw
DROP TABLE IF EXISTS temp.demo_fuels;
CREATE TEMP TABLE demo_fuels (code TEXT, base REAL);
INSERT INTO demo_fuels VALUES ('pb95', 6.05), ('pb98', 6.75), ('on', 6.15), ('lpg', 3.05);

-- Kto zmienia ceny (zwykli użytkownicy)
DROP TABLE IF EXISTS temp.demo_users;
CREATE TEMP TABLE demo_users AS
SELECT id AS user_id FROM users WHERE role = 'user';

-- Dla każdej stacji i paliwa 2 albo 3 kolejne ceny w różnych dniach
DROP TABLE IF EXISTS temp.demo_prices;
CREATE TEMP TABLE demo_prices AS
SELECT
    s.station_id,
    f.code AS fuel_type,
    2 + abs(random()) % 2 AS steps,
    round(f.base
        + CASE s.brand
            WHEN 'Shell' THEN 0.10 WHEN 'BP' THEN 0.06 WHEN 'Circle K' THEN 0.05
            WHEN 'Orlen' THEN 0.00 WHEN 'MOL' THEN -0.03 WHEN 'Avia' THEN -0.05
            WHEN 'Amic' THEN -0.06 WHEN 'Moya' THEN -0.08 ELSE -0.10 END
        + (abs(random()) % 21 - 10) / 100.0, 2) AS p1,
    (abs(random()) % 11 - 5) / 100.0 AS d2,
    (abs(random()) % 11 - 5) / 100.0 AS d3,
    datetime('now', '-' || (8 + abs(random()) % 7) || ' days', '-' || (abs(random()) % 600) || ' minutes') AS t1,
    datetime('now', '-' || (3 + abs(random()) % 5) || ' days', '-' || (abs(random()) % 600) || ' minutes') AS t2,
    datetime('now', '-' || (150 + abs(random()) % 2700) || ' minutes') AS t3,
    (SELECT user_id FROM demo_users WHERE user_id > -s.station_id ORDER BY random() LIMIT 1) AS u1,
    (SELECT user_id FROM demo_users WHERE user_id > -s.station_id - 1 ORDER BY random() LIMIT 1) AS u2,
    (SELECT user_id FROM demo_users WHERE user_id > -s.station_id - 2 ORDER BY random() LIMIT 1) AS u3
FROM demo_stations s
JOIN demo_fuels f
WHERE
    (f.code = 'pb95' AND (s.fuel_pb95 IS NULL OR s.fuel_pb95 = 1))
    OR (f.code = 'pb98' AND (s.fuel_pb98 = 1 OR (s.fuel_pb98 IS NULL AND abs(random()) % 2 = 0)))
    OR (f.code = 'on'   AND (s.fuel_on IS NULL OR s.fuel_on = 1))
    OR (f.code = 'lpg'  AND (s.fuel_lpg = 1 OR (s.fuel_lpg IS NULL AND abs(random()) % 2 = 0)) AND s.station_id != 4739);

-- Carrefour (4739): LPG zawsze, żeby pokazać "podejrzaną" zmianę
INSERT INTO demo_prices
SELECT 4739, 'lpg', 2, 3.09, 0.04, 0,
    datetime('now', '-12 days', '-200 minutes'),
    datetime('now', '-4 days', '-90 minutes'),
    datetime('now', '-4 days', '-90 minutes'),
    (SELECT user_id FROM demo_users ORDER BY random() LIMIT 1),
    (SELECT user_id FROM demo_users ORDER BY random() LIMIT 1),
    (SELECT user_id FROM demo_users ORDER BY random() LIMIT 1);

-- Historia zmian w kolejności chronologicznej (id rośnie razem z datą)
INSERT INTO price_history (station_id, fuel_type, old_price, new_price, user_id, changed_at)
SELECT station_id, fuel_type, old_price, new_price, user_id, changed_at FROM (
    SELECT station_id, fuel_type, NULL AS old_price, p1 AS new_price, u1 AS user_id, t1 AS changed_at
    FROM demo_prices
    UNION ALL
    SELECT station_id, fuel_type, p1, round(p1 + d2, 2), u2, t2
    FROM demo_prices
    UNION ALL
    SELECT station_id, fuel_type, round(p1 + d2, 2), round(p1 + d2 + d3, 2), u3, t3
    FROM demo_prices WHERE steps = 3
)
ORDER BY changed_at;

-- Kilka świeżych zmian PB95 na Carrefourze z rzędu, żeby w historii było widać,
-- że "Cofnij" jest tylko przy najnowszej
INSERT INTO price_history (station_id, fuel_type, old_price, new_price, user_id, changed_at)
VALUES (4739, 'pb95',
    (SELECT new_price FROM price_history WHERE station_id = 4739 AND fuel_type = 'pb95' ORDER BY id DESC LIMIT 1),
    5.99, (SELECT id FROM users WHERE email = 'jan.kowalski@test.pl'), datetime('now', '-140 minutes'));
INSERT INTO price_history (station_id, fuel_type, old_price, new_price, user_id, changed_at)
VALUES (4739, 'pb95', 5.99, 6.05, (SELECT id FROM users WHERE email = 'anna.nowak@test.pl'), datetime('now', '-125 minutes'));
INSERT INTO price_history (station_id, fuel_type, old_price, new_price, user_id, changed_at)
VALUES (4739, 'pb95', 6.05, 6.09, (SELECT id FROM users WHERE email = 'test@test.pl'), datetime('now', '-110 minutes'));
INSERT INTO price_history (station_id, fuel_type, old_price, new_price, user_id, changed_at)
VALUES (4739, 'on',
    (SELECT new_price FROM price_history WHERE station_id = 4739 AND fuel_type = 'on' ORDER BY id DESC LIMIT 1),
    6.12, (SELECT id FROM users WHERE email = 'jan.kowalski@test.pl'), datetime('now', '-100 minutes'));

-- "Podejrzana" zmiana do pokazania cofania: LPG na Carrefourze 3.13 -> 14.00
INSERT INTO price_history (station_id, fuel_type, old_price, new_price, user_id, changed_at)
VALUES (4739, 'lpg', 3.13, 14.00,
    (SELECT id FROM users WHERE email = 'piotr.wisniewski@test.pl'),
    datetime('now', '-95 minutes'));

-- Aktualne ceny = ostatni wpis w historii dla każdej stacji i paliwa
INSERT INTO prices (station_id, fuel_type, price, updated_at, user_id)
SELECT h.station_id, h.fuel_type, h.new_price, h.changed_at, h.user_id
FROM price_history h
WHERE h.id = (
    SELECT MAX(id) FROM price_history
    WHERE station_id = h.station_id AND fuel_type = h.fuel_type
);

-- Wzory zgłoszeń
DROP TABLE IF EXISTS temp.demo_report_types;
CREATE TEMP TABLE demo_report_types (n INTEGER PRIMARY KEY, type TEXT, category TEXT, comment TEXT);
INSERT INTO demo_report_types (type, category, comment) VALUES
('price', 'pb95', 'Cena na tablicy jest o 10 gr niższa'),
('price', 'pb95', 'Nieaktualna cena, dziś było taniej'),
('price', 'pb98', 'PB98 kosztuje więcej niż tu podano'),
('price', 'on', 'Diesel podrożał wczoraj'),
('price', 'on', NULL),
('price', 'lpg', 'Gaz tańszy o 5 gr'),
('price', 'pb95', NULL),
('station', 'hours', 'W niedziele zamknięte od 20:00'),
('station', 'hours', 'Teraz stacja jest całodobowa'),
('station', 'hours', 'Godziny się zmieniły, otwarte od 6:00'),
('station', 'fuels', 'Nie ma już LPG, dystrybutor zdemontowany'),
('station', 'fuels', 'Jest też PB98, a mapa pokazuje brak'),
('station', 'brand', 'Stacja zmieniła się z Lotosu na Orlen'),
('station', 'brand', 'To teraz Circle K'),
('station', 'brand', 'Zmiana sieci na Moya'),
('station', 'not_exists', 'Stacja zamknięta od kilku miesięcy'),
('station', 'not_exists', 'W tym miejscu jest teraz market'),
('station', 'other', 'Zła nazwa stacji'),
('station', 'other', 'Pinezka w złym miejscu, stacja jest po drugiej stronie ulicy'),
('station', 'other', NULL);

-- ~50 losowych zgłoszeń z ostatnich 2 tygodni
-- (różne IP i daty starsze niż godzina, żeby nie blokować limitu przy pokazie)
DROP TABLE IF EXISTS temp.demo_reports;
CREATE TEMP TABLE demo_reports AS
SELECT
    station_id,
    1 + abs(random()) % 20 AS tpl,
    CASE WHEN abs(random()) % 2 = 0 THEN NULL
         ELSE (SELECT user_id FROM demo_users WHERE user_id > -station_id ORDER BY random() LIMIT 1) END AS user_id,
    '192.0.2.' || (1 + abs(random()) % 250) AS ip,
    CASE WHEN abs(random()) % 100 < 35 THEN 'closed' ELSE 'open' END AS status,
    datetime('now', '-' || (90 + abs(random()) % 20000) || ' minutes') AS created_at
FROM demo_stations
WHERE station_id != 4739
ORDER BY random()
LIMIT 50;

INSERT INTO reports (station_id, type, category, comment, user_id, ip, status, created_at)
SELECT r.station_id, t.type, t.category, t.comment, r.user_id, r.ip, r.status, r.created_at
FROM demo_reports r
JOIN demo_report_types t ON t.n = r.tpl
ORDER BY r.created_at;

-- Zgłoszenia brakujących stacji (punkt na mapie zamiast stacji)
INSERT INTO reports (lat, lon, name, type, category, comment, user_id, ip, status, created_at) VALUES
(54.37892, 18.60315, NULL, 'missing', 'Orlen', 'Nowa stacja przy obwodnicy, otwarta w zeszłym miesiącu', (SELECT id FROM users WHERE email = 'jan.kowalski@test.pl'), '192.0.2.201', 'open', datetime('now', '-3 hours')),
(54.51634, 18.49870, 'Stacja Paliw Rumia', 'missing', 'Inne', 'Mała stacja przy markecie, jest tam od lat', NULL, '192.0.2.202', 'open', datetime('now', '-1 days', '-2 hours')),
(54.33102, 18.56718, NULL, 'missing', 'Circle K', NULL, (SELECT id FROM users WHERE email = 'anna.nowak@test.pl'), '192.0.2.203', 'open', datetime('now', '-2 days', '-5 hours')),
(52.19475, 21.04822, NULL, 'missing', 'Shell', 'Stacja przy galerii handlowej', NULL, '192.0.2.204', 'open', datetime('now', '-3 days', '-1 hours')),
(50.04112, 19.97354, 'Bliska', 'missing', 'Inne', 'Brakuje na mapie', (SELECT id FROM users WHERE email = 'piotr.wisniewski@test.pl'), '192.0.2.205', 'open', datetime('now', '-5 days', '-3 hours')),
(51.11590, 17.06120, NULL, 'missing', 'Moya', NULL, NULL, '192.0.2.206', 'closed', datetime('now', '-8 days', '-4 hours')),
(53.13210, 23.15780, NULL, 'missing', 'BP', 'Otwarta po remoncie', (SELECT id FROM users WHERE email = 'test@test.pl'), '192.0.2.207', 'closed', datetime('now', '-12 days', '-6 hours'));

-- Dwa zgłoszenia do "podejrzanej" ceny LPG na Carrefourze (najnowsze).
INSERT INTO reports (station_id, type, category, comment, user_id, ip, status, created_at) VALUES
(4739, 'price', 'lpg', 'LPG za 14 zł? Na pewno pomyłka, na tablicy 3.13', NULL, '192.0.2.251', 'open', datetime('now', '-80 minutes')),
(4739, 'price', 'lpg', 'Ktoś wpisał złą cenę gazu', (SELECT id FROM users WHERE email = 'anna.nowak@test.pl'), '192.0.2.252', 'open', datetime('now', '-70 minutes'));

COMMIT;