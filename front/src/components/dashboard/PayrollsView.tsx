import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Modal,
  Platform,
  Linking,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import PaginationControls from '@/components/ui/PaginationControls';
import NativeSelect from '@/components/ui/NativeSelect';
import { authFetch, getAuthToken } from '@/utils/api';

interface NominaItem {
  id_nomina: number;
  documento_path?: string | null;
  documento_nombre?: string | null;
  fecha_subida?: string | null;
  descargada_at?: string | null;
  observaciones?: string | null;
}

interface AdminNominaRow {
  row_key: string;
  id_user: number;
  nombre: string;
  email: string;
  periodo: string;
  mes: string;
  anio: number;
  estado: 'disponible' | 'pendiente' | string;
  nomina: NominaItem | null;
}

interface OperarioNominaRow {
  id_nomina: number;
  mes: string;
  anio: number;
  periodo: string;
  documento_path?: string | null;
  documento_nombre?: string | null;
  fecha_subida?: string | null;
  descargada_at?: string | null;
  es_nueva: boolean;
  observaciones?: string | null;
}

interface WorkerOption {
  id_user: number;
  nombre: string;
  email: string;
}

interface PayrollsViewProps {
  baseUrl: string;
  userRole: string;
  userId?: number;
}

const MONTHS = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Paga Extra Verano',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
  'Paga Extra Navidad',
];

const YEARS = ['2026', '2025', '2024'];

const WEB_SELECT_STYLE = {
  width: '100%',
  height: 42,
  borderRadius: 10,
  border: '1px solid #CBD5E1',
  backgroundColor: '#FFFFFF',
  padding: '0 12px',
  fontSize: 13,
  color: '#1E293B',
  outline: 'none',
  cursor: 'pointer',
  boxSizing: 'border-box',
};

