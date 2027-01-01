# File:        attention-lib.pl
# Created:     2026-12-30 14:34, by Mark Storey & Claude
# Modified:    2027-01-02 06:51
# Description: "Needs attention" on the dashboard: what is wrong on this server, or soon will be

#
# Meridian for Webmin (https://github.com/ozhelipal-mss/meridian)
# Licensed under MIT
#
# "Needs attention" on the dashboard: what is wrong on this server, or soon
# will be. It changes nothing. Most of it comes from what Webmin and Virtualmin
# have already collected in the background, so that the dashboard stays fast.
# Every check looks first at whether this person may open the module it is about.
#
# A check returns undef when it has nothing to look at here, or else a list of
#   id      the same for as long as it is the same matter
#   level   bad (act now) or warn (act soon)
#   title   what is wrong
#   text    what that means, in plain words
#   url     where to put it right, and button says what is there
#   help    [ module, page ] of the guide, or [ module ]
#
use strict;
use warnings;
no warnings 'once';
our (%gconfig, $config_directory);

my $DAY = 24*60*60;

my @checks = (
	[ 'disks', 'disk space', \&attention_disks ],
	[ 'drives', 'health of the drives', \&attention_drives ],
	[ 'raid', 'mirrored drives', \&attention_raid ],
	[ 'services', 'servers', \&attention_services ],
	[ 'units', 'system services', \&attention_units ],
	[ 'monitors', 'your monitors', \&attention_monitors ],
	[ 'certs', 'certificates', \&attention_certs ],
	[ 'panel', 'certificate of this panel', \&attention_panel_cert ],
	[ 'names', 'domain names', \&attention_names ],
	[ 'backups', 'backups', \&attention_backups ],
	[ 'updates', 'security updates', \&attention_updates ],
	[ 'queue', 'waiting email', \&attention_queue ],
	[ 'quotas', 'space of each domain', \&attention_quotas ],
	);

# attention_all()
# Everything that needs attention, the worst first, what was looked at, and
# what could not be looked at
sub attention_all
{
my (@items, @checked, @failed);
open(my $null, ">", "/dev/null");
foreach my $c (@checks) {
	my ($id, $name, $func) = @$c;
	my $rv;
	# What a module prints does not belong in the answer, and one that is
	# broken or slow must not take the others with it
	my $out = select($null);
	my $ok = eval {
		local $main::error_must_die = 1;
		local $SIG{'__WARN__'} = sub { };
		local $SIG{'ALRM'} = sub { die "too slow\n" };
		alarm(8);
		$rv = &$func();
		alarm(0);
		1;
		};
	alarm(0);
	select($out);
	if (!$ok) { push(@failed, $name); next; }
	next if (!$rv);
	push(@checked, $name);
	push(@items, map { { %$_, 'check' => $id } } @$rv);
	}
my $i = 0;
my %at = map { $_ => $i++ } @items;
@items = sort { ($a->{'level'} eq 'bad' ? 0 : 1) <=> ($b->{'level'} eq 'bad' ? 0 : 1) || $at{$a} <=> $at{$b} } @items;
return { 'items' => \@items, 'checked' => \@checked, 'failed' => \@failed };
}

# ---------- What was collected ----------

{
my ($asked, $info, $vasked, $vinfo);

# attention_info()
# What Webmin last collected in the background, unless that is too old to trust
sub attention_info
{
return $info if ($asked++);
return undef if (!&foreign_check('system-status'));
&foreign_require('system-status');
my $every = $system_status::config{'collect_interval'} || 'none';
my @st = stat($system_status::collected_info_file);
if ($every ne 'none' && @st && $st[9] > time() - ($every * 120 + 600)) {
	my $i = &unserialise_variable(&read_file_contents($system_status::collected_info_file));
	$info = $i if (ref($i) eq 'HASH');
	}
return $info;
}

# attention_vinfo()
# The same for Virtualmin
sub attention_vinfo
{
return $vinfo if ($vasked++);
&attention_virtualmin() || return undef;
my $every = $virtual_server::config{'collect_interval'} || 5;
my @st = stat($virtual_server::collected_info_file || '');
if ($every ne 'none' && @st && $st[9] > time() - ($every * 120 + 600)) {
	my $i = &unserialise_variable(&read_file_contents($virtual_server::collected_info_file));
	$vinfo = $i if (ref($i) eq 'HASH');
	}
return $vinfo;
}
}

