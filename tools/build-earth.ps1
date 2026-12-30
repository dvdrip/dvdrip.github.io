# Makes data/earth.jpg, earth-small.jpg, clouds.jpg and moon.jpg from three NASA pictures. Windows only.
# Save them in one folder as ground.jpg, clouds.jpg and moon.jpg (links in data/README.md), then:
#   powershell -ExecutionPolicy Bypass -File tools/build-earth.ps1 <folder>
param([Parameter(Mandatory)][string]$From)
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System; using System.Drawing; using System.Drawing.Drawing2D; using System.Drawing.Imaging; using System.Runtime.InteropServices;
public static class Pictures {
  // kind 0 keeps the colours, 1 makes it grey
  public static void Make(string from, string to, int w, int h, int kind, long quality) {
    using (var src = new Bitmap(from)) using (var dst = new Bitmap(w, h, PixelFormat.Format24bppRgb)) {
      using (var g = Graphics.FromImage(dst)) using (var wrap = new ImageAttributes()) {
        g.InterpolationMode = InterpolationMode.HighQualityBicubic; g.PixelOffsetMode = PixelOffsetMode.HighQuality;
        wrap.SetWrapMode(WrapMode.TileFlipXY);
        g.DrawImage(src, new Rectangle(0, 0, w, h), 0, 0, src.Width, src.Height, GraphicsUnit.Pixel, wrap);
      }
      if (kind == 1) { Each(dst, (r, g, b) => (r * 54 + g * 183 + b * 19) >> 8); Join(dst); }
      var jpeg = Array.Find(ImageCodecInfo.GetImageEncoders(), c => c.MimeType == "image/jpeg");
      using (var p = new EncoderParameters(1)) { p.Param[0] = new EncoderParameter(Encoder.Quality, quality); dst.Save(to, jpeg, p); }
    }
  }
  // The two ends of the clouds are from different days. Bring them to the same brightness, then let the last few pixels run into each other.
  static void Join(Bitmap b) {
    int w = b.Width, h = b.Height, wide = w / 40, thin = w / 340, tall = w / 400; var a = new double[wide * 2, h]; var gap = new double[h];
    for (int y = 0; y < h; y++) for (int x = 0; x < wide; x++) { a[x, y] = b.GetPixel(x, y).R; a[wide + x, y] = b.GetPixel(w - 1 - x, y).R; }
    for (int y = 0; y < h; y++) { double sum = 0; int n = 0;
      for (int j = Math.Max(0, y - tall); j <= Math.Min(h - 1, y + tall); j++) for (int x = 0; x < tall; x++) { sum += a[wide + x, j] - a[x, j]; n++; }
      gap[y] = sum / n / 2; }
    for (int y = 0; y < h; y++) for (int x = 0; x < wide; x++) {
      double k = 1 - (double)x / wide; k = k * k * (3 - 2 * k); double p = a[x, y] + gap[y] * k, q = a[wide + x, y] - gap[y] * k, m = Math.Max(0, 0.5 * (1 - (double)x / thin));
      int l = Whole(p + (q - p) * m), r = Whole(q + (p - q) * m);
      b.SetPixel(x, y, Color.FromArgb(l, l, l)); b.SetPixel(w - 1 - x, y, Color.FromArgb(r, r, r)); }
  }
  static int Whole(double v) { return (int)Math.Max(0, Math.Min(255, v)); }
  static void Each(Bitmap b, Func<int, int, int, int> f) {
    var d = b.LockBits(new Rectangle(0, 0, b.Width, b.Height), ImageLockMode.ReadWrite, PixelFormat.Format24bppRgb);
    var row = new byte[d.Stride];
    for (int y = 0; y < b.Height; y++) {
      var at = IntPtr.Add(d.Scan0, y * d.Stride); Marshal.Copy(at, row, 0, row.Length);
      for (int x = 0; x < b.Width * 3; x += 3) row[x] = row[x + 1] = row[x + 2] = (byte)f(row[x + 2], row[x + 1], row[x]);
      Marshal.Copy(row, 0, at, row.Length);
    }
    b.UnlockBits(d);
  }
}
'@
$ErrorActionPreference = 'Stop'
foreach ($f in 'ground', 'clouds', 'moon') { if (-not (Test-Path -LiteralPath "$From/$f.jpg")) { throw "$f.jpg is missing from $From" } }
$from = (Resolve-Path -LiteralPath $From).ProviderPath; $to = (Resolve-Path -LiteralPath "$PSScriptRoot/../data").ProviderPath
[Pictures]::Make("$from/ground.jpg", "$to/earth.jpg", 4096, 2048, 0, 80)
[Pictures]::Make("$from/ground.jpg", "$to/earth-small.jpg", 2048, 1024, 0, 80)
[Pictures]::Make("$from/clouds.jpg", "$to/clouds.jpg", 2048, 1024, 1, 72)
[Pictures]::Make("$from/moon.jpg", "$to/moon.jpg", 1024, 512, 0, 80)
