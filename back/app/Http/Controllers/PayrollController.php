<?php

namespace App\Http\Controllers;

use App\Models\Nomina;
use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;

class PayrollController extends Controller
{
    private const MONTH_ORDER = [
        'Enero' => 1,
        'Febrero' => 2,
        'Marzo' => 3,
        'Abril' => 4,
        'Mayo' => 5,
        'Junio' => 6,
        'Paga Extra Verano' => 7,
        'Julio' => 8,
        'Agosto' => 9,
        'Septiembre' => 10,
        'Octubre' => 11,
        'Noviembre' => 12,
        'Diciembre' => 13,
        'Paga Extra Navidad' => 14,
    ];

    public function __construct()
    {
        $this->ensureTableExists();
    }

    private function ensureTableExists(): void
    {
        try {
            if (!Schema::hasTable('nominas')) {
                Schema::create('nominas', function (Blueprint $table) {
                    $table->id('id_nomina');
                    $table->unsignedBigInteger('id_user');
                    $table->string('mes', 40);
                    $table->unsignedTinyInteger('mes_num')->default(1);
                    $table->unsignedSmallInteger('anio');
                    $table->string('documento_path', 255)->nullable();
                    $table->string('documento_nombre', 255)->nullable();
                    $table->timestamp('descargada_at')->nullable();
                    $table->text('observaciones')->nullable();
                    $table->timestamps();
                    $table->unique(['id_user', 'anio', 'mes']);
                });
            }
        } catch (\Throwable $e) {
            // Evitar bloquear la app por errores transitorios
        }
    }

    private function getAuthUser(Request $request): ?User
    {
        return $request->user() ?? $request->attributes->get('authenticated_user');
    }

    private function monthOrder(string $mes): int
    {
        return self::MONTH_ORDER[$mes] ?? 1;
    }

