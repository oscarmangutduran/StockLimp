<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\Order;
use App\Models\OrderDetail;
use Illuminate\Support\Facades\DB;

use App\Http\Requests\StoreOrderRequest;
use App\Http\Requests\UpdateOrderStatusRequest;

class OrderController extends Controller
{
    public function __construct()
    {
        \Database\Seeders\StandardProductsSeeder::ensureSeeded();
    }

    public function index(Request $request)
    {
        $query = Order::with(['detalles.producto', 'usuario', 'centro']);
        
        if ($request->has('id_user')) {
            $query->where('id_user', $request->input('id_user'));
        }

        if ($request->has('id_centro')) {
            $query->where('id_centro', $request->input('id_centro'));
        }

        if ($request->has('estado') && !empty($request->input('estado'))) {
            $query->where('estado', strtoupper($request->input('estado')));
        }

        if ($request->has('search') && !empty($request->input('search'))) {
            $search = $request->input('search');
            $query->where(function ($q) use ($search) {
                $q->where('id_pedido', 'like', "%{$search}%")
                  ->orWhere('observaciones', 'like', "%{$search}%")
                  ->orWhereHas('usuario', function ($u) use ($search) {
                      $u->where('nombre', 'like', "%{$search}%");
                  })
                  ->orWhereHas('centro', function ($c) use ($search) {
                      $c->where('nombre_centro', 'like', "%{$search}%");
                  });
            });
        }

        $query->orderBy('fecha_creacion', 'desc');

        // Soporte de paginación opcional para optimizar consultas grandes
        if ($request->has('page') || $request->has('per_page')) {
            $perPage = (int) $request->input('per_page', 15);
            return response()->json($query->paginate($perPage), 200);
        }

        $pedidos = $query->get();
        return response()->json($pedidos, 200);
    }

    public function storeMultiple(StoreOrderRequest $request)
    {
        $validated = $request->validated();
        $centerId = $validated['id_centro'] ?? 1;

        // Evitar duplicar pedidos en el mismo mes y centro para el mismo usuario
        $existingThisMonth = Order::where('id_user', $validated['id_user'])
            ->where('id_centro', $centerId)
            ->where('estado', '!=', 'CANCELADO')
            ->whereYear('fecha_creacion', now()->year)
            ->whereMonth('fecha_creacion', now()->month)
            ->exists();

        if ($existingThisMonth) {
            return response()->json([
                'success' => false,
                'message' => 'Ya existe un pedido activo para este centro en el mes actual. Puedes editarlo desde el listado.',
            ], 422);
        }

        // Usamos una transacción para asegurarnos de que si falla un detalle, no se cree el pedido a medias
        DB::transaction(function () use ($validated) {
            $pedido = Order::create([
                'id_user' => $validated['id_user'],
                'id_centro' => $validated['id_centro'] ?? 1, // Centro especificado o predeterminado
                'fecha_creacion' => now()->format('Y-m-d H:i:s'),
                'estado' => 'PENDIENTE',
                'observaciones' => $validated['observaciones'] ?? null
            ]);

            if (!empty($validated['productos'])) {
                foreach ($validated['productos'] as $item) {
                    $product = \App\Models\Product::find($item['id_producto']);
                    $precio_total = $product ? ($product->precio_unidad * $item['cantidad']) : 0;

                    OrderDetail::create([
                        'id_pedido' => $pedido->id_pedido,
                        'id_producto' => $item['id_producto'],
                        'cantidad_solicitada' => $item['cantidad'],
                        'precio_total_linea' => $precio_total
                    ]);
                }
            }
        });

        return response()->json(['success' => true, 'message' => 'Pedido registrado correctamente'], 201);
    }

    public function updateStatus(UpdateOrderStatusRequest $request)
    {
        $validated = $request->validated();

        $order = Order::with('usuario', 'centro')->find($validated['id_pedido']);
        $order->update(['estado' => strtoupper($validated['estado'])]);

        // Si el usuario es de rol 'usuario', enviar correo después de enviar la respuesta
        if ($order->usuario && $order->usuario->rol === 'usuario') {
            dispatch(function () use ($order) {
                try {
                    \Illuminate\Support\Facades\Mail::to($order->usuario->email)->send(new \App\Mail\OrderStatusUpdated($order));
                } catch (\Exception $e) {
                    \Illuminate\Support\Facades\Log::error("Error enviando correo de cambio de estado: " . $e->getMessage());
                }
            })->afterResponse();
        }

        return response()->json(['success' => true, 'order' => $order], 200);
    }

