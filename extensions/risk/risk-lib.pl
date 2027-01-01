# File:        risk-lib.pl
# Created:     2026-12-30 16:11, by Mark Storey & Claude
# Modified:    2027-01-02 06:51
# Description: What a risky action does, for the warning before it

#
# Meridian for Webmin (https://github.com/ozhelipal-mss/meridian)
# Licensed under MIT
#
# What a risky action does, for the warning before it. This only tells: it
# changes nothing, and Webmin itself still decides what a person may do.
#
# Format of risks.txt, one item per line:
#   @ module [module ...]
#   > page.cgi[?field[=value]][,...] | level | what happens     told on the page that asks "are you sure?"
#   < page.cgi[?field[=value]][,...] | level | what happens     asked before the form or link is sent, as
#                                      Webmin asks nothing there
#   The field is a button or an input of the form that must be in what is sent.
#   Levels: gone (cannot be undone), lock (can lock you out), stop (something
#   does not work meanwhile), back (can be undone)
#   - text    what is lost
#   + text    what stays
#   ~ text    how to get it back
#   ! text    what to do first
#   / text    a gentler way
#   ? title | button   what the dialog asks, where the button on the page says too little
#   : checks  what to look up now, see risk_look
# {mod}, {dom}, {db}, {subs} and {port} are filled in. A line with one that is not known is
# left out, and so is a line that starts with (mail) when the domain has no such feature.
#
use strict;
use warnings;
no warnings 'once';
require("$ENV{'THEME_ROOT'}/extensions/health/health-lib.pl");
our (%gconfig, $remote_user);

my $DAY = 24*60*60;

# risk_all()
# Every action in the file : { module, kind, file, need, level, text, ... }
sub risk_all
{
my (@rv, @mods, @cur, $first);
open(my $fh, "<", "$ENV{'THEME_ROOT'}/extensions/risk/risks.txt") || return ( );
my %list = ( '-' => 'lose', '+' => 'keep', '~' => 'undo', '!' => 'first', '/' => 'instead' );
<$fh>;
while(my $l = <$fh>) {
	$l =~ s/\s+$//;
	next if ($l !~ /^([\@><\-+~!\/:?])\s+(.+)$/);
	my ($k, $v) = ($1, $2);
	if ($k eq '@') { @mods = split(/\s+/, $v); @cur = ( ); }
	elsif ($k eq '>' || $k eq '<') {
		my ($files, $level, $text) = split(/\s+\|\s+/, $v, 3);
		@cur = ( );
		foreach my $m (@mods) {
			foreach my $f (split(/,/, $files)) {
				my ($file, $need) = split(/\?/, $f, 2);
				push(@cur, { 'mod' => $m, 'kind' => $k eq '>' ? 'told' : 'ask', 'file' => $file, 'need' => $need,
					     'level' => $level, 'text' => $text, 'look' => [ ], map { $_ => [ ] } values %list });
				}
			}
		push(@rv, @cur);
		}
	elsif ($k eq ':') { $_->{'look'} = [ split(/\s+/, $v) ] foreach (@cur); }
	elsif ($k eq '?') { ($_->{'title'}, $_->{'button'}) = split(/\s+\|\s+/, $v) foreach (@cur); }
	else { push(@{$_->{$list{$k}}}, $v) foreach (@cur); }
	}
close($fh);
return @rv;
}

# risk_find(module, file, kind, &sent)
sub risk_find
{
my ($m, $file, $kind, $sent) = @_;
foreach my $r (risk_all()) {
	next if ($r->{'mod'} ne $m || $r->{'file'} ne $file || $r->{'kind'} ne $kind);
	return $r if (!defined($r->{'need'}));
	my ($n, $v) = split(/=/, $r->{'need'}, 2);
	my $has = $sent->{$n};
	return $r if ($has && (!defined($v) || grep { $_ eq $v } @$has));
	}
return undef;
}

# risk_tell(module, file, kind, &sent)
# The warning, with what is known about just this case
sub risk_tell
{
my ($m, $file, $kind, $sent) = @_;
return { 'none' => 1 } if (!&help_can($m));
my $r = &risk_find($m, $file, $kind, $sent) || return { 'none' => 1 };
my $rv = { 'level' => $r->{'level'}, 'notes' => [ ] };
my %fill = ( 'mod' => $m, 'port' => $ENV{'SERVER_PORT'} || 10000 );
my $case = { 'mod' => $m, 'file' => $file, 'sent' => $sent, 'fill' => \%fill, 'rv' => $rv };
foreach my $n ('dom', 'db') {
	my $v = $sent->{$n} && $sent->{$n}->[0];
	$fill{$n} = $v if (defined($v) && $v =~ /^[\w\-.]+$/);
	}
open(my $null, ">", "/dev/null");
foreach my $look (@{$r->{'look'}}) {
	my $out = select($null);
	# What cannot be looked up is left out, and the warning still stands
	eval {
		local $main::error_must_die = 1;
		local $SIG{'__WARN__'} = sub { };
		local $SIG{'ALRM'} = sub { die "too slow\n" };
		alarm(6);
		&risk_look($look, $case);
		alarm(0);
		};
	alarm(0);
	select($out);
	}
return { 'skip' => 1 } if ($case->{'skip'});
my $say = sub {
	my ($t) = @_;
	my $miss;
	if ($t =~ s/^\(([a-z ]+)\) // && $case->{'d'}) {
		return undef if (!grep { $case->{'d'}->{$_} } split(/ /, $1));
		}
	$t =~ s/\{(\w+)\}/defined($fill{$1}) ? $fill{$1} : do { $miss = 1; '' }/ge;
	return $miss ? undef : &help_line($t);
	};
foreach my $k ('lose', 'keep', 'undo', 'first', 'instead') {
	$rv->{$k} = [ grep { defined($_) } map { &$say($_) } @{$r->{$k}} ];
	}
$rv->{'title'} = $r->{'title'} if ($r->{'title'});
$rv->{'button'} = $r->{'button'} if ($r->{'button'});
$rv->{'text'} = &$say($r->{'text'}) || $r->{'text'};
return $rv;
}

