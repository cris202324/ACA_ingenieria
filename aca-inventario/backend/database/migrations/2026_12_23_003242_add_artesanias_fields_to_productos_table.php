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
        Schema::table('productos', function (Blueprint $table) {
            $table->decimal('valor_por_mayor', 12, 2)->default(0)->after('precio_unitario');
            $table->decimal('valor_final', 12, 2)->default(0)->after('valor_por_mayor');
            $table->string('imagen_path')->nullable()->after('valor_final');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('productos', function (Blueprint $table) {
            $table->dropColumn(['valor_por_mayor', 'valor_final', 'imagen_path']);
        });
    }
};
