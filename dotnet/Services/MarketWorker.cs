using System.Diagnostics;
using System.Text.Json;
using JoulutoriFlow.Mqtt;

namespace JoulutoriFlow;

public sealed class MarketWorker(MapFeed feed, MarketProcessor processor, MarketLayout layout, CameraBroker broker)
    : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var lifetime = CancellationTokenSource.CreateLinkedTokenSource(stoppingToken);
        var ticking = TickAsync(lifetime.Token);
        var clock = new Stopwatch();
        var simulation = new CrowdSimulation();
        long lastCapture = 0;
        var lastPayload = JsonSerializer.SerializeToUtf8Bytes(feed.Latest with { Revision = 0 }, WireJson.Options);
        try
        {
            await foreach (var input in feed.Events.Reader.ReadAllAsync(stoppingToken))
            {
                var now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
                var capture = false;
                switch (input)
                {
                    case MarketEvent.Control control:
                        var wasRunning = processor.Running;
                        processor.Control(control.Command, now);
                        if (!wasRunning && processor.Running)
                        {
                            simulation = new();
                            clock.Restart();
                            capture = true;
                        }
                        break;
                    case MarketEvent.Connection connection:
                        capture = connection.Connected && !processor.Connected;
                        processor.Broker(connection.Connected);
                        break;
                    case MarketEvent.Reading reading:
                        processor.Accept(reading.CameraId, reading.Report, now);
                        break;
                    case MarketEvent.Tick:
                        capture = true;
                        break;
                }

                if (capture && processor.Running && processor.Connected)
                {
                    var seconds = clock.ElapsedMilliseconds / 1000;
                    if (!processor.SignTest)
                        simulation.Advance(seconds / CrowdSimulation.TickSeconds * CrowdSimulation.MarketSecondsPerReport);
                    var frame = simulation.Read();
                    var routes = processor.SignTest ? CrowdSimulation.SignTest(seconds) : frame.Routes;
                    lastCapture = Math.Max(now, lastCapture + 1);
                    processor.Begin(lastCapture, frame);
                    foreach (var camera in layout.Cameras)
                        await broker.PublishAsync(camera, lastCapture, frame.Counts, routes, stoppingToken);
                }

                var next = processor.Read(now, 0);
                var payload = JsonSerializer.SerializeToUtf8Bytes(next, WireJson.Options);
                if (!payload.AsSpan().SequenceEqual(lastPayload))
                {
                    lastPayload = payload;
                    feed.Update(next with { Revision = feed.Latest.Revision + 1 });
                }
            }
        }
        finally
        {
            await lifetime.CancelAsync();
            try { await ticking; }
            catch (OperationCanceledException) when (lifetime.IsCancellationRequested) { }
        }
    }

    private async Task TickAsync(CancellationToken token)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(CrowdSimulation.TickSeconds));
        while (await timer.WaitForNextTickAsync(token))
            await feed.Events.Writer.WriteAsync(new MarketEvent.Tick(), token);
    }
}
