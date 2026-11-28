using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using CMMS.Backend.Entities;
using CMMS.Backend.Helpers;
using CMMS.Backend.Security;
using CMMS.Backend.Services.Implementations;
using CMMS.Backend.Tests.Fixtures;
using CMMS.Shared.Enums;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Options;
using Xunit;

namespace CMMS.Backend.Tests;

public sealed class CmmsWebPortalFactory : WebApplicationFactory<Program>
{
    private readonly SqliteConnection _connection;

    public CmmsWebPortalFactory()
    {
        _connection = new SqliteConnection("DataSource=:memory:");
        _connection.Open();
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Development");
        builder.UseSetting("JwtSettings:SecretKey", "CMMS_Web_Integration_Test_Secret_Key_Must_Be_Long_Enough_2026!");
        builder.UseSetting("JwtSettings:Issuer", "CMMS.Backend");
        builder.UseSetting("JwtSettings:Audience", "CMMS.Web");
        builder.UseSetting("JwtSettings:ExpireMinutes", "60");
        builder.UseSetting("NetworkSettings:EnforceHttpsRedirection", "false");

        builder.ConfigureServices(services =>
        {
            services.RemoveAll<IDbContextOptionsConfiguration<CmmsDbContext>>();
            services.RemoveAll<DbContextOptions<CmmsDbContext>>();
            services.RemoveAll<CmmsDbContext>();

            services.AddDbContext<CmmsDbContext>(opt => opt.UseSqlite(_connection));

            using var sp = services.BuildServiceProvider();
            using var scope = sp.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<CmmsDbContext>();
            db.Database.EnsureCreated();
            TestDbContextHandle.Seed(db);

            // Ensure real BCrypt hashes for password "123456" across all 5 demo accounts
            var hash = BCrypt.Net.BCrypt.HashPassword("123456");
            foreach (var acc in db.TAI_KHOAN)
            {
                acc.MatKhauHash = hash;
                acc.TrangThaiTaiKhoan = CmmsConstants.TrangThaiTaiKhoan.DangHoatDong;
                acc.ThoiDiemMoKhoaTam = null;
                acc.SoLanDangNhapSai = 0;
            }
            db.SaveChanges();
        });
    }

    public void WithDb(Action<CmmsDbContext> action)
    {
        using var scope = Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<CmmsDbContext>();
        action(db);
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (disposing)
        {
            _connection.Dispose();
        }
    }
}

