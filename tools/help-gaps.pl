#!/usr/bin/perl
# File:        help-gaps.pl
# Created:     2026-12-30 13:05, by Mark Storey & Claude
# Modified:    2027-01-02 06:51
# Description: Lists the pages that have no guide of their own

# perl help-gaps.pl /path/to/webmin [module] : pages a person can open that have no guide of their own
use strict; use warnings; use FindBin;
my $W = shift || die "Usage: help-gaps.pl /path/to/webmin [module]\n"; my $only = shift;
my $T = "$FindBin::Bin/.."; $ENV{'THEME_ROOT'} = $T; require "$T/extensions/help/help-lib.pl";
my ($all) = &help_all_guides(); my ($n, $have, %gap) = (0, 0);
foreach my $i (sort glob("$W/*/module.info")) {
	my ($m) = $i =~ /([^\/]+)\/module\.info$/; next if ($only && $m ne $only);
	my %in; foreach my $p (@{$all->{$m}->{'pages'}}) { foreach my $f (@{$p->{'files'}}) { (my $b = $f) =~ s/\?.*//; $in{$b} = 1; } }
	my %t; if (open(my $l, "<", "$W/$m/lang/en")) { while(<$l>) { chomp; $t{$1} = $2 if (/^([^=]+)=(.*)/); } }
	foreach my $c (sort glob("$W/$m/*.cgi")) {
		my ($f) = $c =~ /([^\/]+)$/; open(my $h, "<", $c) || next; my $s = join('', <$h>);
		# Pages to read or fill in, also when their form is built elsewhere, but not
		# those that only do something : they say so in a line and offer the way back
		next if ($s !~ /ui_print_header/ || $f eq 'index.cgi');
		next if ($s !~ /ui_form_start|ui_columns_start|ui_table_start|ui_form_columns|<form/ && $f =~ /^(save|delete|start|stop|restart|apply|mass|create|down|up|kill|move)/);
		 $n++; if ($in{$f}) { $have++; next; }
		my ($k) = $s =~ /ui_print_header\([^;]*?\$text\{['"]?(\w+)/s; push(@{$gap{$m}}, [ $f, $t{$k || ''} || '' ]);
		}
	}
print "$have of $n pages have a guide\n";
foreach my $m (sort { @{$gap{$b}} <=> @{$gap{$a}} } keys %gap) { print "\n$m (", scalar(@{$gap{$m}}), "): ", join(' ; ', map { "$_->[0]=$_->[1]" } @{$gap{$m}}); }
print "\n";
