<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;
use Illuminate\Database\Schema\Blueprint;
use App\Models\Baja;
use App\Models\User;
use Carbon\Carbon;

class BajaController extends Controller
{
    public function __construct()
    {
        try {
            if (!Schema::hasTable('bajas')) {
                Schema::create('bajas', function (Blueprint $table) {
                    $table->id();
                    $table->unsignedBigInteger('id_user')->index();
                    $table->date('fecha_inicio');
                    $table->date('fecha_fin');
                    $table->string('motivo', 255)->nullable();
                    $table->timestamps();
                });
            }
        } catch (\Exception $e) {
            // Ignorar si la base de datos no está disponible temporalmente
        }
    }

    private function isAdminUser($idUserAdmin): bool
    {
        if (!$idUserAdmin) return false;
        $admin = User::find($idUserAdmin);
        return $admin && in_array($admin->rol, ['admin', 'super_admin'], true);
    }

    /**
     * Obtener las bajas de un trabajador y todos los días exactos de baja en un año concreto.
     */
    public function porUsuario(Request $request, $id_user)
    {
        if (!$id_user) {
            return response()->json(['success' => false, 'message' => 'Falta id_user'], 400);
        }

        $year = (int) $request->query('year', Carbon::now()->year);
        $yearStart = Carbon::create($year, 1, 1)->startOfDay();
        $yearEnd = Carbon::create($year, 12, 31)->endOfDay();

        $bajas = Baja::where('id_user', $id_user)
            ->where('fecha_inicio', '<=', $yearEnd->toDateString())
            ->where('fecha_fin', '>=', $yearStart->toDateString())
            ->orderBy('fecha_inicio', 'desc')
            ->get();

        $diasSet = [];
        $bajasList = [];

        foreach ($bajas as $b) {
            $inicio = Carbon::parse($b->fecha_inicio)->startOfDay();
            $fin = Carbon::parse($b->fecha_fin)->startOfDay();
            $totalDiasPeriodo = $inicio->diffInDays($fin) + 1;

            $bajasList[] = [
                'id' => $b->id,
                'id_user' => $b->id_user,
                'fecha_inicio' => $inicio->format('Y-m-d'),
                'fecha_fin' => $fin->format('Y-m-d'),
                'motivo' => $b->motivo ?? '',
                'dias' => $totalDiasPeriodo,
            ];

            $cursor = $inicio->lt($yearStart) ? $yearStart->copy() : $inicio->copy();
            $limit = $fin->gt($yearEnd) ? $yearEnd->copy()->startOfDay() : $fin->copy();

            while ($cursor->lte($limit)) {
                $diasSet[$cursor->format('Y-m-d')] = true;
                $cursor->addDay();
            }
        }

        $diasBaja = array_keys($diasSet);
        sort($diasBaja);

        return response()->json([
            'success' => true,
            'year' => $year,
            'total_dias' => count($diasBaja),
            'dias_baja' => $diasBaja,
            'bajas' => $bajasList,
        ]);
    }

    /**
     * Registrar un nuevo período de baja para un trabajador (admin / super_admin).
     */
    public function store(Request $request)
    {
        if (!$this->isAdminUser($request->input('id_user_admin'))) {
            return response()->json(['success' => false, 'message' => 'No tienes permisos para registrar bajas.'], 403);
        }

        $validated = $request->validate([
            'id_user' => 'required|exists:users,id_user',
            'fecha_inicio' => 'required|date',
            'fecha_fin' => 'required|date|after_or_equal:fecha_inicio',
            'motivo' => 'nullable|string|max:255',
        ]);

        $baja = Baja::create([
            'id_user' => $validated['id_user'],
            'fecha_inicio' => Carbon::parse($validated['fecha_inicio'])->format('Y-m-d'),
            'fecha_fin' => Carbon::parse($validated['fecha_fin'])->format('Y-m-d'),
            'motivo' => $validated['motivo'] ?? null,
        ]);

        return response()->json(['success' => true, 'message' => 'Baja registrada correctamente.', 'baja' => $baja], 201);
    }

    /**
     * Eliminar un período de baja (admin / super_admin).
     */
    public function destroy(Request $request, $id)
    {
        $idUserAdmin = $request->input('id_user_admin') ?? $request->query('id_user_admin');
        if (!$this->isAdminUser($idUserAdmin)) {
            return response()->json(['success' => false, 'message' => 'No tienes permisos para eliminar bajas.'], 403);
        }

        $baja = Baja::find($id);
        if (!$baja) {
            return response()->json(['success' => false, 'message' => 'Registro de baja no encontrado.'], 404);
        }

        $baja->delete();
        return response()->json(['success' => true, 'message' => 'Baja eliminada correctamente.']);
    }
}
