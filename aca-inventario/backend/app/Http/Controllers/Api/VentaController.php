<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\MovimientoInventario;
use App\Models\Producto;
use App\Models\Venta;
use App\Models\VentaDetalle;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class VentaController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = Venta::with(['detalles.producto'])
            ->latest('fecha_venta')
            ->latest('id');

        if ($request->filled('metodo_pago')) {
            $query->where('metodo_pago', $request->string('metodo_pago'));
        }

        return response()->json($query->get(), 200);
    }

    public function show(Venta $venta): JsonResponse
    {
        $venta->load(['detalles.producto']);

        return response()->json($venta, 200);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'metodo_pago' => ['required', 'string', 'in:efectivo,nequi,tarjeta'],
            'referencia' => ['nullable', 'string', 'max:120'],
            'observacion' => ['nullable', 'string'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.producto_id' => ['required', 'integer', 'exists:productos,id'],
            'items.*.cantidad' => ['required', 'integer', 'min:1'],
        ]);

        // Consolidar ítems repetidos si el carrito manda el mismo producto dos veces
        $agrupados = [];
        foreach ($data['items'] as $item) {
            $pid = (int) $item['producto_id'];
            $cant = (int) $item['cantidad'];
            $agrupados[$pid] = ($agrupados[$pid] ?? 0) + $cant;
        }

        $venta = DB::transaction(function () use ($data, $agrupados) {
            $total = 0;
            $lineas = [];

            foreach ($agrupados as $productoId => $cantidad) {
                /** @var Producto $producto */
                $producto = Producto::lockForUpdate()->findOrFail($productoId);

                if ($producto->stock_actual < $cantidad) {
                    throw ValidationException::withMessages([
                        'items' => [
                            "Stock insuficiente para {$producto->nombre} (disponible: {$producto->stock_actual}, solicitado: {$cantidad}).",
                        ],
                    ]);
                }

                $precioUnitario = (float) $producto->valor_final;
                $subtotal = round($precioUnitario * $cantidad, 2);
                $total = round($total + $subtotal, 2);

                $lineas[] = [
                    'producto' => $producto,
                    'cantidad' => $cantidad,
                    'precio_unitario' => $precioUnitario,
                    'subtotal' => $subtotal,
                ];
            }

            $venta = Venta::create([
                'codigo' => 'VTA-' . date('YmdHis') . '-' . random_int(100, 999),
                'metodo_pago' => $data['metodo_pago'],
                'total' => $total,
                'referencia' => $data['referencia'] ?? null,
                'observacion' => $data['observacion'] ?? null,
                'fecha_venta' => now(),
            ]);

            foreach ($lineas as $linea) {
                /** @var Producto $producto */
                $producto = $linea['producto'];

                VentaDetalle::create([
                    'venta_id' => $venta->id,
                    'producto_id' => $producto->id,
                    'cantidad' => $linea['cantidad'],
                    'precio_unitario' => $linea['precio_unitario'],
                    'subtotal' => $linea['subtotal'],
                ]);

                $producto->decrement('stock_actual', $linea['cantidad']);

                // Mantener trazabilidad en movimientos si el modelo/tabla existe en tu proyecto
                if (class_exists(MovimientoInventario::class)) {
                    MovimientoInventario::create([
                        'producto_id' => $producto->id,
                        'tipo' => 'salida',
                        'cantidad' => $linea['cantidad'],
                        'referencia' => $venta->codigo,
                        'motivo' => "Venta ({$venta->metodo_pago})",
                        'fecha_movimiento' => now(),
                    ]);
                }
            }

            return $venta->load(['detalles.producto']);
        });

        return response()->json($venta, 201);
    }
}
