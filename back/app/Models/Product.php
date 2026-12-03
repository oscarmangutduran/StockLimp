<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Product extends Model
{
    protected $table = 'productos';
    protected $primaryKey = 'id_producto';
    
    // Como tu SQL no tiene las columnas 'created_at' y 'updated_at', desactivamos el timestamp automático de Laravel
    public $timestamps = false; 

    protected $guarded = [];

    public function componentes()
    {
        return $this->hasMany(ProductComponent::class, 'id_producto', 'id_producto');
    }

    /**
     * Normaliza la ruta de imagen y resuelve imágenes faltantes o con rutas antiguas
     * usando los archivos reales en public/uploads/productos.
     */
    public function getImagenAttribute($value)
    {
        if (!empty($value)) {
            if (str_starts_with($value, 'http://') || str_starts_with($value, 'https://')) {
                return $value;
            }
            $clean = ltrim($value, '/');
            if (!str_starts_with($clean, 'uploads/')) {
                $clean = 'uploads/productos/' . $clean;
            }
            if (file_exists(public_path($clean))) {
                return $clean;
            }
        }

        $nombre = mb_strtolower(trim($this->attributes['nombre'] ?? ''));

        // Coincidencia directa por nombre exacto del archivo .webp
        if ($nombre !== '') {
            $directPath = 'uploads/productos/' . $nombre . '.webp';
            if (file_exists(public_path($directPath))) {
                return $directPath;
            }
        }

        $map = [
            'ambientador ropa' => 'uploads/productos/ambientador ropa limpia.webp',
            'ropa limpia' => 'uploads/productos/ambientador ropa limpia.webp',
            'ambientador classic' => 'uploads/productos/ambientador classic.webp',
            'ambientador' => 'uploads/productos/ambientador classic.webp',
            'splash' => 'uploads/productos/ambientador classic.webp',
            'glup' => 'uploads/productos/ambientador classic.webp',
            'multi-asepti' => 'uploads/productos/ambientador classic.webp',
            'amoniaco' => 'uploads/productos/amoniaco.webp',
            'arrixaca' => 'uploads/productos/arrixaca.webp',
            'bayetas microfibras' => 'uploads/productos/bayetas microfibras.webp',
            'bayetas polvo' => 'uploads/productos/bayetas polvo.webp',
            'gamuza' => 'uploads/productos/bayetas polvo.webp',
            'bayeta' => 'uploads/productos/bayetas microfibras.webp',
            'bolsa' => 'uploads/productos/bolsas.webp',
            'cepillo' => 'uploads/productos/cepillo.webp',
            'cubo' => 'uploads/productos/cubo.webp',
            'estropajo' => 'uploads/productos/estropajo.webp',
            'fregasuelo' => 'uploads/productos/fregasuelo.webp',
            'fregona azul' => 'uploads/productos/fregona azul.webp',
            'fmicrofis' => 'uploads/productos/fregona azul.webp',
            'fregona' => 'uploads/productos/fregona algodon.webp',
            'lavavajillas' => 'uploads/productos/lavavajillas.webp',
            'flota' => 'uploads/productos/lavavajillas.webp',
            'lejia' => 'uploads/productos/lejia.webp',
            'lejía' => 'uploads/productos/lejia.webp',
            'desatascador' => 'uploads/productos/lejia.webp',
            'quita cementos' => 'uploads/productos/lejia.webp',
            'limpia muebles' => 'uploads/productos/limpia muebles.webp',
            'centella' => 'uploads/productos/limpia muebles.webp',
            'limpiacristales' => 'uploads/productos/limpiacristales.webp',
            'limpia cristales' => 'uploads/productos/limpiacristales.webp',
            'cristasol' => 'uploads/productos/limpiacristales.webp',
            'desengrasante' => 'uploads/productos/limpiacristales.webp',
            'desgrafion' => 'uploads/productos/limpiacristales.webp',
            'tergi inox' => 'uploads/productos/limpiacristales.webp',
            'tintas' => 'uploads/productos/limpiacristales.webp',
            'detergente' => 'uploads/productos/ambientador ropa limpia.webp',
            'limpiador madera' => 'uploads/productos/limpiador madera.webp',
            'madera' => 'uploads/productos/limpiador madera.webp',
            'moblysol' => 'uploads/productos/limpiador madera.webp',
            'palo' => 'uploads/productos/palo.webp',
            'papel mercha' => 'uploads/productos/papel mercha.webp',
            'papel wc' => 'uploads/productos/papel mercha.webp',
            'quitatelarañas' => 'uploads/productos/quitatelarañas.webp',
            'plumero' => 'uploads/productos/quitatelarañas.webp',
            'recogedor' => 'uploads/productos/recogedor.webp',
            'saco' => 'uploads/productos/sacos.webp',
            'spraymopa' => 'uploads/productos/spraymopa.webp',
            'spray mopa' => 'uploads/productos/spraymopa.webp',
            'super flax' => 'uploads/productos/spraymopa.webp',
            'mopa' => 'uploads/productos/spraymopa.webp',
            'super brillo' => 'uploads/productos/super brillo.webp',
            'superbrillo' => 'uploads/productos/super brillo.webp',
        ];

        foreach ($map as $keyword => $path) {
            if (str_contains($nombre, $keyword) && file_exists(public_path($path))) {
                return $path;
            }
        }

        return null;
    }
}