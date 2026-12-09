using Microsoft.AspNetCore.Mvc;
using System;
using System.IO;
using System.Diagnostics;
using System.Threading.Tasks;

namespace TravelBoast.API.Controllers
{
    [Route("api/video")]
    [ApiController]
    public class VideoController : ControllerBase
    {
        private readonly string _tempFolder = Path.Combine(Directory.GetCurrentDirectory(), "TempFrames");

        [HttpPost("upload-frame")]
        public async Task<IActionResult> UploadFrame([FromBody] FrameDto dto)
        {
            try
            {
                if (dto == null || string.IsNullOrEmpty(dto.ImageB64))
                    return BadRequest(new { error = "Dados de imagem inválidos." });

                if (!Directory.Exists(_tempFolder))
                    Directory.CreateDirectory(_tempFolder);

                var parts = dto.ImageB64.Split(',');
                var base64Data = parts.Length > 1 ? parts[1] : parts[0];
                var bytes = Convert.FromBase64String(base64Data);

                var sessionPath = Path.Combine(_tempFolder, dto.SessionId);
                if (!Directory.Exists(sessionPath))
                    Directory.CreateDirectory(sessionPath);

                var fileName = $"frame_{dto.FrameIndex:D5}.png";
                var filePath = Path.Combine(sessionPath, fileName);
                
                await System.IO.File.WriteAllBytesAsync(filePath, bytes);
                return Ok(new { success = true });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { error = ex.Message });
            }
        }

        [HttpPost("compile")]
        public IActionResult CompileVideo([FromQuery] string sessionId)
        {
            var sessionPath = Path.Combine(_tempFolder, sessionId);
            if (!Directory.Exists(sessionPath))
                return BadRequest(new { error = "Sessão de frames não encontrada." });

            var pngFiles = Directory.GetFiles(sessionPath, "*.png");
            if (pngFiles.Length == 0)
            {
                return BadRequest(new { error = "Nenhum frame encontrado na sessão." });
            }

            var outputFileName = $"Viagem_{DateTime.Now:yyyyMMdd_HHmmss}.mp4";
            var wwwRootVideos = Path.Combine(Directory.GetCurrentDirectory(), "wwwroot", "videos");
            
            if (!Directory.Exists(wwwRootVideos))
                Directory.CreateDirectory(wwwRootVideos);

            var outputPath = Path.Combine(wwwRootVideos, outputFileName);

            // Comando FFmpeg robusto com escala HD 1280x720 e codificação yuv420p universal
            var ffmpegArgs = $"-y -framerate 30 -i \"{sessionPath}/frame_%05d.png\" -vf \"scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2\" -c:v libx264 -preset fast -pix_fmt yuv420p -movflags +faststart \"{outputPath}\"";

            var startInfo = new ProcessStartInfo
            {
                FileName = "ffmpeg",
                Arguments = ffmpegArgs,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                UseShellExecute = false,
                CreateNoWindow = true
            };

            try
            {
                using (var process = Process.Start(startInfo))
                {
                    string errorOutput = process.StandardError.ReadToEnd();
                    process.WaitForExit();

                    if (process.ExitCode != 0)
                    {
                        return StatusCode(500, new { error = $"Erro FFmpeg: {errorOutput}" });
                    }
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { error = $"Erro ao executar o FFmpeg: {ex.Message}" });
            }

            try { Directory.Delete(sessionPath, true); } catch { }

            if (!System.IO.File.Exists(outputPath) || new FileInfo(outputPath).Length == 0)
            {
                return StatusCode(500, new { error = "O FFmpeg gerou um ficheiro vazio." });
            }

            return Ok(new { success = true, filePath = outputPath });
        }
    }

    public class FrameDto
    {
        public string? SessionId { get; set; }
        public int FrameIndex { get; set; }
        public string? ImageB64 { get; set; }
    }
}