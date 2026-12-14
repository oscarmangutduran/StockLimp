<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use App\Mail\UserRegistered;
use App\Mail\UserApproved;
use App\Mail\UserRejected;
use App\Mail\PasswordResetMail;

use App\Http\Requests\LoginRequest;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

class UserController extends Controller
{
    public function __construct()
    {
        // Auto-sanación de la tabla users para asegurar las columnas api_token y foto_perfil
        \Database\Seeders\StandardProductsSeeder::ensureSeeded();
        try {
            if (Schema::hasTable('users')) {
                if (!Schema::hasColumn('users', 'api_token')) {
                    DB::statement("ALTER TABLE users ADD COLUMN api_token VARCHAR(80) NULL UNIQUE AFTER password_hash");
                }
                if (!Schema::hasColumn('users', 'foto_perfil')) {
                    DB::statement("ALTER TABLE users ADD COLUMN foto_perfil VARCHAR(255) NULL AFTER direccion");
                }
            }
        } catch (\Exception $e) {
            // Evitamos bloquear la aplicación si la base de datos no está disponible temporalmente
        }
    }

    public function login(LoginRequest $request)
    {
        $credentials = $request->validated();
        $normalizedEmail = strtolower(trim($credentials['email']));

        $user = User::whereRaw('LOWER(TRIM(email)) = ?', [$normalizedEmail])->first();

        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'Las credenciales no coinciden con nuestros registros.'
            ], 401);
        }

        $isBcrypt = str_starts_with($user->password_hash, '$2y$');
        $passwordMatches = $isBcrypt 
            ? Hash::check($credentials['password'], $user->password_hash) 
            : ($credentials['password'] === $user->password_hash);

        if (!$passwordMatches) {
            return response()->json([
                'success' => false,
                'message' => 'Las credenciales no coinciden con nuestros registros.'
            ], 401);
        }

        if ($user->estado === 'pendiente') {
            return response()->json([
                'success' => false,
                'message' => 'Tu cuenta está pendiente de aprobación por el Super Administrador.'
            ], 403);
        }

        if ($user->estado === 'rechazado') {
            return response()->json([
                'success' => false,
                'message' => 'Tu cuenta ha sido rechazada por el Super Administrador.'
            ], 403);
        }

        // Mantener token existente si ya existe para permitir sesiones simultáneas en APK, Web y múltiples dispositivos
        $token = !empty($user->api_token) ? $user->api_token : bin2hex(random_bytes(32));
        if ($user->api_token !== $token) {
            $user->api_token = $token;
            $user->save();
        }

        $user->load(['centro', 'centros']);
        $userData = array_merge($user->toArray(), [
            'id' => $user->id_user,
            'id_user' => $user->id_user,
            'name' => $user->nombre,
            'role' => $user->rol,
            'token' => $token,
        ]);

        if ($credentials['password'] === '12345') {
            return response()->json([
                'success' => true,
                'debe_cambiar_password' => true,
                'message' => 'Debes cambiar la contraseña por defecto para poder ingresar.',
                'token' => $token,
                'access_token' => $token,
                'token_type' => 'Bearer',
                'user' => $userData
            ]);
        }

        return response()->json([
            'success' => true,
            'message' => 'Login correcto',
            'token' => $token,
            'access_token' => $token,
            'token_type' => 'Bearer',
            'user' => $userData
        ]);
    }

    public function logout(Request $request)
    {
        $token = $request->bearerToken() ?? $request->header('X-Auth-Token') ?? $request->input('api_token');
        if ($token) {
            User::where('api_token', $token)->update(['api_token' => null]);
        }

        return response()->json([
            'success' => true,
            'message' => 'Sesión cerrada correctamente.'
        ], 200);
    }

    public function me(Request $request)
    {
        $user = $request->user() ?? $request->attributes->get('authenticated_user');
        if (!$user) {
            $token = $request->bearerToken() ?? $request->input('api_token');
            if ($token) {
                $user = User::where('api_token', $token)->first();
            }
        }

        if (!$user) {
            return response()->json(['success' => false, 'message' => 'No autenticado'], 401);
        }

        $user->load(['centro', 'centros']);
        return response()->json([
            'success' => true,
            'user' => array_merge($user->toArray(), [
                'id' => $user->id_user,
                'id_user' => $user->id_user,
                'name' => $user->nombre,
                'role' => $user->rol,
            ])
        ], 200);
    }

    public function index(Request $request)
    {
        $query = User::with(['centro', 'centros']);

        if ($request->has('rol')) {
            $query->where('rol', $request->input('rol'));
        }
        if ($request->has('estado')) {
            $query->where('estado', $request->input('estado'));
        }
        if ($request->has('search')) {
            $s = $request->input('search');
            $query->where(function($q) use ($s) {
                $q->where('nombre', 'like', "%{$s}%")
                  ->orWhere('email', 'like', "%{$s}%");
            });
        }

        // Soporte de paginación si se solicita explícitamente
        if ($request->has('page') || $request->has('per_page')) {
            $perPage = (int) $request->input('per_page', 15);
            return response()->json($query->paginate($perPage), 200);
        }

        return response()->json($query->get(), 200);
    }

    public function updateRole(Request $request)
    {
        $request->validate([
            'id_user' => 'required|exists:users,id_user',
            'rol' => 'required|in:super_admin,admin,encargados,usuario,repartidor',
        ]);

        $user = User::find($request->id_user);
        $user->rol = $request->rol;
        $user->save();

        return response()->json(['success' => true, 'user' => $user], 200);
    }

    public function store(Request $request)
    {
        $request->validate([
            'nombre' => 'required|string|max:255',
            'apellido' => 'nullable|string|max:255',
            'email' => 'required|email|unique:users,email',
            'rol' => 'required|in:super_admin,admin,encargados,usuario,repartidor',
            'id_centro' => 'nullable|exists:centros_trabajo,id_centro',
            'id_centros' => 'nullable|array',
            'id_centros.*' => 'exists:centros_trabajo,id_centro',
        ]);

        $primaryCentro = $request->id_centro;
        if ($request->has('id_centros') && is_array($request->id_centros) && !empty($request->id_centros)) {
            $primaryCentro = $request->id_centros[0];
        }

        $user = User::create([
            'nombre' => $request->nombre,
            'apellido' => $request->apellido ?? '',
            'email' => $request->email,
            'password_hash' => \Illuminate\Support\Facades\Hash::make('12345'),
            'rol' => $request->rol,
            'id_centro' => $primaryCentro,
            'estado' => 'activo',
            'fecha_creacion' => now(),
        ]);

        if ($request->has('id_centros') && is_array($request->id_centros)) {
            $user->centros()->sync($request->id_centros);
        } elseif ($primaryCentro) {
            $user->centros()->sync([$primaryCentro]);
        }

        try {
            Mail::to($user->email)->send(new UserRegistered($user, '12345'));
        } catch (\Exception $e) {
            \Illuminate\Support\Facades\Log::error("Error enviando correo de registro: " . $e->getMessage());
        }

        return response()->json([
            'success' => true,
            'message' => 'Usuario creado y activado correctamente.',
            'user' => $user->load(['centro', 'centros'])
        ], 201);
    }

    public function aprobar(Request $request)
    {
        $request->validate([
            'id_user' => 'required|exists:users,id_user',
        ]);

        $user = User::find($request->id_user);
        $user->estado = 'activo';
        $user->save();

        try {
            Mail::to($user->email)->send(new UserApproved($user));
        } catch (\Exception $e) {
            \Illuminate\Support\Facades\Log::error("Error enviando correo de aprobación: " . $e->getMessage());
        }

        return response()->json([
            'success' => true,
            'message' => 'Usuario aprobado correctamente.',
            'user' => $user
        ], 200);
    }

    public function rechazar(Request $request)
    {
        $request->validate([
            'id_user' => 'required|exists:users,id_user',
        ]);

        $user = User::find($request->id_user);
        $user->estado = 'rechazado';
        $user->save();

        try {
            Mail::to($user->email)->send(new UserRejected($user));
        } catch (\Exception $e) {
            \Illuminate\Support\Facades\Log::error("Error enviando correo de rechazo: " . $e->getMessage());
        }

        return response()->json([
            'success' => true,
            'message' => 'Usuario rechazado correctamente.',
            'user' => $user
        ], 200);
    }

    public function destroy(Request $request)
    {
        $request->validate([
            'id_user' => 'required|exists:users,id_user',
        ]);

        $user = User::find($request->id_user);

        // Si el usuario es super_admin, validar que no sea el único activo
        if ($user->rol === 'super_admin') {
            $superAdminsCount = User::where('rol', 'super_admin')->where('estado', 'activo')->count();
            if ($superAdminsCount <= 1) {
                return response()->json([
                    'success' => false,
                    'message' => 'No puedes eliminar al único Super Administrador activo del sistema.'
                ], 400);
            }
        }

        // Verificar si tiene pedidos asociados en la base de datos
        $hasOrders = \Illuminate\Support\Facades\DB::table('pedidos')->where('id_user', $request->id_user)->exists();
        if ($hasOrders) {
            return response()->json([
                'success' => false,
                'message' => 'No se puede eliminar el usuario porque tiene pedidos asociados en el sistema.'
            ], 400);
        }

        $user->delete();

        return response()->json([
            'success' => true,
            'message' => 'Usuario eliminado correctamente.'
        ], 200);
    }

    public function update(Request $request)
    {
        $existingUser = User::find($request->id_user);
        $emailUnchanged = $existingUser
            && strtolower(trim((string) $existingUser->email)) === strtolower(trim((string) $request->email));

        // Si el email no cambia, no se exige formato estricto (usuarios importados con emails antiguos)
        $emailRules = $emailUnchanged
            ? 'required|string|max:255'
            : 'required|email|max:255|unique:users,email,' . $request->id_user . ',id_user';

        $request->validate([
            'id_user' => 'required|exists:users,id_user',
            'nombre' => 'required|string|max:255',
            'apellido' => 'nullable|string|max:255',
            'email' => $emailRules,
            'rol' => 'required|in:super_admin,admin,encargados,usuario,repartidor',
            'password' => 'nullable|string|min:4',
            'id_centro' => 'nullable|exists:centros_trabajo,id_centro',
            'id_centros' => 'nullable|array',
        ], [
            'email.email' => 'El correo electrónico no tiene un formato válido.',
            'email.unique' => 'Ese correo electrónico ya está registrado por otro usuario.',
            'nombre.required' => 'El nombre es obligatorio.',
            'password.min' => 'La contraseña debe tener al menos 4 caracteres.',
        ]);

        $user = $existingUser;

        // Si se cambia el rol de super_admin a otro, validar que no sea el único activo
        if ($user->rol === 'super_admin' && $request->rol !== 'super_admin') {
            $superAdminsCount = User::where('rol', 'super_admin')->where('estado', 'activo')->count();
            if ($superAdminsCount <= 1) {
                return response()->json([
                    'success' => false,
                    'message' => 'No puedes cambiar el rol al único Super Administrador activo del sistema.'
                ], 400);
            }
        }

        $user->nombre = trim((string) $request->nombre);
        if ($request->has('apellido')) {
            $apellido = trim((string) $request->apellido);
            $user->apellido = $apellido !== '' ? $apellido : null;
        }
        $user->email = trim((string) $request->email);
        $user->rol = $request->rol;

        if ($request->has('id_centros') && is_array($request->id_centros)) {
            $user->centros()->sync($request->id_centros);
            $user->id_centro = !empty($request->id_centros) ? $request->id_centros[0] : null;
        } elseif ($request->has('id_centro')) {
            $user->id_centro = $request->id_centro;
            if ($request->id_centro) {
                $user->centros()->sync([$request->id_centro]);
            } else {
                $user->centros()->detach();
            }
        }

        if ($request->filled('password')) {
            $user->password_hash = \Illuminate\Support\Facades\Hash::make($request->password);
        }

        $user->save();
        $user->load(['centro', 'centros']);

        return response()->json([
            'success' => true,
            'message' => 'Datos Actualizados correctamente',
            'user' => $user
        ], 200);
    }

    public function solicitarRestablecimiento(Request $request)
    {
        $request->validate([
            'email' => 'required|email|exists:users,email',
        ]);

        $user = User::where('email', $request->email)->first();
        $user->solicita_restablecimiento = true;
        $user->save();

        return response()->json([
            'success' => true,
            'message' => 'Solicitud de restablecimiento registrada correctamente.'
        ], 200);
    }

    public function enviarRestablecimiento(Request $request)
    {
        $request->validate([
            'id_user' => 'required|exists:users,id_user',
        ]);

        $user = User::find($request->id_user);
        
        // Generar una contraseña temporal aleatoria de 8 caracteres
        $tempPassword = substr(str_shuffle("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%"), 0, 8);
        
        $user->password_hash = \Illuminate\Support\Facades\Hash::make($tempPassword);
        $user->solicita_restablecimiento = false;
        $user->save();

        try {
            Mail::to($user->email)->send(new PasswordResetMail($user, $tempPassword));
        } catch (\Exception $e) {
            \Illuminate\Support\Facades\Log::error("Error enviando correo de restablecimiento: " . $e->getMessage());
        }

        return response()->json([
            'success' => true,
            'message' => 'Correo de restablecimiento enviado correctamente.'
        ], 200);
    }

    public function cambiarPasswordObligatorio(Request $request)
    {
        $request->validate([
            'id_user' => 'required|exists:users,id_user',
            'password' => 'required|string|min:4',
        ]);

        $user = User::find($request->id_user);
        $user->password_hash = \Illuminate\Support\Facades\Hash::make($request->password);
        $user->save();

        return response()->json([
            'success' => true,
            'message' => 'Contraseña actualizada correctamente.'
        ], 200);
    }

    public function updateProfile(Request $request)
    {
        $request->validate([
            'id_user' => 'required|exists:users,id_user',
            'nombre' => 'required|string|max:255',
            'apellido' => 'nullable|string|max:255',
            'email' => 'required|email|unique:users,email,' . $request->id_user . ',id_user',
            'telefono' => 'nullable|string|max:255',
            'direccion' => 'nullable|string|max:255',
            'foto_perfil_base64' => 'nullable|string',
            'foto_perfil_clear' => 'nullable',
        ]);

        $user = User::find($request->id_user);
        $user->nombre = $request->nombre;
        $user->apellido = $request->apellido;
        $user->email = $request->email;
        $user->telefono = $request->telefono;
        $user->direccion = $request->direccion;

        if ($request->foto_perfil_clear === true || $request->foto_perfil_clear === 'true') {
            if ($user->foto_perfil) {
                $oldPath = public_path(ltrim($user->foto_perfil, '/'));
                if (file_exists($oldPath)) {
                    @unlink($oldPath);
                }
                $user->foto_perfil = null;
            }
        }

        if ($request->filled('foto_perfil_base64')) {
            $base64 = $request->foto_perfil_base64;
            if (preg_match('/^data:image\/([a-zA-Z0-9+.-]+);base64,/', $base64, $type)) {
                $data = substr($base64, strpos($base64, ',') + 1);
                $ext = strtolower($type[1]);
                if ($ext === 'jpeg') {
                    $ext = 'jpg';
                }

                if (in_array($ext, ['jpg', 'gif', 'png', 'webp'])) {
                    $decodedData = base64_decode($data);
                    if ($decodedData !== false) {
                        // Delete old profile photo if it exists
                        if ($user->foto_perfil) {
                            $oldPath = public_path(ltrim($user->foto_perfil, '/'));
                            if (file_exists($oldPath)) {
                                @unlink($oldPath);
                            }
                        }

                        $filename = 'profile_' . $user->id_user . '_' . time() . '.' . $ext;
                        $dir = public_path('uploads/profiles');
                        if (!file_exists($dir)) {
                            mkdir($dir, 0755, true);
                        }
                        file_put_contents($dir . DIRECTORY_SEPARATOR . $filename, $decodedData);
                        $user->foto_perfil = '/uploads/profiles/' . $filename;
                    }
                }
            }
        }

        $user->save();
        $user->load(['centro', 'centros']);

        return response()->json([
            'success' => true,
            'message' => 'Perfil actualizado correctamente.',
            'user' => array_merge($user->toArray(), [
                'id' => $user->id_user,
                'id_user' => $user->id_user,
                'name' => $user->nombre,
                'role' => $user->rol,
                'foto_perfil' => $user->foto_perfil,
            ])
        ], 200);
    }

    /**
     * Importar operarios y centros de trabajo desde un archivo .xls / .xlsx
     */
    public function importarExcel(Request $request)
    {
        $request->validate([
            'archivo' => 'required|file',
        ]);

        @set_time_limit(120);

        $file = $request->file('archivo');
        if (!$file || !$file->isValid()) {
            return response()->json(['success' => false, 'message' => 'Archivo no válido.'], 400);
        }

        $ext = strtolower((string) $file->getClientOriginalExtension());
        if (!in_array($ext, ['xls', 'xlsx', 'csv'], true)) {
            return response()->json(['success' => false, 'message' => 'Formato no soportado. Sube un archivo .xls, .xlsx o .csv.'], 422);
        }

        try {
            $spreadsheet = \PhpOffice\PhpSpreadsheet\IOFactory::load($file->getRealPath());
            $sheet = $spreadsheet->getActiveSheet();
            $rows = $sheet->toArray(null, true, true, true);

            if (count($rows) < 2) {
                return response()->json(['success' => false, 'message' => 'El archivo Excel no contiene filas de datos.'], 422);
            }

            // Detectar columnas por cabecera (con respaldo a las letras estándar del Excel de trabajadores)
            $headerRow = $rows[1] ?? [];
            $colMap = [
                'nombre' => 'D',
                'apellido' => 'F',
                'email' => 'E',
                'email_alt' => 'EG',
                'telefono' => 'C',
                'direccion' => 'T',
                'ciudad' => 'X',
                'centro' => 'AJ',
            ];

            foreach ($headerRow as $colLetter => $headerVal) {
                $h = mb_strtoupper(trim((string) $headerVal));
                if ($h === 'NOMBRE') $colMap['nombre'] = $colLetter;
                elseif ($h === 'APELLIDOS' || $h === 'APELLIDO') $colMap['apellido'] = $colLetter;
                elseif (($h === 'CORREO ELECTRONICO' || $h === 'EMAIL' || $h === 'CORREO') && !isset($foundPrimaryEmail)) {
                    $colMap['email'] = $colLetter;
                    $foundPrimaryEmail = true;
                }
                elseif ($h === 'TELEFONO MOVIL' || $h === 'TELEFONO') $colMap['telefono'] = $colLetter;
                elseif ($h === 'DIRECCION') $colMap['direccion'] = $colLetter;
                elseif ($h === 'LOCALIDAD' || $h === 'CIUDAD') $colMap['ciudad'] = $colLetter;
                elseif ($h === 'CENTRO DE TRABAJO' || $h === 'CENTRO') $colMap['centro'] = $colLetter;
            }

            $passwordHash = Hash::make('12345');
            $usersCreated = 0;
            $usersExisting = 0;
            $skippedNoEmail = 0;
            $centrosCreated = 0;
            $assignmentsCreated = 0;

            $centroCache = [];
            foreach (\App\Models\WorkCenter::all() as $c) {
                $centroCache[mb_strtolower(trim($c->nombre))] = $c->id_centro;
            }

            \Illuminate\Support\Facades\DB::beginTransaction();

            foreach ($rows as $rNum => $r) {
                if ($rNum === 1) continue;

                $nombre = trim(preg_replace('/\s+/', ' ', (string) ($r[$colMap['nombre']] ?? '')));
                $apellido = trim(preg_replace('/\s+/', ' ', (string) ($r[$colMap['apellido']] ?? '')));
                if ($nombre === '' && $apellido === '') continue;

                $emailRaw = trim((string) ($r[$colMap['email']] ?? ''));
                if ($emailRaw === '' && isset($r[$colMap['email_alt']])) {
                    $emailRaw = trim((string) $r[$colMap['email_alt']]);
                }
                $email = mb_strtolower(preg_replace('/\s+/', '', $emailRaw));

                if ($email === '') {
                    $skippedNoEmail++;
                    continue;
                }

                $telefono = trim(preg_replace('/\s+/', ' ', (string) ($r[$colMap['telefono']] ?? '')));
                $direccion = trim(preg_replace('/\s+/', ' ', (string) ($r[$colMap['direccion']] ?? '')));
                $ciudad = trim(preg_replace('/\s+/', ' ', (string) ($r[$colMap['ciudad']] ?? '')));
                $centroRaw = trim((string) ($r[$colMap['centro']] ?? ''));

                $cleanCentroRaw = preg_replace('/^CENTRO:\s*/iu', 'CENTROS: ', $centroRaw);
                $centerNames = \Database\Seeders\StandardProductsSeeder::splitCenterName($cleanCentroRaw);
                if (empty($centerNames) && $centroRaw !== '') {
                    $fallback = trim(preg_replace('/\s+/', ' ', strtok($centroRaw, "\r\n")));
                    if (mb_strlen($fallback) > 2) {
                        $centerNames = [$fallback];
                    }
                }

                $centerIds = [];
                foreach ($centerNames as $cName) {
                    $cNameClean = mb_substr(trim(preg_replace('/\s+/', ' ', $cName)), 0, 100);
                    if ($cNameClean === '') continue;
                    $key = mb_strtolower($cNameClean);
                    if (!isset($centroCache[$key])) {
                        $wc = new \App\Models\WorkCenter();
                        $wc->nombre = $cNameClean;
                        $wc->direccion = $cNameClean;
                        $wc->ciudad = $ciudad !== '' ? mb_substr($ciudad, 0, 100) : 'Cáceres';
                        $wc->fecha_registro = now();
                        $wc->save();
                        $centroCache[$key] = $wc->id_centro;
                        $centrosCreated++;
                    }
                    $centerIds[] = $centroCache[$key];
                }
                $centerIds = array_values(array_unique($centerIds));
                $firstCenterId = $centerIds[0] ?? null;

                $user = User::where('email', $email)->first();
                if (!$user) {
                    $user = new User();
                    $user->nombre = mb_substr($nombre, 0, 100);
                    $user->apellido = mb_substr($apellido, 0, 255);
                    $user->email = mb_substr($email, 0, 100);
                    $user->telefono = $telefono !== '' ? mb_substr($telefono, 0, 255) : null;
                    $user->direccion = $direccion !== '' ? mb_substr($direccion, 0, 255) : ($ciudad !== '' ? mb_substr($ciudad, 0, 255) : null);
                    $user->password_hash = $passwordHash;
                    $user->rol = 'usuario';
                    $user->estado = 'activo';
                    $user->id_centro = $firstCenterId;
                    $user->solicita_restablecimiento = 0;
                    $user->save();
                    $usersCreated++;
                } else {
                    if ($firstCenterId && (!$user->id_centro || !\App\Models\WorkCenter::where('id_centro', $user->id_centro)->exists())) {
                        $user->id_centro = $firstCenterId;
                        $user->save();
                    }
                    $usersExisting++;
                }

                foreach ($centerIds as $cid) {
                    $inserted = \Illuminate\Support\Facades\DB::table('centro_user')->insertOrIgnore([
                        'id_user' => $user->id_user,
                        'id_centro' => $cid,
                    ]);
                    if ($inserted) {
                        $assignmentsCreated++;
                    }
                }
            }

            \Illuminate\Support\Facades\DB::commit();

            if ($usersCreated === 0 && $usersExisting > 0) {
                $msg = ($centrosCreated === 0 && $assignmentsCreated === 0)
                    ? "Los usuarios del archivo ya existen en el sistema ($usersExisting usuarios ya registrados)."
                    : "Los usuarios del archivo ya existen en el sistema ($usersExisting existentes). Se añadieron $centrosCreated centros nuevos y $assignmentsCreated asignaciones.";
            } else {
                $msg = "Importación completada: $usersCreated usuarios creados, $usersExisting ya existentes, $centrosCreated centros nuevos, $assignmentsCreated asignaciones ($skippedNoEmail omitidos sin correo).";
            }

            return response()->json([
                'success' => true,
                'message' => $msg,
                'stats' => [
                    'users_created' => $usersCreated,
                    'users_existing' => $usersExisting,
                    'skipped_no_email' => $skippedNoEmail,
                    'centros_created' => $centrosCreated,
                    'centro_user_links' => $assignmentsCreated,
                ],
            ], 200);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\DB::rollBack();
            return response()->json([
                'success' => false,
                'message' => 'Error al procesar el archivo Excel: ' . $e->getMessage(),
            ], 500);
        }
    }
}