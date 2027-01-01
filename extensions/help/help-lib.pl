# File:        help-lib.pl
# Created:     2026-12-30 10:55, by Mark Storey & Claude
# Modified:    2027-01-02 06:51
# Description: Help for every page, and the Help Center

#
# Meridian for Webmin (https://github.com/ozhelipal-mss/meridian)
# Licensed under MIT
#
# Help for every page, and the Help Center.
#
# Two sources are joined here. Webmin's modules bring help files about single
# fields: those are only found and listed here, and always shown by Webmin's own
# help.cgi. The guides beside this file say what a module or a page is for.
#
# Format of the guides, one item per line:
#   @ module [module ...]      a module, "_" for pages outside of modules
#   > page.cgi[,page.cgi] | text   a page of it; page.cgi?x fits when x is given,
#                              and page.cgi?x=y when x is y
#   & title                    a page's name, when its script does not tell it
#   ~ text                     how a page fits with others
#   # id | title | icon | modules  a step-by-step guide, needs these modules
#   = text                     what it is
#   + text                     how to do something
#   ! text                     what to be careful with
#   * term | meaning           what is seen on the page
#   % title                    a job, followed by its steps:
#   - text                     one step of it
#   ? problem | answer         what to do when something goes wrong
# On a page, * is a field to fill in and what to put there.
# The files more-*.txt add to modules that the other files describe, and
# docs.txt names the official documentation, and
# pages-*.txt say more about their pages: a new first text replaces the old one.
# fields.txt explains single fields of all modules, for the "?" beside them. There
# "@ _" is for every module, and "a ; b | text" says the same of several names.
# A module can bring a guide of its own, in the same format: help/guide.txt in its
# folder. It can only speak about itself, and adds to what is said here.
# Text may hold **bold**, `code` and [links](/module/page.cgi).
#
use strict;
use warnings;
our (%gconfig, %text, $root_directory, @root_directories);

