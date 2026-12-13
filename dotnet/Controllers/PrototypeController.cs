using System.Globalization;
using System.Text;
using Microsoft.AspNetCore.Mvc;

namespace JoulutoriFlow;

[ApiController]
[Route("api")]
public sealed class PrototypeController : ControllerBase
{
    [HttpGet("demo/{layout}")]
    public IActionResult Demo(string layout) => layout is "cross" or "tee" or "straight"
        ? Content(MaskDetector.Fixture(layout), "text/plain", Encoding.UTF8)
        : NotFound();

    [HttpPost("detect")]
    public async Task<IActionResult> Detect(CancellationToken token)
    {
        var input = await ReadPlainText(token);
        if (input is null) return BadRequest("Expected UTF-8 request body.");
        try { return Ok(MaskDetector.Detect(input)); }
        catch (FormatException error) { return BadRequest(error.Message); }
    }

    [HttpPost("route")]
    public async Task<IActionResult> RoutePreview(CancellationToken token)
    {
        var input = await ReadPlainText(token);
        if (input is null) return BadRequest("Expected UTF-8 request body.");
        using var reader = new StringReader(input);
        var counts = (reader.ReadLine() ?? "").Split(',');
        var flags = (reader.ReadLine() ?? "").Split(',');
        int? route = null;
        if (reader.ReadLine() == "fresh" && counts.Length == flags.Length)
        {
            var valid = true;
            var approved = new List<(int Index, uint Count)>();
            for (var i = 0; i < counts.Length; i++)
            {
                if (!uint.TryParse(counts[i].TrimStart('+'), NumberStyles.None, CultureInfo.InvariantCulture, out var count)
                    || counts[i].StartsWith("++", StringComparison.Ordinal) || flags[i] is not ("1" or "0"))
                {
                    valid = false;
                    break;
                }
                if (flags[i] == "1") approved.Add((i, count));
            }
            var best = approved.OrderBy(c => c.Count).Take(2).ToArray();
            if (valid && best.Length == 2 && best[1].Count - best[0].Count >= 3) route = best[0].Index;
        }
        return Ok(new { route });
    }

    private async Task<string?> ReadPlainText(CancellationToken token)
    {
        using var reader = new StreamReader(Request.Body, new UTF8Encoding(false, true), false, leaveOpen: true);
        try { return await reader.ReadToEndAsync(token); }
        catch (DecoderFallbackException) { return null; }
    }
}
