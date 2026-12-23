<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        $dataFile = database_path('seed_data.json');
        if (!file_exists($dataFile)) {
            $this->command->info("seed_data.json not found, skipping seeder.");
            return;
        }

        $data = json_decode(file_get_contents($dataFile), true);

        // Si ya hay usuarios y centros, sincronizamos centros, usuarios, asignaciones y productos faltantes
        if (DB::table('users')->count() > 0 && DB::table('centros_trabajo')->count() > 0) {
            $normalizeCenter = static fn($name) => mb_strtoupper(
                trim(preg_replace('/\s+/u', ' ', (string) $name)),
                'UTF-8'
            );

            // 1. Sincronizar centros de trabajo nuevos y numero_ruta desde seed_data.json
            $seedCentroIdToDbId = [];
            if (!empty($data['centros_trabajo']) && Schema::hasTable('centros_trabajo')) {
                $centerColumns = array_flip(Schema::getColumnListing('centros_trabajo'));
                $existingCenters = DB::table('centros_trabajo')
                    ->select('id_centro', 'nombre_centro', 'ciudad')
                    ->get();

                $existingByNormName = [];
                $existingCityById = [];
                foreach ($existingCenters as $existing) {
                    $norm = $normalizeCenter($existing->nombre_centro);
                    if ($norm !== '') {
                        $existingByNormName[$norm] = (int) $existing->id_centro;
                        $existingCityById[(int) $existing->id_centro] = trim((string) ($existing->ciudad ?? ''));
                    }
                }

                $centersToInsert = [];
                foreach ($data['centros_trabajo'] as $row) {
                    $rawName = trim(preg_replace('/\s+/u', ' ', (string) ($row['nombre_centro'] ?? '')));
                    if ($rawName === '') {
                        continue;
                    }
                    $norm = $normalizeCenter($rawName);

                    if (isset($existingByNormName[$norm])) {
                        $existingId = $existingByNormName[$norm];
                        if ($existingId > 0) {
                            $updates = [];
                            if (isset($row['numero_ruta']) && $row['numero_ruta'] !== null) {
                                $updates['numero_ruta'] = $row['numero_ruta'];
                            }
                            $seedCity = trim((string) ($row['ciudad'] ?? ''));
                            $currentCity = $existingCityById[$existingId] ?? '';
                            if ($seedCity !== '' && ($currentCity === '' || strtoupper($currentCity) === 'N/A')) {
                                $updates['ciudad'] = $seedCity;
                                $existingCityById[$existingId] = $seedCity;
                            }
                            if (!empty($updates)) {
                                DB::table('centros_trabajo')
                                    ->where('id_centro', $existingId)
                                    ->update($updates);
                            }
                        }
                        continue;
                    }

                    $filtered = array_intersect_key($row, $centerColumns);
                    unset($filtered['id_centro']);
                    $filtered['nombre_centro'] = $rawName;
                    $centersToInsert[] = $filtered;
                    $existingByNormName[$norm] = 0;
                }

                if (!empty($centersToInsert)) {
                    $this->command->info("Syncing " . count($centersToInsert) . " missing work centers from seed_data.json...");
                    foreach (array_chunk($centersToInsert, 100) as $chunk) {
                        DB::table('centros_trabajo')->insert($chunk);
                    }
                }

                // Reconstruir mapa seed id_centro -> db id_centro real
                $dbCenterByNorm = [];
                foreach (DB::table('centros_trabajo')->select('id_centro', 'nombre_centro')->get() as $c) {
                    $norm = $normalizeCenter($c->nombre_centro);
                    if ($norm !== '') {
                        $dbCenterByNorm[$norm] = (int) $c->id_centro;
                    }
                }
                foreach ($data['centros_trabajo'] as $row) {
                    if (!isset($row['id_centro'])) {
                        continue;
                    }
                    $norm = $normalizeCenter($row['nombre_centro'] ?? '');
                    if ($norm !== '' && isset($dbCenterByNorm[$norm])) {
                        $seedCentroIdToDbId[(int) $row['id_centro']] = $dbCenterByNorm[$norm];
                    }
                }
            }

            // 2. Sincronizar usuarios faltantes de seed_data.json por email
            if (!empty($data['users']) && Schema::hasTable('users')) {
                $columns = array_flip(Schema::getColumnListing('users'));
                $existingEmails = DB::table('users')
                    ->pluck('email')
                    ->map(fn($e) => strtolower(trim((string) $e)))
                    ->flip()
                    ->all();

                $toInsert = [];
                foreach ($data['users'] as $row) {
                    $email = strtolower(trim((string) ($row['email'] ?? '')));
                    if ($email === '' || isset($existingEmails[$email])) {
                        continue;
                    }
                    $filtered = array_intersect_key($row, $columns);
                    unset($filtered['id_user']);
                    if (isset($filtered['id_centro']) && $filtered['id_centro'] !== null) {
                        $seedCid = (int) $filtered['id_centro'];
                        $filtered['id_centro'] = $seedCentroIdToDbId[$seedCid] ?? null;
                    }
                    $toInsert[] = $filtered;
                    $existingEmails[$email] = true;
                }

                if (!empty($toInsert)) {
                    $this->command->info("Syncing " . count($toInsert) . " missing users from seed_data.json...");
                    foreach (array_chunk($toInsert, 100) as $chunk) {
                        DB::table('users')->insert($chunk);
                    }
                }

                // Sincronizar tabla pivote centro_user mapeando por email y nombre de centro
                if (!empty($data['centro_user']) && Schema::hasTable('centro_user')) {
                    $seedUserIdToEmail = [];
                    foreach ($data['users'] as $uRow) {
                        if (isset($uRow['id_user']) && !empty($uRow['email'])) {
                            $seedUserIdToEmail[(int) $uRow['id_user']] = strtolower(trim((string) $uRow['email']));
                        }
                    }

                    $dbUserIdByEmail = [];
                    foreach (DB::table('users')->select('id_user', 'email')->get() as $u) {
                        $em = strtolower(trim((string) $u->email));
                        if ($em !== '') {
                            $dbUserIdByEmail[$em] = (int) $u->id_user;
                        }
                    }

                    $existingPivots = [];
                    foreach (DB::table('centro_user')->select('id_user', 'id_centro')->get() as $ep) {
                        $existingPivots[((int) $ep->id_user) . ':' . ((int) $ep->id_centro)] = true;
                    }

                    $pivotRows = [];
                    foreach ($data['centro_user'] as $pivot) {
                        $seedUid = isset($pivot['id_user']) ? (int) $pivot['id_user'] : 0;
                        $seedCid = isset($pivot['id_centro']) ? (int) $pivot['id_centro'] : 0;
                        $email = $seedUserIdToEmail[$seedUid] ?? null;
                        $realUid = $email !== null ? ($dbUserIdByEmail[$email] ?? null) : null;
                        $realCid = $seedCentroIdToDbId[$seedCid] ?? null;
                        if ($realUid !== null && $realCid !== null) {
                            $pairKey = $realUid . ':' . $realCid;
                            if (!isset($existingPivots[$pairKey])) {
                                $pivotRows[] = ['id_user' => $realUid, 'id_centro' => $realCid];
                                $existingPivots[$pairKey] = true;
                            }
                        }
                    }

                    if (!empty($pivotRows)) {
                        $this->command->info("Syncing " . count($pivotRows) . " missing centro_user links from seed_data.json...");
                        foreach (array_chunk($pivotRows, 200) as $chunk) {
                            DB::table('centro_user')->insertOrIgnore($chunk);
                        }
                    }
                }

                // Asegurar que operario@adarvelimpiezas.net tenga su centro asignado si estaba en null
                $operario = DB::table('users')->whereRaw('LOWER(TRIM(email)) = ?', ['operario@adarvelimpiezas.net'])->first();
                if ($operario && empty($operario->id_centro) && DB::table('centros_trabajo')->where('id_centro', 3)->exists()) {
                    DB::table('users')->where('id_user', $operario->id_user)->update(['id_centro' => 3]);
                    if (Schema::hasTable('centro_user') && !DB::table('centro_user')->where('id_user', $operario->id_user)->where('id_centro', 3)->exists()) {
                        DB::table('centro_user')->insert(['id_user' => $operario->id_user, 'id_centro' => 3]);
                    }
                }
            }

            $this->call(StandardProductsSeeder::class);

            // 3. Sincronizar contratos y variaciones faltantes desde seed_data.json por email
            if (!empty($data['contratos']) && Schema::hasTable('contratos')) {
                $seedUserIdToEmail = [];
                foreach (($data['users'] ?? []) as $uRow) {
                    if (isset($uRow['id_user']) && !empty($uRow['email'])) {
                        $seedUserIdToEmail[(int) $uRow['id_user']] = strtolower(trim((string) $uRow['email']));
                    }
                }
                $dbUserIdByEmail = [];
                foreach (DB::table('users')->select('id_user', 'email')->get() as $u) {
                    $em = strtolower(trim((string) $u->email));
                    if ($em !== '') {
                        $dbUserIdByEmail[$em] = (int) $u->id_user;
                    }
                }

                $existingContractUserIds = DB::table('contratos')->pluck('id_user')->map(fn($id) => (int) $id)->flip()->all();
                $contractCols = array_flip(Schema::getColumnListing('contratos'));
                $seedContractIdToDbId = [];

                foreach ($data['contratos'] as $cRow) {
                    $seedUid = (int) ($cRow['id_user'] ?? 0);
                    $email = $seedUserIdToEmail[$seedUid] ?? null;
                    $realUid = $email !== null ? ($dbUserIdByEmail[$email] ?? null) : null;
                    if ($realUid === null) {
                        continue;
                    }
                    if (!isset($existingContractUserIds[$realUid])) {
                        $filtered = array_intersect_key($cRow, $contractCols);
                        unset($filtered['id_contrato']);
                        $filtered['id_user'] = $realUid;
                        $newCid = (int) DB::table('contratos')->insertGetId($filtered);
                        $existingContractUserIds[$realUid] = true;
                        if (isset($cRow['id_contrato'])) {
                            $seedContractIdToDbId[(int) $cRow['id_contrato']] = $newCid;
                        }
                    }
                }

                if (!empty($data['contrato_variaciones']) && Schema::hasTable('contrato_variaciones') && DB::table('contrato_variaciones')->count() === 0) {
                    $dbContractByUser = DB::table('contratos')->pluck('id_contrato', 'id_user')->all();
                    $varCols = array_flip(Schema::getColumnListing('contrato_variaciones'));
                    $varsToInsert = [];
                    foreach ($data['contrato_variaciones'] as $vRow) {
                        $seedUid = (int) ($vRow['id_user'] ?? 0);
                        $email = $seedUserIdToEmail[$seedUid] ?? null;
                        $realUid = $email !== null ? ($dbUserIdByEmail[$email] ?? null) : null;
                        $realCid = $realUid !== null ? ($dbContractByUser[$realUid] ?? null) : null;
                        if ($realUid === null || $realCid === null) {
                            continue;
                        }
                        $filtered = array_intersect_key($vRow, $varCols);
                        unset($filtered['id_variacion']);
                        $filtered['id_user'] = $realUid;
                        $filtered['id_contrato'] = (int) $realCid;
                        $varsToInsert[] = $filtered;
                    }
                    if (!empty($varsToInsert)) {
                        foreach (array_chunk($varsToInsert, 100) as $chunk) {
                            DB::table('contrato_variaciones')->insert($chunk);
                        }
                    }
                }
            }

            // Sincronizar productos nuevos agregados a seed_data.json por SKU
            if (!empty($data['productos']) && Schema::hasTable('productos')) {
                $prodColumns = array_flip(Schema::getColumnListing('productos'));
                $existingSkus = DB::table('productos')
                    ->whereNotNull('sku')
                    ->pluck('sku')
                    ->map(fn($s) => strtoupper(trim((string) $s)))
                    ->flip()
                    ->all();

                foreach ($data['productos'] as $row) {
                    $sku = strtoupper(trim((string) ($row['sku'] ?? '')));
                    if ($sku === '' || isset($existingSkus[$sku])) {
                        continue;
                    }
                    $filtered = array_intersect_key($row, $prodColumns);
                    unset($filtered['id_producto']);
                    DB::table('productos')->insert($filtered);
                    $existingSkus[$sku] = true;
                }
            }

            $this->command->info("Database sync completed.");
            return;
        }

        $this->command->info("Seeding database from seed_data.json...");

        // Desactivar temporalmente foreign keys según el driver
        $driver = DB::getDriverName();
        if ($driver === 'sqlite') {
            DB::statement('PRAGMA foreign_keys = OFF;');
        } elseif ($driver === 'mysql') {
            DB::statement('SET FOREIGN_KEY_CHECKS = 0;');
        }

        foreach ($data as $tableName => $rows) {
            if (!Schema::hasTable($tableName)) {
                continue;
            }

            if (DB::table($tableName)->count() === 0 && !empty($rows)) {
                $columns = array_flip(Schema::getColumnListing($tableName));
                $filteredRows = array_map(fn($row) => array_intersect_key($row, $columns), $rows);

                $this->command->info("Inserting " . count($filteredRows) . " rows into '$tableName'...");
                
                // Insertar en chunks de 100
                $chunks = array_chunk($filteredRows, 100);
                foreach ($chunks as $chunk) {
                    DB::table($tableName)->insert($chunk);
                }
            }
        }

        if ($driver === 'sqlite') {
            DB::statement('PRAGMA foreign_keys = ON;');
        } elseif ($driver === 'mysql') {
            DB::statement('SET FOREIGN_KEY_CHECKS = 1;');
        }

        // Sembrar productos estándar para pedidos
        $this->call(StandardProductsSeeder::class);

        $this->command->info("Seeding completed successfully!");
    }
}
