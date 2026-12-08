import {DatabaseSync} from 'node:sqlite';

const db = new DatabaseSync('data.db');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
    CREATE TABLE IF NOT EXISTS stations (
        id INTEGER PRIMARY KEY,
        osm_type TEXT NOT NULL,
        osm_id INTEGER NOT NULL,
        name TEXT,
        lat REAL NOT NULL,
        lon REAL NOT NULL,
        brand TEXT,
        address TEXT,
        opening_hours TEXT,
        fuel_pb95 INTEGER,
        fuel_pb98 INTEGER,
        fuel_on INTEGER,
        fuel_lpg INTEGER,
        UNIQUE(osm_type, osm_id)
    )
`);

db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
`);

db.exec(`
    CREATE TABLE IF NOT EXISTS prices (
        station_id INTEGER NOT NULL REFERENCES stations(id),
        fuel_type TEXT NOT NULL,
        price REAL NOT NULL,
        updated_at TEXT NOT NULL,
        user_id INTEGER REFERENCES users(id),
        PRIMARY KEY (station_id, fuel_type)
    )
`);

db.exec(`
    CREATE TABLE IF NOT EXISTS price_history (
        id INTEGER PRIMARY KEY,
        station_id INTEGER NOT NULL REFERENCES stations(id),
        fuel_type TEXT NOT NULL,
        old_price REAL,
        new_price REAL,
        user_id INTEGER NOT NULL REFERENCES users(id),
        changed_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
`);

db.exec(`
    CREATE TABLE IF NOT EXISTS reports (
        id INTEGER PRIMARY KEY,
        station_id INTEGER REFERENCES stations(id),
        lat REAL,
        lon REAL,
        name TEXT,
        type TEXT NOT NULL,
        category TEXT NOT NULL,
        comment TEXT,
        user_id INTEGER REFERENCES users(id),
        ip TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
`);

export default db;