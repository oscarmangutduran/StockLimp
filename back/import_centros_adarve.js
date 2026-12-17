import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const CSV_PATH = path.join(ROOT_DIR, 'datos_importacion', 'PERSONAL ADARVE.csv');
const SQLITE_PATH = path.join(__dirname, 'database', 'database.sqlite');
const SEED_PATH = path.join(__dirname, 'database', 'seed_data.json');

function parseCsv(text, delimiter = ';') {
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

function normalizeCenterName(value) {
  return String(value ?? '')
    .replace(/\uFEFF/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeKey(value) {
  return normalizeCenterName(value).toLocaleUpperCase('es-ES');
}

function main() {
  if (!fs.existsSync(CSV_PATH)) {
    throw new Error(`No se encontró el archivo CSV en: ${CSV_PATH}`);
  }
  if (!fs.existsSync(SQLITE_PATH)) {
    throw new Error(`No se encontró la base de datos SQLite en: ${SQLITE_PATH}`);
  }

  const rawCsv = fs.readFileSync(CSV_PATH, 'utf8').replace(/^\uFEFF/, '');
  const rows = parseCsv(rawCsv, ';');
  if (rows.length < 2) {
    throw new Error('El archivo CSV no contiene datos.');
  }

  const headers = rows[0].map((h) => normalizeCenterName(h).toLocaleUpperCase('es-ES'));
  const centerColIdx = headers.findIndex((h) => h === 'CENTRO DE TRABAJO');
  if (centerColIdx === -1) {
    throw new Error('No se encontró la columna "CENTRO DE TRABAJO" en el CSV.');
  }

  // Extraer centros únicos del CSV limpiando espacios y eliminando duplicados (insensible a mayúsculas/minúsculas)
  const uniqueCsvCenters = new Map();
  let totalRowsProcessed = 0;
  let emptyCells = 0;
  let csvDuplicates = 0;

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (row.length === 1 && row[0].trim() === '') continue;
    totalRowsProcessed++;

    const cleaned = normalizeCenterName(row[centerColIdx]);
    if (!cleaned) {
      emptyCells++;
      continue;
    }

    const key = normalizeKey(cleaned);
    if (uniqueCsvCenters.has(key)) {
      csvDuplicates++;
    } else {
      uniqueCsvCenters.set(key, cleaned);
    }
  }

  const db = new DatabaseSync(SQLITE_PATH);
  const existingRows = db.prepare('SELECT id_centro, nombre_centro FROM centros_trabajo').all();
  const existingKeys = new Set(existingRows.map((r) => normalizeKey(r.nombre_centro)));

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const insertStmt = db.prepare(
    'INSERT INTO centros_trabajo (nombre_centro, fecha_registro) VALUES (?, ?)'
  );

  let insertedCount = 0;
  let skippedExisting = 0;

  db.exec('BEGIN TRANSACTION');
  try {
    for (const [key, name] of uniqueCsvCenters.entries()) {
      if (existingKeys.has(key)) {
        skippedExisting++;
        continue;
      }
      insertStmt.run(name, now);
      existingKeys.add(key);
      insertedCount++;
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const totalInDb = db.prepare('SELECT COUNT(*) as c FROM centros_trabajo').get().c;

  // Sincronizar también seed_data.json para que despliegues futuros (Render / db:seed) incluyan los centros
  let seedSynced = false;
  if (fs.existsSync(SEED_PATH)) {
    const seed = JSON.parse(fs.readFileSync(SEED_PATH, 'utf8'));
    const allDbCenters = db
      .prepare('SELECT id_centro, nombre_centro, numero_ruta, direccion, ciudad, contacto, telefono, fecha_registro FROM centros_trabajo ORDER BY id_centro ASC')
      .all();
    seed.centros_trabajo = allDbCenters;
    fs.writeFileSync(SEED_PATH, JSON.stringify(seed, null, 2), 'utf8');
    seedSynced = true;
  }

  db.close();

  console.log(JSON.stringify({
    csv_file: path.relative(ROOT_DIR, CSV_PATH),
    total_rows_processed: totalRowsProcessed,
    empty_cells: emptyCells,
    csv_duplicates_removed: csvDuplicates,
    unique_centers_in_csv: uniqueCsvCenters.size,
    already_in_db: skippedExisting,
    inserted: insertedCount,
    total_in_db: totalInDb,
    seed_data_synced: seedSynced,
  }, null, 2));
}

main();
