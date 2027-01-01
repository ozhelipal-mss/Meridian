#!/usr/bin/perl
# File:        header.pl
# Created:     2027-01-02 06:51, by Mark Storey & Claude
# Modified:    2027-01-02 06:51
# Description: Gives every new or changed file of ours its header, or puts the time of the change in it

# Gives every new or changed file of ours its header, or puts the time of the change in it. Run before each commit
# Usage: perl tools/header.pl [file ...]. Without files it takes what git calls new or changed.
# In the help texts a # begins a guide, so there the header has plain lines
# Files of Authentic Theme and of others keep their own notice, and never get this header. Neither do files that
# are made by npm run build, and files that cannot hold a comment.
use strict;
use warnings;
use POSIX ();
$ENV{'TZ'} = 'Australia/Melbourne';
POSIX::tzset();
my $BY = 'Mark Storey & Claude';
my ($top) = `git rev-parse --show-toplevel` =~ /(.+)/;
chdir($top) || die "Not in the repository\n";
my @f = @ARGV ? @ARGV : map { /^(?!.?D).. (.*)$/ ? $1 : ( ) } split(/\n/, `git status --porcelain -uall`);
my $now = POSIX::strftime('%Y-%m-%d %H:%M', localtime());
foreach my $f (@f) {
	next if (!-f $f || -l $f || &theirs($f));
	my ($name) = $f =~ m{([^/]+)$};
	my $kind = $f =~ m{/(?:guide|fields|risks|start|webmin|virtualmin|more-\w+|pages-\w+)\.txt$} ? 'help' : $name =~ /\.(?:pl|cgi|sh|py|txt|info)$/ ? '#' : $name =~ /\.(?:js|css|php)$/ ? '*' : $name =~ /\.(?:md|html)$/ ? '<' : next;
	open(my $h, '<', $f) || die "$f: $!\n";
	local $/;
	my $t = <$h>;
	close($h);
	if ($t =~ s/\A((?:.*\n){1,5}?.{0,3}Modified: +)\d{4}-\d\d-\d\d \d\d:\d\d/$1$now/) { }
	else {
		my ($made) = `git log --follow --diff-filter=A --format=%at -- "$f"` =~ /(\d+)\s*$/;
		my $born = $made ? POSIX::strftime('%Y-%m-%d %H:%M', localtime($made)) : $now;
		# What the file says about itself already
		my ($d) = $name eq 'CREDITS.md' ? 'Who made what Meridian is built on' : &says(\$t);
		if (!defined($d) || $d eq '') { $d = $name; print "Write a description in $f\n"; }
		$t =~ s/\A# // if ($kind eq 'help');	# What is left of the comment that was there
		my @l = ("File:        $name", "Created:     $born, by $BY", "Modified:    $now", "Description: $d");
		my $x = $kind eq 'help' ? join('', map { "$_\n" } @l)."\n" : $kind eq '#' ? join('', map { "# $_\n" } @l)."\n" : $kind eq '*' ? "/*\n".join('', map { "   $_\n" } @l)."*/\n" : "<!--\n".join('', map { "   $_\n" } @l)."-->\n\n";
		if ($t =~ /\A#!/) { $t =~ s/\A(#!.*\n)/$1$x/; }
		elsif ($name =~ /\.php$/) { $t =~ s/\A(<\?php\s*?\n)/$1$x/ || next; }
		else { $t = $x.$t; }
		}
	my $mode = (stat($f))[2] & 07777;
	open($h, '>', $f) || die "$f: $!\n";
	print $h $t;
	close($h);
	chmod($mode, $f);
	print "$f\n";
	}

# theirs(file)
# What came from Authentic Theme, from libraries, or out of the build
sub theirs
{
my ($f) = @_;
return 1 if ($f =~ m{^(?:dist|lang|ulang|help|images|screenshots|modules)/|/(?:ckeditor|codemirror|LICENSES|fonts|palettes)/|\.min\.|(?:^|/)service-worker\.js$});
return 1 if ($f =~ m{^(?:README\.md|CHANGELOG\.md|theme\.info.*|login-lib-funcs\.pl|pam_login\.cgi|session_login\.cgi|(?:un|post)install(?:-usermin)?\.pl|extensions/stats/stats\.src\.css|unauthenticated/js/defaults\.js)$});
return 1 if ($f =~ m{^(?:unauthenticated/css/(?:fonts-inter|modern-icons)\.src\.css|tools/(?:icons|extra|nav)\.txt)$});
open(my $h, '<', $f) || return 1;
my $top = '';
for (1..12) { my $l = <$h>; $top .= $l if (defined($l)); }
return $top =~ /^.{0,3}Created: / ? 0 : $top =~ /Ilia Rostovtsev|Authentic Theme \(https/ && $f ne 'CREDITS.md' ? 1 : 0;
}

# says(\&text): the first sentence of the comment at the top. A comment of one line goes, because the header has it now
sub says
{
my ($t) = @_;
return undef if ($$t !~ m{\A(?:#!.*\n)?((?:(?:#|//) ?.*\n)+|/\*.*?\*/\s*?\n)});
my $c = $1;
my $w = $c =~ s{^\s*(?:#|//|/\*|\*/)\s?|\s*\*/\s*$}{}mgr =~ s/\s+/ /gr =~ s/^ | $//gr;
$w =~ s{^Meridian for Webmin \(https?://\S+\) Licensed under MIT }{};
$w =~ s{^Meridian(?: for Webmin)?: }{};
$w = ucfirst($w);
my ($one) = $w =~ /^(.+?[.!?])(?= [A-Z])/ ? $1 : $w;
# The line with the address of Meridian stays
$$t =~ s/\Q$c\E\n?// if ($c =~ /^[^\n]*\n\z/ && $one eq $w);
return $one =~ s/\.$//r;
}
