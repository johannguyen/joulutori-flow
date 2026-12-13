using System.Buffers;
using System.Text.Json;
using MQTTnet;
using MQTTnet.Formatter;
using MQTTnet.Protocol;

namespace JoulutoriFlow.Mqtt;

public sealed class CameraBroker(MarketOptions options, MapFeed feed, ILogger<CameraBroker> log) : BackgroundService
{
    private readonly MqttClientFactory factory = new();
    private IMqttClient? client;
    private const int MaxPayload = 4096;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var connection = factory.CreateMqttClient();
        client = connection;
        var prefix = options.TopicPrefix + "/";
        var subscription = factory.CreateSubscribeOptionsBuilder()
            .WithTopicFilter(prefix + "+/occupancy", MqttQualityOfServiceLevel.AtLeastOnce).Build();
        var config = new MqttClientOptionsBuilder()
            .WithClientId($"joulutori-dotnet-{Guid.NewGuid():N}")
            .WithTcpServer(options.MqttHost, options.MqttPort)
            .WithProtocolVersion(MqttProtocolVersion.V311)
            .WithKeepAlivePeriod(TimeSpan.FromSeconds(10)).WithCleanSession().Build();

        connection.ApplicationMessageReceivedAsync += async args =>
        {
            var message = args.ApplicationMessage;
            if (!message.Topic.StartsWith(prefix, StringComparison.Ordinal)
                || !message.Topic.EndsWith("/occupancy", StringComparison.Ordinal) || message.Payload.Length > MaxPayload)
                return;
            try
            {
                var report = JsonSerializer.Deserialize<CameraReport>(message.Payload.ToArray(), WireJson.Options);
                if (report is not null)
                    await feed.Events.Writer.WriteAsync(new MarketEvent.Reading(message.Topic[prefix.Length..^10], report), stoppingToken);
            }
            catch (JsonException ex) { log.LogDebug(ex, "Ignored invalid camera report"); }
        };

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                using var connectTimeout = CancellationTokenSource.CreateLinkedTokenSource(stoppingToken);
                connectTimeout.CancelAfter(TimeSpan.FromSeconds(5));
                var connected = await connection.ConnectAsync(config, connectTimeout.Token);
                if (connected.ResultCode != MqttClientConnectResultCode.Success)
                    throw new InvalidOperationException($"MQTT connection rejected: {connected.ResultCode}");
                var subscribed = await connection.SubscribeAsync(subscription, connectTimeout.Token);
                if (subscribed.Items.Count != 1 || subscribed.Items.Any(item => (int)item.ResultCode > 2))
                    throw new InvalidOperationException("MQTT camera subscription rejected");
                await feed.Events.Writer.WriteAsync(new MarketEvent.Connection(true), stoppingToken);
                while (connection.IsConnected) await Task.Delay(250, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch (Exception ex) { log.LogWarning(ex, "Camera broker unavailable; retrying"); }
            if (connection.IsConnected)
            {
                using var disconnectTimeout = new CancellationTokenSource(TimeSpan.FromSeconds(2));
                try { await connection.DisconnectAsync(factory.CreateClientDisconnectOptionsBuilder().Build(), disconnectTimeout.Token); }
                catch (Exception ex) { log.LogDebug(ex, "Camera broker disconnected"); }
            }
            await feed.Events.Writer.WriteAsync(new MarketEvent.Connection(false), stoppingToken);
            await Task.Delay(TimeSpan.FromSeconds(2), stoppingToken);
        }
    }

    public async Task PublishAsync(Camera camera, long captured, uint[] counts,
        IReadOnlyDictionary<string, uint[]> routes, CancellationToken token)
    {
        if (client is not { IsConnected: true } publisher) return;
        var report = new CameraReport(captured, camera.Areas.ToDictionary(a => MarketLayout.Areas[a], a => counts[a]),
            routes.Where(p => MarketLayout.RouteLayout[p.Key].CameraId == camera.Id).ToDictionary(p => p.Key, p => p.Value));
        var payload = JsonSerializer.SerializeToUtf8Bytes(report, WireJson.Options);
        var message = new MqttApplicationMessageBuilder()
            .WithTopic($"{options.TopicPrefix}/{camera.Id}/occupancy")
            .WithPayload(payload).WithQualityOfServiceLevel(MqttQualityOfServiceLevel.AtLeastOnce).Build();
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(token);
        timeout.CancelAfter(TimeSpan.FromSeconds(2));
        try { await publisher.PublishAsync(message, timeout.Token); }
        catch (Exception ex) when (!token.IsCancellationRequested) { log.LogDebug(ex, "Camera publish did not complete"); }
    }
}
