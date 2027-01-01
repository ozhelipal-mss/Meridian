#!/usr/bin/perl
# File:        release.pl
# Created:     2026-12-30 15:04, by Mark Storey & Claude
# Modified:    2027-01-02 06:51
# Description: Describes and signs dist/meridian.wbt.gz in dist/release.txt

# perl release.pl /path/to/private-key.pem : describes and signs dist/meridian.wbt.gz in dist/release.txt
# Run it after "npm run pack". The private key never belongs in this repository.
use strict; use warnings; use FindBin; use Digest::SHA; use MIME::Base64; use File::Temp;
my $key = shift || die "Usage: release.pl /path/to/private-key.pem\n"; my $T = "$FindBin::Bin/.."; my $f = "$T/dist/meridian.wbt.gz";
my $read = sub { open(my $h, "<:raw", $_[0]) || die "$_[0]: $!\n"; local $/; my $x = <$h>; $x };
my %i = $read->("$T/theme.info") =~ /^(\w+)=(.*)$/mg; my $v = "$i{version}-$i{mversion}";
my $in = `tar xOzf '$f' meridian/theme.info`; $in =~ /^mversion=\Q$i{mversion}\E$/m || die "dist holds another version. Run npm run pack first\n";
my ($min) = split(' ', $i{depends}); my (@log, $n);
foreach my $l (split(/\n/, $read->("$T/CHANGELOG.md"))) {
	if ($l =~ /^#### Version (\S+) \((.*)\)/) { last if (++$n > 12); push(@log, "# $1 | $2"); push(@log, ()); }
	elsif ($n && $l =~ /^\* (.*)/) { my $t = $1; $t =~ s/\[([^\]]+)\]\([^)]*\)/$1/g; $t =~ s/[*`]//g; push(@log, "* $t"); }
	}
$log[0] =~ /^# \Q$v\E / || die "CHANGELOG.md does not start with version $v\n";
my ($date) = $log[0] =~ /\| (.*)/;
my $body = join("\n", "Meridian release", "product=meridian", "version=$v", "date=$date", "webmin=$min", "file=meridian.wbt.gz", "size=".(-s $f),
	"sha256=".Digest::SHA->new(256)->addfile($f, "b")->hexdigest, @log)."\n";
my $d = File::Temp->newdir(); open(my $h, ">:raw", "$d/b"); print $h $body; close($h);
system("openssl", "dgst", "-sha256", "-sign", $key, "-out", "$d/s", "$d/b") && die "Could not sign\n";
my $ok = grep { `openssl dgst -sha256 -verify '$_' -signature '$d/s' '$d/b' 2>&1` =~ /^Verified OK/m } glob("$T/extensions/update/keys/*.pem");
$ok || die "The theme has no public key for this private key, so nobody could install it\n";
open($h, ">:raw", "$T/dist/release.txt"); print $h $body, "-----BEGIN SIGNATURE-----\n", encode_base64($read->("$d/s"), "\n"), "-----END SIGNATURE-----\n"; close($h);
print "Signed $v\n";
