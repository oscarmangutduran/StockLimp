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

        return response()->json([
            'success' => true,
            'jornada_estipulada_horas' => $jornadaHoras,
            'semanas' => $semanas,
        ]);
    }

    /**
     * Exportar el historial de trabajo de un usuario en formato CSV (compatible con Excel).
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
        $email = $user->email ?? '';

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
            }
        }

        $slug = preg_replace('/[^a-zA-Z0-9_-]+/', '_', $nombreCompleto);
        $filename = 'historial_trabajo_' . trim($slug, '_') . '.csv';

        $callback = function () use ($nombreCompleto, $email, $fechaDesde, $fechaHasta, $jornadaHoras, $jornadaSegundos, $porSemana, $fichajes, $formatDuration) {
            $out = fopen('php://output', 'w');
            // BOM UTF-8 para que Excel muestre tildes y ñ correctamente
            fwrite($out, "\xEF\xBB\xBF");

            fputcsv($out, ['HISTORIAL DE TRABAJO'], ';');
            fputcsv($out, ['Trabajador', $nombreCompleto], ';');
            fputcsv($out, ['Email', $email], ';');
            fputcsv($out, ['Desde', $fechaDesde ?: 'Inicio'], ';');
            fputcsv($out, ['Hasta', $fechaHasta ?: 'Actualidad'], ';');
            fputcsv($out, ['Jornada semanal estipulada (h)', $jornadaHoras], ';');
            fputcsv($out, [], ';');

            fputcsv($out, ['RESUMEN SEMANAL'], ';');
            fputcsv($out, ['Semana', 'Días trabajados', 'Fichajes', 'Horas trabajadas', 'Estado jornada'], ';');

            if (empty($porSemana)) {
                fputcsv($out, ['Sin registros en el período seleccionado'], ';');
            } else {
                foreach ($porSemana as $item) {
                    $segs = (int) $item['segundos_trabajados'];
                    fputcsv($out, [
                        $item['fecha_inicio'] . ' - ' . $item['fecha_fin'],
                        count($item['_dias']),
                        $item['num_fichajes'],
                        $formatDuration($segs),
                        $segs >= $jornadaSegundos ? 'CUMPLIDA' : 'NO CUMPLIDA',
                    ], ';');
                }
            }

            fputcsv($out, [], ';');
            fputcsv($out, ['HISTORIAL DETALLADO DE FICHAJES'], ';');
            fputcsv($out, ['Fecha', 'Hora entrada', 'Hora salida', 'Tiempo trabajado', 'Estado'], ';');

            foreach ($fichajes as $f) {
                $entrada = Carbon::parse($f->hora_entrada);
                $salidaStr = $f->hora_salida ? Carbon::parse($f->hora_salida)->format('H:i:s') : 'En curso';
                if ($f->hora_salida) {
                    $segs = max(0, $entrada->diffInSeconds(Carbon::parse($f->hora_salida)));
                } elseif (in_array($f->estado, ['trabajando', 'en_pausa'], true)) {
                    $segs = max(0, $entrada->diffInSeconds(Carbon::now()));
                } else {
                    $segs = 0;
                }

                fputcsv($out, [
                    $entrada->format('d/m/Y'),
                    $entrada->format('H:i:s'),
                    $salidaStr,
                    $formatDuration((int) $segs),
                    strtoupper((string) ($f->estado ?? 'FINALIZADO')),
                ], ';');
            }

            fclose($out);
        };

        return response()->streamDownload($callback, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Cache-Control' => 'no-store, no-cache',
        ]);
    }
}
