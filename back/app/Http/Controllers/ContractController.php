<?php

namespace App\Http\Controllers;

use App\Models\Contrato;
use App\Models\ContratoVariacion;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;
use Illuminate\Database\Schema\Blueprint;

class ContractController extends Controller
{
    public function __construct()
    {
        $this->ensureTablesExist();
    }

    private function ensureTablesExist(): void
    {
        try {
            if (!Schema::hasTable('contratos')) {
                Schema::create('contratos', function (Blueprint $table) {
                    $table->id('id_contrato');
                    $table->unsignedBigInteger('id_user')->unique();
                    $table->string('tipo_contrato', 80)->default('Indefinido');
                    $table->decimal('jornada_semanal', 5, 2)->nullable();
                    $table->date('fecha_inicio')->nullable();
                    $table->date('fecha_fin')->nullable();
                    $table->string('documento_path', 255)->nullable();
                    $table->string('documento_nombre', 255)->nullable();
                    $table->text('observaciones')->nullable();
                    $table->timestamps();
                });
            }

            if (!Schema::hasTable('contrato_variaciones')) {
                Schema::create('contrato_variaciones', function (Blueprint $table) {
                    $table->id('id_variacion');
                    $table->unsignedBigInteger('id_contrato');
                    $table->unsignedBigInteger('id_user');
                    $table->string('tipo_variacion', 30);
                    $table->decimal('jornada_anterior', 5, 2)->nullable();
                    $table->decimal('jornada_nueva', 5, 2);
                    $table->decimal('diferencia_horas', 5, 2);
                    $table->date('fecha_efecto');
                    $table->date('fecha_fin')->nullable();
                    $table->string('documento_path', 255)->nullable();
                    $table->string('documento_nombre', 255)->nullable();
                    $table->text('observaciones')->nullable();
                    $table->timestamps();
                });
            }
        } catch (\Throwable $e) {
            // Evitar bloquear la app si hay un error transitorio
        }
    }

    private function getAuthUser(Request $request): ?User
    {
        return $request->user() ?? $request->attributes->get('authenticated_user');
    }

    private function computeContractStatus(?Contrato $contrato): string
    {
        if (!$contrato || empty($contrato->documento_path)) {
            return 'pendiente';
        }
        if (!empty($contrato->fecha_fin)) {
            try {
                $end = Carbon::parse($contrato->fecha_fin)->endOfDay();
                $now = Carbon::now();
                if ($end->isPast() || $now->diffInDays($end, false) <= 30) {
                    return 'vence_pronto';
                }
            } catch (\Throwable $e) {
                // ignore invalid date
            }
        }
        return 'vigente';
    }

    private function serializeWorkerRow(User $u, ?Contrato $contrato): array
    {
        $variaciones = $contrato
            ? $contrato->variaciones->map(fn(ContratoVariacion $v) => [
                'id_variacion' => $v->id_variacion,
                'id_contrato' => $v->id_contrato,
                'id_user' => $v->id_user,
                'tipo_variacion' => $v->tipo_variacion,
                'jornada_anterior' => $v->jornada_anterior,
                'jornada_nueva' => $v->jornada_nueva,
                'diferencia_horas' => $v->diferencia_horas,
                'fecha_efecto' => $v->fecha_efecto,
                'fecha_fin' => $v->fecha_fin,
                'documento_path' => $v->documento_path,
                'documento_nombre' => $v->documento_nombre,
                'observaciones' => $v->observaciones,
            ])->values()->all()
            : [];

        $primaryCenter = $u->centro ?? ($u->centros->first() ?? null);

        return [
            'id_user' => $u->id_user,
            'nombre' => trim(($u->nombre ?? '') . ' ' . ($u->apellido ?? '')),
            'email' => $u->email,
            'centro_principal' => $primaryCenter ? $primaryCenter->nombre : null,
            'numero_ruta' => $primaryCenter ? $primaryCenter->numero_ruta : null,
            'estado_contrato' => $this->computeContractStatus($contrato),
            'contrato' => $contrato ? [
                'id_contrato' => $contrato->id_contrato,
                'tipo_contrato' => $contrato->tipo_contrato,
                'jornada_semanal' => $contrato->jornada_semanal,
                'fecha_inicio' => $contrato->fecha_inicio,
                'fecha_fin' => $contrato->fecha_fin,
                'documento_path' => $contrato->documento_path,
                'documento_nombre' => $contrato->documento_nombre,
                'observaciones' => $contrato->observaciones,
                'updated_at' => $contrato->updated_at?->toDateTimeString(),
            ] : null,
            'variaciones' => $variaciones,
            'ultima_variacion' => $variaciones[0] ?? null,
        ];
    }

