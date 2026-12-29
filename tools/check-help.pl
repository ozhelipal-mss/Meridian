#!/usr/bin/perl
# perl check-help.pl /path/to/webmin : every page and link the guides name must exist
use strict; use warnings; use FindBin;
my $W = shift || die "Usage: check-help.pl /path/to/webmin\n"; my $T = "$FindBin::Bin/.."; $ENV{'THEME_ROOT'} = $T;
require "$T/extensions/help/help-lib.pl"; my $bad = 0; my (%has, $pages);
my $is = sub { my ($m, $f) = @_; return -r "$W/$m/$f" || $m eq '_' && (-r "$W/$f" || -r "$T/$f") };
foreach my $n ('webmin', 'virtualmin', 'start') {
	my $g = &help_guides($n);
	foreach my $m (sort keys %{$g->{'mods'}}) {
		$has{$m} = 1; my $x = $g->{'mods'}->{$m};
		if ($m ne '_' && !-d "$W/$m") { print "not here: $m\n"; next; }
		foreach my $p (@{$x->{'pages'}}) { foreach my $f (@{$p->{'files'}}) { $pages++; (my $b = $f) =~ s/\?.*//; if (!&$is($m, $b)) { print "NO PAGE $m/$b\n"; $bad++; } } }
		}
	open(my $fh, "<", "$T/extensions/help/$n.txt"); my $i = 0;
	while(<$fh>) { $i++; while(/\]\(([^)]+)\)/g) { my $u = $1; $u =~ s/\?.*//; $u =~ s/\/$/\/index.cgi/; if (!-r "$W$u" && !-r "$T$u") { print "NO LINK $n:$i $u\n"; $bad++; } } }
	}
foreach my $i (glob("$W/*/module.info")) { my ($m) = $i =~ /([^\/]+)\/module\.info$/; if (!$has{$m}) { print "NO GUIDE $m\n"; $bad++; } }
print "$pages pages, ", scalar(keys %has), " modules, $bad problems\n"; exit($bad ? 1 : 0);
