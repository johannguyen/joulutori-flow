using System.Net;
using JoulutoriFlow;
using JoulutoriFlow.Mqtt;
using System.Text.Json;

var builder = WebApplication.CreateBuilder(args);
var options = MarketOptions.Read(builder.Configuration);
builder.WebHost.ConfigureKestrel(server =>
{
    server.Limits.MaxRequestBodySize = 10_000;
    server.Listen(IPAddress.Parse(options.BindAddress), options.Port);
});
builder.Services.AddSingleton(options);
builder.Services.AddControllersWithViews().AddJsonOptions(json =>
    json.JsonSerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower);
builder.Services.AddSingleton<MarketLayout>();
builder.Services.AddSingleton<MapFeed>();
builder.Services.AddSingleton<MarketProcessor>();
builder.Services.AddSingleton<CameraBroker>();
builder.Services.AddHostedService(services => services.GetRequiredService<CameraBroker>());
builder.Services.AddHostedService<MarketWorker>();

var app = builder.Build();
app.UseWebSockets(new WebSocketOptions { KeepAliveInterval = TimeSpan.FromSeconds(30) });
app.MapControllers();
app.Run();
