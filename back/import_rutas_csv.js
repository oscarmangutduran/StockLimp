import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const CSV_PATH = path.join(ROOT_DIR, 'datos_importacion', 'Dotacion_Material.csv');
const SQLITE_PATH = path.join(__dirname, 'database', 'database.sqlite');
const SEED_PATH = path.join(__dirname, 'database', 'seed_data.json');

function parseCsv(text, delimiter = ',') {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(field);
        field = '';
      } else if (ch === '\r') {
        if (text[i + 1] === '\n') i++;
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else if (ch === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

function cleanSpace(s) {
  return String(s ?? '')
    .replace(/\uFEFF/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normKey(s) {
  return cleanSpace(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
}

function main() {
  if (!fs.existsSync(CSV_PATH)) {
    throw new Error(`No se encontró el CSV en: ${CSV_PATH}`);
  }
  if (!fs.existsSync(SQLITE_PATH)) {
    throw new Error(`No se encontró SQLite en: ${SQLITE_PATH}`);
  }

  const raw = fs.readFileSync(CSV_PATH, 'utf8').replace(/^\uFEFF/, '');
  const rows = parseCsv(raw, ',');
  if (rows.length < 2) {
    throw new Error('El CSV no contiene filas de datos.');
  }

  const headers = rows[0].map((h) => cleanSpace(h).toUpperCase());
  const idxNombre = headers.indexOf('NOMBRE_CENTRO');
  const idxRuta = headers.indexOf('NUMERO_RUTA');
  const idxDir = headers.indexOf('DIRECCION');
  const idxCiudad = headers.indexOf('CIUDAD');
  const idxContacto = headers.indexOf('CONTACTO');
  const idxTel = headers.indexOf('TELEFONO');

  if (idxNombre === -1 || idxRuta === -1) {
    throw new Error(`Faltan columnas requeridas. Cabeceras detectadas: ${headers.join(', ')}`);
  }

  const db = new DatabaseSync(SQLITE_PATH);
  const existingCenters = db
    .prepare('SELECT id_centro, nombre_centro, numero_ruta, direccion, ciudad, contacto, telefono FROM centros_trabajo')
    .all();

  const byNorm = new Map();
  for (const c of existingCenters) {
    const k = normKey(c.nombre_centro);
    if (!k) continue;
    if (!byNorm.has(k)) byNorm.set(k, []);
    byNorm.get(k).push(c);
  }

  const updateStmt = db.prepare(`
    UPDATE centros_trabajo
    SET numero_ruta = ?,
        direccion = COALESCE(NULLIF(?, ''), direccion),
        ciudad = COALESCE(NULLIF(?, ''), ciudad),
        contacto = COALESCE(NULLIF(?, ''), contacto),
        telefono = COALESCE(NULLIF(?, ''), telefono)
    WHERE id_centro = ?
  `);

  const insertStmt = db.prepare(`
    INSERT INTO centros_trabajo (nombre_centro, numero_ruta, direccion, ciudad, contacto, telefono, fecha_registro)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  let totalRows = 0;
  let skippedInvalidRoute = 0;
  let updatedCenters = 0;
  let insertedCenters = 0;
  const routesSeen = new Map();

  db.exec('BEGIN TRANSACTION');
  try {
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      if (r.length === 1 && cleanSpace(r[0]) === '') continue;
      totalRows++;

      const nombre = cleanSpace(r[idxNombre]);
      const rutaStr = cleanSpace(r[idxRuta]);
      const rutaNum = Number.parseInt(rutaStr, 10);

      if (!nombre || Number.isNaN(rutaNum)) {
        skippedInvalidRoute++;
        continue;
      }

      const direccion = idxDir !== -1 ? cleanSpace(r[idxDir]) : '';
      const ciudad = idxCiudad !== -1 ? cleanSpace(r[idxCiudad]) : '';
      const contacto = idxContacto !== -1 ? cleanSpace(r[idxContacto]) : '';
      const telefono = idxTel !== -1 ? cleanSpace(r[idxTel]) : '';

      routesSeen.set(rutaNum, (routesSeen.get(rutaNum) || 0) + 1);

      const k = normKey(nombre);
      const matches = byNorm.get(k);

      if (matches && matches.length > 0) {
        for (const m of matches) {
          updateStmt.run(rutaNum, direccion, ciudad, contacto, telefono, m.id_centro);
          updatedCenters++;
        }
      } else {
        const info = insertStmt.run(
          nombre,
          rutaNum,
          direccion || nombre,
          ciudad || null,
          contacto || null,
          telefono || null,
          now
        );
        byNorm.set(k, [{ id_centro: Number(info.lastInsertRowid), nombre_centro: nombre, numero_ruta: rutaNum }]);
        insertedCenters++;
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const perRouteDb = db
    .prepare('SELECT numero_ruta, COUNT(*) as c FROM centros_trabajo WHERE numero_ruta IS NOT NULL GROUP BY numero_ruta ORDER BY numero_ruta ASC')
    .all();
  const totalWithRoute = db.prepare('SELECT COUNT(*) as c FROM centros_trabajo WHERE numero_ruta IS NOT NULL').get().c;
  const totalCenters = db.prepare('SELECT COUNT(*) as c FROM centros_trabajo').get().c;

  // Sincronizar seed_data.json
  let seedSynced = false;
  if (fs.existsSync(SEED_PATH)) {
    const seed = JSON.parse(fs.readFileSync(SEED_PATH, 'utf8'));
    seed.centros_trabajo = db
      .prepare('SELECT id_centro, nombre_centro, numero_ruta, direccion, ciudad, contacto, telefono, fecha_registro FROM centros_trabajo ORDER BY id_centro ASC')
      .all();
    fs.writeFileSync(SEED_PATH, JSON.stringify(seed, null, 2), 'utf8');
    seedSynced = true;
  }

  db.close();

  console.log(JSON.stringify({
    csv_file: path.relative(ROOT_DIR, CSV_PATH),
    total_rows_processed: totalRows,
    skipped_invalid_route: skippedInvalidRoute,
    updated_existing_centers: updatedCenters,
    inserted_new_centers: insertedCenters,
    total_centers_with_route: totalWithRoute,
    total_centers_in_db: totalCenters,
    centers_per_route: Object.fromEntries(perRouteDb.map((x) => [`Ruta ${x.numero_ruta}`, x.c])),
    seed_data_synced: seedSynced,
  }, null, 2));
}

main();
