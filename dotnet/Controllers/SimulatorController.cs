using Microsoft.AspNetCore.Mvc;
using System.Net.WebSockets;
using System.Text.Json;

namespace JoulutoriFlow;

[ApiController]
public sealed class SimulatorController(MapFeed feed, MarketProcessor processor, IHostApplicationLifetime lifetime) : ControllerBase
{
    [HttpGet("/api/simulator")]
    public Snapshot Current() => feed.Latest;

    [HttpGet("/api/simulator/{frame}")]
    public IActionResult Preview(string frame) =>
        ulong.TryParse(frame, System.Globalization.NumberStyles.None, null, out var index)
        && processor.Preview(index) is { } preview ? Ok(preview) : BadRequest();

    [HttpGet("/ws")]
    public async Task Socket(CancellationToken token)
    {
        if (!SameOrigin())
        {
            Response.StatusCode = 403;
            return;
        }
        if (!HttpContext.WebSockets.IsWebSocketRequest)
        {
            Response.StatusCode = 400;
            return;
        }
        using var socket = await HttpContext.WebSockets.AcceptWebSocketAsync();
        using var session = CancellationTokenSource.CreateLinkedTokenSource(token, lifetime.ApplicationStopping);
        var sending = SendAsync(socket, session.Token);
        var receiving = ReceiveAsync(socket, session.Token);
        await Task.WhenAny(sending, receiving);
        await session.CancelAsync();
        try { await Task.WhenAll(sending, receiving); }
        catch (OperationCanceledException) when (session.IsCancellationRequested) { }
        catch (WebSocketException) { }
        if (socket.State == WebSocketState.CloseReceived)
        {
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(2));
            try { await socket.CloseOutputAsync(WebSocketCloseStatus.NormalClosure, null, timeout.Token); }
            catch (Exception ex) when (ex is WebSocketException or OperationCanceledException) { }
        }
    }

    private bool SameOrigin() => !Request.Headers.TryGetValue("Origin", out var value)
        || (Uri.TryCreate(value.ToString(), UriKind.Absolute, out var uri)
            && uri.Scheme is "http" or "https" && string.Equals(uri.Authority, Request.Host.Value, StringComparison.OrdinalIgnoreCase));

    private async Task SendAsync(WebSocket socket, CancellationToken token)
    {
        for (var snapshot = feed.Latest; ; snapshot = await feed.AfterAsync(snapshot.Revision, token))
        {
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(token, lifetime.ApplicationStopping);
            timeout.CancelAfter(TimeSpan.FromSeconds(5));
            var json = JsonSerializer.SerializeToUtf8Bytes(snapshot, WireJson.Options);
            await socket.SendAsync(json.AsMemory(), WebSocketMessageType.Text, true, timeout.Token);
        }
    }

    private async Task ReceiveAsync(WebSocket socket, CancellationToken token)
    {
        var buffer = new byte[1024];
        var used = 0;
        while (true)
        {
            var next = await socket.ReceiveAsync(buffer.AsMemory(used), token);
            if (next.MessageType == WebSocketMessageType.Close) return;
            used += next.Count;
            if (!next.EndOfMessage)
            {
                if (used == buffer.Length) return;
                continue;
            }
            if (next.MessageType == WebSocketMessageType.Text && Parse(buffer.AsMemory(0, used)) is { } command)
                await feed.Events.Writer.WriteAsync(new MarketEvent.Control(command), token);
            used = 0;
        }
    }

    private static Command? Parse(ReadOnlyMemory<byte> bytes)
    {
        try
        {
            using var json = JsonDocument.Parse(bytes);
            return json.RootElement.ValueKind == JsonValueKind.Object
                && json.RootElement.TryGetProperty("type", out var type) && type.ValueKind == JsonValueKind.String
                ? type.GetString() switch { "start" => Command.Start, "test" => Command.Test, "stop" => Command.Stop, _ => null }
                : null;
        }
        catch (JsonException) { return null; }
    }
}