public class WebPortalAndAuditTests
{
    private static async Task<string> LoginAndGetTokenAsync(
        HttpClient client,
        string username,
        string password = "123456",
        string? forwardedIp = null)
    {
        using var req = new HttpRequestMessage(HttpMethod.Post, "/api/auth/login")
        {
            Content = JsonContent.Create(new { tenDangNhap = username, matKhau = password })
        };
        if (!string.IsNullOrWhiteSpace(forwardedIp))
            req.Headers.Add("X-Forwarded-For", forwardedIp);

        using var res = await client.SendAsync(req);
        res.EnsureSuccessStatusCode();
        using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync());
        return doc.RootElement.GetProperty("data").GetProperty("token").GetString()!;
    }

    [Fact]
    public async Task PublicPortal_And_StaticGuard_ExposeOnlyPublicEquipmentZone_WhileBlockingInternalFiles()
    {
        using var factory = new CmmsWebPortalFactory();
        using var client = factory.CreateClient();

        // 1. Root SPA page renders without authentication
        var rootRes = await client.GetAsync("/");
        Assert.Equal(HttpStatusCode.OK, rootRes.StatusCode);
        var html = await rootRes.Content.ReadAsStringAsync();
        Assert.Contains("<html lang=\"vi\"", html);
        Assert.Contains("CMMS", html);

        // 2. Public equipment image resolves cleanly
        var imgRes = await client.GetAsync("/anh-may/tb-cnc-01.jpg");
        Assert.Equal(HttpStatusCode.OK, imgRes.StatusCode);
        var imgBytes = await imgRes.Content.ReadAsByteArrayAsync();
        Assert.True(imgBytes.Length > 2 && imgBytes[0] == 0xFF && imgBytes[1] == 0xD8);

        // 3. Internal form templates and incident images MUST require authentication (401 JSON)
        var bmRes = await client.GetAsync("/bieu-mau/BM-01_So_Ly_Lich_Thiet_Bi.docx");
        Assert.Equal(HttpStatusCode.Unauthorized, bmRes.StatusCode);
        using (var doc = JsonDocument.Parse(await bmRes.Content.ReadAsStringAsync()))
            Assert.False(doc.RootElement.GetProperty("success").GetBoolean());

        var incRes = await client.GetAsync("/anh-su-co/YC-2026-CM001.jpg");
        Assert.Equal(HttpStatusCode.Unauthorized, incRes.StatusCode);

        // 4. Anonymous /api/public/* endpoints return public catalog + specs without leaking internal data
        var overviewRes = await client.GetAsync("/api/public/overview");
        Assert.Equal(HttpStatusCode.OK, overviewRes.StatusCode);
        using (var doc = JsonDocument.Parse(await overviewRes.Content.ReadAsStringAsync()))
        {
            Assert.True(doc.RootElement.GetProperty("success").GetBoolean());
            Assert.True(doc.RootElement.GetProperty("data").GetProperty("tongSoThietBi").GetInt32() >= 1);
        }

        var filtersRes = await client.GetAsync("/api/public/filters");
        Assert.Equal(HttpStatusCode.OK, filtersRes.StatusCode);

        var listRes = await client.GetAsync("/api/public/thietbi?keyword=TB-CNC-01");
        Assert.Equal(HttpStatusCode.OK, listRes.StatusCode);
        var listJson = await listRes.Content.ReadAsStringAsync();
        Assert.Contains("TB-CNC-01", listJson);

        var detailRes = await client.GetAsync("/api/public/thietbi/TB-CNC-01");
        Assert.Equal(HttpStatusCode.OK, detailRes.StatusCode);
        var detailJson = await detailRes.Content.ReadAsStringAsync();
        Assert.DoesNotContain("lichSuBaoTri", detailJson, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("dinhMucLinhKien", detailJson, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("matKhauHash", detailJson, StringComparison.OrdinalIgnoreCase);

        var pubImgRes = await client.GetAsync("/api/public/thietbi/TB-CNC-01/anh");
        Assert.Equal(HttpStatusCode.OK, pubImgRes.StatusCode);
    }

    [Fact]
    public async Task PublicImageEndpoint_BlocksCrossDirectoryPathLeak()
    {
        using var factory = new CmmsWebPortalFactory();
        factory.WithDb(db =>
        {
            var tb = db.THIET_BI.Single(x => x.ThietBiId == "TB-CNC-01");
            tb.DuongDanAnh = "/bieu-mau/BM-01_So_Ly_Lich_Thiet_Bi.docx";
            db.SaveChanges();
        });

        using var client = factory.CreateClient();
        var res = await client.GetAsync("/api/public/thietbi/TB-CNC-01/anh");
        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
    }

    [Fact]
    public async Task DualNetwork_AuditMiddleware_ClassifiesLanVsInternet_RedactsPasswords_And_GrantsManagerAuditRead()
    {
        using var factory = new CmmsWebPortalFactory();
        using var client = factory.CreateClient();

        // 1. Login via LAN IP
        var adminToken = await LoginAndGetTokenAsync(client, "admin.hung", "123456", "192.168.1.50");

        // 2. Call profile update over simulated Internet IP (no explicit audit inside AuthController profile action -> handled by AutoAuditMiddleware)
        using (var profileReq = new HttpRequestMessage(HttpMethod.Put, "/api/auth/profile")
        {
            Content = JsonContent.Create(new
            {
                hoTen = "Đinh Xuân Hùng Web",
                soDienThoai = "0900000099",
                email = "hung.web@cmms.vn"
            })
        })
        {
            profileReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
            profileReq.Headers.Add("X-Forwarded-For", "203.113.152.88");

            using var profileRes = await client.SendAsync(profileReq);
            Assert.Equal(HttpStatusCode.OK, profileRes.StatusCode);
            Assert.True(profileRes.Headers.TryGetValues("X-CMMS-Network-Source", out var netHdr));
            Assert.Equal("Internet", netHdr.Single());
        }

        // 3. Call password change with secret string -> ensure password text never appears in audit log
        const string newSecret = "UltraSecret_CMMS_987!";
        using (var pwReq = new HttpRequestMessage(HttpMethod.Post, "/api/auth/change-password")
        {
            Content = JsonContent.Create(new { matKhauCu = "123456", matKhauMoi = newSecret })
        })
        {
            pwReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
            pwReq.Headers.Add("X-Forwarded-For", "203.113.152.88");
            using var pwRes = await client.SendAsync(pwReq);
            Assert.Equal(HttpStatusCode.OK, pwRes.StatusCode);
        }

        // Verify in DB directly that Internet IP & source were logged and secret password is redacted/omitted
        factory.WithDb(db =>
        {
            var internetLogs = db.NHAT_KY_HE_THONG
                .Where(x => x.NguonTruyCap == CmmsConstants.NguonTruyCap.Internet && x.DiaChiIP == "203.113.152.88")
                .ToList();
            Assert.NotEmpty(internetLogs);
            Assert.Contains(internetLogs, x => x.LoaiThaoTac == CmmsConstants.LoaiThaoTacLog.CapNhatHoSoCaNhan);
            Assert.All(internetLogs, x =>
            {
                Assert.DoesNotContain(newSecret, x.MoTaChiTiet, StringComparison.Ordinal);
                Assert.DoesNotContain("123456", x.MoTaChiTiet, StringComparison.Ordinal);
            });
        });

        // 4. Factory Manager (REPORT_VIEW_ALL / KPI_MONITOR) can read & filter Internet audit logs and summary
        var managerToken = await LoginAndGetTokenAsync(client, "manager.an", "123456", "10.0.0.15");
        using (var auditReq = new HttpRequestMessage(HttpMethod.Get, "/api/nhatky?nguonTruyCap=Internet"))
        {
            auditReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", managerToken);
            using var auditRes = await client.SendAsync(auditReq);
            Assert.Equal(HttpStatusCode.OK, auditRes.StatusCode);
            var body = await auditRes.Content.ReadAsStringAsync();
            Assert.Contains("203.113.152.88", body);
        }

        using (var sumReq = new HttpRequestMessage(HttpMethod.Get, "/api/nhatky/summary"))
        {
            sumReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", managerToken);
            using var sumRes = await client.SendAsync(sumReq);
            Assert.Equal(HttpStatusCode.OK, sumRes.StatusCode);
            using var sumDoc = JsonDocument.Parse(await sumRes.Content.ReadAsStringAsync());
            Assert.True(sumDoc.RootElement.GetProperty("data").GetProperty("soTruyCapInternet").GetInt32() >= 1);
        }

        // 5. Operator (op.cuong) MUST get 403 Forbidden on audit trail endpoints
        var opToken = await LoginAndGetTokenAsync(client, "op.cuong", "123456", "192.168.1.99");
        using (var opAuditReq = new HttpRequestMessage(HttpMethod.Get, "/api/nhatky/summary"))
        {
            opAuditReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", opToken);
            using var opRes = await client.SendAsync(opAuditReq);
            Assert.Equal(HttpStatusCode.Forbidden, opRes.StatusCode);
        }
    }

    [Theory]
    [InlineData("192.168.1.25", "192.168.1.25", "LAN")]
    [InlineData("10.24.0.8", "10.24.0.8", "LAN")]
    [InlineData("172.16.4.12", "172.16.4.12", "LAN")]
    [InlineData("::ffff:192.168.50.7", "192.168.50.7", "LAN")]
    [InlineData("127.0.0.1", "127.0.0.1", "LAN")]
    [InlineData("203.113.152.44", "203.113.152.44", "Internet")]
    public void ClientNetworkHelper_ClassifiesIpRangesAccurately(string rawForwarded, string expectedIp, string expectedSource)
    {
        var ctx = new DefaultHttpContext();
        ctx.Request.Headers["X-Forwarded-For"] = rawForwarded;

        var (ip, source) = ClientNetworkHelper.Resolve(ctx);

        Assert.Equal(expectedIp, ip);
        Assert.Equal(expectedSource, source);
    }

    [Fact]
    public async Task AuthService_BlockedOrLockedLogin_WritesDangNhapThatBaiAuditLog()
    {
        using var h = new TestDbContextHandle();
        var acc = h.Db.TAI_KHOAN.Single(x => x.TenDangNhap == "op.cuong");
        acc.TrangThaiTaiKhoan = CmmsConstants.TrangThaiTaiKhoan.DangKhoa;
        h.Db.SaveChanges();

        var jwt = new JwtTokenHelper(Options.Create(new JwtSettings
        {
            SecretKey = "CMMS_Test_Secret_Key_Must_Be_At_Least_32_Bytes!",
            Issuer = "CMMS.Backend",
            Audience = "CMMS.Web",
            ExpireMinutes = 60
        }));
        var audit = new AuditLogHelper(h.Db);
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["SeedDefaultPassword"] = "123456"
        }).Build();
        var svc = new AuthService(h.Db, jwt, audit, config);

        var res = await svc.LoginAsync(new CMMS.Shared.DTOs.LoginRequest
        {
            TenDangNhap = "op.cuong",
            MatKhau = "123456"
        });

        Assert.False(res.Success);
        Assert.Contains(h.Db.NHAT_KY_HE_THONG, x =>
            x.LoaiThaoTac == CmmsConstants.LoaiThaoTacLog.DangNhapThatBai &&
            x.DoiTuongTacDong == "op.cuong");
    }

    [Fact]
    public async Task ThietBiHistory_IncludesReplacedParts_And_KhoRejectsOverdraftOnClosedWorkOrder()
    {
        using var factory = new CmmsWebPortalFactory();
        const string closedWoId = "LBT-TEST-HIST-01";
        const string issuedVoucherId = "PX-TEST-HIST-01";
        const string closedOverdraftWoId = "LBT-TEST-CLOSED-02";
        const string closedOverdraftVoucherId = "PX-TEST-CLOSED-02";

        factory.WithDb(db =>
        {
            var prio = db.CAU_HINH_MUC_UU_TIEN.FirstOrDefault();
            if (prio is null)
            {
                prio = new CAU_HINH_MUC_UU_TIEN { MucUuTienId = 1, TenMucUuTien = "Trung bình", ThuTuUuTien = 2, MaMauHienThi = "#D97706", ThoiHanPhanHoiPhut = 240 };
                db.CAU_HINH_MUC_UU_TIEN.Add(prio);
                db.SaveChanges();
            }

            db.LENH_BAO_TRI.Add(new LENH_BAO_TRI
            {
                LenhBaoTriId = closedWoId,
                ThietBiId = "TB-CNC-01",
                LoaiLenh = CmmsConstants.LoaiLenh.BaoTriSuCo,
                NoiDungCongViec = "Thay vòng bi trục chính CNC",
                MucUuTienId = prio.MucUuTienId,
                ThoiGianDuKienBatDau = DateTime.Now.AddHours(-3),
                ThoiGianDuKienKetThuc = DateTime.Now.AddHours(-1),
                ThoiDiemThucTeBatDau = DateTime.Now.AddHours(-3),
                ThoiDiemThucTeKetThuc = DateTime.Now.AddHours(-1),
                TrangThaiLenh = CmmsConstants.TrangThaiLenh.DaDong,
                TinhTrangSauBaoTri = CmmsConstants.TinhTrangSauBaoTri.DatChuan,
                NguoiTaoId = "NV002",
                NguoiDuyetDongId = "NV002"
            });

            db.PHIEU_DU_TRU_XUAT_DUNG.Add(new PHIEU_DU_TRU_XUAT_DUNG
            {
                PhieuXuatId = issuedVoucherId,
                LenhBaoTriId = closedWoId,
                NguoiLapDuTruId = "NV002",
                ThoiDiemLap = DateTime.Now.AddHours(-3),
                NguoiKhaiBaoId = "NV003",
                ThoiDiemKhaiBao = DateTime.Now.AddHours(-2),
                NguoiXacNhanXuatId = "NV002",
                ThoiDiemXacNhan = DateTime.Now.AddHours(-1),
                TrangThaiPhieu = CmmsConstants.TrangThaiPhieuXuat.DaXacNhanTruTon
            });

            db.CHI_TIET_PHIEU_XUAT.Add(new CHI_TIET_PHIEU_XUAT
            {
                PhieuXuatId = issuedVoucherId,
                PhuTungId = "PT-VB-6205",
                SoLuongDuTru = 2,
                SoLuongThucDung = 2
            });

            db.LENH_BAO_TRI.Add(new LENH_BAO_TRI
            {
                LenhBaoTriId = closedOverdraftWoId,
                ThietBiId = "TB-CNC-01",
                LoaiLenh = CmmsConstants.LoaiLenh.BaoTriSuCo,
                NoiDungCongViec = "Lệnh đã đóng để test chặn duyệt vượt",
                MucUuTienId = prio.MucUuTienId,
                ThoiGianDuKienBatDau = DateTime.Now.AddHours(-5),
                ThoiGianDuKienKetThuc = DateTime.Now.AddHours(-4),
                TrangThaiLenh = CmmsConstants.TrangThaiLenh.DaDong,
                NguoiTaoId = "NV002"
            });

            db.PHIEU_DU_TRU_XUAT_DUNG.Add(new PHIEU_DU_TRU_XUAT_DUNG
            {
                PhieuXuatId = closedOverdraftVoucherId,
                LenhBaoTriId = closedOverdraftWoId,
                NguoiLapDuTruId = "NV002",
                ThoiDiemLap = DateTime.Now.AddHours(-5),
                TrangThaiPhieu = CmmsConstants.TrangThaiPhieuXuat.ChoDuyetVuotDuTru
            });

            db.SaveChanges();
        });

        using var client = factory.CreateClient();
        var leadToken = await LoginAndGetTokenAsync(client, "lead.trong", "123456", "192.168.1.30");

        // 1. Equipment history returns replaced spare parts
        using (var histReq = new HttpRequestMessage(HttpMethod.Get, "/api/thietbi/TB-CNC-01/lich-su"))
        {
            histReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", leadToken);
            using var histRes = await client.SendAsync(histReq);
            Assert.Equal(HttpStatusCode.OK, histRes.StatusCode);
            var histJson = await histRes.Content.ReadAsStringAsync();
            Assert.Contains("phuTungDaThay", histJson);
            using var histDoc = JsonDocument.Parse(histJson);
            var parts = histDoc.RootElement.GetProperty("data")[0]
                .GetProperty("phuTungDaThay")
                .EnumerateArray()
                .Select(x => x.GetString())
                .ToList();
            Assert.Contains("Vòng bi NSK 6205 (2 Cái)", parts);
        }

        // 2. Overdraft approval on closed work order is blocked
        using (var overReq = new HttpRequestMessage(HttpMethod.Put, $"/api/phieuxuat/{closedOverdraftVoucherId}/duyet-vuot")
        {
            Content = JsonContent.Create(new { laPheDuyet = true, ghiChu = "Thử duyệt vượt trên lệnh đã đóng" })
        })
        {
            overReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", leadToken);
            using var overRes = await client.SendAsync(overReq);
            Assert.Equal(HttpStatusCode.BadRequest, overRes.StatusCode);
        }
    }

    [Theory]
    [InlineData(typeof(THIET_BI), nameof(THIET_BI.NgayDuaVaoSuDung))]
    [InlineData(typeof(KE_HOACH_BAO_TRI), nameof(KE_HOACH_BAO_TRI.NgayBatDauApDung))]
    [InlineData(typeof(KE_HOACH_BAO_TRI), nameof(KE_HOACH_BAO_TRI.NgayHoanThanhGanNhat))]
    [InlineData(typeof(KE_HOACH_BAO_TRI), nameof(KE_HOACH_BAO_TRI.NgayDenHanTiepTheo))]
    public void CmmsDbContext_ConfiguresDateOnlyToDateTimeConverter_ForMySqlCompatibility(Type entityType, string propertyName)
    {
        using var h = new TestDbContextHandle();
        var entity = h.Db.Model.FindEntityType(entityType);
        Assert.NotNull(entity);

        var prop = entity!.FindProperty(propertyName);
        Assert.NotNull(prop);

        var converter = prop!.GetValueConverter();
        Assert.NotNull(converter);
        Assert.Equal(typeof(DateTime), converter!.ProviderClrType);
        Assert.Equal(new DateOnly(2023, 1, 15), converter.ConvertFromProvider(new DateTime(2023, 1, 15)));
        Assert.Equal("date", prop.GetColumnType());
    }
}
