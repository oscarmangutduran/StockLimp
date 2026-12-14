<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\Vacacion;
use App\Services\ExtremaduraHolidayService;
use Carbon\Carbon;

class VacacionController extends Controller
{
    private function holidayService(): ExtremaduraHolidayService
    {
        return new ExtremaduraHolidayService();
    }

    private function calcularDiasLaborables($fechaInicio, $fechaFin, ?int $userId = null)
    {
        $inicio = Carbon::parse($fechaInicio);
        $fin = Carbon::parse($fechaFin);
        $service = $this->holidayService();
        $holidaysByYear = [];

        $diasLaborables = 0;
        $current = $inicio->copy();

        while ($current->lte($fin)) {
            if ($current->isWeekday()) {
                $yr = $current->year;
                if (!isset($holidaysByYear[$yr])) {
                    $holidaysByYear[$yr] = $service->getHolidaysForYear($yr, $userId);
                }
                if (!isset($holidaysByYear[$yr][$current->toDateString()])) {
                    $diasLaborables++;
                }
            }
            $current->addDay();
        }

        return $diasLaborables;
    }

    private const MAX_DIAS_ANIO = 3;
    private const MAX_DIAS_TRIMESTRE = 1;

    private function getDiasGastados($id_user, $anio = null, $excludeId = null)
    {
        $anioObjetivo = $anio ?? Carbon::now()->year;
        
        $query = Vacacion::where('id_user', $id_user)
            ->whereIn('estado', ['pendiente', 'aprobada'])
            ->whereYear('fecha_inicio', $anioObjetivo);

        if ($excludeId !== null) {
            $query->where('id_vacacion', '!=', $excludeId);
        }

        $vacaciones = $query->get();
            
        $diasGastados = 0;
        foreach ($vacaciones as $vac) {
            $diasGastados += $this->calcularDiasLaborables($vac->fecha_inicio, $vac->fecha_fin, (int) $id_user);
        }
        
        return $diasGastados;
    }

    private function getDiasGastadosTrimestre($id_user, $anio, $trimestre, $excludeId = null)
    {
        $mesInicio = (($trimestre - 1) * 3) + 1;
        $inicioTrimestre = Carbon::create($anio, $mesInicio, 1)->startOfDay();
        $finTrimestre = $inicioTrimestre->copy()->addMonths(3)->subDay()->endOfDay();

        $query = Vacacion::where('id_user', $id_user)
            ->whereIn('estado', ['pendiente', 'aprobada'])
            ->whereBetween('fecha_inicio', [$inicioTrimestre->toDateString(), $finTrimestre->toDateString()]);

        if ($excludeId !== null) {
            $query->where('id_vacacion', '!=', $excludeId);
        }

        $vacaciones = $query->get();
        $dias = 0;
        foreach ($vacaciones as $vac) {
            $dias += $this->calcularDiasLaborables($vac->fecha_inicio, $vac->fecha_fin, (int) $id_user);
        }

        return $dias;
    }

    /**
     * Devuelve los festivos nacionales, autonómicos (Extremadura) y locales aplicables al usuario.
     */
    public function festivos(Request $request)
    {
        $idUser = $request->query('id_user') ? (int) $request->query('id_user') : null;
        $anioBase = (int) $request->query('anio', Carbon::now()->year);
        $service = $this->holidayService();

        $festivos = array_merge(
            $service->getHolidaysForYear($anioBase, $idUser),
            $service->getHolidaysForYear($anioBase + 1, $idUser)
        );

        return response()->json([
            'success' => true,
            'comunidad' => 'Extremadura',
            'festivos' => $festivos,
        ]);
    }

    public function diasDisponibles(Request $request)
    {
        $id_user = $request->query('id_user');
        if (!$id_user) return response()->json(['success' => false, 'message' => 'Falta id_user'], 400);

        $diasGastados = $this->getDiasGastados($id_user);
        $diasDisponibles = max(0, self::MAX_DIAS_ANIO - $diasGastados);

        return response()->json([
            'success' => true,
            'dias_totales' => self::MAX_DIAS_ANIO,
            'max_por_trimestre' => self::MAX_DIAS_TRIMESTRE,
            'dias_gastados' => $diasGastados,
            'dias_disponibles' => $diasDisponibles,
        ]);
    }

