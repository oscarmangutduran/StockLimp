<?php

namespace App\Exports;

use App\Models\Product;
use Maatwebsite\Excel\Concerns\FromCollection;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithMapping;

class ProductExport implements FromCollection, WithHeadings, WithMapping
{
    public function collection()
    {
        return Product::all();
    }

    public function headings(): array
    {
        return ['ID Producto', 'Nombre', 'SKU', 'Es Tóxico', 'Precio Unidad', 'Stock Actual', 'Fecha de modificación'];
    }

    public function map($product): array
    {
        $rawFecha = $product->fecha_modificacion ?: $product->fecha_registro;
        $fechaFormateada = $rawFecha;
        if ($rawFecha) {
            try {
                $fechaFormateada = \Carbon\Carbon::parse($rawFecha)->format('d-m-Y');
            } catch (\Exception $e) {
            }
        }

        return [
            $product->id_producto,
            $product->nombre,
            $product->sku,
            $product->es_toxico ? 'SÍ' : 'NO',
            $product->precio_unidad . '€',
            $product->stock_actual,
            $fechaFormateada,
        ];
    }
}