sub attention_virtualmin
{
return 0 if (!&foreign_available('virtual-server'));
&foreign_require('virtual-server');
return 1;
}

sub attention_domains
{
return grep { !$_->{'disabled'} } &virtual_server::list_visible_domains();
}

# ---------- Words ----------

# attention_text(html)
# The words of a name that comes from elsewhere
sub attention_text
{
my ($t) = @_;
$t = '' if (!defined($t));
$t =~ s/<[^>]*>/ /g;
$t = &html_unescape($t);
utf8::decode($t) if (!utf8::is_utf8($t));
$t =~ s/\s+/ /g;
$t =~ s/^ | $//g;
return length($t) > 240 ? substr($t, 0, 237).'...' : $t;
}

sub attention_days
{
my ($secs) = @_;
my $d = int(abs($secs) / $DAY);
return $d == 0 ? 'less than a day' : $d == 1 ? '1 day' : "$d days";
}

sub attention_date
{
my @m = ('January', 'February', 'March', 'April', 'May', 'June', 'July',
	 'August', 'September', 'October', 'November', 'December');
my @t = localtime($_[0]);
return $t[3].' '.$m[$t[4]].' '.($t[5] + 1900);
}

sub attention_size
{
my ($n) = @_;
my @u = ('bytes', 'KB', 'MB', 'GB', 'TB', 'PB');
my $i = 0;
while($n >= 1024 && $i < $#u) { $n /= 1024; $i++; }
return ($n < 10 && $i ? sprintf("%.1f", $n) : int($n)).' '.$u[$i];
}

sub attention_domain_name
{
return defined(&virtual_server::show_domain_name) ?
	&attention_text(&virtual_server::show_domain_name($_[0])) : $_[0]->{'dom'};
}

# ---------- Disks ----------

sub attention_disks
{
return undef if (!&foreign_available('mount'));
&foreign_require('mount');
my $info = &attention_info();
my $fs = $info && $info->{'disk_fs'};
if (!$fs) { (undef, undef, $fs) = &mount::local_disk_space(); }
if (defined(&mount::filter_dashboard_disk_space)) {
	(undef, undef, $fs) = &mount::filter_dashboard_disk_space(0, 0, $fs, 0);
	}
# What cannot be written to cannot fill up
my %fixed;
foreach my $l (split(/\n/, -r '/proc/mounts' ? &read_file_contents('/proc/mounts') : '')) {
	my (undef, $at, undef, $how) = split(/ /, $l);
	next if (!defined($how));
	$at =~ s/\\(\d{3})/chr(oct($1))/ge;
	$fixed{$at} = $how =~ /(^|,)ro(,|$)/ ? 1 : 0;
	}
my @rv;
foreach my $f (@$fs) {
	next if (!$f->{'total'} || $fixed{$f->{'dir'}} || ($f->{'type'} || '') =~ /^(iso9660|squashfs|udf)$/);
	my $dir = &attention_text($f->{'dir'});
	my $where = $dir eq '/' ? 'The main disk' : "The disk at $dir";
	my $used = 100 - $f->{'free'} * 100 / $f->{'total'};
	$used = $f->{'used_percent'} if (defined($f->{'used_percent'}) && $f->{'used_percent'} =~ /^[\d.]+$/);
	my $iused = $f->{'itotal'} ? 100 - ($f->{'ifree'} || 0) * 100 / $f->{'itotal'} : 0;
	my %same = ( 'url' => '/mount/', 'button' => 'See the disks', 'help' => [ 'mount' ] );
	if ($used >= 90) {
		push(@rv, { %same, 'id' => "disk:$dir", 'level' => $used >= 95 ? 'bad' : 'warn',
			    'title' => $where.($used >= 99.5 ? ' is full' : ' is '.int($used).'% full'),
			    'text' => &attention_size($f->{'free'}).' of '.&attention_size($f->{'total'}).
				      ' is left. When a disk is full, websites, databases and email stop working. Delete what you no longer need, such as old backups and logs.' });
		}
	elsif ($iused >= 90) {
		push(@rv, { %same, 'id' => "inodes:$dir", 'level' => $iused >= 95 ? 'bad' : 'warn',
			    'title' => $where.' has almost no room for more files',
			    'text' => int($iused).'% of the number of files it can hold is used, although there is still space. Look for folders with very many small files, such as old sessions or email.' });
		}
	}
return \@rv;
}

sub attention_drives
{
return undef if (!&foreign_available('smart-status'));
my $info = &attention_info();
return undef if (!$info || !$info->{'drivetemps'});
my @rv;
foreach my $d (@{$info->{'drivetemps'}}) {
	next if (!$d->{'failed'} && !$d->{'errors'});
	my $dev = &attention_text($d->{'device'});
	push(@rv, { 'id' => "drive:$dev", 'level' => $d->{'failed'} ? 'bad' : 'warn',
		    'title' => $d->{'failed'} ? "The drive $dev says that it is failing" : "The drive $dev has reported errors",
		    'text' => $d->{'failed'} ? 'It may stop working at any time. Make a backup on another computer now, then have the drive replaced.' :
			      'Its own log holds '.&attention_text($d->{'errors'}).' errors. They can be old. If the number grows, have the drive replaced.',
		    'url' => '/smart-status/', 'button' => 'See the drive', 'help' => [ 'smart-status' ] });
	}
return \@rv;
}

sub attention_raid
{
return undef if (!&foreign_available('raid') || !-r '/proc/mdstat');
my $all = &read_file_contents('/proc/mdstat') || '';
my @rv = &attention_mdstat($all);
return $all =~ /^md\w+ :/m ? \@rv : undef;
}

sub attention_mdstat
{
my (@rv, $dev);
foreach my $l (split(/\n/, $_[0])) {
	if ($l =~ /^(md\w+) :/) { $dev = $1; }
	elsif ($dev && $l =~ /\[([U_]*_[U_]*)\]/) {
		my $busy = $_[0] =~ /^\Q$dev\E :[^\n]*\n[^\n]*\n[^\n]*(?:recovery|resync) *=/m;
		push(@rv, { 'id' => "raid:$dev", 'level' => $busy ? 'warn' : 'bad',
			    'title' => $busy ? "A drive in the group $dev is being filled again" : "A drive is missing from the group $dev",
			    'text' => $busy ? 'Until that is done, your files have less protection. There is nothing to do but wait.' :
				      'Everything still works, but if another drive stops, you can lose your files. Have the drive replaced soon.',
			    'url' => '/raid/', 'button' => 'See the group', 'help' => [ 'raid' ] });
		}
	}
return @rv;
}

# ---------- Services ----------

# What stops together with a server, and its other names in monitors and systemd
my %without = ( 'web' => 'Your websites cannot be opened.',
		'dns' => 'The names of your domains can no longer be looked up, so their websites and email stop.',
		'mail' => 'No email is received or sent.',
		'mysql' => 'Websites that keep their data in it show an error.',
		'postgres' => 'Websites that keep their data in it show an error.',
		'virus' => 'New email is not checked for viruses, and may be held back.',
		'spam' => 'New email is not checked for spam.',
		'ftp' => 'Nobody can send files by FTP.' );
my %also = ( 'web' => qr/^(apache2?|httpd|nginx)$/, 'dns' => qr/^(bind[89]?|named)$/,
	     'mail' => qr/^(postfix|sendmail|qmail\w*|exim4?)(@.*)?$/,
	     'mysql' => qr/^(mysqld?|mariadb)$/, 'postgres' => qr/^postgresql(@.*)?$/,
	     'virus' => qr/^clam(av|d)\b/, 'spam' => qr/^spam(assassin|d)$/, 'ftp' => qr/^proftpd$/ );
my %down;

# attention_told(name)
# Is this a server that was already said to be down?
sub attention_told
{
my ($n) = @_;
return scalar(grep { $also{$_} && $n =~ $also{$_} } keys %down);
}

sub attention_services
{
my $info = &attention_vinfo();
return undef if (!$info || !$info->{'startstop'} || !$virtual_server::access{'stop'});
my (@rv, %now, %asked);
foreach my $s (@{$info->{'startstop'}}) {
	next if (!defined($s->{'status'}) || $s->{'status'} != 0);
	# It may have been started since, so ask again before saying so
	my $f = $s->{'feature'} || '';
	if (!$s->{'plugin'} && $f =~ /^\w+$/ && !$asked{$f}++) {
		my $func = "virtual_server::startstop_$f";
		no strict 'refs';
		$now{$f} = [ &$func({}) ] if (defined(&$func));
		}
	if ($now{$f}) {
		my ($n) = grep { ($_->{'name'} || '') eq ($s->{'name'} || '') } @{$now{$f}};
		next if (!$n || $n->{'status'} != 0);
		}
	my $name = &attention_text($s->{'name'});
	my ($l) = grep { ($_->{'link'} || '') =~ /^\/([\w\-]+)\// && &foreign_available($1) } @{$s->{'links'} || []};
	my $url = $l ? $l->{'link'} : &foreign_available('init') ? '/init/' : undef;
	$down{$f} = 1;
	push(@rv, { 'id' => "service:$name", 'level' => 'bad',
		    'title' => "$name is not running",
		    'text' => ($without{$f} ? "$without{$f} " : '').
			      'If you did not stop it yourself, start it again. If it stops once more, its log says why.',
		    'url' => $url, 'button' => $url ? 'Start it there' : undef,
		    'help' => $url && $url =~ /^\/([\w\-]+)\/$/ ? [ $1 ] : undef });
	}
return \@rv;
}

sub attention_units
{
return undef if (!&foreign_available('init') || !-d '/run/systemd/system');
my $ctl = &has_command('systemctl') || return undef;
my @names = grep { !&attention_told($_) } map { /^\W*([\w@\-\\.:]+)\.service\s/ ? ( $1 ) : ( ) }
	split(/\n/, &backquote_command(quotemeta($ctl).' list-units --type=service --state=failed --no-legend --plain --no-pager 2>/dev/null </dev/null'));
return [ ] if (!@names);
my $list = join(', ', @names > 5 ? (@names[0..4], (@names - 5).' more') : @names);
return [ { 'id' => 'units:'.join(',', sort(@names)), 'level' => 'warn',
	   'title' => @names == 1 ? "The service $names[0] has failed" : scalar(@names).' services have failed',
	   'text' => (@names == 1 ? '' : "$list. ").'The system tried to run '.(@names == 1 ? 'it' : 'them').
		     ', and it ended with an error. Look in the system logs for the reason, then start '.(@names == 1 ? 'it' : 'them').' again.',
	   'url' => '/init/', 'button' => 'See the services', 'help' => [ 'init' ] } ];
}

# Monitors that somebody set up in System and Server Status
sub attention_monitors
{
return undef if (!&foreign_available('status'));
&foreign_require('status');
my %old;
return undef if (!$status::oldstatus_file || !&read_file($status::oldstatus_file, \%old) || !%old);
my @st = stat($status::oldstatus_file);
return undef if ($st[9] < time() - $DAY);
my @s = &status::list_services();
@s = &status::dashboard_visible_monitors(\%status::access, @s) if (defined(&status::dashboard_visible_monitors));
my @down;
foreach my $s (@s) {
	next if ($s->{'nosched'} && $s->{'nosched'} == 1);
	next if (&attention_told($s->{'type'} || ''));
	my $v = $old{$s->{'id'}};
	push(@down, $s) if (defined($v) && $v =~ /(^|=)0(\s|$)/);
	}
return [ map { my $n = &attention_text($_->{'desc'});
	       { 'id' => "monitor:$_->{'id'}", 'level' => 'bad',
		 'title' => "The monitor \x{201c}$n\x{201d} reports a problem",
		 'text' => 'You asked Webmin to watch this. At the last check it was down.',
		 'url' => '/status/', 'button' => 'See the monitors', 'help' => [ 'status' ] } } @down ];
}

# ---------- Certificates and names ----------

sub attention_certs
{
return undef if (!&attention_virtualmin());
my (@rv, $any);
my @doms = &attention_domains();
my %here = map { $_->{'id'} => 1 } @doms;
my $now = time();
foreach my $d (@doms) {
	my $end = $d->{'ssl_cert_expiry'} || next;
	$any++;
	next if ($end > $now + 21*$DAY || $d->{'ssl_same'} && $here{$d->{'ssl_same'}});
	# The file may have been replaced since it was last read
	my @st = stat($d->{'ssl_cert'} || '');
	next if (!@st || ($d->{'ssl_cert_expiry_cache'} || 0) != $st[9]);
	my $used = &virtual_server::domain_has_ssl($d) ||
		   defined(&virtual_server::get_all_domain_service_ssl_certs) &&
		   scalar(my @s = &virtual_server::get_all_domain_service_ssl_certs($d));
	next if (!$used);
	my $left = $end - $now;
	my $auto = $d->{'letsencrypt_renew'};
	my $level = $left < 7*$DAY ? 'bad' : 'warn';
	if ($auto) {
		my $c = &virtual_server::cert_info($d);
		$auto = 0 if ($c && defined(&virtual_server::is_acme_cert) && !&virtual_server::is_acme_cert($c));
		if ($auto && $c) {
			# One that renews by itself only matters once it is late
			my $from = &virtual_server::parse_notafter_date($c->{'notbefore'});
			my $before = defined(&virtual_server::letsencrypt_renewal_before_seconds) ?
				&virtual_server::letsencrypt_renewal_before_seconds($from, $end) : 21*$DAY;
			next if ($left > $before * 0.8);
			$level = $left < $before * 0.35 ? 'bad' : 'warn';
			}
		}
	my $name = &attention_domain_name($d);
	my $why = $auto ? &attention_text($d->{'letsencrypt_last_err'}) : '';
	push(@rv, { 'id' => "cert:$d->{'id'}", 'level' => $left <= 0 ? 'bad' : $level,
		    'title' => $left <= 0 ? "The certificate of $name has expired" :
			       "The certificate of $name expires ".($left < $DAY ? 'today or tomorrow' : 'in '.&attention_days($left)),
		    'text' => ($left <= 0 ? 'Visitors now see a warning instead of the website. ' : 'After '.&attention_date($end).' visitors see a warning instead of the website. ').
			      ($auto ? 'It should renew by itself, but that has not worked.'.($why ? " The last answer was: $why" : ' Request it again to see why.') :
			       "It does not renew by itself. Get a new one there. One from Let's Encrypt is free and can renew by itself."),
		    'url' => "/virtual-server/cert_form.cgi?dom=$d->{'id'}", 'button' => 'Renew it',
		    'help' => [ 'virtual-server', 'cert_form.cgi' ] });
	}
return $any ? \@rv : undef;
}

sub attention_panel_cert
{
return undef if (!&foreign_available('webmin'));
my %m;
&get_miniserv_config(\%m);
my $file = $m{'certfile'} || $m{'keyfile'};
return undef if (!$m{'ssl'} || !$file || !-r $file);
my $out = &backquote_command('openssl x509 -noout -enddate -in '.quotemeta($file).' 2>/dev/null </dev/null');
my $end = &attention_openssl_time($out) || return undef;
my $left = $end - time();
return [ ] if ($left > 14*$DAY);
return [ { 'id' => 'panel-cert', 'level' => $left < 3*$DAY ? 'bad' : 'warn',
	   'title' => $left <= 0 ? 'The certificate of this panel has expired' : 'The certificate of this panel expires in '.&attention_days($left),
	   'text' => 'Your browser then warns you when you open Webmin. You can still sign in, but it is better to renew it.',
	   'url' => '/webmin/edit_ssl.cgi', 'button' => 'Renew it', 'help' => [ 'webmin', 'edit_ssl.cgi' ] } ];
}

sub attention_openssl_time
{
my ($t) = @_;
my %m = ( 'Jan', 0, 'Feb', 1, 'Mar', 2, 'Apr', 3, 'May', 4, 'Jun', 5, 'Jul', 6, 'Aug', 7, 'Sep', 8, 'Oct', 9, 'Nov', 10, 'Dec', 11 );
return undef if (($t || '') !~ /notAfter=(\w{3})\s+(\d+)\s+(\d+):(\d+):(\d+)\s+(\d{4})\s+GMT/ || !exists($m{$1}));
my @t = ($5, $4, $3, $2, $m{$1}, $6);
require Time::Local;
return eval { Time::Local::timegm(@t) };
}

sub attention_names
{
return undef if (!&attention_virtualmin());
my (@rv, $any);
my $now = time();
foreach my $d (&attention_domains()) {
	my $end = $d->{'whois_expiry'} || next;
	$any++;
	next if ($end > $now + 21*$DAY || $d->{'whois_ignore'});
	# Not looked up for a long time, so what is known may be wrong by now
	next if ($d->{'whois_next'} && $now > $d->{'whois_next'} + 2*$DAY);
	my $left = $end - $now;
	my $grace = $d->{'whois_autorenew_period'};
	my $name = &attention_domain_name($d);
	push(@rv, { 'id' => "name:$d->{'id'}", 'level' => !$grace && $left < 7*$DAY ? 'bad' : 'warn',
		    'title' => $left <= 0 ? "The domain name $name has expired" : "The domain name $name expires ".($left < $DAY ? 'today or tomorrow' : 'in '.&attention_days($left)),
		    'text' => $grace ? 'The company you bought it from seems to be renewing it now. Look there to be sure.' :
			      'Without the name, its website and email stop, and somebody else can buy it. Renew it at the company you bought it from. If it renews there by itself, only check that your payment details are right.',
		    'url' => "/virtual-server/summary_domain.cgi?dom=$d->{'id'}", 'button' => 'See the domain',
		    'help' => [ 'virtual-server', 'summary_domain.cgi' ] });
	}
return $any ? \@rv : undef;
}

# ---------- Backups ----------

sub attention_backups
{
return undef if (!&attention_virtualmin() || !defined(&virtual_server::list_scheduled_backups));
my @all = grep { &virtual_server::can_backup_sched($_) } &virtual_server::list_scheduled_backups();
my @on = grep { $_->{'enabled'} } @all;
my $master = &virtual_server::master_admin();
my @doms = &attention_domains();
return undef if (!@doms || !@on && !$master);
my %help = ( 'help' => [ 'virtual-server', 'list_sched.cgi' ] );
my $logs = &attention_backup_logs(@on);
if (!@on) {
	# Somebody who makes them by hand knows what they are doing
	return [ ] if (grep { $_->{'ok'} && $_->{'end'} > time() - 8*$DAY } @{$logs->{'all'}});
	return [ { %help, 'id' => 'no-backups', 'level' => 'warn',
		   'title' => 'Your domains are not being backed up',
		   'text' => 'No automatic backup is set up in Virtualmin. If a disk fails or somebody deletes something, it is gone. If your hosting company makes the backups, you can hide this.',
		   'url' => '/virtual-server/list_sched.cgi', 'button' => 'Set up backups' } ];
	}
my @rv;
foreach my $s (@on) {
	my $l = $logs->{'by'}->{$s->{'id'}} || next;
	my $name = &attention_text($s->{'desc'});
	my $what = $name ne '' ? "The backup \x{201c}$name\x{201d}" : @on > 1 ? 'One of your backups' : 'The backup';
	my $see = "/virtual-server/view_backuplog.cgi?id=".&urlize($l->{'id'});
	my $day = &attention_date($l->{'end'});
	my $late = &attention_backup_every($s);
	if (!$l->{'ok'}) {
		push(@rv, { 'id' => "backup:$s->{'id'}", 'level' => 'bad', 'title' => "$what failed",
			    'text' => "On $day it ended with an error, so do not count on that backup. The report says why. Often the disk is full, or the password of the place it is saved to has changed.",
			    'url' => $see, 'button' => 'Read the report', 'help' => [ 'virtual-server', 'view_backuplog.cgi' ] });
		}
	elsif ($late && $l->{'end'} < time() - $late) {
		push(@rv, { %help, 'id' => "late:$s->{'id'}", 'level' => 'bad', 'title' => "$what has not run since $day",
			    'text' => 'By its schedule it should have. Check that the schedule is still on, and that the Cron service is running.',
			    'url' => '/virtual-server/list_sched.cgi', 'button' => 'See the schedule' });
		}
	elsif (($l->{'errdoms'} || '') =~ /\S/) {
		my @e = split(/\s+/, &attention_text($l->{'errdoms'}));
		push(@rv, { 'id' => "backup:$s->{'id'}", 'level' => 'warn', 'title' => "$what missed ".(@e == 1 ? $e[0] : scalar(@e).' domains'),
			    'text' => "On $day the others were saved, but ".(@e == 1 ? 'this one' : 'these').' had an error. The report says why.',
			    'url' => $see, 'button' => 'Read the report', 'help' => [ 'virtual-server', 'view_backuplog.cgi' ] });
		}
	}
return \@rv;
}

# attention_backup_logs(schedule, ...)
# The newest report of each schedule, without reading what they all printed
sub attention_backup_logs
{
my %want = map { $_->{'id'} => 1 } @_;
my %rv = ( 'by' => { }, 'all' => [ ] );
my $dir = $virtual_server::backups_log_dir;
opendir(my $dh, $dir || '') || return \%rv;
my @ids = grep { /^\d+-\d+(-\d+)?$/ } readdir($dh);
closedir($dh);
my %t = map { $_ => /^(\d+)/ ? $1 : 0 } @ids;
@ids = sort { $t{$b} <=> $t{$a} } @ids;
@ids = @ids[0..399] if (@ids > 400);
foreach my $id (@ids) {
	last if (%want ? !(grep { !$rv{'by'}->{$_} } keys %want) : $t{$id} < time() - 8*$DAY);
	my %l;
	&read_file("$dir/$id", \%l) || next;
	$l{'id'} = $id;
	$l{'end'} ||= $t{$id};
	push(@{$rv{'all'}}, \%l);
	my $s = $l{'sched'};
	$rv{'by'}->{$s} = \%l if (defined($s) && $want{$s} && !$rv{'by'}->{$s});
	}
return \%rv;
}

# attention_backup_every(&schedule)
# After how long without a report a schedule is late, if that can be told
sub attention_backup_every
{
my ($s) = @_;
if (my $x = $s->{'special'}) {
	my %x = ( 'hourly' => 2*$DAY, 'daily' => 2.5*$DAY, 'midnight' => 2.5*$DAY, 'weekly' => 9*$DAY, 'monthly' => 40*$DAY );
	return $x{$x};
	}
my ($d, $m, $w) = map { defined($_) ? $_ : '' } @$s{'days', 'months', 'weekdays'};
return undef if ($m ne '*');
return 2.5*$DAY if ($d eq '*' && $w eq '*');
return 9*$DAY if ($d eq '*' && $w ne '');
return 40*$DAY if ($w eq '*' && $d ne '');
return undef;
}

# ---------- Updates ----------

sub attention_updates
{
return undef if (!&foreign_available('package-updates'));
my $info = &attention_info();
return undef if (!$info || !$info->{'poss'});
my @rv;
my @sec = grep { $_->{'security'} } @{$info->{'poss'}};
if (@sec) {
	my @n = map { &attention_text($_->{'name'}) } @sec;
	my $list = join(', ', @n > 4 ? (@n[0..3], (@n - 4).' more') : @n);
	push(@rv, { 'id' => 'security', 'level' => 'warn',
		    'title' => @sec == 1 ? '1 security update is waiting' : scalar(@sec).' security updates are waiting',
		    'text' => "$list. They close holes that others already know about, so install them soon.",
		    'url' => '/package-updates/index.cgi?mode=security', 'button' => 'See the updates',
		    'help' => [ 'package-updates' ] });
	}
if ($info->{'reboot'}) {
	my %i = &foreign_available('init') ? &get_module_acl(undef, 'init') : ( );
	push(@rv, { 'id' => 'reboot', 'level' => 'warn', 'title' => 'The server needs a restart',
		    'text' => 'Updates are installed that only work after it. Your websites and email are away for a few minutes, so choose a quiet moment. You are asked once more before it happens.',
		    $i{'reboot'} ? ( 'url' => '/init/reboot.cgi', 'button' => 'Restart' ) : ( ),
		    'help' => [ 'init', 'reboot.cgi' ] });
	}
return \@rv;
}

# ---------- Email ----------

sub attention_queue
{
return undef if (!&foreign_available('postfix'));
my %a = &get_module_acl(undef, 'postfix');
return undef if (!$a{'mailq'});
my %c = &foreign_config('postfix');
my $dir = ($c{'mailq_dir'} || '/var/spool/postfix').'/deferred';
return undef if (!-d $dir);
my $n = &attention_count($dir);
return [ ] if ($n < 50);
return [ { 'id' => 'queue', 'level' => $n >= 500 ? 'bad' : 'warn',
	   'title' => ($n >= 5000 ? 'More than 5000' : $n).' emails could not be delivered yet',
	   'text' => 'The server keeps trying. If you did not send that many, somebody may be using a mailbox or a website form of yours to send spam: look at who sends them.',
	   'url' => '/postfix/mailq.cgi', 'button' => 'See the emails', 'help' => [ 'postfix', 'mailq.cgi' ] } ];
}

# attention_count(directory)
# How many emails wait below a directory, up to 5000
sub attention_count
{
my ($n, @dirs) = (0, $_[0]);
while(@dirs && $n < 5000) {
	my $d = shift(@dirs);
	opendir(my $dh, $d) || next;
	foreach my $f (readdir($dh)) {
		next if ($f =~ /^\./);
		if (length($f) == 1) { push(@dirs, "$d/$f"); } else { $n++; }
		}
	closedir($dh);
	}
return $n;
}

# ---------- Space of each domain ----------

sub attention_quotas
{
my $info = &attention_vinfo();
return undef if (!$info || !$info->{'quota'} || !@{$info->{'quota'}});
my (@rv, $any);
my %here = map { $_->{'id'} => $_ } &attention_domains();
foreach my $q (@{$info->{'quota'}}) {
	my ($d, $used, $limit, $db) = @$q;
	next if (!$limit || !ref($d) || !$here{$d->{'id'} || ''});
	$any++;
	my $p = ($used + ($db || 0)) * 100 / $limit;
	next if ($p < 90);
	my $name = &attention_domain_name($here{$d->{'id'}});
	push(@rv, { 'id' => "quota:$d->{'id'}", 'level' => $p >= 98 ? 'bad' : 'warn',
		    'title' => $p >= 100 ? "$name has used all its space" : "$name has used ".int($p).'% of its space',
		    'text' => 'It has '.&attention_size($used + ($db || 0)).' of '.&attention_size($limit).
			      '. When it is full, its website cannot save anything and its mailboxes take no more email.',
		    'url' => "/virtual-server/usage.cgi?dom=$d->{'id'}", 'button' => 'See what fills it',
		    'help' => [ 'virtual-server', 'usage.cgi' ] });
	}
return $any ? \@rv : undef;
}

1;
