import React, { useEffect, useMemo, useState } from 'react';
import {
  Card,
  Tabs,
  Table,
  Button,
  Tag,
  Space,
  Select,
  DatePicker,
  Typography,
  Row,
  Col,
  Statistic,
  Switch,
  Progress,
  Alert,
  Tooltip,
  Empty,
  message,
} from 'antd';
import {
  BarChartOutlined,
  FileExcelOutlined,
  FilePdfOutlined,
  ReloadOutlined,
  ToolOutlined,
  ScheduleOutlined,
  AlertOutlined,
  TeamOutlined,
  InboxOutlined,
  SwapOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  WarningOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import dayjs, { Dayjs } from 'dayjs';
import { reportApi } from '../../api/reportApi';
import { catalogApi } from '../../api/catalogApi';
import {
  LoaiLenhMetaMap,
  NhomKetQuaPmMetaMap,
  StatusColorMap,
  TrangThaiLenhMetaMap,
  TrangThaiYeuCauMetaMap,
  getLoaiPhuTungMeta,
  getStatusMeta,
} from '../../types/common';
import { DonViDto, NhomThietBiDto, PhuTungDto } from '../../types/catalog';
import { ThietBiListDto } from '../../types/equipmentMaintenance';
import {
  Bc1TongHopDto,
  Bc3TienDoPmItemDto,
  Bc4SuCoMaLoiDto,
  Bc5BoPhanItemDto,
  Bc5KhoiLuongKtvDto,
  Bc5KtvItemDto,
  Bc7BienDongPhuTungDto,
  Bc7DoiChieuLenhDto,
  Bc7XuatTonDoiChieuDto,
  ExportFormatType,
  ReportCodeType,
  ReportFilterReq,
  TrangThaiCountDto,
} from '../../types/inventoryReport';

const { Title, Text, Paragraph } = Typography;
const { RangePicker } = DatePicker;

const REPORT_META_MAP: Record<
  ReportCodeType,
  { code: ReportCodeType; title: string; subtitle: string }
> = {
  BC1: {
    code: 'BC1',
    title: 'BC1: Nhật ký & Tổng hợp hoạt động bảo trì',
    subtitle:
      'Tổng hợp toàn diện theo kỳ gồm cơ cấu trạng thái máy, số yêu cầu báo hỏng, số lệnh theo loại/trạng thái, tỷ lệ PM đúng hạn vs trễ hạn, tổng giờ công KTV, tổng giờ dừng máy và tổng phụ tùng xuất dùng.',
  },
  BC2: {
    code: 'BC2',
    title: 'BC2: Danh sách & tình trạng thiết bị',
    subtitle:
      'Danh sách toàn bộ máy móc kèm tuổi thọ máy (tính tự động từ Ngày đưa vào sử dụng) và trạng thái vận hành, hỗ trợ lọc theo vị trí lắp đặt, bộ phận quản lý, nhóm thiết bị và trạng thái.',
  },
  BC3: {
    code: 'BC3',
    title: 'BC3: Tiến độ bảo trì định kỳ (PM)',
    subtitle:
      'Phân loại chi tiết các kỳ bảo dưỡng phòng ngừa theo 4 nhóm: Hoàn thành đúng hạn, Hoàn thành trễ hạn, Chưa thực hiện và Đang quá hạn (đối chiếu theo mốc dự kiến mới nhất của lệnh).',
  },
  BC4: {
    code: 'BC4',
    title: 'BC4: Phân tích tần suất sự cố theo mã lỗi',
    subtitle:
      'Thống kê số lần phát sinh và tổng giờ dừng máy theo từng mã lỗi chuẩn hóa kèm danh sách các nguyên nhân gốc rễ đã ghi nhận.',
  },
  BC5: {
    code: 'BC5',
    title: 'BC5: Khối lượng công việc & giờ công KTV',
    subtitle:
      'Tổng hợp số lượng lệnh bảo trì tham gia và tổng số giờ công thực tế theo từng Kỹ thuật viên và theo Bộ phận / Đơn vị.',
  },
  BC6: {
    code: 'BC6',
    title: 'BC6: Tồn kho & phụ tùng dưới mức tối thiểu',
    subtitle:
      'Thống kê Tồn vật lý hiện có, Số lượng đang dự trù, Tồn kho khả dụng (tính tự động) và lọc riêng nhóm phụ tùng chạm ngưỡng tồn tối thiểu.',
  },
  BC7: {
    code: 'BC7',
    title: 'BC7: Xuất nhập tồn & Đối chiếu dự trù – thực dùng',
    subtitle:
      'Tổng hợp biến động bổ sung – xuất dùng – tồn cuối kỳ và lập bảng đối chiếu giữa Số lượng dự trù và Số lượng thực dùng theo từng lệnh & KTV nhằm kiểm soát chống thất thoát vật tư.',
  },
};

export const ReportsView: React.FC = () => {
  const [activeReport, setActiveReport] = useState<ReportCodeType>('BC1');

  // Bộ lọc thời gian & đơn vị dùng chung cho các báo cáo
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs]>([
    dayjs().startOf('month'),
    dayjs().endOf('day'),
  ]);
  const [viTriLapDatId, setViTriLapDatId] = useState<string | undefined>(
    undefined
  );
  const [boPhanQuanLyId, setBoPhanQuanLyId] = useState<string | undefined>(
    undefined
  );
  const [nhomThietBiId, setNhomThietBiId] = useState<string | undefined>(
    undefined
  );
  const [trangThaiVanHanh, setTrangThaiVanHanh] = useState<string | undefined>(
    undefined
  );
  const [chiDuoiToiThieu, setChiDuoiToiThieu] = useState<boolean>(false);

  // Danh mục lọc đơn vị & nhóm máy
  const [donVis, setDonVis] = useState<DonViDto[]>([]);
  const [nhomThietBis, setNhomThietBis] = useState<NhomThietBiDto[]>([]);

  // Dữ liệu 7 báo cáo
  const [loading, setLoading] = useState<boolean>(false);
  const [exportingFormat, setExportingFormat] =
    useState<ExportFormatType | null>(null);

  const [bc1Data, setBc1Data] = useState<Bc1TongHopDto | null>(null);
  const [bc2Data, setBc2Data] = useState<ThietBiListDto[]>([]);
  const [bc3Data, setBc3Data] = useState<Bc3TienDoPmItemDto[]>([]);
  const [bc4Data, setBc4Data] = useState<Bc4SuCoMaLoiDto[]>([]);
  const [bc5Data, setBc5Data] = useState<Bc5KhoiLuongKtvDto | null>(null);
  const [bc6Data, setBc6Data] = useState<PhuTungDto[]>([]);
  const [bc7Data, setBc7Data] = useState<Bc7XuatTonDoiChieuDto | null>(null);

  const buildFilterPayload = (): ReportFilterReq => {
    const [start, end] = dateRange;
    return {
      tuNgay: start.format('YYYY-MM-DD'),
      denNgay: end.format('YYYY-MM-DD'),
      viTriLapDatId: viTriLapDatId || undefined,
      boPhanQuanLyId: boPhanQuanLyId || undefined,
      nhomThietBiId: nhomThietBiId || undefined,
      trangThaiVanHanh: trangThaiVanHanh || undefined,
      chiDuoiToiThieu: chiDuoiToiThieu || undefined,
    };
  };

  const loadLookups = async () => {
    try {
      const [dvRes, nhomRes] = await Promise.all([
        catalogApi.getDonVis(),
        catalogApi.getNhomThietBis(),
      ]);
      if (dvRes.success && dvRes.data) setDonVis(dvRes.data);
      if (nhomRes.success && nhomRes.data) setNhomThietBis(nhomRes.data);
    } catch {
      // ignore
    }
  };

  const loadActiveReportData = async (code: ReportCodeType = activeReport) => {
    setLoading(true);
    const filter = buildFilterPayload();
    try {
      switch (code) {
        case 'BC1': {
          const res = await reportApi.getBc1(filter);
          if (res.success && res.data) setBc1Data(res.data);
          else message.error(res.message || 'Không thể tải báo cáo BC1.');
          break;
        }
        case 'BC2': {
          const res = await reportApi.getBc2(filter);
          if (res.success && res.data) setBc2Data(res.data);
          else message.error(res.message || 'Không thể tải báo cáo BC2.');
          break;
        }
        case 'BC3': {
          const res = await reportApi.getBc3(filter);
          if (res.success && res.data) setBc3Data(res.data);
          else message.error(res.message || 'Không thể tải báo cáo BC3.');
          break;
        }
        case 'BC4': {
          const res = await reportApi.getBc4(filter);
          if (res.success && res.data) setBc4Data(res.data);
          else message.error(res.message || 'Không thể tải báo cáo BC4.');
          break;
        }
        case 'BC5': {
          const res = await reportApi.getBc5(filter);
          if (res.success && res.data) setBc5Data(res.data);
          else message.error(res.message || 'Không thể tải báo cáo BC5.');
          break;
        }
        case 'BC6': {
          const res = await reportApi.getBc6(filter);
          if (res.success && res.data) setBc6Data(res.data);
          else message.error(res.message || 'Không thể tải báo cáo BC6.');
          break;
        }
        case 'BC7': {
          const res = await reportApi.getBc7(filter);
          if (res.success && res.data) setBc7Data(res.data);
          else message.error(res.message || 'Không thể tải báo cáo BC7.');
          break;
        }
      }
    } catch (err: any) {
      message.error(
        err.response?.data?.message || `Lỗi khi tải dữ liệu báo cáo ${code}.`
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLookups();
  }, []);

  useEffect(() => {
    loadActiveReportData(activeReport);
  }, [
    activeReport,
    dateRange,
    viTriLapDatId,
    boPhanQuanLyId,
    nhomThietBiId,
    trangThaiVanHanh,
    chiDuoiToiThieu,
  ]);

  const handleExportFile = async (format: ExportFormatType) => {
    setExportingFormat(format);
    try {
      const filter = buildFilterPayload();
      const ok = await reportApi.exportReport(activeReport, format, filter);
      if (ok) {
        message.success(
          `Đã kết xuất báo cáo ${activeReport} ra tệp ${
            format === 'excel' ? 'Excel (.xlsx)' : 'PDF (.pdf)'
          }.`
        );
      } else {
        message.error(
          `Không thể kết xuất báo cáo ${activeReport}. Vui lòng kiểm tra bộ lọc thời gian.`
        );
      }
    } finally {
      setExportingFormat(null);
    }
  };

  const handleQuickRange = (preset: 'thisMonth' | 'thisQuarter' | 'thisYear') => {
    const now = dayjs();
    if (preset === 'thisMonth') {
      setDateRange([now.startOf('month'), now.endOf('day')]);
    } else if (preset === 'thisQuarter') {
      const qStartMonth = Math.floor(now.month() / 3) * 3;
      setDateRange([
        now.month(qStartMonth).startOf('month'),
        now.endOf('day'),
      ]);
    } else {
      setDateRange([now.startOf('year'), now.endOf('day')]);
    }
  };

  // Thống kê phụ trợ cho BC3
  const bc3Stats = useMemo(() => {
    return {
      total: bc3Data.length,
      onTime: bc3Data.filter((x) => x.nhomKetQua === 'HoanThanhDungHan').length,
      late: bc3Data.filter((x) => x.nhomKetQua === 'HoanThanhTreHan').length,
      pending: bc3Data.filter((x) => x.nhomKetQua === 'ChuaThucHien').length,
      overdue: bc3Data.filter((x) => x.nhomKetQua === 'DangQuaHan').length,
    };
  }, [bc3Data]);

  // Thống kê Pareto phụ trợ cho BC4
  const bc4TotalIncidents = useMemo(
    () => bc4Data.reduce((acc, x) => acc + x.soLanXayRa, 0),
    [bc4Data]
  );

  const currentMeta = REPORT_META_MAP[activeReport];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header Phân hệ 6.0 (6.2, 6.3, 6.4) */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <Title level={3} style={{ margin: 0, color: '#0f294a' }}>
            Báo cáo & Thống kê quản trị (BC1 – BC7)
          </Title>
          <Paragraph type="secondary" style={{ margin: '4px 0 0 0' }}>
            Tổng hợp dữ liệu trực tiếp theo kỳ thời gian / đơn vị và kết xuất trực tiếp ra định dạng Microsoft Excel (`.xlsx`) và PDF (`.pdf`) chuẩn hành chính Việt Nam.
          </Paragraph>
        </div>

        {/* Cụm nút 6.4 Kết xuất báo cáo (Excel, PDF) */}
        <Space wrap>
          <Button
            icon={<ReloadOutlined />}
            loading={loading}
            onClick={() => loadActiveReportData(activeReport)}
          >
            Tổng hợp lại
          </Button>
          <Button
            type="primary"
            icon={<FileExcelOutlined />}
            loading={exportingFormat === 'excel'}
            style={{ backgroundColor: '#1d6f42', borderColor: '#1d6f42' }}
            onClick={() => handleExportFile('excel')}
          >
            Kết xuất Excel (.xlsx)
          </Button>
          <Button
            type="primary"
            danger
            icon={<FilePdfOutlined />}
            loading={exportingFormat === 'pdf'}
            onClick={() => handleExportFile('pdf')}
          >
            Kết xuất PDF (.pdf)
          </Button>
        </Space>
      </div>

      {/* Thanh Bộ lọc thời gian / đơn vị dùng chung */}
      <Card
        size="small"
        style={{
          borderRadius: 10,
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <Space wrap>
            <Text strong>Kỳ báo cáo:</Text>
            <RangePicker
              allowClear={false}
              format="DD/MM/YYYY"
              value={dateRange}
              onChange={(vals) => {
                if (vals && vals[0] && vals[1]) {
                  setDateRange([vals[0], vals[1]]);
                }
              }}
            />
            <Button size="small" onClick={() => handleQuickRange('thisMonth')}>
              Tháng này
            </Button>
            <Button
              size="small"
              onClick={() => handleQuickRange('thisQuarter')}
            >
              Quý này
            </Button>
            <Button size="small" onClick={() => handleQuickRange('thisYear')}>
              Năm nay
            </Button>
          </Space>

          {/* Bộ lọc mở rộng theo từng loại báo cáo */}
          {activeReport === 'BC2' && (
            <Space wrap>
              <Select
                placeholder="Lọc Vị trí lắp đặt"
                allowClear
                style={{ width: 175 }}
                value={viTriLapDatId}
                onChange={(v) => setViTriLapDatId(v)}
                options={donVis.map((d) => ({
                  value: d.donViId,
                  label: `${d.tenDonVi}`,
                }))}
              />
              <Select
                placeholder="Lọc Bộ phận quản lý"
                allowClear
                style={{ width: 175 }}
                value={boPhanQuanLyId}
                onChange={(v) => setBoPhanQuanLyId(v)}
                options={donVis.map((d) => ({
                  value: d.donViId,
                  label: `${d.tenDonVi}`,
                }))}
              />
              <Select
                placeholder="Lọc Nhóm thiết bị"
                allowClear
                style={{ width: 175 }}
                value={nhomThietBiId}
                onChange={(v) => setNhomThietBiId(v)}
                options={nhomThietBis.map((n) => ({
                  value: n.nhomThietBiId,
                  label: n.tenNhom,
                }))}
              />
              <Select
                placeholder="Lọc Trạng thái máy"
                allowClear
                style={{ width: 160 }}
                value={trangThaiVanHanh}
                onChange={(v) => setTrangThaiVanHanh(v)}
                options={[
                  { value: 'DangHoatDong', label: 'Đang hoạt động' },
                  { value: 'DungDoSuCo', label: 'Dừng do sự cố' },
                  { value: 'DangBaoTri', label: 'Đang bảo trì' },
                  { value: 'DuPhong', label: 'Dự phòng' },
                  { value: 'NgungSuDung', label: 'Ngừng sử dụng' },
                ]}
              />
            </Space>
          )}

          {activeReport === 'BC6' && (
            <Space>
              <Switch
                checked={chiDuoiToiThieu}
                onChange={(checked) => setChiDuoiToiThieu(checked)}
              />
              <Text strong style={{ color: chiDuoiToiThieu ? '#cf1322' : undefined }}>
                Chỉ hiển thị phụ tùng dưới mức tồn tối thiểu
              </Text>
            </Space>
          )}
        </div>
      </Card>

      {/* Tabs 7 Báo cáo Quản trị (BC1 đến BC7) */}
      <Card style={{ borderRadius: 10 }} styles={{ body: { paddingTop: 12 } }}>
        <Tabs
          activeKey={activeReport}
          onChange={(k) => setActiveReport(k as ReportCodeType)}
          items={[
            {
              key: 'BC1',
              label: (
                <Space size={6}>
                  <BarChartOutlined />
                  <span>BC1: Nhật ký bảo trì</span>
                </Space>
              ),
            },
            {
              key: 'BC2',
              label: (
                <Space size={6}>
                  <ToolOutlined />
                  <span>BC2: Tình trạng thiết bị</span>
                </Space>
              ),
            },
            {
              key: 'BC3',
              label: (
                <Space size={6}>
                  <ScheduleOutlined />
                  <span>BC3: Tiến độ định kỳ</span>
                </Space>
              ),
            },
            {
              key: 'BC4',
              label: (
                <Space size={6}>
                  <AlertOutlined />
                  <span>BC4: Phân tích mã lỗi</span>
                </Space>
              ),
            },
            {
              key: 'BC5',
              label: (
                <Space size={6}>
                  <TeamOutlined />
                  <span>BC5: Giờ công KTV</span>
                </Space>
              ),
            },
            {
              key: 'BC6',
              label: (
                <Space size={6}>
                  <InboxOutlined />
                  <span>BC6: Tồn kho tối thiểu</span>
                </Space>
              ),
            },
            {
              key: 'BC7',
              label: (
                <Space size={6}>
                  <SwapOutlined />
                  <span>BC7: Xuất nhập tồn</span>
                </Space>
              ),
            },
          ]}
        />

        {/* Banner thông tin báo cáo đang chọn */}
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message={<Text strong>{currentMeta.title}</Text>}
          description={currentMeta.subtitle}
        />

        {/* ====================================================================
            NỘI DUNG BC1: BÁO CÁO TỔNG HỢP HOẠT ĐỘNG BẢO TRÌ (6.2.1)
            ==================================================================== */}
        {activeReport === 'BC1' && bc1Data && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Row gutter={[16, 16]}>
              <Col xs={12} sm={6}>
                <Card
                  size="small"
                  style={{ borderRadius: 8, background: '#f6ffed' }}
                >
                  <Statistic
                    title="Tỷ lệ hoàn thành PM đúng hạn"
                    value={bc1Data.tyLePmDungHanPhanTram}
                    precision={2}
                    suffix={`% (${bc1Data.soKeHoachPmDungHan}/${
                      bc1Data.soKeHoachPmDungHan + bc1Data.soKeHoachPmTreHan
                    })`}
                    valueStyle={{ color: '#389e0d', fontWeight: 700 }}
                    prefix={<CheckCircleOutlined />}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card
                  size="small"
                  style={{ borderRadius: 8, background: '#e6f7ff' }}
                >
                  <Statistic
                    title="Tổng giờ công kỹ thuật viên"
                    value={bc1Data.tongGioCongKtv}
                    precision={2}
                    suffix="giờ"
                    valueStyle={{ color: '#096dd9', fontWeight: 700 }}
                    prefix={<ClockCircleOutlined />}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card
                  size="small"
                  style={{ borderRadius: 8, background: '#fff1f0' }}
                >
                  <Statistic
                    title="Tổng giờ dừng máy sự cố"
                    value={bc1Data.tongGioDungMaySuCo}
                    precision={2}
                    suffix="giờ"
                    valueStyle={{ color: '#cf1322', fontWeight: 700 }}
                    prefix={<ThunderboltOutlined />}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card
                  size="small"
                  style={{ borderRadius: 8, background: '#f9f0ff' }}
                >
                  <Statistic
                    title="Tổng số lượng phụ tùng xuất dùng"
                    value={bc1Data.tongSoLuongPhuTungXuat}
                    precision={2}
                    suffix="đơn vị"
                    valueStyle={{ color: '#531dab', fontWeight: 700 }}
                    prefix={<InboxOutlined />}
                  />
                </Card>
              </Col>
            </Row>

            <Row gutter={[16, 16]}>
              <Col xs={24} md={12}>
                <Card
                  size="small"
                  title="1. Cơ cấu thiết bị theo trạng thái vận hành"
                >
                  <Table<TrangThaiCountDto>
                    size="small"
                    rowKey="trangThai"
                    pagination={false}
                    dataSource={bc1Data.thietBiTheoTrangThai}
                    columns={[
                      {
                        title: 'Trạng thái vận hành',
                        dataIndex: 'trangThai',
                        render: (st: string) => {
                          const meta = getStatusMeta(st);
                          return <Tag color={meta.tagColor}>{meta.text}</Tag>;
                        },
                      },
                      {
                        title: 'Số lượng thiết bị',
                        dataIndex: 'soLuong',
                        align: 'right',
                        render: (v: number) => <Text strong>{v}</Text>,
                      },
                    ]}
                  />
                </Card>
              </Col>

              <Col xs={24} md={12}>
                <Card
                  size="small"
                  title="2. Cơ cấu yêu cầu báo hỏng trong kỳ"
                >
                  <Table<TrangThaiCountDto>
                    size="small"
                    rowKey="trangThai"
                    pagination={false}
                    dataSource={bc1Data.yeuCauTheoTrangThai}
                    columns={[
                      {
                        title: 'Trạng thái yêu cầu',
                        dataIndex: 'trangThai',
                        render: (st: string) => {
                          const meta = TrangThaiYeuCauMetaMap[st] || {
                            text: st,
                            color: 'default',
                          };
                          return <Tag color={meta.color}>{meta.text}</Tag>;
                        },
                      },
                      {
                        title: 'Số phiếu yêu cầu',
                        dataIndex: 'soLuong',
                        align: 'right',
                        render: (v: number) => <Text strong>{v}</Text>,
                      },
                    ]}
                  />
                </Card>
              </Col>

              <Col xs={24} md={12}>
                <Card size="small" title="3. Số lệnh bảo trì theo phân loại">
                  <Table<TrangThaiCountDto>
                    size="small"
                    rowKey="trangThai"
                    pagination={false}
                    dataSource={bc1Data.lenhTheoLoai}
                    columns={[
                      {
                        title: 'Loại lệnh bảo trì',
                        dataIndex: 'trangThai',
                        render: (st: string) => {
                          const meta = LoaiLenhMetaMap[st] || {
                            text: st,
                            color: 'default',
                          };
                          return <Tag color={meta.color}>{meta.text}</Tag>;
                        },
                      },
                      {
                        title: 'Số lượng lệnh',
                        dataIndex: 'soLuong',
                        align: 'right',
                        render: (v: number) => <Text strong>{v}</Text>,
                      },
                    ]}
                  />
                </Card>
              </Col>

              <Col xs={24} md={12}>
                <Card size="small" title="4. Cơ cấu lệnh bảo trì theo trạng thái">
                  <Table<TrangThaiCountDto>
                    size="small"
                    rowKey="trangThai"
                    pagination={false}
                    dataSource={bc1Data.lenhTheoTrangThai}
                    columns={[
                      {
                        title: 'Trạng thái lệnh',
                        dataIndex: 'trangThai',
                        render: (st: string) => {
                          const meta = TrangThaiLenhMetaMap[st] || {
                            text: st,
                            color: 'default',
                          };
                          return <Tag color={meta.color}>{meta.text}</Tag>;
                        },
                      },
                      {
                        title: 'Số lượng lệnh',
                        dataIndex: 'soLuong',
                        align: 'right',
                        render: (v: number) => <Text strong>{v}</Text>,
                      },
                    ]}
                  />
                </Card>
              </Col>
            </Row>
          </div>
        )}

        {/* ====================================================================
            NỘI DUNG BC2: THỐNG KÊ DANH SÁCH & TÌNH TRẠNG THIẾT BỊ (6.2.2)
            ==================================================================== */}
        {activeReport === 'BC2' && (
          <Table<ThietBiListDto>
            rowKey="thietBiId"
            loading={loading}
            dataSource={bc2Data}
            pagination={{ pageSize: 10, showSizeChanger: true }}
            scroll={{ x: 1100 }}
            columns={[
              {
                title: 'Mã thiết bị',
                dataIndex: 'thietBiId',
                width: 130,
                render: (id: string) => (
                  <Text strong code style={{ color: '#008080' }}>
                    {id}
                  </Text>
                ),
              },
              {
                title: 'Tên thiết bị & Model',
                key: 'tenThietBi',
                render: (_: any, r: ThietBiListDto) => (
                  <div>
                    <Text strong>{r.tenThietBi}</Text>
                    <div style={{ fontSize: 12, color: '#64748b' }}>
                      Model: {r.model} • Serial: {r.serial} ({r.nhaSanXuat})
                    </div>
                  </div>
                ),
              },
              {
                title: 'Nhóm thiết bị',
                dataIndex: 'tenNhomThietBi',
                width: 170,
              },
              {
                title: 'Vị trí lắp đặt',
                dataIndex: 'tenViTriLapDat',
                width: 165,
              },
              {
                title: 'Bộ phận quản lý',
                dataIndex: 'tenBoPhanQuanLy',
                width: 165,
              },
              {
                title: 'Ngày đưa vào SD',
                dataIndex: 'ngayDuaVaoSuDung',
                width: 130,
                render: (d: string) => dayjs(d).format('DD/MM/YYYY'),
              },
              {
                title: 'Tuổi thọ máy',
                dataIndex: 'tuoiThoNgay',
                width: 150,
                align: 'right',
                render: (days: number) => (
                  <Tooltip title={`${(days / 365).toFixed(1)} năm vận hành`}>
                    <Tag color="geekblue" style={{ fontWeight: 600 }}>
                      {days.toLocaleString()} ngày
                    </Tag>
                  </Tooltip>
                ),
              },
              {
                title: 'Trạng thái vận hành',
                dataIndex: 'trangThaiVanHanh',
                width: 155,
                render: (st: string) => {
                  const meta = StatusColorMap[st] || getStatusMeta(st);
                  return <Tag color={meta.tagColor}>{meta.text}</Tag>;
                },
              },
            ]}
          />
        )}

        {/* ====================================================================
            NỘI DUNG BC3: TIẾN ĐỘ BẢO TRÌ PHÒNG NGỪA ĐÚNG HẠN, TRỄ HẠN (6.2.3)
            ==================================================================== */}
        {activeReport === 'BC3' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Row gutter={[16, 16]}>
              <Col xs={12} sm={6}>
                <Card size="small" style={{ borderRadius: 8, background: '#f6ffed' }}>
                  <Statistic
                    title="Hoàn thành đúng hạn"
                    value={bc3Stats.onTime}
                    valueStyle={{ color: '#389e0d', fontWeight: 700 }}
                    prefix={<CheckCircleOutlined />}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card size="small" style={{ borderRadius: 8, background: '#fff7e6' }}>
                  <Statistic
                    title="Hoàn thành trễ hạn"
                    value={bc3Stats.late}
                    valueStyle={{ color: '#d46b08', fontWeight: 700 }}
                    prefix={<ClockCircleOutlined />}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card size="small" style={{ borderRadius: 8, background: '#e6f7ff' }}>
                  <Statistic
                    title="Chưa thực hiện (Trong hạn)"
                    value={bc3Stats.pending}
                    valueStyle={{ color: '#096dd9', fontWeight: 700 }}
                    prefix={<ScheduleOutlined />}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card size="small" style={{ borderRadius: 8, background: '#fff1f0' }}>
                  <Statistic
                    title="Đang quá hạn"
                    value={bc3Stats.overdue}
                    valueStyle={{ color: '#cf1322', fontWeight: 700 }}
                    prefix={<WarningOutlined />}
                  />
                </Card>
              </Col>
            </Row>

            <Table<Bc3TienDoPmItemDto>
              rowKey={(r) =>
                `${r.keHoachId}_${r.lenhBaoTriId || 'OPEN'}_${r.nhomKetQua}_${r.ngayDenHanTiepTheo}`
              }
              loading={loading}
              dataSource={bc3Data}
              pagination={{ pageSize: 10, showSizeChanger: true }}
              scroll={{ x: 960 }}
              columns={[
                {
                  title: 'Mã kế hoạch',
                  dataIndex: 'keHoachId',
                  width: 135,
                  render: (id: string) => (
                    <Text strong code style={{ color: '#008080' }}>
                      {id}
                    </Text>
                  ),
                },
                {
                  title: 'Tên kế hoạch bảo dưỡng',
                  dataIndex: 'tenKeHoach',
                  render: (t: string) => <Text strong>{t}</Text>,
                },
                {
                  title: 'Thiết bị áp dụng',
                  key: 'thietBi',
                  width: 220,
                  render: (_: any, r: Bc3TienDoPmItemDto) => (
                    <span>
                      {r.tenThietBi} <Text type="secondary">({r.thietBiId})</Text>
                    </span>
                  ),
                },
                {
                  title: 'Mốc hạn bảo trì',
                  dataIndex: 'ngayDenHanTiepTheo',
                  width: 135,
                  render: (d: string) => dayjs(d).format('DD/MM/YYYY'),
                },
                {
                  title: 'Lệnh bảo trì',
                  dataIndex: 'lenhBaoTriId',
                  width: 145,
                  render: (id?: string | null) =>
                    id ? (
                      <Tag color="geekblue">{id}</Tag>
                    ) : (
                      <Text type="secondary">Chưa sinh lệnh</Text>
                    ),
                },
                {
                  title: 'Thời điểm hoàn thành',
                  dataIndex: 'thoiDiemHoanThanh',
                  width: 165,
                  render: (dt?: string | null) =>
                    dt ? dayjs(dt).format('DD/MM/YYYY HH:mm') : '—',
                },
                {
                  title: 'Phân nhóm kết quả PM',
                  dataIndex: 'nhomKetQua',
                  width: 185,
                  render: (nhom: string) => {
                    const meta = NhomKetQuaPmMetaMap[nhom] || {
                      text: nhom,
                      color: 'default',
                    };
                    return (
                      <Tag color={meta.color} style={{ fontWeight: 600 }}>
                        {meta.text}
                      </Tag>
                    );
                  },
                },
              ]}
            />
          </div>
        )}

        {/* ====================================================================
            NỘI DUNG BC4: TẦN SUẤT SỰ CỐ THEO MÃ LỖI VÀ NGUYÊN NHÂN GỐC (6.2.4)
            ==================================================================== */}
        {activeReport === 'BC4' && (
          <Table<Bc4SuCoMaLoiDto>
            rowKey="maLoiId"
            loading={loading}
            dataSource={bc4Data}
            pagination={false}
            scroll={{ x: 960 }}
            locale={{
              emptyText: (
                <Empty description="Không phát sinh báo cáo sự cố nào trong kỳ đã chọn" />
              ),
            }}
            columns={[
              {
                title: 'Hạng Pareto',
                key: 'rank',
                width: 105,
                align: 'center',
                render: (_: any, __: any, index: number) => (
                  <Tag
                    color={index === 0 ? 'error' : index === 1 ? 'volcano' : 'geekblue'}
                    style={{ fontWeight: 700 }}
                  >
                    #{index + 1}
                  </Tag>
                ),
              },
              {
                title: 'Mã lỗi chuẩn',
                dataIndex: 'maLoiId',
                width: 150,
                render: (id: string) => (
                  <Text strong code style={{ color: '#cf1322' }}>
                    {id}
                  </Text>
                ),
              },
              {
                title: 'Tên loại sự cố',
                dataIndex: 'tenLoaiSuCo',
                width: 220,
                render: (name: string) => <Text strong>{name}</Text>,
              },
              {
                title: 'Số lần phát sinh & Tỷ trọng',
                key: 'soLan',
                width: 220,
                render: (_: any, r: Bc4SuCoMaLoiDto) => {
                  const pct =
                    bc4TotalIncidents > 0
                      ? Math.round((r.soLanXayRa * 100) / bc4TotalIncidents)
                      : 0;
                  return (
                    <div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                        }}
                      >
                        <Text strong>{r.soLanXayRa} lần</Text>
                        <Text type="secondary">{pct}%</Text>
                      </div>
                      <Progress
                        percent={pct}
                        size="small"
                        showInfo={false}
                        strokeColor="#cf1322"
                      />
                    </div>
                  );
                },
              },
              {
                title: 'Tổng giờ dừng máy',
                dataIndex: 'tongGioDungMay',
                width: 175,
                align: 'right',
                render: (hrs: number) => (
                  <Tag color="volcano" style={{ fontSize: 13, fontWeight: 600 }}>
                    {hrs.toFixed(2)} giờ
                  </Tag>
                ),
              },
              {
                title: 'Danh sách Nguyên nhân gốc rễ đã ghi nhận',
                dataIndex: 'danhSachNguyenNhanGoc',
                render: (reasons: string[]) => (
                  <Space direction="vertical" size={2}>
                    {reasons.map((rs, i) => (
                      <div key={i}>• {rs}</div>
                    ))}
                  </Space>
                ),
              },
            ]}
          />
        )}

        {/* ====================================================================
            NỘI DUNG BC5: KHỐI LƯỢNG CÔNG VIỆC VÀ GIỜ CÔNG KỸ THUẬT VIÊN (6.3.1)
            ==================================================================== */}
        {activeReport === 'BC5' && bc5Data && (
          <Row gutter={[16, 16]}>
            <Col xs={24} lg={15}>
              <Card
                size="small"
                title={`1. Thống kê theo từng Kỹ thuật viên (${bc5Data.theoKyThuatVien.length} KTV)`}
              >
                <Table<Bc5KtvItemDto>
                  size="small"
                  rowKey="nhanVienId"
                  loading={loading}
                  pagination={{ pageSize: 8 }}
                  dataSource={bc5Data.theoKyThuatVien}
                  columns={[
                    {
                      title: 'Mã NV',
                      dataIndex: 'nhanVienId',
                      width: 100,
                      render: (id: string) => <Text code>{id}</Text>,
                    },
                    {
                      title: 'Họ tên Kỹ thuật viên',
                      dataIndex: 'hoTen',
                      render: (name: string) => <Text strong>{name}</Text>,
                    },
                    {
                      title: 'Bộ phận / Đơn vị',
                      dataIndex: 'tenDonVi',
                    },
                    {
                      title: 'Số lệnh tham gia',
                      dataIndex: 'soLenhThamGia',
                      width: 135,
                      align: 'right',
                      render: (v: number) => <Tag color="geekblue">{v} lệnh</Tag>,
                    },
                    {
                      title: 'Tổng giờ công thực tế',
                      dataIndex: 'tongGioCong',
                      width: 165,
                      align: 'right',
                      render: (v: number) => (
                        <Text strong style={{ color: '#008080', fontSize: 14 }}>
                          {Number(v).toFixed(2)} giờ
                        </Text>
                      ),
                    },
                  ]}
                />
              </Card>
            </Col>

            <Col xs={24} lg={9}>
              <Card
                size="small"
                title={`2. Tổng hợp theo Bộ phận (${bc5Data.theoBoPhan.length} đơn vị)`}
              >
                <Table<Bc5BoPhanItemDto>
                  size="small"
                  rowKey="donViId"
                  loading={loading}
                  pagination={false}
                  dataSource={bc5Data.theoBoPhan}
                  columns={[
                    {
                      title: 'Mã ĐV',
                      dataIndex: 'donViId',
                      width: 100,
                      render: (id: string) => <Text code>{id}</Text>,
                    },
                    {
                      title: 'Tên bộ phận',
                      dataIndex: 'tenDonVi',
                      render: (name: string) => <Text strong>{name}</Text>,
                    },
                    {
                      title: 'Số lượt',
                      dataIndex: 'soLuotThamGia',
                      width: 85,
                      align: 'right',
                    },
                    {
                      title: 'Tổng giờ công',
                      dataIndex: 'tongGioCong',
                      width: 125,
                      align: 'right',
                      render: (v: number) => (
                        <Tag color="cyan" style={{ fontWeight: 600 }}>
                          {Number(v).toFixed(2)} giờ
                        </Tag>
                      ),
                    },
                  ]}
                />
              </Card>
            </Col>
          </Row>
        )}

        {/* ====================================================================
            NỘI DUNG BC6: TỒN KHO VÀ PHỤ TÙNG DƯỚI MỨC TỐI THIỂU (6.3.2)
            ==================================================================== */}
        {activeReport === 'BC6' && (
          <Table<PhuTungDto>
            rowKey="phuTungId"
            loading={loading}
            dataSource={bc6Data}
            pagination={{ pageSize: 10, showSizeChanger: true }}
            scroll={{ x: 1050 }}
            columns={[
              {
                title: 'Mã phụ tùng',
                dataIndex: 'phuTungId',
                width: 130,
                render: (id: string) => (
                  <Text strong code style={{ color: '#008080' }}>
                    {id}
                  </Text>
                ),
              },
              {
                title: 'Tên phụ tùng & Quy cách',
                key: 'tenPhuTung',
                render: (_: any, p: PhuTungDto) => (
                  <div>
                    <Text strong>{p.tenPhuTung}</Text>
                    <div style={{ fontSize: 12, color: '#64748b' }}>
                      Quy cách: {p.quyCach}
                    </div>
                  </div>
                ),
              },
              {
                title: 'Nhóm vật tư',
                dataIndex: 'loaiPhuTung',
                width: 155,
                render: (loai: string) => {
                  const meta = getLoaiPhuTungMeta(loai);
                  return <Tag color={meta.color}>{meta.text}</Tag>;
                },
              },
              {
                title: 'ĐVT',
                dataIndex: 'donViTinh',
                width: 80,
                align: 'center',
              },
              {
                title: 'Tồn hiện có',
                dataIndex: 'soLuongTonHienCo',
                width: 125,
                align: 'right',
                render: (v: number, p: PhuTungDto) => (
                  <Text
                    strong
                    style={{
                      color: p.isDuoiMucToiThieu ? '#cf1322' : '#0f172a',
                    }}
                  >
                    {v}
                  </Text>
                ),
              },
              {
                title: 'Đang dự trù',
                dataIndex: 'soLuongDangDuTru',
                width: 125,
                align: 'right',
              },
              {
                title: 'Tồn khả dụng',
                dataIndex: 'tonKhoKhaDung',
                width: 145,
                align: 'right',
                render: (v: number) => (
                  <Tag color={v <= 0 ? 'error' : 'processing'} style={{ fontWeight: 600 }}>
                    {v}
                  </Tag>
                ),
              },
              {
                title: 'Mức tối thiểu',
                dataIndex: 'mucTonToiThieu',
                width: 125,
                align: 'right',
                render: (v: number) => <Text strong>{v}</Text>,
              },
              {
                title: 'Cảnh báo',
                key: 'canhBao',
                width: 170,
                align: 'center',
                render: (_: any, p: PhuTungDto) =>
                  p.isDuoiMucToiThieu ? (
                    <Tag icon={<WarningOutlined />} color="error" style={{ fontWeight: 600 }}>
                      Dưới mức tối thiểu
                    </Tag>
                  ) : (
                    <Tag icon={<CheckCircleOutlined />} color="success">
                      Đủ định mức
                    </Tag>
                  ),
              },
            ]}
          />
        )}

        {/* ====================================================================
            NỘI DUNG BC7: ĐỐI CHIẾU DỰ TRÙ – THỰC DÙNG PHỤ TÙNG (6.3.3)
            ==================================================================== */}
        {activeReport === 'BC7' && bc7Data && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <Card
              size="small"
              title={`1. Bảng đối chiếu chi tiết Dự trù – Thực dùng theo từng Lệnh & Kỹ thuật viên (${bc7Data.doiChieuDuTruThucDung.length} dòng xuất)`}
            >
              <Table<Bc7DoiChieuLenhDto>
                size="small"
                rowKey={(r) => `${r.phieuXuatId}_${r.phuTungId}`}
                loading={loading}
                pagination={{ pageSize: 8 }}
                dataSource={bc7Data.doiChieuDuTruThucDung}
                scroll={{ x: 1000 }}
                columns={[
                  {
                    title: 'Số phiếu xuất',
                    dataIndex: 'phieuXuatId',
                    width: 135,
                    render: (id: string) => (
                      <Text strong code style={{ color: '#008080' }}>
                        {id}
                      </Text>
                    ),
                  },
                  {
                    title: 'Lệnh bảo trì',
                    dataIndex: 'lenhBaoTriId',
                    width: 135,
                    render: (id: string) => <Tag color="geekblue">{id}</Tag>,
                  },
                  {
                    title: 'Phụ tùng xuất dùng',
                    key: 'phuTung',
                    render: (_: any, r: Bc7DoiChieuLenhDto) => (
                      <span>
                        <Text strong>{r.tenPhuTung}</Text>{' '}
                        <Text type="secondary">({r.phuTungId})</Text>
                      </span>
                    ),
                  },
                  {
                    title: 'KTV khai báo thực dùng',
                    dataIndex: 'tenNguoiKhaiBao',
                    width: 175,
                    render: (name?: string | null) => name || '—',
                  },
                  {
                    title: 'SL Dự trù',
                    dataIndex: 'soLuongDuTru',
                    width: 105,
                    align: 'right',
                    render: (v: number) => <Text strong>{v}</Text>,
                  },
                  {
                    title: 'SL Thực dùng',
                    dataIndex: 'soLuongThucDung',
                    width: 115,
                    align: 'right',
                    render: (v: number) => (
                      <Text strong style={{ color: '#008080' }}>
                        {v}
                      </Text>
                    ),
                  },
                  {
                    title: 'Chênh lệch',
                    dataIndex: 'chenhLech',
                    width: 155,
                    align: 'right',
                    render: (diff: number) => (
                      <Tag
                        color={
                          diff > 0 ? 'volcano' : diff < 0 ? 'cyan' : 'green'
                        }
                        style={{ fontWeight: 600, margin: 0 }}
                      >
                        {diff > 0
                          ? `+${diff} (Vượt dự trù)`
                          : diff < 0
                          ? `${diff} (Dùng ít hơn)`
                          : '0 (Khớp dự trù)'}
                      </Tag>
                    ),
                  },
                  {
                    title: 'Giải trình sai lệch',
                    dataIndex: 'ghiChuGiaiTrinh',
                    render: (g?: string | null) => g || '—',
                  },
                ]}
              />
            </Card>

            <Card
              size="small"
              title={`2. Tổng hợp biến động Bổ sung – Xuất dùng – Tồn cuối kỳ theo Phụ tùng (${bc7Data.bienDongTheoPhuTung.length} mã)`}
            >
              <Table<Bc7BienDongPhuTungDto>
                size="small"
                rowKey="phuTungId"
                loading={loading}
                pagination={{ pageSize: 8 }}
                dataSource={bc7Data.bienDongTheoPhuTung}
                columns={[
                  {
                    title: 'Mã PT',
                    dataIndex: 'phuTungId',
                    width: 130,
                    render: (id: string) => <Text code>{id}</Text>,
                  },
                  {
                    title: 'Tên phụ tùng',
                    dataIndex: 'tenPhuTung',
                    render: (name: string) => <Text strong>{name}</Text>,
                  },
                  {
                    title: 'ĐVT',
                    dataIndex: 'donViTinh',
                    width: 90,
                    align: 'center',
                  },
                  {
                    title: 'Tổng bổ sung / kiểm kê trong kỳ',
                    dataIndex: 'tongBoSung',
                    width: 210,
                    align: 'right',
                    render: (v: number) => (
                      <Text
                        strong
                        style={{ color: v > 0 ? '#389e0d' : '#64748b' }}
                      >
                        {v > 0 ? `+${v}` : v}
                      </Text>
                    ),
                  },
                  {
                    title: 'Tổng xuất dùng trong kỳ',
                    dataIndex: 'tongXuatDung',
                    width: 185,
                    align: 'right',
                    render: (v: number) => (
                      <Text
                        strong
                        style={{ color: v > 0 ? '#cf1322' : '#64748b' }}
                      >
                        {v}
                      </Text>
                    ),
                  },
                  {
                    title: 'Tồn cuối kỳ hiện có',
                    dataIndex: 'tonCuoiKyHienCo',
                    width: 165,
                    align: 'right',
                    render: (v: number) => (
                      <Tag color="geekblue" style={{ fontWeight: 600 }}>
                        {v}
                      </Tag>
                    ),
                  },
                ]}
              />
            </Card>
          </div>
        )}
      </Card>
    </div>
  );
};
