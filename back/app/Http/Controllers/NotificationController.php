<?php

namespace App\Http\Controllers;

use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use App\Models\Vacacion;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    /**
     * Devuelve las notificaciones activas relevantes para el usuario según su rol.
     */
    public function index(Request $request)
    {
        $idUser = $request->query('id_user');
        if (!$idUser) {
            return response()->json(['success' => false, 'message' => 'Falta id_user'], 400);
        }

        $user = User::find($idUser);
        if (!$user) {
            return response()->json(['success' => false, 'message' => 'Usuario no encontrado'], 404);
        }

        $rol = strtolower(trim((string) $user->rol));
        $notifications = [];

        if ($rol === 'super_admin' || $rol === 'admin') {
            // 1. Usuarios pendientes de aprobación
            $pendientesAlta = User::where('estado', 'pendiente')->orderBy('id_user', 'desc')->take(10)->get();
            foreach ($pendientesAlta as $u) {
                $notifications[] = [
                    'id' => "user_pend_{$u->id_user}",
                    'tipo' => 'usuario',
                    'titulo' => 'Usuario pendiente de alta',
                    'mensaje' => trim("{$u->nombre} {$u->apellido}") . " ({$u->email}) espera aprobación.",
                    'fecha' => (string) ($u->fecha_creacion ?? ''),
                    'tab' => 'control',
                ];
            }

            // 2. Solicitudes de restablecimiento de contraseña
            $resets = User::where('solicita_restablecimiento', 1)->orderBy('id_user', 'desc')->take(10)->get();
            foreach ($resets as $u) {
                $notifications[] = [
                    'id' => "user_reset_{$u->id_user}",
                    'tipo' => 'usuario',
                    'titulo' => 'Restablecimiento de contraseña',
                    'mensaje' => trim("{$u->nombre} {$u->apellido}") . " ha solicitado restablecer su contraseña.",
                    'fecha' => (string) ($u->fecha_creacion ?? ''),
                    'tab' => 'control',
                ];
            }

            // 3. Pedidos pendientes
            $pedidosPend = Order::with(['usuario', 'centro'])
                ->where('estado', 'PENDIENTE')
                ->orderBy('id_pedido', 'desc')
                ->take(10)
                ->get();
            foreach ($pedidosPend as $p) {
                $op = $p->usuario ? trim($p->usuario->nombre . ' ' . ($p->usuario->apellido ?? '')) : 'Operario';
                $centro = $p->centro ? $p->centro->nombre : 'Sin centro';
                $notifications[] = [
                    'id' => "adm_ped_{$p->id_pedido}_{$p->estado}",
                    'tipo' => 'pedido',
                    'titulo' => "Pedido #{$p->id_pedido} pendiente",
                    'mensaje' => "{$op} · {$centro}",
                    'fecha' => (string) ($p->fecha_creacion ?? ''),
                    'tab' => 'pedidos',
                ];
            }

            // 4. Productos con stock bajo
            $lowStock = Product::where('stock_actual', '<=', 10)->orderBy('stock_actual', 'asc')->take(8)->get();
            foreach ($lowStock as $prod) {
                $notifications[] = [
                    'id' => "low_stock_{$prod->id_producto}_" . (int) $prod->stock_actual,
                    'tipo' => 'stock',
                    'titulo' => 'Stock bajo en inventario',
                    'mensaje' => "{$prod->nombre}: quedan " . (int) $prod->stock_actual . " uds.",
                    'fecha' => (string) ($prod->fecha_registro ?? ''),
                    'tab' => 'productos',
                ];
            }
        } elseif ($rol === 'repartidor') {
            $pedidosActivos = Order::with(['usuario', 'centro'])
                ->whereIn('estado', ['PENDIENTE', 'EN_PREPARACION'])
                ->orderBy('id_pedido', 'desc')
                ->take(20)
                ->get();
            foreach ($pedidosActivos as $p) {
                $op = $p->usuario ? trim($p->usuario->nombre . ' ' . ($p->usuario->apellido ?? '')) : 'Operario';
                $centro = $p->centro ? $p->centro->nombre : 'Sin centro asignado';
                $ruta = $p->centro && $p->centro->numero_ruta !== null ? "Ruta {$p->centro->numero_ruta} · " : '';
                $estadoLabel = $p->estado === 'EN_PREPARACION' ? 'En preparación' : 'Pendiente';
                $notifications[] = [
                    'id' => "rep_ped_{$p->id_pedido}_{$p->estado}",
                    'tipo' => 'pedido',
                    'titulo' => "Pedido #{$p->id_pedido} ({$estadoLabel})",
                    'mensaje' => "{$ruta}{$centro} · {$op}",
                    'fecha' => (string) ($p->fecha_creacion ?? ''),
                    'tab' => 'pedidos',
                ];
            }
        } elseif ($rol === 'encargados') {
            $pendientesVac = Vacacion::with('user')
                ->whereIn('estado', ['pendiente', 'solicita_cancelacion'])
                ->orderBy('created_at', 'desc')
                ->take(20)
                ->get();
            foreach ($pendientesVac as $v) {
                $emp = $v->user ? trim($v->user->nombre . ' ' . ($v->user->apellido ?? '')) : 'Trabajador';
                $isCancel = $v->estado === 'solicita_cancelacion';
                $fechaInicioFmt = $v->fecha_inicio;
                try {
                    $fechaInicioFmt = \Carbon\Carbon::parse($v->fecha_inicio)->format('d-m-Y');
                } catch (\Exception $e) {
                }
                $notifications[] = [
                    'id' => "enc_vac_{$v->id_vacacion}_{$v->estado}",
                    'tipo' => 'vacacion',
                    'titulo' => $isCancel ? 'Solicitud de cancelación de permiso' : 'Nueva solicitud de permiso retribuido',
                    'mensaje' => "{$emp} · Fecha: {$fechaInicioFmt}",
                    'fecha' => (string) ($v->updated_at ?? $v->created_at ?? ''),
                    'tab' => 'vacaciones',
                ];
            }
        }

        // Notificaciones personales (para todos los operarios y también si cualquier rol tiene sus propios pedidos/permisos)
        if ($rol === 'usuario') {
            $misPedidos = Order::with('centro')
                ->where('id_user', $user->id_user)
                ->orderBy('id_pedido', 'desc')
                ->take(10)
                ->get();
            foreach ($misPedidos as $p) {
                $centro = $p->centro ? $p->centro->nombre : 'Sin centro';
                $estadoLbl = $p->estado === 'EN_PREPARACION' ? 'EN PREPARACIÓN' : $p->estado;
                $notifications[] = [
                    'id' => "usr_ped_{$p->id_pedido}_{$p->estado}",
                    'tipo' => 'pedido',
                    'titulo' => "Pedido #{$p->id_pedido}: {$estadoLbl}",
                    'mensaje' => "Centro: {$centro}",
                    'fecha' => (string) ($p->fecha_creacion ?? ''),
                    'tab' => 'pedidos',
                ];
            }
        }

        // Resoluciones de permisos retribuidos del propio usuario (si no es encargados)
        if ($rol !== 'encargados') {
            $misPermisos = Vacacion::where('id_user', $user->id_user)
                ->whereIn('estado', ['aprobada', 'rechazada', 'cancelada'])
                ->orderBy('updated_at', 'desc')
                ->take(8)
                ->get();
            foreach ($misPermisos as $v) {
                $fechaInicioFmt = $v->fecha_inicio;
                try {
                    $fechaInicioFmt = \Carbon\Carbon::parse($v->fecha_inicio)->format('d-m-Y');
                } catch (\Exception $e) {
                }
                $notifications[] = [
                    'id' => "usr_vac_{$v->id_vacacion}_{$v->estado}",
                    'tipo' => 'vacacion',
                    'titulo' => 'Permiso retribuido ' . strtoupper($v->estado),
                    'mensaje' => "Día solicitado: {$fechaInicioFmt}",
                    'fecha' => (string) ($v->updated_at ?? $v->created_at ?? ''),
                    'tab' => 'fichaje',
                ];
            }
        }

        return response()->json([
            'success' => true,
            'count' => count($notifications),
            'notifications' => $notifications,
        ], 200);
    }
}
