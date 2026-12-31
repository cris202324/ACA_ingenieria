<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Producto;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

class ProductoController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = Producto::with('categoria')->orderBy('nombre');

        if ($request->filled('categoria_id')) {
            $query->where('categoria_id', $request->integer('categoria_id'));
        }

        if ($request->filled('buscar')) {
            $buscar = $request->string('buscar');
            $query->where(function ($q) use ($buscar) {
                $q->where('nombre', 'like', "%{$buscar}%")
                    ->orWhere('sku', 'like', "%{$buscar}%");
            });
        }

        return response()->json($query->get(), 200);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'categoria_id' => ['required', 'integer', 'exists:categorias,id'],
            'sku' => ['nullable', 'string', 'max:60', 'unique:productos,sku'],
            'nombre' => ['required', 'string', 'max:150'],
            'descripcion' => ['nullable', 'string'],
            'precio_unitario' => ['nullable', 'numeric', 'min:0'],
            'valor_por_mayor' => ['required', 'numeric', 'min:0'],
            'valor_final' => ['required', 'numeric', 'min:0'],
            'imagen' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
            'stock_actual' => ['sometimes', 'integer', 'min:0'],
            'stock_minimo' => ['sometimes', 'integer', 'min:0'],
            'activo' => ['sometimes', 'boolean'],
        ]);

        if ($request->hasFile('imagen')) {
            $data['imagen_path'] = $request->file('imagen')->store('productos', 'public');
        }

        $data['precio_unitario'] = $data['precio_unitario'] ?? $data['valor_final'];
        $data['sku'] = $data['sku'] ?? 'ART-' . strtoupper(uniqid());

        $producto = Producto::create($data);
        $producto->load('categoria');

        return response()->json($producto, 201);
    }

    public function show(Producto $producto): JsonResponse
    {
        $producto->load(['categoria', 'movimientos' => function ($q) {
            $q->latest('fecha_movimiento')->limit(20);
        }]);

        return response()->json($producto, 200);
    }

    public function update(Request $request, Producto $producto): JsonResponse
    {
        $data = $request->validate([
            'categoria_id' => ['sometimes', 'required', 'integer', 'exists:categorias,id'],
            'sku' => [
                'sometimes',
                'nullable',
                'string',
                'max:60',
                Rule::unique('productos', 'sku')->ignore($producto->id),
            ],
            'nombre' => ['sometimes', 'required', 'string', 'max:150'],
            'descripcion' => ['nullable', 'string'],
            'precio_unitario' => ['sometimes', 'nullable', 'numeric', 'min:0'],
            'valor_por_mayor' => ['sometimes', 'required', 'numeric', 'min:0'],
            'valor_final' => ['sometimes', 'required', 'numeric', 'min:0'],
            'imagen' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
            'stock_minimo' => ['sometimes', 'integer', 'min:0'],
            'activo' => ['sometimes', 'boolean'],
        ]);

        if ($request->hasFile('imagen')) {
            if ($producto->imagen_path) {
                Storage::disk('public')->delete($producto->imagen_path);
            }
            $data['imagen_path'] = $request->file('imagen')->store('productos', 'public');
        }

        if (array_key_exists('valor_final', $data) && ! array_key_exists('precio_unitario', $data)) {
            $data['precio_unitario'] = $data['valor_final'];
        }

        $producto->update($data);
        $producto->load('categoria');

        return response()->json($producto, 200);
    }

    public function destroy(Producto $producto): JsonResponse
    {
        if ($producto->movimientos()->exists() || $producto->ventaDetalles()->exists()) {
            return response()->json([
                'message' => 'No se puede eliminar el producto porque tiene movimientos o ventas registradas.',
            ], 422);
        }

        if ($producto->imagen_path) {
            Storage::disk('public')->delete($producto->imagen_path);
        }

        $producto->delete();

        return response()->json([
            'message' => 'Producto eliminado correctamente.',
        ], 200);
    }
}
