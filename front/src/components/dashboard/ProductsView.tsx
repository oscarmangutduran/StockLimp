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
  Switch,
  Animated,
  Image,
  useWindowDimensions,
  Linking,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import ModalAlert from '@/components/common/ModalAlert';
import { styles } from '../../css/ProductsView.styles';

interface Product {
  id_producto: number;
  nombre: string;
  sku: string;
  precio_unidad: number;
  stock_actual: number;
  es_toxico: boolean | number;
  imagen?: string;
  ficha_tecnica?: string;
  fecha_registro?: string;
  created_at?: string;
}

interface ProductsViewProps {
  baseUrl: string;
}

const mockProducts: Product[] = [
  { id_producto: 1, nombre: "Desatascador de Desagües 2CV880", sku: "2CV-880", es_toxico: true, precio_unidad: 14.50, stock_actual: 45, ficha_tecnica: "DESATASCADOR DESAGUES FT_2CV880.pdf", imagen: "uploads/productos/lejia.webp" },
  { id_producto: 2, nombre: "Desengrasante Enérgico ISA 1DT300", sku: "1DT-300", es_toxico: true, precio_unidad: 18.90, stock_actual: 60, ficha_tecnica: "DESENGRASANTE (ISA) FDS 1DT300 v6 CLP.PDF", imagen: "uploads/productos/limpiacristales.webp" },
  { id_producto: 3, nombre: "Desgrafion (A) Eliminador de Graffitis", sku: "DESGRAF-A", es_toxico: true, precio_unidad: 22.50, stock_actual: 25, ficha_tecnica: "DESGRAFION (A).pdf", imagen: "uploads/productos/limpiacristales.webp" },
  { id_producto: 4, nombre: "Splash / Glup Suelos Limón (Monodosis)", sku: "SPLASH-LIMON", es_toxico: false, precio_unidad: 16.75, stock_actual: 120, ficha_tecnica: "glup suelos limon.pdf", imagen: "uploads/productos/ambientador.webp" },
  { id_producto: 5, nombre: "Splash / Glup Suelos Marino (Monodosis)", sku: "SPLASH-MARINO", es_toxico: false, precio_unidad: 16.75, stock_actual: 110, ficha_tecnica: "glup marino.pdf", imagen: "uploads/productos/ambientador.webp" },
  { id_producto: 6, nombre: "Splash / Glup Suelos Manzana (Monodosis)", sku: "SPLASH-MANZANA", es_toxico: false, precio_unidad: 16.75, stock_actual: 115, ficha_tecnica: "GLUP SUELOS MANZANA.PDF", imagen: "uploads/productos/ambientador.webp" },
  { id_producto: 7, nombre: "Tergi Inox - Limpiador Abrillantador Acero Inox", sku: "TERGI-INOX", es_toxico: true, precio_unidad: 12.80, stock_actual: 45, ficha_tecnica: "FREGASUELOS, ARRIXACA BAÑO , LIMPIA ALUMINIO.PDF", imagen: "uploads/productos/limpiacristales.webp" },
  { id_producto: 8, nombre: "Arrixaca Baño - Gel Ácido Antical Sanitarios", sku: "ARRIXACA-BANO", es_toxico: false, precio_unidad: 4.95, stock_actual: 80, ficha_tecnica: "FREGASUELOS, ARRIXACA BAÑO , LIMPIA ALUMINIO.PDF", imagen: "uploads/productos/arrixaca.webp" },
  { id_producto: 9, nombre: "Fregasuelos Perfumado Manzana Maypro", sku: "FREG-MANZ-MAY", es_toxico: false, precio_unidad: 6.20, stock_actual: 95, ficha_tecnica: "FREGASUELOS, ARRIXACA BAÑO , LIMPIA ALUMINIO.PDF", imagen: "uploads/productos/ambientador.webp" },
  { id_producto: 10, nombre: "INTA Desengrasante Eliminador de Tintas Cidal", sku: "INTA-CIDAL", es_toxico: true, precio_unidad: 21.00, stock_actual: 35, ficha_tecnica: "INTA desengrasante eliminador de tintas.pdf", imagen: "uploads/productos/limpiacristales.webp" },
  { id_producto: 11, nombre: "Jabonoso Maderas Moblysol", sku: "MOBLISOL-MAD", es_toxico: false, precio_unidad: 7.40, stock_actual: 70, ficha_tecnica: "JABONOSO MADERA MOBLISOL.PDF", imagen: "uploads/productos/spray_mopa.webp" },
  { id_producto: 12, nombre: "Lavavajillas Manual Tres Sietes", sku: "LAVAV-3-SIETES", es_toxico: false, precio_unidad: 8.50, stock_actual: 90, ficha_tecnica: "LAVAVAJILLAS 3 SIETES.PDF", imagen: "uploads/productos/lavavajillas.webp" },
  { id_producto: 13, nombre: "Lavavajillas Manual Cidasol", sku: "CIDASOL-LAV", es_toxico: false, precio_unidad: 9.10, stock_actual: 85, ficha_tecnica: "LAVAVAJILLAS CIDAL.PDF", imagen: "uploads/productos/lavavajillas.webp" },
  { id_producto: 14, nombre: "Lavavajillas Máquinas Automáticas L-303", sku: "LAVAV-L303", es_toxico: true, precio_unidad: 27.50, stock_actual: 30, ficha_tecnica: "LAVAVAJILLAS L-303.pdf", imagen: "uploads/productos/lavavajillas.webp" },
  { id_producto: 15, nombre: "Activador de Color La Tuna 2L (Lejía Color)", sku: "LATUNA-COLOR-8411494000834", es_toxico: false, precio_unidad: 4.80, stock_actual: 100, ficha_tecnica: "LEJIA COLOR LA TUNA.PDF", imagen: "uploads/productos/Lejia color.webp" },
  { id_producto: 16, nombre: "Limpiador Ecológico de Tintas 1DT 660", sku: "1DT-660", es_toxico: false, precio_unidad: 19.30, stock_actual: 40, ficha_tecnica: "LIMPIADOR ECOLOGICOS TINTAS 1DT 660.pdf", imagen: "uploads/productos/limpiacristales.webp" },
  { id_producto: 17, nombre: "Multi-Asepti CV Higienizante Desinfectante", sku: "MULTI-ASEPTI-CV", es_toxico: false, precio_unidad: 15.60, stock_actual: 150, ficha_tecnica: "MULTI ASEPTI maq nebulizadora.pdf", imagen: "uploads/productos/ambientador.webp" },
  { id_producto: 18, nombre: "Desincrustante Quita Cementos", sku: "QUITA-CEMENTOS", es_toxico: true, precio_unidad: 14.20, stock_actual: 55, ficha_tecnica: "QUITA CEMENTOS.PDF", imagen: "uploads/productos/lejia.webp" }
];