# risk_look(what, &case)
sub risk_look
{
my ($what, $c) = @_;
my ($rv, $sent) = ($c->{'rv'}, $c->{'sent'});
my $note = sub { push(@{$rv->{'notes'}}, { 'state' => $_[0], 'text' => $_[1], $_[2] ? ( 'url' => $_[2], 'button' => $_[3] ) : ( ) }); };
if ($what eq 'domain') {
	my ($d) = &health_can($sent->{'dom'} ? $sent->{'dom'}->[0] : '');
	return if (!$d);
	$c->{'d'} = $d;
	my @below = sort &unique(map { &attention_domain_name($_) } &virtual_server::get_domain_by('parent', $d->{'id'}), &virtual_server::get_domain_by('alias', $d->{'id'}));
	my $n = @below;
	$c->{'fill'}->{'subs'} = ($n == 1 ? 'A domain that belongs to it: ' : "$n domains that belong to it: ").join(', ', $n > 6 ? (@below[0..5], 'and more') : @below) if ($n);
	}
elsif ($what eq 'db') {
	# Several names can come from a list of databases
	my @db = @{$sent->{'db'} || $sent->{'d'} || [ ]};
	$c->{'dbs'} = \@db;
	return if (!&attention_virtualmin());
	my $key = $c->{'mod'} eq 'postgresql' ? 'db_postgres' : 'db_mysql';
	my %of;
	foreach my $d (&virtual_server::list_visible_domains()) {
		my %has = map { $_ => 1 } split(/\s+/, $d->{$key} || '');
		foreach my $n (@db) { $of{$n} = $d if ($has{$n}); }
		}
	my @doms = values %of;
	return if (!@doms);
	$c->{'d'} = $doms[0] if (@db == 1);
	my @names = sort &unique(map { &attention_domain_name($_) } @doms);
	&$note('bad', @db == 1 ? "$db[0] belongs to $names[0]. Its website may need it." :
		      'Some of them belong to '.join(', ', @names > 5 ? (@names[0..4], (@names - 5).' more') : @names).'.');
	}
elsif ($what eq 'backup') {
	$rv->{'backup'} = &risk_backup($c->{'d'}) if ($c->{'d'});
	}
elsif ($what eq 'type-domain') {
	$rv->{'type'} = { 'what' => 'the name of the domain', 'is' => &attention_domain_name($c->{'d'}) } if ($c->{'d'});
	}
elsif ($what eq 'type-db') {
	my @db = $c->{'dbs'} ? @{$c->{'dbs'}} : $sent->{'name'} ? @{$sent->{'name'}} : map { /^[a-z]+_(.+)$/ ? $1 : $_ } @{$sent->{'d'} || [ ]};
	$rv->{'type'} = @db == 1 ? { 'what' => 'the name of the database', 'is' => $db[0] } :
				   { 'what' => 'how many databases are deleted', 'is' => scalar(@db).'' } if (@db);
	}
elsif ($what eq 'type-device') {
	my $dev = $sent->{'dev'} && $sent->{'dev'}->[0];
	$rv->{'type'} = { 'what' => 'the name of the disk', 'is' => $dev } if ($dev && $dev =~ /^\/dev\/\S+$/);
	}
elsif ($what eq 'device') {
	my $dev = $sent->{'dev'} && $sent->{'dev'}->[0] || return;
	&foreign_require('mount');
	my ($m) = grep { $_->[1] eq $dev } &mount::list_mounted();
	&$note('bad', "$dev is in use right now, as $m->[0]. Do not go on unless you are sure that this is the right one.") if ($m);
	}
elsif ($what eq 'user') {
	my @u = map { @{$sent->{$_} || [ ]} } ('user', 'd');
	my (@own, @sys);
	foreach my $u (@u) {
		my @p = getpwnam($u);
		push(@sys, $u) if (@p && $p[2] < 1000);
		if (&attention_virtualmin()) {
			my $d = &virtual_server::get_domain_by('user', $u, 'parent', '');
			push(@own, "$u owns ".&attention_domain_name($d)) if ($d);
			}
		}
	&$note('bad', join(', ', @own).'. Without the account the website and the email stop. Delete the domain in Virtualmin instead, if that is what you want.') if (@own);
	&$note('bad', (@sys == 1 ? "$sys[0] is an account of the system" : join(', ', @sys).' are accounts of the system').', and programs may run as it. Leave it, unless you are sure.') if (@sys);
	&$note('bad', 'You are signed in with this account yourself.') if (grep { $_ eq $remote_user } @u);
	}
elsif ($what eq 'zone') {
	my $z = $sent->{'zone'} && $sent->{'zone'}->[0];
	return if (!defined($z) || !&attention_virtualmin());
	my $d = &virtual_server::get_domain_by('dom', $z);
	&$note('bad', &attention_domain_name($d).' is a domain in Virtualmin. If it is to go altogether, delete it there. Otherwise Virtualmin still thinks that its DNS is here.') if ($d && &virtual_server::can_edit_domain($d));
	}
elsif ($what eq 'bind') {
	&foreign_require('webmin');
	my %mini;
	&get_miniserv_config(\%mini);
	my @was = map { join(':', $_->[0], $_->[1] || '*') } &webmin::get_miniserv_sockets(\%mini);
	my @new;
	for(my $i = 0; $sent->{"ip_def_$i"}; $i++) {
		my ($id, $pd) = ($sent->{"ip_def_$i"}->[0], $sent->{"port_def_$i"} ? $sent->{"port_def_$i"}->[0] : 1);
		next if ($id eq '0');
		push(@new, join(':', $id eq '1' ? '*' : $sent->{"ip_$i"} ? $sent->{"ip_$i"}->[0] : '', $pd eq '0' ? '*' : $sent->{"port_$i"} ? $sent->{"port_$i"}->[0] : ''));
		}
	return if (!@new);
	my %new = map { $_ => 1 } @new;
	# Other settings of the same page lock nobody out
	if (!grep { !$new{$_} } @was) { $c->{'skip'} = 1; return; }
	my ($p) = map { /:(\d+)$/ ? $1 : ( ) } @new;
	&$note('warn', "The panel is at port $ENV{'SERVER_PORT'} now, and will be at port $p.") if ($p && $ENV{'SERVER_PORT'} && $p ne $ENV{'SERVER_PORT'});
	}
elsif ($what eq 'ssloff') {
	my %mini;
	&get_miniserv_config(\%mini);
	$c->{'skip'} = 1 if (!$mini{'ssl'});
	}
elsif ($what eq 'running') {
	return if (!&attention_virtualmin() || !defined(&virtual_server::list_running_backups));
	my @b = &virtual_server::list_running_backups();
	&$note('bad', 'A backup is running right now, and would be broken off. Wait until it is done.') if (@b);
	}
}