# help_guides(name|path)
# Reads one file of guides, of the theme or anywhere : { mods => { mod => guide }, tasks => [ guide ] }
sub help_guides
{
my ($name) = @_;
my %rv = ( 'mods' => { }, 'tasks' => [ ] );
my ($mod, $cur, $job);
open(my $fh, "<", $name =~ /^\// ? $name : "$ENV{'THEME_ROOT'}/extensions/help/$name.txt") || return \%rv;
my $fresh = sub { return { 'what' => '', 'do' => [ ], 'care' => [ ], 'pages' => [ ],
				   'terms' => [ ], 'jobs' => [ ], 'fixes' => [ ], 'fits' => [ ] } };
my $first = 1;
while(my $l = <$fh>) {
	$l =~ s/\s+$//;
	if ($first) { $first = 0; next; }
	next if ($l !~ /^([\@>#=+!*%?&~-])\s*(.+)$/);
	my ($k, $v) = ($1, $2);
	$job = undef if ($k !~ /[-!]/);
	if ($k eq '@') {
		$mod = $cur = &$fresh();
		$rv{'mods'}->{$_} = $mod foreach (split(/\s+/, $v));
		}
	elsif ($k eq '>' && $mod) {
		my ($files, $what) = split(/\s*\|\s*/, $v, 2);
		$cur = &$fresh();
		$cur->{'what'} = $what;
		$cur->{'files'} = [ split(/,/, $files) ];
		push(@{$mod->{'pages'}}, $cur);
		}
	elsif ($k eq '#') {
		my ($id, $title, $icon, $needs) = split(/\s*\|\s*/, $v);
		$cur = &$fresh();
		$cur->{'id'} = $id;
		$cur->{'title'} = $title;
		$cur->{'icon'} = $icon;
		$cur->{'needs'} = [ split(/\s+/, $needs || '') ];
		push(@{$rv{'tasks'}}, $cur);
		}
	elsif ($cur) {
		if ($k eq '=') { $cur->{'what'} = $v; }
		elsif ($k eq '&') { $cur->{'title'} = $v; }
		elsif ($k eq '~') { push(@{$cur->{'fits'}}, $v); }
		elsif ($k eq '+') { push(@{$cur->{'do'}}, $v); }
		elsif ($k eq '*') { push(@{$cur->{'terms'}}, [ split(/\s+\|\s+/, $v, 2) ]); }
		elsif ($k eq '?') { push(@{$cur->{'fixes'}}, [ split(/\s+\|\s+/, $v, 2) ]); }
		elsif ($k eq '%') {
			$job = { 'title' => $v, 'steps' => [ ], 'care' => [ ] };
			push(@{$cur->{'jobs'}}, $job);
			}
		elsif ($k eq '-') { push(@{$job->{'steps'}}, $v) if ($job); }
		elsif ($job) { push(@{$job->{'care'}}, $v); }
		else { push(@{$cur->{'care'}}, $v); }
		}
	}
close($fh);
return \%rv;
}

{
my ($mods, $tasks, %can);

sub help_all_guides
{
if (!$mods) {
	$mods = { %{&help_guides('webmin')->{'mods'}},
		  %{&help_guides('virtualmin')->{'mods'}} };
	foreach my $f ('servers', 'system', 'network') {
		my $more = &help_guides("more-$f")->{'mods'};
		foreach my $m (keys %$more) {
			# Several modules can share a guide, so each gets its own copy
			my %g = %{$mods->{$m} || $more->{$m}};
			foreach my $k ('terms', 'jobs', 'fixes', 'care') {
				$g{$k} = [ $mods->{$m} ? @{$g{$k}} : ( ), @{$more->{$m}->{$k}} ];
				}
			$mods->{$m} = \%g;
			}
		}
	my %own;
	foreach my $f ('virtualmin', 'web', 'mail', 'system', 'more', 'servers', 'other', 'last') {
		my $more = &help_guides("pages-$f")->{'mods'};
		foreach my $m (grep { $mods->{$_} } keys %$more) {
			&help_join_guide($mods, $m, $more->{$m}, !$own{$m}++);
			}
		}
	$tasks = &help_guides('start')->{'tasks'};
	foreach my $m (&help_own_guides()) {
		my $more = &help_guides(&module_root_directory($m)."/help/guide.txt");
		my $x = $more->{'mods'}->{$m};
		if ($x && $mods->{$m}) {
			$mods->{$m} = &help_copy($mods->{$m});
			$mods->{$m}->{'what'} = $x->{'what'} if ($x->{'what'});
			&help_join_guide($mods, $m, $x, 1);
			}
		elsif ($x) { $mods->{$m} = $x; }
		foreach my $t (grep { $_->{'id'} && $_->{'title'} } @{$more->{'tasks'}}) {
			$t->{'id'} = "$m-$t->{'id'}";
			push(@{$t->{'needs'}}, $m);
			push(@$tasks, $t);
			}
		}
	}
return ($mods, $tasks);
}

# help_own_guides()
# The modules this person can open that bring a guide of their own
sub help_own_guides
{
my %has;
foreach my $r (@root_directories ? @root_directories : ($root_directory)) {
	opendir(my $dh, $r) || next;
	$has{$_}++ foreach (grep { -r "$r/$_/help/guide.txt" } readdir($dh));
	closedir($dh);
	}
return grep { &help_can($_) } sort keys %has;
}

# help_join_guide(&mods, module, &more, first)
# Adds to a module's guide. Modules that share one must not get each other's pages.
sub help_join_guide
{
my ($mods, $m, $x, $first) = @_;
if ($first) {
	$mods->{$m} = &help_copy($mods->{$m});
	$mods->{$m}->{'pages'} = [ map { &help_copy($_) } @{$mods->{$m}->{'pages'}} ];
	}
my $g = $mods->{$m};
push(@{$g->{$_}}, @{$x->{$_}}) foreach ('do', 'care', 'terms', 'jobs', 'fixes', 'fits');
&help_join_page($g->{'pages'}, $_) foreach (@{$x->{'pages'}});
}

# help_copy(&guide)
# A guide with lists of its own, so that adding to it changes no other
sub help_copy
{
my ($g) = @_;
return { map { $_ => ref($g->{$_}) eq 'ARRAY' ? [ @{$g->{$_}} ] : $g->{$_} } keys %$g };
}

# help_join_page(&pages, &page)
# Adds a page to a list, or what is said about it to the page that is there
sub help_join_page
{
my ($pages, $p) = @_;
my $first = $p->{'files'}->[0];
my ($old) = grep { grep { $_ eq $first } @{$_->{'files'}} } @$pages;
# Each address belongs to one page, so the newest word on it counts
my %mine = map { $_ => 1 } @{$p->{'files'}};
foreach my $o (@$pages) {
	next if ($old && $o eq $old);
	$o->{'files'} = [ grep { !$mine{$_} } @{$o->{'files'}} ];
	}
@$pages = grep { @{$_->{'files'}} } @$pages;
if (!$old) { push(@$pages, &help_copy($p)); return; }
foreach my $k ('what', 'title') { $old->{$k} = $p->{$k} if ($p->{$k}); }
foreach my $k ('do', 'care', 'terms', 'jobs', 'fixes', 'fits') {
	push(@{$old->{$k}}, @{$p->{$k}});
	}
my %has = map { $_ => 1 } @{$old->{'files'}};
push(@{$old->{'files'}}, grep { !$has{$_} } @{$p->{'files'}});
}

# help_docs(module, [file])
# The makers' own documentation of a page, or else of its module
{
my %docs;
sub help_docs
{
my ($m, $file) = @_;
if (!%docs && open(my $fh, "<", "$ENV{'THEME_ROOT'}/extensions/help/docs.txt")) {
	my %at = ( 'w' => 'https://webmin.com/docs/modules/',
		   'v' => 'https://www.virtualmin.com/docs/' );
	while(<$fh>) {
		$docs{$1} = $at{$2}.($3 ? "$3/" : "") if (/^([\w\-\/.]+) ([wv]):(\S*)$/);
		}
	close($fh);
	}
return $file && $docs{"$m/$file"} || $docs{$m};
}
}

# help_can(module)
# Is this module here, and may this person open it?
sub help_can
{
my ($m) = @_;
return 0 if ($m !~ /^[A-Za-z0-9][\w\-]*$/);
$can{$m} = &foreign_available($m) ? 1 : 0 if (!defined($can{$m}));
return $can{$m};
}
}

# help_line(text)
# Links to modules this person cannot open become plain text
sub help_line
{
my ($t) = @_;
$t =~ s/\[([^\]]+)\]\((\/(?:([\w\-]+)\/)?[^)]*)\)/!$3 || &help_can($3) ? "[$1]($2)" : $1/ge;
return $t;
}

sub help_guide_out
{
my ($g) = @_;
return undef if (!$g);
return { 'what' => &help_line($g->{'what'}),
	 'do' => [ map { &help_line($_) } @{$g->{'do'}} ],
	 'care' => [ map { &help_line($_) } @{$g->{'care'}} ],
	 'fits' => [ map { &help_line($_) } @{$g->{'fits'}} ],
	 'terms' => [ map { [ map { &help_line($_) } @$_ ] } @{$g->{'terms'}} ],
	 'fixes' => [ map { [ map { &help_line($_) } @$_ ] } @{$g->{'fixes'}} ],
	 'jobs' => [ map { { 'title' => $_->{'title'},
			     'steps' => [ map { &help_line($_) } @{$_->{'steps'}} ],
			     'care' => [ map { &help_line($_) } @{$_->{'care'}} ] } }
		     @{$g->{'jobs'}} ],
	 $g->{'id'} ? ( 'id' => $g->{'id'}, 'title' => $g->{'title'},
			'icon' => $g->{'icon'} ) : ( ) };
}

# help_page_guide(module, file, query)
# The guide for one page. One that asks for a parameter goes first.
sub help_page_guide
{
my ($m, $file, $query) = @_;
my ($mods) = &help_all_guides();
my $g = $mods->{$m} || return undef;
my %q = map { /^([^=]*)/ ? ( $1 => 1, $_ => 1 ) : ( ) } split(/&/, $query || '');
my $plain;
foreach my $p (@{$g->{'pages'}}) {
	foreach my $f (@{$p->{'files'}}) {
		my ($name, $need) = split(/\?/, $f, 2);
		next if ($name ne $file);
		return $p if ($need && $q{$need});
		$plain ||= $p if (!$need);
		}
	}
return $plain;
}

# help_clean(html)
# The words of a help file, for searching and for its first line
sub help_clean
{
my ($h) = @_;
$h =~ s/<header>.*?<\/header>//is;
$h =~ s/<(script|style)\b.*?<\/\1>//gis;
$h =~ s/<(if|include)\s+[^>]*>/ /gi;
$h =~ s/<[^>]*>/ /g;
$h = &html_unescape($h);
$h =~ s/\s+/ /g;
$h =~ s/^ | $//g;
return $h;
}

# help_topics(module, [with-text])
# Webmin's own help files of a module, in this person's language
sub help_topics
{
my ($m, $full) = @_;
my $dir = &module_root_directory($m)."/help";
opendir(my $dh, $dir) || return ( );
my @names = sort map { /^([\w\-]+)\.html$/ ? $1 : ( ) } readdir($dh);
closedir($dh);
my @rv;
foreach my $n (@names) {
	my $h = &read_file_contents(&help_file($m, $n));
	next if (!$h || $h !~ /<header>([^<]+)<\/header>/i);
	my $t = { 'id' => $n, 'title' => &html_unescape($1) };
	$t->{'title'} =~ s/\s+/ /g;
	$t->{'title'} =~ s/^ | $//g;
	$t->{'body'} = &help_clean($h) if ($full);
	push(@rv, $t);
	}
return sort { lc($a->{'title'}) cmp lc($b->{'title'}) } @rv;
}

# help_modules()
# What this person can open, with a name, a group and the start of the guide
sub help_modules
{
my ($mods) = &help_all_guides();
my %cats = &list_categories([ &get_available_module_infos() ]);
my @rv;
foreach my $i (&get_available_module_infos()) {
	my $m = $i->{'dir'};
	next if (!&help_can($m) || $i->{'hidden'} && !$mods->{$m});
	my $c = $i->{'category'} || '';
	push(@rv, { 'mod' => $m, 'title' => $i->{'desc'},
		    'group' => $cats{$c} || $cats{''} || $c,
		    'what' => $mods->{$m} ? &help_line($mods->{$m}->{'what'}) :
			      ($i->{'longdesc'} || '') });
	}
return sort { lc($a->{'title'}) cmp lc($b->{'title'}) } @rv;
}

sub help_tasks
{
my (undef, $tasks) = &help_all_guides();
return grep { my $t = $_; !grep { !&help_can($_) } @{$t->{'needs'}} } @$tasks;
}

# help_module_name(module, file, query)
# Settings pages of a module sit outside of it, with its name as the question
sub help_where
{
my ($path) = @_;
my ($p, $q) = split(/\?/, $path, 2);
$q ||= '';
$q =~ s/(^|&)xnavigation=1//g;
$q =~ s/^&//;
$p =~ s/\/$/\/index.cgi/;
if ($p =~ /^\/([\w\-]+)\/(?:[\w\-]+\/)*([\w\-]+\.cgi)$/) {
	return ($1, $2, $q);
	}
return ('_', $p =~ /^\/([\w\-]+\.cgi)$/ ? $1 : '', $q);
}

# help_for_page(path)
sub help_for_page
{
my ($path) = @_;
my ($m, $file, $q) = &help_where($path);
my ($mods) = &help_all_guides();
my $page = &help_page_guide($m, $file, $q);
my $of = $m;
$of = $1 if ($file =~ /^config(_save)?\.cgi$/ && $q =~ /^(?:module=)?([\w\-]+)/);
my %rv = ( 'page' => &help_guide_out($page) );
if ($of ne '_') {
	return { 'error' => 1 } if (!&help_can($of));
	my %i = &get_module_info($of);
	$rv{'mod'} = $of;
	$rv{'title'} = $i{'desc'};
	$rv{'docs'} = &help_docs($of, $page ? $page->{'files'}->[0] : undef);
	$rv{'about'} = &help_guide_out($mods->{$of}) ||
		       { 'what' => $i{'longdesc'} || '', 'do' => [ ], 'care' => [ ] };
	$rv{'topics'} = [ map { $_->{'title'} } &help_topics($of) ];
	$rv{'topics'} = scalar(@{$rv{'topics'}});
	}
return \%rv;
}

# help_fields(module)
# What fields.txt says about the fields of a module : ( [ [ names ], text ] )
sub help_fields
{
my ($m) = @_;
my ($on, @rv);
open(my $fh, "<", "$ENV{'THEME_ROOT'}/extensions/help/fields.txt") || return ( );
while(my $l = <$fh>) {
	if ($l =~ /^\@\s*(.*\S)/) { $on = grep { $_ eq $m } split(/\s+/, $1); }
	elsif ($on && $l =~ /^\*\s*(.+?)\s+\|\s+(.*\S)/) { push(@rv, [ [ split(/\s+;\s+/, $1) ], $2 ]); }
	}
close($fh);
return @rv;
}

# help_for_fields(path)
# What is known about the fields of a page, the best first : { fields => [ [ names, text, kind ] ] }
# The kind is p for the page's own guide, m for its module, and a for any module.
sub help_for_fields
{
my ($path) = @_;
my ($m, $file, $q) = &help_where($path);
return { 'error' => 1 } if ($m ne '_' && !&help_can($m));
my ($mods) = &help_all_guides();
my $page = &help_page_guide($m, $file, $q);
my @rv = map { [ [ $_->[0] ], $_->[1], 'p' ] } $page ? @{$page->{'terms'}} : ( );
if ($m ne '_') {
	push(@rv, map { [ @$_, 'm' ] } &help_fields($m));
	push(@rv, map { [ [ $_->[0] ], $_->[1], 'm' ] } @{$mods->{$m}->{'terms'}}) if ($mods->{$m});
	push(@rv, map { [ @$_, 'a' ] } &help_fields('_'));
	}
return { 'fields' => [ map { [ $_->[0], &help_line($_->[1]), $_->[2] ] } @rv ] };
}

# help_for_module(module)
# All that is known about a module, for the Help Center
sub help_for_module
{
my ($m) = @_;
return { 'error' => 1 } if (!&help_can($m));
my ($mods) = &help_all_guides();
my %i = &get_module_info($m);
my $g = $mods->{$m};
return { 'mod' => $m, 'title' => $i{'desc'}, 'docs' => &help_docs($m),
	 'about' => &help_guide_out($g) ||
		    { 'what' => $i{'longdesc'} || '', 'do' => [ ], 'care' => [ ] },
	 'pages' => [ map { { %{&help_guide_out($_)}, 'file' => $_->{'files'}->[0],
			      'title' => $_->{'title'} || &help_page_title($m, $_->{'files'}->[0]) } }
		      $g ? @{$g->{'pages'}} : ( ) ],
	 'topics' => [ &help_topics($m) ] };
}

# help_page_title(module, file)
# A page's own title, from the text its script puts in the header
{
my %lang;
sub help_page_title
{
my ($m, $f) = @_;
$f =~ s/\?.*$//;
$lang{$m} ||= { &load_language($m) };
my $src = &read_file_contents(&module_root_directory($m)."/$f") || '';
while($src =~ /ui_print_header\s*\((.{0,400}?)\);/gs) {
	my $args = $1;
	while($args =~ /\$text\{['"]?(\w+)['"]?\}/g) {
		my $t = $lang{$m}->{$1};
		next if (!$t || $t =~ /\$\d|</ || length($t) > 60);
		return &html_unescape($t);
		}
	}
return '';
}
}

# help_search(words)
sub help_search
{
my ($q) = @_;
utf8::decode($q);
my @w = grep { length($_) } split(/\s+/, lc($q));
@w = @w[0..7] if (@w > 8);
return [ ] if (!@w);
my @rv;
my $rank = sub {
	my ($title, $body, $extra, $also) = @_;
	$also = '' if (!defined($also));
	foreach my $s ($title, $body, $also) { utf8::decode($s); }
	my ($t, $b, $n) = (lc($title), lc("$body $also"), 0);
	foreach my $w (@w) {
		if ($t =~ /\b\Q$w\E/) { $n += 6; }
		elsif (index($t, $w) >= 0) { $n += 4; }
		elsif ($b =~ /\b\Q$w\E/) { $n += 2; }
		elsif (index($b, $w) >= 0) { $n += 1; }
		else { return ( ); }
		}
	$n += 5 if (index($t, lc($q)) == 0);
	my $at = 0;
	foreach my $w (@w) { my $i = index($b, $w); if ($i >= 0 && $i < length($body)) { $at = $i; last; } }
	$at = $at > 60 ? $at - 60 : 0;
	my $cut = substr($body, $at, 190);
	$cut =~ s/^\S*\s+// if ($at);
	$cut =~ s/\s+\S*$// if (length($body) > $at + 190);
	return ($n + $extra, ($at ? "\x{2026} " : "").$cut.
			     (length($body) > $at + 190 ? " \x{2026}" : ""));
	};
my $words = sub {
	my ($g) = @_;
	my $s = join(" ", $g->{'what'} || '', @{$g->{'do'} || [ ]}, @{$g->{'steps'} || [ ]},
			  @{$g->{'care'}}, @{$g->{'fits'} || [ ]},
			  ($g->{'files'} ? map { ($_->{'title'}, @{$_->{'steps'}}) } @{$g->{'jobs'}} : ( )), map { join(": ", @$_) } @{$g->{'terms'} || [ ]},
			  @{$g->{'fixes'} || [ ]});
	$s =~ s/\[([^\]]+)\]\([^)]*\)/$1/g;
	$s =~ s/[`*]//g;
	return $s;
	};
foreach my $t (&help_tasks()) {
	my ($n, $cut) = &$rank($t->{'title'}, &$words($t), 5);
	push(@rv, { 'kind' => 'task', 'id' => $t->{'id'}, 'icon' => $t->{'icon'},
		    'title' => $t->{'title'}, 'text' => $cut, 'n' => $n }) if ($n);
	}
my ($mods) = &help_all_guides();
foreach my $i (&help_modules()) {
	my $m = $i->{'mod'};
	my $g = $mods->{$m};
	my ($n, $cut) = &$rank($i->{'title'}, $g ? &$words($g) : $i->{'what'}, 4);
	push(@rv, { 'kind' => 'mod', 'mod' => $m, 'title' => $i->{'title'},
		    'text' => $cut, 'n' => $n }) if ($n);
	my $j = 0;
	foreach my $p ($g ? @{$g->{'jobs'}} : ( )) {
		($n, $cut) = &$rank($p->{'title'}, &$words($p), 4, $i->{'title'});
		push(@rv, { 'kind' => 'job', 'mod' => $m, 'id' => $j, 'title' => $p->{'title'},
			    'of' => $i->{'title'}, 'text' => $cut, 'n' => $n }) if ($n);
		$j++;
		}
	foreach my $p ($g ? @{$g->{'pages'}} : ( )) {
		my $f = $p->{'files'}->[0];
		my $body = &$words($p);
		my $name = $p->{'title'} || &help_page_title($m, $f);
		my ($quick) = &$rank($i->{'title'}, $body." ".$name, 0);
		next if (!$quick);
		my $title = $name || $i->{'title'};
		($n, $cut) = &$rank($title, $body, 3, $i->{'title'});
		push(@rv, { 'kind' => 'page', 'mod' => $m, 'id' => $f, 'title' => $title,
			    'of' => $i->{'title'}, 'text' => $cut, 'n' => $n }) if ($n);
		}
	foreach my $t (&help_topics($m, 1)) {
		($n, $cut) = &$rank($t->{'title'}, $t->{'body'}, 0);
		push(@rv, { 'kind' => 'topic', 'mod' => $m, 'id' => $t->{'id'},
			    'title' => $t->{'title'}, 'of' => $i->{'title'},
			    'text' => $cut, 'n' => $n }) if ($n);
		}
	}
@rv = sort { $b->{'n'} <=> $a->{'n'} || $a->{'title'} cmp $b->{'title'} } @rv;
my $all = scalar(@rv);
@rv = @rv[0..59] if (@rv > 60);
return { 'found' => $all, 'hits' => \@rv };
}

sub help_json
{
require JSON::PP;
return JSON::PP->new->ascii(1)->canonical(1)->encode(&help_chars($_[0]));
}

sub help_chars
{
my ($v) = @_;
return { map { $_ => &help_chars($v->{$_}) } keys %$v } if (ref($v) eq 'HASH');
return [ map { &help_chars($_) } @$v ] if (ref($v) eq 'ARRAY');
utf8::decode($v) if (defined($v) && !utf8::is_utf8($v) && $v =~ /[\x80-\xff]/);
return $v;
}

1;