export default function ProductsView({ baseUrl }: ProductsViewProps) {
  const { width } = useWindowDimensions();
  const isMobile = width < 768;
  const isTabletOrDesktop = width >= 768;
  const isCompact = width < 1240;
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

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
  const [modalType, setModalType] = useState<'info' | 'create' | 'edit' | 'image' | 'document'>('info');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});

  const getProductImageUri = (imagen?: string | null): string | null => {
    if (!imagen) return null;
    if (imagen.startsWith('http://') || imagen.startsWith('https://')) {
      return imagen;
    }
    const clean = imagen.replace(/^\/+/, '');
    const path = clean.startsWith('uploads/') ? clean : `uploads/productos/${clean}`;
    const origin = baseUrl.replace(/\/api\/?$/, '');
    return `${origin}/${encodeURI(path)}`;
  };
  
  // Form states
  const [formNombre, setFormNombre] = useState('');
  const [formSku, setFormSku] = useState('');
  const [formPrecio, setFormPrecio] = useState('');
  const [formStock, setFormStock] = useState('');
  const [formEsToxico, setFormEsToxico] = useState(false);
  
  // Custom Alert state
  const [alertConfig, setAlertConfig] = useState<{ visible: boolean; title?: string; message: string; showCancel?: boolean; onConfirm?: () => void }>({ visible: false, message: '' });

  const showAlert = (message: string, title = 'Aviso') => setAlertConfig({ visible: true, title, message, showCancel: false, onConfirm: undefined });

  const fetchProducts = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${baseUrl}/productos`);
      if (response.ok) {
        const data = await response.json();
        setProducts(data);
      } else {
        setProducts(mockProducts);
      }
    } catch (error) {
      console.log('Error fetching products, loading mocks:', error);
      setProducts(mockProducts);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  // Reset pagination on search or items per page change
  useEffect(() => {
    setCurrentPage(1);
  }, [search, itemsPerPage]);

  const handleOpenCreate = () => {
    setSelectedProduct(null);
    setFormNombre('');
    setFormSku('');
    setFormPrecio('');
    setFormStock('');
    setFormEsToxico(false);
    setModalType('create');
    setSuccessMessage(null);
    setModalVisible(true);
  };

  const handleOpenEdit = (product: Product) => {
    setSelectedProduct(product);
    setFormNombre(product.nombre);
    setFormSku(product.sku || '');
    setFormPrecio(product.precio_unidad.toString());
    setFormStock(product.stock_actual.toString());
    setFormEsToxico(!!product.es_toxico);
    setModalType('edit');
    setSuccessMessage(null);
    setModalVisible(true);
  };

  const handleOpenInfo = (product: Product) => {
    setSelectedProduct(product);
    setModalType('info');
    setSuccessMessage(null);
    setModalVisible(true);
  };

  const handleOpenImage = (product: Product) => {
    setSelectedProduct(product);
    setModalType('image');
    setSuccessMessage(null);
    setModalVisible(true);
  };

  const handleOpenDocument = (product: Product) => {
    setSelectedProduct(product);
    setModalType('document');
    setSuccessMessage(null);
    setModalVisible(true);
  };

  const handleSave = async () => {
    if (!formNombre || !formPrecio || !formStock) {
      showAlert('Por favor, completa los campos requeridos (Nombre, Precio, Stock).');
      return;
    }

    const payload = {
      nombre: formNombre,
      sku: formSku,
      precio_unidad: parseFloat(formPrecio),
      stock_actual: parseInt(formStock, 10),
      es_toxico: formEsToxico ? 1 : 0,
    };

    setLoading(true);
    try {
      let response;
      if (modalType === 'create') {
        response = await fetch(`${baseUrl}/productos`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } else {
        response = await fetch(`${baseUrl}/productos/update`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, id_producto: selectedProduct?.id_producto }),
        });
      }

      const resData = await response.json();
      if (response.ok && resData.success) {
        setSuccessMessage('Se han guardado los datos correctamente.');
        fetchProducts();
        setTimeout(() => {
          setModalVisible(false);
          setSuccessMessage(null);
        }, 1500);
      } else {
        showAlert(resData.message || 'Error al guardar el producto.');
        setLoading(false);
      }
    } catch (error) {
      console.error(error);
      showAlert('Ocurrió un error al conectar con el servidor.');
      setLoading(false);
    }
  };

  const handleDelete = async (id: number) => {
    const confirmDelete = () => {
      setLoading(true);
      fetch(`${baseUrl}/productos/delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id_producto: id }),
      })
        .then((res) => res.json())
        .then((data) => {
          if (data.success) {
            fetchProducts();
          } else {
            showAlert(data.message || 'No se pudo eliminar el producto.');
            setLoading(false);
          }
        })
        .catch((err) => {
          console.error(err);
          showAlert('Error de conexión con el servidor.');
          setLoading(false);
        });
    };

    setAlertConfig({
      visible: true,
      title: 'Confirmar eliminación',
      message: '¿Estás seguro de que deseas eliminar este producto?',
      showCancel: true,
      onConfirm: () => {
        setAlertConfig({ visible: false, message: '' });
        confirmDelete();
      }
    });
  };

  const handleExportExcel = () => {
    if (Platform.OS === 'web') {
      window.open(`${baseUrl}/productos/exportar`, '_blank');
    } else {
      showAlert('La descarga de Excel está disponible en la versión Web.');
    }
  };

  // Filter products by search
  const filteredProducts = products.filter(
    (p) =>
      p.nombre.toLowerCase().includes(search.toLowerCase()) ||
      (p.sku && p.sku.toLowerCase().includes(search.toLowerCase()))
  );

  // Paginated products
  const totalPages = Math.ceil(filteredProducts.length / itemsPerPage);
  const paginatedProducts = filteredProducts.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  return (
    <View style={styles.container}>
      {/* View Header */}
      <View style={[styles.headerContainer, isMobile && { flexDirection: 'column', alignItems: 'stretch', gap: 12 }]}>
        <Text style={styles.viewTitle}>GESTIÓN DE PRODUCTOS</Text>
        <View style={[styles.headerActions, isMobile && { flexDirection: 'column', alignItems: 'stretch', gap: 12 }]}>
          {isTabletOrDesktop ? (
            <>
              <TouchableOpacity style={[styles.actionBtn, styles.excelBtn]} onPress={handleExportExcel}>
                <Feather name="download" size={16} color="#FFFFFF" />
                <Text style={styles.btnText}>Excel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.actionBtn, styles.newBtn]} onPress={handleOpenCreate}>
                <Feather name="plus" size={16} color="#FFFFFF" />
                <Text style={styles.btnText}>Nuevo</Text>
              </TouchableOpacity>
            </>
          ) : (
            <View style={{ flexDirection: 'row', gap: 12, width: '100%' }}>
              <TouchableOpacity style={[styles.actionBtn, styles.excelBtn, { flex: 1, justifyContent: 'center' }]} onPress={handleExportExcel}>
                <Feather name="download" size={16} color="#FFFFFF" />
                <Text style={styles.btnText}>Excel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.actionBtn, styles.newBtn, { flex: 1, justifyContent: 'center' }]} onPress={handleOpenCreate}>
                <Feather name="plus" size={16} color="#FFFFFF" />
                <Text style={styles.btnText}>Nuevo</Text>
              </TouchableOpacity>
            </View>
          )}
          <Animated.View
            style={[
              styles.searchContainer,
              {
                width: isTabletOrDesktop ? searchWidth : '100%',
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
      {loading && products.length === 0 ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#5C8E8D" />
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          <ScrollView style={styles.scrollContainer} horizontal={true} contentContainerStyle={{ flexGrow: 1, minWidth: '100%' }}>
            <View style={[styles.tableContainer, { minWidth: isMobile ? 320 : 0, width: '100%' }]}>
              {/* Table Header */}
              <View style={[styles.tableHeader, isCompact && { paddingHorizontal: 10, paddingVertical: 10 }]}>
                <Text style={[styles.thText, { flex: 0.55, minWidth: 0 }, isCompact && { fontSize: 11 }]}>ID Producto</Text>
                <Text style={[styles.thText, { flex: 0.6, minWidth: 0, textAlign: 'center' }, isCompact && { fontSize: 11 }]}>Imagen</Text>
                <Text style={[styles.thText, { flex: 1.5, minWidth: 0 }, isCompact && { fontSize: 11 }]}>Nombre</Text>
                {isTabletOrDesktop && (
                  <>
                    <Text style={[styles.thText, { flex: 1, minWidth: 0 }, isCompact && { fontSize: 11 }]}>SKU</Text>
                    <Text style={[styles.thText, { flex: 0.7, minWidth: 0 }, isCompact && { fontSize: 11 }]}>¿Tóxico?</Text>
                    <Text style={[styles.thText, { flex: 0.8, minWidth: 0 }, isCompact && { fontSize: 11 }]}>Precio Unidad</Text>
                    <Text style={[styles.thText, { flex: 0.75, minWidth: 0 }, isCompact && { fontSize: 11 }]}>Stock Actual</Text>
                    <Text style={[styles.thText, { flex: 0.9, minWidth: 0 }, isCompact && { fontSize: 11 }]}>Fecha de registro</Text>
                    <Text style={[styles.thText, { flex: 1, minWidth: 0, textAlign: 'center' }, isCompact && { fontSize: 11 }]}>Acciones</Text>
                  </>
                )}
              </View>

              {/* Table Rows */}
              <ScrollView style={{ flex: 1 }}>
                {paginatedProducts.length === 0 ? (
                  <View style={styles.emptyRow}>
                    <Text style={styles.emptyText}>No se encontraron productos.</Text>
                  </View>
                ) : (
                  paginatedProducts.map((product, idx) => (
                    <View
                      key={product.id_producto}
                      style={[
                        styles.tableRow,
                        isCompact && { paddingHorizontal: 10, paddingVertical: 10 },
                        { backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC' },
                      ]}
                    >
                      <Text style={[styles.tdText, { flex: 0.55, minWidth: 0 }, isCompact && { fontSize: 12 }]}>#{product.id_producto}</Text>
                      <TouchableOpacity
                        style={[styles.tdView, { flex: 0.6, minWidth: 0, alignItems: 'center' }]}
                        onPress={() => handleOpenImage(product)}
                        activeOpacity={0.7}
                      >
                        {(() => {
                          const imageUri = !failedImages[product.id_producto]
                            ? getProductImageUri(product.imagen)
                            : null;
                          if (imageUri) {
                            return (
                              <Image
                                source={{ uri: imageUri }}
                                style={styles.thumbnailImage}
                                resizeMode="cover"
                                onError={() =>
                                  setFailedImages((prev) => ({ ...prev, [product.id_producto]: true }))
                                }
                              />
                            );
                          }
                          return (
                            <View style={styles.imagePlaceholder}>
                              <Feather name="image" size={18} color="#94A3B8" />
                            </View>
                          );
                        })()}
                      </TouchableOpacity>
                      <Text style={[styles.tdText, { flex: 1.5, minWidth: 0, fontWeight: '500', paddingRight: 6 }, isCompact && { fontSize: 12 }]} numberOfLines={2}>
                        {product.nombre}
                      </Text>
                      {isTabletOrDesktop && (
                        <>
                          <Text style={[styles.tdText, { flex: 1, minWidth: 0, color: '#64748B', paddingRight: 6 }, isCompact && { fontSize: 12 }]} numberOfLines={1}>
                            {product.sku || 'N/A'}
                          </Text>
                          <Text
                            style={[
                              styles.tdText,
                              {
                                flex: 0.7,
                                minWidth: 0,
                                fontWeight: 'bold',
                                color: product.es_toxico ? '#EF4444' : '#1E293B',
                              },
                              isCompact && { fontSize: 12 },
                            ]}
                          >
                            {product.es_toxico ? 'SÍ' : 'NO'}
                          </Text>
                          <Text style={[styles.tdText, { flex: 0.8, minWidth: 0 }, isCompact && { fontSize: 12 }]}>
                            {parseFloat(product.precio_unidad.toString()).toFixed(2)}€
                          </Text>
                          <Text style={[styles.tdText, { flex: 0.75, minWidth: 0 }, isCompact && { fontSize: 12 }]}>
                            {parseInt(product.stock_actual.toString(), 10)}
                          </Text>
                          <Text style={[styles.tdText, { flex: 0.9, minWidth: 0 }, isCompact && { fontSize: 11 }]}>
                            {product.fecha_registro ||
                              (product.created_at ? product.created_at.substring(0, 10) : '2026-06-17')}
                          </Text>
                          <View style={[styles.tdActions, { flex: 1, minWidth: 0 }, isCompact && { gap: 4 }]}>
                            {product.ficha_tecnica ? (
                              <TouchableOpacity
                                style={[styles.actionIcon, { backgroundColor: '#2563EB' }, isCompact && { width: 24, height: 24 }]}
                                onPress={() => handleOpenDocument(product)}
                                activeOpacity={0.8}
                              >
                                <Feather name="file-text" size={isCompact ? 12 : 14} color="#FFFFFF" />
                              </TouchableOpacity>
                            ) : null}
                            <TouchableOpacity
                              style={[styles.actionIcon, styles.editIcon, isCompact && { width: 24, height: 24 }]}
                              onPress={() => handleOpenEdit(product)}
                            >
                              <Feather name="edit-2" size={isCompact ? 12 : 14} color="#FFFFFF" />
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[styles.actionIcon, styles.deleteIcon, isCompact && { width: 24, height: 24 }]}
                              onPress={() => handleDelete(product.id_producto)}
                            >
                              <Feather name="trash-2" size={isCompact ? 12 : 14} color="#FFFFFF" />
                            </TouchableOpacity>
                          </View>
                        </>
                      )}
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
                <select
                  style={styles.paginationSelect}
                  value={itemsPerPage}
                  onChange={(e) => setItemsPerPage(parseInt(e.target.value, 10))}
                >
                  <option value={3}>3</option>
                  <option value={6}>6</option>
                  <option value={9}>9</option>
                </select>
              </View>
              <Text style={styles.paginationCount}>({filteredProducts.length} registros)</Text>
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

      {/* Modal View for Info / Create / Edit / Document */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalContent,
              modalType === 'document' && {
                maxWidth: 1000,
                width: '95%',
                height: '88%',
                maxHeight: 850,
              },
            ]}
          >
            {modalType !== 'image' && (
              <View style={styles.modalHeader}>
                <Text
                  style={[
                    styles.modalTitle,
                    modalType === 'document' && { fontSize: 16, flex: 1, marginRight: 12 },
                  ]}
                  numberOfLines={1}
                >
                  {modalType === 'info' && 'Detalles del Producto'}
                  {modalType === 'create' && 'Nuevo Producto'}
                  {modalType === 'edit' && 'Editar Producto'}
                  {modalType === 'document' && `Ficha Técnica: ${selectedProduct?.nombre || ''}`}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  {modalType === 'document' && selectedProduct?.ficha_tecnica && (
                    <TouchableOpacity
                      onPress={() => {
                        const fileUrl = `${baseUrl.replace('/api', '')}/uploads/fichas_tecnicas/${encodeURIComponent(selectedProduct.ficha_tecnica!)}`;
                        if (Platform.OS === 'web') {
                          window.open(fileUrl, '_blank');
                        } else {
                          Linking.openURL(fileUrl);
                        }
                      }}
                      style={{ padding: 4 }}
                    >
                      <Feather name="external-link" size={18} color="#64748B" />
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity onPress={() => setModalVisible(false)} style={{ padding: 4 }}>
                    <Feather name="x" size={20} color="#64748B" />
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {successMessage && (
              <View style={{ backgroundColor: '#DEF7EC', padding: 12, borderRadius: 8, marginHorizontal: 20, marginTop: 15, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Feather name="check-circle" size={16} color="#03543F" />
                <Text style={{ color: '#03543F', fontSize: 14, fontWeight: '500' }}>Se han guardado los datos correctamente.</Text>
              </View>
            )}

            {modalType === 'image' && selectedProduct ? (
              <View style={[styles.modalBody, { alignItems: 'center', justifyContent: 'center', padding: 20 }]}>
                <TouchableOpacity 
                  style={{ 
                    position: 'absolute', 
                    top: 15, 
                    right: 15, 
                    zIndex: 10, 
                    padding: 8, 
                    backgroundColor: 'rgba(15, 23, 42, 0.6)', 
                    borderRadius: 20,
                    width: 36,
                    height: 36,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }} 
                  onPress={() => setModalVisible(false)}
                  activeOpacity={0.7}
                >
                  <Feather name="x" size={18} color="#FFFFFF" />
                </TouchableOpacity>
                {(() => {
                  const modalImageUri = !failedImages[selectedProduct.id_producto]
                    ? getProductImageUri(selectedProduct.imagen)
                    : null;
                  if (modalImageUri) {
                    return (
                      <Image
                        source={{ uri: modalImageUri }}
                        style={{ width: '100%', height: 280, borderRadius: 12 }}
                        resizeMode="contain"
                      />
                    );
                  }
                  return (
                    <View style={{ width: '100%', height: 260, borderRadius: 12, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
                      <Feather name="image" size={48} color="#94A3B8" />
                      <Text style={{ color: '#64748B', fontSize: 14 }}>Sin imagen disponible</Text>
                    </View>
                  );
                })()}
              </View>
            ) : modalType === 'document' && selectedProduct ? (
              <View style={{ flex: 1, width: '100%', height: '100%', backgroundColor: '#F8FAFC' }}>
                {Platform.OS === 'web' ? (
                  React.createElement('iframe', {
                    src: `${baseUrl.replace('/api', '')}/uploads/fichas_tecnicas/${encodeURIComponent(selectedProduct.ficha_tecnica || '')}#toolbar=1`,
                    style: {
                      width: '100%',
                      height: '100%',
                      border: 'none',
                    },
                    title: `Ficha Técnica - ${selectedProduct.nombre}`,
                  })
                ) : (
                  <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 }}>
                    <Feather name="file-text" size={48} color="#2563EB" />
                    <Text style={{ marginTop: 12, fontSize: 16, fontWeight: '600', color: '#1E293B', textAlign: 'center' }}>
                      {selectedProduct.ficha_tecnica}
                    </Text>
                    <TouchableOpacity
                      style={{ marginTop: 16, backgroundColor: '#2563EB', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 8 }}
                      onPress={() => {
                        const url = `${baseUrl.replace('/api', '')}/uploads/fichas_tecnicas/${encodeURIComponent(selectedProduct.ficha_tecnica || '')}`;
                        Linking.openURL(url);
                      }}
                    >
                      <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>Abrir Documento</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            ) : modalType === 'info' && selectedProduct ? (
              <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={[styles.modalBody, isCompact && { padding: 14 }]} showsVerticalScrollIndicator={true}>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>ID Producto:</Text>
                  <Text style={styles.detailVal}>#{selectedProduct.id_producto}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Nombre:</Text>
                  <Text style={styles.detailVal}>{selectedProduct.nombre}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>SKU:</Text>
                  <Text style={styles.detailVal}>{selectedProduct.sku || 'N/A'}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Precio Unidad:</Text>
                  <Text style={styles.detailVal}>{parseFloat(selectedProduct.precio_unidad.toString()).toFixed(2)}€</Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Stock Actual:</Text>
                  <Text style={styles.detailVal}>{parseInt(selectedProduct.stock_actual.toString(), 10)}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>¿Es Tóxico?:</Text>
                  <Text style={[styles.detailVal, { fontWeight: 'bold', color: selectedProduct.es_toxico ? '#EF4444' : '#10B981' }]}>
                    {selectedProduct.es_toxico ? 'SÍ (Peligroso)' : 'NO'}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Fecha Registro:</Text>
                  <Text style={styles.detailVal}>
                    {selectedProduct.fecha_registro || 
                     (selectedProduct.created_at ? selectedProduct.created_at.substring(0, 10) : '2026-06-17')}
                  </Text>
                </View>
                {selectedProduct.ficha_tecnica ? (
                  <View style={[styles.detailRow, { alignItems: 'center', marginTop: 10 }]}>
                    <Text style={styles.detailLabel}>Ficha Técnica:</Text>
                    <TouchableOpacity
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        backgroundColor: '#EFF6FF',
                        borderWidth: 1,
                        borderColor: '#BFDBFE',
                        paddingVertical: 6,
                        paddingHorizontal: 12,
                        borderRadius: 8,
                      }}
                      onPress={() => handleOpenDocument(selectedProduct)}
                      activeOpacity={0.8}
                    >
                      <Feather name="file-text" size={15} color="#2563EB" />
                      <Text style={{ color: '#2563EB', fontWeight: '600', fontSize: 13 }}>Ver PDF Ficha Técnica</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
              </ScrollView>
            ) : (
              <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={[styles.modalBody, isCompact && { padding: 14 }]} showsVerticalScrollIndicator={true}>
                <Text style={styles.label}>Nombre del Producto *</Text>
                <TextInput
                  style={styles.modalInput}
                  value={formNombre}
                  onChangeText={setFormNombre}
                  placeholder="Detergente Industrial"
                />

                <Text style={styles.label}>SKU</Text>
                <TextInput
                  style={styles.modalInput}
                  value={formSku}
                  onChangeText={setFormSku}
                  placeholder="DET-IND-001"
                />

                <View style={styles.rowInputs}>
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text style={styles.label}>Precio Unidad (€) *</Text>
                    <TextInput
                      style={styles.modalInput}
                      value={formPrecio}
                      onChangeText={setFormPrecio}
                      keyboardType="numeric"
                      placeholder="1.29"
                    />
                  </View>
                  <View style={{ flex: 1, marginLeft: 8 }}>
                    <Text style={styles.label}>Stock Actual *</Text>
                    <TextInput
                      style={styles.modalInput}
                      value={formStock}
                      onChangeText={setFormStock}
                      keyboardType="number-pad"
                      placeholder="100"
                    />
                  </View>
                </View>

                <View style={styles.switchRow}>
                  <Text style={styles.label}>¿Es un producto tóxico?</Text>
                  <Switch
                    value={formEsToxico}
                    onValueChange={setFormEsToxico}
                    trackColor={{ false: '#CBD5E1', true: '#EF4444' }}
                    thumbColor={formEsToxico ? '#EF4444' : '#F1F5F9'}
                  />
                </View>
              </ScrollView>
            )}

            {modalType !== 'image' && modalType !== 'document' && (
              <View style={styles.modalFooter}>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.cancelModalBtn]}
                  onPress={() => setModalVisible(false)}
                >
                  <Text style={styles.cancelBtnText}>Cerrar</Text>
                </TouchableOpacity>
                {modalType !== 'info' && (
                  <TouchableOpacity
                    style={[styles.modalBtn, styles.saveModalBtn]}
                    onPress={handleSave}
                  >
                    <Text style={styles.saveBtnText}>Guardar</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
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


