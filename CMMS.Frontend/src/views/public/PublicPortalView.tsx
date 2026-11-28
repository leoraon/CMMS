import React, { useEffect, useMemo, useState } from 'react';
import {
  Card,
  Row,
  Col,
  Statistic,
  AutoComplete,
  Input,
  Select,
  Button,
  Table,
  Tag,
  Space,
  Modal,
  Descriptions,
  Tabs,
  Typography,
  Tooltip,
  Alert,
} from 'antd';
import {
  SearchOutlined,
  ReloadOutlined,
  FilePdfOutlined,
  EyeOutlined,
  CheckCircleOutlined,
  SyncOutlined,
  CloseCircleOutlined,
  PauseCircleOutlined,
  StopOutlined,
  ShopOutlined,
  ApartmentOutlined,
  InfoCircleOutlined,
} from '@ant-design/icons';
import { publicApi } from '../../api/publicApi';
import {
  PublicFiltersDto,
  PublicOverviewDto,
  PublicThietBiDetailDto,
  PublicThietBiItemDto,
} from '../../types/public';
import { getLoaiDonViLabel, getStatusMeta } from '../../types/common';
import { useAuthStore } from '../../store/authStore';
import { AuthImage } from '../../components/AuthImage';
import { PdfViewerModal } from '../../components/PdfViewerModal';

const { Title, Text, Paragraph } = Typography;

function normalizeEquipmentTree(list: PublicThietBiItemDto[]): PublicThietBiItemDto[] {
  return list.map((item) => ({
    ...item,
    cumCon:
      item.cumCon && item.cumCon.length > 0
        ? normalizeEquipmentTree(item.cumCon)
        : undefined,
  }));
}

function normalizeFlatList(list: PublicThietBiItemDto[]): PublicThietBiItemDto[] {
  return list.map((item) => ({
    ...item,
    cumCon: undefined,
  }));
}

