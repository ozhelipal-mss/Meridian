#!/usr/bin/perl
# File:        attention.cgi
# Created:     2026-12-30 14:34, by Mark Storey & Claude
# Modified:    2027-01-02 06:51
# Description: The answer for "Needs attention" on the dashboard

#
# Meridian for Webmin (https://github.com/ozhelipal-mss/meridian)
# Licensed under MIT
#
# The answer for "Needs attention" on the dashboard. Only reads, and only what
# the person who is signed in may see.
#
use strict;
use warnings;
our ($trust_unknown_referers);
BEGIN { push(@INC, "."); };
use WebminCore;
$trust_unknown_referers = 1;
&init_config();
require("$ENV{'THEME_ROOT'}/extensions/help/help-lib.pl");
require("$ENV{'THEME_ROOT'}/extensions/attention/attention-lib.pl");
my $rv = &attention_all();
print "Content-Type: application/json; charset=UTF-8\n";
print "X-Content-Type-Options: nosniff\n";
print "Cache-Control: private, no-store\n\n";
print &help_json($rv);
