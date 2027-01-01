#!/usr/bin/perl
# File:        view.cgi
# Created:     2026-12-30 09:14, by Mark Storey & Claude
# Modified:    2027-01-02 06:51
# Description: The AWStats report of a domain, drawn by the theme

#
# Meridian for Webmin (https://github.com/ozhelipal-mss/meridian)
# Licensed under MIT
#
# The AWStats report of a domain, drawn by the theme.
#
# Webmin looks in the theme's directory first, so this file answers for
# /virtualmin-awstats/view.cgi. The plugin itself is not changed: its own report
# is used when the Modern look option is off, and is one link away otherwise.
#
use strict;
use warnings;
our (%text, %in, %config, %access);

require './virtualmin-awstats-lib.pl';
&ReadParse();

# Links inside the classic report ask AWStats for more. Anything else in the
# address, such as what Virtualmin's menu adds, does not matter here. The plugin
# answers a request from inside the page with nothing at all, and the page would
# then ask again without end, so such a request always gets the new report.
my $classic = !$ENV{'HTTP_X_REQUESTED_WITH'} &&
	grep { /^(classic|framename|output|update|year|month|day|hour|lang|databasebreak|\w+filter(ex)?)$/ } keys %in;
&load_theme_library();
my $modern = defined(&WebminCore::theme_modern_look) ? &WebminCore::theme_modern_look() :
	     defined(&theme_modern_look) ? &theme_modern_look() : 0;
if ($classic || !$modern) {
	$ENV{'QUERY_STRING'} =~ s/(^|&)classic=1(?=&|$)//;
	%in = ( );
	my $view = "$ENV{'DOCUMENT_ROOT'}/virtualmin-awstats/view.cgi";
	do $view;
	&error("Could not run the classic report : $@") if ($@);
	exit;
	}

require("$ENV{'THEME_ROOT'}/extensions/awstats/awstats-lib.pl");
my $dom = defined($in{'config'}) ? $in{'config'} : '';
$dom =~ s/\0.*$//s;
my $ok = &stats_valid_domain($dom) && &can_domain($dom) &&
	 -r &get_config_file($dom);

if ($in{'format'} && $in{'format'} eq 'json') {
	my $data = $ok ? eval { &stats_report($dom, $in{'period'}) } :
			 { 'error' => $text{'view_ecannot'} };
	$data ||= { 'error' => &stats_reason($@) };
	print "Content-Type: application/json; charset=UTF-8\n";
	print "X-Content-Type-Options: nosniff\n";
	print "Cache-Control: private, no-store\n\n";
	print &stats_json($data);
	exit;
	}

$ok || &error($text{'view_ecannot'});
&ui_print_header(&html_escape($dom), $text{'links_view'}, "", undef, 0, 1);
print "<div id='m-stats' data-config='", &quote_escape($dom, "'"), "' data-base='",
      &get_webprefix(), "/virtualmin-awstats/'>",
      "<noscript><a href='view.cgi?config=", &urlize($dom), "&amp;classic=1'>",
      &html_escape($text{'links_view'}), "</a></noscript></div>\n";
&ui_print_footer("", $text{'index_return'});