export const PublicPortalView: React.FC = () => {
  const [overview, setOverview] = useState<PublicOverviewDto | null>(null);
  const [filters, setFilters] = useState<PublicFiltersDto | null>(null);
  const [items, setItems] = useState<PublicThietBiItemDto[]>([]);
  const [allEquipmentCatalog, setAllEquipmentCatalog] = useState<PublicThietBiItemDto[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  // Bộ lọc tìm kiếm
  const [keyword, setKeyword] = useState<string>('');
  const [viTriId, setViTriId] = useState<string | undefined>(undefined);
  const [nhomId, setNhomId] = useState<string | undefined>(undefined);
  const [trangThai, setTrangThai] = useState<string | undefined>(undefined);

  // Modal chi tiết thiết bị & Modal PDF
  const [selectedDetail, setSelectedDetail] = useState<PublicThietBiDetailDto | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [detailModalOpen, setDetailModalOpen] = useState<boolean>(false);

  const [pdfModalOpen, setPdfModalOpen] = useState<boolean>(false);
  const [pdfTitle, setPdfTitle] = useState<string>('');
  const [pdfUrl, setPdfUrl] = useState<string>('');
  const [pdfFileName, setPdfFileName] = useState<string>('');

  const loadOverviewAndFilters = async () => {
    try {
      const [ovRes, ftRes, catalogRes] = await Promise.all([
        publicApi.getOverview(),
        publicApi.getFilters(),
        publicApi.searchThietBi({ tree: false }),
      ]);
      if (ovRes.success && ovRes.data) {
        setOverview(ovRes.data);
        useAuthStore.getState().setNetworkSource(ovRes.data.nguonTruyCap, ovRes.data.diaChiIP);
      }
      if (ftRes.success && ftRes.data) setFilters(ftRes.data);
      if (catalogRes.success && catalogRes.data) setAllEquipmentCatalog(catalogRes.data);
    } catch (err) {
      console.error('Lỗi tải tổng quan & bộ lọc:', err);
    }
  };

  const loadThietBi = async (
    overrideKeyword?: string,
    overrideFilters?: {
      viTriId?: string;
      nhomId?: string;
      trangThai?: string;
    }
  ) => {
    setLoading(true);
    const activeKeyword = (overrideKeyword !== undefined ? overrideKeyword : keyword).trim();
    const activeViTri = overrideFilters ? overrideFilters.viTriId : viTriId;
    const activeNhom = overrideFilters ? overrideFilters.nhomId : nhomId;
    const activeTrangThai = overrideFilters ? overrideFilters.trangThai : trangThai;

    // Mặc định hiển thị thiết bị chính kèm nút (+) mở rộng cụm bộ phận con;
    // Khi người dùng tìm kiếm hoặc chọn bộ lọc thì hiển thị toàn bộ thiết bị/cụm máy khớp điều kiện.
    const hasFilter = Boolean(activeKeyword || activeViTri || activeNhom || activeTrangThai);

    try {
      const res = await publicApi.searchThietBi({
        keyword: activeKeyword || undefined,
        viTriId: activeViTri || undefined,
        nhomId: activeNhom || undefined,
        trangThai: activeTrangThai || undefined,
        tree: !hasFilter,
      });
      if (res.success && res.data) {
        setItems(
          hasFilter ? normalizeFlatList(res.data) : normalizeEquipmentTree(res.data)
        );
      }
    } catch (err) {
      console.error('Lỗi tìm kiếm thiết bị:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverviewAndFilters();
  }, []);

  useEffect(() => {
    loadThietBi();
  }, [viTriId, nhomId, trangThai]);

  // Danh sách gợi ý tự động khi nhập từ khóa (mã máy, tên máy, model, serial)
  const autoCompleteOptions = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const matched = allEquipmentCatalog.filter((tb) => {
      if (!q) return true;
      return (
        tb.thietBiId.toLowerCase().includes(q) ||
        tb.tenThietBi.toLowerCase().includes(q) ||
        (tb.model && tb.model.toLowerCase().includes(q)) ||
        (tb.serial && tb.serial.toLowerCase().includes(q)) ||
        (tb.nhaSanXuat && tb.nhaSanXuat.toLowerCase().includes(q))
      );
    });

    return matched.slice(0, 10).map((tb) => {
      const statusMeta = getStatusMeta(tb.trangThaiVanHanh);
      return {
        value: tb.thietBiId,
        label: (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '4px 0',
              gap: 8,
            }}
          >
            <div style={{ overflow: 'hidden' }}>
              <div>
                <Text strong style={{ color: '#008080' }}>
                  {tb.thietBiId}
                </Text>{' '}
                — <Text strong>{tb.tenThietBi}</Text>
              </div>
              <div style={{ fontSize: 12, color: '#64748b' }}>
                Model: {tb.model || '—'} | Vị trí: {tb.tenViTriLapDat || '—'}
              </div>
            </div>
            <Tag color={statusMeta.color} style={{ margin: 0, flexShrink: 0 }}>
              {statusMeta.text}
            </Tag>
          </div>
        ),
      };
    });
  }, [keyword, allEquipmentCatalog]);

  const handleOpenDetail = async (id: string) => {
    setDetailLoading(true);
    setDetailModalOpen(true);
    try {
      const res = await publicApi.getDetail(id);
      if (res.success && res.data) {
        setSelectedDetail(res.data);
      }
    } catch (err) {
      console.error('Lỗi tải chi tiết thiết bị:', err);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleOpenPdf = (item: PublicThietBiItemDto) => {
    setPdfTitle(`Hướng dẫn vận hành & An toàn — ${item.tenThietBi} (${item.thietBiId})`);
    setPdfUrl(publicApi.getTaiLieuUrl(item.thietBiId));
    setPdfFileName(`Manual_${item.thietBiId}.pdf`);
    setPdfModalOpen(true);
  };

  const handleResetFilters = () => {
    setKeyword('');
    setViTriId(undefined);
    setNhomId(undefined);
    setTrangThai(undefined);
    loadThietBi('', { viTriId: undefined, nhomId: undefined, trangThai: undefined });
  };

  const columns = [
    {
      title: 'Mã máy',
      dataIndex: 'thietBiId',
      key: 'thietBiId',
      width: 160,
      render: (id: string, record: PublicThietBiItemDto) => (
        <Space direction="vertical" size={0}>
          <Text strong style={{ color: '#008080' }}>
            {id}
          </Text>
          {record.thietBiChaId && (
            <Text type="secondary" style={{ fontSize: 11 }}>
              ↳ Thuộc: {record.thietBiChaId}
            </Text>
          )}
        </Space>
      ),
    },
    {
      title: 'Tên thiết bị',
      dataIndex: 'tenThietBi',
      key: 'tenThietBi',
      render: (name: string, record: PublicThietBiItemDto) => (
        <div>
          <Text strong>{name}</Text>
          <div style={{ fontSize: 12, color: '#64748b' }}>
            Model: {record.model || '—'} | NSX: {record.nhaSanXuat || '—'}
          </div>
        </div>
      ),
    },
    {
      title: 'Phân xưởng / Vị trí',
      dataIndex: 'tenViTriLapDat',
      key: 'tenViTriLapDat',
      width: 180,
      render: (loc: string) => loc || '—',
    },
    {
      title: 'Nhóm thiết bị',
      dataIndex: 'tenNhomThietBi',
      key: 'tenNhomThietBi',
      width: 160,
    },
    {
      title: 'Trạng thái vận hành',
      dataIndex: 'trangThaiVanHanh',
      key: 'trangThaiVanHanh',
      width: 160,
      render: (status: string) => {
        const meta = getStatusMeta(status);
        return <Tag color={meta.color}>{meta.text}</Tag>;
      },
    },
    {
      title: 'Tài liệu / Ảnh',
      key: 'media',
      width: 130,
      align: 'center' as const,
      render: (_: any, record: PublicThietBiItemDto) => (
        <Space size={6}>
          {record.coAnh ? (
            <Tooltip title="Xem ảnh máy">
              <AuthImage
                src={publicApi.getAnhUrl(record.thietBiId)}
                alt={record.tenThietBi}
                width={32}
                height={32}
                style={{ cursor: 'pointer', borderRadius: 4 }}
                preview={true}
              />
            </Tooltip>
          ) : (
            <Text type="secondary" style={{ fontSize: 11 }}>
              —
            </Text>
          )}

          {record.coTaiLieu && (
            <Tooltip title="Xem tài liệu PDF vận hành">
              <Button
                type="text"
                size="small"
                icon={<FilePdfOutlined style={{ color: '#ff4d4f', fontSize: 18 }} />}
                onClick={() => handleOpenPdf(record)}
              />
            </Tooltip>
          )}
        </Space>
      ),
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 110,
      align: 'center' as const,
      render: (_: any, record: PublicThietBiItemDto) => (
        <Button
          type="primary"
          ghost
          size="small"
          icon={<EyeOutlined />}
          onClick={() => handleOpenDetail(record.thietBiId)}
        >
          Chi tiết
        </Button>
      ),
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Khối Banner Giới thiệu */}
      <Card
        style={{
          background: 'linear-gradient(135deg, #0f294a 0%, #1a4270 100%)',
          color: '#fff',
          borderRadius: 12,
          border: 'none',
          boxShadow: '0 4px 14px rgba(15,41,74,0.15)',
        }}
        styles={{ body: { padding: '24px 32px' } }}
      >
        <Row gutter={[24, 16]} align="middle">
          <Col xs={24} md={16}>
            <Title level={2} style={{ color: '#fff', margin: 0, fontWeight: 700 }}>
              Hệ thống thiết bị nhà máy
            </Title>
            <Paragraph style={{ color: '#cbd5e1', fontSize: 14, margin: '8px 0 0 0' }}>
              Cung cấp thông tin trực tuyến tình trạng hoạt động của toàn bộ dây chuyền sản xuất, hồ sơ kỹ thuật, thông số an toàn và cẩm nang hướng dẫn vận hành thiết bị trong nhà máy.
            </Paragraph>
          </Col>
          <Col xs={24} md={8} style={{ textAlign: 'right' }}>
            <Space wrap>
              <Tag color="cyan" style={{ fontSize: 13, padding: '4px 10px', borderRadius: 6 }}>
                <ShopOutlined /> {overview?.soPhanXuong || 0} Phân xưởng
              </Tag>
              <Tag color="geekblue" style={{ fontSize: 13, padding: '4px 10px', borderRadius: 6 }}>
                <ApartmentOutlined /> {overview?.soNhomThietBi || 0} Nhóm thiết bị
              </Tag>
            </Space>
          </Col>
        </Row>
      </Card>

      {/* Khối KPI Tổng quan máy móc */}
      <Row gutter={[16, 16]}>
        <Col xs={12} sm={8} md={4}>
          <Card
            bordered={false}
            style={{
              borderRadius: 10,
              textAlign: 'center',
              boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
            }}
          >
            <Statistic
              title="Tổng thiết bị"
              value={overview?.tongSoThietBi || 0}
              valueStyle={{ color: '#0f294a', fontWeight: 700 }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={8} md={4}>
          <Card
            bordered={false}
            style={{
              borderRadius: 10,
              textAlign: 'center',
              boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
            }}
          >
            <Statistic
              title="Đang hoạt động"
              value={overview?.dangHoatDong || 0}
              valueStyle={{ color: '#52c41a', fontWeight: 700 }}
              prefix={<CheckCircleOutlined />}
            />
          </Card>
        </Col>
        <Col xs={12} sm={8} md={4}>
          <Card
            bordered={false}
            style={{
              borderRadius: 10,
              textAlign: 'center',
              boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
            }}
          >
            <Statistic
              title="Đang bảo trì"
              value={overview?.dangBaoTri || 0}
              valueStyle={{ color: '#fa8c16', fontWeight: 700 }}
              prefix={<SyncOutlined spin />}
            />
          </Card>
        </Col>
        <Col xs={12} sm={8} md={4}>
          <Card
            bordered={false}
            style={{
              borderRadius: 10,
              textAlign: 'center',
              boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
            }}
          >
            <Statistic
              title="Dừng do sự cố"
              value={overview?.dungDoSuCo || 0}
              valueStyle={{ color: '#f5222d', fontWeight: 700 }}
              prefix={<CloseCircleOutlined />}
            />
          </Card>
        </Col>
        <Col xs={12} sm={8} md={4}>
          <Card
            bordered={false}
            style={{
              borderRadius: 10,
              textAlign: 'center',
              boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
            }}
          >
            <Statistic
              title="Dự phòng"
              value={overview?.duPhong || 0}
              valueStyle={{ color: '#1890ff', fontWeight: 700 }}
              prefix={<PauseCircleOutlined />}
            />
          </Card>
        </Col>
        <Col xs={12} sm={8} md={4}>
          <Card
            bordered={false}
            style={{
              borderRadius: 10,
              textAlign: 'center',
              boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
            }}
          >
            <Statistic
              title="Ngừng sử dụng"
              value={overview?.ngungSuDung || 0}
              valueStyle={{ color: '#8c8c8c', fontWeight: 700 }}
              prefix={<StopOutlined />}
            />
          </Card>
        </Col>
      </Row>

      {/* Khối Bộ lọc và Tìm kiếm */}
      <Card
        title={
          <Space>
            <SearchOutlined />
            <span>Bộ lọc tra cứu máy</span>
          </Space>
        }
        style={{ borderRadius: 10 }}
        styles={{ body: { padding: '20px 24px' } }}
        extra={
          <Button icon={<ReloadOutlined />} size="small" onClick={handleResetFilters}>
            Làm mới
          </Button>
        }
      >
        <Row gutter={[12, 12]} align="middle">
          <Col xs={24} sm={24} md={8} lg={8}>
            <AutoComplete
              style={{ width: '100%', display: 'block' }}
              value={keyword}
              options={autoCompleteOptions}
              onChange={(val) => {
                setKeyword(val);
                if (!val) {
                  loadThietBi('');
                }
              }}
              onSelect={(val) => {
                setKeyword(val);
                loadThietBi(val);
              }}
              popupMatchSelectWidth={440}
            >
              <Input
                size="middle"
                placeholder="Gõ mã máy, tên máy, model để tìm nhanh..."
                onPressEnter={() => loadThietBi()}
                prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
                allowClear
              />
            </AutoComplete>
          </Col>
          <Col xs={24} sm={12} md={5} lg={5}>
            <Select
              size="middle"
              style={{ width: '100%' }}
              placeholder="-- Chọn Phân xưởng / Vị trí --"
              value={viTriId}
              onChange={(v) => setViTriId(v)}
              allowClear
              options={filters?.donVis.map((d) => ({
                label: `${d.tenDonVi} (${getLoaiDonViLabel(d.loaiDonVi)})`,
                value: d.donViId,
              }))}
            />
          </Col>
          <Col xs={24} sm={12} md={5} lg={5}>
            <Select
              size="middle"
              style={{ width: '100%' }}
              placeholder="-- Chọn Nhóm thiết bị --"
              value={nhomId}
              onChange={(v) => setNhomId(v)}
              allowClear
              options={filters?.nhomThietBis?.map((n) => ({
                label: `${n.tenNhom}${n.laCumChiTiet ? ' (Cụm bộ phận)' : ''}`,
                value: n.nhomThietBiId,
              }))}
            />
          </Col>
          <Col xs={24} sm={12} md={4} lg={4}>
            <Select
              size="middle"
              style={{ width: '100%' }}
              placeholder="-- Trạng thái --"
              value={trangThai}
              onChange={(v) => setTrangThai(v)}
              allowClear
              options={filters?.trangThais.map((s) => {
                const meta = getStatusMeta(s);
                return {
                  label: (
                    <Space size={6}>
                      <span
                        style={{
                          display: 'inline-block',
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          backgroundColor: meta.color,
                        }}
                      />
                      <span>{meta.text}</span>
                    </Space>
                  ),
                  value: s,
                };
              })}
            />
          </Col>
          <Col xs={24} sm={12} md={2} lg={2}>
            <Button
              size="middle"
              type="primary"
              icon={<SearchOutlined />}
              onClick={() => loadThietBi()}
              block
              style={{ backgroundColor: '#008080', borderColor: '#008080' }}
            >
              Lọc
            </Button>
          </Col>
        </Row>
      </Card>

      {/* Bảng dữ liệu thiết bị */}
      <Card style={{ borderRadius: 10 }} styles={{ body: { padding: '16px 24px' } }}>
        <Table
          rowKey="thietBiId"
          columns={columns}
          dataSource={items}
          loading={loading}
          pagination={{ pageSize: 12, showSizeChanger: true }}
          childrenColumnName="cumCon"
          defaultExpandAllRows={false}
          scroll={{ x: 960 }}
        />
      </Card>

      {/* Modal Chi tiết Thiết bị */}
      <Modal
        title={
          <Space>
            <InfoCircleOutlined style={{ color: '#008080', fontSize: 20 }} />
            <span>
              Hồ sơ Kỹ thuật Thiết bị — {selectedDetail?.thongTinChung.tenThietBi} (
              {selectedDetail?.thongTinChung.thietBiId})
            </span>
          </Space>
        }
        open={detailModalOpen}
        onCancel={() => setDetailModalOpen(false)}
        footer={[
          selectedDetail?.thongTinChung.coTaiLieu && (
            <Button
              key="pdf"
              type="primary"
              icon={<FilePdfOutlined />}
              onClick={() => {
                if (selectedDetail) handleOpenPdf(selectedDetail.thongTinChung);
              }}
            >
              Xem Tài liệu Hướng dẫn (PDF)
            </Button>
          ),
          <Button key="close" onClick={() => setDetailModalOpen(false)}>
            Đóng
          </Button>,
        ]}
        width={900}
        loading={detailLoading}
      >
        {selectedDetail && (
          <Tabs
            defaultActiveKey="1"
            items={[
              {
                key: '1',
                label: 'Thông tin chung & An toàn',
                children: (
                  <Space direction="vertical" style={{ width: '100%' }} size="middle">
                    <Row gutter={24}>
                      <Col xs={24} md={16}>
                        <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
                          <Descriptions.Item label="Mã thiết bị">
                            <Text strong style={{ color: '#008080' }}>
                              {selectedDetail.thongTinChung.thietBiId}
                            </Text>
                          </Descriptions.Item>
                          <Descriptions.Item label="Tên thiết bị">
                            {selectedDetail.thongTinChung.tenThietBi}
                          </Descriptions.Item>
                          <Descriptions.Item label="Thuộc thiết bị">
                            {selectedDetail.thongTinChung.tenThietBiCha
                              ? `${selectedDetail.thongTinChung.tenThietBiCha} (${selectedDetail.thongTinChung.thietBiChaId})`
                              : 'Thiết bị chính'}
                          </Descriptions.Item>
                          <Descriptions.Item label="Nhóm máy">
                            {selectedDetail.thongTinChung.tenNhomThietBi}
                          </Descriptions.Item>
                          <Descriptions.Item label="Vị trí lắp đặt">
                            {selectedDetail.thongTinChung.tenViTriLapDat}
                          </Descriptions.Item>
                          <Descriptions.Item label="Bộ phận quản lý">
                            {selectedDetail.thongTinChung.tenBoPhanQuanLy}
                          </Descriptions.Item>
                          <Descriptions.Item label="Model">
                            {selectedDetail.thongTinChung.model || '—'}
                          </Descriptions.Item>
                          <Descriptions.Item label="Số Serial">
                            {selectedDetail.thongTinChung.serial || '—'}
                          </Descriptions.Item>
                          <Descriptions.Item label="Nhà sản xuất">
                            {selectedDetail.thongTinChung.nhaSanXuat || '—'}
                          </Descriptions.Item>
                          <Descriptions.Item label="Đưa vào sử dụng">
                            {selectedDetail.thongTinChung.ngayDuaVaoSuDung || '—'}
                          </Descriptions.Item>
                          <Descriptions.Item label="Chu kỳ bảo dưỡng">
                            {selectedDetail.thongTinChung.chuKyBaoTriKhuyenNghiNgay} ngày
                          </Descriptions.Item>
                          <Descriptions.Item label="Trạng thái">
                            {(() => {
                              const meta = getStatusMeta(
                                selectedDetail.thongTinChung.trangThaiVanHanh
                              );
                              return <Tag color={meta.color}>{meta.text}</Tag>;
                            })()}
                          </Descriptions.Item>
                        </Descriptions>
                      </Col>

                      <Col xs={24} md={8} style={{ textAlign: 'center' }}>
                        <Text strong style={{ display: 'block', marginBottom: 8 }}>
                          Ảnh thiết bị
                        </Text>
                        <AuthImage
                          src={publicApi.getAnhUrl(selectedDetail.thongTinChung.thietBiId)}
                          alt={selectedDetail.thongTinChung.tenThietBi}
                          width="100%"
                          height={200}
                          style={{ maxHeight: 200, width: '100%', objectFit: 'cover' }}
                          preview={true}
                        />
                      </Col>
                    </Row>

                    {selectedDetail.congDungMoTa && (
                      <div>
                        <Text strong>Công dụng & Mô tả kỹ thuật:</Text>
                        <Paragraph style={{ marginTop: 4, color: '#334155' }}>
                          {selectedDetail.congDungMoTa}
                        </Paragraph>
                      </div>
                    )}

                    {selectedDetail.luuYAnToan && (
                      <Alert
                        message="Lưu ý an toàn lao động & vận hành:"
                        description={selectedDetail.luuYAnToan}
                        type="warning"
                        showIcon
                      />
                    )}
                  </Space>
                ),
              },
              {
                key: '2',
                label: `Thông số kỹ thuật (${selectedDetail.thongSoKyThuat.length})`,
                children: (
                  <Table
                    rowKey="thongSoId"
                    dataSource={selectedDetail.thongSoKyThuat}
                    pagination={false}
                    size="small"
                    columns={[
                      { title: 'Tên thông số', dataIndex: 'tenThongSo', key: 'tenThongSo' },
                      {
                        title: 'Giá trị tiêu chuẩn',
                        dataIndex: 'giaTri',
                        key: 'giaTri',
                        render: (val: string, r) => (
                          <Text strong>
                            {val} {r.donViDo ? `(${r.donViDo})` : ''}
                          </Text>
                        ),
                      },
                      { title: 'Đơn vị đo', dataIndex: 'donViDo', key: 'donViDo', width: 120 },
                      { title: 'Ghi chú / Mô tả', dataIndex: 'moTa', key: 'moTa' },
                    ]}
                  />
                ),
              },
              {
                key: '3',
                label: `Cụm bộ phận trực thuộc (${selectedDetail.thongTinChung.cumCon?.length || 0})`,
                children: (
                  <Table
                    rowKey="thietBiId"
                    dataSource={selectedDetail.thongTinChung.cumCon || []}
                    pagination={false}
                    size="small"
                    columns={[
                      { title: 'Mã cụm', dataIndex: 'thietBiId', key: 'thietBiId', width: 120 },
                      { title: 'Tên cụm bộ phận', dataIndex: 'tenThietBi', key: 'tenThietBi' },
                      { title: 'Nhóm thiết bị', dataIndex: 'tenNhomThietBi', key: 'tenNhomThietBi' },
                      {
                        title: 'Trạng thái',
                        dataIndex: 'trangThaiVanHanh',
                        key: 'trangThaiVanHanh',
                        render: (st: string) => {
                          const meta = getStatusMeta(st);
                          return <Tag color={meta.color}>{meta.text}</Tag>;
                        },
                      },
                    ]}
                  />
                ),
              },
            ]}
          />
        )}
      </Modal>

      {/* Modal PDF Viewer */}
      <PdfViewerModal
        open={pdfModalOpen}
        title={pdfTitle}
        pdfUrl={pdfUrl}
        fileName={pdfFileName}
        requireAuth={false}
        onClose={() => setPdfModalOpen(false)}
      />
    </div>
  );
};
