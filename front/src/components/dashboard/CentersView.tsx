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
import NativeSelect from '@/components/ui/NativeSelect';
import PaginationControls from '@/components/ui/PaginationControls';
import { styles } from '../../css/CentersView.styles';
import { authFetch } from '@/utils/api';

interface CenterUser {
  id_user: number;
  nombre: string;
  apellido?: string;
  email?: string;
}

interface Center {
  id_centro: number;
  nombre: string;
  direccion: string;
  ciudad: string;
  numero_ruta?: number | string;
  fecha_registro?: string;
  created_at?: string;
  users?: CenterUser[];
}

interface CentersViewProps {
  baseUrl: string;
}

const formatDate = (dateStr?: string): string => {
  if (!dateStr) return '';
  const trimmed = dateStr.trim();
  const dmyMatch = trimmed.match(/^(\d{2})[-/](\d{2})[-/](\d{4})/);
  if (dmyMatch) return `${dmyMatch[1]}-${dmyMatch[2]}-${dmyMatch[3]}`;

  const match = trimmed.match(/^(\d{4})[-/](\d{2})[-/](\d{2})/);
  if (match) {
    return `${match[3]}-${match[2]}-${match[1]}`;
  }

  try {
    const d = new Date(trimmed.replace(' ', 'T'));
    if (!isNaN(d.getTime())) {
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      return `${day}-${month}-${year}`;
    }
  } catch {}

  return trimmed;
};

const mockCenters: Center[] = [
  { id_centro: 1, nombre: "Almacén Central Cáceres", direccion: "Polígono Industrial Las Capellanías, Nave 5", ciudad: "CACERES", numero_ruta: 1, fecha_registro: "17-06-2026" },
  { id_centro: 2, nombre: "Sede Administrativa", direccion: "Avenida de la Montaña 12, 10004 Cáceres", ciudad: "CACERES", numero_ruta: 2, fecha_registro: "17-06-2026" },
  { id_centro: 3, nombre: "Centro Logístico Norte", direccion: "Calle de la Industria 45, Plasencia", ciudad: "CACERES", numero_ruta: 3, fecha_registro: "17-06-2026" },
  { id_centro: 4, nombre: "Casa", direccion: "Torrente Ballester", ciudad: "Moraleja", numero_ruta: 4, fecha_registro: "17-06-2026" }
];

