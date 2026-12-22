<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\WorkCenter;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

class CenterController extends Controller
{
    public function __construct()
    {
        // Auto-sanación de la base de datos para añadir las columnas ciudad y fecha_registro requeridas por el frontend
        \Database\Seeders\StandardProductsSeeder::ensureSeeded();
        try {
            if (Schema::hasTable('centros_trabajo')) {
                if (!Schema::hasColumn('centros_trabajo', 'ciudad')) {
                    DB::statement("ALTER TABLE centros_trabajo ADD COLUMN ciudad VARCHAR(100) DEFAULT NULL");
                }
                if (!Schema::hasColumn('centros_trabajo', 'numero_ruta')) {
                    DB::statement("ALTER TABLE centros_trabajo ADD COLUMN numero_ruta INT DEFAULT NULL");
                }
                if (!Schema::hasColumn('centros_trabajo', 'fecha_registro')) {
                    DB::statement("ALTER TABLE centros_trabajo ADD COLUMN fecha_registro TIMESTAMP DEFAULT CURRENT_TIMESTAMP");
                }
            }
        } catch (\Exception $e) {
            // Evitamos bloquear la aplicación si la base de datos no está disponible temporalmente
        }
    }

    public function index()
    {
        return response()->json(WorkCenter::with('users:id_user,nombre,apellido,email')->get(), 200);
    }

    private function syncCenterUsers(WorkCenter $center, array $userIds): void
    {
        $cleanIds = array_values(array_unique(array_map('intval', $userIds)));
        $previousIds = $center->users()->pluck('users.id_user')->map(fn($id) => (int) $id)->all();

        $center->users()->sync($cleanIds);

        // Si un usuario recién asignado no tenía centro principal, asignarle este
        if (!empty($cleanIds)) {
            DB::table('users')
                ->whereIn('id_user', $cleanIds)
                ->whereNull('id_centro')
                ->update(['id_centro' => $center->id_centro]);
        }

        // Si un usuario fue desasignado y tenía este centro como principal, reasignarlo a otro de sus centros (o null)
        $removedIds = array_diff($previousIds, $cleanIds);
        foreach ($removedIds as $removedId) {
            $hasThisAsPrimary = DB::table('users')
                ->where('id_user', $removedId)
                ->where('id_centro', $center->id_centro)
                ->exists();
            if ($hasThisAsPrimary) {
                $fallbackCentroId = DB::table('centro_user')
                    ->where('id_user', $removedId)
                    ->value('id_centro');
                DB::table('users')
                    ->where('id_user', $removedId)
                    ->update(['id_centro' => $fallbackCentroId]);
            }
        }
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'nombre' => 'required|string|max:255',
            'direccion' => 'nullable|string|max:255',
            'ciudad' => 'nullable|string|max:100',
            'numero_ruta' => 'nullable|integer|between:1,17',
            'user_ids' => 'nullable|array',
            'user_ids.*' => 'integer|exists:users,id_user',
        ]);

        $data = [
            'nombre_centro' => $validated['nombre'],
            'direccion' => $validated['direccion'] ?? null,
            'ciudad' => $validated['ciudad'] ?? null,
            'numero_ruta' => $validated['numero_ruta'] ?? null,
        ];

        $center = WorkCenter::create($data);

        if ($request->has('user_ids')) {
            $this->syncCenterUsers($center, $validated['user_ids'] ?? []);
        }

        return response()->json([
            'success' => true,
            'center' => $center->load('users:id_user,nombre,apellido,email'),
        ], 201);
    }

    public function update(Request $request)
    {
        $validated = $request->validate([
            'id_centro' => 'required|exists:centros_trabajo,id_centro',
            'nombre' => 'required|string|max:255',
            'direccion' => 'nullable|string|max:255',
            'ciudad' => 'nullable|string|max:100',
            'numero_ruta' => 'nullable|integer|between:1,17',
            'user_ids' => 'nullable|array',
            'user_ids.*' => 'integer|exists:users,id_user',
        ]);

        $center = WorkCenter::find($validated['id_centro']);

        $center->update([
            'nombre_centro' => $validated['nombre'],
            'direccion' => $validated['direccion'] ?? null,
            'ciudad' => $validated['ciudad'] ?? null,
            'numero_ruta' => $validated['numero_ruta'] ?? null,
        ]);

        if ($request->has('user_ids')) {
            $this->syncCenterUsers($center, $validated['user_ids'] ?? []);
        }

        return response()->json([
            'success' => true,
            'center' => $center->load('users:id_user,nombre,apellido,email'),
        ], 200);
    }

    public function destroy(Request $request)
    {
        $request->validate([
            'id' => 'required|exists:centros_trabajo,id_centro',
        ]);

        WorkCenter::destroy($request->id);

        return response()->json(['success' => true, 'message' => 'Centro de trabajo eliminado'], 200);
    }
}
