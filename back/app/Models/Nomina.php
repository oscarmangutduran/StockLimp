<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Nomina extends Model
{
    protected $table = 'nominas';
    protected $primaryKey = 'id_nomina';

    protected $guarded = [];

    protected $casts = [
        'anio' => 'integer',
        'mes_num' => 'integer',
        'descargada_at' => 'datetime',
    ];

    public function user()
    {
        return $this->belongsTo(User::class, 'id_user', 'id_user');
    }
}
