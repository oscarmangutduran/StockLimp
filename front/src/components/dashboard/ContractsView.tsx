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

interface Variacion {
  id_variacion: number;
  id_contrato: number;
  id_user: number;
  tipo_variacion: 'ampliacion' | 'reduccion' | string;
  jornada_anterior?: number | null;
  jornada_nueva: number;
  diferencia_horas: number;
  fecha_efecto: string;
  fecha_fin?: string | null;
  documento_path?: string | null;
  documento_nombre?: string | null;
  observaciones?: string | null;
}

interface ContratoData {
  id_contrato: number;
  tipo_contrato: string;
  jornada_semanal?: number | null;
  fecha_inicio?: string | null;
  fecha_fin?: string | null;
  documento_path?: string | null;
  documento_nombre?: string | null;
  observaciones?: string | null;
}

interface WorkerContractRow {
  id_user: number;
  nombre: string;
  email: string;
  centro_principal?: string | null;
  numero_ruta?: number | null;
  estado_contrato: 'vigente' | 'vence_pronto' | 'pendiente' | string;
  contrato: ContratoData | null;
  variaciones: Variacion[];
  ultima_variacion: Variacion | null;
}

interface SummaryData {
  total_operarios: number;
  contratos_subidos: number;
  variaciones_total: number;
  ampliaciones: number;
  reducciones: number;
  pendientes: number;
}

interface ContractsViewProps {
  baseUrl: string;
  userRole: string;
  userId?: number;
}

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
};

const WEB_DATE_STYLE = {
  width: '100%',
  height: 42,
  borderRadius: 10,
  border: '1px solid #CBD5E1',
  backgroundColor: '#FFFFFF',
  padding: '0 12px',
  fontSize: 13,
  color: '#1E293B',
  outline: 'none',
  boxSizing: 'border-box',
  fontFamily: 'inherit',
};

const CONTRACT_TYPES = [
  'Indefinido',
  'Temporal',
  'Sustitución',
  'Fijo Discontinuo',
  'Formación / Prácticas',
];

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

