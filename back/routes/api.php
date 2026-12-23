<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\UserController;
use App\Http\Controllers\ProductController;
use App\Http\Controllers\OrderController;
use App\Http\Controllers\CenterController;
use App\Http\Controllers\TimeTrackingController;
use App\Http\Controllers\BajaController;
use App\Http\Controllers\VacacionController;
use App\Http\Controllers\AiChatController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\ContractController;
use App\Http\Controllers\PayrollController;

// Endpoints públicos (login, solicitud de restablecimiento, asistente IA de soporte y documentación)
Route::post('/usuarios/login', [UserController::class, 'login']);
Route::post('/usuarios/solicitar-restablecimiento', [UserController::class, 'solicitarRestablecimiento']);
Route::post('/chat', [AiChatController::class, 'chat']);
Route::post('/chat/stream', [AiChatController::class, 'chatStream']);

// Endpoint para servir los archivos de la carpeta raíz /documentación
Route::get('/documentacion/{filename}', function (\Illuminate\Http\Request $request, string $filename) {
    $safeName = basename($filename);
    $rootDocPath = base_path('../documentación/' . $safeName);
    $fallbackPath = public_path('downloads/' . $safeName);
    $filePath = file_exists($rootDocPath) ? $rootDocPath : (file_exists($fallbackPath) ? $fallbackPath : null);

    if (!$filePath) {
        return response()->json(['success' => false, 'message' => 'Documento no encontrado'], 404);
    }

    if ($request->boolean('download')) {
        return response()->download($filePath, $safeName);
    }

    return response()->file($filePath);
});

