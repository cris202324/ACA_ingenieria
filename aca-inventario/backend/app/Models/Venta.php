<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Venta extends Model
{
    use HasFactory;

    protected $fillable = [
        'codigo',
        'metodo_pago',
        'total',
        'referencia',
        'observacion',
        'fecha_venta',
    ];

    protected $casts = [
        'total' => 'decimal:2',
        'fecha_venta' => 'datetime',
    ];

    public function detalles(): HasMany
    {
        return $this->hasMany(VentaDetalle::class);
    }
}