export default function ContractsView({ baseUrl, userRole }: ContractsViewProps) {
  const { width } = useWindowDimensions();
  const isMobile = width < 768;
  const isAdmin = userRole === 'super_admin' || userRole === 'admin';

  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<WorkerContractRow[]>([]);
  const [myItem, setMyItem] = useState<WorkerContractRow | null>(null);
  const [summary, setSummary] = useState<SummaryData>({
    total_operarios: 0,
    contratos_subidos: 0,
    variaciones_total: 0,
    ampliaciones: 0,
    reducciones: 0,
    pendientes: 0,
  });

  // Filters & pagination (Admin)
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(6);

  // Feedback / alert
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  // Modal: Subir Contrato
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [cWorkerId, setCWorkerId] = useState<string>('');
  const [cWorkerSearch, setCWorkerSearch] = useState('');
  const [cTipo, setCTipo] = useState('Indefinido');
  const [cJornada, setCJornada] = useState('');
  const [cFechaInicio, setCFechaInicio] = useState(() => new Date().toISOString().slice(0, 10));
  const [cFechaFin, setCFechaFin] = useState('');
  const [cObs, setCObs] = useState('');
  const [cFile, setCFile] = useState<File | null>(null);
  const contractFileRef = useRef<HTMLInputElement | null>(null);

  // Modal: Nueva Variación
  const [varModalOpen, setVarModalOpen] = useState(false);
  const [vWorkerId, setVWorkerId] = useState<string>('');
  const [vWorkerSearch, setVWorkerSearch] = useState('');
  const [vTipo, setVTipo] = useState<'ampliacion' | 'reduccion'>('ampliacion');
  const [vJornadaActual, setVJornadaActual] = useState<string>('25');
  const [vJornadaNueva, setVJornadaNueva] = useState<string>('30');
  const [vFechaEfecto, setVFechaEfecto] = useState(() => new Date().toISOString().slice(0, 10));
  const [vFechaFin, setVFechaFin] = useState('');
  const [vObs, setVObs] = useState('');
  const [vFile, setVFile] = useState<File | null>(null);
  const varFileRef = useRef<HTMLInputElement | null>(null);

  // Modal: Confirm Delete
  const [confirmDelete, setConfirmDelete] = useState<WorkerContractRow | null>(null);

  const showFeedback = (type: 'ok' | 'err', text: string) => {
    setFeedbackMsg({ type, text });
    setTimeout(() => setFeedbackMsg(null), 4000);
  };

  const fetchContracts = async () => {
    setLoading(true);
    try {
      const res = await authFetch(`${baseUrl}/contratos`);
      if (res.ok) {
        const data = await res.json();
        if (isAdmin) {
          setItems(Array.isArray(data.items) ? data.items : []);
          if (data.summary) setSummary(data.summary);
        } else {
          setMyItem(data.item || null);
        }
      }
    } catch (e) {
      console.error('Error cargando contratos:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchContracts();
  }, [userRole]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, itemsPerPage]);

  const openDocumentUrl = (endpointPath: string, download = false) => {
    const token = getAuthToken();
    const params = new URLSearchParams();
    if (token) params.set('api_token', token);
    if (download) params.set('download', '1');
    const url = `${baseUrl}${endpointPath}${params.toString() ? `?${params.toString()}` : ''}`;
    if (Platform.OS === 'web') {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      Linking.openURL(url).catch(() => {});
    }
  };

  const openUploadModal = (row?: WorkerContractRow) => {
    setCWorkerId(row ? String(row.id_user) : (items[0] ? String(items[0].id_user) : ''));
    setCWorkerSearch('');
    setCTipo(row?.contrato?.tipo_contrato || 'Indefinido');
    setCJornada(row?.contrato?.jornada_semanal != null ? String(row.contrato.jornada_semanal) : '');
    setCFechaInicio(row?.contrato?.fecha_inicio || new Date().toISOString().slice(0, 10));
    setCFechaFin(row?.contrato?.fecha_fin || '');
    setCObs(row?.contrato?.observaciones || '');
    setCFile(null);
    setUploadModalOpen(true);
  };

  const openVariationModal = (row?: WorkerContractRow) => {
    const target = row || items[0];
    setVWorkerId(target ? String(target.id_user) : '');
    setVWorkerSearch('');
    const currentH = target?.contrato?.jornada_semanal ?? 25;
    setVTipo('ampliacion');
    setVJornadaActual(String(currentH));
    setVJornadaNueva(String(currentH + 5));
    setVFechaEfecto(new Date().toISOString().slice(0, 10));
    setVFechaFin('');
    setVObs('');
    setVFile(null);
    setVarModalOpen(true);
  };

  const handleSelectVarType = (nextType: 'ampliacion' | 'reduccion') => {
    setVTipo(nextType);
    const cur = parseFloat(vJornadaActual) || 25;
    setVJornadaNueva(String(nextType === 'ampliacion' ? cur + 5 : Math.max(1, cur - 5)));
  };

  const handleSaveContract = async () => {
    if (!cWorkerId) {
      showFeedback('err', 'Selecciona un trabajador.');
      return;
    }
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append('id_user', cWorkerId);
      formData.append('tipo_contrato', cTipo);
      if (cJornada.trim() !== '') formData.append('jornada_semanal', cJornada.trim());
      if (cFechaInicio.trim() !== '') formData.append('fecha_inicio', cFechaInicio.trim());
      formData.append('fecha_fin', cFechaFin.trim());
      if (cObs.trim() !== '') formData.append('observaciones', cObs.trim());
      if (cFile) formData.append('documento', cFile);

      const res = await authFetch(`${baseUrl}/contratos`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setUploadModalOpen(false);
        showFeedback('ok', 'Contrato guardado correctamente.');
        fetchContracts();
      } else {
        showFeedback('err', data.message || 'No se pudo guardar el contrato.');
      }
    } catch {
      showFeedback('err', 'Error de conexión al guardar el contrato.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveVariation = async () => {
    if (!vWorkerId) {
      showFeedback('err', 'Selecciona un trabajador.');
      return;
    }
    const nuevaNum = parseFloat(vJornadaNueva);
    if (isNaN(nuevaNum) || nuevaNum < 0) {
      showFeedback('err', 'Indica una nueva jornada válida.');
      return;
    }
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append('id_user', vWorkerId);
      formData.append('tipo_variacion', vTipo);
      if (vJornadaActual.trim() !== '') formData.append('jornada_anterior', vJornadaActual.trim());
      formData.append('jornada_nueva', String(nuevaNum));
      formData.append('fecha_efecto', vFechaEfecto || new Date().toISOString().slice(0, 10));
      if (vFechaFin.trim() !== '') formData.append('fecha_fin', vFechaFin.trim());
      if (vObs.trim() !== '') formData.append('observaciones', vObs.trim());
      if (vFile) formData.append('documento', vFile);

      const res = await authFetch(`${baseUrl}/contratos/variaciones`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setVarModalOpen(false);
        showFeedback('ok', 'Variación de jornada registrada correctamente.');
        fetchContracts();
      } else {
        showFeedback('err', data.message || 'No se pudo registrar la variación.');
      }
    } catch {
      showFeedback('err', 'Error de conexión al registrar la variación.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteContract = async (row: WorkerContractRow) => {
    if (!row.contrato) return;
    setSaving(true);
    try {
      const res = await authFetch(`${baseUrl}/contratos/${row.contrato.id_contrato}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setConfirmDelete(null);
        showFeedback('ok', 'Contrato eliminado correctamente.');
        fetchContracts();
      } else {
        showFeedback('err', data.message || 'No se pudo eliminar.');
      }
    } catch {
      showFeedback('err', 'Error de conexión al eliminar.');
    } finally {
      setSaving(false);
    }
  };

  const filteredItems = React.useMemo(() => {
    const qNorm = normalizeSearch(search);
    const tokens = qNorm ? qNorm.split(' ') : [];

    const matched = items.filter((row) => {
      if (statusFilter === 'vigente' && row.estado_contrato !== 'vigente') return false;
      if (statusFilter === 'vence_pronto' && row.estado_contrato !== 'vence_pronto') return false;
      if (statusFilter === 'pendiente' && row.estado_contrato !== 'pendiente') return false;
      if (statusFilter === 'ampliacion' && !row.variaciones.some((v) => v.tipo_variacion === 'ampliacion')) return false;
      if (statusFilter === 'reduccion' && !row.variaciones.some((v) => v.tipo_variacion === 'reduccion')) return false;

      if (tokens.length === 0) return true;
      const workerHaystack = normalizeSearch(`${row.nombre || ''} ${row.email || ''}`);
      return tokens.every((t) => workerHaystack.includes(t));
    });

    if (!qNorm) return matched;

    return [...matched].sort((a, b) => {
      const na = normalizeSearch(a.nombre);
      const nb = normalizeSearch(b.nombre);
      const aStarts = na.startsWith(qNorm) ? 0 : na.includes(qNorm) ? 1 : 2;
      const bStarts = nb.startsWith(qNorm) ? 0 : nb.includes(qNorm) ? 1 : 2;
      if (aStarts !== bStarts) return aStarts - bStarts;
      return na.localeCompare(nb, 'es');
    });
  }, [items, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedItems = React.useMemo(
    () => filteredItems.slice((safePage - 1) * itemsPerPage, safePage * itemsPerPage),
    [filteredItems, safePage, itemsPerPage]
  );

  // ==================== VISTA OPERARIO ====================
  if (!isAdmin) {
    const c = myItem?.contrato || null;
    const variaciones = myItem?.variaciones || [];

    return (
      <View style={s.card}>
        <View style={s.headerRow}>
          <View>
            <Text style={s.breadcrumb}>MI DOCUMENTACIÓN / MI CONTRATO</Text>
            <Text style={s.title}>MI CONTRATO Y VARIACIONES</Text>
          </View>
          {c?.documento_path && (
            <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
              <TouchableOpacity
                style={[s.btn, s.btnBlue]}
                onPress={() => openDocumentUrl(`/contratos/${c.id_contrato}/documento`, false)}
              >
                <Feather name="eye" size={15} color="#FFF" />
                <Text style={s.btnText}>Ver Contrato PDF</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.btn, s.btnPrimary]}
                onPress={() => openDocumentUrl(`/contratos/${c.id_contrato}/documento`, true)}
              >
                <Feather name="download" size={15} color="#FFF" />
                <Text style={s.btnText}>Descargar Contrato</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {loading ? (
          <View style={s.centerBox}>
            <ActivityIndicator size="large" color="#5C8E8D" />
          </View>
        ) : (
          <>
            <View style={s.heroCard}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                <Text style={s.heroTitle}>
                  {c ? `Contrato ${c.tipo_contrato}` : 'Sin contrato subido todavía'}
                </Text>
                <View style={[s.badge, c?.documento_path ? s.badgeOk : s.badgeMiss]}>
                  <Text style={[s.badgeText, c?.documento_path ? s.badgeOkText : s.badgeMissText]}>
                    {c?.documento_path ? '● Vigente' : '● Pendiente'}
                  </Text>
                </View>
              </View>
              <View style={s.heroGrid}>
                <View style={s.metaCol}>
                  <Text style={s.metaLabel}>JORNADA ACTUAL</Text>
                  <Text style={s.metaValue}>
                    {c?.jornada_semanal != null ? `${c.jornada_semanal} h/semana` : 'Sin definir'}
                  </Text>
                </View>
                <View style={s.metaCol}>
                  <Text style={s.metaLabel}>FECHA DE ALTA</Text>
                  <Text style={s.metaValue}>{formatDateES(c?.fecha_inicio)}</Text>
                </View>
                <View style={s.metaCol}>
                  <Text style={s.metaLabel}>CENTRO PRINCIPAL</Text>
                  <Text style={s.metaValue}>{myItem?.centro_principal || 'Sin asignar'}</Text>
                </View>
                <View style={s.metaCol}>
                  <Text style={s.metaLabel}>DOCUMENTO</Text>
                  <Text style={[s.metaValue, { color: c?.documento_nombre ? '#5C8E8D' : '#94A3B8' }]}>
                    {c?.documento_nombre || 'Sin archivo adjunto'}
                  </Text>
                </View>
              </View>
            </View>

            <Text style={s.sectionTitle}>
              Historial de Variaciones de Jornada (Ampliaciones y Reducciones)
            </Text>

            <ScrollView horizontal contentContainerStyle={{ flexGrow: 1, minWidth: '100%' }}>
              <View style={[s.tableWrap, { minWidth: isMobile ? 680 : 0, width: '100%' }]}>
                <View style={s.tableHeader}>
                  <Text style={[s.th, { flex: 0.9 }]}>Fecha Efecto</Text>
                  <Text style={[s.th, { flex: 1.2 }]}>Tipo de Variación</Text>
                  <Text style={[s.th, { flex: 1.3 }]}>Cambio de Jornada</Text>
                  <Text style={[s.th, { flex: 1.4 }]}>Motivo</Text>
                  <Text style={[s.th, { flex: 1.2 }]}>Anexo PDF</Text>
                  <Text style={[s.th, { flex: 0.8, textAlign: 'center' }]}>Acciones</Text>
                </View>
                {variaciones.length === 0 ? (
                  <View style={s.emptyRow}>
                    <Text style={s.emptyText}>No tienes variaciones de jornada registradas.</Text>
                  </View>
                ) : (
                  variaciones.map((v, idx) => {
                    const isUp = v.tipo_variacion === 'ampliacion';
                    const sign = v.diferencia_horas >= 0 ? '+' : '';
                    return (
                      <View
                        key={v.id_variacion}
                        style={[s.tableRow, { backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC' }]}
                      >
                        <Text style={[s.td, { flex: 0.9, fontWeight: '700' }]}>{formatDateES(v.fecha_efecto)}</Text>
                        <View style={{ flex: 1.2 }}>
                          <View style={[s.badge, isUp ? s.badgeUp : s.badgeDown, { alignSelf: 'flex-start' }]}>
                            <Text style={[s.badgeText, isUp ? s.badgeUpText : s.badgeDownText]}>
                              {isUp ? '↑ Ampliación de horas' : '↓ Reducción de horas'}
                            </Text>
                          </View>
                        </View>
                        <Text style={[s.td, { flex: 1.3 }]}>
                          {`${v.jornada_anterior ?? '—'} h → `}
                          <Text style={{ fontWeight: '700' }}>
                            {`${v.jornada_nueva} h (${sign}${v.diferencia_horas} h)`}
                          </Text>
                        </Text>
                        <Text style={[s.td, { flex: 1.4 }]} numberOfLines={2}>
                          {v.observaciones || '—'}
                        </Text>
                        <View style={{ flex: 1.2 }}>
                          {v.documento_nombre ? (
                            <TouchableOpacity
                              style={s.pdfChip}
                              onPress={() => openDocumentUrl(`/contratos/variaciones/${v.id_variacion}/documento`, false)}
                            >
                              <Feather name="file-text" size={12} color="#5C8E8D" />
                              <Text style={s.pdfChipText} numberOfLines={1}>{v.documento_nombre}</Text>
                            </TouchableOpacity>
                          ) : (
                            <Text style={{ color: '#94A3B8', fontSize: 12 }}>Sin anexo</Text>
                          )}
                        </View>
                        <View style={{ flex: 0.8, alignItems: 'center' }}>
                          {v.documento_path ? (
                            <TouchableOpacity
                              style={[s.btn, s.btnPrimary, { height: 30, paddingHorizontal: 12 }]}
                              onPress={() => openDocumentUrl(`/contratos/variaciones/${v.id_variacion}/documento`, true)}
                            >
                              <Feather name="download" size={12} color="#FFF" />
                              <Text style={[s.btnText, { fontSize: 12 }]}>Descargar</Text>
                            </TouchableOpacity>
                          ) : (
                            <Text style={{ color: '#94A3B8', fontSize: 12 }}>—</Text>
                          )}
                        </View>
                      </View>
                    );
                  })
                )}
              </View>
            </ScrollView>
          </>
        )}
      </View>
    );
  }

  // ==================== VISTA ADMIN / SUPER ADMIN ====================
  const completionPct = summary.total_operarios > 0
    ? ((summary.contratos_subidos / summary.total_operarios) * 100).toFixed(1)
    : '0.0';

  const curHNum = parseFloat(vJornadaActual) || 0;
  const newHNum = parseFloat(vJornadaNueva) || 0;
  const diffH = Math.round((newHNum - curHNum) * 100) / 100;

  return (
    <View style={s.card}>
      {/* Header */}
      <View style={s.headerRow}>
        <View>
          <Text style={s.breadcrumb}>DOCUMENTACIÓN / CONTRATOS</Text>
          <Text style={s.title}>GESTIÓN DE CONTRATOS</Text>
        </View>

        <View style={s.headerActions}>
          {Platform.OS === 'web' && (
            <View style={s.selectPillWrap}>
              <select
                style={{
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
                } as any}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">Todos los estados</option>
                <option value="vigente">Vigente</option>
                <option value="vence_pronto">Vence pronto</option>
                <option value="ampliacion">Con ampliación</option>
                <option value="reduccion">Con reducción</option>
                <option value="pendiente">Pendiente</option>
              </select>
              <View style={{ position: 'absolute', right: 10, pointerEvents: 'none' }}>
                <Feather name="chevron-down" size={14} color="#64748B" />
              </View>
            </View>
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
                  width: 220,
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

          <TouchableOpacity style={[s.btn, s.btnAmber]} onPress={() => openVariationModal()}>
            <Text style={s.btnText}>± Nueva Variación</Text>
          </TouchableOpacity>

          <TouchableOpacity style={[s.btn, s.btnPrimary]} onPress={() => openUploadModal()}>
            <Feather name="plus" size={15} color="#FFF" />
            <Text style={s.btnText}>Subir Contrato</Text>
          </TouchableOpacity>
        </View>
      </View>

      {feedbackMsg && (
        <View
          style={{
            padding: 12,
            borderRadius: 10,
            marginBottom: 14,
            backgroundColor: feedbackMsg.type === 'ok' ? '#DCFCE7' : '#FEE2E2',
            borderWidth: 1,
            borderColor: feedbackMsg.type === 'ok' ? '#86EFAC' : '#FCA5A5',
          }}
        >
          <Text style={{ color: feedbackMsg.type === 'ok' ? '#166534' : '#991B1B', fontWeight: '600', fontSize: 13 }}>
            {feedbackMsg.text}
          </Text>
        </View>
      )}

      {/* 4 KPI Cards */}
      <View style={s.kpiGrid}>
        <View style={s.kpiCard}>
          <Text style={s.kpiLabel}>Total Operarios</Text>
          <Text style={s.kpiVal}>{summary.total_operarios}</Text>
          <Text style={s.kpiSub}>Plantilla activa</Text>
        </View>
        <View style={s.kpiCard}>
          <Text style={s.kpiLabel}>Contratos Subidos</Text>
          <Text style={[s.kpiVal, { color: '#10B981' }]}>{summary.contratos_subidos}</Text>
          <Text style={s.kpiSub}>{completionPct}% completado</Text>
        </View>
        <View style={s.kpiCard}>
          <Text style={s.kpiLabel}>Variaciones de Jornada</Text>
          <Text style={[s.kpiVal, { color: '#D97706' }]}>{summary.variaciones_total}</Text>
          <Text style={s.kpiSub}>{`${summary.ampliaciones} ampliaciones · ${summary.reducciones} reducciones`}</Text>
        </View>
        <View style={s.kpiCard}>
          <Text style={s.kpiLabel}>Pendientes de Subir</Text>
          <Text style={[s.kpiVal, { color: '#EF4444' }]}>{summary.pendientes}</Text>
          <Text style={s.kpiSub}>Sin documento PDF</Text>
        </View>
      </View>

      {/* Main Table */}
      {loading && items.length === 0 ? (
        <View style={s.centerBox}>
          <ActivityIndicator size="large" color="#5C8E8D" />
        </View>
      ) : (
        <>
          <ScrollView horizontal contentContainerStyle={{ flexGrow: 1, minWidth: '100%' }}>
            <View style={[s.tableWrap, { minWidth: isMobile ? 820 : 0, width: '100%' }]}>
              <View style={s.tableHeader}>
                <Text style={[s.th, { flex: 1.4 }]}>Trabajador</Text>
                <Text style={[s.th, { flex: 0.8 }]}>Tipo</Text>
                <Text style={[s.th, { flex: 1.4 }]}>Jornada / Variaciones</Text>
                <Text style={[s.th, { flex: 1.0 }]}>Vigencia</Text>
                <Text style={[s.th, { flex: 1.15 }]}>Documento</Text>
                <Text style={[s.th, { flex: 0.75 }]}>Estado</Text>
                <Text style={[s.th, { flex: 1.0, textAlign: 'center' }]}>Acciones</Text>
              </View>

              {paginatedItems.length === 0 ? (
                <View style={s.emptyRow}>
                  <Text style={s.emptyText}>No se encontraron trabajadores con los filtros aplicados.</Text>
                </View>
              ) : (
                paginatedItems.map((row, idx) => {
                  const c = row.contrato;
                  const lastVar = row.ultima_variacion;
                  const isPending = row.estado_contrato === 'pendiente';
                  const isWarn = row.estado_contrato === 'vence_pronto';

                  return (
                    <View
                      key={row.id_user}
                      style={[s.tableRow, { backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC' }]}
                    >
                      {/* Trabajador */}
                      <View style={{ flex: 1.4, paddingRight: 8 }}>
                        <Text style={s.workerName} numberOfLines={1}>{row.nombre}</Text>
                        <Text style={s.workerMeta} numberOfLines={1}>
                          {row.email}{row.numero_ruta ? ` · Ruta ${row.numero_ruta}` : ''}
                        </Text>
                      </View>

                      {/* Tipo */}
                      <View style={{ flex: 0.8, paddingRight: 6 }}>
                        {c?.tipo_contrato ? (
                          <View style={[s.badge, s.badgeType, { alignSelf: 'flex-start' }]}>
                            <Text style={[s.badgeText, s.badgeTypeText]}>{c.tipo_contrato}</Text>
                          </View>
                        ) : (
                          <Text style={{ color: '#94A3B8' }}>—</Text>
                        )}
                      </View>

                      {/* Jornada / Variaciones */}
                      <View style={{ flex: 1.4, paddingRight: 8, gap: 4 }}>
                        <Text style={{ fontSize: 13, fontWeight: c?.jornada_semanal != null ? '700' : '400', color: c?.jornada_semanal != null ? '#0F172A' : '#94A3B8' }}>
                          {c?.jornada_semanal != null ? `${c.jornada_semanal} h/sem` : 'Sin definir'}
                        </Text>
                        {lastVar && (
                          <View
                            style={[
                              s.badge,
                              lastVar.tipo_variacion === 'ampliacion' ? s.badgeUp : s.badgeDown,
                              { alignSelf: 'flex-start' },
                            ]}
                          >
                            <Text
                              style={[
                                s.badgeText,
                                lastVar.tipo_variacion === 'ampliacion' ? s.badgeUpText : s.badgeDownText,
                              ]}
                            >
                              {lastVar.tipo_variacion === 'ampliacion'
                                ? `↑ Ampliación +${Math.abs(lastVar.diferencia_horas)} h (${formatDateES(lastVar.fecha_efecto)})`
                                : `↓ Reducción -${Math.abs(lastVar.diferencia_horas)} h (${formatDateES(lastVar.fecha_efecto)})`}
                            </Text>
                          </View>
                        )}
                      </View>

                      {/* Vigencia */}
                      <Text style={[s.td, { flex: 1.0, paddingRight: 6, color: c?.fecha_inicio ? '#1E293B' : '#94A3B8' }]}>
                        {c?.fecha_inicio
                          ? `${formatDateES(c.fecha_inicio)} → ${c.fecha_fin ? formatDateES(c.fecha_fin) : 'Indefinido'}`
                          : 'Sin definir'}
                      </Text>

                      {/* Documento */}
                      <View style={{ flex: 1.15, paddingRight: 6 }}>
                        {c?.documento_path ? (
                          <TouchableOpacity
                            style={s.pdfChip}
                            onPress={() => openDocumentUrl(`/contratos/${c.id_contrato}/documento`, false)}
                          >
                            <Feather name="file-text" size={12} color="#5C8E8D" />
                            <Text style={s.pdfChipText} numberOfLines={1}>
                              {c.documento_nombre || 'contrato.pdf'}
                            </Text>
                          </TouchableOpacity>
                        ) : (
                          <Text style={{ color: '#94A3B8', fontSize: 12 }}>Sin archivo adjunto</Text>
                        )}
                      </View>

                      {/* Estado */}
                      <View style={{ flex: 0.75, paddingRight: 6 }}>
                        <View
                          style={[
                            s.badge,
                            isPending ? s.badgeMiss : isWarn ? s.badgeWarn : s.badgeOk,
                            { alignSelf: 'flex-start' },
                          ]}
                        >
                          <Text
                            style={[
                              s.badgeText,
                              isPending ? s.badgeMissText : isWarn ? s.badgeWarnText : s.badgeOkText,
                            ]}
                          >
                            {isPending ? '● Pendiente' : isWarn ? '● Vence pronto' : '● Vigente'}
                          </Text>
                        </View>
                      </View>

                      {/* Acciones */}
                      <View style={{ flex: 1.0, flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
                        {isPending ? (
                          <>
                            <TouchableOpacity
                              style={[s.iconBtn, { backgroundColor: '#D97706' }]}
                              onPress={() => openVariationModal(row)}
                            >
                              <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 14 }}>±</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[s.btn, s.btnPrimary, { height: 30, paddingHorizontal: 12 }]}
                              onPress={() => openUploadModal(row)}
                            >
                              <Text style={[s.btnText, { fontSize: 12 }]}>+ Subir</Text>
                            </TouchableOpacity>
                          </>
                        ) : (
                          <>
                            <TouchableOpacity
                              style={[s.iconBtn, { backgroundColor: '#3B82F6' }]}
                              onPress={() => c && openDocumentUrl(`/contratos/${c.id_contrato}/documento`, false)}
                            >
                              <Feather name="eye" size={13} color="#FFF" />
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[s.iconBtn, { backgroundColor: '#D97706' }]}
                              onPress={() => openVariationModal(row)}
                            >
                              <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 14 }}>±</Text>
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

          {/* Pagination */}
          <View style={s.paginationBar}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 13, color: '#475569' }}>Registros por página:</Text>
              <View style={{ width: 64 }}>
                <NativeSelect
                  value={String(itemsPerPage)}
                  onValueChange={(v) => setItemsPerPage(Number(v))}
                  options={[
                    { label: '6', value: '6' },
                    { label: '12', value: '12' },
                    { label: '25', value: '25' },
                  ]}
                />
              </View>
              <Text style={{ fontSize: 13, color: '#64748B' }}>({filteredItems.length} registros)</Text>
            </View>
            <PaginationControls
              currentPage={safePage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
            />
          </View>
        </>
      )}

      {/* ==================== MODAL SUBIR CONTRATO ==================== */}
      <Modal visible={uploadModalOpen} transparent animationType="fade" onRequestClose={() => setUploadModalOpen(false)}>
        <View style={s.modalOverlay}>
          <View style={s.modalBox}>
            <View style={s.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={s.modalHeaderIcon}>
                  <Feather name="file-text" size={18} color="#5C8E8D" />
                </View>
                <View>
                  <Text style={s.modalTitle}>Subir Contrato de Trabajador</Text>
                  <Text style={s.modalSubtitle}>Asigna el contrato laboral y adjunta el documento PDF</Text>
                </View>
              </View>
              <TouchableOpacity style={s.modalCloseBtn} onPress={() => setUploadModalOpen(false)}>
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
                  value={cWorkerSearch}
                  onChangeText={(txt) => {
                    setCWorkerSearch(txt);
                    const firstMatch = items.find((it) => matchesWorkerSearch(txt, [it.nombre, it.email]));
                    if (firstMatch) setCWorkerId(String(firstMatch.id_user));
                  }}
                />
              </View>
              <View style={{ marginBottom: 14 }}>
                <NativeSelect
                  webStyle={WEB_SELECT_STYLE}
                  value={cWorkerId}
                  onValueChange={setCWorkerId}
                  options={items
                    .filter((it) => matchesWorkerSearch(cWorkerSearch, [it.nombre, it.email]))
                    .slice(0, 100)
                    .map((it) => ({ label: `${it.nombre} (${it.email})`, value: String(it.id_user) }))}
                />
              </View>

              <View style={{ flexDirection: 'row', gap: 12, marginBottom: 14 }}>
                <View style={{ flex: 1.35 }}>
                  <Text style={s.label}>Tipo de Contrato</Text>
                  <NativeSelect
                    webStyle={WEB_SELECT_STYLE}
                    value={cTipo}
                    onValueChange={setCTipo}
                    options={CONTRACT_TYPES.map((t) => ({ label: t, value: t }))}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Jornada (h/sem)</Text>
                  <TextInput
                    style={s.input}
                    keyboardType="numeric"
                    placeholder="30"
                    placeholderTextColor="#94A3B8"
                    value={cJornada}
                    onChangeText={setCJornada}
                  />
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 12, marginBottom: 14 }}>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Fecha de inicio</Text>
                  {Platform.OS === 'web' ? (
                    <input
                      type="date"
                      style={WEB_DATE_STYLE as any}
                      value={cFechaInicio}
                      onChange={(e: any) => setCFechaInicio(e.target.value)}
                    />
                  ) : (
                    <TextInput style={s.input} value={cFechaInicio} onChangeText={setCFechaInicio} placeholder="AAAA-MM-DD" />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Fecha de fin (opcional)</Text>
                  {Platform.OS === 'web' ? (
                    <input
                      type="date"
                      style={WEB_DATE_STYLE as any}
                      value={cFechaFin}
                      onChange={(e: any) => setCFechaFin(e.target.value)}
                    />
                  ) : (
                    <TextInput style={s.input} value={cFechaFin} onChangeText={setCFechaFin} placeholder="AAAA-MM-DD" />
                  )}
                </View>
              </View>

              <Text style={s.label}>Archivo del Contrato (PDF)</Text>
              {Platform.OS === 'web' ? (
                <View style={{ marginBottom: 14 }}>
                  <input
                    ref={contractFileRef as any}
                    type="file"
                    accept="application/pdf"
                    style={{ display: 'none' }}
                    onChange={(e: any) => {
                      const f = e.target?.files?.[0] || null;
                      setCFile(f);
                    }}
                  />
                  <TouchableOpacity
                    style={[s.dropzone, cFile && { borderColor: '#10B981', backgroundColor: '#ECFDF5' }]}
                    onPress={() => contractFileRef.current?.click()}
                  >
                    <View style={[s.dropzoneIconBg, cFile && { backgroundColor: '#D1FAE5' }]}>
                      <Feather name={cFile ? 'check-circle' : 'upload-cloud'} size={20} color={cFile ? '#059669' : '#5C8E8D'} />
                    </View>
                    <Text style={[s.dropzoneTitle, cFile && { color: '#065F46' }]}>
                      {cFile ? cFile.name : 'Haz clic para seleccionar el PDF del contrato'}
                    </Text>
                    <Text style={s.dropzoneSub}>
                      {cFile ? 'PDF listo para subir · Haz clic para cambiarlo' : 'Formato permitido: PDF · Máximo 10 MB'}
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <Text style={{ fontSize: 12, color: '#64748B', marginBottom: 12 }}>
                  La subida de archivos PDF está disponible desde el panel Web.
                </Text>
              )}

              <Text style={s.label}>Observaciones (opcional)</Text>
              <TextInput
                style={[s.input, { height: 70, textAlignVertical: 'top', paddingTop: 10, marginBottom: 6 }]}
                multiline
                value={cObs}
                onChangeText={setCObs}
                placeholder="Ej: Contrato indefinido, renovación..."
                placeholderTextColor="#94A3B8"
              />
            </ScrollView>

            <View style={s.modalFooter}>
              <TouchableOpacity style={[s.modalActionBtn, s.modalCancelBtn]} onPress={() => setUploadModalOpen(false)}>
                <Text style={{ color: '#334155', fontSize: 13.5, fontWeight: '600' }}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.modalActionBtn, s.btnPrimary]} onPress={handleSaveContract} disabled={saving}>
                <Feather name="save" size={14} color="#FFF" />
                <Text style={s.btnText}>{saving ? 'Guardando...' : 'Guardar Contrato'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ==================== MODAL NUEVA VARIACIÓN ==================== */}
      <Modal visible={varModalOpen} transparent animationType="fade" onRequestClose={() => setVarModalOpen(false)}>
        <View style={s.modalOverlay}>
          <View style={s.modalBox}>
            <View style={s.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={[s.modalHeaderIcon, { backgroundColor: '#FEF3C7' }]}>
                  <Text style={{ color: '#D97706', fontWeight: '800', fontSize: 18 }}>±</Text>
                </View>
                <View>
                  <Text style={s.modalTitle}>Nueva Variación de Contrato</Text>
                  <Text style={s.modalSubtitle}>Registra ampliación o reducción de jornada semanal</Text>
                </View>
              </View>
              <TouchableOpacity style={s.modalCloseBtn} onPress={() => setVarModalOpen(false)}>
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
                  value={vWorkerSearch}
                  onChangeText={(txt) => {
                    setVWorkerSearch(txt);
                    const firstMatch = items.find((it) => matchesWorkerSearch(txt, [it.nombre, it.email]));
                    if (firstMatch) {
                      setVWorkerId(String(firstMatch.id_user));
                      const cur = firstMatch.contrato?.jornada_semanal ?? 25;
                      setVJornadaActual(String(cur));
                      setVJornadaNueva(String(vTipo === 'ampliacion' ? cur + 5 : Math.max(1, cur - 5)));
                    }
                  }}
                />
              </View>
              <View style={{ marginBottom: 14 }}>
                <NativeSelect
                  webStyle={WEB_SELECT_STYLE}
                  value={vWorkerId}
                  onValueChange={(nextId) => {
                    setVWorkerId(nextId);
                    const found = items.find((i) => String(i.id_user) === nextId);
                    const cur = found?.contrato?.jornada_semanal ?? 25;
                    setVJornadaActual(String(cur));
                    setVJornadaNueva(String(vTipo === 'ampliacion' ? cur + 5 : Math.max(1, cur - 5)));
                  }}
                  options={items
                    .filter((it) => matchesWorkerSearch(vWorkerSearch, [it.nombre, it.email]))
                    .slice(0, 100)
                    .map((it) => ({ label: `${it.nombre} (${it.email})`, value: String(it.id_user) }))}
                />
              </View>

              <Text style={s.label}>Tipo de Variación</Text>
              <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
                <TouchableOpacity
                  style={[s.varCard, vTipo === 'ampliacion' && s.varCardUp]}
                  onPress={() => handleSelectVarType('ampliacion')}
                >
                  <Text style={[s.varCardTitle, vTipo === 'ampliacion' && { color: '#065F46' }]}>
                    ↑ Ampliación de horas
                  </Text>
                  <Text style={s.varCardSub}>Incrementar jornada semanal</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[s.varCard, vTipo === 'reduccion' && s.varCardDown]}
                  onPress={() => handleSelectVarType('reduccion')}
                >
                  <Text style={[s.varCardTitle, vTipo === 'reduccion' && { color: '#9A3412' }]}>
                    ↓ Reducción de horas
                  </Text>
                  <Text style={s.varCardSub}>Disminuir jornada semanal</Text>
                </TouchableOpacity>
              </View>

              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Jornada actual (h/sem)</Text>
                  <TextInput
                    style={[s.input, { backgroundColor: '#F1F5F9', color: '#475569' }]}
                    keyboardType="numeric"
                    value={vJornadaActual}
                    onChangeText={setVJornadaActual}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Nueva jornada (h/sem)</Text>
                  <TextInput
                    style={s.input}
                    keyboardType="numeric"
                    value={vJornadaNueva}
                    onChangeText={setVJornadaNueva}
                  />
                </View>
              </View>

              <View style={s.hoursSummary}>
                <Text style={{ fontSize: 12, color: '#475569', fontWeight: '600' }}>Diferencia de jornada resultante:</Text>
                <View style={[s.badge, diffH >= 0 ? s.badgeUp : s.badgeDown]}>
                  <Text style={[s.badgeText, diffH >= 0 ? s.badgeUpText : s.badgeDownText]}>
                    {diffH >= 0 ? `↑ Ampliación +${diffH} h/sem` : `↓ Reducción ${diffH} h/sem`}
                  </Text>
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 12, marginBottom: 14 }}>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Fecha de efecto</Text>
                  {Platform.OS === 'web' ? (
                    <input
                      type="date"
                      style={WEB_DATE_STYLE as any}
                      value={vFechaEfecto}
                      onChange={(e: any) => setVFechaEfecto(e.target.value)}
                    />
                  ) : (
                    <TextInput style={s.input} value={vFechaEfecto} onChangeText={setVFechaEfecto} />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Fecha fin variación (opcional)</Text>
                  {Platform.OS === 'web' ? (
                    <input
                      type="date"
                      style={WEB_DATE_STYLE as any}
                      value={vFechaFin}
                      onChange={(e: any) => setVFechaFin(e.target.value)}
                    />
                  ) : (
                    <TextInput style={s.input} value={vFechaFin} onChangeText={setVFechaFin} placeholder="AAAA-MM-DD" />
                  )}
                </View>
              </View>

              <Text style={s.label}>Anexo / Documento de Variación (PDF)</Text>
              {Platform.OS === 'web' && (
                <View style={{ marginBottom: 14 }}>
                  <input
                    ref={varFileRef as any}
                    type="file"
                    accept="application/pdf"
                    style={{ display: 'none' }}
                    onChange={(e: any) => {
                      const f = e.target?.files?.[0] || null;
                      setVFile(f);
                    }}
                  />
                  <TouchableOpacity
                    style={[s.dropzone, vFile && { borderColor: '#10B981', backgroundColor: '#ECFDF5' }]}
                    onPress={() => varFileRef.current?.click()}
                  >
                    <View style={[s.dropzoneIconBg, vFile && { backgroundColor: '#D1FAE5' }]}>
                      <Feather name={vFile ? 'check-circle' : 'upload-cloud'} size={20} color={vFile ? '#059669' : '#5C8E8D'} />
                    </View>
                    <Text style={[s.dropzoneTitle, vFile && { color: '#065F46' }]}>
                      {vFile ? vFile.name : 'Haz clic para adjuntar el PDF del anexo'}
                    </Text>
                    <Text style={s.dropzoneSub}>Se guardará en el historial de variaciones del contrato</Text>
                  </TouchableOpacity>
                </View>
              )}

              <Text style={s.label}>Motivo / Observaciones</Text>
              <TextInput
                style={[s.input, { height: 64, textAlignVertical: 'top', paddingTop: 10, marginBottom: 6 }]}
                multiline
                value={vObs}
                onChangeText={setVObs}
                placeholder="Ej: Ampliación por incorporación de nuevo centro en Ruta 1..."
                placeholderTextColor="#94A3B8"
              />
            </ScrollView>

            <View style={s.modalFooter}>
              <TouchableOpacity style={[s.modalActionBtn, s.modalCancelBtn]} onPress={() => setVarModalOpen(false)}>
                <Text style={{ color: '#334155', fontSize: 13.5, fontWeight: '600' }}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.modalActionBtn, s.btnAmber]} onPress={handleSaveVariation} disabled={saving}>
                <Feather name="check" size={14} color="#FFF" />
                <Text style={s.btnText}>{saving ? 'Guardando...' : 'Guardar Variación'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ==================== MODAL CONFIRMAR ELIMINACIÓN ==================== */}
      <Modal visible={Boolean(confirmDelete)} transparent animationType="fade" onRequestClose={() => setConfirmDelete(null)}>
        <View style={s.modalOverlay}>
          <View style={[s.modalBox, { maxWidth: 400 }]}>
            <Text style={[s.modalTitle, { marginBottom: 10 }]}>Eliminar contrato</Text>
            <Text style={{ fontSize: 13.5, color: '#475569', marginBottom: 18 }}>
              ¿Seguro que deseas eliminar el contrato y las variaciones de <Text style={{ fontWeight: '700' }}>{confirmDelete?.nombre}</Text>?
            </Text>
            <View style={s.modalFooter}>
              <TouchableOpacity style={[s.btn, s.btnGhost]} onPress={() => setConfirmDelete(null)}>
                <Text style={[s.btnText, { color: '#334155' }]}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.btn, { backgroundColor: '#EF4444' }]}
                onPress={() => confirmDelete && handleDeleteContract(confirmDelete)}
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
  breadcrumb: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.4,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },
  selectPillWrap: {
    position: 'relative',
    height: 40,
    width: 170,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  searchInput: {
    height: 40,
    width: 200,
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
  btnAmber: { backgroundColor: '#D97706' },
  btnBlue: { backgroundColor: '#3B82F6' },
  btnGhost: { backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#CBD5E1' },
  btnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },

  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    marginBottom: 20,
  },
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

  tableWrap: {
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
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

  badge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: { fontSize: 11, fontWeight: '700' },
  badgeOk: { backgroundColor: '#DCFCE7' },
  badgeOkText: { color: '#166534' },
  badgeWarn: { backgroundColor: '#FEF3C7' },
  badgeWarnText: { color: '#92400E' },
  badgeMiss: { backgroundColor: '#FEE2E2' },
  badgeMissText: { color: '#991B1B' },
  badgeType: { backgroundColor: '#E0F2FE' },
  badgeTypeText: { color: '#0369A1' },
  badgeUp: { backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0' },
  badgeUpText: { color: '#047857' },
  badgeDown: { backgroundColor: '#FFF7ED', borderWidth: 1, borderColor: '#FED7AA' },
  badgeDownText: { color: '#C2410C' },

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

  iconBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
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

  // Operario Hero
  heroCard: {
    backgroundColor: '#F0F7F7',
    borderWidth: 1,
    borderColor: '#C6DFDE',
    borderRadius: 14,
    padding: 20,
    marginBottom: 22,
  },
  heroTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  heroGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 24 },
  metaCol: { minWidth: 140 },
  metaLabel: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  metaValue: { fontSize: 14.5, fontWeight: '700', color: '#0F172A', marginTop: 2 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A', marginBottom: 12 },

  // Modals — matching StockLimp exact modal style (CentersView / OrdersView)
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
    backgroundColor: '#FFFFFF',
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
  modalBody: {
    paddingHorizontal: 22,
    paddingVertical: 18,
    maxHeight: 540,
  },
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
  varCard: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
  varCardUp: { borderColor: '#10B981', backgroundColor: '#ECFDF5' },
  varCardDown: { borderColor: '#F97316', backgroundColor: '#FFF7ED' },
  varCardTitle: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  varCardSub: { fontSize: 11, color: '#64748B', marginTop: 2 },
  hoursSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginVertical: 12,
  },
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
  modalCancelBtn: {
    backgroundColor: '#E2E8F0',
  },
});
