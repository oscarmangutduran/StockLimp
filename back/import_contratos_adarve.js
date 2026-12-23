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
  const rows = []; let row = []; let field = ''; let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false; }
      else field += ch;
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

function cleanText(v) {
  return String(v ?? '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/\uFEFF/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanEmail(v) {
  return cleanText(v).replace(/\s+/g, '').toLowerCase();
}

function parseDateES(v) {
  const s = cleanText(v);
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (!m) return null;
  let [, d, mo, y] = m;
  if (y.length === 2) y = Number(y) > 50 ? `19${y}` : `20${y}`;
  const yi = Number(y), mi = Number(mo), di = Number(d);
  if (yi < 1970 || yi > 2100 || mi < 1 || mi > 12 || di < 1 || di > 31) return null;
  return `${String(yi).padStart(4, '0')}-${String(mi).padStart(2, '0')}-${String(di).padStart(2, '0')}`;
}

function parseHours(v) {
  const s = cleanText(v).replace(',', '.');
  const m = s.match(/(\d+(?:\.\d+)?)/);
  if (!m) return null;
  const n = parseFloat(m[1]);
  if (Number.isNaN(n) || n < 0 || n > 60) return null;
  return Math.round(n * 100) / 100;
}

function normalizeContractType(v) {
  const u = cleanText(v).toUpperCase();
  if (!u) return 'Indefinido';
  if (u.includes('INDEF')) return 'Indefinido';
  if (u.includes('SUSTIT')) return 'Sustitución';
  if (u.includes('FIJO') && u.includes('DISC')) return 'Fijo Discontinuo';
  if (u.includes('FORM') || u.includes('PRACT')) return 'Formación / Prácticas';
  return 'Temporal';
}

function main() {
  const raw = fs.readFileSync(CSV_PATH, 'utf8').replace(/^\uFEFF/, '');
  const rows = parseCsv(raw, ';');
  const headers = rows[0].map((h) => cleanText(h).toUpperCase());

  const emailCols = [];
  headers.forEach((h, i) => { if (h === 'CORREO ELECTRONICO') emailCols.push(i); });

  const idxAlta = headers.indexOf('F. ALTA');
  const idxBaja = headers.indexOf('F. BAJA');
  const idxTipoCto = headers.indexOf('TIPO CTO');
  const idxJornada = headers.indexOf('JORNADA');
  const idxJornadaIni = headers.indexOf('JORNADA INICIAL');
  const idxFechaVar = headers.indexOf('FECHA VARIACION');
  const idxJornadaVar = headers.indexOf('JORNADA DE VARIACION');
  const idxTipoVar = headers.indexOf('TIPO VARIACION');

  const db = new DatabaseSync(SQLITE_PATH);
  const usersByEmail = new Map();
  for (const u of db.prepare('SELECT id_user, email FROM users').all()) {
    const em = cleanEmail(u.email);
    if (em) usersByEmail.set(em, u.id_user);
  }

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const existingContracts = new Set(db.prepare('SELECT id_user FROM contratos').all().map((r) => r.id_user));

  const insertContract = db.prepare(`
    INSERT INTO contratos (id_user, tipo_contrato, jornada_semanal, fecha_inicio, fecha_fin, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertVar = db.prepare(`
    INSERT INTO contrato_variaciones (id_contrato, id_user, tipo_variacion, jornada_anterior, jornada_nueva, diferencia_horas, fecha_efecto, observaciones, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let contractsInserted = 0;
  let variationsInserted = 0;
  let ampliaciones = 0;
  let reducciones = 0;

  db.exec('BEGIN TRANSACTION');
  try {
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      if (r.length === 1 && !r[0].trim()) continue;

      let userId = null;
      for (const eIdx of emailCols) {
        const em = cleanEmail(r[eIdx]);
        if (em && usersByEmail.has(em)) {
          userId = usersByEmail.get(em);
          break;
        }
      }
      if (!userId || existingContracts.has(userId)) continue;

      const tipoContrato = normalizeContractType(r[idxTipoCto]);
      const fechaInicio = parseDateES(r[idxAlta]);
      const fechaFin = parseDateES(r[idxBaja]);
      const jornadaActual = parseHours(r[idxJornada]);
      const jornadaIni = parseHours(r[idxJornadaIni]);

      const info = insertContract.run(
        userId,
        tipoContrato,
        jornadaActual,
        fechaInicio,
        fechaFin,
        now,
        now
      );
      const idContrato = Number(info.lastInsertRowid);
      existingContracts.add(userId);
      contractsInserted++;

      // Parse FileMaker repeating fields (\x1D) for real hour variations (ampliación / reducción)
      const fVars = String(r[idxFechaVar] ?? '').split('\x1D');
      const jVars = String(r[idxJornadaVar] ?? '').split('\x1D');
      const tVars = String(r[idxTipoVar] ?? '').split('\x1D');
      const maxLen = Math.max(fVars.length, jVars.length, tVars.length);

      let prevHours = jornadaIni ?? jornadaActual ?? 0;

      for (let k = 0; k < maxLen; k++) {
        const fStr = parseDateES(fVars[k]);
        const jNew = parseHours(jVars[k]);
        const tText = cleanText(tVars[k]);
        const tUpper = tText.toUpperCase();

        const isAmpText = tUpper.includes('AMPLIAC') || tUpper.includes('AUMENT');
        const isRedText = tUpper.includes('REDUC') || tUpper.includes('DISMIN');

        if (!fStr) continue;
        if (jNew === null && !isAmpText && !isRedText) continue;

        let tipoVar = null;
        let nueva = jNew;
        let diff = 0;

        if (nueva !== null) {
          diff = Math.round((nueva - prevHours) * 100) / 100;
          if (diff > 0) tipoVar = 'ampliacion';
          else if (diff < 0) tipoVar = 'reduccion';
          else if (isAmpText) tipoVar = 'ampliacion';
          else if (isRedText) tipoVar = 'reduccion';
        } else if (isAmpText) {
          tipoVar = 'ampliacion';
          nueva = prevHours;
        } else if (isRedText) {
          tipoVar = 'reduccion';
          nueva = prevHours;
        }

        if (!tipoVar) {
          if (nueva !== null) prevHours = nueva;
          continue;
        }

        insertVar.run(
          idContrato,
          userId,
          tipoVar,
          prevHours,
          nueva,
          diff,
          fStr,
          tText ? tText.slice(0, 500) : null,
          now,
          now
        );
        variationsInserted++;
        if (tipoVar === 'ampliacion') ampliaciones++;
        else reducciones++;

        prevHours = nueva;
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  // Sync to seed_data.json
  const seed = JSON.parse(fs.readFileSync(SEED_PATH, 'utf8'));
  seed.contratos = db.prepare('SELECT * FROM contratos ORDER BY id_contrato ASC').all();
  seed.contrato_variaciones = db.prepare('SELECT * FROM contrato_variaciones ORDER BY id_variacion ASC').all();
  fs.writeFileSync(SEED_PATH, JSON.stringify(seed, null, 2), 'utf8');

  db.close();

  console.log(JSON.stringify({
    contracts_inserted: contractsInserted,
    variations_inserted: variationsInserted,
    ampliaciones,
    reducciones,
    seed_data_synced: true,
  }, null, 2));
}

main();
