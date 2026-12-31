<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Producto extends Model
{
    use HasFactory;

    protected $table = 'productos';

    protected $fillable = [
        'categoria_id',
        'sku',
        'nombre',
        'descripcion',
        'precio_unitario',
        'valor_por_mayor',
        'valor_final',
        'imagen_path',
        'stock_actual',
        'stock_minimo',
        'activo',
    ];

    protected $appends = [
        'imagen_url',
    ];

    protected function casts(): array
    {
        return [
            'precio_unitario' => 'decimal:2',
            'valor_por_mayor' => 'decimal:2',
            'valor_final' => 'decimal:2',
            'stock_actual' => 'integer',
            'stock_minimo' => 'integer',
            'activo' => 'boolean',
        ];
    }

    public function getImagenUrlAttribute(): ?string
    {
        if (! $this->imagen_path) {
            return null;
        }

        $path = ltrim($this->imagen_path, '/');

        if (str_starts_with($path, 'http://') || str_starts_with($path, 'https://')) {
            return $path;
        }

        $baseUrl = config('app.url');

        if (! $baseUrl || str_contains($baseUrl, '127.0.0.1') || str_contains($baseUrl, 'localhost')) {
            $baseUrl = app()->runningInConsole()
                ? 'https://aca-inventario-api.onrender.com'
                : request()->getSchemeAndHttpHost();
        }

        return rtrim($baseUrl, '/') . '/storage/' . $path;
    }

    public function categoria(): BelongsTo
    {
        return $this->belongsTo(Categoria::class, 'categoria_id');
    }

    public function movimientos(): HasMany
    {
        return $this->hasMany(MovimientoInventario::class, 'producto_id');
    }

    public function ventaDetalles(): HasMany
    {
        return $this->hasMany(VentaDetalle::class, 'producto_id');
    }
}
