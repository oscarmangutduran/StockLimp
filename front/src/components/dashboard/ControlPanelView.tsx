import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Platform,
  ActivityIndicator,
  Modal,
  Alert,
  Animated,
  Linking,
  useWindowDimensions,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import ModalAlert from '@/components/common/ModalAlert';
import NativeSelect from '@/components/ui/NativeSelect';
import AnnualBajasCalendar from './AnnualBajasCalendar';
import { styles } from '../../css/ControlPanelView.styles';

interface CenterRef {
  id_centro: number;
  nombre: string;
  direccion?: string;
  ciudad?: string;
}

interface User {
  id_user: number;
  nombre: string;
  apellido?: string;
  email: string;
  rol: string;
  estado: string;
  id_centro?: number | null;
  centro?: CenterRef | null;
  centros?: CenterRef[];
  fecha_creacion?: string;
  created_at?: string;
}

interface UserWeekHours {
  semana_key: string;
  fecha_inicio: string;
  fecha_fin: string;
  segundos_trabajados: number;
  dias_trabajados: number;
  num_fichajes: number;
  en_curso: boolean;
  cumple_jornada: boolean;
}

interface UserFichajeItem {
  id: number;
  id_user: number;
  hora_entrada: string;
  hora_salida: string | null;
  estado: 'trabajando' | 'en_pausa' | 'finalizado';
  comentarios?: string;
  segundos: number;
}

interface ControlPanelViewProps {
  baseUrl: string;
  currentUser: { id_user: number; rol?: string; email?: string };
}

const mockUsers: User[] = [
  { id_user: 1, nombre: "Oscar Mangut", email: "oscar@stocklimp.com", rol: "super_admin", estado: "activo", id_centro: null, fecha_creacion: "2026-06-17" },
  { id_user: 2, nombre: "Admin Sistema", email: "admin@stocklimp.com", rol: "admin", estado: "activo", id_centro: null, fecha_creacion: "2026-06-17" },
  { id_user: 3, nombre: "Operario Almacén", email: "almacen@stocklimp.com", rol: "usuario", estado: "activo", id_centro: 1, fecha_creacion: "2026-06-17" },
  { id_user: 4, nombre: "pepe", email: "pepe@stocklimp.com", rol: "usuario", estado: "activo", id_centro: 2, fecha_creacion: "2026-06-17" }
];

