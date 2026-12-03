<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\Fichaje;
use Illuminate\Support\Facades\Storage;
use Carbon\Carbon;

class TimeTrackingController extends Controller
{
    // Obtener estado actual del usuario
    public function actual(Request $request)
    {
        $id_user = $request->input('id_user');
        if (!$id_user) return response()->json(['success' => false, 'message' => 'Falta id_user'], 400);

        $fichajeActivo = Fichaje::where('id_user', $id_user)
            ->whereIn('estado', ['trabajando', 'en_pausa'])
            ->orderBy('id', 'desc')
            ->first();

        $semanaInicio = Carbon::now()->startOfWeek();

        $fichajesSemanaFinalizados = Fichaje::where('id_user', $id_user)
            ->where('estado', 'finalizado')
            ->where('hora_entrada', '>=', $semanaInicio)
            ->whereNotNull('hora_salida')
            ->get();

        $segundosSemana = 0;
        foreach ($fichajesSemanaFinalizados as $f) {
            $segundosSemana += max(0, Carbon::parse($f->hora_entrada)->diffInSeconds(Carbon::parse($f->hora_salida)));
        }

        // Objetivo semanal estándar: 40 horas (144000s)
        $objetivoSemanaSegundos = 40 * 3600;

        $resumen = [
            'objetivo_semana_segundos' => $objetivoSemanaSegundos,
            'realizados_semana_segundos' => $segundosSemana,
        ];

        if ($fichajeActivo) {
            return response()->json([
                'success' => true,
                'activo' => true,
                'fichaje' => $fichajeActivo,
                'resumen' => $resumen,
            ]);
        }

        return response()->json([
            'success' => true,
            'activo' => false,
            'resumen' => $resumen,
        ]);
    }

    // Iniciar turno (Play)
    public function iniciar(Request $request)
    {
        $id_user = $request->input('id_user');
        
        // Comprobar si ya tiene uno activo
        $activo = Fichaje::where('id_user', $id_user)->whereIn('estado', ['trabajando', 'en_pausa'])->first();
        if ($activo) {
            return response()->json(['success' => false, 'message' => 'Ya hay un turno activo.']);
        }

        $fichaje = Fichaje::create([
            'id_user' => $id_user,
            'estado' => 'trabajando',
            'hora_entrada' => Carbon::now(),
        ]);

        return response()->json(['success' => true, 'fichaje' => $fichaje]);
    }

    // Pausar o reanudar turno (con comentarios y documento opcionales)
    public function pausar(Request $request)
    {
        $id_user = $request->input('id_user');
        $comentarios = $request->input('comentarios');

        $activo = Fichaje::where('id_user', $id_user)->whereIn('estado', ['trabajando', 'en_pausa'])->orderBy('id', 'desc')->first();
        if (!$activo) {
            return response()->json(['success' => false, 'message' => 'No hay turno activo para pausar o reanudar.']);
        }

        if ($request->hasFile('documento')) {
            $file = $request->file('documento');
            $filename = time() . '_' . $file->getClientOriginalName();
            $path = $file->storeAs('public/justificantes', $filename);
            $activo->documento_path = Storage::url($path);
        }

        if ($comentarios !== null && trim($comentarios) !== '') {
            $activo->comentarios = $activo->comentarios
                ? $activo->comentarios . "\n[Pausa] " . trim($comentarios)
                : '[Pausa] ' . trim($comentarios);
        }

        if ($activo->estado === 'trabajando') {
            $activo->estado = 'en_pausa';
        } else {
            $activo->estado = 'trabajando';
        }
        $activo->save();

        return response()->json(['success' => true, 'fichaje' => $activo]);
    }

