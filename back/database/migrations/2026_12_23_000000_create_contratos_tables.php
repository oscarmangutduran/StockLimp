<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('contratos')) {
            Schema::create('contratos', function (Blueprint $table) {
                $table->id('id_contrato');
                $table->unsignedBigInteger('id_user')->unique();
                $table->string('tipo_contrato', 80)->default('Indefinido');
                $table->decimal('jornada_semanal', 5, 2)->nullable();
                $table->date('fecha_inicio')->nullable();
                $table->date('fecha_fin')->nullable();
                $table->string('documento_path', 255)->nullable();
                $table->string('documento_nombre', 255)->nullable();
                $table->text('observaciones')->nullable();
                $table->timestamps();

                $table->foreign('id_user')->references('id_user')->on('users')->onDelete('cascade');
            });
        }

        if (!Schema::hasTable('contrato_variaciones')) {
            Schema::create('contrato_variaciones', function (Blueprint $table) {
                $table->id('id_variacion');
                $table->unsignedBigInteger('id_contrato');
                $table->unsignedBigInteger('id_user');
                $table->string('tipo_variacion', 30); // 'ampliacion' | 'reduccion'
                $table->decimal('jornada_anterior', 5, 2)->nullable();
                $table->decimal('jornada_nueva', 5, 2);
                $table->decimal('diferencia_horas', 5, 2);
                $table->date('fecha_efecto');
                $table->date('fecha_fin')->nullable();
                $table->string('documento_path', 255)->nullable();
                $table->string('documento_nombre', 255)->nullable();
                $table->text('observaciones')->nullable();
                $table->timestamps();

                $table->foreign('id_contrato')->references('id_contrato')->on('contratos')->onDelete('cascade');
                $table->foreign('id_user')->references('id_user')->on('users')->onDelete('cascade');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('contrato_variaciones');
        Schema::dropIfExists('contratos');
    }
};
