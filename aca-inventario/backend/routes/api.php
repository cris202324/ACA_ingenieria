<?php

use App\Http\Controllers\Api\CategoriaController;
use App\Http\Controllers\Api\MovimientoInventarioController;
use App\Http\Controllers\Api\ProductoController;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\VentaController;

Route::apiResource('categorias', CategoriaController::class);
Route::apiResource('ventas', VentaController::class)->only(['index', 'show', 'store']);
Route::apiResource('productos', ProductoController::class);
Route::apiResource('movimientos', MovimientoInventarioController::class)
    ->only(['index', 'store', 'show']);