    public function solicitar(Request $request)
    {
        $request->validate([
            'id_user' => 'required|exists:users,id_user',
            'fecha_inicio' => 'required|date',
            'fecha_fin' => 'required|date|after_or_equal:fecha_inicio',
            'comentarios' => 'nullable|string'
        ]);

        $inicio = Carbon::parse($request->fecha_inicio);
        $fin = Carbon::parse($request->fecha_fin);

        if (!$inicio->isSameDay($fin)) {
            return response()->json([
                'success' => false,
                'message' => 'Solo puedes solicitar 1 día laborable de asuntos propios por solicitud (máximo 1 día por trimestre).'
            ], 400);
        }

        if (!$inicio->isWeekday()) {
            return response()->json([
                'success' => false,
                'message' => 'No puedes solicitar un fin de semana como día de asuntos propios.'
            ], 400);
        }

        $festivo = $this->holidayService()->getHolidayInfo($inicio, (int) $request->id_user);
        if ($festivo) {
            return response()->json([
                'success' => false,
                'message' => "El {$inicio->format('d/m/Y')} es festivo {$festivo['ambito']} ({$festivo['nombre']}), por lo que no cuenta como vacaciones ni puede solicitarse como día de asuntos propios."
            ], 400);
        }

        $diasNuevos = $this->calcularDiasLaborables($request->fecha_inicio, $request->fecha_fin, (int) $request->id_user);
        if ($diasNuevos !== 1) {
            return response()->json([
                'success' => false,
                'message' => 'Solo puedes solicitar 1 día laborable de asuntos propios por solicitud (máximo 1 día por trimestre).'
            ], 400);
        }

        $anio = $inicio->year;
        $trimestre = $inicio->quarter;

        $diasTrimestre = $this->getDiasGastadosTrimestre($request->id_user, $anio, $trimestre);
        if ($diasTrimestre + $diasNuevos > self::MAX_DIAS_TRIMESTRE) {
            return response()->json([
                'success' => false,
                'message' => "Ya has utilizado tu día de asuntos propios del trimestre T{$trimestre} de {$anio}. Solo se permite 1 día por trimestre."
            ], 400);
        }

        $diasGastados = $this->getDiasGastados($request->id_user, $anio);
        if ($diasGastados + $diasNuevos > self::MAX_DIAS_ANIO) {
            return response()->json([
                'success' => false,
                'message' => "Ya has consumido tus " . self::MAX_DIAS_ANIO . " días de asuntos propios disponibles para el año {$anio}."
            ], 400);
        }

        $vacacion = Vacacion::create([
            'id_user' => $request->id_user,
            'fecha_inicio' => $request->fecha_inicio,
            'fecha_fin' => $request->fecha_fin,
            'comentarios' => $request->comentarios,
            'estado' => 'pendiente'
        ]);

        $userSolicitante = \App\Models\User::find($request->id_user);
        dispatch(function () use ($vacacion, $userSolicitante) {
            try {
                $encargados = \App\Models\User::where('rol', 'encargados')->get();
                foreach ($encargados as $encargado) {
                    \Illuminate\Support\Facades\Mail::to($encargado->email)->send(new \App\Mail\VacationRequestedMail($vacacion, $userSolicitante));
                }
            } catch (\Exception $e) {
                \Illuminate\Support\Facades\Log::error("Error enviando correo de vacaciones: " . $e->getMessage());
            }
        })->afterResponse();

        return response()->json(['success' => true, 'vacacion' => $vacacion]);
    }

    public function misVacaciones(Request $request)
    {
        $id_user = $request->query('id_user');
        if (!$id_user) return response()->json(['success' => false, 'message' => 'Falta id_user'], 400);

        $vacaciones = Vacacion::where('id_user', $id_user)->orderBy('fecha_inicio', 'desc')->get();
        return response()->json(['success' => true, 'vacaciones' => $vacaciones]);
    }

    public function todas(Request $request)
    {
        $vacaciones = Vacacion::with('user')->orderBy('created_at', 'desc')->get();
        return response()->json(['success' => true, 'vacaciones' => $vacaciones]);
    }

