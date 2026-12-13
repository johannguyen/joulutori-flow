namespace JoulutoriFlow;

public sealed class CrowdSimulation
{
    public const int TickSeconds = 2;
    public const int MarketSecondsPerReport = 10;
    private const int EntranceSeconds = 10;
    private const int ExitHeadway = 2;
    private static readonly int[] ArrivalOffsets = [-2, 1, -1, 2];
    private enum Gate { Kauppakatu, Raatihuone, Southeast, North }
    private enum Area { Northwest, Info, NorthMarket, Northeast, Fountain, SouthAisle, MarketRing, Stage }
    private sealed record Stop(Area Area, int Metres, int Dwell, Lane[] Lanes)
    {
        public int Walk => (Metres * 10 + 11) / 12;
        public int Duration => Walk + Dwell;
    }
    private sealed record Journey(Stop[] Stops, Gate Exit);
    private sealed record Schedule(Gate Gate, int First, int Headway, Journey[] Journeys);
    private sealed class Visitor(Journey journey, long admitted)
    {
        public Journey Journey { get; } = journey;
        public long Admitted { get; } = admitted;
        public int Index { get; set; }
        public long NextMove { get; set; } = admitted + journey.Stops[0].Duration;
        public Stop Here => Journey.Stops[Index];
        public bool AtEntrance(long elapsed) => Index == 0 && elapsed - Admitted < EntranceSeconds;
    }

    private static Stop S(Area area, int metres, int dwell, params Lane[] lanes) => new(area, metres, dwell,
        lanes.Length > 0 ? lanes : area switch
        {
            Area.Northwest => [Lane.Stall9],
            Area.NorthMarket => [Lane.NorthWest],
            Area.Northeast => [Lane.NorthEast],
            Area.Fountain => [Lane.FountainSide, Lane.Stall24],
            Area.SouthAisle => [Lane.Stall14],
            Area.MarketRing => [Lane.EastAisle, Lane.SaunaNorth],
            Area.Stage => [Lane.SaunaSouth],
            _ => [],
        });

    // Demo itineraries and staggered headways match the Rust backend.
    private static readonly Schedule[] Gates =
    [
        new(Gate.Kauppakatu, 1, 3, [
            new([S(Area.Northwest, 24, 0, Lane.Stall4), S(Area.Info, 28, 24), S(Area.NorthMarket, 24, 8), S(Area.MarketRing, 26, 20), S(Area.Stage, 23, 8)], Gate.Southeast),
            new([S(Area.Northwest, 27, 8), S(Area.Fountain, 14, 30)], Gate.Raatihuone)
        ]),
        new(Gate.Raatihuone, 4, 4, [
            new([S(Area.Fountain, 24, 18), S(Area.SouthAisle, 29, 10), S(Area.MarketRing, 28, 24), S(Area.Stage, 23, 12)], Gate.Southeast),
            new([S(Area.Fountain, 27, 24), S(Area.Northwest, 17, 7)], Gate.Kauppakatu)
        ]),
        new(Gate.Southeast, 7, 3, [
            new([S(Area.Stage, 26, 12), S(Area.Northeast, 28, 35), S(Area.NorthMarket, 14, 6)], Gate.North),
            new([S(Area.Stage, 30, 30), S(Area.MarketRing, 28, 8), S(Area.SouthAisle, 24, 12, Lane.Stall34), S(Area.Fountain, 14, 8)], Gate.Raatihuone)
        ]),
        new(Gate.North, 3, 3, [
            new([S(Area.NorthMarket, 28, 8), S(Area.Info, 24, 0), S(Area.Northwest, 17, 5, Lane.Stall4)], Gate.Kauppakatu),
            new([S(Area.NorthMarket, 28, 5), S(Area.Northeast, 26, 24), S(Area.Stage, 23, 12)], Gate.Southeast)
        ]),
    ];

    private readonly List<Visitor> visitors = [];
    private readonly long[] nextArrival = Gates.Select(gate => (long)gate.First).ToArray();
    private readonly long[] nextExit = new long[Gates.Length];
    private readonly int[] gateArrivals = new int[Gates.Length];
    private long elapsed;
    private long entered;
    private long exited;

    public void Advance(long seconds)
    {
        while (elapsed < seconds)
        {
            elapsed++;
            // RemoveAll visits in arrival order, preserving FIFO at busy exits.
            visitors.RemoveAll(DepartOrMove);
            foreach (var gate in Gates)
            {
                var idx = (int)gate.Gate;
                if (nextArrival[idx] != elapsed) continue;
                var arrivals = gateArrivals[idx]++;
                var journey = gate.Journeys[arrivals % gate.Journeys.Length];
                nextArrival[idx] += Math.Max(1, gate.Headway + ArrivalOffsets[(arrivals + idx) % ArrivalOffsets.Length]);
                visitors.Add(new(journey, elapsed));
                entered++;
            }
        }
    }

    private bool DepartOrMove(Visitor visitor)
    {
        if (visitor.NextMove > elapsed) return false;
        if (visitor.Index + 1 < visitor.Journey.Stops.Length)
        {
            visitor.Index++;
            visitor.NextMove = elapsed + visitor.Here.Duration;
            return false;
        }
        var gate = (int)visitor.Journey.Exit;
        if (nextExit[gate] > elapsed)
        {
            visitor.NextMove = nextExit[gate];
            return false;
        }
        nextExit[gate] = elapsed + ExitHeadway;
        exited++;
        return true;
    }

    public SimulationFrame Read()
    {
        var counts = new uint[MarketLayout.Areas.Length];
        var entrances = new uint[counts.Length];
        var lanes = new uint[Enum.GetValues<Lane>().Length];
        var waiting = 0;
        foreach (var visitor in visitors)
        {
            var stop = visitor.Here;
            counts[(int)stop.Area]++;
            if (stop.Area == Area.Info && elapsed < visitor.NextMove - stop.Walk) waiting++;
            if (visitor.AtEntrance(elapsed))
            {
                entrances[(int)stop.Area]++;
                continue;
            }
            if (stop.Lanes.Length == 0) continue;
            var duration = Math.Max(1, stop.Duration);
            var position = Math.Clamp(duration - Math.Max(0, visitor.NextMove - elapsed), 0, duration - 1);
            lanes[(int)stop.Lanes[(int)(position * stop.Lanes.Length / duration)]]++;
        }
        var routes = MarketLayout.RouteLayout.ToDictionary(p => p.Key, p => p.Value.Lanes.Select(l => lanes[(int)l]).ToArray());
        return new(counts, entrances, new(entered, exited), waiting > 0 ? new((int)Area.Info, waiting) : null, routes);
    }

    public static Dictionary<string, uint[]> SignTest(long seconds)
    {
        var stage = (int)(seconds / 4 % 5);
        if (stage == 4) return new();
        return MarketLayout.RouteLayout.ToDictionary(p => p.Key, p =>
        {
            var values = Enumerable.Repeat(12u, p.Value.Lanes.Length).ToArray();
            values[stage % values.Length] = 1;
            return values;
        });
    }
}
public sealed record SimulationFrame(uint[] Counts, uint[] Entrances, Flow Flow,
    CafeQueue? Queue, Dictionary<string, uint[]> Routes);
