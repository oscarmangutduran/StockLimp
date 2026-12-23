<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Contrato extends Model
{
    protected $table = 'contratos';
    protected $primaryKey = 'id_contrato';

    protected $guarded = [];

    protected $casts = [
        'jornada_semanal' => 'float',
    ];

    public function user()
    {
        return $this->belongsTo(User::class, 'id_user', 'id_user');
    }

    public function variaciones()
    {
        return $this->hasMany(ContratoVariacion::class, 'id_contrato', 'id_contrato')
            ->orderByDesc('fecha_efecto')
            ->orderByDesc('id_variacion');
    }
}