    public function editar(Request $request, $id)
    {
        $request->validate([
            'id_user' => 'required|exists:users,id_user',
            'fecha_inicio' => 'required|date',
            'fecha_fin' => 'required|date|after_or_equal:fecha_inicio',
            'comentarios' => 'nullable|string'
        ]);

        $vacacion = Vacacion::where('id_vacacion', $id)->where('id_user', $request->id_user)->first();
        if (!$vacacion) {
            return response()->json(['success' => false, 'message' => 'No encontrada o sin permisos'], 404);
        }

        if ($vacacion->estado !== 'pendiente') {
            return response()->json(['success' => false, 'message' => 'Solo se pueden editar permisos retribuidos en estado pendiente'], 400);
        }

        $inicio = Carbon::parse($request->fecha_inicio);
        $fin = Carbon::parse($request->fecha_fin);

        if (!$inicio->isSameDay($fin)) {
            return response()->json([
                'success' => false,
                'message' => 'Solo puedes solicitar 1 día laborable de asuntos propios por solicitud (máximo 1 día por trimestre).'
            ], 400);
        }

        if (!$inicio->isWeekday()) {
            return response()->json([
                'success' => false,
                'message' => 'No puedes solicitar un fin de semana como día de asuntos propios.'
            ], 400);
        }

        $festivo = $this->holidayService()->getHolidayInfo($inicio, (int) $request->id_user);
        if ($festivo) {
            return response()->json([
                'success' => false,
                'message' => "El {$inicio->format('d/m/Y')} es festivo {$festivo['ambito']} ({$festivo['nombre']}), por lo que no cuenta como vacaciones ni puede solicitarse como día de asuntos propios."
            ], 400);
        }

        $diasNuevos = $this->calcularDiasLaborables($request->fecha_inicio, $request->fecha_fin, (int) $request->id_user);
        if ($diasNuevos !== 1) {
            return response()->json([
                'success' => false,
                'message' => 'Solo puedes solicitar 1 día laborable de asuntos propios por solicitud (máximo 1 día por trimestre).'
            ], 400);
        }

        $anio = $inicio->year;
        $trimestre = $inicio->quarter;

        $diasTrimestre = $this->getDiasGastadosTrimestre($request->id_user, $anio, $trimestre, $vacacion->id_vacacion);
        if ($diasTrimestre + $diasNuevos > self::MAX_DIAS_TRIMESTRE) {
            return response()->json([
                'success' => false,
                'message' => "Ya has utilizado tu día de asuntos propios del trimestre T{$trimestre} de {$anio}. Solo se permite 1 día por trimestre."
            ], 400);
        }

        $diasGastadosSinEsta = $this->getDiasGastados($request->id_user, $anio, $vacacion->id_vacacion);
        if ($diasGastadosSinEsta + $diasNuevos > self::MAX_DIAS_ANIO) {
            return response()->json([
                'success' => false,
                'message' => "Ya has consumido tus " . self::MAX_DIAS_ANIO . " días de asuntos propios disponibles para el año {$anio}."
            ], 400);
        }

        $vacacion->fecha_inicio = $request->fecha_inicio;
        $vacacion->fecha_fin = $request->fecha_fin;
        $vacacion->comentarios = $request->comentarios;
        $vacacion->save();

        return response()->json(['success' => true, 'vacacion' => $vacacion]);
    }

    public function pedirCancelacion(Request $request, $id)
    {
        $request->validate([
            'id_user' => 'required|exists:users,id_user'
        ]);

        $vacacion = Vacacion::where('id_vacacion', $id)->where('id_user', $request->id_user)->first();
        if (!$vacacion) {
            return response()->json(['success' => false, 'message' => 'No encontrada o sin permisos'], 404);
        }

        if ($vacacion->estado === 'pendiente') {
            $vacacion->estado = 'cancelada';
        } else if ($vacacion->estado === 'aprobada') {
            $vacacion->estado = 'solicita_cancelacion';
        } else {
            return response()->json(['success' => false, 'message' => 'No se puede cancelar en este estado'], 400);
        }
        
        $vacacion->save();

        return response()->json(['success' => true, 'vacacion' => $vacacion]);
    }

    public function cambiarEstado(Request $request, $id)
    {
        $request->validate([
            'estado' => 'required|in:aprobada,rechazada,pendiente,cancelada,solicita_cancelacion',
            'id_user_admin' => 'required|exists:users,id_user'
        ]);

        $admin = \App\Models\User::find($request->id_user_admin);
        if (!$admin || $admin->rol !== 'encargados') {
            return response()->json(['success' => false, 'message' => 'Solo el rol Encargados tiene permisos para realizar esta acción'], 403);
        }

        $vacacion = Vacacion::find($id);
        if (!$vacacion) {
            return response()->json(['success' => false, 'message' => 'No encontrada'], 404);
        }

        $vacacion->estado = $request->estado;
        $vacacion->save();

        return response()->json(['success' => true, 'vacacion' => $vacacion]);
    }
}
