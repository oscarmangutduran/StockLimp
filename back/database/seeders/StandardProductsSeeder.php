<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class StandardProductsSeeder extends Seeder
{
    public static function getStandardProducts(): array
    {
        return [
            ['nombre' => 'AMBIENTADOR CLASSIC', 'sku' => 'STD-AMBIENTADOR', 'es_toxico' => 0, 'precio_unidad' => 4.20, 'stock_actual' => 140.00, 'imagen' => 'uploads/productos/ambientador classic.webp'],
            ['nombre' => 'AMBIENTADOR ROPA LIMPIA', 'sku' => 'STD-LEJIA-DET', 'es_toxico' => 0, 'precio_unidad' => 4.20, 'stock_actual' => 120.00, 'imagen' => 'uploads/productos/ambientador ropa limpia.webp'],
            ['nombre' => 'AMONIACO', 'sku' => 'STD-AMONIACO', 'es_toxico' => 1, 'precio_unidad' => 2.10, 'stock_actual' => 100.00, 'imagen' => 'uploads/productos/amoniaco.webp'],
            ['nombre' => 'ARRIXACA', 'sku' => 'STD-ARRIXACA', 'es_toxico' => 0, 'precio_unidad' => 4.95, 'stock_actual' => 115.00, 'imagen' => 'uploads/productos/arrixaca.webp'],
            ['nombre' => 'BAYETAS MICROFIBRAS', 'sku' => 'STD-BAYETAS', 'es_toxico' => 0, 'precio_unidad' => 1.80, 'stock_actual' => 250.00, 'imagen' => 'uploads/productos/bayetas microfibras.webp'],
            ['nombre' => 'BAYETAS POLVO', 'sku' => 'STD-GAMUZA', 'es_toxico' => 0, 'precio_unidad' => 1.90, 'stock_actual' => 190.00, 'imagen' => 'uploads/productos/bayetas polvo.webp'],
            ['nombre' => 'BOLSAS', 'sku' => 'STD-BOLSAS', 'es_toxico' => 0, 'precio_unidad' => 2.20, 'stock_actual' => 350.00, 'imagen' => 'uploads/productos/bolsas.webp'],
            ['nombre' => 'CEPILLO', 'sku' => 'STD-CEPILLOS', 'es_toxico' => 0, 'precio_unidad' => 4.90, 'stock_actual' => 90.00, 'imagen' => 'uploads/productos/cepillo.webp'],
            ['nombre' => 'CUBO', 'sku' => 'STD-CUBO', 'es_toxico' => 0, 'precio_unidad' => 6.20, 'stock_actual' => 70.00, 'imagen' => 'uploads/productos/cubo.webp'],
            ['nombre' => 'ESTROPAJO', 'sku' => 'STD-ESTROPAJO', 'es_toxico' => 0, 'precio_unidad' => 1.25, 'stock_actual' => 280.00, 'imagen' => 'uploads/productos/estropajo.webp'],
            ['nombre' => 'FREGASUELO', 'sku' => 'STD-FREGASUELOS', 'es_toxico' => 0, 'precio_unidad' => 3.50, 'stock_actual' => 180.00, 'imagen' => 'uploads/productos/fregasuelo.webp'],
            ['nombre' => 'FREGONA ALGODON', 'sku' => 'STD-FREGONAS', 'es_toxico' => 0, 'precio_unidad' => 2.90, 'stock_actual' => 200.00, 'imagen' => 'uploads/productos/fregona algodon.webp'],
            ['nombre' => 'FREGONA AZUL', 'sku' => 'STD-FMICROFIBRA', 'es_toxico' => 0, 'precio_unidad' => 3.80, 'stock_actual' => 160.00, 'imagen' => 'uploads/productos/fregona azul.webp'],
            ['nombre' => 'LAVAVAJILLAS', 'sku' => 'STD-FLOTA', 'es_toxico' => 0, 'precio_unidad' => 3.95, 'stock_actual' => 95.00, 'imagen' => 'uploads/productos/lavavajillas.webp'],
            ['nombre' => 'LEJIA', 'sku' => 'STD-LEJIA', 'es_toxico' => 1, 'precio_unidad' => 1.95, 'stock_actual' => 150.00, 'imagen' => 'uploads/productos/lejia.webp'],
            ['nombre' => 'LIMPIA MUEBLES', 'sku' => 'STD-CENTELLA', 'es_toxico' => 0, 'precio_unidad' => 4.40, 'stock_actual' => 80.00, 'imagen' => 'uploads/productos/limpia muebles.webp'],
            ['nombre' => 'LIMPIACRISTALES', 'sku' => 'STD-CRISTASOL', 'es_toxico' => 0, 'precio_unidad' => 3.20, 'stock_actual' => 130.00, 'imagen' => 'uploads/productos/limpiacristales.webp'],
            ['nombre' => 'LIMPIADOR MADERA', 'sku' => 'STD-LQ-MADERA', 'es_toxico' => 0, 'precio_unidad' => 4.70, 'stock_actual' => 70.00, 'imagen' => 'uploads/productos/limpiador madera.webp'],
            ['nombre' => 'PALO', 'sku' => 'STD-PALOS', 'es_toxico' => 0, 'precio_unidad' => 2.75, 'stock_actual' => 110.00, 'imagen' => 'uploads/productos/palo.webp'],
            ['nombre' => 'PAPEL MERCHA', 'sku' => 'STD-PAPELWC', 'es_toxico' => 0, 'precio_unidad' => 6.50, 'stock_actual' => 220.00, 'imagen' => 'uploads/productos/papel mercha.webp'],
            ['nombre' => 'QUITATELARAÑAS', 'sku' => 'STD-PLUMERO', 'es_toxico' => 0, 'precio_unidad' => 3.60, 'stock_actual' => 65.00, 'imagen' => 'uploads/productos/quitatelarañas.webp'],
            ['nombre' => 'RECOGEDOR', 'sku' => 'STD-RECOGEDOR', 'es_toxico' => 0, 'precio_unidad' => 5.20, 'stock_actual' => 85.00, 'imagen' => 'uploads/productos/recogedor.webp'],
            ['nombre' => 'SACOS', 'sku' => 'STD-SACOS', 'es_toxico' => 0, 'precio_unidad' => 4.50, 'stock_actual' => 300.00, 'imagen' => 'uploads/productos/sacos.webp'],
            ['nombre' => 'SPRAYMOPA', 'sku' => 'STD-SPRAY-MOPA', 'es_toxico' => 0, 'precio_unidad' => 4.85, 'stock_actual' => 85.00, 'imagen' => 'uploads/productos/spraymopa.webp'],
            ['nombre' => 'SUPER BRILLO', 'sku' => 'STD-SUPERBRILLO', 'es_toxico' => 0, 'precio_unidad' => 5.80, 'stock_actual' => 75.00, 'imagen' => 'uploads/productos/super brillo.webp'],
        ];
    }

    public static function splitCenterName(string $rawName): array
    {
        $clean = preg_replace('/\r?\n\s*\r?\n.*$/s', '', $rawName);
        $clean = preg_replace('/\b(PAGO DELEGADO|CUANDO SE INCORPORE|vacaciones pendientes|no se le puede modificar|comprobar antiguedad).*$/iu', '', $clean);
        if (preg_match('/CENTROS:\s*(.+)$/is', $clean, $m)) {
            $clean = $m[1];
        }
        $clean = str_replace(["\r", "\n"], ' ', $clean);
        $rawParts = preg_split('/\s*\+\s*|\s+-\s*/u', $clean);
        $parts = [];
        foreach ($rawParts as $part) {
            $p = trim($part, " \t\n\r\0\x0B,.-");
            $p = preg_replace('/^y\s+/iu', '', $p);
            $p = trim($p);
            if (mb_strlen($p) > 2) {
                $parts[] = $p;
            }
        }
        return array_values(array_unique($parts));
    }

    public static function ensureCentersSplit(): void
    {
        try {
            if (!Schema::hasTable('centros_trabajo') || !Schema::hasTable('centro_user') || !Schema::hasTable('users')) {
                return;
            }

            $combinedCenters = DB::table('centros_trabajo')
                ->where('nombre_centro', 'like', '%+%')
                ->orWhere('nombre_centro', 'like', '% - %')
                ->get();

            if ($combinedCenters->isEmpty()) {
                return;
            }

            foreach ($combinedCenters as $c) {
                $parts = self::splitCenterName($c->nombre_centro);
                if (count($parts) <= 1) {
                    if (!empty($parts[0]) && $parts[0] !== $c->nombre_centro) {
                        DB::table('centros_trabajo')->where('id_centro', $c->id_centro)->update([
                            'nombre_centro' => $parts[0],
                            'direccion' => $parts[0],
                        ]);
                    }
                    continue;
                }

                // Usuarios asignados a este centro originalmente
                $directUsers = DB::table('users')->where('id_centro', $c->id_centro)->pluck('id_user')->toArray();
                $pivotUsers = DB::table('centro_user')->where('id_centro', $c->id_centro)->pluck('id_user')->toArray();
                $userIds = array_values(array_unique(array_merge($directUsers, $pivotUsers)));

                // Actualizar el primer centro sobre el ID original
                $firstPart = $parts[0];
                DB::table('centros_trabajo')->where('id_centro', $c->id_centro)->update([
                    'nombre_centro' => $firstPart,
                    'direccion' => $firstPart,
                ]);

                foreach ($userIds as $uid) {
                    $exists = DB::table('centro_user')
                        ->where('id_user', $uid)
                        ->where('id_centro', $c->id_centro)
                        ->exists();
                    if (!$exists) {
                        DB::table('centro_user')->insert([
                            'id_user' => $uid,
                            'id_centro' => $c->id_centro,
                        ]);
                    }
                }

                // Crear o vincular cada centro adicional por separado
                for ($i = 1; $i < count($parts); $i++) {
                    $partName = $parts[$i];
                    $existingCenter = DB::table('centros_trabajo')
                        ->where('nombre_centro', $partName)
                        ->first();

                    if ($existingCenter) {
                        $targetCentroId = $existingCenter->id_centro;
                    } else {
                        $targetCentroId = DB::table('centros_trabajo')->insertGetId([
                            'nombre_centro' => $partName,
                            'direccion' => $partName,
                            'ciudad' => $c->ciudad ?? 'Cáceres',
                            'numero_ruta' => $c->numero_ruta ?? null,
                            'fecha_registro' => $c->fecha_registro ?? now(),
                        ]);
                    }

                    foreach ($userIds as $uid) {
                        $exists = DB::table('centro_user')
                            ->where('id_user', $uid)
                            ->where('id_centro', $targetCentroId)
                            ->exists();
                        if (!$exists) {
                            DB::table('centro_user')->insert([
                                'id_user' => $uid,
                                'id_centro' => $targetCentroId,
                            ]);
                        }
                    }
                }
            }
        } catch (\Exception $e) {
            // Ignorar errores temporales de conexión
        }
    }

    public static function ensureSeeded(): void
    {
        self::ensureCentersSplit();

        try {
            if (!Schema::hasTable('productos')) {
                return;
            }

            if (!Schema::hasColumn('productos', 'es_estandar_pedido')) {
                Schema::table('productos', function ($table) {
                    $table->boolean('es_estandar_pedido')->default(0)->nullable();
                });
            }

            if (!Schema::hasColumn('productos', 'imagen')) {
                Schema::table('productos', function ($table) {
                    $table->string('imagen')->nullable();
                });
            }

            $readyCount = DB::table('productos')
                ->where('es_estandar_pedido', 1)
                ->whereIn('nombre', ['AMBIENTADOR CLASSIC', 'BAYETAS MICROFIBRAS', 'QUITATELARAÑAS'])
                ->count();

            $hasLatestImgs = DB::table('productos')
                ->where('sku', 'STD-FREGONAS')
                ->where('imagen', 'uploads/productos/fregona algodon.webp')
                ->exists();

            $totalStd = DB::table('productos')->where('es_estandar_pedido', 1)->count();

            if ($readyCount === 3 && $totalStd === 25 && $hasLatestImgs) {
                return;
            }

            DB::table('productos')->update(['es_estandar_pedido' => 0]);

            foreach (self::getStandardProducts() as $p) {
                $existing = DB::table('productos')
                    ->where('sku', $p['sku'])
                    ->orWhere('nombre', $p['nombre'])
                    ->first();

                if ($existing) {
                    DB::table('productos')->where('id_producto', $existing->id_producto)->update([
                        'nombre' => $p['nombre'],
                        'sku' => $p['sku'],
                        'es_estandar_pedido' => 1,
                        'es_toxico' => $p['es_toxico'],
                        'precio_unidad' => $p['precio_unidad'],
                        'stock_actual' => $p['stock_actual'],
                        'imagen' => $p['imagen'],
                    ]);
                } else {
                    DB::table('productos')->insert([
                        'nombre' => $p['nombre'],
                        'sku' => $p['sku'],
                        'es_estandar_pedido' => 1,
                        'es_toxico' => $p['es_toxico'],
                        'precio_unidad' => $p['precio_unidad'],
                        'stock_actual' => $p['stock_actual'],
                        'imagen' => $p['imagen'],
                        'fecha_registro' => now(),
                    ]);
                }
            }
        } catch (\Exception $e) {
            // Ignorar errores de conexión temporal
        }
    }

    public function run(): void
    {
        self::ensureSeeded();
    }
}
