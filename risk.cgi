#!/usr/bin/perl
# File:        risk.cgi
# Created:     2026-12-30 16:11, by Mark Storey & Claude
# Modified:    2027-01-02 06:51
# Description: Tells what a risky action would do

#
# Meridian for Webmin (https://github.com/ozhelipal-mss/meridian)
# Licensed under MIT
#
# Tells what a risky action would do. It reads, and changes nothing.
#
use strict;
use warnings;
our (%in);
BEGIN { push(@INC, "."); };
use WebminCore;
&init_config();
&ReadParse();
require("$ENV{'THEME_ROOT'}/extensions/risk/risk-lib.pl");
my $rv = { 'none' => 1 };
if (($ENV{'HTTP_X_REQUESTED_WITH'} || '') eq 'XMLHttpRequest' && ($in{'risk'} || '') =~ /^\/([\w\-]+)\/([\w\-]+\.cgi)$/) {
	my ($m, $file) = ($1, $2);
	my %sent;
	foreach my $k (keys %in) { push(@{$sent{$1}}, split(/\0/, $in{$k}, -1)) if ($k =~ /^f_(\w+)$/); }
	$rv = &risk_tell($m, $file, ($in{'kind'} || '') eq 'ask' ? 'ask' : 'told', \%sent);
	}
print "Content-Type: application/json; charset=UTF-8\n";
print "X-Content-Type-Options: nosniff\n";
print "Cache-Control: private, no-store\n\n";
print &help_json($rv);