# risk_backup(&domain)
# How good the newest backup of a domain is, if it were needed in a minute
sub risk_backup
{
my ($d) = @_;
return undef if ($d->{'alias'});
my ($last, $err, $log) = &health_last_backup($d);
my %now = &virtual_server::can_backup_domain($d) ? ( 'url' => "/virtual-server/backup_form.cgi?dom=$d->{'id'}", 'button' => 'Make a backup first' ) : ( );
my $name = &attention_domain_name($d);
return { %now, 'state' => 'bad', 'title' => "There is no backup of $name",
	 'text' => ($err ? 'The last try ended with an error. ' : '').'What you delete now cannot be brought back, unless your hosting company makes backups of the server.' } if (!$last);
my $age = time() - $last;
my $when = &attention_date($last);
my $dest = $log->{'dest'} || '';
if ($dest =~ /^\//) {
	my $home = $d->{'home'} || '';
	return { %now, 'state' => 'bad', 'title' => 'The backup would be deleted too', 'text' => "The backup from $when is in the folder of the domain itself, and goes with it. Copy it to another place first." }
		if ($home ne '' && $home ne '/' && $dest =~ /^\Q$home\E(\/|$)/);
	my $there = -d $dest ? scalar(grep { /\/\Q$d->{'dom'}\E\.(tar|zip|tgz|tbz)/ } glob(quotemeta($dest).'/*')) : -e $dest;
	return { %now, 'state' => 'bad', 'title' => 'The last backup is no longer there', 'text' => "One was made on $when, but its file is gone from this server." } if (!$there);
	}
my $where = $dest =~ /^\// ? ' It is on this server.' : $dest ne '' ? ' It is on another computer.' : '';
return { %now, 'state' => 'warn', 'title' => 'The last backup is '.&attention_days($age).' old', 'text' => "It is from $when. What came after that would be lost.$where" } if ($age > 2*$DAY);
return { %now, 'state' => 'ok', 'title' => 'There is a backup from '.($age < $DAY/2 ? 'the last hours' : $when), 'text' => "What came after it would be lost.$where" };
}

1;
