using System.Text.Json;
using System.Text.Json.Serialization;

namespace JoulutoriFlow;

public sealed record MarketOptions(string BindAddress, int Port, string MqttHost, int MqttPort,
    string TopicPrefix, bool Simulator, string WebDist)
{
    public static MarketOptions Read(IConfiguration config) => new(
        config["BIND_ADDR"] ?? "127.0.0.1",
        PortOrDefault(config["PORT"], 7879),
        config["MQTT_HOST"] ?? "127.0.0.1",
        PortOrDefault(config["MQTT_PORT"], 1883),
        (config["MQTT_TOPIC_PREFIX"] ?? "joulutori-dotnet/cameras").TrimEnd('/'),
        config["CAMERA_SOURCE"] != "live",
        Path.GetFullPath(config["WEB_DIST"] ?? Path.Combine(AppContext.BaseDirectory, "../../../../web/dist")));

    private static int PortOrDefault(string? value, int fallback) =>
        ushort.TryParse(value, out var port) && port > 0 ? port : fallback;
}

public sealed record Camera(string Id, string Name, int X, int Y, int[] Areas);
public sealed record Sign(string Id, int DisplayId, string Name, int X, int Y,
    string[] Branches, string?[] BranchLabels, string? Direction, int[] DecisionPoint, int[] ArrivalPoint,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] int? RecommendedBranch = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] uint[]? RouteCounts = null);
public sealed record Flow(long Entered, long Exited);
public sealed record CafeQueue(int Area, int Waiting);
public sealed record Snapshot(long Revision, bool Simulator, bool JunctionTest, bool Running, bool MqttConnected,
    Camera[] Cameras, uint?[] Counts, long? Total, Flow? GateFlow, uint[]? EntranceCounts, CafeQueue? OpeningQueue, Sign[] Signs);
public sealed record CameraReport(long CapturedAtMs, Dictionary<string, uint> Areas, Dictionary<string, uint[]>? Routes);
public enum Command { Start, Test, Stop }

internal static class WireJson
{
    internal static readonly JsonSerializerOptions Options = new() { PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower };
}
