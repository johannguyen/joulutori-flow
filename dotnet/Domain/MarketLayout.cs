using System.Numerics;
using System.Text.Json;

namespace JoulutoriFlow;

public enum Lane { Stall4, Stall9, Stall14, Stall34, EastAisle, NorthWest, NorthEast, SaunaSouth, SaunaNorth, FountainSide, Stall24 }
public sealed record LaneSource(string CameraId, Lane[] Lanes);

public sealed class MarketLayout
{
    public static readonly string[] Areas = ["northwest", "info", "north-market", "northeast", "fountain", "south-aisle", "market-ring", "stage"];

    private static readonly Camera[] Candidates =
    [
        new("west", "West overhead", 198, 360, [0, 1, 4]),
        new("central", "Central overhead", 471, 449, [1, 2, 5, 6]),
        new("east", "East overhead", 815, 451, [2, 3, 7]),
        new("northwest", "Kauppakatu overhead", 235, 222, [0, 1]),
        new("north", "North stalls overhead", 574, 300, [1, 2, 3]),
        new("southwest", "Fountain overhead", 244, 449, [4, 5]),
        new("southeast", "Stage overhead", 767, 507, [6, 7]),
    ];

    private static readonly Sign[] FixedPlates =
    [
        new("kauppakatu", 1, "Kauppakatu first fork · stall 4", 361, 277, ["→", "↑", "↑"],
            ["Stall 9", "Stall 14", "Stall 34"], null, [367, 289], [366, 274]),
        new("fountain-stall-15", 2, "Fountain approach · stall 15", 303, 375, ["↑", "→", "→"],
            ["Stall 4 road", "Turn at stall 14", "Turn at stall 34"], null, [316, 366], [300, 385]),
        new("central", 4, "Central junction", 402, 375, ["←", "←", "→"],
            ["Stall 4", "Stall 9", "Stall 34"], null, [414, 355], [414, 385]),
        new("donut-east-via-2", 8, "Donut cafe east", 510, 401, ["↑", "←", "←", "↖"],
            ["Right aisle", "Stall 14", "Far left: stall 9", "Stall 4"], null, [516, 378], [516, 414]),
        new("sauna-via-2", 11, "Stage-side fork · sauna approach", 704, 508, ["←", "→"],
            ["Left aisle", "Right aisle"], null, [681, 514], [727, 514]),
        new("raatihuone-entry", 13, "Raatihuone entrance", 192, 494, ["←", "→"],
            ["Fountain side", "Stall 24 side"], null, [191, 481], [178, 497]),
        new("stall-47-fork", 14, "Stall 47 · westbound approach", 551, 309, ["↖", "↖", "↖", "↖"],
            ["Stall 34", "Stall 14", "Stall 9", "Stall 4"], null, [533, 322], [562, 311]),
    ];

    public static IReadOnlyDictionary<string, LaneSource> RouteLayout { get; } = new Dictionary<string, LaneSource>
    {
        ["kauppakatu"] = new("west", [Lane.Stall9, Lane.Stall14, Lane.Stall34]),
        ["fountain-stall-15"] = new("west", [Lane.Stall4, Lane.Stall14, Lane.Stall34]),
        ["central"] = new("central", [Lane.Stall4, Lane.Stall9, Lane.Stall34]),
        ["donut-east-via-2"] = new("central", [Lane.EastAisle, Lane.Stall14, Lane.Stall9, Lane.Stall4]),
        ["north-market"] = new("central", [Lane.NorthWest, Lane.NorthEast]),
        ["sauna-via-2"] = new("east", [Lane.SaunaSouth, Lane.SaunaNorth]),
        ["raatihuone-entry"] = new("west", [Lane.FountainSide, Lane.Stall24]),
        ["stall-47-fork"] = new("central", [Lane.Stall34, Lane.Stall14, Lane.Stall9, Lane.Stall4]),
    };

    private readonly Sign[] plates;
    public Camera[] Cameras { get; } = PlanCameras();

    public MarketLayout()
    {
        using var asset = JsonDocument.Parse(File.ReadAllBytes(Path.Combine(AppContext.BaseDirectory, "web/assets/visitor-boundary.json")));
        var boundary = asset.RootElement.GetProperty("outline").EnumerateArray().Select(p => (X: p[0].GetInt32(), Y: p[1].GetInt32())).ToArray();
        (int X, int Y) north = (629, 269), decision = (629, 303), mount = (620, 278), west = (600, 303), east = (668, 303);
        var northSign = new Sign("north-market", 9, "North market aisle", mount.X, mount.Y,
            [Arrow(north, decision, west)!, Arrow(north, decision, east)!], ["Right aisle", "Left aisle"], null,
            [decision.X, decision.Y], [north.X, north.Y]);
        var valid = FixedPlates.Where(p => ValidMount(boundary, (p.ArrivalPoint[0], p.ArrivalPoint[1]), (p.X, p.Y), (p.DecisionPoint[0], p.DecisionPoint[1])));
        plates = ValidMount(boundary, north, mount, decision)
            && new[] { north, west, east }.All(p => Allows(boundary, decision, p))
            && northSign.Branches.All(b => b is not null) && northSign.Branches.Distinct().Count() == 2
            ? [.. valid, northSign] : [.. valid];
    }

