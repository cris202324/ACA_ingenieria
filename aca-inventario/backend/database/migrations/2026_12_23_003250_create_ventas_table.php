<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('ventas', function (Blueprint $table) {
            $table->id();
            $table->string('codigo')->nullable()->unique();
            $table->enum('metodo_pago', ['efectivo', 'nequi', 'tarjeta'])->default('efectivo');
            $table->decimal('total', 12, 2)->default(0);
            $table->string('referencia')->nullable();
            $table->text('observacion')->nullable();
            $table->timestamp('fecha_venta')->useCurrent();
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('ventas');
    }
};
