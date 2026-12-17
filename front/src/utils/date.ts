/**
 * Formatea una fecha (string ISO, DD/MM/YYYY, DD-MM-YYYY o Date) al formato estándar dd-mm-aaaa.
 */
export function formatDateDDMMYYYY(
  dateInput?: string | Date | null,
  fallback = ''
): string {
  if (!dateInput) return fallback;

  if (dateInput instanceof Date) {
    if (isNaN(dateInput.getTime())) return fallback;
    const dd = String(dateInput.getDate()).padStart(2, '0');
    const mm = String(dateInput.getMonth() + 1).padStart(2, '0');
    const yyyy = dateInput.getFullYear();
    return `${dd}-${mm}-${yyyy}`;
  }

  const trimmed = String(dateInput).trim();
  if (!trimmed) return fallback;

  // Ya está en DD-MM-YYYY o DD/MM/YYYY (opcionalmente con hora)
  const dmyMatch = trimmed.match(/^(\d{2})[-/](\d{2})[-/](\d{4})/);
  if (dmyMatch) {
    return `${dmyMatch[1]}-${dmyMatch[2]}-${dmyMatch[3]}`;
  }

  // Formato ISO YYYY-MM-DD (opcionalmente con hora)
  const ymdMatch = trimmed.match(/^(\d{4})[-/](\d{2})[-/](\d{2})/);
  if (ymdMatch) {
    return `${ymdMatch[3]}-${ymdMatch[2]}-${ymdMatch[1]}`;
  }

  const parsed = new Date(trimmed.replace(' ', 'T'));
  if (!isNaN(parsed.getTime())) {
    const dd = String(parsed.getDate()).padStart(2, '0');
    const mm = String(parsed.getMonth() + 1).padStart(2, '0');
    const yyyy = parsed.getFullYear();
    return `${dd}-${mm}-${yyyy}`;
  }

  return trimmed;
}

/**
 * Formatea una fecha con hora al formato dd-mm-aaaa HH:mm (si incluye hora) o dd-mm-aaaa.
 */
export function formatDateTimeDDMMYYYY(
  dateInput?: string | Date | null,
  fallback = ''
): string {
  if (!dateInput) return fallback;
  const datePart = formatDateDDMMYYYY(dateInput, fallback);
  if (!datePart || datePart === fallback) return fallback;

  if (dateInput instanceof Date) {
    const hh = String(dateInput.getHours()).padStart(2, '0');
    const mi = String(dateInput.getMinutes()).padStart(2, '0');
    return `${datePart} ${hh}:${mi}`;
  }

  const timeMatch = String(dateInput).trim().match(/[T\s](\d{2}:\d{2})/);
  return timeMatch ? `${datePart} ${timeMatch[1]}` : datePart;
}

/**
 * Convierte una entrada dd-mm-aaaa (o dd/mm/aaaa) a YYYY-MM-DD para enviar a la API.
 * Si ya viene en YYYY-MM-DD (por ejemplo desde <input type="date"> en web), la devuelve tal cual.
 */
export function parseDateInputToISO(input: string): string {
  const trimmed = (input || '').trim();
  if (!trimmed) return '';

  const dmyMatch = trimmed.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`;
  }

  return trimmed;
}
