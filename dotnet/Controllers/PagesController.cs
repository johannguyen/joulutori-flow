using Microsoft.AspNetCore.Mvc;

namespace JoulutoriFlow;

[ApiExplorerSettings(IgnoreApi = true)]
public sealed class PagesController(MarketOptions options) : Controller
{
    [HttpGet("/")]
    [HttpGet("/junction")]
    public IActionResult Page() => PhysicalFile(Bundled("web/index.html"), "text/html; charset=utf-8");

    [HttpGet("/assets/app.js")]
    public IActionResult Script() => Bundle("app.js", "text/javascript; charset=utf-8");

    [HttpGet("/assets/app.css")]
    public IActionResult Styles() => Bundle("app.css", "text/css; charset=utf-8");

    [HttpGet("/assets/joulutori-2026.webp")]
    public IActionResult MapImage() => PhysicalFile(Bundled("web/assets/joulutori-2026.webp"), "image/webp");

    [HttpGet("/api/counts")]
    public IActionResult HistoricalCounts() => PhysicalFile(Bundled("data/tampere_counts.json"), "application/json");

    private IActionResult Bundle(string name, string contentType)
    {
        var path = Path.Combine(options.WebDist, name);
        if (!System.IO.File.Exists(path))
            return StatusCode(503, "Build the frontend with npm ci --prefix web and npm run build --prefix web.");
        Response.Headers.CacheControl = "no-cache";
        return PhysicalFile(path, contentType);
    }

    private static string Bundled(string path) => Path.Combine(AppContext.BaseDirectory, path);
}
