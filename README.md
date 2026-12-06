# Mapa stacji paliw

Projekt na Systemy informacji przestrzennej (GIS) – mapa stacji paliw w Polsce, na której zalogowani użytkownicy mogą wpisywać aktualne ceny paliw.

Kacper Kokoszka, 202374

## Co to robi

Stacje są pobrane z OpenStreetMap (ok. 8,6 tys.). Po kliknięciu w stację widać adres, godziny otwarcia, jakie paliwa są dostępne i ceny PB95/PB98/ON/LPG. Ceny trzymam we własnej bazie – każdy może je oglądać, a zmieniać mogą tylko zalogowani. Jak coś się nie zgadza, można zgłosić błąd (też bez logowania).

Admin ma osobny panel, gdzie widzi zgłoszenia, może poprawić albo cofnąć cenę, przejść do edycji stacji w OSM i przejrzeć historię wszystkich zmian cen.

Do tego są filtry po paliwach i sieciach oraz wyszukiwarka miejscowości.

## Użyte rzeczy

Node.js + Express, SQLite (`node:sqlite`), Leaflet z markercluster. Dane stacji z Overpass API, wyszukiwarka przez Nominatim. Frontend w czystym JS, bez frameworka.

## Jak uruchomić

Potrzebny Node 24.

```
npm install
```

Trzeba utworzyć plik `.env`:

```
SESSION_SECRET=losowy-tekst
```

Pobranie stacji do bazy (raz, chwilę trwa):

```
node import.js
```

Start:

```
npm run dev
```

i strona jest na `localhost:3000`.

Konto zakłada się normalnie przez rejestrację. Żeby zrobić z niego admina:

```
sqlite3 data.db "UPDATE users SET role = 'admin' WHERE email = 'admin@test.pl';"
```

## Dane testowe

W `demo.sql` są przykładowe ceny, historia zmian i zgłoszenia, żeby było co pokazać. Uwaga – kasuje to obecne ceny i zgłoszenia, a w bazie musi już być konto `test@test.pl`.

```
sqlite3 data.db < demo.sql
```

## Dane

Dane stacji © współtwórcy OpenStreetMap (licencja ODbL). Ceny pochodzą tylko od użytkowników aplikacji.