// Endpoints protegidos con token Bearer / X-Auth-Token / api_token
Route::middleware('auth.token:strict')->group(function () {
    // Lectura general para usuarios autenticados
    Route::get('/productos', [ProductController::class, 'index']);
    Route::get('/centros_trabajo', [CenterController::class, 'index']);
    Route::get('/usuarios', [UserController::class, 'index']);
    Route::get('/contratos', [ContractController::class, 'index']);
    Route::get('/contratos/{id}/documento', [ContractController::class, 'documento']);
    Route::get('/contratos/variaciones/{id}/documento', [ContractController::class, 'variacionDocumento']);
    Route::get('/nominas', [PayrollController::class, 'index']);
    Route::get('/nominas/{id}/documento', [PayrollController::class, 'documento']);

    // Perfil y sesión del usuario autenticado
    Route::post('/usuarios/update-profile', [UserController::class, 'updateProfile']);
    Route::post('/usuarios/cambiar-password-obligatorio', [UserController::class, 'cambiarPasswordObligatorio']);
    Route::post('/usuarios/logout', [UserController::class, 'logout']);
    Route::get('/usuarios/me', [UserController::class, 'me']);

    // Logística y pedidos de material (operarios, repartidores y admins)
    Route::get('/pedidos', [OrderController::class, 'index']);
    Route::post('/pedidos/multiple', [OrderController::class, 'storeMultiple']);
    Route::post('/pedidos/update-details', [OrderController::class, 'updateDetails']);
    Route::post('/pedidos/delete', [OrderController::class, 'destroy']);
    Route::get('/pedidos/exportar', [OrderController::class, 'exportarExcel']);
    Route::get('/pedidos/{id}/albaran', [OrderController::class, 'albaran']);

    // Cambio de estado de pedidos (Repartidor y Admins)
    Route::middleware('role:super_admin,admin,repartidor')->group(function () {
        Route::post('/pedidos/update', [OrderController::class, 'updateStatus']);
        Route::post('/pedidos/update-multiple', [OrderController::class, 'updateMultipleStatus']);
    });

    // Control Horario (propio usuario)
    Route::post('/fichajes/actual', [TimeTrackingController::class, 'actual']);
    Route::post('/fichajes/iniciar', [TimeTrackingController::class, 'iniciar']);
    Route::post('/fichajes/pausar', [TimeTrackingController::class, 'pausar']);
    Route::post('/fichajes/finalizar', [TimeTrackingController::class, 'finalizar']);
    Route::get('/fichajes/usuario/{id_user}', [TimeTrackingController::class, 'porUsuario']);
    Route::get('/fichajes/usuario/{id_user}/exportar', [TimeTrackingController::class, 'exportarPorUsuario']);

    // Consulta de bajas propias / usuario
    Route::get('/bajas/usuario/{id_user}', [BajaController::class, 'porUsuario']);

    // Vacaciones (propio usuario)
    Route::get('/vacaciones/festivos', [VacacionController::class, 'festivos']);
    Route::get('/vacaciones/disponibles', [VacacionController::class, 'diasDisponibles']);
    Route::post('/vacaciones', [VacacionController::class, 'solicitar']);
    Route::get('/vacaciones/mis-vacaciones', [VacacionController::class, 'misVacaciones']);
    Route::put('/vacaciones/{id}', [VacacionController::class, 'editar']);
    Route::put('/vacaciones/{id}/cancelar', [VacacionController::class, 'pedirCancelacion']);

    // Gestión de vacaciones (Admins y Encargados)
    Route::middleware('role:super_admin,admin,encargados')->group(function () {
        Route::get('/vacaciones/todas', [VacacionController::class, 'todas']);
        Route::put('/vacaciones/{id}/estado', [VacacionController::class, 'cambiarEstado']);
    });

    // Endpoints exclusivos de Administración (Super Admin y Admin)
    Route::middleware('role:super_admin,admin')->group(function () {
        // Almacén y productos (escritura y exportación)
        Route::post('/productos', [ProductController::class, 'store']);
        Route::post('/productos/update', [ProductController::class, 'update']);
        Route::post('/productos/delete', [ProductController::class, 'destroy']);
        Route::get('/productos/exportar', [ProductController::class, 'exportarExcel']);

        // Centros de trabajo (escritura)
        Route::post('/centros_trabajo', [CenterController::class, 'store']);
        Route::post('/centros_trabajo/update', [CenterController::class, 'update']);
        Route::post('/centros_trabajo/delete', [CenterController::class, 'destroy']);

        // Gestión de usuarios
        Route::post('/usuarios', [UserController::class, 'store']);
        Route::post('/usuarios/update-role', [UserController::class, 'updateRole']);
        Route::post('/usuarios/aprobar', [UserController::class, 'aprobar']);
        Route::post('/usuarios/rechazar', [UserController::class, 'rechazar']);
        Route::post('/usuarios/delete', [UserController::class, 'destroy']);
        Route::post('/usuarios/update', [UserController::class, 'update']);
        Route::post('/usuarios/enviar-restablecimiento', [UserController::class, 'enviarRestablecimiento']);
        Route::post('/usuarios/importar-excel', [UserController::class, 'importarExcel']);

        // Control Horario (administración)
        Route::post('/fichajes/admin/crear', [TimeTrackingController::class, 'adminCrear']);
        Route::put('/fichajes/admin/{id}', [TimeTrackingController::class, 'adminActualizar']);
        Route::delete('/fichajes/admin/{id}', [TimeTrackingController::class, 'adminEliminar']);

        // Bajas Médicas (administración)
        Route::post('/bajas', [BajaController::class, 'store']);
        Route::delete('/bajas/{id}', [BajaController::class, 'destroy']);

        // Contratos y Variaciones de Jornada (administración)
        Route::post('/contratos', [ContractController::class, 'store']);
        Route::delete('/contratos/{id}', [ContractController::class, 'destroy']);
        Route::post('/contratos/variaciones', [ContractController::class, 'storeVariacion']);
        Route::delete('/contratos/variaciones/{id}', [ContractController::class, 'destroyVariacion']);

        // Nóminas (administración)
        Route::post('/nominas', [PayrollController::class, 'store']);
        Route::post('/nominas/masiva', [PayrollController::class, 'storeMasiva']);
        Route::delete('/nominas/{id}', [PayrollController::class, 'destroy']);
    });

    // Notificaciones por rol
    Route::get('/notificaciones', [NotificationController::class, 'index']);
});
