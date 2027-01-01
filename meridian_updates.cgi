#!/usr/bin/perl
# File:        meridian_updates.cgi
# Created:     2026-12-30 15:04, by Mark Storey & Claude
# Modified:    2027-01-02 06:51
# Description: Updates of the theme

#
# Meridian for Webmin (https://github.com/ozhelipal-mss/meridian)
# Licensed under MIT
#
# Updates of the theme. Anything that changes something is only taken as a POST
# from a page of this panel.
#
use strict;
use warnings;
our (%in, $trust_unknown_referers);
BEGIN { push(@INC, "."); };
use WebminCore;
my $post = ($ENV{'REQUEST_METHOD'} || '') eq 'POST';
$trust_unknown_referers = 1 if (!$post);
&init_config();
&ReadParse();
require("$ENV{'THEME_ROOT'}/extensions/help/help-lib.pl");
require("$ENV{'THEME_ROOT'}/extensions/update/update-lib.pl");
foreach my $k (keys %in) { $in{$k} =~ s/\0.*$//s; }

# The theme itself opens pages by POST too, so that alone does not say it
$post = 0 if (!$in{'action'});
my $no = &update_can();
if ($post || ($in{'format'} || '') eq 'json') {
	my $rv;
	if ($no) { $rv = { 'no' => $no }; }
	elsif ($post) {
		my $do = $in{'action'} || '';
		my $err;
		# A form on another site cannot send this header
		if (($ENV{'HTTP_X_REQUESTED_WITH'} || '') ne 'XMLHttpRequest') { $err = 'This was not asked from the page itself.'; }
		elsif ($do eq 'check') { $err = &update_check(); }
		elsif ($do eq 'install') { my $v = $in{'version'} || ''; $err = &update_alone(sub { &update_install($v) }); }
		elsif ($do eq 'back') { $err = &update_alone(\&update_back); }
		elsif ($do eq 'daily') {
			my $s = &update_state();
			if ($in{'on'}) { delete($s->{'off'}); } else { $s->{'off'} = 1; }
			&update_save($s);
			}
		else { $err = 'Nothing was asked.'; }
		$rv = { 'failed' => $err, 'status' => &update_status() };
		}
	else { $rv = { 'status' => &update_status() }; }
	print "Content-Type: application/json; charset=UTF-8\n";
	print "X-Content-Type-Options: nosniff\n";
	print "Cache-Control: private, no-store\n\n";
	print &help_json($rv);
	exit;
	}

&ui_print_header(undef, "Meridian Updates", "", undef, 0, 1);
print "<div id='m-updates'><noscript>This page needs JavaScript. You can also install a new version under Webmin Configuration, Webmin Themes.</noscript></div>\n";
&ui_print_footer();
