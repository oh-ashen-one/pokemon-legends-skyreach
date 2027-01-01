#!/usr/bin/perl
# Tiny local web server for machines without Node or Python. Perl ships with macOS and most Linux systems.
use strict; use warnings; use IO::Socket::INET; use File::Basename; use Cwd 'abs_path';
my $root = abs_path(dirname(abs_path($0)) . '/..'); my $port = $ARGV[0] || 8765;
my %T = (html => 'text/html; charset=utf-8', js => 'text/javascript', css => 'text/css', json => 'application/json', glb => 'model/gltf-binary', png => 'image/png', jpg => 'image/jpeg', webp => 'image/webp', mp3 => 'audio/mpeg', ogg => 'audio/ogg', wav => 'audio/wav', woff2 => 'font/woff2', svg => 'image/svg+xml', wasm => 'application/wasm');
my $srv = IO::Socket::INET->new(LocalAddr => '127.0.0.1', LocalPort => $port, Listen => 128, ReuseAddr => 1) or die "Port $port is in use. Try: ./start.sh 8766\n";
$| = 1; print "Pokemon Legends: Skyreach is running at http://localhost:$port\nKeep this window open while you play.\n";
$SIG{CHLD} = 'IGNORE'; $SIG{PIPE} = 'IGNORE';
while (my $c = $srv->accept) {
  my $pid = fork; if ($pid) { close $c; next; }
  eval { local $SIG{ALRM} = sub { die "timeout\n" }; alarm 20;
    my $req = <$c> // ''; while (my $h = <$c>) { last if $h =~ /^\r?\n$/; }
    my ($m, $p) = $req =~ /^(\w+)\s+(\S+)/ or die "bad\n"; $p =~ s/[?#].*//; $p =~ s/%([0-9a-fA-F]{2})/chr(hex $1)/ge; $p .= 'index.html' if $p =~ m{/$};
    my $f = "$root$p";
    if ($p =~ /\.\./ || $p !~ m{^/(index\.html|assets/)} || !-f $f) { print $c "HTTP/1.0 404 Not Found\r\nContent-Length: 0\r\n\r\n"; }
    else { open my $fh, '<:raw', $f or die; my ($e) = $f =~ /\.(\w+)$/; print $c "HTTP/1.0 200 OK\r\nContent-Type: " . ($T{lc($e // '')} // 'application/octet-stream') . "\r\nContent-Length: " . (-s $f) . "\r\nCache-Control: no-cache\r\n\r\n";
      if ($m ne 'HEAD') { my $b; while (read $fh, $b, 65536) { print $c $b or last; } } } };
  close $c; exit 0 if defined $pid;
}
