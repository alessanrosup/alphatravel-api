using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TravelBoast.API.Data;
using TravelBoast.API.Models;

namespace TravelBoast.API.Controllers
{
    [Route("api/routes")]
    [ApiController]
    [Authorize]
    public class RoutesController : ControllerBase
    {
        private readonly AppDbContext _context;

        public RoutesController(AppDbContext context)
        {
            _context = context;
        }

        private bool TentarObterUserIdAtual(out int userId)
        {
            userId = 0;

            var userIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier)
                           ?? User.FindFirstValue("id")
                           ?? User.FindFirstValue("sub")
                           ?? User.FindFirstValue(ClaimTypes.Name);

            return !string.IsNullOrEmpty(userIdClaim) && int.TryParse(userIdClaim, out userId);
        }

        [HttpPost]
        public async Task<IActionResult> SaveRoute([FromBody] RouteMapDto dto)
        {
            try
            {
                if (!TentarObterUserIdAtual(out int userId))
                {
                    return Unauthorized(new { message = "Token inválido ou sem identificação de utilizador." });
                }

                if (dto == null)
                {
                    return BadRequest(new { message = "Dados da rota inválidos." });
                }

                var rota = new RouteMap
                {
                    NomeRota = string.IsNullOrWhiteSpace(dto.NomeRota) ? "Minha Rota" : dto.NomeRota.Trim(),
                    PontosIdaJson = string.IsNullOrWhiteSpace(dto.PontosIdaJson) ? "[]" : dto.PontosIdaJson,
                    PontosVoltaJson = string.IsNullOrWhiteSpace(dto.PontosVoltaJson) ? "[]" : dto.PontosVoltaJson,
                    BloqueiosJson = string.IsNullOrWhiteSpace(dto.BloqueiosJson) ? "[]" : dto.BloqueiosJson,
                    UserId = userId
                };

                _context.Routes.Add(rota);
                await _context.SaveChangesAsync();

                return Ok(new { message = "Rota salva com sucesso!", id = rota.Id });
            }
            catch (System.Exception ex)
            {
                return StatusCode(500, new { message = "Erro ao salvar no banco SQLite.", detalhe = ex.Message });
            }
        }

        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateRoute(int id, [FromBody] RouteMapDto dto)
        {
            try
            {
                if (!TentarObterUserIdAtual(out int userId))
                {
                    return Unauthorized(new { message = "Token inválido ou sem identificação de utilizador." });
                }

                if (dto == null)
                {
                    return BadRequest(new { message = "Dados da rota inválidos." });
                }

                var rota = await _context.Routes.FirstOrDefaultAsync(r => r.Id == id && r.UserId == userId);

                if (rota == null)
                {
                    return NotFound(new { message = "Rota não encontrada para este utilizador." });
                }

                rota.NomeRota = string.IsNullOrWhiteSpace(dto.NomeRota) ? rota.NomeRota : dto.NomeRota.Trim();
                rota.PontosIdaJson = string.IsNullOrWhiteSpace(dto.PontosIdaJson) ? "[]" : dto.PontosIdaJson;
                rota.PontosVoltaJson = string.IsNullOrWhiteSpace(dto.PontosVoltaJson) ? "[]" : dto.PontosVoltaJson;
                rota.BloqueiosJson = string.IsNullOrWhiteSpace(dto.BloqueiosJson) ? "[]" : dto.BloqueiosJson;

                await _context.SaveChangesAsync();

                return Ok(new
                {
                    message = "Rota atualizada com sucesso!",
                    id = rota.Id,
                    nomeRota = rota.NomeRota
                });
            }
            catch (System.Exception ex)
            {
                return StatusCode(500, new { message = "Erro ao atualizar rota no banco SQLite.", detalhe = ex.Message });
            }
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteRoute(int id)
        {
            try
            {
                if (!TentarObterUserIdAtual(out int userId))
                {
                    return Unauthorized(new { message = "Token inválido ou sem identificação de utilizador." });
                }

                var rota = await _context.Routes.FirstOrDefaultAsync(r => r.Id == id && r.UserId == userId);

                if (rota == null)
                {
                    return NotFound(new { message = "Rota não encontrada para este utilizador." });
                }

                _context.Routes.Remove(rota);
                await _context.SaveChangesAsync();

                return Ok(new { message = "Rota excluída com sucesso!", id });
            }
            catch (System.Exception ex)
            {
                return StatusCode(500, new { message = "Erro ao excluir rota no banco SQLite.", detalhe = ex.Message });
            }
        }

        [HttpGet]
        public async Task<IActionResult> GetUserRoutes()
        {
            try
            {
                if (!TentarObterUserIdAtual(out int userId))
                {
                    return Unauthorized(new { message = "Token inválido ou sem identificação de utilizador." });
                }

                var rotas = await _context.Routes
                    .Where(r => r.UserId == userId)
                    .OrderByDescending(r => r.Id)
                    .Select(r => new { r.Id, r.NomeRota })
                    .ToListAsync();

                return Ok(rotas);
            }
            catch (System.Exception ex)
            {
                return StatusCode(500, new { message = "Erro ao buscar rotas.", detalhe = ex.Message });
            }
        }

        [HttpGet("{id}")]
        public async Task<IActionResult> GetRouteById(int id)
        {
            try
            {
                if (!TentarObterUserIdAtual(out int userId))
                {
                    return Unauthorized(new { message = "Token inválido ou sem identificação de utilizador." });
                }

                var rota = await _context.Routes.FirstOrDefaultAsync(r => r.Id == id && r.UserId == userId);
                if (rota == null) return NotFound(new { message = "Rota não encontrada para este utilizador." });

                rota.PontosIdaJson = string.IsNullOrWhiteSpace(rota.PontosIdaJson) ? "[]" : rota.PontosIdaJson;
                rota.PontosVoltaJson = string.IsNullOrWhiteSpace(rota.PontosVoltaJson) ? "[]" : rota.PontosVoltaJson;
                rota.BloqueiosJson = string.IsNullOrWhiteSpace(rota.BloqueiosJson) ? "[]" : rota.BloqueiosJson;

                return Ok(rota);
            }
            catch (System.Exception ex)
            {
                return StatusCode(500, new { message = "Erro ao carregar rota no banco SQLite.", detalhe = ex.Message });
            }
        }
    }

    public class RouteMapDto
    {
        public string NomeRota { get; set; } = "Minha Rota";
        public string PontosIdaJson { get; set; } = "[]";
        public string PontosVoltaJson { get; set; } = "[]";
        public string BloqueiosJson { get; set; } = "[]";
    }
}