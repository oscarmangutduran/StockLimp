<?php

namespace App\Services;

use App\Models\User;
use Carbon\Carbon;

class ExtremaduraHolidayService
{
    /**
     * Calcula la fecha del Domingo de Pascua (algoritmo gregoriano anónimo).
     */
    private function getEasterSunday(int $year): Carbon
    {
        $a = $year % 19;
        $b = intdiv($year, 100);
        $c = $year % 100;
        $d = intdiv($b, 4);
        $e = $b % 4;
        $f = intdiv($b + 8, 25);
        $g = intdiv($b - $f + 1, 3);
        $h = (19 * $a + $b - $d - $g + 15) % 30;
        $i = intdiv($c, 4);
        $k = $c % 4;
        $l = (32 + 2 * $e + 2 * $i - $h - $k) % 7;
        $m = intdiv($a + 11 * $h + 22 * $l, 451);
        $month = intdiv($h + $l - 7 * $m + 114, 31);
        $day = (($h + $l - 7 * $m + 114) % 31) + 1;

        return Carbon::create($year, $month, $day, 0, 0, 0);
    }

    /**
     * Normaliza un texto (sin tildes, minúsculas) para comparar nombres de localidades.
     */
    private function normalizeCity(?string $city): string
    {
        $s = mb_strtolower(trim((string) $city));
        $replacements = [
            'á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u',
            'ü' => 'u', 'ñ' => 'n', 'à' => 'a', 'è' => 'e', 'ì' => 'i',
            'ò' => 'o', 'ù' => 'u',
        ];
        return strtr($s, $replacements);
    }

    /**
     * Obtiene las ciudades normalizadas asociadas al usuario (centros o dirección).
     */
    public function getUserCities(?int $userId): array
    {
        if (!$userId) {
            return [];
        }

        $user = User::with(['centro', 'centros'])->find($userId);
        if (!$user) {
            return [];
        }

        $cities = [];
        if ($user->centro && $user->centro->ciudad) {
            $cities[] = $this->normalizeCity($user->centro->ciudad);
        }
        foreach ($user->centros as $c) {
            if (!empty($c->ciudad)) {
                $cities[] = $this->normalizeCity($c->ciudad);
            }
        }
        if (empty($cities) && !empty($user->direccion)) {
            $cities[] = $this->normalizeCity($user->direccion);
        }

        return array_values(array_unique(array_filter($cities)));
    }

    /**
     * Añade un festivo y, si cae en domingo y $moveSundayToMonday es true,
     * añade el traslado oficial al lunes en Extremadura.
     */
    private function addHoliday(array &$holidays, Carbon $date, string $nombre, string $ambito, bool $moveSundayToMonday = false): void
    {
        $key = $date->toDateString();
        if (!isset($holidays[$key])) {
            $holidays[$key] = [
                'fecha' => $key,
                'nombre' => $nombre,
                'ambito' => $ambito,
            ];
        }

        if ($moveSundayToMonday && $date->dayOfWeek === Carbon::SUNDAY) {
            $monday = $date->copy()->addDay();
            $mondayKey = $monday->toDateString();
            if (!isset($holidays[$mondayKey])) {
                $holidays[$mondayKey] = [
                    'fecha' => $mondayKey,
                    'nombre' => "Lunes siguiente a {$nombre}",
                    'ambito' => 'autonómico',
                ];
            }
        }
    }

