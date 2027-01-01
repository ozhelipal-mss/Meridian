#!/usr/bin/perl
# File:        help_center.cgi
# Created:     2026-12-30 10:55, by Mark Storey & Claude
# Modified:    2027-01-02 06:51
# Description: The Help Center, and the answers for the Help panel

#
# Meridian for Webmin (https://github.com/ozhelipal-mss/meridian)
# Licensed under MIT
#
# The Help Center, and the answers for the Help panel. Only reads, and only
# about modules that the person who is signed in may open.
#
use strict;
use warnings;
our (%in, %gconfig, $trust_unknown_referers);
BEGIN { push(@INC, "."); };
use WebminCore;
$trust_unknown_referers = 1;
&init_config();
&ReadParse();
require("$ENV{'THEME_ROOT'}/extensions/help/help-lib.pl");
foreach my $k (keys %in) { $in{$k} =~ s/\0.*$//s; }

if ($in{'format'} && $in{'format'} eq 'json') {
	my $rv = defined($in{'page'}) ? &help_for_page($in{'page'}) :
		 defined($in{'fields'}) ? &help_for_fields($in{'fields'}) :
		 defined($in{'mod'}) ? &help_for_module($in{'mod'}) :
		 defined($in{'q'}) ? &help_search(substr($in{'q'}, 0, 200)) :
		 { 'tasks' => [ map { &help_guide_out($_) } &help_tasks() ],
		   'mods' => [ &help_modules() ] };
	print "Content-Type: application/json; charset=UTF-8\n";
	print "X-Content-Type-Options: nosniff\n";
	print "Cache-Control: private, no-store\n\n";
	print &help_json($rv);
	exit;
	}

&ui_print_header(undef, "Help Center", "", undef, 0, 1);
print "<div id='m-help-center'><noscript><a href='help/'>Webmin Help</a></noscript></div>\n";
&ui_print_footer();
