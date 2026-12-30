# Cuts NASA's 21600 x 10800 picture of Earth into the 128 pieces in data/ground, used close to the ground. Windows only.
# Save the picture (link in data/README.md), then:
#   powershell -ExecutionPolicy Bypass -File tools/build-ground.ps1 <picture>
param([Parameter(Mandatory)][string]$Picture)
$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System; using System.Drawing; using System.Drawing.Drawing2D; using System.Drawing.Imaging;
public static class Pieces {
  // Each piece is 1024 pixels wide: 1022 of its own and one from the neighbour on every side, so the joins don't show.
  public static void Cut(string from, string to, int across, int down) {
    var jpeg = Array.Find(ImageCodecInfo.GetImageEncoders(), c => c.MimeType == "image/jpeg");
    using (var file = new Bitmap(from)) using (var src = file.Clone(new Rectangle(0, 0, file.Width, file.Height), PixelFormat.Format24bppRgb))
    using (var dst = new Bitmap(1024, 1024, PixelFormat.Format24bppRgb)) using (var g = Graphics.FromImage(dst)) using (var wrap = new ImageAttributes()) {
      g.InterpolationMode = InterpolationMode.HighQualityBicubic; g.PixelOffsetMode = PixelOffsetMode.HighQuality;
      wrap.SetWrapMode(WrapMode.TileFlipXY);
      float w = (float)src.Width / across, h = (float)src.Height / down, x = w / 1022, y = h / 1022;
      for (int row = 0; row < down; row++) for (int col = 0; col < across; col++) {
        g.DrawImage(src, new Rectangle(0, 0, 1024, 1024), col * w - x, row * h - y, w + 2 * x, h + 2 * y, GraphicsUnit.Pixel, wrap);
        using (var p = new EncoderParameters(1)) { p.Param[0] = new EncoderParameter(Encoder.Quality, 78L); dst.Save(to + "/" + row + "-" + col + ".jpg", jpeg, p); }
      }
    }
  }
}
'@
$to = (New-Item -ItemType Directory -Force "$PSScriptRoot/../data/ground").FullName
[Pieces]::Cut((Resolve-Path -LiteralPath $Picture).Path, $to, 16, 8)
