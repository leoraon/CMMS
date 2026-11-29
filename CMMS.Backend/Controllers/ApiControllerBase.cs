using CMMS.Backend.Security;
using CMMS.Shared.DTOs.Common;
using CMMS.Shared.Enums;
using Microsoft.AspNetCore.Mvc;

namespace CMMS.Backend.Controllers;

[ApiController]
public abstract class ApiControllerBase : ControllerBase
{
    protected int CurrentTaiKhoanId => User.GetTaiKhoanId();
    protected string CurrentNhanVienId => User.GetNhanVienId();
    protected int CurrentVaiTroId => User.GetVaiTroId();
    protected bool IsNguoiDungThietBi =>
        CurrentVaiTroId == CmmsConstants.VaiTroIds.NguoiDungThietBi
        || User.IsInRole("Người dùng thiết bị");

    protected IActionResult FromResult<T>(ApiResponse<T> res)
        => res.Success ? Ok(res) : BadRequest(res);
}
