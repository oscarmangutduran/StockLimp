<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('nominas')) {
            Schema::create('nominas', function (Blueprint $table) {
                $table->id('id_nomina');
                $table->unsignedBigInteger('id_user');
                $table->string('mes', 40);
                $table->unsignedTinyInteger('mes_num')->default(1);
                $table->unsignedSmallInteger('anio');
                $table->string('documento_path', 255)->nullable();
                $table->string('documento_nombre', 255)->nullable();
                $table->timestamp('descargada_at')->nullable();
                $table->text('observaciones')->nullable();
                $table->timestamps();

                $table->unique(['id_user', 'anio', 'mes']);
                $table->foreign('id_user')->references('id_user')->on('users')->onDelete('cascade');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('nominas');
    }
};
