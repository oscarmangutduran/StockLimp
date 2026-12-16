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

        // Si ya hay usuarios y centros, sincronizamos los usuarios faltantes de seed_data.json por email
        if (DB::table('users')->count() > 0 && DB::table('centros_trabajo')->count() > 0) {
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
                    $toInsert[] = $filtered;
                    $existingEmails[$email] = true;
                }

                if (!empty($toInsert)) {
                    $this->command->info("Syncing " . count($toInsert) . " missing users from seed_data.json...");
                    foreach (array_chunk($toInsert, 100) as $chunk) {
                        DB::table('users')->insert($chunk);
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

            // Sincronizar numero_ruta de centros de trabajo desde seed_data.json
            if (!empty($data['centros_trabajo']) && Schema::hasTable('centros_trabajo')) {
                $centerColumns = array_flip(Schema::getColumnListing('centros_trabajo'));
                foreach ($data['centros_trabajo'] as $row) {
                    if (!isset($row['numero_ruta']) || $row['numero_ruta'] === null) {
                        continue;
                    }
                    $updated = DB::table('centros_trabajo')
                        ->where('id_centro', $row['id_centro'])
                        ->update(['numero_ruta' => $row['numero_ruta']]);

                    if ($updated === 0 && !empty($row['nombre_centro'])) {
                        $existsByName = DB::table('centros_trabajo')
                            ->where('nombre_centro', $row['nombre_centro'])
                            ->exists();
                        if ($existsByName) {
                            DB::table('centros_trabajo')
                                ->where('nombre_centro', $row['nombre_centro'])
                                ->update(['numero_ruta' => $row['numero_ruta']]);
                        } else {
                            $filtered = array_intersect_key($row, $centerColumns);
                            unset($filtered['id_centro']);
                            DB::table('centros_trabajo')->insert($filtered);
                        }
                    }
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
