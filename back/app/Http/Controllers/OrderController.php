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

        // Restricción de fecha del 2 al 8 (ambos incluidos) para rol usuario
        $requestUser = \App\Models\User::find($validated['id_user']);
        if ($requestUser && $requestUser->rol === 'usuario' && !$request->input('force_period')) {
            $day = (int) date('j');
            if ($day < 2 || $day > 8) {
                return response()->json([
                    'success' => false,
                    'message' => 'Solo se pueden realizar pedidos entre los días 2 y 8 de cada mes (ambos incluidos).'
                ], 403);
            }
        }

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

        // Si el usuario es de rol 'usuario', encolar correo para no bloquear la respuesta HTTP
        if ($order->usuario && $order->usuario->rol === 'usuario' && !empty($order->usuario->email)) {
            try {
                \Illuminate\Support\Facades\Mail::to($order->usuario->email)->queue(new \App\Mail\OrderStatusUpdated($order));
            } catch (\Throwable $e) {
                \Illuminate\Support\Facades\Log::error("Error encolando correo de cambio de estado: " . $e->getMessage());
            }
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

        // Restricción de fecha del 2 al 8 (ambos incluidos) para rol usuario
        if ($user->rol === 'usuario' && !$request->input('force_period')) {
            $day = (int)date('j');
            if ($day < 2 || $day > 8) {
                return response()->json([
                    'success' => false,
                    'message' => 'Solo se pueden modificar los pedidos entre los días 2 y 8 de cada mes (ambos incluidos).'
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

        foreach ($orders as $order) {
            if ($order->usuario && $order->usuario->rol === 'usuario' && !empty($order->usuario->email)) {
                try {
                    \Illuminate\Support\Facades\Mail::to($order->usuario->email)->queue(new \App\Mail\OrderStatusUpdated($order));
                } catch (\Throwable $e) {
                    \Illuminate\Support\Facades\Log::error("Error encolando correo de cambio de estado masivo: " . $e->getMessage());
                }
            }
        }

        return response()->json(['success' => true, 'message' => 'Pedidos actualizados correctamente'], 200);
    }

    /**
     * Genera la hoja de pedido apaisada (estilo matriz Excel de reparto) para imprimir / guardar en PDF.
     */
    public function albaran($id)
    {
        $order = Order::with(['usuario', 'centro', 'detalles.producto'])->find($id);
        if (!$order) {
            return response('Pedido no encontrado.', 404);
        }

        $e = static fn ($val) => htmlspecialchars((string) ($val ?? ''), ENT_QUOTES, 'UTF-8');

        $operario = $order->usuario
            ? mb_strtoupper(trim($order->usuario->nombre . ' ' . ($order->usuario->apellido ?? '')))
            : 'N/A';
        $centroNombre = $order->centro ? mb_strtoupper($order->centro->nombre) : 'SIN CENTRO ASIGNADO';
        $rutaNum = $order->centro && $order->centro->numero_ruta !== null ? (string) $order->centro->numero_ruta : '-';
        $rawFecha = $order->fecha_creacion ?: date('Y-m-d H:i:s');
        try {
            $fecha = \Carbon\Carbon::parse($rawFecha)->format('d-m-Y');
        } catch (\Exception $ex) {
            $fecha = $rawFecha;
        }
        $estado = $order->estado ?: 'PENDIENTE';
        $observaciones = trim((string) ($order->observaciones ?? ''));

        $normalize = static function (string $str): string {
            $s = mb_strtoupper(trim($str));
            return strtr($s, [
                'Á' => 'A', 'É' => 'E', 'Í' => 'I', 'Ó' => 'O', 'Ú' => 'U', 'Ü' => 'U',
                'á' => 'A', 'é' => 'E', 'í' => 'I', 'ó' => 'O', 'ú' => 'U', 'ü' => 'U',
            ]);
        };

        // Las 26 columnas estándar en el orden y colores de la hoja de reparto
        $columns = [
            ['label' => 'LEJIA',        'sku' => 'STD-LEJIA',       'aliases' => ['LEJIA', 'LEJIA CONCENTRADA', 'LEJIA CON OLOR', 'LEJIA CASA'], 'bg' => '#CFFAFE'],
            ['label' => 'AMONIACO',     'sku' => 'STD-AMONIACO',    'aliases' => ['AMONIACO'],                               'bg' => '#E2E8F0'],
            ['label' => 'FREGASUELOS',  'sku' => 'STD-FREGASUELOS', 'aliases' => ['FREGASUELOS', 'FREGASUELO'],              'bg' => '#D1FAE5'],
            ['label' => 'LEJIA DETERG', 'sku' => 'STD-LEJIA-DET',   'aliases' => ['LEJIA DETERGENTE', 'LEJIA DETERG', 'LEJIA COLOR', 'AMBIENTADOR ROPA LIMPIA', 'DETERGENTE INDUSTRIAL', 'DETERGENTE TEXTIL PROFESIONAL'], 'bg' => '#FEF9C3'],
            ['label' => 'AMBIENTADOR',  'sku' => 'STD-AMBIENTADOR', 'aliases' => ['AMBIENTADOR', 'AMBIENTADOR CLASSIC', 'AMBIENTADOR BOSQUE 1L'], 'bg' => '#FFEDD5'],
            ['label' => 'BAYETAS',      'sku' => 'STD-BAYETAS',     'aliases' => ['BAYETAS', 'BAYETA', 'BAYETAS MICROFIBRAS'], 'bg' => '#E0F2FE'],
            ['label' => 'FREGONAS',     'sku' => 'STD-FREGONAS',    'aliases' => ['FREGONA', 'FREGONAS', 'FREGONA ALGODON'], 'bg' => '#F1F5F9'],
            ['label' => 'FMICROFIB',    'sku' => 'STD-FMICROFIBRA', 'aliases' => ['FMICROFIS', 'FMICROFIB', 'FMICROFIBRA', 'MOPA', 'FREGONA AZUL'], 'bg' => '#FCE7F3'],
            ['label' => 'SACOS',        'sku' => 'STD-SACOS',       'aliases' => ['SACOS', 'SACO'],                          'bg' => '#DCFCE7'],
            ['label' => 'BOLSAS',       'sku' => 'STD-BOLSAS',      'aliases' => ['BOLSAS', 'BOLSA'],                        'bg' => '#FEF3C7'],
            ['label' => 'CEPILLOS',     'sku' => 'STD-CEPILLOS',    'aliases' => ['CEPILLOS', 'CEPILLO'],                    'bg' => '#FFEDD5'],
            ['label' => 'PALOS',        'sku' => 'STD-PALOS',       'aliases' => ['PALOS', 'PALO'],                          'bg' => '#CCFBF1'],
            ['label' => 'RECOGEDOR',    'sku' => 'STD-RECOGEDOR',   'aliases' => ['RECOGEDOR'],                              'bg' => '#E0F2FE'],
            ['label' => 'FLOTA',        'sku' => 'STD-FLOTA',       'aliases' => ['FLOTA', 'LAVAVAJILLAS', 'DESENGRASANTE FUERTE'], 'bg' => '#E2E8F0'],
            ['label' => 'ARRIXACA',     'sku' => 'STD-ARRIXACA',    'aliases' => ['ARRIXACA'],                               'bg' => '#FCE7F3'],
            ['label' => 'PAPEL WC',     'sku' => 'STD-PAPELWC',     'aliases' => ['PAPEL WC', 'PAPEL HIGIENICO', 'PAPEL MERCHA'], 'bg' => '#D1FAE5'],
            ['label' => 'CRISTASOL',    'sku' => 'STD-CRISTASOL',   'aliases' => ['CRISTASOL', 'LIMPIACRISTALES', 'LIMPIA CRISTALES CONCENTRADO'], 'bg' => '#FEF9C3'],
            ['label' => 'CENTELLA',     'sku' => 'STD-CENTELLA',    'aliases' => ['CENTELLA', 'LIMPIA MUEBLES'],             'bg' => '#FFEDD5'],
            ['label' => 'SUPERBRILLO',  'sku' => 'STD-SUPERBRILLO', 'aliases' => ['SUPERBRILLO', 'SUPER BRILLO'],            'bg' => '#E0F2FE'],
            ['label' => 'LQ MADERA',    'sku' => 'STD-LQ-MADERA',   'aliases' => ['LIQUIDO MADERA', 'LQ MADERA', 'LIMPIADOR MADERA'], 'bg' => '#FEF3C7'],
            ['label' => 'GAMUZA',       'sku' => 'STD-GAMUZA',      'aliases' => ['GAMUZA', 'BAYETAS POLVO'],                'bg' => '#FCE7F3'],
            ['label' => 'PLUMERO',      'sku' => 'STD-PLUMERO',     'aliases' => ['PLUMERO', 'QUITATELARANAS'],              'bg' => '#DCFCE7'],
            ['label' => 'SUPER FLAX',   'sku' => 'STD-SUPER-FLAX',  'aliases' => ['SUPER FLAX'],                             'bg' => '#E2E8F0'],
            ['label' => 'CUBO',         'sku' => 'STD-CUBO',        'aliases' => ['CUBO'],                                   'bg' => '#BAE6FD'],
            ['label' => 'ESTROPAJO',    'sku' => 'STD-ESTROPAJO',   'aliases' => ['ESTROPAJO'],                              'bg' => '#FFEDD5'],
            ['label' => 'SPRAY MOPA',   'sku' => 'STD-SPRAY-MOPA',  'aliases' => ['SPRAY MOPA', 'SPRAYMOPA'],                'bg' => '#FEF9C3'],
        ];

        $colQty = array_fill(0, count($columns), 0.0);

        foreach ($order->detalles as $det) {
            $prod = $det->producto;
            $sku = $prod && $prod->sku ? $normalize($prod->sku) : '';
            $nombre = $prod ? $normalize($prod->nombre) : ('PRODUCTO #' . $det->id_producto);
            $cant = (float) ($det->cantidad_solicitada ?? 0);

            $matchedIdx = null;
            foreach ($columns as $idx => $col) {
                if ($sku !== '' && $sku === $col['sku']) {
                    $matchedIdx = $idx;
                    break;
                }
            }
            if ($matchedIdx === null) {
                foreach ($columns as $idx => $col) {
                    if (in_array($nombre, $col['aliases'], true)) {
                        $matchedIdx = $idx;
                        break;
                    }
                }
            }

            if ($matchedIdx !== null) {
                $colQty[$matchedIdx] += $cant;
            } else {
                // Si el producto no está entre los 26 estándar, añadimos su propia columna dinámica
                $columns[] = ['label' => $nombre, 'sku' => $sku, 'aliases' => [$nombre], 'bg' => '#E0E7FF'];
                $colQty[] = $cant;
            }
        }

        $obsFinal = $observaciones;

        $thProductsHtml = '';
        $tdProductsHtml = '';
        foreach ($columns as $idx => $col) {
            $thProductsHtml .= '<th class="prod-th"><div class="vert-label">' . $e($col['label']) . '</div></th>';
            $qty = $colQty[$idx];
            $qtyStr = '';
            if ($qty > 0) {
                $qtyStr = floor($qty) == $qty ? (string) (int) $qty : number_format($qty, 2, ',', '.');
            }
            $tdProductsHtml .= '<td class="prod-td" style="background:' . $e($col['bg']) . ';">' . $e($qtyStr) . '</td>';
        }

        $html = <<<HTML
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Hoja de Pedido #{$e($order->id_pedido)} - StockLimp</title>
  <style>
    @page { size: A4 landscape; margin: 8mm; }
    * { box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; color: #0F172A; margin: 0; padding: 16px; background: #F1F5F9; }
    .toolbar { max-width: 1180px; margin: 0 auto 10px; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
    .meta-info { font-size: 12px; color: #475569; font-weight: 600; }
    .btn { background: #5C8E8D; color: #FFFFFF; border: none; padding: 8px 16px; border-radius: 6px; font-size: 13px; font-weight: 700; cursor: pointer; }
    .btn:hover { background: #4A7877; }
    .sheet { max-width: 1180px; margin: 0 auto; background: #FFFFFF; padding: 14px; border: 1px solid #CBD5E1; overflow-x: auto; }
    .top-bar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
    .title-box { background: #6B7280; color: #FFFFFF; font-weight: 800; font-size: 20px; padding: 6px 18px; letter-spacing: 1px; border: 1px solid #1E293B; }
    .order-tag { font-size: 12px; font-weight: 700; color: #334155; }
    table.matrix { width: 100%; border-collapse: collapse; table-layout: fixed; }
    table.matrix th, table.matrix td { border: 1px solid #1E293B; padding: 3px 2px; font-size: 11px; }
    .head-gray { background: #D1D5DB; font-weight: 700; text-align: center; vertical-align: bottom; padding-bottom: 6px !important; }
    .prod-th { background: #D1D5DB; height: 125px; width: 26px; vertical-align: bottom; padding: 4px 1px !important; text-align: center; }
    .vert-label {
      writing-mode: vertical-rl;
      transform: rotate(180deg);
      white-space: nowrap;
      font-weight: 700;
      font-size: 10px;
      letter-spacing: 0.4px;
      line-height: 1;
      margin: 0 auto;
    }
    .col-num { width: 30px; text-align: center; font-weight: 700; }
    .col-ruta { width: 175px; text-align: left; font-weight: 700; padding: 4px 6px !important; word-wrap: break-word; }
    .col-obs { width: 135px; text-align: left; padding: 4px 6px !important; word-wrap: break-word; }
    .col-op { width: 135px; text-align: left; font-weight: 700; padding: 4px 6px !important; word-wrap: break-word; }
    .prod-td { text-align: center; font-weight: 700; font-size: 12px; height: 26px; color: #0F172A; }
    @media print {
      body { background: #FFFFFF; padding: 0; }
      .toolbar { display: none !important; }
      .sheet { border: none; padding: 0; max-width: none; overflow: visible; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span class="meta-info">Pedido #{$e($order->id_pedido)} · Fecha: {$e($fecha)} · Estado: {$e($estado)}</span>
    <button class="btn" onclick="window.print()">Imprimir / Guardar PDF</button>
  </div>
  <div class="sheet">
    <div class="top-bar">
      <div class="title-box">PEDIDO #{$e($order->id_pedido)}</div>
      <div class="order-tag">STOCKLIMP · {$e($fecha)} · {$e($estado)}</div>
    </div>
    <table class="matrix">
      <thead>
        <tr>
          <th class="head-gray col-num">Nº</th>
          <th class="head-gray col-ruta" style="text-align:center;">RUTA</th>
          {$thProductsHtml}
          <th class="head-gray col-obs" style="text-align:center;">OBSERVACIONES</th>
          <th class="head-gray col-op" style="text-align:center;">OPERARIO</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td class="col-num">{$e($rutaNum)}</td>
          <td class="col-ruta">{$e($centroNombre)}</td>
          {$tdProductsHtml}
          <td class="col-obs">{$e($obsFinal)}</td>
          <td class="col-op">{$e($operario)}</td>
        </tr>
      </tbody>
    </table>
  </div>
</body>
</html>
HTML;

        return response($html, 200)->header('Content-Type', 'text/html; charset=utf-8');
    }
}