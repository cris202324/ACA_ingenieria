<?php

namespace Tests\Feature\Api;

use App\Models\Categoria;
use App\Models\Producto;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class InventarioApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_categorias_crud_basico(): void
    {
        // Crear
        $create = $this->postJson('/api/categorias', [
            'nombre' => 'Bolsos QA',
        ]);
        $create->assertCreated();

        $categoriaId = $create->json('id') ?? $create->json('data.id');

        // Listar y ver
        $this->getJson('/api/categorias')->assertOk();
        $this->getJson("/api/categorias/{$categoriaId}")->assertOk();

        // Actualizar
        $this->putJson("/api/categorias/{$categoriaId}", [
            'nombre' => 'Bolsos QA Editado',
        ])->assertOk();

        // Eliminar
        $this->deleteJson("/api/categorias/{$categoriaId}")->assertOk();
    }

    public function test_productos_validacion_y_404(): void
    {
        // Caso negativo: payload vacío -> 422
        $this->postJson('/api/productos', [])->assertStatus(422);

        // Caso negativo: ID inexistente -> 404
        $this->getJson('/api/productos/999999')->assertStatus(404);
    }

    public function test_ventas_metodos_no_permitidos_405(): void
    {
        // routes/api.php solo permite index, show y store en ventas
        $this->deleteJson('/api/ventas/1')->assertStatus(405);
    }

    public function test_movimientos_registro_y_consulta(): void
    {
        $categoria = Categoria::create(['nombre' => 'Categoria Base']);

        $producto = Producto::create([
            'categoria_id' => $categoria->id,
            'sku' => 'SKU-QA-001',
            'nombre' => 'Producto QA',
            'precio_unitario' => 20000,
            'valor_por_mayor' => 15000,
            'valor_final' => 20000,
            'stock_actual' => 10,
            'stock_minimo' => 2,
        ]);

        $response = $this->postJson('/api/movimientos', [
            'producto_id' => $producto->id,
            'tipo' => 'entrada',
            'cantidad' => 5,
        ]);

        $response->assertCreated();
        $this->getJson('/api/movimientos')->assertOk();
    }
}