    // Finalizar turno (Stop) con comentarios y documentos
    public function finalizar(Request $request)
    {
        $id_user = $request->input('id_user');
        $comentarios = $request->input('comentarios');
        
        $activo = Fichaje::where('id_user', $id_user)->whereIn('estado', ['trabajando', 'en_pausa'])->orderBy('id', 'desc')->first();
        if (!$activo) {
            return response()->json(['success' => false, 'message' => 'No hay turno activo para finalizar.']);
        }

        $documentoPath = null;
        if ($request->hasFile('documento')) {
            $file = $request->file('documento');
            $filename = time() . '_' . $file->getClientOriginalName();
            $path = $file->storeAs('public/justificantes', $filename);
            $documentoPath = Storage::url($path);
        }

        $activo->estado = 'finalizado';
        $activo->hora_salida = Carbon::now();
        $activo->comentarios = $comentarios;
        if ($documentoPath) {
            $activo->documento_path = $documentoPath;
        }
        $activo->save();

        return response()->json(['success' => true, 'fichaje' => $activo]);
    }

    /**
     * Obtener resumen semanal de horas trabajadas de un usuario.
     */
    public function porUsuario(Request $request, $id_user)
    {
        if (!$id_user) {
            return response()->json(['success' => false, 'message' => 'Falta id_user'], 400);
        }

        $query = Fichaje::where('id_user', $id_user)
            ->whereNotNull('hora_entrada')
            ->orderBy('hora_entrada', 'desc');

        if ($request->filled('fecha_desde')) {
            $query->whereDate('hora_entrada', '>=', $request->input('fecha_desde'));
        }
        if ($request->filled('fecha_hasta')) {
            $query->whereDate('hora_entrada', '<=', $request->input('fecha_hasta'));
        }

        $fichajes = $query->get();

        // Jornada semanal estipulada por defecto: 40 horas
        $jornadaHoras = (float) $request->input('jornada_horas', 40);
        $jornadaSegundos = max(0, $jornadaHoras * 3600);

        $porSemana = [];
        foreach ($fichajes as $f) {
            $entrada = Carbon::parse($f->hora_entrada);
            $inicioSemana = $entrada->copy()->startOfWeek(Carbon::MONDAY);
            $finSemana = $entrada->copy()->endOfWeek(Carbon::SUNDAY);
            $semanaKey = $inicioSemana->format('Y-m-d');
            $fechaDia = $entrada->format('Y-m-d');

            if (!isset($porSemana[$semanaKey])) {
                $porSemana[$semanaKey] = [
                    'semana_key' => $semanaKey,
                    'fecha_inicio' => $inicioSemana->format('Y-m-d'),
                    'fecha_fin' => $finSemana->format('Y-m-d'),
                    'segundos_trabajados' => 0,
                    'num_fichajes' => 0,
                    'en_curso' => false,
                    '_dias' => [],
                ];
            }

            $porSemana[$semanaKey]['num_fichajes']++;
            $porSemana[$semanaKey]['_dias'][$fechaDia] = true;

            if ($f->hora_salida) {
                $salida = Carbon::parse($f->hora_salida);
                $porSemana[$semanaKey]['segundos_trabajados'] += max(0, $entrada->diffInSeconds($salida));
            } elseif (in_array($f->estado, ['trabajando', 'en_pausa'], true)) {
                $porSemana[$semanaKey]['segundos_trabajados'] += max(0, $entrada->diffInSeconds(Carbon::now()));
                $porSemana[$semanaKey]['en_curso'] = true;
            }
        }

        $semanas = [];
        foreach ($porSemana as $item) {
            $segs = (int) $item['segundos_trabajados'];
            $semanas[] = [
                'semana_key' => $item['semana_key'],
                'fecha_inicio' => $item['fecha_inicio'],
                'fecha_fin' => $item['fecha_fin'],
                'segundos_trabajados' => $segs,
                'dias_trabajados' => count($item['_dias']),
                'num_fichajes' => $item['num_fichajes'],
                'en_curso' => $item['en_curso'],
                'cumple_jornada' => $segs >= $jornadaSegundos,
            ];
        }

        $detalleFichajes = [];
        foreach ($fichajes as $f) {
            $entrada = Carbon::parse($f->hora_entrada);
            if ($f->hora_salida) {
                $segs = max(0, $entrada->diffInSeconds(Carbon::parse($f->hora_salida)));
            } elseif (in_array($f->estado, ['trabajando', 'en_pausa'], true)) {
                $segs = max(0, $entrada->diffInSeconds(Carbon::now()));
            } else {
                $segs = 0;
            }
            $detalleFichajes[] = [
                'id' => $f->id,
                'id_user' => $f->id_user,
                'hora_entrada' => $entrada->format('Y-m-d H:i:s'),
                'hora_salida' => $f->hora_salida ? Carbon::parse($f->hora_salida)->format('Y-m-d H:i:s') : null,
                'estado' => $f->estado ?? 'finalizado',
                'comentarios' => $f->comentarios ?? '',
                'segundos' => (int) $segs,
            ];
        }

        return response()->json([
            'success' => true,
            'jornada_estipulada_horas' => $jornadaHoras,
            'semanas' => $semanas,
            'fichajes' => $detalleFichajes,
        ]);
    }