const normalizeSearch = (val?: string | null): string =>
  String(val ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const matchesWorkerSearch = (query: string, fields: (string | null | undefined)[]): boolean => {
  const normQuery = normalizeSearch(query);
  if (!normQuery) return true;
  const haystack = normalizeSearch(fields.filter(Boolean).join(' '));
  return normQuery.split(' ').every((token) => haystack.includes(token));
};

const formatDateES = (val?: string | null): string => {
  if (!val) return '—';
  const m = String(val).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return String(val);
};

export default function PayrollsView({ baseUrl, userRole }: PayrollsViewProps) {
  const { width } = useWindowDimensions();
  const isMobile = width < 768;
  const isAdmin = userRole === 'super_admin' || userRole === 'admin';

  const currentMonthName = MONTHS[Math.min(new Date().getMonth(), 11)] || 'Diciembre';
  const [selectedMes, setSelectedMes] = useState<string>(isAdmin ? currentMonthName : 'all');
  const [selectedAnio, setSelectedAnio] = useState<string>(String(new Date().getFullYear()));
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(6);

  const [loading, setLoading] = useState(true);
  const [adminItems, setAdminItems] = useState<AdminNominaRow[]>([]);
  const [workers, setWorkers] = useState<WorkerOption[]>([]);
  const [operarioItems, setOperarioItems] = useState<OperarioNominaRow[]>([]);
  const [adminSummary, setAdminSummary] = useState({
    periodo_label: `${currentMonthName} ${new Date().getFullYear()}`,
    total_operarios: 0,
    subidas: 0,
    pendientes: 0,
    descargadas: 0,
  });
  const [operarioSummary, setOperarioSummary] = useState({
    ultima_nomina: 'Sin nóminas',
    ultima_fecha: null as string | null,
    total_anio: 0,
    anio: new Date().getFullYear(),
  });

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  // Modal: Subir Nómina individual
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uWorkerId, setUWorkerId] = useState('');
  const [uWorkerSearch, setUWorkerSearch] = useState('');
  const [uMes, setUMes] = useState(currentMonthName);
  const [uAnio, setUAnio] = useState(String(new Date().getFullYear()));
  const [uObs, setUObs] = useState('');
  const [uFile, setUFile] = useState<File | null>(null);
  const singleFileRef = useRef<HTMLInputElement | null>(null);

  // Modal: Subida Masiva
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bMes, setBMes] = useState(currentMonthName);
  const [bAnio, setBAnio] = useState(String(new Date().getFullYear()));
  const [bFiles, setBFiles] = useState<File[]>([]);
  const bulkFileRef = useRef<HTMLInputElement | null>(null);

  // Modal: Confirm Delete
  const [confirmDelete, setConfirmDelete] = useState<AdminNominaRow | null>(null);

  const showFeedback = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4500);
  };

  const fetchPayrolls = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('anio', selectedAnio);
      params.set('mes', selectedMes);
      const res = await authFetch(`${baseUrl}/nominas?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        if (isAdmin) {
          setAdminItems(Array.isArray(data.items) ? data.items : []);
          if (Array.isArray(data.workers)) setWorkers(data.workers);
          if (data.summary) setAdminSummary(data.summary);
        } else {
          setOperarioItems(Array.isArray(data.items) ? data.items : []);
          if (data.summary) setOperarioSummary(data.summary);
        }
      }
    } catch (e) {
      console.error('Error cargando nóminas:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPayrolls();
  }, [selectedMes, selectedAnio, userRole]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, selectedMes, selectedAnio, itemsPerPage]);

  const openDocumentUrl = (idNomina: number, download = false) => {
    const token = getAuthToken();
    const params = new URLSearchParams();
    if (token) params.set('api_token', token);
    if (download) params.set('download', '1');
    const url = `${baseUrl}/nominas/${idNomina}/documento?${params.toString()}`;
    if (Platform.OS === 'web') {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      Linking.openURL(url).catch(() => {});
    }
    if (!isAdmin) {
      setTimeout(fetchPayrolls, 1200);
    }
  };

  const openUploadModal = (row?: AdminNominaRow) => {
    setUWorkerId(row ? String(row.id_user) : (workers[0] ? String(workers[0].id_user) : ''));
    setUWorkerSearch('');
    setUMes(row?.mes || (selectedMes === 'all' ? currentMonthName : selectedMes));
    setUAnio(row ? String(row.anio) : selectedAnio);
    setUObs(row?.nomina?.observaciones || '');
    setUFile(null);
    setUploadOpen(true);
  };

  const openBulkModal = () => {
    setBMes(selectedMes === 'all' ? currentMonthName : selectedMes);
    setBAnio(selectedAnio);
    setBFiles([]);
    setBulkOpen(true);
  };

  const handleSaveSingle = async () => {
    if (!uWorkerId) {
      showFeedback('err', 'Selecciona un trabajador.');
      return;
    }
    if (!uFile) {
      showFeedback('err', 'Debes seleccionar un archivo PDF para la nómina.');
      return;
    }
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append('id_user', uWorkerId);
      formData.append('mes', uMes);
      formData.append('anio', uAnio);
      if (uObs.trim() !== '') formData.append('observaciones', uObs.trim());
      formData.append('documento', uFile);

      const res = await authFetch(`${baseUrl}/nominas`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setUploadOpen(false);
        showFeedback('ok', 'Nómina subida correctamente.');
        fetchPayrolls();
      } else {
        showFeedback('err', data.message || 'No se pudo guardar la nómina.');
      }
    } catch {
      showFeedback('err', 'Error de conexión al subir la nómina.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBulk = async () => {
    if (bFiles.length === 0) {
      showFeedback('err', 'Selecciona al menos un archivo PDF.');
      return;
    }
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append('mes', bMes);
      formData.append('anio', bAnio);
      bFiles.forEach((f) => formData.append('documentos[]', f));

      const res = await authFetch(`${baseUrl}/nominas/masiva`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setBulkOpen(false);
        showFeedback(data.uploaded > 0 ? 'ok' : 'err', data.message || 'Subida masiva finalizada.');
        fetchPayrolls();
      } else {
        showFeedback('err', data.message || 'Error en la subida masiva.');
      }
    } catch {
      showFeedback('err', 'Error de conexión en la subida masiva.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (row: AdminNominaRow) => {
    if (!row.nomina) return;
    setSaving(true);
    try {
      const res = await authFetch(`${baseUrl}/nominas/${row.nomina.id_nomina}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setConfirmDelete(null);
        showFeedback('ok', 'Nómina eliminada correctamente.');
        fetchPayrolls();
      } else {
        showFeedback('err', data.message || 'No se pudo eliminar la nómina.');
      }
    } catch {
      showFeedback('err', 'Error de conexión al eliminar.');
    } finally {
      setSaving(false);
    }
  };

  const filteredRows = React.useMemo(() => {
    const qNorm = normalizeSearch(search);
    const tokens = qNorm ? qNorm.split(' ') : [];
    if (tokens.length === 0) return adminItems;
    const matched = adminItems.filter((r) => {
      const workerHaystack = normalizeSearch(`${r.nombre || ''} ${r.email || ''}`);
      return tokens.every((t) => workerHaystack.includes(t));
    });
    return [...matched].sort((a, b) => {
      const na = normalizeSearch(a.nombre);
      const nb = normalizeSearch(b.nombre);
      const aStarts = na.startsWith(qNorm) ? 0 : na.includes(qNorm) ? 1 : 2;
      const bStarts = nb.startsWith(qNorm) ? 0 : nb.includes(qNorm) ? 1 : 2;
      if (aStarts !== bStarts) return aStarts - bStarts;
      return na.localeCompare(nb, 'es');
    });
  }, [adminItems, search]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRows = React.useMemo(
    () => filteredRows.slice((safePage - 1) * itemsPerPage, safePage * itemsPerPage),
    [filteredRows, safePage, itemsPerPage]
  );

  // ==================== VISTA OPERARIO ====================
  if (!isAdmin) {
    return (
      <View style={s.card}>
        <View style={s.headerRow}>
          <View>
            <Text style={s.breadcrumb}>MI DOCUMENTACIÓN / MIS NÓMINAS</Text>
            <Text style={s.title}>MIS NÓMINAS</Text>
          </View>

          <View style={s.headerActions}>
            {Platform.OS === 'web' && (
              <>
                <View style={[s.selectPillWrap, { width: 120 }]}>
                  <select
                    style={WEB_PILL_SELECT as any}
                    value={selectedAnio}
                    onChange={(e) => setSelectedAnio(e.target.value)}
                  >
                    {YEARS.map((y) => (
                      <option key={y} value={y}>{`Año ${y}`}</option>
                    ))}
                  </select>
                  <View style={{ position: 'absolute', right: 10, pointerEvents: 'none' }}>
                    <Feather name="chevron-down" size={14} color="#64748B" />
                  </View>
                </View>

                <View style={[s.selectPillWrap, { width: 175 }]}>
                  <select
                    style={WEB_PILL_SELECT as any}
                    value={selectedMes}
                    onChange={(e) => setSelectedMes(e.target.value)}
                  >
                    <option value="all">Todos los meses</option>
                    {MONTHS.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                  <View style={{ position: 'absolute', right: 10, pointerEvents: 'none' }}>
                    <Feather name="chevron-down" size={14} color="#64748B" />
                  </View>
                </View>
              </>
            )}
          </View>
        </View>

        <View style={s.kpiGrid}>
          <View style={s.kpiCard}>
            <Text style={s.kpiLabel}>Última Nómina Disponible</Text>
            <Text style={[s.kpiVal, { color: '#5C8E8D', fontSize: 20 }]}>{operarioSummary.ultima_nomina}</Text>
            <Text style={s.kpiSub}>
              {operarioSummary.ultima_fecha ? `Subida el ${formatDateES(operarioSummary.ultima_fecha)}` : 'Aún no hay nóminas publicadas'}
            </Text>
          </View>
          <View style={s.kpiCard}>
            <Text style={s.kpiLabel}>{`Nóminas en ${selectedAnio}`}</Text>
            <Text style={s.kpiVal}>{`${operarioSummary.total_anio} documentos`}</Text>
            <Text style={s.kpiSub}>Mensuales y pagas extra</Text>
          </View>
          <View style={s.kpiCard}>
            <Text style={s.kpiLabel}>Formato de Descarga</Text>
            <Text style={[s.kpiVal, { fontSize: 19 }]}>PDF Oficial</Text>
            <Text style={s.kpiSub}>Acceso privado y seguro</Text>
          </View>
        </View>

        {loading ? (
          <View style={s.centerBox}>
            <ActivityIndicator size="large" color="#5C8E8D" />
          </View>
        ) : (
          <ScrollView horizontal contentContainerStyle={{ flexGrow: 1, minWidth: '100%' }}>
            <View style={[s.tableWrap, { minWidth: isMobile ? 640 : 0, width: '100%' }]}>
              <View style={s.tableHeader}>
                <Text style={[s.th, { flex: 1.2 }]}>Período / Concepto</Text>
                <Text style={[s.th, { flex: 1.5 }]}>Archivo PDF</Text>
                <Text style={[s.th, { flex: 0.9 }]}>Fecha Publicación</Text>
                <Text style={[s.th, { flex: 0.8 }]}>Estado</Text>
                <Text style={[s.th, { flex: 1.1, textAlign: 'center' }]}>Acciones</Text>
              </View>

              {operarioItems.length === 0 ? (
                <View style={s.emptyRow}>
                  <Text style={s.emptyText}>No hay nóminas disponibles para el período seleccionado.</Text>
                </View>
              ) : (
                operarioItems.map((row, idx) => (
                  <View
                    key={row.id_nomina}
                    style={[s.tableRow, { backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC' }]}
                  >
                    <View style={{ flex: 1.2 }}>
                      <View style={[s.badge, s.badgePeriod, { alignSelf: 'flex-start' }]}>
                        <Text style={[s.badgeText, s.badgePeriodText]}>{row.periodo}</Text>
                      </View>
                    </View>
                    <View style={{ flex: 1.5, paddingRight: 8 }}>
                      <TouchableOpacity
                        style={s.pdfChip}
                        onPress={() => openDocumentUrl(row.id_nomina, false)}
                      >
                        <Feather name="file-text" size={12} color="#5C8E8D" />
                        <Text style={s.pdfChipText} numberOfLines={1}>
                          {row.documento_nombre || 'nomina.pdf'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                    <Text style={[s.td, { flex: 0.9 }]}>{formatDateES(row.fecha_subida)}</Text>
                    <View style={{ flex: 0.8 }}>
                      <View style={[s.badge, s.badgeOk, { alignSelf: 'flex-start' }]}>
                        <Text style={[s.badgeText, s.badgeOkText]}>
                          {row.es_nueva ? '● Nueva' : '● Disponible'}
                        </Text>
                      </View>
                    </View>
                    <View style={{ flex: 1.1, flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
                      <TouchableOpacity
                        style={[s.btn, s.btnBlue, { height: 30, paddingHorizontal: 11 }]}
                        onPress={() => openDocumentUrl(row.id_nomina, false)}
                      >
                        <Feather name="eye" size={12} color="#FFF" />
                        <Text style={[s.btnText, { fontSize: 12 }]}>Ver</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[s.btn, s.btnPrimary, { height: 30, paddingHorizontal: 11 }]}
                        onPress={() => openDocumentUrl(row.id_nomina, true)}
                      >
                        <Feather name="download" size={12} color="#FFF" />
                        <Text style={[s.btnText, { fontSize: 12 }]}>Descargar</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))
              )}
            </View>
          </ScrollView>
        )}
      </View>
    );
  }

  // ==================== VISTA ADMIN / SUPER ADMIN ====================
  const pct = adminSummary.total_operarios > 0
    ? ((adminSummary.subidas / adminSummary.total_operarios) * 100).toFixed(1)
    : '0.0';

  return (
    <View style={s.card}>
      <View style={s.headerRow}>
        <View>
          <Text style={s.breadcrumb}>DOCUMENTACIÓN / NÓMINAS</Text>
          <Text style={s.title}>GESTIÓN DE NÓMINAS</Text>
        </View>

        <View style={s.headerActions}>
          {Platform.OS === 'web' && (
            <>
              <View style={[s.selectPillWrap, { width: 165 }]}>
                <select
                  style={WEB_PILL_SELECT as any}
                  value={selectedMes}
                  onChange={(e) => setSelectedMes(e.target.value)}
                >
                  {MONTHS.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                  <option value="all">Todos los meses</option>
                </select>
                <View style={{ position: 'absolute', right: 10, pointerEvents: 'none' }}>
                  <Feather name="chevron-down" size={14} color="#64748B" />
                </View>
              </View>

              <View style={[s.selectPillWrap, { width: 96 }]}>
                <select
                  style={WEB_PILL_SELECT as any}
                  value={selectedAnio}
                  onChange={(e) => setSelectedAnio(e.target.value)}
                >
                  {YEARS.map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
                <View style={{ position: 'absolute', right: 10, pointerEvents: 'none' }}>
                  <Feather name="chevron-down" size={14} color="#64748B" />
                </View>
              </View>
            </>
          )}

          <View style={{ position: 'relative', justifyContent: 'center' }}>
            {Platform.OS === 'web' ? (
              <input
                type="text"
                placeholder="Buscar trabajador..."
                value={search}
                onChange={(e: any) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                style={{
                  height: 40,
                  width: 215,
                  borderRadius: 20,
                  backgroundColor: search ? '#FFFFFF' : '#F1F5F9',
                  border: search ? '1.5px solid #5C8E8D' : '1px solid #E2E8F0',
                  padding: '0 32px 0 14px',
                  fontSize: 13,
                  color: '#1E293B',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            ) : (
              <TextInput
                style={[s.searchInput, { paddingRight: 30 }]}
                placeholder="Buscar trabajador..."
                placeholderTextColor="#94A3B8"
                value={search}
                onChangeText={(txt) => {
                  setSearch(txt);
                  setCurrentPage(1);
                }}
              />
            )}
            {search.length > 0 && (
              <TouchableOpacity
                onPress={() => {
                  setSearch('');
                  setCurrentPage(1);
                }}
                style={{ position: 'absolute', right: 10, padding: 2 }}
              >
                <Feather name="x" size={14} color="#64748B" />
              </TouchableOpacity>
            )}
          </View>

          <TouchableOpacity style={[s.btn, s.btnGreen]} onPress={openBulkModal}>
            <Feather name="upload" size={15} color="#FFF" />
            <Text style={s.btnText}>Subida Masiva</Text>
          </TouchableOpacity>

          <TouchableOpacity style={[s.btn, s.btnPrimary]} onPress={() => openUploadModal()}>
            <Feather name="plus" size={15} color="#FFF" />
            <Text style={s.btnText}>Subir Nómina</Text>
          </TouchableOpacity>
        </View>
      </View>

      {feedback && (
        <View
          style={{
            padding: 12,
            borderRadius: 10,
            marginBottom: 14,
            backgroundColor: feedback.type === 'ok' ? '#DCFCE7' : '#FEE2E2',
            borderWidth: 1,
            borderColor: feedback.type === 'ok' ? '#86EFAC' : '#FCA5A5',
          }}
        >
          <Text style={{ color: feedback.type === 'ok' ? '#166534' : '#991B1B', fontWeight: '600', fontSize: 13 }}>
            {feedback.text}
          </Text>
        </View>
      )}

      {/* 4 KPI Cards */}
      <View style={s.kpiGrid}>
        <View style={s.kpiCard}>
          <Text style={s.kpiLabel}>Período Seleccionado</Text>
          <Text style={[s.kpiVal, { fontSize: 20 }]}>{adminSummary.periodo_label}</Text>
          <Text style={s.kpiSub}>Nómina mensual / extra</Text>
        </View>
        <View style={s.kpiCard}>
          <Text style={s.kpiLabel}>Nóminas Subidas</Text>
          <Text style={[s.kpiVal, { color: '#10B981' }]}>
            {selectedMes === 'all' ? adminSummary.subidas : `${adminSummary.subidas} / ${adminSummary.total_operarios}`}
          </Text>
          <Text style={s.kpiSub}>
            {selectedMes === 'all' ? 'Total acumuladas en el año' : `${pct}% disponible para operarios`}
          </Text>
        </View>
        <View style={s.kpiCard}>
          <Text style={s.kpiLabel}>Pendientes</Text>
          <Text style={[s.kpiVal, { color: '#EF4444' }]}>{adminSummary.pendientes}</Text>
          <Text style={s.kpiSub}>Faltan por subir este mes</Text>
        </View>
        <View style={s.kpiCard}>
          <Text style={s.kpiLabel}>Descargadas</Text>
          <Text style={[s.kpiVal, { color: '#3B82F6' }]}>{adminSummary.descargadas}</Text>
          <Text style={s.kpiSub}>Consultadas por operarios</Text>
        </View>
      </View>

      {loading && adminItems.length === 0 ? (
        <View style={s.centerBox}>
          <ActivityIndicator size="large" color="#5C8E8D" />
        </View>
      ) : (
        <>
          <ScrollView horizontal contentContainerStyle={{ flexGrow: 1, minWidth: '100%' }}>
            <View style={[s.tableWrap, { minWidth: isMobile ? 760 : 0, width: '100%' }]}>
              <View style={s.tableHeader}>
                <Text style={[s.th, { flex: 1.5 }]}>Trabajador</Text>
                <Text style={[s.th, { flex: 0.95 }]}>Período</Text>
                <Text style={[s.th, { flex: 1.35 }]}>Documento PDF</Text>
                <Text style={[s.th, { flex: 0.85 }]}>Fecha de Subida</Text>
                <Text style={[s.th, { flex: 0.8 }]}>Estado</Text>
                <Text style={[s.th, { flex: 0.95, textAlign: 'center' }]}>Acciones</Text>
              </View>

              {paginatedRows.length === 0 ? (
                <View style={s.emptyRow}>
                  <Text style={s.emptyText}>No se encontraron registros para este filtro.</Text>
                </View>
              ) : (
                paginatedRows.map((row, idx) => {
                  const isPending = row.estado !== 'disponible' || !row.nomina;
                  return (
                    <View
                      key={row.row_key}
                      style={[s.tableRow, { backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC' }]}
                    >
                      <View style={{ flex: 1.5, paddingRight: 8 }}>
                        <Text style={s.workerName} numberOfLines={1}>{row.nombre}</Text>
                        <Text style={s.workerMeta} numberOfLines={1}>{row.email}</Text>
                      </View>
                      <View style={{ flex: 0.95, paddingRight: 6 }}>
                        <View style={[s.badge, s.badgePeriod, { alignSelf: 'flex-start' }]}>
                          <Text style={[s.badgeText, s.badgePeriodText]}>{row.periodo}</Text>
                        </View>
                      </View>
                      <View style={{ flex: 1.35, paddingRight: 6 }}>
                        {row.nomina?.documento_path ? (
                          <TouchableOpacity
                            style={s.pdfChip}
                            onPress={() => openDocumentUrl(row.nomina!.id_nomina, false)}
                          >
                            <Feather name="file-text" size={12} color="#5C8E8D" />
                            <Text style={s.pdfChipText} numberOfLines={1}>
                              {row.nomina.documento_nombre || 'nomina.pdf'}
                            </Text>
                          </TouchableOpacity>
                        ) : (
                          <Text style={{ color: '#94A3B8', fontSize: 12 }}>Sin nómina subida</Text>
                        )}
                      </View>
                      <Text style={[s.td, { flex: 0.85, color: row.nomina?.fecha_subida ? '#1E293B' : '#94A3B8' }]}>
                        {formatDateES(row.nomina?.fecha_subida)}
                      </Text>
                      <View style={{ flex: 0.8 }}>
                        <View style={[s.badge, isPending ? s.badgeMiss : s.badgeOk, { alignSelf: 'flex-start' }]}>
                          <Text style={[s.badgeText, isPending ? s.badgeMissText : s.badgeOkText]}>
                            {isPending ? '● Pendiente' : '● Disponible'}
                          </Text>
                        </View>
                      </View>
                      <View style={{ flex: 0.95, flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
                        {isPending ? (
                          <TouchableOpacity
                            style={[s.btn, s.btnPrimary, { height: 30, paddingHorizontal: 12 }]}
                            onPress={() => openUploadModal(row)}
                          >
                            <Text style={[s.btnText, { fontSize: 12 }]}>+ Subir</Text>
                          </TouchableOpacity>
                        ) : (
                          <>
                            <TouchableOpacity
                              style={[s.iconBtn, { backgroundColor: '#3B82F6' }]}
                              onPress={() => openDocumentUrl(row.nomina!.id_nomina, false)}
                            >
                              <Feather name="eye" size={13} color="#FFF" />
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[s.iconBtn, { backgroundColor: '#5C8E8D' }]}
                              onPress={() => openUploadModal(row)}
                            >
                              <Feather name="upload" size={13} color="#FFF" />
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[s.iconBtn, { backgroundColor: '#EF4444' }]}
                              onPress={() => setConfirmDelete(row)}
                            >
                              <Feather name="trash-2" size={13} color="#FFF" />
                            </TouchableOpacity>
                          </>
                        )}
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          </ScrollView>

          <View style={s.paginationBar}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 13, color: '#475569' }}>Registros por página:</Text>
              <View style={{ width: 64 }}>
                <NativeSelect
                  webStyle={{ ...WEB_SELECT_STYLE, height: 32, padding: '0 8px' }}
                  value={String(itemsPerPage)}
                  onValueChange={(v) => setItemsPerPage(Number(v))}
                  options={[
                    { label: '6', value: '6' },
                    { label: '12', value: '12' },
                    { label: '25', value: '25' },
                  ]}
                />
              </View>
              <Text style={{ fontSize: 13, color: '#64748B' }}>({filteredRows.length} registros)</Text>
            </View>
            <PaginationControls
              currentPage={safePage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
            />
          </View>
        </>
      )}

      {/* ==================== MODAL SUBIR NÓMINA ==================== */}
      <Modal visible={uploadOpen} transparent animationType="fade" onRequestClose={() => setUploadOpen(false)}>
        <View style={s.modalOverlay}>
          <View style={s.modalBox}>
            <View style={s.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={s.modalHeaderIcon}>
                  <Feather name="file-text" size={18} color="#5C8E8D" />
                </View>
                <View>
                  <Text style={s.modalTitle}>Subir Nómina de Trabajador</Text>
                  <Text style={s.modalSubtitle}>Publica la nómina PDF en el área privada del operario</Text>
                </View>
              </View>
              <TouchableOpacity style={s.modalCloseBtn} onPress={() => setUploadOpen(false)}>
                <Feather name="x" size={18} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView style={s.modalBody} showsVerticalScrollIndicator={true}>
              <Text style={s.label}>Trabajador *</Text>
              <View style={s.searchInputWrap}>
                <Feather name="search" size={14} color="#94A3B8" style={{ marginRight: 8 }} />
                <TextInput
                  style={{ flex: 1, fontSize: 13, color: '#1E293B', outlineStyle: 'none' } as any}
                  placeholder="Filtrar trabajador por nombre o email..."
                  placeholderTextColor="#94A3B8"
                  value={uWorkerSearch}
                  onChangeText={(txt) => {
                    setUWorkerSearch(txt);
                    const firstMatch = workers.find((w) => matchesWorkerSearch(txt, [w.nombre, w.email]));
                    if (firstMatch) setUWorkerId(String(firstMatch.id_user));
                  }}
                />
              </View>
              <View style={{ marginBottom: 14 }}>
                <NativeSelect
                  webStyle={WEB_SELECT_STYLE}
                  value={uWorkerId}
                  onValueChange={setUWorkerId}
                  options={workers
                    .filter((w) => matchesWorkerSearch(uWorkerSearch, [w.nombre, w.email]))
                    .slice(0, 100)
                    .map((w) => ({ label: `${w.nombre} (${w.email})`, value: String(w.id_user) }))}
                />
              </View>

              <View style={{ flexDirection: 'row', gap: 12, marginBottom: 14 }}>
                <View style={{ flex: 1.4 }}>
                  <Text style={s.label}>Mes / Concepto</Text>
                  <NativeSelect
                    webStyle={WEB_SELECT_STYLE}
                    value={uMes}
                    onValueChange={setUMes}
                    options={MONTHS.map((m) => ({ label: m, value: m }))}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Año</Text>
                  <NativeSelect
                    webStyle={WEB_SELECT_STYLE}
                    value={uAnio}
                    onValueChange={setUAnio}
                    options={YEARS.map((y) => ({ label: y, value: y }))}
                  />
                </View>
              </View>

              <Text style={s.label}>Archivo de la Nómina (PDF) *</Text>
              {Platform.OS === 'web' && (
                <View style={{ marginBottom: 14 }}>
                  <input
                    ref={singleFileRef as any}
                    type="file"
                    accept="application/pdf"
                    style={{ display: 'none' }}
                    onChange={(e: any) => setUFile(e.target?.files?.[0] || null)}
                  />
                  <TouchableOpacity
                    style={[s.dropzone, uFile && { borderColor: '#10B981', backgroundColor: '#ECFDF5' }]}
                    onPress={() => singleFileRef.current?.click()}
                  >
                    <View style={[s.dropzoneIconBg, uFile && { backgroundColor: '#D1FAE5' }]}>
                      <Feather name={uFile ? 'check-circle' : 'upload-cloud'} size={20} color={uFile ? '#059669' : '#5C8E8D'} />
                    </View>
                    <Text style={[s.dropzoneTitle, uFile && { color: '#065F46' }]}>
                      {uFile ? uFile.name : 'Haz clic para seleccionar el PDF de la nómina'}
                    </Text>
                    <Text style={s.dropzoneSub}>
                      {uFile ? 'PDF listo para subir · Haz clic para cambiarlo' : 'Formato permitido: PDF · Máximo 10 MB'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              <Text style={s.label}>Observaciones (opcional)</Text>
              <TextInput
                style={[s.input, { height: 64, textAlignVertical: 'top', paddingTop: 10, marginBottom: 4 }]}
                multiline
                value={uObs}
                onChangeText={setUObs}
                placeholder="Ej: Incluye atrasos o plus de transporte..."
                placeholderTextColor="#94A3B8"
              />
            </ScrollView>

            <View style={s.modalFooter}>
              <TouchableOpacity style={[s.modalActionBtn, s.modalCancelBtn]} onPress={() => setUploadOpen(false)}>
                <Text style={{ color: '#334155', fontSize: 13.5, fontWeight: '600' }}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.modalActionBtn, s.btnPrimary]} onPress={handleSaveSingle} disabled={saving}>
                <Feather name="save" size={14} color="#FFF" />
                <Text style={s.btnText}>{saving ? 'Guardando...' : 'Guardar Nómina'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ==================== MODAL SUBIDA MASIVA ==================== */}
      <Modal visible={bulkOpen} transparent animationType="fade" onRequestClose={() => setBulkOpen(false)}>
        <View style={s.modalOverlay}>
          <View style={s.modalBox}>
            <View style={s.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={[s.modalHeaderIcon, { backgroundColor: '#D1FAE5' }]}>
                  <Feather name="upload" size={18} color="#059669" />
                </View>
                <View>
                  <Text style={s.modalTitle}>Subida Masiva de Nóminas</Text>
                  <Text style={s.modalSubtitle}>Asigna automáticamente múltiples PDFs por nombre o correo</Text>
                </View>
              </View>
              <TouchableOpacity style={s.modalCloseBtn} onPress={() => setBulkOpen(false)}>
                <Feather name="x" size={18} color="#64748B" />
              </TouchableOpacity>
            </View>

            <View style={s.modalBody}>
              <View style={{ flexDirection: 'row', gap: 12, marginBottom: 14 }}>
                <View style={{ flex: 1.4 }}>
                  <Text style={s.label}>Mes / Concepto</Text>
                  <NativeSelect
                    webStyle={WEB_SELECT_STYLE}
                    value={bMes}
                    onValueChange={setBMes}
                    options={MONTHS.map((m) => ({ label: m, value: m }))}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Año</Text>
                  <NativeSelect
                    webStyle={WEB_SELECT_STYLE}
                    value={bAnio}
                    onValueChange={setBAnio}
                    options={YEARS.map((y) => ({ label: y, value: y }))}
                  />
                </View>
              </View>

              <Text style={s.label}>Archivos PDF (selección múltiple)</Text>
              {Platform.OS === 'web' && (
                <View>
                  <input
                    ref={bulkFileRef as any}
                    type="file"
                    accept="application/pdf"
                    multiple
                    style={{ display: 'none' }}
                    onChange={(e: any) => {
                      const files = e.target?.files ? Array.from(e.target.files) as File[] : [];
                      setBFiles(files);
                    }}
                  />
                  <TouchableOpacity
                    style={[s.dropzone, bFiles.length > 0 && { borderColor: '#10B981', backgroundColor: '#ECFDF5' }]}
                    onPress={() => bulkFileRef.current?.click()}
                  >
                    <View style={[s.dropzoneIconBg, bFiles.length > 0 && { backgroundColor: '#D1FAE5' }]}>
                      <Feather name={bFiles.length > 0 ? 'check-circle' : 'layers'} size={20} color={bFiles.length > 0 ? '#059669' : '#5C8E8D'} />
                    </View>
                    <Text style={[s.dropzoneTitle, bFiles.length > 0 && { color: '#065F46' }]}>
                      {bFiles.length > 0
                        ? `${bFiles.length} archivo(s) PDF seleccionados`
                        : 'Haz clic para seleccionar varios PDFs de nóminas'}
                    </Text>
                    <Text style={s.dropzoneSub}>
                      Cada archivo debe incluir el nombre y apellido o el correo del operario
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            <View style={s.modalFooter}>
              <TouchableOpacity style={[s.modalActionBtn, s.modalCancelBtn]} onPress={() => setBulkOpen(false)}>
                <Text style={{ color: '#334155', fontSize: 13.5, fontWeight: '600' }}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.modalActionBtn, s.btnGreen]} onPress={handleSaveBulk} disabled={saving}>
                <Feather name="upload" size={14} color="#FFF" />
                <Text style={s.btnText}>{saving ? 'Subiendo...' : 'Subir Nóminas'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ==================== MODAL CONFIRMAR ELIMINACIÓN ==================== */}
      <Modal visible={Boolean(confirmDelete)} transparent animationType="fade" onRequestClose={() => setConfirmDelete(null)}>
        <View style={s.modalOverlay}>
          <View style={[s.modalBox, { maxWidth: 420 }]}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>Eliminar nómina</Text>
              <TouchableOpacity style={s.modalCloseBtn} onPress={() => setConfirmDelete(null)}>
                <Feather name="x" size={18} color="#64748B" />
              </TouchableOpacity>
            </View>
            <View style={s.modalBody}>
              <Text style={{ fontSize: 13.5, color: '#475569' }}>
                ¿Seguro que deseas eliminar la nómina de <Text style={{ fontWeight: '700' }}>{confirmDelete?.nombre}</Text> ({confirmDelete?.periodo})?
              </Text>
            </View>
            <View style={s.modalFooter}>
              <TouchableOpacity style={[s.modalActionBtn, s.modalCancelBtn]} onPress={() => setConfirmDelete(null)}>
                <Text style={{ color: '#334155', fontSize: 13.5, fontWeight: '600' }}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.modalActionBtn, { backgroundColor: '#EF4444' }]}
                onPress={() => confirmDelete && handleDelete(confirmDelete)}
                disabled={saving}
              >
                <Text style={s.btnText}>{saving ? 'Eliminando...' : 'Eliminar'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const WEB_PILL_SELECT = {
  width: '100%',
  height: '100%',
  border: 'none',
  backgroundColor: 'transparent',
  color: '#334155',
  fontSize: 13,
  fontWeight: '600',
  padding: '0 26px 0 14px',
  outline: 'none',
  cursor: 'pointer',
  appearance: 'none',
  WebkitAppearance: 'none',
};

const s = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 24,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 20,
  },
  breadcrumb: { fontSize: 11.5, fontWeight: '700', color: '#64748B', letterSpacing: 0.4 },
  title: { fontSize: 22, fontWeight: '800', color: '#0F172A', marginTop: 2 },
  headerActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  selectPillWrap: {
    position: 'relative',
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  searchInput: {
    height: 40,
    width: 195,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    fontSize: 13,
    color: '#1E293B',
  },
  btn: {
    height: 40,
    borderRadius: 20,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  btnPrimary: { backgroundColor: '#5C8E8D' },
  btnGreen: { backgroundColor: '#10B981' },
  btnBlue: { backgroundColor: '#3B82F6' },
  btnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },

  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginBottom: 20 },
  kpiCard: {
    flex: 1,
    minWidth: 170,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 14,
  },
  kpiLabel: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  kpiVal: { fontSize: 24, fontWeight: '800', color: '#0F172A', marginTop: 4 },
  kpiSub: { fontSize: 11, color: '#64748B', marginTop: 2 },

  tableWrap: { borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: '#E2E8F0' },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#5C8E8D',
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  th: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  td: { fontSize: 13, color: '#1E293B' },
  workerName: { fontSize: 13.5, fontWeight: '600', color: '#0F172A' },
  workerMeta: { fontSize: 11, color: '#64748B', marginTop: 2 },

  badge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  badgeOk: { backgroundColor: '#DCFCE7' },
  badgeOkText: { color: '#166534' },
  badgeMiss: { backgroundColor: '#FEE2E2' },
  badgeMissText: { color: '#991B1B' },
  badgePeriod: { backgroundColor: '#E0F2FE' },
  badgePeriodText: { color: '#0369A1' },

  pdfChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  pdfChipText: { fontSize: 12, fontWeight: '600', color: '#334155' },

  iconBtn: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  paginationBar: {
    marginTop: 18,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  centerBox: { paddingVertical: 48, alignItems: 'center', justifyContent: 'center' },
  emptyRow: { paddingVertical: 28, alignItems: 'center' },
  emptyText: { fontSize: 13.5, color: '#64748B' },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  modalBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    width: '100%',
    maxWidth: 560,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  modalHeaderIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#E6F4F1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  modalSubtitle: { fontSize: 12, color: '#64748B', marginTop: 1 },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: { paddingHorizontal: 22, paddingVertical: 18, maxHeight: 540 },
  label: { fontSize: 12.5, fontWeight: '700', color: '#334155', marginBottom: 6 },
  searchInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 40,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    backgroundColor: '#F8FAFC',
    marginBottom: 8,
  },
  input: {
    height: 42,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 13,
    color: '#1E293B',
    backgroundColor: '#FFFFFF',
  },
  dropzone: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#5C8E8D',
    borderRadius: 12,
    backgroundColor: '#F4F9F9',
    paddingVertical: 16,
    paddingHorizontal: 14,
    alignItems: 'center',
    gap: 5,
  },
  dropzoneIconBg: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#E0F0EF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  dropzoneTitle: { fontSize: 13, fontWeight: '700', color: '#2F5756', textAlign: 'center' },
  dropzoneSub: { fontSize: 11.5, color: '#64748B', textAlign: 'center' },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  modalActionBtn: {
    height: 40,
    borderRadius: 10,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  modalCancelBtn: { backgroundColor: '#E2E8F0' },
});
