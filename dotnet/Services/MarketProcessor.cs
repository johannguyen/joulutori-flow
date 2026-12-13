namespace JoulutoriFlow;

// One hosted worker owns all writes to this state. Controllers only read snapshots.
public sealed class MarketProcessor(MarketOptions options, MarketLayout layout)
{
    private const int MaxAgeMs = 6_000;
    private const int MaxFutureMs = 2_000;
    private readonly record struct Timed<T>(long Captured, T Value);
    private sealed record Pending(long Captured, uint?[] Counts, Dictionary<string, uint[]> Routes, SimulationFrame Frame);

    private readonly Timed<uint>?[] readings = new Timed<uint>?[MarketLayout.Areas.Length];
    private readonly Dictionary<string, Timed<uint[]>> routeReadings = new();
    private Pending? pending;
    private SimulationFrame? committed;
    private long? startedAt;
    private bool signTest;
    public bool Connected { get; private set; }
    public bool Running => startedAt.HasValue;
    public bool SignTest => signTest;

    internal void Control(Command command, long now)
    {
        if (!options.Simulator) return;
        if (command == Command.Stop)
        {
            startedAt = null;
            signTest = false;
            Clear();
        }
        else if (!Running)
        {
            startedAt = now;
            signTest = command == Command.Test;
        }
    }

    internal void Broker(bool connected)
    {
        Connected = connected;
        if (!connected) Clear();
    }

    internal void Begin(long captured, SimulationFrame frame) =>
        pending = new(captured, new uint?[MarketLayout.Areas.Length], new(), frame);

    internal void Accept(string cameraId, CameraReport report, long now)
    {
        var captured = report.CapturedAtMs;
        if (!Connected || captured < now - MaxAgeMs || captured > now + MaxFutureMs
            || options.Simulator && (!Running || captured < startedAt)) return;
        var camera = layout.Cameras.FirstOrDefault(c => c.Id == cameraId);
        if (camera is null || report.Areas is null || report.Areas.Count != camera.Areas.Length
            || camera.Areas.Any(a => !report.Areas.ContainsKey(MarketLayout.Areas[a]))
            || readings[camera.Areas[0]] is { } previous && previous.Captured >= captured) return;

        var routes = (report.Routes ?? new()).Where(p =>
            MarketLayout.RouteLayout.TryGetValue(p.Key, out var source)
            && source.CameraId == cameraId && p.Value is not null && p.Value.Length == source.Lanes.Length);
        if (options.Simulator)
        {
            if (pending is not { } batch || batch.Captured != captured) return;
            foreach (var area in camera.Areas) batch.Counts[area] = report.Areas[MarketLayout.Areas[area]];
            foreach (var route in routes) batch.Routes[route.Key] = route.Value;
            var total = Total(batch.Counts);
            if (!total.HasValue) return;
            if (total == batch.Frame.Flow.Entered - batch.Frame.Flow.Exited)
            {
                for (var i = 0; i < readings.Length; i++) readings[i] = new(captured, batch.Counts[i]!.Value);
                routeReadings.Clear();
                foreach (var route in batch.Routes) routeReadings[route.Key] = new(captured, route.Value);
                committed = batch.Frame;
            }
            pending = null;
            return;
        }
        foreach (var area in camera.Areas) readings[area] = new(captured, report.Areas[MarketLayout.Areas[area]]);
        foreach (var face in routeReadings.Keys.Where(key => MarketLayout.RouteLayout[key].CameraId == cameraId).ToArray())
            routeReadings.Remove(face);
        foreach (var route in routes) routeReadings[route.Key] = new(captured, route.Value);
    }

    private void Clear()
    {
        Array.Clear(readings);
        routeReadings.Clear();
        pending = null;
        committed = null;
    }

    private static long? Total(uint?[] counts) => counts.All(c => c.HasValue) ? counts.Sum(c => (long)c!.Value) : null;

    internal Snapshot Read(long now, long revision)
    {
        var counts = readings.Select(r => r.HasValue && now - r.Value.Captured <= MaxAgeMs ? r.Value.Value : (uint?)null).ToArray();
        var total = Total(counts);
        var routes = routeReadings.Where(p => now - p.Value.Captured <= MaxAgeMs).ToDictionary(p => p.Key, p => p.Value.Value);
        var frame = total.HasValue ? committed : null;
        return new(revision, options.Simulator, SignTest, Running, Connected, layout.Cameras, counts,
            options.Simulator && !Running ? 0 : total, frame?.Flow, frame?.Entrances, frame?.Queue, layout.Signs(routes));
    }

    public Snapshot? Preview(ulong frame)
    {
        if (frame > 1_800) return null;
        var demo = new CrowdSimulation();
        demo.Advance((long)frame * CrowdSimulation.MarketSecondsPerReport);
        var state = demo.Read();
        return new(0, true, false, true, false, layout.Cameras, state.Counts.Select(c => (uint?)c).ToArray(),
            state.Counts.Sum(c => (long)c), state.Flow, state.Entrances, state.Queue, layout.Signs(state.Routes));
    }
}