    /**
     * Devuelve el mapa de festivos [YYYY-MM-DD => ['fecha', 'nombre', 'ambito']]
     * para un año y usuario concretos (Nacionales + Autonómicos Extremadura + Locales).
     */
    public function getHolidaysForYear(int $year, ?int $userId = null): array
    {
        $holidays = [];
        $easter = $this->getEasterSunday($year);

        // 1. Festivos Nacionales de España
        $this->addHoliday($holidays, Carbon::create($year, 1, 1), 'Año Nuevo', 'nacional', true);
        $this->addHoliday($holidays, Carbon::create($year, 1, 6), 'Epifanía del Señor (Reyes)', 'nacional', true);
        $this->addHoliday($holidays, $easter->copy()->subDays(2), 'Viernes Santo', 'nacional');
        $this->addHoliday($holidays, Carbon::create($year, 5, 1), 'Fiesta del Trabajo', 'nacional', true);
        $this->addHoliday($holidays, Carbon::create($year, 8, 15), 'Asunción de la Virgen', 'nacional', true);
        $this->addHoliday($holidays, Carbon::create($year, 10, 12), 'Fiesta Nacional de España', 'nacional', true);
        $this->addHoliday($holidays, Carbon::create($year, 11, 1), 'Todos los Santos', 'nacional', true);
        $this->addHoliday($holidays, Carbon::create($year, 12, 6), 'Día de la Constitución Española', 'nacional', true);
        $this->addHoliday($holidays, Carbon::create($year, 12, 8), 'Inmaculada Concepción', 'nacional', true);
        $this->addHoliday($holidays, Carbon::create($year, 12, 25), 'Natividad del Señor (Navidad)', 'nacional', true);

        // 2. Festivos Autonómicos de Extremadura
        $this->addHoliday($holidays, $easter->copy()->subDays(3), 'Jueves Santo', 'autonómico');
        $this->addHoliday($holidays, Carbon::create($year, 9, 8), 'Día de Extremadura', 'autonómico', true);

        // 3. Festivos Locales en Extremadura según la ciudad del centro del trabajador
        $cities = $this->getUserCities($userId);
        // Si el trabajador no tiene centro asignado, aplicamos por defecto los de Cáceres (sede principal)
        if (empty($cities)) {
            $cities = ['caceres'];
        }

        $carnivalTuesday = $easter->copy()->subDays(47);
        $easterMonday = $easter->copy()->addDay();

        foreach ($cities as $city) {
            if (str_contains($city, 'malpartida')) {
                $this->addHoliday($holidays, Carbon::create($year, 5, 15), 'San Isidro Labrador (Malpartida de Cáceres)', 'local');
                continue;
            }
            if (str_contains($city, 'casar')) {
                $this->addHoliday($holidays, Carbon::create($year, 9, 14), 'Cristo de la Encarnación (Casar de Cáceres)', 'local');
                continue;
            }
            if (str_contains($city, 'arroyo')) {
                $this->addHoliday($holidays, $easterMonday->copy(), 'Día de la Luz (Arroyo de la Luz)', 'local');
                continue;
            }
            if (str_contains($city, 'caceres')) {
                $this->addHoliday($holidays, Carbon::create($year, 4, 23), 'San Jorge (Patrón de Cáceres)', 'local');
                // Feria de San Fernando: último viernes de mayo (en 2026 es 29 de mayo)
                $lastFridayMay = Carbon::create($year, 5, 31)->previous(Carbon::FRIDAY);
                if (Carbon::create($year, 5, 31)->dayOfWeek === Carbon::FRIDAY) {
                    $lastFridayMay = Carbon::create($year, 5, 31);
                }
                $this->addHoliday($holidays, $lastFridayMay, 'Feria de San Fernando (Cáceres)', 'local');
            }
            if (str_contains($city, 'badajoz')) {
                $this->addHoliday($holidays, $carnivalTuesday->copy(), 'Martes de Carnaval (Badajoz)', 'local');
                $this->addHoliday($holidays, Carbon::create($year, 6, 24), 'San Juan (Badajoz)', 'local');
            }
            if (str_contains($city, 'merida')) {
                $this->addHoliday($holidays, $carnivalTuesday->copy(), 'Martes de Carnaval (Mérida)', 'local');
                $this->addHoliday($holidays, Carbon::create($year, 12, 10), 'Santa Eulalia (Mérida)', 'local');
            }
            if (str_contains($city, 'plasencia')) {
                $this->addHoliday($holidays, Carbon::create($year, 6, 15), 'Feria de Plasencia', 'local');
                $firstTuesdayAug = Carbon::create($year, 8, 1)->isTuesday()
                    ? Carbon::create($year, 8, 1)
                    : Carbon::create($year, 8, 1)->next(Carbon::TUESDAY);
                $this->addHoliday($holidays, $firstTuesdayAug, 'Martes Mayor (Plasencia)', 'local');
            }
            if (str_contains($city, 'don benito')) {
                $this->addHoliday($holidays, $easterMonday->copy(), 'Lunes de Pascua (Don Benito)', 'local');
                $this->addHoliday($holidays, Carbon::create($year, 9, 9), 'La Velada (Don Benito)', 'local');
            }
            if (str_contains($city, 'villanueva')) {
                $this->addHoliday($holidays, $easterMonday->copy(), 'La Carrerita (Villanueva de la Serena)', 'local');
                $this->addHoliday($holidays, Carbon::create($year, 7, 25), 'Santiago Apóstol (Villanueva de la Serena)', 'local');
            }
            if (str_contains($city, 'trujillo')) {
                $this->addHoliday($holidays, $easterMonday->copy(), 'Chíviri (Trujillo)', 'local');
                $this->addHoliday($holidays, Carbon::create($year, 5, 4), 'Virgen de la Victoria (Trujillo)', 'local');
            }
            if (str_contains($city, 'montijo')) {
                $this->addHoliday($holidays, Carbon::create($year, 4, 25), 'San Marcos (Montijo)', 'local');
            }
        }

        ksort($holidays);
        return $holidays;
    }

    /**
     * Devuelve la información del festivo si la fecha dada es festivo, o null si es laborable.
     */
    public function getHolidayInfo(Carbon $date, ?int $userId = null): ?array
    {
        $holidays = $this->getHolidaysForYear($date->year, $userId);
        return $holidays[$date->toDateString()] ?? null;
    }

    /**
     * Indica si una fecha es festivo nacional, autonómico o local.
     */
    public function isHoliday(Carbon $date, ?int $userId = null): bool
    {
        return $this->getHolidayInfo($date, $userId) !== null;
    }
}
