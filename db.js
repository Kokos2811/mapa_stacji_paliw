import {DatabaseSync} from 'node:sqlite';

const db = new DatabaseSync('data.db');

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

export default db;