<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RequireRole
{
    /**
     * Verifica que el usuario autenticado tenga alguno de los roles permitidos.
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     */
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user() ?? $request->attributes->get('authenticated_user');

        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'Acceso no autorizado. Se requiere autenticación.',
            ], 401);
        }

        $userRole = strtolower(trim((string) $user->rol));
        $allowedRoles = array_map(fn ($r) => strtolower(trim($r)), $roles);

        if (!in_array($userRole, $allowedRoles, true)) {
            return response()->json([
                'success' => false,
                'message' => 'No tienes permisos suficientes para realizar esta acción.',
            ], 403);
        }

        return $next($request);
    }
}