    public function exportarExcel()
    {
        $raw = \Maatwebsite\Excel\Facades\Excel::raw(new \App\Exports\OrderExport, \Maatwebsite\Excel\Excel::XLSX);
        return response($raw, 200, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition' => 'attachment; filename="pedidos.xlsx"',
        ]);
    }

    public function destroy(Request $request)
    {
        $request->validate(['id_pedido' => 'required|exists:pedidos,id_pedido']);
        Order::destroy($request->id_pedido);

        return response()->json(['success' => true, 'message' => 'Pedido eliminado'], 200);
    }

    public function updateDetails(Request $request)
    {
        $request->validate([
            'id_pedido' => 'required|exists:pedidos,id_pedido',
            'id_user' => 'required|exists:users,id_user',
            'id_centro' => 'nullable|exists:centros_trabajo,id_centro',
            'productos' => 'required|array', // Array de objetos con id_producto y cantidad
            'observaciones' => 'nullable|string',
        ]);

        $user = \App\Models\User::find($request->id_user);
        if (!$user) {
            return response()->json(['success' => false, 'message' => 'Usuario no encontrado'], 404);
        }

        // Restricción de fecha del 2 al 20 para rol usuario
        if ($user->rol === 'usuario' && !$request->input('force_period')) {
            $day = (int)date('j');
            if ($day < 2 || $day > 20) {
                return response()->json([
                    'success' => false,
                    'message' => 'Solo se pueden modificar los pedidos entre los días 2 y 20 del mes en curso.'
                ], 403);
            }
        }

        $pedido = Order::find($request->id_pedido);
        if (!$pedido) {
            return response()->json(['success' => false, 'message' => 'Pedido no encontrado'], 404);
        }

        // Verificar que el pedido pertenece al usuario si es rol usuario
        if ($user->rol === 'usuario' && $pedido->id_user != $user->id_user) {
            return response()->json(['success' => false, 'message' => 'No tienes permiso para modificar este pedido.'], 403);
        }

        // Usamos una transacción para asegurarnos de que si falla un detalle, no se cree el pedido a medias
        DB::transaction(function () use ($pedido, $request) {
            // Actualizar observaciones e id_centro
            $updateData = [
                'observaciones' => $request->input('observaciones')
            ];
            if ($request->has('id_centro')) {
                $updateData['id_centro'] = $request->input('id_centro');
            }
            $pedido->update($updateData);

            // Eliminar detalles anteriores
            OrderDetail::where('id_pedido', $pedido->id_pedido)->delete();

            // Insertar nuevos detalles
            foreach ($request->productos as $item) {
                $product = \App\Models\Product::find($item['id_producto']);
                $precio_total = $product ? ($product->precio_unidad * $item['cantidad']) : 0;

                OrderDetail::create([
                    'id_pedido' => $pedido->id_pedido,
                    'id_producto' => $item['id_producto'],
                    'cantidad_solicitada' => $item['cantidad'],
                    'precio_total_linea' => $precio_total
                ]);
            }
        });

        return response()->json(['success' => true, 'message' => 'Pedido modificado correctamente'], 200);
    }

    public function updateMultipleStatus(Request $request)
    {
        $request->validate([
            'ids' => 'required|array',
            'ids.*' => 'exists:pedidos,id_pedido',
            'estado' => 'required|string'
        ]);

        $estadoUpper = strtoupper($request->estado);

        // Actualizar en base de datos
        Order::whereIn('id_pedido', $request->ids)->update(['estado' => $estadoUpper]);

        // Cargar los pedidos actualizados para enviar los correos
        $orders = Order::with('usuario', 'centro')->whereIn('id_pedido', $request->ids)->get();

        dispatch(function () use ($orders) {
            foreach ($orders as $order) {
                if ($order->usuario && $order->usuario->rol === 'usuario') {
                    try {
                        \Illuminate\Support\Facades\Mail::to($order->usuario->email)->send(new \App\Mail\OrderStatusUpdated($order));
                    } catch (\Exception $e) {
                        \Illuminate\Support\Facades\Log::error("Error enviando correo de cambio de estado masivo: " . $e->getMessage());
                    }
                }
            }
        })->afterResponse();

        return response()->json(['success' => true, 'message' => 'Pedidos actualizados correctamente'], 200);
    }
}