    /**
     * Verificar que quien manipula fichajes tiene rol admin o super_admin.
     */
    private function isAdminUser($idUserAdmin): bool
    {
        if (!$idUserAdmin) return false;
        $admin = \App\Models\User::find($idUserAdmin);
        return $admin && in_array($admin->rol, ['admin', 'super_admin'], true);
    }

    /**
     * Crear manualmente un fichaje de un trabajador (solo admin / super_admin).
     */
    public function adminCrear(Request $request)
    {
        if (!$this->isAdminUser($request->input('id_user_admin'))) {
            return response()->json(['success' => false, 'message' => 'No tienes permisos para manipular el control horario.'], 403);
        }

        $validated = $request->validate([
            'id_user' => 'required|exists:users,id_user',
            'hora_entrada' => 'required|date',
            'hora_salida' => 'nullable|date|after_or_equal:hora_entrada',
            'estado' => 'nullable|in:trabajando,en_pausa,finalizado',
            'comentarios' => 'nullable|string|max:1000',
        ]);

        $estado = $validated['estado'] ?? (!empty($validated['hora_salida']) ? 'finalizado' : 'trabajando');

        $fichaje = Fichaje::create([
            'id_user' => $validated['id_user'],
            'hora_entrada' => Carbon::parse($validated['hora_entrada'])->format('Y-m-d H:i:s'),
            'hora_salida' => !empty($validated['hora_salida']) ? Carbon::parse($validated['hora_salida'])->format('Y-m-d H:i:s') : null,
            'estado' => $estado,
            'comentarios' => $validated['comentarios'] ?? null,
        ]);

        return response()->json(['success' => true, 'message' => 'Fichaje creado correctamente.', 'fichaje' => $fichaje], 201);
    }

    /**
     * Editar un fichaje existente de un trabajador (solo admin / super_admin).
     */
    public function adminActualizar(Request $request, $id)
    {
        if (!$this->isAdminUser($request->input('id_user_admin'))) {
            return response()->json(['success' => false, 'message' => 'No tienes permisos para manipular el control horario.'], 403);
        }

        $fichaje = Fichaje::find($id);
        if (!$fichaje) {
            return response()->json(['success' => false, 'message' => 'Fichaje no encontrado.'], 404);
        }

        $validated = $request->validate([
            'hora_entrada' => 'required|date',
            'hora_salida' => 'nullable|date|after_or_equal:hora_entrada',
            'estado' => 'required|in:trabajando,en_pausa,finalizado',
            'comentarios' => 'nullable|string|max:1000',
        ]);

        $fichaje->hora_entrada = Carbon::parse($validated['hora_entrada'])->format('Y-m-d H:i:s');
        $fichaje->hora_salida = !empty($validated['hora_salida']) ? Carbon::parse($validated['hora_salida'])->format('Y-m-d H:i:s') : null;
        $fichaje->estado = $validated['estado'];
        $fichaje->comentarios = $validated['comentarios'] ?? null;
        $fichaje->save();

        return response()->json(['success' => true, 'message' => 'Fichaje actualizado correctamente.', 'fichaje' => $fichaje]);
    }