export default function ControlPanelView({ baseUrl, currentUser }: ControlPanelViewProps) {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;
  const isCompact = width < 1240;
  const isMobile = width < 768;
  const [users, setUsers] = useState<User[]>([]);
  const [centers, setCenters] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(6);

  // Search animation states
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const searchWidth = React.useRef(new Animated.Value(220)).current;

  const handleSearchFocus = () => {
    setIsSearchFocused(true);
    Animated.timing(searchWidth, {
      toValue: 320,
      duration: 250,
      useNativeDriver: false,
    }).start();
  };

  const handleSearchBlur = () => {
    setIsSearchFocused(false);
    Animated.timing(searchWidth, {
      toValue: 220,
      duration: 250,
      useNativeDriver: false,
    }).start();
  };

  // Metrics states
  const [userCount, setUserCount] = useState(11);
  const [productCount, setProductCount] = useState(8);
  const [orderCount, setOrderCount] = useState(6);
  const [centerCount, setCenterCount] = useState(4);

  // Modal create / edit user
  const [modalVisible, setModalVisible] = useState(false);
  const [isCreatingUser, setIsCreatingUser] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);

  // Modal user hours by week & admin fichajes management
  const [hoursModalVisible, setHoursModalVisible] = useState(false);
  const [hoursUser, setHoursUser] = useState<User | null>(null);
  const [hoursLoading, setHoursLoading] = useState(false);
  const [userHours, setUserHours] = useState<UserWeekHours[]>([]);
  const [userFichajes, setUserFichajes] = useState<UserFichajeItem[]>([]);
  const [hoursModalTab, setHoursModalTab] = useState<'resumen' | 'fichajes' | 'bajas'>('resumen');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');
  const [stipulatedHours, setStipulatedHours] = useState('40');

  // Inline create/edit fichaje form (Admin / Super Admin)
  const [fichajeFormOpen, setFichajeFormOpen] = useState(false);
  const [editingFichajeId, setEditingFichajeId] = useState<number | null>(null);
  const [fichajeFecha, setFichajeFecha] = useState('');
  const [fichajeHoraEntrada, setFichajeHoraEntrada] = useState('08:00');
  const [fichajeHoraSalida, setFichajeHoraSalida] = useState('16:00');
  const [fichajeEstado, setFichajeEstado] = useState<'trabajando' | 'en_pausa' | 'finalizado'>('finalizado');
  const [fichajeComentarios, setFichajeComentarios] = useState('');
  const [fichajeSaving, setFichajeSaving] = useState(false);

  const canManageTimeTracking =
    currentUser?.rol === 'admin' || currentUser?.rol === 'super_admin';

  // Form states
  const [formNombre, setFormNombre] = useState('');
  const [formApellido, setFormApellido] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formRol, setFormRol] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formCentroId, setFormCentroId] = useState<string>('');
  const [formCentroIds, setFormCentroIds] = useState<number[]>([]);

  // Custom Alert state
  const [alertConfig, setAlertConfig] = useState<{ visible: boolean; title?: string; message: string; showCancel?: boolean; onConfirm?: () => void }>({ visible: false, message: '' });
  const [importingExcel, setImportingExcel] = useState(false);
  const excelInputRef = React.useRef<any>(null);

  const canImportUsers =
    currentUser?.email?.toLowerCase() === 'personal@adarvelimpiezas.net' ||
    currentUser?.rol === 'super_admin';

  const uploadExcelFormData = async (formData: FormData) => {
    setImportingExcel(true);
    try {
      const response = await fetch(`${baseUrl}/usuarios/importar-excel`, {
        method: 'POST',
        body: formData,
      });
      const data = await response.json();
      if (response.ok && data.success) {
        await fetchUsersAndMetrics();
        showAlert(data.message || 'Archivo importado correctamente.', 'Importación completada');
      } else {
        showAlert(data.message || 'No se pudo importar el archivo .xls.', 'Error');
      }
    } catch (error) {
      console.error('Error subiendo Excel:', error);
      showAlert('Error de conexión al subir el archivo .xls.', 'Error');
    } finally {
      setImportingExcel(false);
    }
  };

  const handleUploadExcelClick = async () => {
    if (Platform.OS === 'web') {
      excelInputRef.current?.click();
      return;
    }
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: [
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'text/csv',
        ],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets || res.assets.length === 0) return;
      const asset = res.assets[0];
      const formData = new FormData();
      formData.append('archivo', {
        uri: asset.uri,
        name: asset.name || 'trabajadores.xls',
        type: asset.mimeType || 'application/vnd.ms-excel',
      } as any);
      await uploadExcelFormData(formData);
    } catch (err) {
      console.error(err);
      showAlert('No se pudo seleccionar el archivo.', 'Error');
    }
  };

  const handleWebExcelSelected = async (e: any) => {
    const file = e.target?.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('archivo', file);
    e.target.value = '';
    await uploadExcelFormData(formData);
  };

  const showAlert = (message: string, title = 'Aviso') => setAlertConfig({ visible: true, title, message, showCancel: false, onConfirm: undefined });

  const fetchUsersAndMetrics = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${baseUrl}/usuarios`);
      if (response.ok) {
        const data = await response.json();
        setUsers(data);
        setUserCount(data.length);
      } else {
        setUsers(mockUsers);
        setUserCount(11);
      }

      // Fetch other lists for counts
      const productsRes = await fetch(`${baseUrl}/productos`);
      if (productsRes.ok) {
        const data = await productsRes.json();
        setProductCount(data.length);
      }

      const ordersRes = await fetch(`${baseUrl}/pedidos`);
      if (ordersRes.ok) {
        const data = await ordersRes.json();
        setOrderCount(data.length);
      }

      const centersRes = await fetch(`${baseUrl}/centros_trabajo`);
      if (centersRes.ok) {
        const data = await centersRes.json();
        setCenters(data);
        setCenterCount(data.length);
      }

    } catch (error) {
      console.log('Error fetching metrics, using mocks:', error);
      setUsers(mockUsers);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsersAndMetrics();
  }, []);

  // Reset pagination on search or items per page change
  useEffect(() => {
    setCurrentPage(1);
  }, [search, itemsPerPage]);

  const handleOpenCreate = () => {
    setSelectedUser(null);
    setIsCreatingUser(true);
    setFormNombre('');
    setFormApellido('');
    setFormEmail('');
    setFormRol('usuario');
    setFormPassword('');
    setFormCentroId('');
    setFormCentroIds([]);
    setModalVisible(true);
  };

  const handleOpenEdit = (user: User) => {
    setSelectedUser(user);
    setIsCreatingUser(false);
    setFormNombre(user.nombre);
    setFormApellido(user.apellido || '');
    setFormEmail(user.email);
    setFormRol(user.rol);
    setFormPassword('');
    const currentCentroId = user.id_centro
      ? user.id_centro.toString()
      : (user.centros && user.centros.length > 0 ? user.centros[0].id_centro.toString() : '');
    setFormCentroId(currentCentroId);

    const initialCenterIds = (user.centros && user.centros.length > 0)
      ? user.centros.map((c) => c.id_centro)
      : (user.id_centro ? [user.id_centro] : []);
    setFormCentroIds(initialCenterIds);
    setModalVisible(true);
  };

  const handleSaveUser = async () => {
    if (!formNombre.trim() || !formEmail.trim() || (isCreatingUser && !formApellido.trim())) {
      showAlert(
        isCreatingUser
          ? 'Nombre, Apellido y Correo Electrónico son campos obligatorios.'
          : 'Nombre y Email son campos obligatorios.'
      );
      return;
    }

    setLoading(true);
    try {
      if (isCreatingUser) {
        const createPayload = {
          nombre: formNombre.trim(),
          apellido: formApellido.trim(),
          email: formEmail.trim(),
          rol: formRol || 'usuario',
          id_centros: formCentroIds,
          id_centro: formCentroIds.length > 0 ? formCentroIds[0] : null,
        };

        const response = await fetch(`${baseUrl}/usuarios`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify(createPayload),
        });

        const resData = await response.json();
        if (response.ok && resData.success) {
          await fetchUsersAndMetrics();
          setModalVisible(false);
          showAlert('Usuario creado correctamente (contraseña inicial: 12345).', 'Usuario creado');
        } else {
          showAlert(resData.message || 'Error al crear el usuario.');
          setLoading(false);
        }
        return;
      }

      const payload = {
        id_user: selectedUser?.id_user,
        nombre: formNombre.trim(),
        apellido: formApellido.trim(),
        email: formEmail.trim(),
        rol: formRol,
        password: formPassword.trim() || null,
        id_centros: formCentroIds,
        id_centro: formCentroIds.length > 0 ? formCentroIds[0] : null
      };

      const response = await fetch(`${baseUrl}/usuarios/update`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(payload),
      });

      let resData: any = {};
      try {
        resData = await response.json();
      } catch {
        resData = {};
      }

      if (response.ok && resData.success) {
        // Reflejar los cambios al instante en la tabla
        if (resData.user) {
          setUsers((prev) =>
            prev.map((u) => (u.id_user === resData.user.id_user ? { ...u, ...resData.user } : u))
          );
        }
        setModalVisible(false);
        await fetchUsersAndMetrics();
        showAlert('Datos actualizados correctamente', 'Usuario actualizado');
      } else {
        const firstValidationError =
          resData?.errors && typeof resData.errors === 'object'
            ? (Object.values(resData.errors)[0] as string[] | undefined)?.[0]
            : undefined;
        showAlert(firstValidationError || resData.message || 'Error al actualizar el usuario.', 'Error');
        setLoading(false);
      }
    } catch (error) {
      console.error(error);
      showAlert('Error de red al guardar.', 'Error');
      setLoading(false);
    }
  };

  const handleResetPassword = async (user: User) => {
    const executeReset = async () => {
      setLoading(true);
      try {
        const response = await fetch(`${baseUrl}/usuarios/enviar-restablecimiento`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id_user: user.id_user }),
        });
        const resData = await response.json();
        if (response.ok && resData.success) {
          showAlert('Se ha enviado un correo con la nueva contraseña temporal al usuario.');
        } else {
          showAlert(resData.message || 'No se pudo restablecer la contraseña.');
        }
      } catch (error) {
        console.error(error);
        showAlert('Error de conexión.');
      } finally {
        setLoading(false);
      }
    };

    setAlertConfig({
      visible: true,
      title: 'Restablecer Contraseña',
      message: `¿Deseas restablecer la contraseña de ${user.nombre}?`,
      showCancel: true,
      onConfirm: () => {
        setAlertConfig({ visible: false, message: '' });
        executeReset();
      }
    });
  };

  const handleDeleteUser = async (user: User) => {
    if (user.id_user === currentUser?.id_user) {
      showAlert('No puedes eliminarte a ti mismo del sistema.');
      return;
    }

    const executeDelete = async () => {
      setLoading(true);
      try {
        const response = await fetch(`${baseUrl}/usuarios/delete`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id_user: user.id_user }),
        });
        const data = await response.json();
        if (response.ok && data.success) {
          fetchUsersAndMetrics();
        } else {
          showAlert(data.message || 'No se pudo eliminar el usuario.');
          setLoading(false);
        }
      } catch (error) {
        console.error(error);
        showAlert('Error de conexión.');
        setLoading(false);
      }
    };

    setAlertConfig({
      visible: true,
      title: 'Eliminar Usuario',
      message: `¿Estás seguro de que deseas eliminar a ${user.nombre}?`,
      showCancel: true,
      onConfirm: () => {
        setAlertConfig({ visible: false, message: '' });
        executeDelete();
      }
    });
  };

  const formatSecondsToReadable = (secs: number) => {
    const safe = Math.max(0, Math.floor(secs));
    const h = Math.floor(safe / 3600);
    const m = Math.floor((safe % 3600) / 60);
    const s = safe % 60;
    const hms = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    return `${h}h ${m.toString().padStart(2, '0')}m (${hms})`;
  };

  const fetchUserHours = async (idUser: number, fromDate = filterDateFrom, toDate = filterDateTo) => {
    setHoursLoading(true);
    try {
      const params = new URLSearchParams();
      if (fromDate.trim()) params.append('fecha_desde', fromDate.trim());
      if (toDate.trim()) params.append('fecha_hasta', toDate.trim());
      const queryStr = params.toString() ? `?${params.toString()}` : '';

      const response = await fetch(`${baseUrl}/fichajes/usuario/${idUser}${queryStr}`);
      const data = await response.json();
      if (response.ok && data.success) {
        setUserHours(Array.isArray(data.semanas) ? data.semanas : []);
        setUserFichajes(Array.isArray(data.fichajes) ? data.fichajes : []);
      } else {
        setUserHours([]);
        setUserFichajes([]);
        showAlert(data.message || 'No se pudieron cargar las horas del usuario.');
      }
    } catch (error) {
      console.error('Error al cargar horas del usuario:', error);
      setUserHours([]);
      setUserFichajes([]);
      showAlert('Error de conexión al consultar las horas.');
    } finally {
      setHoursLoading(false);
    }
  };

  const handleOpenUserHours = (user: User) => {
    setHoursUser(user);
    setFilterDateFrom('');
    setFilterDateTo('');
    setHoursModalTab('resumen');
    setFichajeFormOpen(false);
    setEditingFichajeId(null);
    setHoursModalVisible(true);
    fetchUserHours(user.id_user, '', '');
  };

  const handleOpenNewFichaje = () => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    setEditingFichajeId(null);
    setFichajeFecha(`${yyyy}-${mm}-${dd}`);
    setFichajeHoraEntrada('08:00');
    setFichajeHoraSalida('16:00');
    setFichajeEstado('finalizado');
    setFichajeComentarios('');
    setFichajeFormOpen(true);
  };

  const handleOpenEditFichaje = (f: UserFichajeItem) => {
    const [datePart, timeInPart] = (f.hora_entrada || '').split(' ');
    const timeOutPart = f.hora_salida ? f.hora_salida.split(' ')[1] : '';
    setEditingFichajeId(f.id);
    setFichajeFecha(datePart || '');
    setFichajeHoraEntrada((timeInPart || '08:00').substring(0, 5));
    setFichajeHoraSalida(timeOutPart ? timeOutPart.substring(0, 5) : '');
    setFichajeEstado(f.estado || 'finalizado');
    setFichajeComentarios(f.comentarios || '');
    setFichajeFormOpen(true);
  };

  const handleSaveFichaje = async () => {
    if (!hoursUser || !currentUser?.id_user) return;
    if (!fichajeFecha.trim() || !fichajeHoraEntrada.trim()) {
      showAlert('Debes indicar la fecha y la hora de entrada.', 'Campos obligatorios');
      return;
    }

    const horaEntradaFull = `${fichajeFecha.trim()} ${fichajeHoraEntrada.trim()}:00`;
    const horaSalidaFull = fichajeHoraSalida.trim()
      ? `${fichajeFecha.trim()} ${fichajeHoraSalida.trim()}:00`
      : null;

    setFichajeSaving(true);
    try {
      const isEdit = editingFichajeId !== null;
      const url = isEdit
        ? `${baseUrl}/fichajes/admin/${editingFichajeId}`
        : `${baseUrl}/fichajes/admin/crear`;
      const response = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({
          id_user_admin: currentUser.id_user,
          id_user: hoursUser.id_user,
          hora_entrada: horaEntradaFull,
          hora_salida: horaSalidaFull,
          estado: fichajeEstado,
          comentarios: fichajeComentarios.trim() || null,
        }),
      });
      const data = await response.json();
      if (response.ok && data.success) {
        setFichajeFormOpen(false);
        setEditingFichajeId(null);
        await fetchUserHours(hoursUser.id_user, filterDateFrom, filterDateTo);
      } else {
        showAlert(data.message || 'No se pudo guardar el fichaje.', 'Error');
      }
    } catch (error) {
      console.error('Error guardando fichaje:', error);
      showAlert('Error de conexión al guardar el fichaje.', 'Error');
    } finally {
      setFichajeSaving(false);
    }
  };

  const handleDeleteFichaje = (f: UserFichajeItem) => {
    if (!hoursUser || !currentUser?.id_user) return;
    setAlertConfig({
      visible: true,
      title: 'Eliminar fichaje',
      message: `¿Seguro que deseas eliminar el fichaje del ${f.hora_entrada}?`,
      showCancel: true,
      onConfirm: async () => {
        setAlertConfig({ visible: false, message: '' });
        try {
          const response = await fetch(
            `${baseUrl}/fichajes/admin/${f.id}?id_user_admin=${currentUser.id_user}`,
            {
              method: 'DELETE',
              headers: { 'Accept': 'application/json' },
            }
          );
          const data = await response.json();
          if (response.ok && data.success) {
            await fetchUserHours(hoursUser.id_user, filterDateFrom, filterDateTo);
          } else {
            showAlert(data.message || 'No se pudo eliminar el fichaje.', 'Error');
          }
        } catch (error) {
          console.error('Error eliminando fichaje:', error);
          showAlert('Error de conexión al eliminar el fichaje.', 'Error');
        }
      },
    });
  };

  const handleExportCSV = () => {
    if (Platform.OS !== 'web') {
      showAlert('La exportación de datos está disponible en la versión Web.');
      return;
    }

    const headers = ['ID Usuario', 'Nombre', 'Apellidos', 'Email', 'Rol', 'Centro(s) Asignado(s)', 'Estado', 'Fecha Creación'];
    const rows = filteredUsers.map((u) => {
      const centrosStr = (u.centros && u.centros.length > 0)
        ? u.centros.map(c => c.nombre).join(' | ')
        : (u.centro?.nombre || 'Sin centro asignado');
      return [
        u.id_user,
        `"${(u.nombre || '').replace(/"/g, '""')}"`,
        `"${(u.apellido || '').replace(/"/g, '""')}"`,
        `"${(u.email || '').replace(/"/g, '""')}"`,
        u.rol,
        `"${centrosStr.replace(/"/g, '""')}"`,
        u.estado || 'activo',
        u.fecha_creacion || (u.created_at ? u.created_at.substring(0, 10) : '17/06/2026')
      ];
    });

    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [headers.join(';'), ...rows.map((e) => e.join(';'))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', 'personal_usuarios.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getRoleStyle = (rol: string) => {
    const r = rol.toLowerCase();
    if (r === 'super_admin') return { bg: '#FFEBEF', text: '#EF4444', label: 'SUPER ADMINISTRADOR' };
    if (r === 'admin') return { bg: '#FEF3C7', text: '#D97706', label: 'ADMINISTRADOR' };
    if (r === 'encargados') return { bg: '#DCFCE7', text: '#047857', label: 'ENCARGADOS' };
    if (r === 'repartidor') return { bg: '#F3E8FF', text: '#8B5CF6', label: 'REPARTIDOR' };
    return { bg: '#EFF6FF', text: '#3B82F6', label: 'USUARIO' };
  };

  const filteredUsers = users.filter((u) => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    const idStr = `#${u.id_user}`;
    const fullName = `${u.nombre || ''} ${u.apellido || ''}`.toLowerCase();
    const email = (u.email || '').toLowerCase();
    const role = (u.rol || '').toLowerCase();
    const centerNames = [
      ...(u.centros || []).map((c) => c.nombre || ''),
      u.centro?.nombre || '',
    ]
      .join(' ')
      .toLowerCase();

    return (
      idStr.includes(q) ||
      u.id_user.toString() === q ||
      fullName.includes(q) ||
      email.includes(q) ||
      role.includes(q) ||
      centerNames.includes(q)
    );
  });

  // Paginated users
  const totalPages = Math.ceil(filteredUsers.length / itemsPerPage);
  const paginatedUsers = filteredUsers.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const mobileActionBtnStyle = isMobile
    ? { flexGrow: 1, flexBasis: '46%' as any, justifyContent: 'center' as const, paddingHorizontal: 10, paddingVertical: 10 }
    : undefined;

  return (
    <View style={[styles.container, isMobile && { padding: 12, gap: 14 }]}>
      <Text style={[styles.viewTitle, isMobile && { fontSize: 20 }]}>PANEL DE CONTROL</Text>

      {/* Actions Row */}
      <View
        style={[
          styles.topActionsRow,
          {
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: isMobile ? 8 : 12,
            marginBottom: isMobile ? 4 : 12,
          },
        ]}
      >
        <TouchableOpacity
          style={[styles.saveChangesBtn, mobileActionBtnStyle]}
          onPress={fetchUsersAndMetrics}
        >
          <Feather name="refresh-cw" size={16} color="#475569" />
          <Text style={styles.saveChangesBtnText} numberOfLines={1}>Actualizar</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.saveChangesBtn, { backgroundColor: '#F8FAFC' }, mobileActionBtnStyle]}
          onPress={handleExportCSV}
        >
          <Feather name="download" size={16} color="#475569" />
          <Text style={styles.saveChangesBtnText} numberOfLines={1}>Exportar CSV</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.saveChangesBtn, { backgroundColor: '#2563EB' }, mobileActionBtnStyle]}
          onPress={handleOpenCreate}
        >
          <Feather name="user-plus" size={16} color="#FFFFFF" />
          <Text style={[styles.saveChangesBtnText, { color: '#FFFFFF' }]} numberOfLines={1}>Nuevo Usuario</Text>
        </TouchableOpacity>
        {canImportUsers && (
          <>
            {Platform.OS === 'web' && (
              <input
                ref={excelInputRef}
                type="file"
                accept=".xls,.xlsx,.csv"
                style={{ display: 'none' }}
                onChange={handleWebExcelSelected}
              />
            )}
            <TouchableOpacity
              style={[
                styles.saveChangesBtn,
                { backgroundColor: '#0D9488' },
                mobileActionBtnStyle,
                importingExcel && { opacity: 0.7 },
              ]}
              onPress={handleUploadExcelClick}
              disabled={importingExcel}
            >
              {importingExcel ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Feather name="upload" size={16} color="#FFFFFF" />
              )}
              <Text style={[styles.saveChangesBtnText, { color: '#FFFFFF' }]} numberOfLines={1}>
                {importingExcel ? 'Importando...' : 'Importar usuarios'}
              </Text>
            </TouchableOpacity>
          </>
        )}
      </View>

      {/* Metrics Cards */}
      <View style={[styles.metricsRow, isMobile && { gap: 10 }]}>
        <View style={[styles.metricCard, isMobile && { minWidth: '100%', padding: 14, gap: 12 }]}>
          <View style={[styles.metricIconBox, { backgroundColor: '#E6F4EA' }]}>
            <Feather name="users" size={20} color="#5C8E8D" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.metricNumber}>{userCount}</Text>
            <Text style={styles.metricLabel}>Usuarios Registrados</Text>
          </View>
        </View>

        <View style={[styles.metricCard, isMobile && { minWidth: '100%', padding: 14, gap: 12 }]}>
          <View style={[styles.metricIconBox, { backgroundColor: '#FEF3C7' }]}>
            <Feather name="box" size={20} color="#D97706" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.metricNumber}>{productCount}</Text>
            <Text style={styles.metricLabel}>Productos en Inventario</Text>
          </View>
        </View>

        <View style={[styles.metricCard, isMobile && { minWidth: '100%', padding: 14, gap: 12 }]}>
          <View style={[styles.metricIconBox, { backgroundColor: '#E0F2FE' }]}>
            <Feather name="file-text" size={20} color="#2563EB" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.metricNumber}>{orderCount}</Text>
            <Text style={styles.metricLabel}>Pedidos Realizados</Text>
          </View>
        </View>

        <View style={[styles.metricCard, isMobile && { minWidth: '100%', padding: 14, gap: 12 }]}>
          <View style={[styles.metricIconBox, { backgroundColor: '#E6F4EA' }]}>
            <Feather name="home" size={20} color="#16A34A" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.metricNumber}>{centerCount}</Text>
            <Text style={styles.metricLabel}>Centros de Trabajo</Text>
          </View>
        </View>
      </View>

      {/* Search and Table */}
      <View style={styles.tableCard}>
        <View style={[styles.tableHeaderBar, isMobile && { padding: 14, gap: 10 }, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }]}>
          <Text style={styles.tableTitle}>Listado de Personal</Text>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: '#F1F5F9',
              borderWidth: 1,
              borderColor: isSearchFocused ? '#5C8E8D' : '#CBD5E1',
              borderRadius: 20,
              height: 38,
              paddingHorizontal: 14,
              minWidth: isMobile ? '100%' : 300,
              maxWidth: isMobile ? '100%' : 380,
              flex: isMobile ? 1 : 0,
              gap: 8,
            }}
          >
            <Feather name="search" size={15} color="#64748B" />
            <TextInput
              style={[styles.searchInput, { flex: 1 }]}
              placeholder="Buscar usuario (nombre, correo, ID, centro)..."
              placeholderTextColor="#94A3B8"
              value={search}
              onChangeText={setSearch}
              onFocus={handleSearchFocus}
              onBlur={handleSearchBlur}
            />
            <TouchableOpacity
              onPress={() => setSearch('')}
              style={{ opacity: search !== '' ? 1 : 0.4, padding: 2 }}
              // @ts-ignore
              title="Limpiar búsqueda"
            >
              <Feather name="x" size={15} color="#64748B" />
            </TouchableOpacity>
          </View>
        </View>

        {loading && users.length === 0 ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#5C8E8D" />
          </View>
        ) : (
          <View style={{ flex: 1 }}>
            <ScrollView horizontal={true} style={styles.scrollContainer} contentContainerStyle={{ flexGrow: 1, minWidth: '100%' }}>
              <View style={[styles.tableContainer, { minWidth: isMobile ? 640 : 0, width: '100%' }]}>
                {/* Table Header */}
                <View style={[styles.tableHeader, isCompact && { paddingHorizontal: 10, paddingVertical: 10 }]}>
                  <Text style={[styles.thText, { flex: 1.15, minWidth: 0 }, isCompact && { fontSize: 11 }]}>Nombre Completo</Text>
                  <Text style={[styles.thText, { flex: 1.3, minWidth: 0 }, isCompact && { fontSize: 11 }]}>Correo Electrónico</Text>
                  <Text style={[styles.thText, { flex: 1.35, minWidth: 0 }, isCompact && { fontSize: 11 }]}>Rol Asignado</Text>
                  <Text style={[styles.thText, { flex: 1.25, minWidth: 0, paddingLeft: 4 }, isCompact && { fontSize: 11 }]}>Centro Asignado</Text>
                  <Text style={[styles.thText, { flex: 0.65, minWidth: 0 }, isCompact && { fontSize: 11 }]}>Estado</Text>
                  <Text style={[styles.thText, { flex: 0.8, minWidth: 0 }, isCompact && { fontSize: 11 }]}>Fecha de Registro</Text>
                  <Text style={[styles.thText, { flex: 1.1, minWidth: 0, textAlign: 'center' }, isCompact && { fontSize: 11 }]}>Acciones</Text>
                </View>

                {/* Table Rows */}
                <ScrollView style={{ flex: 1 }}>
                  {paginatedUsers.length === 0 ? (
                    <View style={styles.emptyRow}>
                      <Text style={styles.emptyText}>No se encontraron usuarios.</Text>
                    </View>
                  ) : (
                    paginatedUsers.map((user, idx) => {
                      const roleStyle = getRoleStyle(user.rol);
                      const isSelf = user.id_user === currentUser?.id_user;
                      const hasCentros = (user.centros && user.centros.length > 0) || !!user.centro;
                      const assignedCentros = (user.centros && user.centros.length > 0)
                        ? user.centros
                        : (user.centro ? [user.centro] : []);
                      const centerNamesText = assignedCentros.map((c) => c.nombre).join(' | ');

                      return (
                        <View
                          key={user.id_user}
                          style={[
                            styles.tableRow,
                            isCompact && { paddingHorizontal: 10, paddingVertical: 10 },
                            { backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC' },
                          ]}
                        >
                          <Text style={[styles.tdText, { flex: 1.15, minWidth: 0, fontWeight: '500', paddingRight: 6 }, isCompact && { fontSize: 12 }]} numberOfLines={2}>
                            {`${user.nombre} ${user.apellido || ''}`.trim()}
                          </Text>
                          <Text style={[styles.tdText, { flex: 1.3, minWidth: 0, paddingRight: 6 }, isCompact && { fontSize: 12 }]} numberOfLines={1}>{user.email}</Text>
                          <View style={{ flex: 1.35, minWidth: 0, paddingRight: 8, overflow: 'hidden' }}>
                            <View style={[styles.roleTag, { backgroundColor: roleStyle.bg }]}>
                              <Text style={[styles.roleText, { color: roleStyle.text }, isCompact && { fontSize: 9 }]} numberOfLines={1} ellipsizeMode="tail">{roleStyle.label}</Text>
                            </View>
                          </View>
                          <View style={{ flex: 1.25, minWidth: 0, paddingLeft: 4, paddingRight: 6, overflow: 'hidden' }}>
                            {hasCentros ? (
                              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
                                <Feather name="map-pin" size={13} color="#5C8E8D" style={{ marginTop: 2 }} />
                                <View style={{ flex: 1 }}>
                                  <Text
                                    style={[
                                      styles.tdText,
                                      { width: '100%', color: '#0F172A', fontWeight: '500', fontSize: 13, lineHeight: 18 }
                                    ]}
                                    numberOfLines={2}
                                    // @ts-ignore
                                    title={centerNamesText}
                                  >
                                    {centerNamesText}
                                  </Text>
                                  {assignedCentros.length > 1 && (
                                    <View
                                      style={{
                                        alignSelf: 'flex-start',
                                        backgroundColor: '#E6F4EA',
                                        paddingHorizontal: 6,
                                        paddingVertical: 2,
                                        borderRadius: 6,
                                        marginTop: 3,
                                      }}
                                    >
                                      <Text style={{ fontSize: 10, color: '#16A34A', fontWeight: '600' }}>
                                        {assignedCentros.length} centros asignados
                                      </Text>
                                    </View>
                                  )}
                                </View>
                              </View>
                            ) : (
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                <Feather name="map-pin" size={13} color="#94A3B8" />
                                <Text style={[styles.tdText, { color: '#94A3B8', fontStyle: 'italic', fontSize: 12 }]}>
                                  Sin centro asignado
                                </Text>
                              </View>
                            )}
                          </View>
                          <View style={{ flex: 0.65, minWidth: 0 }}>
                            <View style={styles.statusTag}>
                              <Text style={[styles.statusText, isCompact && { fontSize: 9 }]}>{user.estado ? user.estado.toUpperCase() : 'ACTIVO'}</Text>
                            </View>
                          </View>
                          <Text style={[styles.tdText, { flex: 0.8, minWidth: 0 }, isCompact && { fontSize: 11 }]}>
                            {user.fecha_creacion
                              ? user.fecha_creacion.substring(0, 10)
                              : (user.created_at ? user.created_at.substring(0, 10) : '17/06/2026')}
                          </Text>
                          <View style={[styles.tdActions, { flex: 1.1, minWidth: 0 }, isCompact && { gap: 4 }]}>
                            <TouchableOpacity
                              style={[styles.actionIcon, isCompact && { width: 24, height: 24 }]}
                              onPress={() => handleOpenEdit(user)}
                              // @ts-ignore
                              title="Editar usuario"
                            >
                              <Feather name="edit-2" size={isCompact ? 12 : 14} color="#475569" />
                            </TouchableOpacity>
                            {(!currentUser?.rol || currentUser.rol === 'super_admin' || currentUser.rol === 'admin') && (
                              <TouchableOpacity
                                style={[styles.actionIcon, styles.hoursBtn, isCompact && { width: 24, height: 24 }]}
                                onPress={() => handleOpenUserHours(user)}
                                // @ts-ignore
                                title="Ver horas trabajadas por fecha"
                              >
                                <Feather name="file-text" size={isCompact ? 12 : 14} color="#FFFFFF" />
                              </TouchableOpacity>
                            )}
                            <TouchableOpacity
                              style={[styles.actionIcon, styles.keyBtn, isCompact && { width: 24, height: 24 }]}
                              onPress={() => handleResetPassword(user)}
                              // @ts-ignore
                              title="Restablecer contraseña"
                            >
                              <Feather name="key" size={isCompact ? 12 : 14} color="#FFFFFF" />
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[styles.actionIcon, isSelf ? styles.disabledDeleteBtn : styles.deleteBtn, isCompact && { width: 24, height: 24 }]}
                              onPress={() => handleDeleteUser(user)}
                              disabled={isSelf}
                              // @ts-ignore
                              title="Eliminar usuario"
                            >
                              <Feather name="trash-2" size={isCompact ? 12 : 14} color={isSelf ? '#CBD5E1' : '#FFFFFF'} />
                            </TouchableOpacity>
                          </View>
                        </View>
                      );
                    })
                  )}
                </ScrollView>
              </View>
            </ScrollView>

            {/* Pagination Controls */}
            <View style={styles.paginationRow}>
              <View style={styles.paginationLeft}>
                <Text style={styles.paginationLabel}>Registros por página:</Text>
                <View style={styles.paginationSelectWrapper}>
                  <NativeSelect
                    webStyle={styles.paginationSelect}
                    value={itemsPerPage}
                    onValueChange={(val) => setItemsPerPage(parseInt(val, 10))}
                    options={[
                      { label: '3', value: '3' },
                      { label: '6', value: '6' },
                      { label: '9', value: '9' },
                    ]}
                  />
                </View>
                <Text style={styles.paginationCount}>({filteredUsers.length} registros)</Text>
              </View>

              {totalPages > 1 && (
                <View style={styles.paginationRight}>
                  <TouchableOpacity
                    style={[styles.pageBtn, currentPage === 1 && styles.pageBtnDisabled]}
                    disabled={currentPage === 1}
                    onPress={() => setCurrentPage(currentPage - 1)}
                  >
                    <Feather name="chevron-left" size={16} color={currentPage === 1 ? '#94A3B8' : '#475569'} />
                  </TouchableOpacity>
                  <Text style={styles.pageIndicator}>Pág. {currentPage} de {totalPages}</Text>
                  <TouchableOpacity
                    style={[styles.pageBtn, currentPage === totalPages && styles.pageBtnDisabled]}
                    disabled={currentPage === totalPages}
                    onPress={() => setCurrentPage(currentPage + 1)}
                  >
                    <Feather name="chevron-right" size={16} color={currentPage === totalPages ? '#94A3B8' : '#475569'} />
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </View>
        )}
      </View>

      {/* Create / Edit User Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxHeight: '90%' }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {isCreatingUser ? 'Nuevo Usuario' : 'Editar Perfil de Usuario'}
              </Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Feather name="x" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={styles.modalBody} showsVerticalScrollIndicator={true}>
              <Text style={styles.label}>Nombre *</Text>
              <TextInput
                style={styles.modalInput}
                value={formNombre}
                onChangeText={setFormNombre}
                placeholder="Nombre"
              />

              <Text style={styles.label}>Apellido {isCreatingUser ? '*' : ''}</Text>
              <TextInput
                style={styles.modalInput}
                value={formApellido}
                onChangeText={setFormApellido}
                placeholder="Apellidos"
              />

              <Text style={styles.label}>Correo Electrónico *</Text>
              <TextInput
                style={styles.modalInput}
                value={formEmail}
                onChangeText={setFormEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="usuario@stocklimp.com"
              />

              <Text style={styles.label}>Rol de Usuario *</Text>
              <View style={styles.selectWrapper}>
                <NativeSelect
                  webStyle={styles.htmlSelect}
                  value={formRol}
                  onValueChange={setFormRol}
                  options={[
                    { label: 'USUARIO', value: 'usuario' },
                    { label: 'REPARTIDOR', value: 'repartidor' },
                    { label: 'ENCARGADOS', value: 'encargados' },
                    { label: 'ADMINISTRADOR', value: 'admin' },
                    { label: 'SUPER ADMINISTRADOR', value: 'super_admin' },
                  ]}
                />
              </View>

              <Text style={styles.label}>Centros Asignados ({formCentroIds.length} seleccionados)</Text>
              <View style={{ maxHeight: 150, borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, padding: 8, backgroundColor: '#F8FAFC', marginBottom: 12 }}>
                <ScrollView nestedScrollEnabled={true}>
                  {centers.map((c) => {
                    const isChecked = formCentroIds.includes(c.id_centro);
                    return (
                      <TouchableOpacity
                        key={c.id_centro}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          paddingVertical: 6,
                          paddingHorizontal: 8,
                          borderRadius: 6,
                          backgroundColor: isChecked ? '#EFF6FF' : 'transparent',
                          marginBottom: 4,
                          gap: 8,
                        }}
                        onPress={() => {
                          if (isChecked) {
                            setFormCentroIds(formCentroIds.filter((id) => id !== c.id_centro));
                          } else {
                            setFormCentroIds([...formCentroIds, c.id_centro]);
                          }
                        }}
                      >
                        <View style={{ width: 18, height: 18, borderRadius: 4, borderWidth: 1.5, borderColor: isChecked ? '#2563EB' : '#94A3B8', backgroundColor: isChecked ? '#2563EB' : '#FFFFFF', justifyContent: 'center', alignItems: 'center' }}>
                          {isChecked && <Feather name="check" size={12} color="#FFFFFF" />}
                        </View>
                        <Text style={{ fontSize: 13, color: isChecked ? '#1D4ED8' : '#334155', fontWeight: isChecked ? '600' : '400', flex: 1 }}>
                          {c.nombre}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {isCreatingUser ? (
                <Text style={{ fontSize: 12, color: '#64748B', fontStyle: 'italic' }}>
                  El usuario se creará activo con la contraseña inicial por defecto: 12345.
                </Text>
              ) : (
                <>
                  <Text style={styles.label}>Cambiar Contraseña (Dejar en blanco si no se cambia)</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={formPassword}
                    onChangeText={setFormPassword}
                    secureTextEntry={true}
                    placeholder="Nueva contraseña"
                  />
                </>
              )}
            </ScrollView>

            <View style={[styles.modalFooter, { paddingVertical: 16, paddingHorizontal: 20 }]}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.cancelModalBtn]}
                onPress={() => setModalVisible(false)}
              >
                <Text style={styles.cancelBtnText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.saveModalBtn]}
                onPress={handleSaveUser}
              >
                <Text style={styles.saveBtnText}>Guardar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* User Worked Hours By Date Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={hoursModalVisible}
        onRequestClose={() => setHoursModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.hoursModalContent}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>
                  Registro de Horas — {hoursUser ? `${hoursUser.nombre} ${hoursUser.apellido || ''}`.trim() : ''}
                </Text>
                {hoursUser?.email ? (
                  <Text style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>{hoursUser.email}</Text>
                ) : null}
              </View>
              <TouchableOpacity onPress={() => setHoursModalVisible(false)}>
                <Feather name="x" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            {/* Filter Bar */}
            <View style={styles.hoursFilterBar}>
              <View style={styles.hoursFilterGroup}>
                <Text style={styles.hoursFilterLabel}>Desde</Text>
                {Platform.OS === 'web' ? (
                  <input
                    type="date"
                    value={filterDateFrom}
                    onChange={(e) => setFilterDateFrom(e.target.value)}
                    style={{
                      height: 36,
                      border: '1px solid #CBD5E1',
                      borderRadius: 8,
                      padding: '0 10px',
                      fontSize: 13,
                      color: '#1E293B',
                      backgroundColor: '#FFFFFF',
                    }}
                  />
                ) : (
                  <TextInput
                    style={styles.hoursDateInput}
                    value={filterDateFrom}
                    onChangeText={setFilterDateFrom}
                    placeholder="YYYY-MM-DD"
                  />
                )}
              </View>

              <View style={styles.hoursFilterGroup}>
                <Text style={styles.hoursFilterLabel}>Hasta</Text>
                {Platform.OS === 'web' ? (
                  <input
                    type="date"
                    value={filterDateTo}
                    onChange={(e) => setFilterDateTo(e.target.value)}
                    style={{
                      height: 36,
                      border: '1px solid #CBD5E1',
                      borderRadius: 8,
                      padding: '0 10px',
                      fontSize: 13,
                      color: '#1E293B',
                      backgroundColor: '#FFFFFF',
                    }}
                  />
                ) : (
                  <TextInput
                    style={styles.hoursDateInput}
                    value={filterDateTo}
                    onChangeText={setFilterDateTo}
                    placeholder="YYYY-MM-DD"
                  />
                )}
              </View>

              <View style={styles.hoursFilterGroup}>
                <Text style={styles.hoursFilterLabel}>Jornada semanal (h)</Text>
                <TextInput
                  style={[styles.hoursDateInput, { width: 90, textAlign: 'center' }]}
                  value={stipulatedHours}
                  onChangeText={setStipulatedHours}
                  keyboardType="numeric"
                  placeholder="40"
                />
              </View>

              <TouchableOpacity
                style={styles.hoursFilterBtn}
                onPress={() => hoursUser && fetchUserHours(hoursUser.id_user, filterDateFrom, filterDateTo)}
              >
                <Text style={styles.hoursFilterBtnText}>Filtrar</Text>
              </TouchableOpacity>

              {(filterDateFrom !== '' || filterDateTo !== '') && (
                <TouchableOpacity
                  style={styles.hoursClearBtn}
                  onPress={() => {
                    setFilterDateFrom('');
                    setFilterDateTo('');
                    if (hoursUser) fetchUserHours(hoursUser.id_user, '', '');
                  }}
                >
                  <Text style={styles.hoursClearBtnText}>Limpiar</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Tabs: Resumen semanal / Gestionar fichajes / Calendario de Bajas */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 4 }}>
              <TouchableOpacity
                style={{
                  paddingVertical: 8,
                  paddingHorizontal: 14,
                  borderRadius: 8,
                  backgroundColor: hoursModalTab === 'resumen' ? '#0F766E' : '#F1F5F9',
                }}
                onPress={() => {
                  setHoursModalTab('resumen');
                  setFichajeFormOpen(false);
                }}
              >
                <Text style={{ fontSize: 13, fontWeight: '700', color: hoursModalTab === 'resumen' ? '#FFFFFF' : '#475569' }}>
                  Resumen semanal
                </Text>
              </TouchableOpacity>
              {canManageTimeTracking && (
                <TouchableOpacity
                  style={{
                    paddingVertical: 8,
                    paddingHorizontal: 14,
                    borderRadius: 8,
                    backgroundColor: hoursModalTab === 'fichajes' ? '#0F766E' : '#F1F5F9',
                  }}
                  onPress={() => setHoursModalTab('fichajes')}
                >
                  <Text style={{ fontSize: 13, fontWeight: '700', color: hoursModalTab === 'fichajes' ? '#FFFFFF' : '#475569' }}>
                    Gestionar fichajes ({userFichajes.length})
                  </Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingVertical: 8,
                  paddingHorizontal: 14,
                  borderRadius: 8,
                  backgroundColor: hoursModalTab === 'bajas' ? '#DC2626' : '#FEE2E2',
                }}
                onPress={() => {
                  setHoursModalTab('bajas');
                  setFichajeFormOpen(false);
                }}
              >
                <Feather name="calendar" size={14} color={hoursModalTab === 'bajas' ? '#FFFFFF' : '#DC2626'} />
                <Text style={{ fontSize: 13, fontWeight: '700', color: hoursModalTab === 'bajas' ? '#FFFFFF' : '#DC2626' }}>
                  Calendario de Bajas
                </Text>
              </TouchableOpacity>
            </View>

            {/* Summary / Manage Fichajes / Annual Bajas Calendar */}
            {hoursModalTab === 'bajas' && hoursUser ? (
              <AnnualBajasCalendar
                baseUrl={baseUrl}
                userId={hoursUser.id_user}
                adminUserId={currentUser?.id_user}
                canManage={canManageTimeTracking}
                onAlert={(msg, title) => showAlert(msg, title)}
              />
            ) : hoursModalTab === 'fichajes' && canManageTimeTracking ? (
              <View style={{ paddingHorizontal: 20, paddingTop: 10, flexShrink: 1 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
                  <Text style={{ fontSize: 13, color: '#475569', fontWeight: '600' }}>
                    Añade, modifica o elimina fichajes de este trabajador
                  </Text>
                  <TouchableOpacity
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#2563EB', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 }}
                    onPress={handleOpenNewFichaje}
                  >
                    <Feather name="plus" size={15} color="#FFFFFF" />
                    <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>Nuevo fichaje</Text>
                  </TouchableOpacity>
                </View>

                {fichajeFormOpen && (
                  <View style={{ backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 10, padding: 12, marginBottom: 12 }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: '#0F172A', marginBottom: 8 }}>
                      {editingFichajeId ? `Editar fichaje #${editingFichajeId}` : 'Nuevo fichaje manual'}
                    </Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                      <View style={{ minWidth: 130, flex: 1 }}>
                        <Text style={styles.hoursFilterLabel}>Fecha (YYYY-MM-DD)</Text>
                        {Platform.OS === 'web' ? (
                          <input
                            type="date"
                            value={fichajeFecha}
                            onChange={(e) => setFichajeFecha(e.target.value)}
                            style={{ height: 36, border: '1px solid #CBD5E1', borderRadius: 8, padding: '0 8px', fontSize: 13, color: '#1E293B', backgroundColor: '#FFFFFF', width: '100%' }}
                          />
                        ) : (
                          <TextInput style={styles.hoursDateInput} value={fichajeFecha} onChangeText={setFichajeFecha} placeholder="YYYY-MM-DD" />
                        )}
                      </View>
                      <View style={{ minWidth: 105, flex: 1 }}>
                        <Text style={styles.hoursFilterLabel}>Entrada (HH:MM)</Text>
                        {Platform.OS === 'web' ? (
                          <input
                            type="time"
                            value={fichajeHoraEntrada}
                            onChange={(e) => setFichajeHoraEntrada(e.target.value)}
                            style={{ height: 36, border: '1px solid #CBD5E1', borderRadius: 8, padding: '0 8px', fontSize: 13, color: '#1E293B', backgroundColor: '#FFFFFF', width: '100%' }}
                          />
                        ) : (
                          <TextInput style={styles.hoursDateInput} value={fichajeHoraEntrada} onChangeText={setFichajeHoraEntrada} placeholder="08:00" />
                        )}
                      </View>
                      <View style={{ minWidth: 105, flex: 1 }}>
                        <Text style={styles.hoursFilterLabel}>Salida (HH:MM)</Text>
                        {Platform.OS === 'web' ? (
                          <input
                            type="time"
                            value={fichajeHoraSalida}
                            onChange={(e) => setFichajeHoraSalida(e.target.value)}
                            style={{ height: 36, border: '1px solid #CBD5E1', borderRadius: 8, padding: '0 8px', fontSize: 13, color: '#1E293B', backgroundColor: '#FFFFFF', width: '100%' }}
                          />
                        ) : (
                          <TextInput style={styles.hoursDateInput} value={fichajeHoraSalida} onChangeText={setFichajeHoraSalida} placeholder="16:00" />
                        )}
                      </View>
                      <View style={{ minWidth: 135, flex: 1 }}>
                        <Text style={styles.hoursFilterLabel}>Estado</Text>
                        <View style={[styles.selectWrapper, { marginBottom: 0, height: 36 }]}>
                          <NativeSelect
                            webStyle={styles.htmlSelect}
                            value={fichajeEstado}
                            onValueChange={(v) => setFichajeEstado(v as any)}
                            options={[
                              { label: 'FINALIZADO', value: 'finalizado' },
                              { label: 'TRABAJANDO', value: 'trabajando' },
                              { label: 'EN PAUSA', value: 'en_pausa' },
                            ]}
                          />
                        </View>
                      </View>
                    </View>
                    <View style={{ marginTop: 8 }}>
                      <Text style={styles.hoursFilterLabel}>Comentarios / motivo (opcional)</Text>
                      <TextInput
                        style={[styles.hoursDateInput, { width: '100%' }]}
                        value={fichajeComentarios}
                        onChangeText={setFichajeComentarios}
                        placeholder="Ej. Corrección de horario por olvido de fichaje..."
                      />
                    </View>
                    <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
                      <TouchableOpacity
                        style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: '#E2E8F0' }}
                        onPress={() => {
                          setFichajeFormOpen(false);
                          setEditingFichajeId(null);
                        }}
                      >
                        <Text style={{ fontSize: 13, fontWeight: '600', color: '#475569' }}>Cancelar</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, backgroundColor: '#0D9488', opacity: fichajeSaving ? 0.6 : 1 }}
                        onPress={handleSaveFichaje}
                        disabled={fichajeSaving}
                      >
                        <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFFFFF' }}>
                          {fichajeSaving ? 'Guardando...' : 'Guardar'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}

                <View style={{ flexShrink: 1, minHeight: 140, maxHeight: 300 }}>
                  {hoursLoading ? (
                    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 }}>
                      <ActivityIndicator size="large" color="#5C8E8D" />
                    </View>
                  ) : (
                    <ScrollView horizontal showsHorizontalScrollIndicator={true} contentContainerStyle={{ flexGrow: 1 }}>
                      <View style={{ flex: 1, minWidth: 660 }}>
                        <View style={styles.hoursTableHeader}>
                          <Text style={[styles.thText, { width: 110 }]}>Fecha</Text>
                          <Text style={[styles.thText, { width: 95 }]}>Entrada</Text>
                          <Text style={[styles.thText, { width: 95 }]}>Salida</Text>
                          <Text style={[styles.thText, { width: 145 }]}>Duración</Text>
                          <Text style={[styles.thText, { width: 110 }]}>Estado</Text>
                          <Text style={[styles.thText, { width: 105 }]}>Acciones</Text>
                        </View>
                        <ScrollView style={{ flex: 1 }}>
                          {userFichajes.length === 0 ? (
                            <View style={styles.emptyRow}>
                              <Text style={styles.emptyText}>No hay fichajes registrados. Pulsa "Nuevo fichaje" para añadir uno.</Text>
                            </View>
                          ) : (
                            userFichajes.map((f) => {
                              const [dPart, tIn] = (f.hora_entrada || '').split(' ');
                              const tOut = f.hora_salida ? f.hora_salida.split(' ')[1] : 'En curso';
                              const dParts = (dPart || '').split('-');
                              const formattedDate = dParts.length === 3 ? `${dParts[2]}/${dParts[1]}/${dParts[0]}` : dPart;
                              return (
                                <View key={f.id} style={[styles.hoursTableRow, { backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E2E8F0' }]}>
                                  <Text style={[styles.tdText, { width: 110, fontWeight: '600' }]}>{formattedDate}</Text>
                                  <Text style={[styles.tdText, { width: 95 }]}>{(tIn || '').substring(0, 5)}</Text>
                                  <Text style={[styles.tdText, { width: 95 }]}>{tOut === 'En curso' ? 'En curso' : (tOut || '').substring(0, 5)}</Text>
                                  <Text style={[styles.tdText, { width: 145 }]}>{formatSecondsToReadable(f.segundos)}</Text>
                                  <Text style={[styles.tdText, { width: 110, fontWeight: '600', color: f.estado === 'finalizado' ? '#047857' : '#D97706' }]}>
                                    {(f.estado || 'finalizado').toUpperCase()}
                                  </Text>
                                  <View style={{ width: 105, flexDirection: 'row', gap: 6 }}>
                                    <TouchableOpacity
                                      style={[styles.iconBtn, { backgroundColor: '#FEF3C7' }]}
                                      onPress={() => handleOpenEditFichaje(f)}
                                    >
                                      <Feather name="edit-2" size={14} color="#D97706" />
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                      style={[styles.iconBtn, { backgroundColor: '#FEE2E2' }]}
                                      onPress={() => handleDeleteFichaje(f)}
                                    >
                                      <Feather name="trash-2" size={14} color="#EF4444" />
                                    </TouchableOpacity>
                                  </View>
                                </View>
                              );
                            })
                          )}
                        </ScrollView>
                      </View>
                    </ScrollView>
                  )}
                </View>
              </View>
            ) : (() => {
              const targetHoursNum = Math.max(0, parseFloat(stipulatedHours.replace(',', '.')) || 40);
              const targetSeconds = targetHoursNum * 3600;
              const metCount = userHours.filter((s) => s.segundos_trabajados >= targetSeconds).length;
              const missedCount = userHours.length - metCount;
              const totalSeconds = userHours.reduce((acc, s) => acc + s.segundos_trabajados, 0);

              const formatShortDate = (iso: string) => {
                const parts = iso.split('-');
                return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso;
              };

              return (
                <>
                  <View style={styles.hoursSummaryRow}>
                    <View style={styles.hoursSummaryPill}>
                      <Text style={styles.hoursSummaryText}>Semanas registradas: {userHours.length}</Text>
                    </View>
                    <View style={[styles.hoursSummaryPill, { backgroundColor: '#DCFCE7' }]}>
                      <Text style={[styles.hoursSummaryText, { color: '#166534' }]}>
                        Jornada cumplida: {metCount}
                      </Text>
                    </View>
                    <View style={[styles.hoursSummaryPill, { backgroundColor: '#FEE2E2' }]}>
                      <Text style={[styles.hoursSummaryText, { color: '#991B1B' }]}>
                        Incompleta: {missedCount}
                      </Text>
                    </View>
                    <View style={[styles.hoursSummaryPill, { backgroundColor: '#E0F2FE' }]}>
                      <Text style={[styles.hoursSummaryText, { color: '#075985' }]}>
                        Total: {formatSecondsToReadable(totalSeconds)}
                      </Text>
                    </View>
                  </View>

                  <View style={{ flexShrink: 1, minHeight: 140, maxHeight: 340 }}>
                    {hoursLoading ? (
                      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 }}>
                        <ActivityIndicator size="large" color="#5C8E8D" />
                        <Text style={{ marginTop: 10, color: '#64748B', fontSize: 13 }}>Cargando fichajes...</Text>
                      </View>
                    ) : (
                      <ScrollView horizontal showsHorizontalScrollIndicator={true} contentContainerStyle={{ flexGrow: 1 }}>
                        <View style={{ flex: 1, minWidth: canManageTimeTracking ? 700 : 660 }}>
                          <View style={styles.hoursTableHeader}>
                            <Text style={[styles.thText, { width: 180 }]}>Semana</Text>
                            <Text style={[styles.thText, { width: 75 }]}>Días</Text>
                            <Text style={[styles.thText, { width: 70 }]}>Fichajes</Text>
                            <Text style={[styles.thText, { width: 160 }]}>Horas Trabajadas</Text>
                            <Text style={[styles.thText, { width: 115 }]}>Jornada ({targetHoursNum}h)</Text>
                            {canManageTimeTracking && (
                              <Text style={[styles.thText, { width: 95, textAlign: 'center' }]}>Acciones</Text>
                            )}
                          </View>

                          <ScrollView style={{ flex: 1 }}>
                            {userHours.length === 0 ? (
                              <View style={styles.emptyRow}>
                                <Text style={styles.emptyText}>No hay registros de horas para este usuario.</Text>
                              </View>
                            ) : (
                              userHours.map((sem) => {
                                const cumple = sem.segundos_trabajados >= targetSeconds;
                                return (
                                  <View
                                    key={sem.semana_key}
                                    style={[
                                      styles.hoursTableRow,
                                      cumple ? styles.hoursRowGreen : styles.hoursRowRed,
                                    ]}
                                  >
                                    <Text style={[styles.tdText, { width: 180, fontWeight: '600', color: cumple ? '#14532D' : '#7F1D1D' }]}>
                                      {`${formatShortDate(sem.fecha_inicio)} - ${formatShortDate(sem.fecha_fin)}`}
                                    </Text>
                                    <Text style={[styles.tdText, { width: 75, color: cumple ? '#14532D' : '#7F1D1D' }]}>
                                      {sem.dias_trabajados} {sem.dias_trabajados === 1 ? 'día' : 'días'}
                                    </Text>
                                    <Text style={[styles.tdText, { width: 70, color: cumple ? '#14532D' : '#7F1D1D' }]}>
                                      {sem.num_fichajes}
                                    </Text>
                                    <Text style={[styles.tdText, { width: 160, fontWeight: '600', color: cumple ? '#14532D' : '#7F1D1D' }]}>
                                      {formatSecondsToReadable(sem.segundos_trabajados)}
                                      {sem.en_curso ? ' (En curso)' : ''}
                                    </Text>
                                    <View style={{ width: 115 }}>
                                      <View style={cumple ? styles.hoursBadgeGreen : styles.hoursBadgeRed}>
                                        <Text style={styles.hoursBadgeText}>
                                          {cumple ? 'CUMPLIDA' : 'NO CUMPLIDA'}
                                        </Text>
                                      </View>
                                    </View>
                                    {canManageTimeTracking && (
                                      <View style={{ width: 95, alignItems: 'center' }}>
                                        <TouchableOpacity
                                          style={{
                                            flexDirection: 'row',
                                            alignItems: 'center',
                                            gap: 5,
                                            backgroundColor: '#0F766E',
                                            paddingHorizontal: 10,
                                            paddingVertical: 6,
                                            borderRadius: 6,
                                          }}
                                          onPress={() => {
                                            const weekFichajes = userFichajes.filter((f) => {
                                              const day = (f.hora_entrada || '').substring(0, 10);
                                              return day >= sem.fecha_inicio && day <= sem.fecha_fin;
                                            });
                                            setHoursModalTab('fichajes');
                                            if (weekFichajes.length === 1) {
                                              handleOpenEditFichaje(weekFichajes[0]);
                                            } else if (weekFichajes.length === 0) {
                                              handleOpenNewFichaje();
                                            } else {
                                              setFichajeFormOpen(false);
                                              setFilterDateFrom(sem.fecha_inicio);
                                              setFilterDateTo(sem.fecha_fin);
                                              if (hoursUser) {
                                                fetchUserHours(hoursUser.id_user, sem.fecha_inicio, sem.fecha_fin);
                                              }
                                            }
                                          }}
                                          // @ts-ignore
                                          title="Editar jornada laboral de esta semana"
                                        >
                                          <Feather name="edit-2" size={12} color="#FFFFFF" />
                                          <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>Editar</Text>
                                        </TouchableOpacity>
                                      </View>
                                    )}
                                  </View>
                                );
                              })
                            )}
                          </ScrollView>
                        </View>
                      </ScrollView>
                    )}
                  </View>
                </>
              );
            })()}

            <View style={[styles.modalFooter, { paddingVertical: 16, paddingHorizontal: 20, justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }]}>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: '#0D9488', flexDirection: 'row', alignItems: 'center', gap: 8 }]}
                onPress={() => {
                  if (!hoursUser) return;
                  const params = new URLSearchParams();
                  if (filterDateFrom) params.append('fecha_desde', filterDateFrom);
                  if (filterDateTo) params.append('fecha_hasta', filterDateTo);
                  const targetHoursNum = Math.max(0, parseFloat(stipulatedHours.replace(',', '.')) || 40);
                  params.append('jornada_horas', String(targetHoursNum));
                  const qs = params.toString();
                  const downloadUrl = `${baseUrl}/fichajes/usuario/${hoursUser.id_user}/exportar${qs ? `?${qs}` : ''}`;
                  if (Platform.OS === 'web') {
                    const a = document.createElement('a');
                    a.href = downloadUrl;
                    a.download = `historial_trabajo_${hoursUser.id_user}.xlsx`;
                    a.rel = 'noopener noreferrer';
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                  } else {
                    Linking.openURL(downloadUrl);
                  }
                }}
              >
                <Feather name="download" size={16} color="#FFFFFF" />
                <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 14 }}>Descargar historial</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.cancelModalBtn]}
                onPress={() => setHoursModalVisible(false)}
              >
                <Text style={styles.cancelBtnText}>Cerrar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <ModalAlert
        visible={alertConfig.visible}
        title={alertConfig.title}
        message={alertConfig.message}
        showCancel={alertConfig.showCancel}
        onConfirm={alertConfig.onConfirm}
        onClose={() => setAlertConfig({ ...alertConfig, visible: false })}
      />
    </View>
  );
}
