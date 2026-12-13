using System.Threading.Channels;

namespace JoulutoriFlow;

internal abstract record MarketEvent
{
    internal sealed record Control(Command Command) : MarketEvent;
    internal sealed record Connection(bool Connected) : MarketEvent;
    internal sealed record Reading(string CameraId, CameraReport Report) : MarketEvent;
    internal sealed record Tick : MarketEvent;
}

public sealed class MapFeed(MarketOptions options, MarketLayout layout)
{
    internal Channel<MarketEvent> Events { get; } = Channel.CreateBounded<MarketEvent>(new BoundedChannelOptions(32)
        { SingleReader = true, FullMode = BoundedChannelFullMode.Wait });

    // Each listener reads the most recent snapshot, never an unbounded per-client queue.
    private readonly object gate = new();
    private Snapshot latest = new(0, options.Simulator, false, false, false, layout.Cameras,
        new uint?[MarketLayout.Areas.Length], options.Simulator ? 0 : null, null, null, null, layout.Signs(new Dictionary<string, uint[]>()));
    private TaskCompletionSource changed = new(TaskCreationOptions.RunContinuationsAsynchronously);
    public Snapshot Latest { get { lock (gate) return latest; } }

    internal void Update(Snapshot snapshot)
    {
        lock (gate)
        {
            latest = snapshot;
            var prior = changed;
            changed = new(TaskCreationOptions.RunContinuationsAsynchronously);
            prior.SetResult();
        }
    }

    public async Task<Snapshot> AfterAsync(long revision, CancellationToken token)
    {
        while (true)
        {
            Task wait;
            lock (gate)
            {
                if (latest.Revision > revision) return latest;
                wait = changed.Task;
            }
            await wait.WaitAsync(token);
        }
    }
}