    private function normalizeText(string $s): string
    {
        $s = mb_strtolower(trim($s), 'UTF-8');
        $map = ['á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'ü' => 'u', 'ñ' => 'n'];
        $s = strtr($s, $map);
        return preg_replace('/[^a-z0-9]+/', ' ', $s) ?? $s;
    }

    public function index(Request $request)
    {
        $authUser = $this->getAuthUser($request);
        if (!$authUser) {
            return response()->json(['success' => false, 'message' => 'No autenticado'], 401);
        }

        $isAdmin = in_array($authUser->rol, ['super_admin', 'admin'], true);
        $anio = (int) ($request->query('anio') ?: date('Y'));
        $mes = trim((string) ($request->query('mes') ?: 'Diciembre'));

        if (!$isAdmin) {
            $query = Nomina::where('id_user', $authUser->id_user);
            if ($request->filled('anio') && $request->query('anio') !== 'all') {
                $query->where('anio', $anio);
            }
            if ($request->filled('mes') && $request->query('mes') !== 'all') {
                $query->where('mes', $mes);
            }

            $list = $query
                ->orderByDesc('anio')
                ->orderByDesc('mes_num')
                ->orderByDesc('id_nomina')
                ->get();

            $allYear = Nomina::where('id_user', $authUser->id_user)
                ->where('anio', $anio)
                ->orderByDesc('mes_num')
                ->get();

            $latest = Nomina::where('id_user', $authUser->id_user)
                ->orderByDesc('anio')
                ->orderByDesc('mes_num')
                ->first();

            return response()->json([
                'success' => true,
                'summary' => [
                    'ultima_nomina' => $latest ? ($latest->mes . ' ' . $latest->anio) : 'Sin nóminas',
                    'ultima_fecha' => $latest?->created_at?->format('Y-m-d'),
                    'total_anio' => $allYear->count(),
                    'anio' => $anio,
                ],
                'items' => $list->map(fn(Nomina $n) => [
                    'id_nomina' => $n->id_nomina,
                    'mes' => $n->mes,
                    'anio' => $n->anio,
                    'periodo' => $n->mes . ' ' . $n->anio,
                    'documento_path' => $n->documento_path,
                    'documento_nombre' => $n->documento_nombre,
                    'fecha_subida' => $n->created_at?->format('Y-m-d'),
                    'descargada_at' => $n->descargada_at?->format('Y-m-d H:i'),
                    'es_nueva' => $n->descargada_at === null,
                    'observaciones' => $n->observaciones,
                ])->values()->all(),
            ], 200);
        }

        // Vista Admin / Super Admin
        $users = User::whereIn('rol', ['usuario', 'repartidor', 'encargados'])
            ->where('estado', '!=', 'rechazado')
            ->orderBy('nombre')
            ->orderBy('apellido')
            ->get();

        if ($mes === 'all') {
            $nominas = Nomina::with('user')
                ->where('anio', $anio)
                ->orderByDesc('mes_num')
                ->orderByDesc('id_nomina')
                ->get();

            $usersWithNomina = [];
            $items = $nominas->map(function (Nomina $n) use (&$usersWithNomina) {
                $u = $n->user;
                $usersWithNomina[(int) $n->id_user] = true;
                return [
                    'row_key' => 'n_' . $n->id_nomina,
                    'id_user' => $n->id_user,
                    'nombre' => $u ? trim(($u->nombre ?? '') . ' ' . ($u->apellido ?? '')) : ('Usuario #' . $n->id_user),
                    'email' => $u?->email ?? '',
                    'periodo' => $n->mes . ' ' . $n->anio,
                    'mes' => $n->mes,
                    'anio' => $n->anio,
                    'estado' => 'disponible',
                    'nomina' => [
                        'id_nomina' => $n->id_nomina,
                        'documento_path' => $n->documento_path,
                        'documento_nombre' => $n->documento_nombre,
                        'fecha_subida' => $n->created_at?->format('Y-m-d'),
                        'descargada_at' => $n->descargada_at?->format('Y-m-d H:i'),
                        'observaciones' => $n->observaciones,
                    ],
                ];
            })->values()->all();

            // Incluir también trabajadores sin nómina subida en ese año para que siempre aparezcan al buscar
            $pendientesAll = 0;
            foreach ($users as $u) {
                if (!isset($usersWithNomina[(int) $u->id_user])) {
                    $pendientesAll++;
                    $items[] = [
                        'row_key' => 'u_all_' . $u->id_user . '_' . $anio,
                        'id_user' => $u->id_user,
                        'nombre' => trim(($u->nombre ?? '') . ' ' . ($u->apellido ?? '')),
                        'email' => $u->email,
                        'periodo' => 'Año ' . $anio,
                        'mes' => 'Diciembre',
                        'anio' => $anio,
                        'estado' => 'pendiente',
                        'nomina' => null,
                    ];
                }
            }

            $descargadas = $nominas->whereNotNull('descargada_at')->count();

            return response()->json([
                'success' => true,
                'summary' => [
                    'periodo_label' => 'Año ' . $anio,
                    'total_operarios' => $users->count(),
                    'subidas' => $nominas->count(),
                    'pendientes' => $pendientesAll,
                    'descargadas' => $descargadas,
                ],
                'workers' => $users->map(fn(User $u) => [
                    'id_user' => $u->id_user,
                    'nombre' => trim(($u->nombre ?? '') . ' ' . ($u->apellido ?? '')),
                    'email' => $u->email,
                ])->values()->all(),
                'items' => $items,
            ], 200);
        }

        // Un mes concreto: mostrar todos los operarios (disponibles + pendientes)
        $nominasByUser = Nomina::where('anio', $anio)
            ->where('mes', $mes)
            ->get()
            ->keyBy('id_user');

        $items = [];
        $subidas = 0;
        $pendientes = 0;
        $descargadas = 0;

        foreach ($users as $u) {
            $n = $nominasByUser->get($u->id_user);
            if ($n && !empty($n->documento_path)) {
                $subidas++;
                if ($n->descargada_at !== null) {
                    $descargadas++;
                }
            } else {
                $pendientes++;
            }

            $items[] = [
                'row_key' => 'u_' . $u->id_user . '_' . $anio . '_' . $mes,
                'id_user' => $u->id_user,
                'nombre' => trim(($u->nombre ?? '') . ' ' . ($u->apellido ?? '')),
                'email' => $u->email,
                'periodo' => $mes . ' ' . $anio,
                'mes' => $mes,
                'anio' => $anio,
                'estado' => ($n && !empty($n->documento_path)) ? 'disponible' : 'pendiente',
                'nomina' => $n ? [
                    'id_nomina' => $n->id_nomina,
                    'documento_path' => $n->documento_path,
                    'documento_nombre' => $n->documento_nombre,
                    'fecha_subida' => $n->created_at?->format('Y-m-d'),
                    'descargada_at' => $n->descargada_at?->format('Y-m-d H:i'),
                    'observaciones' => $n->observaciones,
                ] : null,
            ];
        }

        return response()->json([
            'success' => true,
            'summary' => [
                'periodo_label' => $mes . ' ' . $anio,
                'total_operarios' => $users->count(),
                'subidas' => $subidas,
                'pendientes' => $pendientes,
                'descargadas' => $descargadas,
            ],
            'workers' => $users->map(fn(User $u) => [
                'id_user' => $u->id_user,
                'nombre' => trim(($u->nombre ?? '') . ' ' . ($u->apellido ?? '')),
                'email' => $u->email,
            ])->values()->all(),
            'items' => $items,
        ], 200);
    }

    private function savePdfFile($file, int $userId, int $anio, string $mes): array
    {
        $dir = public_path('uploads/nominas');
        if (!is_dir($dir)) {
            mkdir($dir, 0775, true);
        }

        $origName = $file->getClientOriginalName() ?: ("nomina_{$anio}_{$userId}.pdf");
        $safeBase = preg_replace('/[^a-zA-Z0-9._-]/', '_', pathinfo($origName, PATHINFO_FILENAME));
        $ext = strtolower($file->getClientOriginalExtension() ?: 'pdf');
        $slugMes = preg_replace('/[^a-z0-9]+/i', '_', $mes);
        $storedName = "nomina_u{$userId}_{$anio}_{$slugMes}_" . time() . '_' . substr(md5(uniqid('', true)), 0, 5) . '.' . $ext;
        $file->move($dir, $storedName);

        return [
            'path' => 'uploads/nominas/' . $storedName,
            'name' => $safeBase . '.' . $ext,
        ];
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'id_user' => 'required|integer|exists:users,id_user',
            'mes' => 'required|string|max:40',
            'anio' => 'required|integer|min:2020|max:2100',
            'observaciones' => 'nullable|string|max:1000',
            'documento' => 'required|file|mimes:pdf|max:10240',
        ]);

