<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class WorkCenter extends Model
{
    protected $table = 'centros_trabajo';
    protected $primaryKey = 'id_centro';
    public $timestamps = false;

    protected $guarded = [];

    // Mapear automáticamente nombre_centro a nombre para el frontend
    protected $appends = ['nombre'];
    protected $hidden = ['nombre_centro'];

    public function getNombreAttribute()
    {
        return $this->nombre_centro;
    }

    public function setNombreAttribute($value)
    {
        $this->attributes['nombre_centro'] = $value;
    }

    public function users()
    {
        return $this->belongsToMany(User::class, 'centro_user', 'id_centro', 'id_user');
    }

    public function getCiudadAttribute($value)
    {
        $trimmed = trim((string) ($value ?? ''));
        if ($trimmed === '' || strtoupper($trimmed) === 'N/A') {
            return 'CACERES';
        }
        return $trimmed;
    }

    public function getFechaRegistroAttribute($value)
    {
        if (!$value) {
            return null;
        }
        try {
            return \Carbon\Carbon::parse($value)->format('d-m-Y');
        } catch (\Exception $e) {
            return $value;
        }
    }
}
