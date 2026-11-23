# StockLimp

Plataforma integral multiplataforma (Web, Android e iOS) para la gestión de inventario, pedidos de material, centros de trabajo, control horario y vacaciones en empresas de limpieza.

---

## Funcionalidades principales

- **Gestión de Productos e Inventario**: alta, edición, eliminación, control de stock, marcado de productos tóxicos, visualización de imágenes, fichas técnicas en PDF y exportación a Excel.
- **Pedidos de Material**: creación y modificación de pedidos por centro de trabajo (habilitado para operarios del día 2 al 20 de cada mes), seguimiento y cambio de estado (`PENDIENTE`, `EN_PREPARACION`, `ENTREGADO`, `CANCELADO`) y exportación a Excel.
- **Centros de Trabajo**: administración de centros, direcciones (con enlace a Google Maps) y asignación de operarios.
- **Control Horario (Fichajes)**: registro de entrada, pausa (con comentarios y justificante) y salida de turno, con seguimiento de jornada semanal (40h).
- **Gestión de Vacaciones**: solicitud de días por parte de los trabajadores y aprobación/rechazo desde administración.
- **Panel de Control y Analítica**: gestión de usuarios, aprobación de altas, consulta semanal de horas trabajadas por usuario y métricas generales.
- **Asistente IA**: chat de soporte conectado a Google AI Studio (Gemini API) a través del backend (`POST /api/chat`).

---

## Roles del sistema

| Rol | Accesos principales |
| :--- | :--- |
| **Super Administrador (`super_admin`) / Administrador (`admin`)** | Productos, Pedidos, Centros, Control Horario, Dar de alta, Control de Personal (incluyendo registro semanal de horas), Vacaciones, Analítica y Descargas. |
| **Repartidor (`repartidor`)** | Gestión de estados de Pedidos (individual y masivo), Control Horario y Descargas. |
| **Operario (`usuario`)** | Mis Pedidos (sus centros asignados), Control Horario, Vacaciones y Descargas. |

---

## Stack tecnológico

- **Backend (`back/`)**: PHP / Laravel, MySQL (`stocklimp`), `maatwebsite/excel`, integración con Google AI Studio (Gemini API).
- **Frontend (`front/`)**: React Native, Expo, Expo Router, React Native Web, TypeScript.
- **Contenedores / Despliegue**: `docker-compose.yml` (MySQL 8.0 + Laravel + Expo) y `render.yaml`.

---

## Cómo levantar el proyecto en local (XAMPP)

1. **Base de datos (MySQL)**:
   - Inicia **MySQL** en el Panel de Control de XAMPP (`127.0.0.1:3306`, base de datos `stocklimp`, usuario `root` sin contraseña).
   - *(Solo la primera vez)* ejecuta las migraciones y seeders:
     ```powershell
     cd back
     php artisan migrate --seed
     ```

2. **Backend (Laravel)**:
   - Configura las variables en `back/.env` (incluyendo `GEMINI_API_KEY` si deseas usar el asistente IA).
   - Arranca el servidor:
     ```powershell
     cd back
     php artisan serve
     ```

3. **Frontend (Expo)**:
   ```powershell
   cd front
   npm install
   npm run web
   ```
   *(También puedes usar `npm start` para abrir el menú de Expo para Web, Android o iOS.)*

---

## Levantar con Docker

```powershell
docker compose up -d --build
```