        $existing = Nomina::where('id_user', $validated['id_user'])
            ->where('anio', $validated['anio'])
            ->where('mes', $validated['mes'])
            ->first();

        $upload = $this->savePdfFile(
            $request->file('documento'),
            (int) $validated['id_user'],
            (int) $validated['anio'],
            $validated['mes']
        );

        if ($existing && !empty($existing->documento_path)) {
            $oldFull = public_path($existing->documento_path);
            if (is_file($oldFull)) {
                @unlink($oldFull);
            }
        }

        $nomina = Nomina::updateOrCreate(
            [
                'id_user' => $validated['id_user'],
                'anio' => $validated['anio'],
                'mes' => $validated['mes'],
            ],
            [
                'mes_num' => $this->monthOrder($validated['mes']),
                'documento_path' => $upload['path'],
                'documento_nombre' => $upload['name'],
                'observaciones' => $validated['observaciones'] ?? null,
                'descargada_at' => null,
            ]
        );

        return response()->json([
            'success' => true,
            'message' => 'Nómina guardada correctamente.',
            'nomina' => $nomina,
        ], 200);
    }

    public function storeMasiva(Request $request)
    {
        $validated = $request->validate([
            'mes' => 'required|string|max:40',
            'anio' => 'required|integer|min:2020|max:2100',
            'documentos' => 'required|array|min:1',
            'documentos.*' => 'file|mimes:pdf|max:10240',
        ]);

        $users = User::whereIn('rol', ['usuario', 'repartidor', 'encargados'])
            ->where('estado', '!=', 'rechazado')
            ->get();

        $uploaded = 0;
        $unmatched = [];

        foreach ($request->file('documentos') as $file) {
            if (!$file || !$file->isValid()) {
                continue;
            }
            $origName = $file->getClientOriginalName();
            $normFile = $this->normalizeText(pathinfo($origName, PATHINFO_FILENAME));

            $matchedUser = null;
            foreach ($users as $u) {
                $emailPrefix = $this->normalizeText(strstr((string) $u->email, '@', true) ?: (string) $u->email);
                $fullName = $this->normalizeText(trim(($u->nombre ?? '') . ' ' . ($u->apellido ?? '')));
                $tokens = array_values(array_filter(explode(' ', $fullName), fn($t) => strlen($t) >= 3));

                if ($emailPrefix !== '' && strlen($emailPrefix) >= 4 && str_contains($normFile, $emailPrefix)) {
                    $matchedUser = $u;
                    break;
                }
                if (count($tokens) >= 2) {
                    $hits = 0;
                    foreach ($tokens as $tok) {
                        if (str_contains($normFile, $tok)) {
                            $hits++;
                        }
                    }
                    if ($hits >= 2) {
                        $matchedUser = $u;
                        break;
                    }
                }
            }

            if (!$matchedUser) {
                $unmatched[] = $origName;
                continue;
            }

            $existing = Nomina::where('id_user', $matchedUser->id_user)
                ->where('anio', $validated['anio'])
                ->where('mes', $validated['mes'])
                ->first();

            $upload = $this->savePdfFile($file, (int) $matchedUser->id_user, (int) $validated['anio'], $validated['mes']);

            if ($existing && !empty($existing->documento_path)) {
                $oldFull = public_path($existing->documento_path);
                if (is_file($oldFull)) {
                    @unlink($oldFull);
                }
            }

            Nomina::updateOrCreate(
                [
                    'id_user' => $matchedUser->id_user,
                    'anio' => $validated['anio'],
                    'mes' => $validated['mes'],
                ],
                [
                    'mes_num' => $this->monthOrder($validated['mes']),
                    'documento_path' => $upload['path'],
                    'documento_nombre' => $upload['name'],
                    'descargada_at' => null,
                ]
            );
            $uploaded++;
        }

        return response()->json([
            'success' => true,
            'uploaded' => $uploaded,
            'unmatched' => $unmatched,
            'message' => $uploaded > 0
                ? "Se subieron $uploaded nóminas correctamente." . (count($unmatched) > 0 ? ' Sin coincidencia: ' . count($unmatched) . ' archivo(s).' : '')
                : 'No se pudo emparejar ningún archivo PDF con un trabajador. Incluye nombre y apellido o correo en el nombre del archivo.',
        ], 200);
    }

    public function destroy($id)
    {
        $nomina = Nomina::find($id);
        if (!$nomina) {
            return response()->json(['success' => false, 'message' => 'Nómina no encontrada.'], 404);
        }

        if (!empty($nomina->documento_path)) {
            $full = public_path($nomina->documento_path);
            if (is_file($full)) {
                @unlink($full);
            }
        }

        $nomina->delete();

        return response()->json(['success' => true, 'message' => 'Nómina eliminada correctamente.'], 200);
    }

    public function documento(Request $request, $id)
    {
        $authUser = $this->getAuthUser($request);
        $nomina = Nomina::find($id);
        if (!$nomina || empty($nomina->documento_path)) {
            return response()->json(['success' => false, 'message' => 'Nómina no encontrada.'], 404);
        }

        $isAdmin = $authUser && in_array($authUser->rol, ['super_admin', 'admin'], true);
        if (!$isAdmin && (!$authUser || (int) $authUser->id_user !== (int) $nomina->id_user)) {
            return response()->json(['success' => false, 'message' => 'No autorizado.'], 403);
        }

        // Si el propio operario la abre o descarga, registrar fecha de descarga
        if ($authUser && (int) $authUser->id_user === (int) $nomina->id_user && $nomina->descargada_at === null) {
            $nomina->descargada_at = now();
            $nomina->save();
        }

        $full = public_path($nomina->documento_path);
        if (!is_file($full)) {
            return response()->json(['success' => false, 'message' => 'Archivo PDF no disponible en el servidor.'], 404);
        }

        $filename = $nomina->documento_nombre ?: basename($full);
        if ($request->boolean('download')) {
            return response()->download($full, $filename);
        }
        return response()->file($full);
    }
}
