<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ContratoVariacion extends Model
{
    protected $table = 'contrato_variaciones';
    protected $primaryKey = 'id_variacion';

    protected $guarded = [];

    protected $casts = [
        'jornada_anterior' => 'float',
        'jornada_nueva' => 'float',
        'diferencia_horas' => 'float',
    ];

    public function contrato()
    {
        return $this->belongsTo(Contrato::class, 'id_contrato', 'id_contrato');
    }

    public function user()
    {
        return $this->belongsTo(User::class, 'id_user', 'id_user');
    }
}
