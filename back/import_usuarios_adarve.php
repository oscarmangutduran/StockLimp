<?php

declare(strict_types=1);

require __DIR__ . '/vendor/autoload.php';
$app = require __DIR__ . '/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Database\Seeders\StandardProductsSeeder;

$csvPath = realpath(__DIR__ . '/../datos_importacion/PERSONAL ADARVE.csv');
$seedPath = __DIR__ . '/database/seed_data.json';

if (!$csvPath || !file_exists($csvPath)) {
    fwrite(STDERR, "No se encontró el archivo CSV.\n");
    exit(1);
}

function cleanText(?string $value): string
{
    $s = (string) ($value ?? '');
    $s = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $s) ?? $s;
    $s = str_replace("\xEF\xBB\xBF", '', $s);
    $s = preg_replace('/\s+/u', ' ', $s) ?? $s;
    return trim($s);
}

function cleanEmail(?string $value): string
{
    $s = cleanText($value);
    $s = preg_replace('/\s+/u', '', $s) ?? $s;
    return mb_strtolower($s, 'UTF-8');
}

function normalizeCenterKey(string $value): string
{
    return mb_strtoupper(cleanText($value), 'UTF-8');
}

$handle = fopen($csvPath, 'rb');
if ($handle === false) {
    fwrite(STDERR, "No se pudo abrir el archivo CSV.\n");
    exit(1);
}

// Quitar BOM UTF-8 si existe
$bom = fread($handle, 3);
if ($bom !== "\xEF\xBB\xBF") {
    rewind($handle);
}

$headerRow = fgetcsv($handle, 0, ';', '"', '');
if ($headerRow === false) {
    fwrite(STDERR, "El CSV está vacío.\n");
    exit(1);
}

$headers = array_map(fn($h) => mb_strtoupper(cleanText((string) $h), 'UTF-8'), $headerRow);

$colTelefono = array_search('TELEFONO MOVIL', $headers, true);
$colNombre = array_search('NOMBRE', $headers, true);
$colApellidos = array_search('APELLIDOS', $headers, true);
$colDireccion = array_search('DIRECCION', $headers, true);
$colLocalidad = array_search('LOCALIDAD', $headers, true);
$colCentro = array_search('CENTRO DE TRABAJO', $headers, true);

$emailCols = [];
foreach ($headers as $idx => $h) {
    if ($h === 'CORREO ELECTRONICO') {
        $emailCols[] = $idx;
    }
}

if ($colNombre === false || empty($emailCols)) {
    fwrite(STDERR, "Faltan columnas obligatorias (NOMBRE o CORREO ELECTRONICO).\n");
    exit(1);
}

// Cache de centros existentes en BD por nombre normalizado
$centerCache = [];
foreach (DB::table('centros_trabajo')->select('id_centro', 'nombre_centro')->get() as $c) {
    $k = normalizeCenterKey((string) $c->nombre_centro);
    if ($k !== '') {
        $centerCache[$k] = (int) $c->id_centro;
    }
}

// Cache de usuarios existentes en BD por email
$existingUsersByEmail = [];
foreach (DB::table('users')->select('id_user', 'email', 'id_centro')->get() as $u) {
    $em = cleanEmail((string) $u->email);
    if ($em !== '') {
        $existingUsersByEmail[$em] = [
            'id_user' => (int) $u->id_user,
            'id_centro' => $u->id_centro !== null ? (int) $u->id_centro : null,
        ];
    }
}

$passwordHash = Hash::make('12345');
$now = date('Y-m-d H:i:s');

$stats = [
    'total_rows' => 0,
    'users_inserted' => 0,
    'users_already_existing' => 0,
    'skipped_no_email' => 0,
    'skipped_invalid_email' => 0,
    'skipped_duplicate_in_csv' => 0,
    'centers_linked' => 0,
    'centers_created' => 0,
];

$seenEmailsInCsv = [];

