#!/usr/bin/perl
# File:        domain_health.cgi
# Created:     2026-12-30 15:27, by Mark Storey & Claude
# Modified:    2027-01-02 06:51
# Description: The health check of the domains

#
# Meridian for Webmin (https://github.com/ozhelipal-mss/meridian)
# Licensed under MIT
#
# The health check of the domains. It reads and asks, and changes nothing but
# the note of how the last check went.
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
require("$ENV{'THEME_ROOT'}/extensions/health/health-lib.pl");
foreach my $k (keys %in) { $in{$k} =~ s/\0.*$//s; }

# The theme itself opens pages by POST too, so that alone does not say it
$post = 0 if (!$in{'check'});
if ($post || ($in{'format'} || '') eq 'json') {
	my $rv;
	my ($x, $no) = &health_can($post ? $in{'dom'} || '' : undef);
	if ($no) { $rv = { 'no' => $no }; }
	# A check asks other servers, so another site must not be able to start one
	elsif ($post && ($ENV{'HTTP_X_REQUESTED_WITH'} || '') ne 'XMLHttpRequest') { $rv = { 'no' => 'This was not asked from the page itself.' }; }
	elsif ($post) { $rv = &health_check($x); }
	else { $rv = { 'domains' => &health_list() }; }
	print "Content-Type: application/json; charset=UTF-8\n";
	print "X-Content-Type-Options: nosniff\n";
	print "Cache-Control: private, no-store\n\n";
	print &help_json($rv);
	exit;
	}

my ($x, $no) = &health_can($in{'dom'});
&ui_print_header($x ? &attention_domain_name($x) : undef, "Domain Health", "", undef, 0, 1);
print "<div id='m-health'".($x ? " data-dom='".&html_escape($x->{'id'})."' data-name='".&html_escape(&attention_domain_name($x))."'" : '').">".
      ($no ? &html_escape($no) : '')."<noscript>This page needs JavaScript.</noscript></div>\n";
&ui_print_footer();
