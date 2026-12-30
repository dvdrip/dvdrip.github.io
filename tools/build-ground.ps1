# Makes the sharp pieces used close to Earth: data/ground, data/clouds and data/lights, and data/lights.jpg. Windows only.
# Save four pictures in one folder as ground.jpg, cloudy.jpg, clear.jpg and night.jpg (links in data/README.md), then:
#   powershell -ExecutionPolicy Bypass -File tools/build-ground.ps1 <folder>
param([Parameter(Mandatory)][string]$From)
$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System; using System.Drawing; using System.Drawing.Drawing2D; using System.Drawing.Imaging; using System.Runtime.InteropServices; using System.Threading.Tasks;
public static class Pieces {
  const PixelFormat RGB = PixelFormat.Format24bppRgb;
  public static Bitmap Load(string from) { using (var f = new Bitmap(from)) return f.Clone(new Rectangle(0, 0, f.Width, f.Height), RGB); }
  static byte[] Read(Bitmap b) { var d = b.LockBits(new Rectangle(0, 0, b.Width, b.Height), ImageLockMode.ReadOnly, RGB); var a = new byte[d.Stride * b.Height]; Marshal.Copy(d.Scan0, a, 0, a.Length); b.UnlockBits(d); return a; }
  static void Write(Bitmap b, byte[] a) { var d = b.LockBits(new Rectangle(0, 0, b.Width, b.Height), ImageLockMode.WriteOnly, RGB); Marshal.Copy(a, 0, d.Scan0, a.Length); b.UnlockBits(d); }
  static int Stride(int w) { return (w * 3 + 3) / 4 * 4; }
  static void Draw(Bitmap src, Bitmap dst, float x, float y, float w, float h) {
    using (var g = Graphics.FromImage(dst)) using (var wrap = new ImageAttributes()) {
      g.InterpolationMode = InterpolationMode.HighQualityBicubic; g.PixelOffsetMode = PixelOffsetMode.HighQuality; wrap.SetWrapMode(WrapMode.TileFlipXY);
      g.DrawImage(src, new Rectangle(0, 0, dst.Width, dst.Height), x, y, w, h, GraphicsUnit.Pixel, wrap);
    }
  }
  static Bitmap Sized(Bitmap src, int w, int h) { var d = new Bitmap(w, h, RGB); Draw(src, d, 0, 0, src.Width, src.Height); return d; }
  static void Save(Bitmap b, string to, long quality) {
    var jpeg = Array.Find(ImageCodecInfo.GetImageEncoders(), c => c.MimeType == "image/jpeg");
    using (var p = new EncoderParameters(1)) { p.Param[0] = new EncoderParameter(Encoder.Quality, quality); b.Save(to, jpeg, p); }
  }
  public static void Small(Bitmap src, string to) { using (var s = Sized(src, 2048, 1024)) Save(s, to, 72); }
  // Each piece is 1024 pixels wide: 1022 of its own and one from the neighbour on every side, so the joins don't show.
  public static void Cut(Bitmap src, string to, int across, int down, long quality) {
    using (var dst = new Bitmap(1024, 1024, RGB)) {
      float w = (float)src.Width / across, h = (float)src.Height / down, x = w / 1022, y = h / 1022;
      for (int row = 0; row < down; row++) for (int col = 0; col < across; col++) {
        Draw(src, dst, col * w - x, row * h - y, w + 2 * x, h + 2 * y);
        Save(dst, to + "/" + row + "-" + col + ".jpg", quality);
      }
    }
  }
  // City lights are yellowish. The moonlit ground and snow around them are bluish, and go.
  public static Bitmap Lights(string from) {
    var b = Load(from); int w = b.Width, s = Stride(w); var a = Read(b);
    Parallel.For(0, b.Height, y => { for (int i = y * s, end = i + w * 3; i < end; i += 3) {
      double v = (Math.Min(a[i + 2], a[i + 1]) - 58) * 1.5 * Math.Max(0, Math.Min(1, (a[i + 2] - a[i] + 14) / 12.0));
      a[i] = a[i + 1] = a[i + 2] = (byte)Math.Max(0, Math.Min(255, v)); } });
    Write(b, a); return b;
  }
  // The two ends of the clouds are from different days. Bring them to the same brightness, then let the last few pixels run into each other.
  static void Join(byte[] a, int w, int h, int s) {
    int wide = w / 40, thin = w / 340, tall = w / 400; var gap = new double[h];
    for (int y = 0; y < h; y++) { double sum = 0; int n = 0;
      for (int j = Math.Max(0, y - tall); j <= Math.Min(h - 1, y + tall); j++) for (int x = 0; x < tall; x++) { sum += a[j * s + (w - 1 - x) * 3] - a[j * s + x * 3]; n++; }
      gap[y] = sum / n / 2; }
    Parallel.For(0, h, y => {
      for (int x = 0; x < wide; x++) { double k = 1 - (double)x / wide; k = k * k * (3 - 2 * k); Put(a, y * s + x * 3, a[y * s + x * 3] + gap[y] * k); Put(a, y * s + (w - 1 - x) * 3, a[y * s + (w - 1 - x) * 3] - gap[y] * k); }
      for (int x = 0; x < thin; x++) { int l = y * s + x * 3, r = y * s + (w - 1 - x) * 3; double k = 0.5 * (1 - (double)x / thin), p = a[l], q = a[r]; Put(a, l, p + (q - p) * k); Put(a, r, q + (p - q) * k); }
    });
  }
  static void Put(byte[] a, int i, double v) { a[i] = a[i + 1] = a[i + 2] = (byte)Math.Max(0, Math.Min(255, v)); }
  // The clouds are what the cloudy picture has over the clear one. The small picture of the clouds alone says
  // how much there should be in each spot, so that bright sand and ice are not taken for cloud.
  public static Bitmap Clouds(string cloudy, string clear, string small) {
    using (var with = Load(cloudy)) using (var bare = Load(clear)) using (var few = Load(small)) {
      int w = with.Width, h = with.Height, s = Stride(w); byte[] a = Read(with), b = Read(bare);
      Parallel.For(0, h, y => { for (int i = y * s, end = i + w * 3; i < end; i += 3) {
        double v = 1;
        for (int c = 0; c < 3; c++) v = Math.Min(v, (a[i + c] - b[i + c]) / (255.0 - Math.Min((int)b[i + c], 235)));
        a[i] = a[i + 1] = a[i + 2] = (byte)(255 * Math.Max(0, Math.Min(1, v))); } });
      Write(with, a);
      // Over snow and ice the two pictures are nearly the same white, so there is nothing to compare. Use the smaller picture there, and a little way round it.
      var i1 = new byte[a.Length];
      Parallel.For(0, h, y => { for (int i = y * s, end = i + w * 3; i < end; i += 3)
        i1[i] = i1[i + 1] = i1[i + 2] = (byte)Math.Max(0, Math.Min(255, (Math.Min(b[i], Math.Min(b[i + 1], b[i + 2])) - 125) * 5)); });
      byte[] ice; using (var white = new Bitmap(w, h, RGB)) { Write(white, i1); using (var tiny = Sized(white, w / 32, h / 32)) using (var wide = Sized(tiny, w, h)) ice = Read(wide); }
      using (var less = Sized(with, few.Width, few.Height)) using (var soft = Sized(less, w, h)) using (var much = Sized(few, w, h)) {
        byte[] m = Read(soft), g = Read(much);
        Parallel.For(0, h, y => { for (int i = y * s, end = i + w * 3; i < end; i += 3) {
          double v = g[i + 1] * Math.Min(2.5, (a[i] + 14.0) / (m[i] + 14.0));
          v += (g[i + 1] - v) * Math.Min(1, ice[i] / 50.0);
          a[i] = a[i + 1] = a[i + 2] = (byte)Math.Max(0, Math.Min(255, v)); } });
      }
      Join(a, w, h, s);
      var o = new Bitmap(w, h, RGB); Write(o, a); return o;
    }
  }
}
'@
foreach ($f in 'ground', 'cloudy', 'clear', 'night') { if (-not (Test-Path -LiteralPath "$From/$f.jpg")) { throw "$f.jpg is missing from $From" } }
$from = (Resolve-Path -LiteralPath $From).ProviderPath; $data = (Resolve-Path -LiteralPath "$PSScriptRoot/../data").ProviderPath
foreach ($d in 'ground', 'clouds', 'lights') { $null = New-Item -ItemType Directory -Force "$data/$d" }
$b = [Pieces]::Load("$from/ground.jpg"); [Pieces]::Cut($b, "$data/ground", 16, 8, 78); $b.Dispose()
$b = [Pieces]::Clouds("$from/cloudy.jpg", "$from/clear.jpg", "$data/clouds.jpg"); [Pieces]::Cut($b, "$data/clouds", 8, 4, 66); $b.Dispose()
$b = [Pieces]::Lights("$from/night.jpg"); [Pieces]::Small($b, "$data/lights.jpg"); [Pieces]::Cut($b, "$data/lights", 16, 8, 74); $b.Dispose()