    public function index(Request $request)
    {
        $authUser = $this->getAuthUser($request);
        if (!$authUser) {
            return response()->json(['success' => false, 'message' => 'No autenticado'], 401);
        }

        $isAdmin = in_array($authUser->rol, ['super_admin', 'admin'], true);

        if (!$isAdmin) {
            $authUser->load(['centro', 'centros']);
            $contrato = Contrato::with('variaciones')->where('id_user', $authUser->id_user)->first();
            return response()->json([
                'success' => true,
                'item' => $this->serializeWorkerRow($authUser, $contrato),
            ], 200);
        }

        $users = User::with(['centro', 'centros'])
            ->whereIn('rol', ['usuario', 'repartidor', 'encargados'])
            ->where('estado', '!=', 'rechazado')
            ->orderBy('nombre')
            ->orderBy('apellido')
            ->get();

        $contractsByUser = Contrato::with('variaciones')
            ->get()
            ->keyBy('id_user');

        $items = [];
        $subidos = 0;
        $pendientes = 0;
        $ampliaciones = 0;
        $reducciones = 0;

        foreach ($users as $u) {
            $c = $contractsByUser->get($u->id_user);
            $row = $this->serializeWorkerRow($u, $c);
            $items[] = $row;

            if ($row['estado_contrato'] === 'pendiente') {
                $pendientes++;
            } else {
                $subidos++;
            }

            foreach ($row['variaciones'] as $v) {
                if ($v['tipo_variacion'] === 'ampliacion') {
                    $ampliaciones++;
                } elseif ($v['tipo_variacion'] === 'reduccion') {
                    $reducciones++;
                }
            }
        }

        return response()->json([
            'success' => true,
            'summary' => [
                'total_operarios' => count($items),
                'contratos_subidos' => $subidos,
                'variaciones_total' => $ampliaciones + $reducciones,
                'ampliaciones' => $ampliaciones,
                'reducciones' => $reducciones,
                'pendientes' => $pendientes,
            ],
            'items' => $items,
        ], 200);
    }

