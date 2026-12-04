import db from './db.js';

const insert = db.prepare( `
    INSERT OR REPLACE INTO prices (station_id, fuel_type, price, updated_at)
    VALUES (?, ?, ?, datetime('now'))
`);

insert.run( 4739, 'pb95', 6.19);
insert.run( 4739, 'pb98', 6.89);
insert.run( 4739, 'on', 6.29);

console.log('Dodano ceny!');