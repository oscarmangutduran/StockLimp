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

    /**
     * Genera el albarán imprimible / PDF (HTML) de un pedido individual para el repartidor.
     */
    public function albaran($id)
    {
        $order = Order::with(['usuario', 'centro', 'detalles.producto'])->find($id);
        if (!$order) {
            return response('Pedido no encontrado.', 404);
        }

        $e = static fn ($val) => htmlspecialchars((string) ($val ?? ''), ENT_QUOTES, 'UTF-8');

        $operario = $order->usuario
            ? trim($order->usuario->nombre . ' ' . ($order->usuario->apellido ?? ''))
            : 'N/A';
        $centroNombre = $order->centro ? $order->centro->nombre : 'Sin centro asignado';
        $centroDir = $order->centro ? ($order->centro->direccion ?? '') : '';
        $centroCiudad = $order->centro ? ($order->centro->ciudad ?? '') : '';
        $centroTel = $order->centro ? ($order->centro->telefono ?? '') : '';
        $ruta = $order->centro && $order->centro->numero_ruta ? 'Ruta ' . $order->centro->numero_ruta : 'Sin ruta';
        $fecha = $order->fecha_creacion ?: date('Y-m-d H:i:s');
        $estado = $order->estado ?: 'PENDIENTE';
        $observaciones = trim((string) ($order->observaciones ?? ''));

        $rowsHtml = '';
        $totalUnidades = 0;
        $totalImporte = 0.0;

        foreach ($order->detalles as $det) {
            $prodNombre = $det->producto ? $det->producto->nombre : 'Producto #' . $det->id_producto;
            $sku = $det->producto && $det->producto->sku ? $det->producto->sku : '—';
            $toxico = $det->producto && $det->producto->es_toxico ? 'SÍ' : 'NO';
            $cant = (float) ($det->cantidad_solicitada ?? 0);
            $precio = $det->producto ? (float) $det->producto->precio_unidad : 0.0;
            $subtotal = (float) ($det->precio_total_linea ?? ($cant * $precio));

            $totalUnidades += $cant;
            $totalImporte += $subtotal;

            $cantFmt = floor($cant) == $cant ? (string) (int) $cant : number_format($cant, 2, ',', '.');
            $precioFmt = number_format($precio, 2, ',', '.') . ' €';
            $subFmt = number_format($subtotal, 2, ',', '.') . ' €';

            $rowsHtml .= '<tr>'
                . '<td>' . $e($prodNombre) . '</td>'
                . '<td>' . $e($sku) . '</td>'
                . '<td style="text-align:center;">' . $e($toxico) . '</td>'
                . '<td style="text-align:right;font-weight:600;">' . $e($cantFmt) . '</td>'
                . '<td style="text-align:right;">' . $e($precioFmt) . '</td>'
                . '<td style="text-align:right;font-weight:700;">' . $e($subFmt) . '</td>'
                . '</tr>';
        }

        $totalUdsFmt = floor($totalUnidades) == $totalUnidades
            ? (string) (int) $totalUnidades
            : number_format($totalUnidades, 2, ',', '.');
        $totalImpFmt = number_format($totalImporte, 2, ',', '.') . ' €';

        $obsHtml = $observaciones !== ''
            ? '<div class="obs-box"><strong>Observaciones:</strong> ' . nl2br($e($observaciones)) . '</div>'
            : '';

        $html = <<<HTML
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Albarán Pedido #{$e($order->id_pedido)} - StockLimp</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; color: #1E293B; margin: 0; padding: 24px; background: #F1F5F9; }
    .sheet { max-width: 820px; margin: 0 auto; background: #FFFFFF; border-radius: 12px; padding: 32px; box-shadow: 0 4px 20px rgba(0,0,0,0.08); }
    .toolbar { max-width: 820px; margin: 0 auto 14px; display: flex; justify-content: flex-end; gap: 10px; }
    .btn { background: #5C8E8D; color: #FFFFFF; border: none; padding: 10px 18px; border-radius: 8px; font-size: 14px; font-weight: 700; cursor: pointer; }
    .btn:hover { background: #4A7877; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #5C8E8D; padding-bottom: 16px; margin-bottom: 20px; gap: 16px; flex-wrap: wrap; }
    .brand { font-size: 24px; font-weight: 800; color: #0F766E; letter-spacing: 0.5px; }
    .subbrand { font-size: 12px; color: #64748B; margin-top: 4px; }
    .doc-meta { text-align: right; }
    .doc-title { font-size: 18px; font-weight: 700; color: #0F172A; }
    .badge { display: inline-block; margin-top: 6px; padding: 4px 10px; border-radius: 12px; font-size: 12px; font-weight: 700; background: #E0F2FE; color: #0369A1; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; margin-bottom: 22px; }
    .box { background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 14px; font-size: 13px; line-height: 1.55; }
    .box h4 { margin: 0 0 8px; font-size: 12px; text-transform: uppercase; color: #5C8E8D; letter-spacing: 0.5px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 18px; font-size: 13px; }
    th { background: #5C8E8D; color: #FFFFFF; text-align: left; padding: 10px 12px; font-weight: 700; }
    td { padding: 10px 12px; border-bottom: 1px solid #E2E8F0; }
    tr:nth-child(even) td { background: #F8FAFC; }
    .totals { display: flex; justify-content: flex-end; gap: 24px; padding: 12px 14px; background: #F0FDFA; border: 1px solid #CCFBF1; border-radius: 8px; font-size: 14px; font-weight: 700; color: #0F766E; }
    .obs-box { margin-top: 16px; padding: 12px 14px; background: #FFFBEB; border: 1px solid #FDE68A; border-radius: 8px; font-size: 13px; }
    .sign-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 32px; }
    .sign-box { border-top: 1px dashed #94A3B8; padding-top: 8px; font-size: 12px; color: #64748B; min-height: 60px; }
    @media print {
      body { background: #FFFFFF; padding: 0; }
      .toolbar { display: none !important; }
      .sheet { box-shadow: none; padding: 12px; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <button class="btn" onclick="window.print()">Imprimir / Guardar PDF</button>
  </div>
  <div class="sheet">
    <div class="header">
      <div>
        <div class="brand">STOCKLIMP</div>
        <div class="subbrand">Adarve Limpiezas — Albarán de Entrega</div>
      </div>
      <div class="doc-meta">
        <div class="doc-title">Pedido #{$e($order->id_pedido)}</div>
        <div style="font-size:12px;color:#475569;margin-top:4px;">Fecha: {$e($fecha)}</div>
        <div class="badge">{$e($estado)} · {$e($ruta)}</div>
      </div>
    </div>

    <div class="grid">
      <div class="box">
        <h4>Centro de Destino</h4>
        <div><strong>{$e($centroNombre)}</strong></div>
        <div>{$e($centroDir)}</div>
        <div>{$e($centroCiudad)}</div>
        <div>Tel: {$e($centroTel ?: '—')}</div>
      </div>
      <div class="box">
        <h4>Operario Solicitante</h4>
        <div><strong>{$e($operario)}</strong></div>
        <div>Email: {$e($order->usuario->email ?? '—')}</div>
        <div>Ruta asignada: {$e($ruta)}</div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Producto</th>
          <th>SKU</th>
          <th style="text-align:center;">Tóxico</th>
          <th style="text-align:right;">Cantidad</th>
          <th style="text-align:right;">Precio Ud.</th>
          <th style="text-align:right;">Subtotal</th>
        </tr>
      </thead>
      <tbody>
        {$rowsHtml}
      </tbody>
    </table>

    <div class="totals">
      <span>Total unidades: {$e($totalUdsFmt)}</span>
      <span>Total pedido: {$e($totalImpFmt)}</span>
    </div>

    {$obsHtml}

    <div class="sign-grid">
      <div class="sign-box">Firma del Repartidor:</div>
      <div class="sign-box">Firma y DNI del Receptor en Centro / Fecha de entrega:</div>
    </div>
  </div>
</body>
</html>
HTML;

        return response($html, 200)->header('Content-Type', 'text/html; charset=utf-8');
    }
}