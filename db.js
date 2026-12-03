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
        UNIQUE(osm_type, osm_id)
    )
    `);

export default db;