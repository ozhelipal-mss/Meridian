#!/usr/bin/perl
# File:        check-risks.pl
# Created:     2026-12-30 16:11, by Mark Storey & Claude
# Modified:    2027-01-02 06:51
# Description: Checks extensions/risk/risks.txt against the Webmin source: every page and every field in it must be there

# Checks extensions/risk/risks.txt against the Webmin source: every page and every
# field in it must be there. Usage: perl tools/check-risks.pl /path/to/webmin
use strict; use warnings;
my $w = shift || die "Usage: $0 /path/to/webmin\n";
my $root = $0 =~ m{^(.*)/tools/} ? $1 : '.';
my (%mod, @m, $n, $bad, %seen, $line, $has); $bad = $n = 0;
my $say = sub { print "risks.txt:$.: $_[0]\n"; $bad++ };
open(my $f, "<", "$root/extensions/risk/risks.txt") || die; <$f>;
while(<$f>) {
	chomp; next if (!/\S/ || /^(?:Created|Modified|Description|Meridian): /i);
	/^([\@><\-+~!\/:?]) (\S.*)$/ || do { &$say("not understood: $_"); next };
	my ($k, $v) = ($1, $2);
	if ($k eq '@') { @m = split(/ /, $v); -d "$w/$_" || &$say("no module $_") foreach (@m); next }
	&$say("words in a language of tags") if ($v =~ /<|>/);
	if ($k eq '>' || $k eq '<') {
		my ($files, $level, $text, $more) = split(/ \| /, $v);
		&$say("level or text is wrong") if (!$text || defined($more) || $level !~ /^(gone|lock|stop|back)$/);
		foreach my $x (split(/,/, $files)) {
			my ($p, $q) = split(/\?/, $x); my $found = 0;
			foreach my $m (@m) {
				next if (!-r "$w/$m/$p"); $found++; $n++;
				&$say("$m/$p twice") if ($seen{"$k$m/$p".($q || '')}++);
				next if (!$q);
				my ($name) = split(/=/, $q);
				open(my $s, "<", "$w/$m/$p"); local $/; my $code = <$s>;
				# The name can come from a list of the page before
				$code =~ /in\{["']?\Q$name\E["']?\}/ || $code =~ /\b\Q$name\E\b/ || &$say("$m/$p does not know $name");
				}
			&$say("$p is in none of @m") if (!$found);
			}
		}
	elsif ($k eq ':') { /^(domain|backup|db|type-domain|type-db|type-device|device|user|zone|bind|ssloff|running)$/ || &$say("no check $_") foreach (split(/ /, $v)) }
	foreach my $l ($v =~ /\]\((\/[^)?]*)/g) { $l =~ s/\{mod\}/$m[0]/; -e "$w$l" || &$say("no page $l") }
	}
print "$n actions, $bad problems\n"; exit($bad ? 1 : 0);