    private static Camera[] PlanCameras()
    {
        var masks = Candidates.Select(c => c.Areas.Aggregate(0, (mask, a) => mask | 1 << a)).ToArray();
        var full = (1 << Areas.Length) - 1;
        var best = Enumerable.Range(1, (1 << Candidates.Length) - 1)
            .Where(set => masks.Where((_, i) => (set & 1 << i) != 0).Aggregate(0, (a, b) => a | b) == full)
            .MinBy(set => (BitOperations.PopCount((uint)set), set));
        var owned = new HashSet<int>();
        return Candidates.Where((_, i) => (best & 1 << i) != 0)
            .Select(c => c with { Areas = c.Areas.Where(owned.Add).ToArray() }).ToArray();
    }

    public Sign[] Signs(IReadOnlyDictionary<string, uint[]> routes) => plates.Select(sign =>
    {
        if (!routes.TryGetValue(sign.Id, out var readings) || readings.Length != sign.Branches.Length) return sign;
        var best = Array.IndexOf(readings, readings.Min());
        var direction = sign.Branches[best];
        var ties = Enumerable.Range(0, readings.Length)
            .Where(i => i != best && Similar(readings[i], readings[best])).ToArray();
        return sign with { RouteCounts = readings,
            Direction = ties.Any(i => sign.Branches[i] != direction) ? null : direction,
            RecommendedBranch = ties.Length == 0 ? best : null };
    }).ToArray();

    private static bool Similar(uint a, uint b) => a == b || 10L * Math.Abs((long)a - b) < Math.Max(a, b);

    private static string? Arrow((int X, int Y) from, (int X, int Y) at, (int X, int Y) to)
    {
        var (fx, fy) = (at.X - from.X, at.Y - from.Y);
        var (ox, oy) = (to.X - at.X, to.Y - at.Y);
        if ((fx, fy) == (0, 0) || (ox, oy) == (0, 0)) return null;
        var sector = (int)Math.Round(Math.Atan2(fx * oy - fy * ox, fx * ox + fy * oy) / (Math.PI / 4), MidpointRounding.AwayFromZero);
        string?[] arrows = ["↑", "↗", "→", "↘", null, "↙", "←", "↖"];
        return arrows[(sector + 8) % 8];
    }

    private static bool ValidMount((int X, int Y)[] polygon, (int X, int Y) from, (int X, int Y) mount, (int X, int Y) at)
    {
        var (fx, fy) = (at.X - from.X, at.Y - from.Y);
        var (mx, my) = (mount.X - from.X, mount.Y - from.Y);
        var distance = double.Hypot(fx, fy);
        if (distance == 0) return false;
        var progress = (fx * mx + fy * my) / distance;
        var lateral = Math.Abs(fx * my - fy * mx) / distance;
        return progress >= 0 && distance - progress >= 6 && lateral is >= 3 and <= 14
            && Allows(polygon, from, at) && Allows(polygon, from, mount) && Allows(polygon, mount, at);
    }

    private static bool Allows((int X, int Y)[] polygon, (int X, int Y) a, (int X, int Y) b) =>
        a != b && Inside(polygon, a) && Inside(polygon, b) && !Edges(polygon).Any(edge => Intersects(a, b, edge.A, edge.B));

    private static IEnumerable<((int X, int Y) A, (int X, int Y) B)> Edges((int X, int Y)[] polygon) =>
        polygon.Select((p, i) => (p, polygon[(i + 1) % polygon.Length]));

    private static int Cross((int X, int Y) a, (int X, int Y) b, (int X, int Y) p) =>
        (b.X - a.X) * (p.Y - a.Y) - (b.Y - a.Y) * (p.X - a.X);

    private static bool On((int X, int Y) a, (int X, int Y) b, (int X, int Y) p) => Cross(a, b, p) == 0
        && Math.Min(a.X, b.X) <= p.X && p.X <= Math.Max(a.X, b.X)
        && Math.Min(a.Y, b.Y) <= p.Y && p.Y <= Math.Max(a.Y, b.Y);

    private static bool Inside((int X, int Y)[] polygon, (int X, int Y) p)
    {
        var inside = false;
        foreach (var (a, b) in Edges(polygon))
        {
            if (On(a, b, p)) return false;
            if ((a.Y > p.Y) != (b.Y > p.Y) && (Cross(a, b, p) > 0) == (b.Y > a.Y)) inside = !inside;
        }
        return inside;
    }

    private static bool Intersects((int X, int Y) a, (int X, int Y) b, (int X, int Y) c, (int X, int Y) d) =>
        Math.Sign(Cross(a, b, c)) * Math.Sign(Cross(a, b, d)) == -1
        && Math.Sign(Cross(c, d, a)) * Math.Sign(Cross(c, d, b)) == -1
        || On(a, b, c) || On(a, b, d) || On(c, d, a) || On(c, d, b);
}
