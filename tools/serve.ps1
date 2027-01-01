# Tiny local web server using the PowerShell built into Windows.
param([int]$Port = 8765)
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$types = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript'; '.css'='text/css'; '.json'='application/json'; '.glb'='model/gltf-binary'; '.png'='image/png'; '.jpg'='image/jpeg'; '.webp'='image/webp'; '.mp3'='audio/mpeg'; '.ogg'='audio/ogg'; '.wav'='audio/wav'; '.woff2'='font/woff2'; '.svg'='image/svg+xml'; '.wasm'='application/wasm' }
$l = New-Object System.Net.HttpListener; $l.Prefixes.Add("http://localhost:$Port/"); $l.Start()
Write-Host "Pokemon Legends: Skyreach is running at http://localhost:$Port"; Write-Host 'Keep this window open while you play.'
Start-Process "http://localhost:$Port/"
while ($l.IsListening) {
  $c = $l.GetContext(); $r = $c.Response
  try {
    $p = [Uri]::UnescapeDataString($c.Request.Url.AbsolutePath); if ($p.EndsWith('/')) { $p += 'index.html' }
    $f = Join-Path $root $p.TrimStart('/')
    if ($p.Contains('..') -or -not ($p -eq '/index.html' -or $p.StartsWith('/assets/')) -or -not (Test-Path -LiteralPath $f -PathType Leaf)) { $r.StatusCode = 404 }
    else { $b = [IO.File]::ReadAllBytes($f); $t = $types[[IO.Path]::GetExtension($f).ToLower()]; if (-not $t) { $t = 'application/octet-stream' }
      $r.ContentType = $t; $r.ContentLength64 = $b.Length; $r.Headers.Add('Cache-Control', 'no-cache'); if ($c.Request.HttpMethod -ne 'HEAD') { $r.OutputStream.Write($b, 0, $b.Length) } }
  } catch {} finally { try { $r.Close() } catch {} }
}