    /**
     * Eliminar un fichaje de un trabajador (solo admin / super_admin).
     */
    public function adminEliminar(Request $request, $id)
    {
        $idUserAdmin = $request->input('id_user_admin') ?? $request->query('id_user_admin');
        if (!$this->isAdminUser($idUserAdmin)) {
            return response()->json(['success' => false, 'message' => 'No tienes permisos para manipular el control horario.'], 403);
        }

        $fichaje = Fichaje::find($id);
        if (!$fichaje) {
            return response()->json(['success' => false, 'message' => 'Fichaje no encontrado.'], 404);
        }

        $fichaje->delete();
        return response()->json(['success' => true, 'message' => 'Fichaje eliminado correctamente.']);
    }

    /**
     * Exportar el historial de trabajo de un usuario en formato Excel (.xlsx)
     * con columnas exactas: Semana, Días, Fichajes, Horas trabajadas, Jornada.
     */
    public function exportarPorUsuario(Request $request, $id_user)
    {
        if (!$id_user) {
            return response()->json(['success' => false, 'message' => 'Falta id_user'], 400);
        }

        $user = \App\Models\User::find($id_user);
        $nombreCompleto = $user
            ? trim(($user->nombre ?? '') . ' ' . ($user->apellido ?? ''))
            : 'Usuario_' . $id_user;

        $query = Fichaje::where('id_user', $id_user)
            ->whereNotNull('hora_entrada')
            ->orderBy('hora_entrada', 'desc');

        $fechaDesde = $request->input('fecha_desde');
        $fechaHasta = $request->input('fecha_hasta');

        if (!empty($fechaDesde)) {
            $query->whereDate('hora_entrada', '>=', $fechaDesde);
        }
        if (!empty($fechaHasta)) {
            $query->whereDate('hora_entrada', '<=', $fechaHasta);
        }

        $fichajes = $query->get();

        $jornadaHoras = (float) $request->input('jornada_horas', 40);
        $jornadaSegundos = max(0, $jornadaHoras * 3600);

        $formatDuration = function (int $seconds): string {
            $h = intdiv($seconds, 3600);
            $m = intdiv($seconds % 3600, 60);
            return sprintf('%dh %02dm', $h, $m);
        };

        $porSemana = [];
        foreach ($fichajes as $f) {
            $entrada = Carbon::parse($f->hora_entrada);
            $inicioSemana = $entrada->copy()->startOfWeek(Carbon::MONDAY);
            $finSemana = $entrada->copy()->endOfWeek(Carbon::SUNDAY);
            $semanaKey = $inicioSemana->format('Y-m-d');
            $fechaDia = $entrada->format('Y-m-d');

            if (!isset($porSemana[$semanaKey])) {
                $porSemana[$semanaKey] = [
                    'fecha_inicio' => $inicioSemana->format('d/m/Y'),
                    'fecha_fin' => $finSemana->format('d/m/Y'),
                    'segundos_trabajados' => 0,
                    'num_fichajes' => 0,
                    'en_curso' => false,
                    '_dias' => [],
                ];
            }

            $porSemana[$semanaKey]['num_fichajes']++;
            $porSemana[$semanaKey]['_dias'][$fechaDia] = true;

            if ($f->hora_salida) {
                $salida = Carbon::parse($f->hora_salida);
                $porSemana[$semanaKey]['segundos_trabajados'] += max(0, $entrada->diffInSeconds($salida));
            } elseif (in_array($f->estado, ['trabajando', 'en_pausa'], true)) {
                $porSemana[$semanaKey]['segundos_trabajados'] += max(0, $entrada->diffInSeconds(Carbon::now()));
                $porSemana[$semanaKey]['en_curso'] = true;
            }
        }

        $spreadsheet = new \PhpOffice\PhpSpreadsheet\Spreadsheet();
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('Historial de Trabajo');

        // Encabezados exactos en fila 1 (una columna por cada dato)
        $jornadaLabel = 'Jornada (' . (floor($jornadaHoras) == $jornadaHoras ? (int) $jornadaHoras : $jornadaHoras) . 'h)';
        $headers = ['Semana', 'Días', 'Fichajes', 'Horas trabajadas', $jornadaLabel];
        $sheet->fromArray($headers, null, 'A1');

        $sheet->getStyle('A1:E1')->applyFromArray([
            'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF'], 'size' => 11],
            'fill' => [
                'fillType' => \PhpOffice\PhpSpreadsheet\Style\Fill::FILL_SOLID,
                'startColor' => ['rgb' => '0F766E'],
            ],
            'alignment' => [
                'horizontal' => \PhpOffice\PhpSpreadsheet\Style\Alignment::HORIZONTAL_CENTER,
                'vertical' => \PhpOffice\PhpSpreadsheet\Style\Alignment::VERTICAL_CENTER,
            ],
        ]);
        $sheet->getRowDimension(1)->setRowHeight(24);

        $rowIdx = 2;
        foreach ($porSemana as $item) {
            $segs = (int) $item['segundos_trabajados'];
            $diasCount = count($item['_dias']);
            $cumple = $segs >= $jornadaSegundos;

            $sheet->setCellValue('A' . $rowIdx, $item['fecha_inicio'] . ' - ' . $item['fecha_fin']);
            $sheet->setCellValue('B' . $rowIdx, $diasCount . ' ' . ($diasCount === 1 ? 'día' : 'días'));
            $sheet->setCellValue('C' . $rowIdx, (int) $item['num_fichajes']);
            $sheet->setCellValue('D' . $rowIdx, $formatDuration($segs) . ($item['en_curso'] ? ' (En curso)' : ''));
            $sheet->setCellValue('E' . $rowIdx, $cumple ? 'CUMPLIDA' : 'NO CUMPLIDA');

            $sheet->getStyle("A{$rowIdx}:E{$rowIdx}")->applyFromArray([
                'fill' => [
                    'fillType' => \PhpOffice\PhpSpreadsheet\Style\Fill::FILL_SOLID,
                    'startColor' => ['rgb' => $cumple ? 'DCFCE7' : 'FEE2E2'],
                ],
                'font' => [
                    'color' => ['rgb' => $cumple ? '14532D' : '7F1D1D'],
                ],
                'alignment' => [
                    'horizontal' => \PhpOffice\PhpSpreadsheet\Style\Alignment::HORIZONTAL_CENTER,
                    'vertical' => \PhpOffice\PhpSpreadsheet\Style\Alignment::VERTICAL_CENTER,
                ],
            ]);
            $rowIdx++;
        }

        // Ajustar ancho de las 5 columnas
        $sheet->getColumnDimension('A')->setWidth(26);
        $sheet->getColumnDimension('B')->setWidth(14);
        $sheet->getColumnDimension('C')->setWidth(14);
        $sheet->getColumnDimension('D')->setWidth(22);
        $sheet->getColumnDimension('E')->setWidth(18);

        $slug = preg_replace('/[^a-zA-Z0-9_-]+/', '_', $nombreCompleto);
        $filename = 'historial_trabajo_' . trim($slug, '_') . '.xlsx';

        $writer = new \PhpOffice\PhpSpreadsheet\Writer\Xlsx($spreadsheet);
        ob_start();
        $writer->save('php://output');
        $content = ob_get_clean();

        return response($content, 200, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition' => 'attachment; filename="' . $filename . '"',
            'Cache-Control' => 'no-store, no-cache',
        ]);
    }
}