DB::beginTransaction();
try {
    while (($row = fgetcsv($handle, 0, ';', '"', '')) !== false) {
        if (count($row) === 1 && trim((string) $row[0]) === '') {
            continue;
        }
        $stats['total_rows']++;

        $nombre = cleanText($row[$colNombre] ?? '');
        $apellido = $colApellidos !== false ? cleanText($row[$colApellidos] ?? '') : '';
        if ($nombre === '' && $apellido === '') {
            continue;
        }

        // Buscar email válido en cualquiera de las columnas CORREO ELECTRONICO
        $email = '';
        $rawFound = '';
        foreach ($emailCols as $eIdx) {
            $candidate = cleanEmail($row[$eIdx] ?? '');
            if ($candidate !== '') {
                if ($rawFound === '') {
                    $rawFound = $candidate;
                }
                if (filter_var($candidate, FILTER_VALIDATE_EMAIL)) {
                    $email = $candidate;
                    break;
                }
            }
        }

        if ($rawFound === '') {
            $stats['skipped_no_email']++;
            continue;
        }
        if ($email === '') {
            $stats['skipped_invalid_email']++;
            continue;
        }

        if (isset($seenEmailsInCsv[$email])) {
            $stats['skipped_duplicate_in_csv']++;
            continue;
        }
        $seenEmailsInCsv[$email] = true;

        $telefono = $colTelefono !== false ? cleanText($row[$colTelefono] ?? '') : '';
        $direccion = $colDireccion !== false ? cleanText($row[$colDireccion] ?? '') : '';
        $localidad = $colLocalidad !== false ? cleanText($row[$colLocalidad] ?? '') : '';
        $centroRaw = $colCentro !== false ? (string) ($row[$colCentro] ?? '') : '';

        // Resolver centros de trabajo del operario usando la misma lógica de la app
        $cleanCentroRaw = preg_replace('/^CENTRO:\s*/iu', 'CENTROS: ', trim($centroRaw)) ?? $centroRaw;
        $centerParts = StandardProductsSeeder::splitCenterName($cleanCentroRaw);
        $centerIds = [];
        foreach ($centerParts as $part) {
            $cName = cleanText($part);
            if ($cName === '') {
                continue;
            }
            $cKey = normalizeCenterKey($cName);
            if (!isset($centerCache[$cKey])) {
                $newId = (int) DB::table('centros_trabajo')->insertGetId([
                    'nombre_centro' => $cName,
                    'direccion' => $cName,
                    'fecha_registro' => $now,
                ]);
                $centerCache[$cKey] = $newId;
                $stats['centers_created']++;
            }
            $centerIds[] = $centerCache[$cKey];
        }
        $centerIds = array_values(array_unique($centerIds));
        $firstCenterId = $centerIds[0] ?? null;

        if (isset($existingUsersByEmail[$email])) {
            $userId = $existingUsersByEmail[$email]['id_user'];
            $stats['users_already_existing']++;
            if ($firstCenterId !== null && $existingUsersByEmail[$email]['id_centro'] === null) {
                DB::table('users')->where('id_user', $userId)->update(['id_centro' => $firstCenterId]);
                $existingUsersByEmail[$email]['id_centro'] = $firstCenterId;
            }
        } else {
            $userId = (int) DB::table('users')->insertGetId([
                'nombre' => mb_substr($nombre, 0, 100, 'UTF-8'),
                'apellido' => $apellido !== '' ? mb_substr($apellido, 0, 255, 'UTF-8') : null,
                'email' => mb_substr($email, 0, 100, 'UTF-8'),
                'telefono' => $telefono !== '' ? mb_substr($telefono, 0, 255, 'UTF-8') : null,
                'direccion' => $direccion !== '' ? mb_substr($direccion, 0, 255, 'UTF-8') : ($localidad !== '' ? mb_substr($localidad, 0, 255, 'UTF-8') : null),
                'password_hash' => $passwordHash,
                'rol' => 'usuario', // Valor interno de Operario en StockLimp
                'estado' => 'activo',
                'id_centro' => $firstCenterId,
                'fecha_creacion' => $now,
                'solicita_restablecimiento' => 0,
            ]);
            $existingUsersByEmail[$email] = ['id_user' => $userId, 'id_centro' => $firstCenterId];
            $stats['users_inserted']++;
        }

        foreach ($centerIds as $cid) {
            $inserted = DB::table('centro_user')->insertOrIgnore([
                'id_user' => $userId,
                'id_centro' => $cid,
            ]);
            if ($inserted) {
                $stats['centers_linked']++;
            }
        }
    }

    DB::commit();
} catch (Throwable $e) {
    DB::rollBack();
    fclose($handle);
    fwrite(STDERR, "Error: " . $e->getMessage() . "\n");
    exit(1);
}

fclose($handle);

// Sincronizar seed_data.json
$seedSynced = false;
if (file_exists($seedPath)) {
    $seed = json_decode((string) file_get_contents($seedPath), true);
    if (is_array($seed)) {
        $seed['centros_trabajo'] = DB::table('centros_trabajo')->orderBy('id_centro')->get()->map(fn($r) => (array) $r)->all();
        $seed['users'] = DB::table('users')->orderBy('id_user')->get()->map(fn($r) => (array) $r)->all();
        $seed['centro_user'] = DB::table('centro_user')->orderBy('id')->get()->map(fn($r) => (array) $r)->all();
        file_put_contents($seedPath, json_encode($seed, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
        $seedSynced = true;
    }
}

$stats['total_users_in_db'] = DB::table('users')->count();
$stats['total_centro_user_in_db'] = DB::table('centro_user')->count();
$stats['seed_data_synced'] = $seedSynced;

echo json_encode($stats, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE) . PHP_EOL;
