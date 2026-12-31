<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\MovimientoInventario;
use App\Models\Producto;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class MovimientoInventarioController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = MovimientoInventario::with('producto.categoria')
            ->orderByDesc('fecha_movimiento')
            ->orderByDesc('id');

        if ($request->filled('producto_id')) {
            $query->where('producto_id', $request->integer('producto_id'));
        }

        if ($request->filled('tipo')) {
            $query->where('tipo', $request->string('tipo'));
        }

        return response()->json($query->get(), 200);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'producto_id' => ['required', 'integer', 'exists:productos,id'],
            'user_id' => ['nullable', 'integer', 'exists:users,id'],
            'tipo' => ['required', Rule::in(['entrada', 'salida', 'ajuste'])],
            'cantidad' => ['required', 'integer', 'min:1'],
            'costo_unitario' => ['nullable', 'numeric', 'min:0'],
            'referencia' => ['nullable', 'string', 'max:100'],
            'motivo' => ['nullable', 'string'],
            'fecha_movimiento' => ['nullable', 'date'],
        ]);

        try {
            $movimiento = DB::transaction(function () use ($data, $request) {
                /** @var Producto $producto */
                $producto = Producto::whereKey($data['producto_id'])
                    ->lockForUpdate()
                    ->firstOrFail();

                $stockActual = (int) $producto->stock_actual;
                $cantidad = (int) $data['cantidad'];

                if ($data['tipo'] === 'entrada') {
                    $nuevoStock = $stockActual + $cantidad;
                } elseif ($data['tipo'] === 'salida') {
                    if ($stockActual < $cantidad) {
                        return response()->json([
                            'message' => 'Stock insuficiente para registrar la salida.',
                            'stock_actual' => $stockActual,
                            'cantidad_solicitada' => $cantidad,
                        ], 422);
                    }
                    $nuevoStock = $stockActual - $cantidad;
                } else {
                    // Ajuste directo al conteo físico (cantidad >= 1 ya validada)
                    $nuevoStock = $cantidad;
                }

                $producto->update(['stock_actual' => $nuevoStock]);

                return MovimientoInventario::create([
                    'producto_id' => $producto->id,
                    'user_id' => $data['user_id'] ?? $request->user()?->id,
                    'tipo' => $data['tipo'],
                    'cantidad' => $cantidad,
                    'costo_unitario' => $data['costo_unitario'] ?? $producto->precio_unitario,
                    'referencia' => $data['referencia'] ?? null,
                    'motivo' => $data['motivo'] ?? null,
                    'fecha_movimiento' => $data['fecha_movimiento'] ?? now(),
                ]);
            });

            if ($movimiento instanceof JsonResponse) {
                return $movimiento;
            }

            $movimiento->load('producto.categoria');

            return response()->json($movimiento, 201);
        } catch (\Throwable $e) {
            return response()->json([
                'message' => 'Error al procesar el movimiento de inventario.',
                'error' => config('app.debug') ? $e->getMessage() : null,
            ], 500);
        }
    }

    public function show(MovimientoInventario $movimiento): JsonResponse
    {
        $movimiento->load('producto.categoria');

        return response()->json($movimiento, 200);
    }
}