    private function savePdfUpload(Request $request, string $prefix): ?array
    {
        if (!$request->hasFile('documento')) {
            return null;
        }
        $file = $request->file('documento');
        if (!$file || !$file->isValid()) {
            return null;
        }

        $dir = public_path('uploads/contratos');
        if (!is_dir($dir)) {
            mkdir($dir, 0775, true);
        }

        $origName = $file->getClientOriginalName() ?: ($prefix . '.pdf');
        $safeBase = preg_replace('/[^a-zA-Z0-9._-]/', '_', pathinfo($origName, PATHINFO_FILENAME));
        $ext = strtolower($file->getClientOriginalExtension() ?: 'pdf');
        $storedName = $prefix . '_' . time() . '_' . substr(md5(uniqid('', true)), 0, 6) . '.' . $ext;
        $file->move($dir, $storedName);

        return [
            'path' => 'uploads/contratos/' . $storedName,
            'name' => $safeBase . '.' . $ext,
        ];
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'id_user' => 'required|integer|exists:users,id_user',
            'tipo_contrato' => 'required|string|max:80',
            'jornada_semanal' => 'nullable|numeric|min:0|max:60',
            'fecha_inicio' => 'nullable|date',
            'fecha_fin' => 'nullable|date',
            'observaciones' => 'nullable|string|max:2000',
            'documento' => 'nullable|file|mimes:pdf|max:10240',
        ]);

        $existing = Contrato::where('id_user', $validated['id_user'])->first();
        $upload = $this->savePdfUpload($request, 'contrato_u' . $validated['id_user']);

        if ($upload && $existing && !empty($existing->documento_path)) {
            $oldFull = public_path($existing->documento_path);
            if (is_file($oldFull)) {
                @unlink($oldFull);
            }
        }

        $contrato = Contrato::updateOrCreate(
            ['id_user' => $validated['id_user']],
            [
                'tipo_contrato' => $validated['tipo_contrato'],
                'jornada_semanal' => $validated['jornada_semanal'] ?? ($existing?->jornada_semanal),
                'fecha_inicio' => $validated['fecha_inicio'] ?? ($existing?->fecha_inicio),
                'fecha_fin' => $request->has('fecha_fin') ? ($validated['fecha_fin'] ?: null) : ($existing?->fecha_fin),
                'observaciones' => $validated['observaciones'] ?? ($existing?->observaciones),
                'documento_path' => $upload ? $upload['path'] : ($existing?->documento_path),
                'documento_nombre' => $upload ? $upload['name'] : ($existing?->documento_nombre),
            ]
        );

        return response()->json([
            'success' => true,
            'message' => 'Contrato guardado correctamente.',
            'contrato' => $contrato->load('variaciones'),
        ], 200);
    }

    public function storeVariacion(Request $request)
    {
        $validated = $request->validate([
            'id_user' => 'required|integer|exists:users,id_user',
            'tipo_variacion' => 'required|in:ampliacion,reduccion',
            'jornada_anterior' => 'nullable|numeric|min:0|max:60',
            'jornada_nueva' => 'required|numeric|min:0|max:60',
            'fecha_efecto' => 'required|date',
            'fecha_fin' => 'nullable|date',
            'observaciones' => 'nullable|string|max:2000',
            'documento' => 'nullable|file|mimes:pdf|max:10240',
        ]);

        $contrato = Contrato::firstOrCreate(
            ['id_user' => $validated['id_user']],
            [
                'tipo_contrato' => 'Indefinido',
                'jornada_semanal' => $validated['jornada_anterior'] ?? $validated['jornada_nueva'],
            ]
        );

        $anterior = $validated['jornada_anterior'] !== null
            ? (float) $validated['jornada_anterior']
            : (float) ($contrato->jornada_semanal ?? 0);
        $nueva = (float) $validated['jornada_nueva'];
        $diff = round($nueva - $anterior, 2);

        $upload = $this->savePdfUpload($request, 'variacion_u' . $validated['id_user']);

        $variacion = ContratoVariacion::create([
            'id_contrato' => $contrato->id_contrato,
            'id_user' => $validated['id_user'],
            'tipo_variacion' => $validated['tipo_variacion'],
            'jornada_anterior' => $anterior,
            'jornada_nueva' => $nueva,
            'diferencia_horas' => $diff,
            'fecha_efecto' => $validated['fecha_efecto'],
            'fecha_fin' => $validated['fecha_fin'] ?? null,
            'documento_path' => $upload ? $upload['path'] : null,
            'documento_nombre' => $upload ? $upload['name'] : null,
            'observaciones' => $validated['observaciones'] ?? null,
        ]);

        // Actualizar la jornada vigente del contrato con la nueva jornada
        $contrato->jornada_semanal = $nueva;
        $contrato->save();

        return response()->json([
            'success' => true,
            'message' => 'Variación de contrato registrada correctamente.',
            'variacion' => $variacion,
            'contrato' => $contrato->load('variaciones'),
        ], 201);
    }

    public function destroy($id)
    {
        $contrato = Contrato::find($id);
        if (!$contrato) {
            return response()->json(['success' => false, 'message' => 'Contrato no encontrado.'], 404);
        }

        if (!empty($contrato->documento_path)) {
            $full = public_path($contrato->documento_path);
            if (is_file($full)) {
                @unlink($full);
            }
        }

        foreach ($contrato->variaciones as $v) {
            if (!empty($v->documento_path)) {
                $vFull = public_path($v->documento_path);
                if (is_file($vFull)) {
                    @unlink($vFull);
                }
            }
        }

        $contrato->delete();

        return response()->json(['success' => true, 'message' => 'Contrato eliminado correctamente.'], 200);
    }

    public function destroyVariacion($id)
    {
        $variacion = ContratoVariacion::find($id);
        if (!$variacion) {
            return response()->json(['success' => false, 'message' => 'Variación no encontrada.'], 404);
        }

        if (!empty($variacion->documento_path)) {
            $full = public_path($variacion->documento_path);
            if (is_file($full)) {
                @unlink($full);
            }
        }

        $variacion->delete();

        return response()->json(['success' => true, 'message' => 'Variación eliminada correctamente.'], 200);
    }

    public function documento(Request $request, $id)
    {
        $authUser = $this->getAuthUser($request);
        $contrato = Contrato::find($id);
        if (!$contrato || empty($contrato->documento_path)) {
            return response()->json(['success' => false, 'message' => 'Documento no encontrado.'], 404);
        }

        $isAdmin = $authUser && in_array($authUser->rol, ['super_admin', 'admin'], true);
        if (!$isAdmin && (!$authUser || (int) $authUser->id_user !== (int) $contrato->id_user)) {
            return response()->json(['success' => false, 'message' => 'No autorizado.'], 403);
        }

        $full = public_path($contrato->documento_path);
        if (!is_file($full)) {
            return response()->json(['success' => false, 'message' => 'Archivo PDF no disponible en el servidor.'], 404);
        }

        $filename = $contrato->documento_nombre ?: basename($full);
        if ($request->boolean('download')) {
            return response()->download($full, $filename);
        }
        return response()->file($full);
    }

    public function variacionDocumento(Request $request, $id)
    {
        $authUser = $this->getAuthUser($request);
        $variacion = ContratoVariacion::find($id);
        if (!$variacion || empty($variacion->documento_path)) {
            return response()->json(['success' => false, 'message' => 'Anexo no encontrado.'], 404);
        }

        $isAdmin = $authUser && in_array($authUser->rol, ['super_admin', 'admin'], true);
        if (!$isAdmin && (!$authUser || (int) $authUser->id_user !== (int) $variacion->id_user)) {
            return response()->json(['success' => false, 'message' => 'No autorizado.'], 403);
        }

        $full = public_path($variacion->documento_path);
        if (!is_file($full)) {
            return response()->json(['success' => false, 'message' => 'Archivo PDF no disponible en el servidor.'], 404);
        }

        $filename = $variacion->documento_nombre ?: basename($full);
        if ($request->boolean('download')) {
            return response()->download($full, $filename);
        }
        return response()->file($full);
    }
}
