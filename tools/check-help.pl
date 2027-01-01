#!/usr/bin/perl
# File:        check-help.pl
# Created:     2026-12-30 10:55, by Mark Storey & Claude
# Modified:    2027-01-02 06:52
# Description: Checks that every page and link that the guides name exists

# perl check-help.pl /path/to/webmin : every page and link the guides name must exist
use strict; use warnings; use FindBin;
my $W = shift || die "Usage: check-help.pl /path/to/webmin\n"; my $T = "$FindBin::Bin/.."; $ENV{'THEME_ROOT'} = $T;
require "$T/extensions/help/help-lib.pl";
# Outside of Webmin, every module that is there counts as one that can be opened
sub module_root_directory { return "$W/$_[0]"; }
sub foreign_available { return 1; }
our @root_directories = ($W);
my $bad = 0; my (%has, $pages);
my $is = sub { my ($m, $f) = @_; return -r "$W/$m/$f" || $m eq '_' && (-r "$W/$f" || -r "$T/$f") };
foreach my $n ('webmin', 'virtualmin', 'start', 'more-servers', 'more-system', 'more-network', 'pages-virtualmin', 'pages-web', 'pages-mail', 'pages-system', 'pages-more', 'pages-servers', 'pages-other', 'pages-last', sort grep { s/^\Q$W\E\/// } map { my $x = $_; $x } glob("$W/*/help/guide.txt")) {
	my $file = $n =~ /\// ? "$W/$n" : "$T/extensions/help/$n.txt";
	my $g = &help_guides($n =~ /\// ? $file : $n);
	foreach my $m (sort keys %{$g->{'mods'}}) {
		$has{$m} = 1; my $x = $g->{'mods'}->{$m};
		if ($m ne '_' && !-d "$W/$m") { print "not here: $m\n"; next; }
		foreach my $p (@{$x->{'pages'}}) { foreach my $f (@{$p->{'files'}}) { $pages++; (my $b = $f) =~ s/\?.*//; if (!&$is($m, $b)) { print "NO PAGE $m/$b\n"; $bad++; } } }
		}
	# A comment in the middle of a guide would be shown as a guide of its own
	foreach my $j (@{$g->{'tasks'}}) { if (!$j->{'title'} || !$j->{'icon'}) { print "NOT A GUIDE $n: $j->{'id'}\n"; $bad++; } }
	open(my $fh, "<", $file); my $i = 0;
	while(<$fh>) { $i++; while(/\]\(([^)]+)\)/g) { my $u = $1; $u =~ s/\?.*//; $u =~ s/\/$/\/index.cgi/; if (!-r "$W$u" && !-r "$T$u") { print "NO LINK $n:$i $u\n"; $bad++; } } }
	}
# Every module needs help of substance: words explained, jobs in steps, and what can go wrong
my ($all) = &help_all_guides();
foreach my $m (sort keys %$all) {
	next if ($m eq '_'); my $g = $all->{$m}; my $w = 0;
	foreach my $t ($g->{'what'}, @{$g->{'do'}}, @{$g->{'care'}}, (map { @$_ } @{$g->{'terms'}}, @{$g->{'fixes'}}), map { ($_->{'title'}, @{$_->{'steps'}}) } @{$g->{'jobs'}}) { my @w = split(' ', $t || ''); $w += @w; }
	foreach my $r (@{$g->{'terms'}}, @{$g->{'fixes'}}, map { (@{$_->{'terms'}}, @{$_->{'fixes'}}) } @{$g->{'pages'}}) { if (@$r != 2) { print "HALF A LINE $m: $r->[0]\n"; $bad++; } }
	foreach my $j (@{$g->{'jobs'}}, map { @{$_->{'jobs'}} } @{$g->{'pages'}}) { if (!@{$j->{'steps'}}) { print "NO STEPS $m: $j->{'title'}\n"; $bad++; } }
	if ($w < 60 || !@{$g->{'terms'}} || !@{$g->{'jobs'}}) { print "THIN $m ($w words)\n"; $bad++; }
	}
foreach my $i (glob("$W/*/module.info")) { my ($m) = $i =~ /([^\/]+)\/module\.info$/; if (!$has{$m}) { print "NO GUIDE $m\n"; $bad++; } }
# The texts for the "?" beside fields: a module that exists, one text for each name
my (%own, $names); open(my $ff, "<", "$T/extensions/help/fields.txt"); <$ff>;
while(<$ff>) {
	if (/^\@ (.+)/) { $own{$_} = 1 foreach (split(' ', $1)); }
	elsif (/^(?:Created|Modified|Description|Meridian): /i) { next; }
	elsif (/\S/ && !/^\* \S.* \| \S.*[.*]$/) { print "HALF A LINE fields.txt:$. $_"; $bad++; }
	}
foreach my $m (sort keys %own) {
	if ($m ne '_' && !-d "$W/$m") { print "NO MODULE $m in fields.txt\n"; $bad++; }
	my %n; foreach my $x (map { @{$_->[0]} } &help_fields($m)) { $names++; if ($n{lc($x)}++) { print "TWICE fields.txt $m: $x\n"; $bad++; } }
	}
print "$names fields\n";
open(my $dh, "<", "$T/extensions/help/docs.txt");
while(<$dh>) {
	next if (/^(?:#|$)/); my ($m, $f) = /^([\w\-]+)(?:\/([\w\-]+\.cgi))? [wv]:\S*$/;
	if (!$m || !-d "$W/$m" || $f && !-r "$W/$m/$f") { print "NO DOCS PAGE $_"; $bad++; }
	}
print "$pages pages, ", scalar(keys %has), " modules, $bad problems\n"; exit($bad ? 1 : 0);
