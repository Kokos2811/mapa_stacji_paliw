import db from './db.js';

const insert = db.prepare( `INSERT OR IGNORE INTO stations (osm_type, osm_id, name, lat, lon) VALUES (?, ?, ?, ?, ?)`);

insert.run( 'node', 13295345195, 'Orlen', 54.3086877, 18.5611371 );
insert.run( 'way', 845117387, 'BP Port', 54.3429363, 18.6938555 );

console.log('Dodano stacje!');