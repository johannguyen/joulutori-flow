namespace JoulutoriFlow;

public sealed class MaskDetector
{
    private readonly record struct Cell(int X, int Y)
    {
        public int[] Coordinates => [X, Y];
    }
    private static readonly Cell[] Steps = [new(-1, 0), new(1, 0), new(0, -1), new(0, 1)];
    private readonly string[] rows;
    private readonly int w;
    private readonly int h;

    private MaskDetector(string[] rows) => (this.rows, w, h) = (rows, rows[0].Length, rows.Length);

    public static object Detect(string input)
    {
        var lines = input.Trim().Split('\n').Select(row => row.TrimEnd('\r')).ToArray();
        if (lines.Length is < 15 or > 96 || lines[0].Length is < 15 or > 96 || lines.Any(row => row.Length != lines[0].Length))
            throw new FormatException("Expected a rectangular 15–96 cell ASCII mask.");
        if (lines.Any(row => row.Any(c => c is not ('.' or '#'))))
            throw new FormatException("Only '.' and '#' are valid mask cells.");
        return new MaskDetector(lines).Find();
    }

    private bool Open(Cell c) => rows[c.Y][c.X] == '.';

    private bool[,] EnclosedIslands()
    {
        var visited = new bool[w, h];
        var islands = new bool[w, h];
        for (var y = 0; y < h; y++)
        for (var x = 0; x < w; x++)
        {
            var start = new Cell(x, y);
            if (Open(start) || visited[x, y]) continue;
            visited[x, y] = true;
            var queue = new Queue<Cell>();
            queue.Enqueue(start);
            var cells = new List<Cell>();
            while (queue.TryDequeue(out var c))
            {
                cells.Add(c);
                for (var ny = Math.Max(0, c.Y - 1); ny <= Math.Min(h - 1, c.Y + 1); ny++)
                for (var nx = Math.Max(0, c.X - 1); nx <= Math.Min(w - 1, c.X + 1); nx++)
                    if (!visited[nx, ny] && !Open(new(nx, ny)))
                    {
                        visited[nx, ny] = true;
                        queue.Enqueue(new(nx, ny));
                    }
            }
            if (cells.Count < 9) continue;
            var (left, right) = (cells.Min(c => c.X), cells.Max(c => c.X));
            var (top, bottom) = (cells.Min(c => c.Y), cells.Max(c => c.Y));
            if (left > 0 && top > 0 && right + 1 < w && bottom + 1 < h && right - left >= 2 && bottom - top >= 2)
                foreach (var c in cells) islands[c.X, c.Y] = true;
        }
        return islands;
    }

    private static Cell[] Ring(Cell c, int r)
    {
        var ring = new List<Cell>(8 * r);
        for (var x = c.X - r; x < c.X + r; x++) ring.Add(new(x, c.Y - r));
        for (var y = c.Y - r; y < c.Y + r; y++) ring.Add(new(c.X + r, y));
        for (var x = c.X + r; x > c.X - r; x--) ring.Add(new(x, c.Y + r));
        for (var y = c.Y + r; y > c.Y - r; y--) ring.Add(new(c.X - r, y));
        return [.. ring];
    }

    private Cell[] Exits(Cell center, int r, bool[,] islands)
    {
        var (left, top) = (center.X - r, center.Y - r);
        var reached = new bool[r * 2 + 1, r * 2 + 1];
        bool Reached(Cell c) => reached[c.X - left, c.Y - top];
        var queue = new Queue<Cell>();
        queue.Enqueue(center);
        reached[r, r] = true;
        while (queue.TryDequeue(out var c))
            foreach (var delta in Steps)
            {
                var n = new Cell(c.X + delta.X, c.Y + delta.Y);
                if (n.X < left || n.X > center.X + r || n.Y < top || n.Y > center.Y + r) continue;
                if (islands[n.X, n.Y]) return [];
                if (!Reached(n) && Open(n))
                {
                    reached[n.X - left, n.Y - top] = true;
                    queue.Enqueue(n);
                }
            }

        var ring = Ring(center, r);
        var start = Array.FindIndex(ring, c => !Reached(c));
        if (start < 0) return [];
        var exits = new List<Cell>();
        var run = new List<Cell>();
        for (var i = 1; i <= ring.Length; i++)
        {
            var c = ring[(start + i) % ring.Length];
            if (Reached(c)) run.Add(c);
            else
            {
                if (run.Count >= 2 && run.Count <= r) exits.Add(run[run.Count / 2]);
                run.Clear();
            }
        }
        return [.. exits];
    }

    private object Find()
    {
        var r = Math.Clamp((Math.Min(w, h) - 2) / 3, 5, 12);
        var islands = EnclosedIslands();
        var best = int.MaxValue;
        object result = new { type = "unknown", exits = Array.Empty<int[]>() };
        for (var y = r + 1; y < h - r - 1; y++)
        for (var x = r + 1; x < w - r - 1; x++)
        {
            var cell = new Cell(x, y);
            if (!Open(cell)) continue;
            var score = Math.Abs(2 * x + 1 - w) + Math.Abs(2 * y + 1 - h);
            if (score >= best) continue;
            var inner = Exits(cell, r - 2, islands);
            if (inner.Length is < 3 or > 4) continue;
            var outer = Exits(cell, r, islands);
            if (inner.Length != outer.Length) continue;
            double Angle(Cell p) => Math.Atan2(p.Y - y, p.X - x);
            var innerAngles = inner.Select(Angle).ToArray();
            var outerAngles = outer.Select(Angle).ToArray();
            if (!innerAngles.All(a => outerAngles.Count(b => Gap(a, b) < 0.4) == 1)
                || !outerAngles.All(a => innerAngles.Count(b => Gap(a, b) < 0.4) == 1)) continue;
            var through = outerAngles.SelectMany((a, i) => outerAngles.Skip(i + 1).Select(b => Gap(a, b))).Any(gap => gap > 2.7);
            var kind = outer.Length == 4 ? "four-way" : through ? "T" : "three-way";
            best = score;
            result = new { type = kind, center = cell.Coordinates, exits = outer.Select(p => p.Coordinates).ToArray() };
        }
        return result;
    }

    private static double Gap(double a, double b) => Math.Abs(((a - b + Math.PI) % Math.Tau + Math.Tau) % Math.Tau - Math.PI);

    public static string Fixture(string layout) => string.Join("\n", Enumerable.Range(0, 35).Select(y =>
        new string(Enumerable.Range(0, 35).Select(x =>
            (y is >= 15 and <= 19 || (x is >= 15 and <= 19 && (layout == "cross" || layout == "tee" && y >= 17))) ? '.' : '#').ToArray())));
}