export default function CentersView({ baseUrl }: CentersViewProps) {
  const { width } = useWindowDimensions();
  const isCompact = width < 1240;
  const isMobile = width < 768;
  const [centers, setCenters] = useState<Center[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedRoute, setSelectedRoute] = useState<string>('all');

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(6);

  // Search animation states
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const searchWidth = React.useRef(new Animated.Value(180)).current;

  const handleSearchFocus = () => {
    setIsSearchFocused(true);
    Animated.timing(searchWidth, {
      toValue: 260,
      duration: 250,
      useNativeDriver: false,
    }).start();
  };

  const handleSearchBlur = () => {
    setIsSearchFocused(false);
    Animated.timing(searchWidth, {
      toValue: 180,
      duration: 250,
      useNativeDriver: false,
    }).start();
  };

  // Modal states
  const [modalVisible, setModalVisible] = useState(false);
  const [modalType, setModalType] = useState<'info' | 'create' | 'edit'>('info');
  const [selectedCenter, setSelectedCenter] = useState<Center | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Custom Alert / Confirm Modal states
  const [customAlertVisible, setCustomAlertVisible] = useState(false);
  const [customAlertTitle, setCustomAlertTitle] = useState('');
  const [customAlertMessage, setCustomAlertMessage] = useState('');
  const [customAlertType, setCustomAlertType] = useState<'info' | 'confirm'>('info');
  const [customAlertConfirmAction, setCustomAlertConfirmAction] = useState<(() => void) | null>(null);

  const showCustomAlert = (title: string, message: string, type: 'info' | 'confirm' = 'info', onConfirm: (() => void) | null = null) => {
    setCustomAlertTitle(title);
    setCustomAlertMessage(message);
    setCustomAlertType(type);
    setCustomAlertConfirmAction(() => onConfirm);
    setCustomAlertVisible(true);
  };

  // Form states
  const [formNombre, setFormNombre] = useState('');
  const [formDireccion, setFormDireccion] = useState('');
  const [formCiudad, setFormCiudad] = useState('');
  const [formRuta, setFormRuta] = useState('');
  const [formUserIds, setFormUserIds] = useState<number[]>([]);
  const [operarios, setOperarios] = useState<{ id_user: number; nombre: string; apellido?: string; email: string; rol?: string }[]>([]);
  const [workerSearch, setWorkerSearch] = useState('');

  const fetchOperarios = async () => {
    try {
      const response = await authFetch(`${baseUrl}/usuarios`);
      if (response.ok) {
        const data = await response.json();
        const list = Array.isArray(data) ? data : (data.users || []);
        const filtered = list
          .filter((u: any) => u.rol === 'usuario' && u.estado !== 'rechazado')
          .sort((a: any, b: any) =>
            `${a.nombre || ''} ${a.apellido || ''}`.localeCompare(`${b.nombre || ''} ${b.apellido || ''}`, 'es')
          );
        setOperarios(filtered);
      }
    } catch (error) {
      console.log('Error fetching operarios:', error);
    }
  };

  const fetchCenters = async () => {
    setLoading(true);
    try {
      const response = await authFetch(`${baseUrl}/centros_trabajo`);
      if (response.ok) {
        const data = await response.json();
        setCenters(data);
      } else {
        setCenters(mockCenters);
      }
    } catch (error) {
      console.log('Error fetching centers, loading mocks:', error);
      setCenters(mockCenters);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCenters();
    fetchOperarios();
  }, []);

  // Reset pagination on search, route filter, or items per page change
  useEffect(() => {
    setCurrentPage(1);
  }, [search, selectedRoute, itemsPerPage]);

  const handleOpenCreate = () => {
    setSelectedCenter(null);
    setFormNombre('');
    setFormDireccion('');
    setFormCiudad('');
    setFormRuta('');
    setFormUserIds([]);
    setWorkerSearch('');
    setModalType('create');
    setSuccessMessage(null);
    setModalVisible(true);
  };

  const handleOpenEdit = (center: Center) => {
    setSelectedCenter(center);
    setFormNombre(center.nombre);
    setFormDireccion(center.direccion || '');
    setFormCiudad(center.ciudad || '');
    setFormRuta(center.numero_ruta ? center.numero_ruta.toString() : '');
    setFormUserIds((center.users || []).map((u) => u.id_user));
    setWorkerSearch('');
    setModalType('edit');
    setSuccessMessage(null);
    setModalVisible(true);
  };

  const toggleOperarioSelection = (userId: number) => {
    setFormUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleSave = async () => {
    if (!formNombre) {
      showCustomAlert('Campo Requerido', 'El Nombre es un campo requerido.', 'info');
      return;
    }

    const payload = {
      nombre: formNombre,
      direccion: formDireccion,
      ciudad: formCiudad,
      numero_ruta: formRuta ? parseInt(formRuta, 10) : null,
      user_ids: formUserIds,
    };

    setLoading(true);
    try {
      let response;
      if (modalType === 'create') {
        response = await authFetch(`${baseUrl}/centros_trabajo`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } else {
        response = await authFetch(`${baseUrl}/centros_trabajo/update`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, id_centro: selectedCenter?.id_centro }),
        });
      }

      const resData = await response.json();
      if (response.ok && resData.success) {
        setSuccessMessage('Se han guardado los datos correctamente.');
        fetchCenters();
        setTimeout(() => {
          setModalVisible(false);
          setSuccessMessage(null);
        }, 1500);
      } else {
        showCustomAlert('Error al guardar', resData.message || 'Error al guardar el centro.', 'info');
        setLoading(false);
      }
    } catch (error) {
      console.error(error);
      showCustomAlert('Error de Red', 'Error de red al guardar.', 'info');
      setLoading(false);
    }
  };

  const handleDelete = async (id: number) => {
    const confirmDelete = () => {
      setLoading(true);
      authFetch(`${baseUrl}/centros_trabajo/delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: id }),
      })
        .then((res) => res.json())
        .then((data) => {
          if (data.success) {
            fetchCenters();
          } else {
            showCustomAlert('Error al eliminar', data.message || 'No se pudo eliminar el centro.', 'info');
            setLoading(false);
          }
        })
        .catch((err) => {
          console.error(err);
          showCustomAlert('Error de conexión', 'Error de conexión.', 'info');
          setLoading(false);
        });
    };

    showCustomAlert(
      'Confirmar eliminación',
      '¿Estás seguro de que deseas eliminar este centro de trabajo?',
      'confirm',
      confirmDelete
    );
  };

  const handleExportCSV = () => {
    if (Platform.OS !== 'web') {
      showCustomAlert('Función No Disponible', 'La exportación de Excel está disponible en la versión Web.', 'info');
      return;
    }

    const headers = ['ID Centro', 'Nombre', 'Operario Asignado', 'Direccion', 'Ciudad', 'Numero Ruta', 'Fecha Registro'];
    const rows = filteredCenters.map((c) => [
      c.id_centro,
      c.nombre,
      c.users && c.users.length > 0
        ? c.users.map((u) => `${u.nombre} ${u.apellido || ''}`.trim()).join(', ')
        : 'Sin asignar',
      c.direccion || 'N/A',
      c.ciudad && c.ciudad.trim() !== '' && c.ciudad.trim().toUpperCase() !== 'N/A' ? c.ciudad : 'CACERES',
      c.numero_ruta || 'N/A',
      formatDate(c.fecha_registro || '17-06-2026'),
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [headers.join(';'), ...rows.map((e) => e.join(';'))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', 'centros_trabajo.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Filter centers by route and search, sorting centers with route (1..17) first
  const filteredCenters = centers
    .filter((c) => {
      if (selectedRoute === 'none') {
        if (c.numero_ruta !== null && c.numero_ruta !== undefined && String(c.numero_ruta).trim() !== '') {
          return false;
        }
      } else if (selectedRoute !== 'all') {
        if (Number(c.numero_ruta) !== Number(selectedRoute)) {
          return false;
        }
      }

      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        c.nombre.toLowerCase().includes(q) ||
        (c.direccion && c.direccion.toLowerCase().includes(q)) ||
        ((c.ciudad && c.ciudad.trim() !== '' && c.ciudad.trim().toUpperCase() !== 'N/A' ? c.ciudad : 'CACERES').toLowerCase().includes(q)) ||
        (c.numero_ruta !== null && c.numero_ruta !== undefined && `ruta ${c.numero_ruta}`.includes(q)) ||
        (c.users &&
          c.users.some((u) =>
            `${u.nombre} ${u.apellido || ''}`.toLowerCase().includes(q)
          ))
      );
    })
    .sort((a, b) => {
      const ra = a.numero_ruta !== null && a.numero_ruta !== undefined && String(a.numero_ruta).trim() !== '' ? Number(a.numero_ruta) : 9999;
      const rb = b.numero_ruta !== null && b.numero_ruta !== undefined && String(b.numero_ruta).trim() !== '' ? Number(b.numero_ruta) : 9999;
      if (ra !== rb) return ra - rb;
      return (a.nombre || '').localeCompare(b.nombre || '', 'es');
    });

  // Paginated centers
  const totalPages = Math.ceil(filteredCenters.length / itemsPerPage);
  const paginatedCenters = filteredCenters.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  return (
    <View style={styles.container}>
      {/* View Header */}
      <View style={styles.headerContainer}>
        <Text style={styles.viewTitle}>GESTIÓN DE CENTROS</Text>
        <View style={styles.headerActions}>
          {Platform.OS === 'web' && (
            <View
              style={{
                position: 'relative',
                height: 40,
                width: isMobile ? '100%' : 165,
                borderRadius: 20,
                backgroundColor: selectedRoute === 'all' ? '#F1F5F9' : '#E0F2FE',
                borderWidth: 1,
                borderColor: selectedRoute === 'all' ? '#CBD5E1' : '#7DD3FC',
                justifyContent: 'center',
                overflow: 'hidden',
              }}
            >
              <select
                style={{
                  width: '100%',
                  height: '100%',
                  border: 'none',
                  backgroundColor: 'transparent',
                  color: selectedRoute === 'all' ? '#334155' : '#0369A1',
                  fontSize: 13,
                  fontWeight: '600',
                  padding: '0 28px 0 14px',
                  outline: 'none',
                  cursor: 'pointer',
                  appearance: 'none',
                  WebkitAppearance: 'none',
                  MozAppearance: 'none',
                } as any}
                value={selectedRoute}
                onChange={(e) => setSelectedRoute(e.target.value)}
              >
                <option value="all" style={{ color: '#1E293B', backgroundColor: '#FFFFFF' }}>Todas las rutas</option>
                <option value="none" style={{ color: '#1E293B', backgroundColor: '#FFFFFF' }}>Sin ruta</option>
                {Array.from({ length: 17 }, (_, i) => i + 1).map((num) => (
                  <option key={num} value={num.toString()} style={{ color: '#1E293B', backgroundColor: '#FFFFFF' }}>
                    Ruta {num}
                  </option>
                ))}
              </select>
              <View
                style={{
                  position: 'absolute',
                  right: 10,
                  top: 0,
                  bottom: 0,
                  justifyContent: 'center',
                  alignItems: 'center',
                  pointerEvents: 'none',
                }}
              >
                <Feather name="chevron-down" size={15} color={selectedRoute === 'all' ? '#64748B' : '#0369A1'} />
              </View>
            </View>
          )}
          <TouchableOpacity style={[styles.actionBtn, styles.excelBtn]} onPress={handleExportCSV}>
            <Feather name="download" size={16} color="#FFFFFF" />
            <Text style={styles.btnText}>Excel</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.actionBtn, styles.newBtn]} onPress={handleOpenCreate}>
            <Feather name="plus" size={16} color="#FFFFFF" />
            <Text style={styles.btnText}>Nuevo</Text>
          </TouchableOpacity>
          <Animated.View
            style={[
              styles.searchContainer,
              {
                width: searchWidth,
                borderColor: isSearchFocused ? '#5C8E8D' : '#E2E8F0',
                borderWidth: isSearchFocused ? 2 : 1,
                backgroundColor: isSearchFocused ? '#FFFFFF' : '#F1F5F9',
              },
            ]}
          >
            <TextInput
              style={[styles.searchInput, { paddingRight: 28 }]}
              placeholder="Buscar..."
              placeholderTextColor="#94A3B8"
              value={search}
              onChangeText={setSearch}
              onFocus={handleSearchFocus}
              onBlur={handleSearchBlur}
            />
            <TouchableOpacity
              onPress={() => setSearch('')}
              style={{ position: 'absolute', right: 12, top: 0, bottom: 0, justifyContent: 'center', opacity: search !== '' ? 1 : 0.4 }}
            >
              <Feather name="x" size={15} color="#64748B" />
            </TouchableOpacity>
          </Animated.View>
        </View>
      </View>

      {/* Main Table Content */}
      {loading && centers.length === 0 ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#5C8E8D" />
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          <ScrollView style={styles.scrollContainer} horizontal={true} contentContainerStyle={{ flexGrow: 1, minWidth: '100%' }}>
            <View style={[styles.tableContainer, { minWidth: isMobile ? 640 : 0, width: '100%' }]}>
              {/* Table Header */}
              <View style={[styles.tableHeader, isCompact && { paddingHorizontal: 10, paddingVertical: 10 }]}>
                <Text style={[styles.thText, { flex: 1.2, minWidth: 0 }, isCompact && { fontSize: 11 }]}>Nombre</Text>
                <Text style={[styles.thText, { flex: 0.55, minWidth: 0 }, isCompact && { fontSize: 11 }]}>Ruta</Text>
                <Text style={[styles.thText, { flex: 1.0, minWidth: 0 }, isCompact && { fontSize: 11 }]}>Operario Asignado</Text>
                <Text style={[styles.thText, { flex: 1.3, minWidth: 0 }, isCompact && { fontSize: 11 }]}>Dirección</Text>
                <Text style={[styles.thText, { flex: 0.7, minWidth: 0 }, isCompact && { fontSize: 11 }]}>Ciudad</Text>
                <Text style={[styles.thText, { flex: 0.85, minWidth: 0 }, isCompact && { fontSize: 11 }]}>Fecha de registro</Text>
                <Text style={[styles.thText, { flex: 0.75, minWidth: 0, textAlign: 'center' }, isCompact && { fontSize: 11 }]}>Acciones</Text>
              </View>

              {/* Table Rows */}
              <ScrollView style={{ flex: 1 }}>
                {paginatedCenters.length === 0 ? (
                  <View style={styles.emptyRow}>
                    <Text style={styles.emptyText}>No se encontraron centros.</Text>
                  </View>
                ) : (
                  paginatedCenters.map((center, idx) => (
                    <View
                      key={center.id_centro}
                      style={[
                        styles.tableRow,
                        isCompact && { paddingHorizontal: 10, paddingVertical: 10 },
                        { backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC' },
                      ]}
                    >
                      <Text style={[styles.tdText, { flex: 1.2, minWidth: 0, fontWeight: '500', paddingRight: 6 }, isCompact && { fontSize: 12 }]} numberOfLines={2}>
                        {center.nombre}
                      </Text>
                      <View style={[styles.tdView, { flex: 0.55, minWidth: 0, paddingRight: 6 }]}>
                        {center.numero_ruta ? (
                          <View
                            style={{
                              backgroundColor: '#E0F2FE',
                              borderWidth: 1,
                              borderColor: '#BAE6FD',
                              paddingHorizontal: 8,
                              paddingVertical: 3,
                              borderRadius: 12,
                              alignSelf: 'flex-start',
                            }}
                          >
                            <Text style={{ fontSize: 11, fontWeight: '700', color: '#0369A1' }}>
                              Ruta {center.numero_ruta}
                            </Text>
                          </View>
                        ) : (
                          <Text style={[styles.tdText, { color: '#94A3B8', fontSize: 12 }]}>—</Text>
                        )}
                      </View>
                      <View style={[styles.tdView, { flex: 1.0, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 8 }]}>
                        <Feather
                          name="user"
                          size={13}
                          color={center.users && center.users.length > 0 ? '#10B981' : '#94A3B8'}
                        />
                        <Text
                          style={[
                            styles.tdText,
                            {
                              flex: 1,
                              color: center.users && center.users.length > 0 ? '#0F172A' : '#94A3B8',
                              fontWeight: center.users && center.users.length > 0 ? '600' : '400',
                            },
                          ]}
                          numberOfLines={2}
                        >
                          {center.users && center.users.length > 0
                            ? center.users.map((u) => `${u.nombre} ${u.apellido || ''}`.trim()).join(', ')
                            : 'Sin asignar'}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={[styles.tdView, { flex: 1.3, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 8 }]}
                        onPress={() => {
                          if (center.direccion && center.direccion !== 'N/A') {
                            const cityVal = center.ciudad && center.ciudad.trim() !== '' && center.ciudad.trim().toUpperCase() !== 'N/A' ? center.ciudad : 'CACERES';
                            const query = `${center.direccion}, ${cityVal}`;
                            const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
                            Linking.openURL(url).catch((err) => console.error("Error al abrir Google Maps:", err));
                          }
                        }}
                        activeOpacity={0.7}
                        disabled={!center.direccion || center.direccion === 'N/A'}
                      >
                        <Feather name="map-pin" size={14} color={center.direccion && center.direccion !== 'N/A' ? '#5C8E8D' : '#94A3B8'} />
                        <Text
                          style={[
                            styles.tdText,
                            { flex: 1 },
                            center.direccion && center.direccion !== 'N/A'
                              ? { color: '#5C8E8D', textDecorationLine: 'underline' }
                              : { color: '#94A3B8' }
                          ]}
                          numberOfLines={2}
                        >
                          {center.direccion || 'N/A'}
                        </Text>
                      </TouchableOpacity>
                      <Text style={[styles.tdText, { flex: 0.7, minWidth: 0 }, isCompact && { fontSize: 12 }]} numberOfLines={1}>
                        {center.ciudad && center.ciudad.trim() !== '' && center.ciudad.trim().toUpperCase() !== 'N/A' ? center.ciudad : 'CACERES'}
                      </Text>
                      <Text style={[styles.tdText, { flex: 0.85, minWidth: 0 }, isCompact && { fontSize: 11 }]}>
                        {formatDate(center.fecha_registro || center.created_at || '17-06-2026')}
                      </Text>
                      <View style={[styles.tdActions, { flex: 0.75, minWidth: 0 }, isCompact && { gap: 4 }]}>
                        <TouchableOpacity
                          style={[styles.actionIcon, styles.editIcon, isCompact && { width: 24, height: 24 }]}
                          onPress={() => handleOpenEdit(center)}
                        >
                          <Feather name="edit-2" size={isCompact ? 12 : 14} color="#FFFFFF" />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.actionIcon, styles.deleteIcon, isCompact && { width: 24, height: 24 }]}
                          onPress={() => handleDelete(center.id_centro)}
                        >
                          <Feather name="trash-2" size={isCompact ? 12 : 14} color="#FFFFFF" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))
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
              <Text style={styles.paginationCount}>({filteredCenters.length} registros)</Text>
            </View>
            
            <PaginationControls
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
            />
          </View>
        </View>
      )}

      {/* Modal Create / Edit */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {modalType === 'create' ? 'Nuevo Centro de Trabajo' : 'Editar Centro de Trabajo'}
              </Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Feather name="x" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            {successMessage && (
              <View style={{ backgroundColor: '#DEF7EC', padding: 12, borderRadius: 8, marginHorizontal: 20, marginTop: 15, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Feather name="check-circle" size={16} color="#03543F" />
                <Text style={{ color: '#03543F', fontSize: 14, fontWeight: '500' }}>Se han guardado los datos correctamente.</Text>
              </View>
            )}

            <ScrollView
              style={[styles.modalBody, { maxHeight: 620 }]}
              showsVerticalScrollIndicator={true}
              persistentScrollbar={true}
            >
              <Text style={styles.label}>Nombre del Centro *</Text>
              <TextInput
                style={[styles.modalInput, { marginBottom: 10 }]}
                value={formNombre}
                onChangeText={setFormNombre}
                placeholder="Almacén Central Cáceres"
              />

              <Text style={styles.label}>Dirección</Text>
              <TextInput
                style={[styles.modalInput, { marginBottom: 10 }]}
                value={formDireccion}
                onChangeText={setFormDireccion}
                placeholder="Polígono Industrial Las Capellanías, Nave 5"
              />

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1.4 }}>
                  <Text style={styles.label}>Ciudad</Text>
                  <TextInput
                    style={[styles.modalInput, { marginBottom: 10 }]}
                    value={formCiudad}
                    onChangeText={setFormCiudad}
                    placeholder="CACERES"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Nº Ruta (1-17)</Text>
                  <TextInput
                    style={[styles.modalInput, { marginBottom: 10 }]}
                    value={formRuta}
                    onChangeText={setFormRuta}
                    keyboardType="number-pad"
                    placeholder="5"
                  />
                </View>
              </View>

              <Text style={styles.label}>Operario(s) Asignado(s)</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                {formUserIds.length === 0 ? (
                  <Text style={{ fontSize: 12, color: '#94A3B8', fontStyle: 'italic' }}>
                    Sin operario asignado
                  </Text>
                ) : (
                  formUserIds.map((uid) => {
                    const op =
                      operarios.find((o) => o.id_user === uid) ||
                      selectedCenter?.users?.find((u) => u.id_user === uid);
                    const fullName = op
                      ? `${op.nombre} ${op.apellido || ''}`.trim()
                      : `Operario #${uid}`;
                    return (
                      <TouchableOpacity
                        key={uid}
                        onPress={() => toggleOperarioSelection(uid)}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                          backgroundColor: '#E6F4F1',
                          borderWidth: 1,
                          borderColor: '#5C8E8D',
                          borderRadius: 16,
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                        }}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '600', color: '#0F766E' }}>
                          {fullName}
                        </Text>
                        <Feather name="x" size={13} color="#0F766E" />
                      </TouchableOpacity>
                    );
                  })
                )}
              </View>

              <TextInput
                style={[styles.modalInput, { marginBottom: 6 }]}
                value={workerSearch}
                onChangeText={setWorkerSearch}
                placeholder="Buscar operario por nombre o email..."
                placeholderTextColor="#94A3B8"
              />

              <ScrollView
                nestedScrollEnabled={true}
                style={{
                  maxHeight: 150,
                  borderWidth: 1,
                  borderColor: '#E2E8F0',
                  borderRadius: 8,
                  backgroundColor: '#F8FAFC',
                  marginBottom: 8,
                }}
              >
                {operarios
                  .filter((o) => {
                    if (!workerSearch.trim()) return true;
                    const q = workerSearch.toLowerCase();
                    const fullName = `${o.nombre} ${o.apellido || ''}`.toLowerCase();
                    return fullName.includes(q) || (o.email || '').toLowerCase().includes(q);
                  })
                  .slice(0, 50)
                  .map((o) => {
                    const isSelected = formUserIds.includes(o.id_user);
                    return (
                      <TouchableOpacity
                        key={o.id_user}
                        onPress={() => toggleOperarioSelection(o.id_user)}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          paddingHorizontal: 12,
                          paddingVertical: 9,
                          borderBottomWidth: 1,
                          borderBottomColor: '#E2E8F0',
                          backgroundColor: isSelected ? '#F0FDFA' : '#FFFFFF',
                        }}
                      >
                        <View style={{ flex: 1, paddingRight: 8 }}>
                          <Text style={{ fontSize: 13, fontWeight: isSelected ? '700' : '500', color: '#0F172A' }}>
                            {`${o.nombre} ${o.apellido || ''}`.trim()}
                          </Text>
                          <Text style={{ fontSize: 11, color: '#64748B' }}>{o.email}</Text>
                        </View>
                        <Feather
                          name={isSelected ? 'check-circle' : 'circle'}
                          size={16}
                          color={isSelected ? '#0F766E' : '#94A3B8'}
                        />
                      </TouchableOpacity>
                    );
                  })}
              </ScrollView>
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.cancelModalBtn]}
                onPress={() => setModalVisible(false)}
              >
                <Text style={styles.cancelBtnText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.saveModalBtn]}
                onPress={handleSave}
              >
                <Text style={styles.saveBtnText}>Guardar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Custom Alert / Confirm Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={customAlertVisible}
        onRequestClose={() => setCustomAlertVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 400 }]}>
            <View style={[styles.modalHeader, { borderBottomWidth: 0, paddingBottom: 10 }]}>
              <Text style={styles.modalTitle}>{customAlertTitle}</Text>
              <TouchableOpacity onPress={() => setCustomAlertVisible(false)}>
                <Feather name="x" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>
            
            <View style={[styles.modalBody, { paddingTop: 10, alignItems: 'center', gap: 16 }]}>
              {customAlertType === 'confirm' ? (
                <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: '#FEE2E2', alignItems: 'center', justifyContent: 'center' }}>
                  <Feather name="alert-triangle" size={28} color="#EF4444" />
                </View>
              ) : (
                <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: '#E0F2FE', alignItems: 'center', justifyContent: 'center' }}>
                  <Feather name="info" size={28} color="#0284C7" />
                </View>
              )}
              <Text style={{ fontSize: 15, color: '#334155', textAlign: 'center', lineHeight: 22 }}>
                {customAlertMessage}
              </Text>
            </View>

            <View style={[styles.modalFooter, { borderTopWidth: 0, backgroundColor: '#FFFFFF', padding: 20, gap: 12 }]}>
              {customAlertType === 'confirm' ? (
                <>
                  <TouchableOpacity
                    style={[styles.modalBtn, styles.cancelModalBtn, { flex: 1 }]}
                    onPress={() => setCustomAlertVisible(false)}
                  >
                    <Text style={styles.cancelBtnText}>Cancelar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.modalBtn, { flex: 1, backgroundColor: '#EF4444' }]}
                    onPress={() => {
                      setCustomAlertVisible(false);
                      if (customAlertConfirmAction) customAlertConfirmAction();
                    }}
                  >
                    <Text style={{ color: '#FFFFFF', fontWeight: '600', fontSize: 14, textAlign: 'center' }}>Eliminar</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <TouchableOpacity
                  style={[styles.modalBtn, styles.saveModalBtn, { width: '100%', backgroundColor: '#5C8E8D' }]}
                  onPress={() => setCustomAlertVisible(false)}
                >
                  <Text style={styles.saveBtnText}>Aceptar</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}


