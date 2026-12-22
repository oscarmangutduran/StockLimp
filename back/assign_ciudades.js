import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PERSONAL_CSV = path.join(ROOT_DIR, 'datos_importacion', 'PERSONAL ADARVE.csv');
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
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += ch;
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === delimiter) { row.push(field); field = ''; }
      else if (ch === '\r') { if (text[i + 1] === '\n') i++; row.push(field); rows.push(row); row = []; field = ''; }
      else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
      else field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
  return rows;
}

function cleanSpace(s) {
  return String(s ?? '').replace(/\uFEFF/g, '').replace(/\s+/g, ' ').trim();
}

function stripAccentsUpper(s) {
  return cleanSpace(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
}

function cleanCityName(s) {
  let c = stripAccentsUpper(s)
    .replace(/[-.,;:/]+$/g, '')
    .replace(/^[-.,;:/]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  // Normalizar variantes comunes / typos
  const aliases = {
    'CACERES': 'CACERES',
    'CACERES CAPITAL': 'CACERES',
    'CC': 'CACERES',
    'BADAJOZ': 'BADAJOZ',
    'MERIDA': 'MERIDA',
    'PLASENCIA': 'PLASENCIA',
    'DON BENITO': 'DON BENITO',
    'VILLANUEVA DE LA SERENA': 'VILLANUEVA DE LA SERENA',
    'ALMENDRALEJO': 'ALMENDRALEJO',
    'NAVALMORAL DE LA MATA': 'NAVALMORAL DE LA MATA',
    'NAVALMORAL': 'NAVALMORAL DE LA MATA',
    'ZAFRA': 'ZAFRA',
    'TRUJILLO': 'TRUJILLO',
    'CORIA': 'CORIA',
    'MIAJADAS': 'MIAJADAS',
    'MONTIJO': 'MONTIJO',
    'OLIVENZA': 'OLIVENZA',
    'VILLAFRANCA DE LOS BARROS': 'VILLAFRANCA DE LOS BARROS',
    'JEREZ DE LOS CABALLEROS': 'JEREZ DE LOS CABALLEROS',
    'LLERENA': 'LLERENA',
    'AZUAGA': 'AZUAGA',
    'GUARENA': 'GUAREÑA',
    'CASTUERA': 'CASTUERA',
    'HERVAS': 'HERVAS',
    'JARAIZ DE LA VERA': 'JARAIZ DE LA VERA',
    'TALAYUELA': 'TALAYUELA',
    'MORALEJA': 'MORALEJA',
    'VALENCIA DE ALCANTARA': 'VALENCIA DE ALCANTARA',
    'ALCANTARA': 'ALCANTARA',
    'ARROYO DE LA LUZ': 'ARROYO DE LA LUZ',
    'CASAR DE CACERES': 'CASAR DE CACERES',
    'MALPARTIDA DE CACERES': 'MALPARTIDA DE CACERES',
    'MALPARTIDA DE PLASENCIA': 'MALPARTIDA DE PLASENCIA',
    'SIERRA DE FUENTES': 'SIERRA DE FUENTES',
    'TORREORGAZ': 'TORREORGAZ',
    'SANTIAGO DEL CAMPO': 'SANTIAGO DEL CAMPO',
    'ORELLANA LA VIEJA': 'ORELLANA LA VIEJA',
    'VALVERDE DE MERIDA': 'VALVERDE DE MERIDA',
    'CASAS DE DON PEDRO': 'CASAS DE DON PEDRO',
    'PUEBLA DE LA CALZADA': 'PUEBLA DE LA CALZADA',
    'MONTANCHEZ': 'MONTANCHEZ',
    'BEJAR': 'BEJAR',
    'SALAMANCA': 'SALAMANCA',
    'MADRID': 'MADRID',
    'SEVILLA': 'SEVILLA',
  };
  if (aliases[c]) return aliases[c];
  return c;
}

function normCenterKey(s) {
  return stripAccentsUpper(s).replace(/[^A-Z0-9]+/g, ' ').trim();
}

function splitCenterName(rawName) {
  let clean = String(rawName ?? '').replace(/\uFEFF/g, '');
  clean = clean.replace(/\r?\n\s*\r?\n[\s\S]*$/, '');
  clean = clean.replace(
    /\b(PAGO DELEGADO|CUANDO SE INCORPORE|vacaciones pendientes|no se le puede modificar|comprobar antiguedad)[\s\S]*$/i,
    ''
  );
  const matchCentros = clean.match(/CENTROS:\s*([\s\S]+)$/i);
  if (matchCentros) clean = matchCentros[1];
  clean = clean.replace(/[\r\n]+/g, ' ');
  return clean
    .split(/\s*\+\s*|\s+-\s*/u)
    .map((p) => cleanSpace(p.replace(/^[\s,.\-]+|[\s,.\-]+$/g, '').replace(/^y\s+/i, '')))
    .filter((p) => p.length > 2);
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function main() {
  const knownCitiesSet = new Set([
    'CACERES', 'BADAJOZ', 'MERIDA', 'PLASENCIA', 'DON BENITO', 'VILLANUEVA DE LA SERENA',
    'ALMENDRALEJO', 'NAVALMORAL DE LA MATA', 'ZAFRA', 'TRUJILLO', 'CORIA', 'MIAJADAS',
    'MONTIJO', 'OLIVENZA', 'VILLAFRANCA DE LOS BARROS', 'JEREZ DE LOS CABALLEROS',
    'LLERENA', 'AZUAGA', 'GUAREÑA', 'CASTUERA', 'HERVAS', 'JARAIZ DE LA VERA',
    'TALAYUELA', 'MORALEJA', 'VALENCIA DE ALCANTARA', 'ALCANTARA', 'ARROYO DE LA LUZ',
    'CASAR DE CACERES', 'MALPARTIDA DE CACERES', 'MALPARTIDA DE PLASENCIA',
    'SIERRA DE FUENTES', 'TORREORGAZ', 'SANTIAGO DEL CAMPO', 'ORELLANA LA VIEJA',
    'VALVERDE DE MERIDA', 'CASAS DE DON PEDRO', 'PUEBLA DE LA CALZADA', 'MONTANCHEZ',
    'BEJAR', 'TALAVERA LA REAL', 'VILLAFRANCA', 'FUENTE DEL MAESTRE', 'LOS SANTOS DE MAIMONA',
    'CALAMONTE', 'ALBURQUERQUE', 'SAN VICENTE DE ALCANTARA', 'BROZAS', 'GARROVILLAS',
    'LOGROSAN', 'GUADALUPE', 'MADRIGALEJO', 'ZORITA', 'JARANDILLA DE LA VERA',
    'LOSAR DE LA VERA', 'VILLANUEVA DE LA VERA', 'MONTEHERMOSO', 'TORREJONCILLO',
    'CECLAVIN', 'ZARZA LA MAYOR', 'HOYOS', 'GATA', 'VALVERDE DEL FRESNO',
    'CAMINOMORISCO', 'PINOFRANQUEADO', 'CABEZUELA DEL VALLE', 'JERTE', 'TORNOVACAS',
    'BAÑOS DE MONTEMAYOR', 'ALDEANUEVA DEL CAMINO', 'CABEZABELLOSA', 'CARCABOSO',
    'GALISTEO', 'RIOLOBOS', 'HOLGUERA', 'CAÑAVERAL', 'HINOJAL', 'TALAVAN', 'MONROY',
    'TORREMOCHA', 'ALDEA DEL CANO', 'VALDESALOR', 'RINCON DE BALLESTEROS', 'ALISEDA',
    'MEMBRIO', 'SALORINO', 'HERRERUELA', 'VALDEFUENTES', 'TORRE DE SANTA MARIA',
    'VALDEMORALES', 'ALMOHARIN', 'ARROYOMOLINOS', 'ESCURIAL', 'CAMPO LUGAR', 'ALCOLLARIN',
    'CONQUISTA DE LA SIERRA', 'GARCIAZ', 'MADROÑERA', 'TORRECILLAS DE LA TIESA',
    'JARAICEJO', 'DELEITOSA', 'ALMARAZ', 'SAUCEDILLA', 'CASATEJADA', 'MAJADAS',
    'PERALEDA DE LA MATA', 'BOHONAL DE IBOR', 'CASTAÑAR DE IBOR', 'NAVALVILLAR DE PELA',
    'HERRERA DEL DUQUE', 'TALARRUBIAS', 'PUEBLA DE ALCOCER', 'ESPADAÑAL', 'SIRUELA',
    'CABEZA DEL BUEY', 'QUINTANA DE LA SERENA', 'CAMPANARIO', 'ZALAMEA DE LA SERENA',
    'MONTERRUBIO DE LA SERENA', 'VALLE DE LA SERENA', 'BERLANGA', 'GRANJA DE TORREHERMOSA',
    'USAGRE', 'BIENVENIDA', 'FUENTE DE CANTOS', 'MONESTERIO', 'FREGENAL DE LA SIERRA',
    'BARCARROTA', 'VALVERDE DE LEGANES', 'TALAVERA DE LA REINA', 'CIUDAD RODRIGO',
  ]);

  // Mapa centro -> localidad del trabajador en PERSONAL ADARVE.csv
  const centerToWorkerCity = new Map();

  if (fs.existsSync(PERSONAL_CSV)) {
    const raw = fs.readFileSync(PERSONAL_CSV, 'utf8').replace(/^\uFEFF/, '');
    const rows = parseCsv(raw, ';');
    const headers = rows[0].map((h) => stripAccentsUpper(h));
    const idxLoc = headers.indexOf('LOCALIDAD');
    const idxCentro = headers.indexOf('CENTRO DE TRABAJO');

    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      if (r.length === 1 && cleanSpace(r[0]) === '') continue;
      const locRaw = idxLoc !== -1 ? cleanCityName(r[idxLoc]) : '';
      if (locRaw && locRaw.length >= 3) {
        knownCitiesSet.add(locRaw);
      }
      if (locRaw && idxCentro !== -1 && r[idxCentro]) {
        const parts = splitCenterName(r[idxCentro]);
        for (const p of parts) {
          const k = normCenterKey(p);
          if (k && !centerToWorkerCity.has(k)) {
            centerToWorkerCity.set(k, locRaw);
          }
        }
      }
    }
  }

  // Ordenar ciudades de más larga a más corta para evitar falsos positivos parciales
  // Evitar palabras muy cortas o ambiguas que sean nombres de calle en Cáceres (ej. SALAMANCA, MADRID, SEVILLA, CORIA si es "C/ SALAMANCA")
  const streetAmbiguous = new Set(['SALAMANCA', 'MADRID', 'SEVILLA', 'VALENCIA', 'TOLEDO', 'AVILA', 'LEON', 'BURGOS', 'SORIA', 'SEGOVIA', 'ZAMORA', 'PALENCIA', 'VALLADOLID', 'GRANADA', 'MALAGA', 'CADIZ', 'HUELVA', 'CORDOBA', 'JAEN', 'ALMERIA', 'MURCIA', 'ALICANTE', 'BILBAO', 'OVIEDO', 'LUGO', 'VIGO']);

  const cityMatchers = [...knownCitiesSet]
    .filter((c) => c.length >= 4 && !streetAmbiguous.has(c))
    .sort((a, b) => b.length - a.length)
    .map((city) => ({
      city,
      rx: new RegExp(`(?<![A-Z0-9])${escapeRegex(stripAccentsUpper(city))}(?![A-Z0-9])`, 'i'),
    }));

  const db = new DatabaseSync(SQLITE_PATH);
  const missingRows = db
    .prepare("SELECT id_centro, nombre_centro, direccion, numero_ruta FROM centros_trabajo WHERE ciudad IS NULL OR TRIM(ciudad) = '' OR UPPER(TRIM(ciudad)) = 'N/A'")
    .all();

  const updateStmt = db.prepare('UPDATE centros_trabajo SET ciudad = ? WHERE id_centro = ?');

  let matchedByName = 0;
  let matchedByWorker = 0;
  let assignedDefaultCaceres = 0;

  db.exec('BEGIN TRANSACTION');
  try {
    for (const row of missingRows) {
      const text = stripAccentsUpper(`${row.nombre_centro || ''} ${row.direccion || ''}`);
      let city = null;

      // 1. Buscar ciudad explícita en el nombre/dirección del centro
      for (const m of cityMatchers) {
        if (m.rx.test(text)) {
          city = m.city;
          matchedByName++;
          break;
        }
      }

      // 2. Si no aparece ciudad en el nombre, usar localidad del trabajador asociado en PERSONAL ADARVE.csv
      if (!city) {
        const k = normCenterKey(row.nombre_centro);
        const workerCity = centerToWorkerCity.get(k);
        if (workerCity) {
          city = workerCity;
          matchedByWorker++;
        }
      }

      // 3. Fallback por defecto: CACERES (sede principal y rutas urbanas de Cáceres)
      if (!city) {
        city = 'CACERES';
        assignedDefaultCaceres++;
      }

      updateStmt.run(city, row.id_centro);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const stillMissing = db
    .prepare("SELECT COUNT(*) as c FROM centros_trabajo WHERE ciudad IS NULL OR TRIM(ciudad) = '' OR UPPER(TRIM(ciudad)) = 'N/A'")
    .get().c;
  const topCities = db
    .prepare('SELECT ciudad, COUNT(*) as c FROM centros_trabajo GROUP BY ciudad ORDER BY c DESC LIMIT 15')
    .all();
  const distinctCities = db
    .prepare('SELECT COUNT(DISTINCT ciudad) as c FROM centros_trabajo')
    .get().c;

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
    updated_total: missingRows.length,
    matched_by_center_name: matchedByName,
    matched_by_worker_localidad: matchedByWorker,
    assigned_default_caceres: assignedDefaultCaceres,
    still_missing_city: stillMissing,
    distinct_cities: distinctCities,
    top_cities: topCities,
    seed_data_synced: seedSynced,
  }, null, 2));
}

main();
