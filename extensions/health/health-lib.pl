# File:        health-lib.pl
# Created:     2026-12-30 15:27, by Mark Storey & Claude
# Modified:    2027-01-02 06:51
# Description: The health check of one domain: is it set up properly, as seen from outside?

#
# Meridian for Webmin (https://github.com/ozhelipal-mss/meridian)
# Licensed under MIT
#
# The health check of one domain: is it set up properly, as seen from outside?
# It changes nothing. What it finds is a list of
#   state   ok, info, warn (better put right), bad (does not work) or
#           unknown (could not be found out)
#   title   what was found
#   text    what that means, in plain words
#   steps   what to do, in order
#   record  { name, type, value } of the DNS record that is missing
#   url     where to do it, and button says what is there
#   help    [ module, page ] of the guide
#
use strict;
use warnings;
no warnings 'once';
require("$ENV{'THEME_ROOT'}/extensions/help/help-lib.pl");
require("$ENV{'THEME_ROOT'}/extensions/attention/attention-lib.pl");
require("$ENV{'THEME_ROOT'}/extensions/health/dns.pl");
our (%gconfig, $var_directory);

my $DAY = 24*60*60;
my ($d, %a);

# Addresses of Cloudflare, https://www.cloudflare.com/ips/
my @cloudflare = qw(173.245.48.0/20 103.21.244.0/22 103.22.200.0/22 103.31.4.0/22 141.101.64.0/18
	108.162.192.0/18 190.93.240.0/20 188.114.96.0/20 197.234.240.0/22 198.41.128.0/17
	162.158.0.0/15 104.16.0.0/13 104.24.0.0/14 172.64.0.0/13 131.0.72.0/22
	2400:cb00::/32 2606:4700::/32 2803:f800::/32 2405:b500::/32 2405:8100::/32 2a06:98c0::/29 2c0f:f248::/32);
my @private = qw(10.0.0.0/8 172.16.0.0/12 192.168.0.0/16 127.0.0.0/8 169.254.0.0/16 100.64.0.0/10 0.0.0.0/8 fc00::/7 fe80::/10 ::1/128);

my @groups = (
	[ 'name', 'Domain name', [ \&health_registered, \&health_nameservers, \&health_address ] ],
	[ 'web', 'Website', [ \&health_web, \&health_cert ] ],
	[ 'mail', 'Email', [ \&health_mx, \&health_listens, \&health_spf, \&health_dkim, \&health_dmarc, \&health_reverse ] ],
	[ 'care', 'Backup and settings', [ \&health_backup, \&health_space, \&health_settings ] ],
	);

# ---------- Which domains ----------

# health_can([id])
# The domain, if this person may see it, or else what to tell them
sub health_can
{
my ($id) = @_;
return (undef, 'This page needs Virtualmin.') if (!&attention_virtualmin());
return (undef, undef) if (!defined($id));
my $x = $id =~ /^\d+$/ ? &virtual_server::get_domain($id) : undef;
return (undef, 'You may not see this domain, or it is no longer there.') if (!$x || !&virtual_server::can_edit_domain($x));
return ($x, undef);
}

sub health_dir { return "$var_directory/modules/meridian/health"; }

# health_list()
# Every domain, with how the last check went
sub health_list
{
my @rv;
foreach my $x (&virtual_server::list_visible_domains()) {
	my %s;
	&read_file(&health_dir()."/$x->{'id'}", \%s) if (-r &health_dir()."/$x->{'id'}");
	push(@rv, { 'id' => $x->{'id'}, 'name' => &attention_domain_name($x), 'off' => $x->{'disabled'} ? 1 : 0,
		    $s{'at'} && $s{'dom'} eq $x->{'dom'} ? ( 'at' => $s{'at'}+0, 'bad' => $s{'bad'}+0, 'warn' => $s{'warn'}+0, 'first' => $s{'first'} ) : ( ) });
	}
return [ sort { $a->{'name'} cmp $b->{'name'} } @rv ];
}

sub health_save
{
my ($r) = @_;
my $dir = &health_dir();
&make_dir("$var_directory/modules/meridian", 0700, 1);
&make_dir($dir, 0700);
my @all = map { @{$_->{'items'}} } @{$r->{'groups'}};
my ($first) = ((grep { $_->{'state'} eq 'bad' } @all), (grep { $_->{'state'} eq 'warn' } @all));
eval {
	local $main::error_must_die = 1;
	my $t = $first ? $first->{'title'} : '';
	utf8::encode($t) if (utf8::is_utf8($t));
	&write_file("$dir/$r->{'id'}", { 'dom' => $d->{'dom'}, 'at' => $r->{'at'}, 'bad' => $r->{'bad'}, 'warn' => $r->{'warn'}, 'first' => $t });
	};
# Those of domains that are gone
if (opendir(my $dh, $dir)) {
	foreach my $f (readdir($dh)) {
		&unlink_file("$dir/$f") if ($f =~ /^\d+$/ && !&virtual_server::get_domain($f));
		}
	closedir($dh);
	}
}

# ---------- The check ----------

sub health_check
{
($d) = @_;
%a = ( );
&dns_forget();
my $master = &virtual_server::master_admin();
&dns_servers(&unique(grep { $_ && (&check_ipaddress($_) || &check_ip6address($_)) }
	$virtual_server::config{'dns_lookup_server'}, '1.1.1.1', '8.8.8.8', '9.9.9.9'));
my $rv = { 'id' => $d->{'id'}, 'name' => &attention_domain_name($d), 'at' => time(), 'groups' => [ ], 'bad' => 0, 'warn' => 0 };
if ($d->{'disabled'}) {
	$rv->{'groups'} = [ { 'id' => 'name', 'title' => 'Domain', 'items' => [ { 'state' => 'warn', 'title' => 'This domain is switched off',
		'text' => 'Its website shows a notice, and its email may not work. The other checks say little until it is on again.',
		'url' => "/virtual-server/enable_domain.cgi?dom=$d->{'id'}", 'button' => 'Switch it on' } ] } ];
	delete(@{$rv->{'groups'}->[0]->{'items'}->[0]}{'url', 'button'}) if (!$master);
	$rv->{'warn'} = 1;
	&health_save($rv);
	return $rv;
	}
open(my $null, ">", "/dev/null");
my $was = select($null);
my $ready = eval { local $main::error_must_die = 1; local $SIG{'__WARN__'} = sub { }; &health_prepare(); 1; };
my $err = $@;
select($was);
die ref($err) ? "The check could not start\n" : $err if (!$ready);
foreach my $g (@groups) {
	my @items;
	foreach my $func (@{$g->[2]}) {
		my @got;
		my $out = select($null);
		my $ok = eval {
			local $main::error_must_die = 1;
			local $SIG{'__WARN__'} = sub { };
			local $SIG{'ALRM'} = sub { die "too slow\n" };
			alarm(25);
			@got = &$func();
			alarm(0);
			1;
			};
		my $why = $@;
		alarm(0);
		select($out);
		if (!$ok) {
			my %what = ( \&health_registered => 'the registration', \&health_nameservers => 'the name servers', \&health_address => 'the address',
				     \&health_web => 'the website', \&health_cert => 'the certificate', \&health_mx => 'where email goes', \&health_listens => 'the mail server',
				     \&health_spf => 'SPF', \&health_dkim => 'DKIM', \&health_dmarc => 'DMARC', \&health_reverse => 'the reverse name',
				     \&health_backup => 'the backups', \&health_space => 'the space', \&health_settings => 'the settings' );
			@got = ( { 'state' => 'unknown', 'title' => 'Could not check '.$what{$func},
				   'text' => $why eq "too slow\n" ? 'It took too long. Try again later.' : 'Something went wrong. '.($master ? &attention_text(ref($why) ? '' : $why) : '') } );
			}
		push(@items, @got);
		}
	foreach my $i (@items) {
		# What this person has no page for, somebody else has to do
		if (!$i->{'url'} && grep { /with the button/ } @{$i->{'steps'} || []}) {
			$i->{'steps'} = [ 'You cannot change this with your account. Ask the person who manages this server, and show them this page.' ];
			}
		}
	push(@{$rv->{'groups'}}, { 'id' => $g->[0], 'title' => $g->[1], 'items' => \@items }) if (@items);
	foreach my $i (@items) { $rv->{$i->{'state'}}++ if ($i->{'state'} =~ /^(bad|warn)$/); }
	}
&health_save($rv);
return $rv;
}

# health_prepare()
# What several checks need: the addresses of this server, and which DNS counts
sub health_prepare
{
my $dom = $d->{'dom'};
my $c = \%virtual_server::config;
my @mine = ($d->{'dns_ip'}, $d->{'ip'}, $c->{'dns_ip'}, &virtual_server::get_default_ip());
my @mine6 = ($d->{'dns_ip6'}, $d->{'ip6'}, $c->{'dns_ip6'});
push(@mine, $c->{'external_ip_cache'});
push(@mine6, $c->{'external_ipv6_cache'});
foreach my $i (eval { &foreign_require('net'); &net::active_interfaces() }) {
	push(@mine, $i->{'address'});
	push(@mine6, @{$i->{'address6'} || []});
	}
@mine = &unique(grep { $_ && &check_ipaddress($_) } @mine);
@mine6 = &unique(grep { $_ && &check_ip6address($_) } @mine6);
if (!grep { !&health_private($_) } @mine) {
	# Behind a router. Virtualmin knows how to ask for the address that others see
	my $x = eval { local $SIG{'ALRM'} = sub { die }; alarm(12); my $r = &virtual_server::get_external_ip_address(0, 4); alarm(0); $r; };
	alarm(0);
	push(@mine, $x) if ($x && &check_ipaddress($x));
	}
$a{'mine'} = { map { &health_ip($_) => 1 } @mine, @mine6 };
my @pub = grep { !&health_private($_) } @mine;
my @want = grep { $_ && !&health_private($_) } ($d->{'dns_ip'}, $d->{'ip'});
$a{'ip'} = $want[0] || $pub[0];
$a{'ip6'} = (grep { $_ && &check_ip6address($_) && !&health_private($_) } ($d->{'dns_ip6'}, $d->{'ip6'}))[0];
# Email leaves from the main address of the server, whatever the domain has
my $def = &virtual_server::get_default_ip();
if ($d->{'mail'} && defined(&virtual_server::get_domain_dependent)) {
	# Unless Virtualmin was told to send it from the address of the domain
	my $dep = eval { &virtual_server::get_domain_dependent($d) };
	$def = $dep if ($dep && &check_ipaddress($dep));
	}
$a{'out'} = $def && !&health_private($def) ? $def : (grep { $_ && !&health_private($_) } ($c->{'external_ip_cache'}, $c->{'dns_ip'}))[0] || $a{'ip'};
my $r = &dns_ask($dom, 'A');
$a{'silent'} = &dns_silent();
$a{'code'} = $r ? $r->{'code'} : undef;
# The zone that Virtualmin keeps, and whether anybody asks it
$a{'recs'} = $d->{'dns'} ? [ eval { &virtual_server::get_domain_dns_records($d) } ] : [ ];
my @ns = map { lc($_) } &dns_values($dom, 'NS');
$a{'ns'} = \@ns;
my @here = map { my $n = lc($_->{'values'}->[0]); $n .= ".$dom" if ($n !~ /\.$/); $n =~ s/\.$//; $n } grep { $_->{'type'} eq 'NS' && $_->{'name'} eq "$dom." } @{$a{'recs'}};
$a{'elsewhere'} = @ns && (!$d->{'dns'} || @here && !(grep { my $n = $_; grep { $_ eq $n } @here } @ns)) ? 1 : 0;
$a{'editdns'} = $d->{'dns'} && !$a{'elsewhere'};
}

sub health_ip { my $f = $_[0] =~ /:/ ? Socket::AF_INET6() : Socket::AF_INET(); my $p = Socket::inet_pton($f, $_[0]); return defined($p) ? Socket::inet_ntop($f, $p) : $_[0]; }
sub health_private { my ($ip) = @_; return scalar(grep { &dns_within($ip, $_) } @private); }
sub health_cloudflare { my ($ip) = @_; return scalar(grep { &dns_within($ip, $_) } @cloudflare); }
sub health_mine { return $a{'mine'}->{$_[0]}; }

# health_local(name, type)
# The values of a record in the zone that Virtualmin keeps
sub health_local
{
my ($n, $t) = @_;
return map { $t eq 'TXT' ? join('', @{$_->{'values'}}) : $t eq 'MX' ? $_->{'values'}->[1] : $_->{'values'}->[0] }
	grep { ($_->{'type'} eq $t || $t eq 'TXT' && $_->{'type'} eq 'SPF') && lc($_->{'name'}) eq "$n." } @{$a{'recs'}};
}

# health_record(what, name, type, value, [page], [button])
# How to add or change a record, wherever the records of this domain are kept
sub health_record
{
my ($do, $name, $type, $value, $page, $button) = @_;
my %rv = ( 'record' => { 'name' => $name, 'type' => $type, 'value' => $value } );
my $there = grep { my $x = $_; $x =~ s/\s+/ /g; $x eq $value } &health_local($name, $type);
if ($a{'editdns'} && $there) {
	$rv{'steps'} = [ 'The right record is already in Virtualmin, but others do not see it yet. If you changed it today, wait: it can take a day.',
			 'If it is older than that, restart the DNS server and check again.' ];
	if (&foreign_available('bind8')) { $rv{'url'} = '/bind8/'; $rv{'button'} = 'Open the DNS server'; }
	return %rv;
	}
if ($a{'editdns'}) {
	my $can = $page ? &virtual_server::can_edit_dns($d) : &virtual_server::can_edit_records($d);
	$rv{'steps'} = [ $can ? ($page ? 'Open the page with the button.' : 'Open the DNS records with the button.') : 'Ask the person who manages this server to do this.',
			 $page ? 'Set it so that the record below comes out, and save.' : ($do eq 'add' ? 'Add the record below.' : 'Change the record so that it reads as below.'),
			 'Check again after an hour. Others can keep the old answer for up to a day.' ];
	if ($can) {
		$rv{'url'} = $page ? "/virtual-server/$page?dom=$d->{'id'}" : "/virtual-server/list_records.cgi?dom=$d->{'id'}";
		$rv{'button'} = $button || 'Open the DNS records';
		}
	}
else {
	$rv{'steps'} = [ 'Sign in where the DNS of this domain is managed. '.(@{$a{'ns'}} ? 'Its name servers are '.join(' and ', @{$a{'ns'}}[0..($#{$a{'ns'}} > 1 ? 1 : $#{$a{'ns'}})]).'. ' : '').'Often that is the company you bought the name from.',
			 $do eq 'add' ? 'Add the record below. Some companies want only the part of the name before your domain, or @ for the domain itself.' : 'Change the record so that it reads as below. If there are several of the same kind, keep only this one.',
			 'Check again after an hour. Others can keep the old answer for up to a day.' ];
	}
return %rv;
}

sub health_list_of { my @l = @_; my $n = @l; @l = (@l[0..3], ($n - 4).' more') if ($n > 5); return @l < 2 ? join('', @l) : join(', ', @l[0..$#l-1])." and $l[-1]"; }

# Names that work are needed for most of what is asked about email
sub health_works { return !$a{'silent'} && defined($a{'code'}) && $a{'code'} == 0; }

# ---------- Domain name ----------

sub health_registered
{
my $end = $d->{'whois_expiry'} || return ( );
my $now = time();
return ( ) if ($d->{'whois_next'} && $now > $d->{'whois_next'} + 2*$DAY);
my $left = $end - $now;
return ( { 'state' => 'ok', 'title' => 'The name is registered until '.&attention_date($end) } ) if ($left > 30*$DAY);
return ( { 'state' => $left < 7*$DAY ? 'bad' : 'warn', 'title' => $left <= 0 ? 'The registration of the name has ended' : 'The registration of the name ends in '.&attention_days($left),
	   'text' => 'Without the name, its website and email stop, and somebody else can buy it.',
	   'steps' => [ 'Sign in at the company you bought the name from.', 'Renew it there. If it renews by itself, check that your payment details are right.' ] } );
}

sub health_nameservers
{
my $dom = $d->{'dom'};
if ($a{'silent'}) {
	return ( { 'state' => 'unknown', 'title' => 'Public DNS servers could not be asked', 'text' => 'So it is not known what others see of this domain. A firewall may stop this server from asking (port 53, outgoing). The checks that need it were left out.' } );
	}
my $code = $a{'code'};
if (!defined($code) || $code != 0 && $code != 3) {
	return ( { 'state' => 'bad', 'title' => 'The name servers of this domain do not give an answer', 'text' => 'Others cannot find the website, and email to it is not delivered.',
		   'steps' => [ $d->{'dns'} ? 'Check that the DNS server of this server is running, and that the firewall lets port 53 in, both TCP and UDP.' : 'Ask the company that manages the DNS of this domain.',
				'If DNSSEC was switched on or off lately, compare the DS record at the company you bought the name from. A wrong one has the same effect.' ],
		   &foreign_available('bind8') && $d->{'dns'} ? ( 'url' => '/bind8/', 'button' => 'Open the DNS server' ) : ( ) } );
	}
if ($code == 3) {
	my $sub = $d->{'dns_submode'} || $d->{'subdom'};
	return ( { 'state' => 'bad', 'title' => 'The internet does not know this name', 'text' => "Nobody can open $dom or send email to it. For a name that you only use for testing, that is as it should be.",
		   'steps' => [ $sub ? 'Add a record for it where the DNS of the main domain is managed.' : 'Check that the name is registered and paid for, and that there is no typing error in it.',
				$sub ? ( ) : 'At the company you bought it from, enter the name servers that it should use.', 'Check again. After a change it can take a day.' ] } );
	}
my @ns = @{$a{'ns'}};
return ( ) if (!@ns);
if (!$d->{'dns'}) {
	return ( { 'state' => 'info', 'title' => 'DNS is managed outside this server', 'text' => 'The name servers are '.&health_list_of(@ns).'. Records are changed there.' } );
	}
if ($a{'elsewhere'}) {
	return ( { 'state' => 'info', 'title' => 'The DNS records in Virtualmin are not the ones that count', 'text' => 'The internet asks '.&health_list_of(@ns).", so what you change under DNS Records in Virtualmin has no effect. That is fine if you manage DNS there on purpose. If not, enter this server's name servers at the company you bought the name from.",
		   'help' => [ 'virtual-server', 'list_records.cgi' ] } );
	}
return ( { 'state' => 'ok', 'title' => 'The name servers answer', 'text' => &health_list_of(@ns).'.' } );
}

sub health_address
{
return ( ) if (!&health_works() || !&virtual_server::domain_has_website($d));
my $dom = $d->{'dom'};
my @rv;
my $ip = $a{'ip'};
my (@right, %wrong, @none, @cf);
foreach my $n ($dom, $d->{'subdom'} || $dom =~ /^www\./ ? ( ) : ("www.$dom")) {
	my @v4 = &dns_values($n, 'A');
	my @v6 = &dns_values($n, 'AAAA');
	if (grep { &health_cloudflare($_) } @v4, @v6) { push(@cf, $n); next; }
	if (!@v4 && !@v6) { push(@none, $n); next; }
	my @bad = grep { !&health_mine($_) } @v4;
	if (@bad) { $wrong{$n} = \@bad; }
	elsif (@v4 || grep { &health_mine($_) } @v6) { push(@right, $n); }
	my @bad6 = grep { !&health_mine($_) } @v6;
	if (@bad6 && !@bad) {
		push(@rv, { 'state' => 'warn', 'title' => "$n has an IPv6 address of another server", 'text' => "It points to $bad6[0]. Visitors with IPv6, such as many phones, can then end up elsewhere or wait a long time.",
			    'steps' => [ $a{'ip6'} ? "Change the AAAA record of $n to $a{'ip6'}." : "Delete the AAAA record of $n. This server has no public IPv6 address for this domain.", 'Check again after an hour.' ],
			    $a{'editdns'} && &virtual_server::can_edit_records($d) ? ( 'url' => "/virtual-server/list_records.cgi?dom=$d->{'id'}", 'button' => 'Open the DNS records' ) : ( ) });
		}
	}
if (@cf) {
	$a{'cf'} = 1;
	push(@rv, { 'state' => 'info', 'title' => &health_list_of(@cf).(@cf > 1 ? ' go' : ' goes').' through Cloudflare', 'text' => 'Visitors reach Cloudflare first, and Cloudflare asks your server. Check there that the address of your server is '.($ip || 'right').'. That cannot be seen from outside.' });
	}
if (!$ip && %wrong) {
	my ($n) = sort(keys %wrong);
	unshift(@rv, { 'state' => 'unknown', 'title' => "$n points to $wrong{$n}->[0]", 'text' => 'The public address of this server is not known, because it is behind a router. Compare it with the one from your hosting company.' });
	return @rv;
	}
foreach my $n (sort { length($a) <=> length($b) } keys %wrong) {
	unshift(@rv, { 'state' => $n eq $dom ? 'bad' : 'warn', 'title' => "$n points to another server", 'text' => "It leads to $wrong{$n}->[0], and this server is $ip. Visitors do not get the website that is here. If you are still moving it to this server, change this as the last step.",
		       &health_record('change', $n, 'A', $ip) });
	}
foreach my $n (@none) {
	unshift(@rv, { 'state' => $n eq $dom ? 'bad' : 'warn', 'title' => "$n has no address", 'text' => $n eq $dom ? 'Nobody can open the website by this name.' : 'Some people type www out of habit, and they get an error.',
		       $ip ? &health_record('add', $n, 'A', $ip) : ( ) });
	}
unshift(@rv, { 'state' => 'ok', 'title' => &health_list_of(@right).(@right > 1 ? ' point' : ' points').' to this server' }) if (@right);
return @rv;
}

# ---------- Website ----------

# health_get(ssl, host)
# Asks this server itself, as a visitor would. Returns { status, to, body,
# secs, ssl (what openssl said) } or a text that says why not
sub health_get
{
my ($ssl, $host) = @_;
my $key = ($ssl ? 's:' : 'h:').$host;
return $a{$key} if (exists($a{$key}));
my $ip = $d->{'ip'} && &check_ipaddress($d->{'ip'}) ? $d->{'ip'} : $d->{'ip6'};
my $port = $ssl ? $d->{'web_sslport'} || 443 : $d->{'web_port'} || 80;
my $ask = "GET / HTTP/1.1\r\nHost: $host\r\nUser-Agent: Mozilla/5.0 (Meridian health check)\r\nAccept: text/html,*/*\r\nAccept-Encoding: identity\r\nConnection: close\r\n\r\n";
require Time::HiRes;
my $t = Time::HiRes::time();
my $all = '';
my %rv;
if ($ssl) {
	my $at = $ip =~ /:/ ? "[$ip]:$port" : "$ip:$port";
	my $file = &transname();
	open(my $fh, ">", $file) || die "cannot write\n";
	print $fh $ask;
	close($fh);
	# It is read as it comes, so that a page without an end does not take all the time
	my $pid = open(my $out, "-|", "exec openssl s_client -connect ".quotemeta($at)." -servername ".quotemeta($host)." -showcerts -ign_eof <".quotemeta($file)." 2>/dev/null");
	$all = $pid ? &health_read($out, 12, sub { $_[0] =~ /^HTTP\/[\d.]+ \d+.*?\r?\n\r?\n/ms }) : '';
	kill('TERM', $pid) if ($pid);
	close($out);
	&unlink_file($file);
	$rv{'ssl'} = $all;
	return $a{$key} = "Nothing answers on port $port" if ($all !~ /BEGIN CERTIFICATE/);
	$all =~ s/^.*?(?=^HTTP\/[\d.]+ \d)//ms || ($all = '');
	}
else {
	my $s = IO::Socket::IP->new('PeerHost' => $ip, 'PeerPort' => $port, 'Proto' => 'tcp', 'Timeout' => 5);
	return $a{$key} = "Nothing answers on port $port" if (!$s);
	print $s $ask;
	$s->flush();
	$all = &health_read($s, 12, sub { $_[0] =~ /^HTTP.*?\r?\n\r?\n/s });
	close($s);
	}
$rv{'secs'} = $a{'first'} ? $a{'first'} - $t : Time::HiRes::time() - $t;
if ($all =~ /^HTTP\/[\d.]+ (\d{3})/) {
	$rv{'status'} = $1;
	my ($head, $body) = split(/\r?\n\r?\n/, $all, 2);
	$rv{'to'} = $1 if ($head =~ /^Location:\s*(\S+)/im);
	$rv{'body'} = $body || '';
	}
return $a{$key} = \%rv;
}

# health_read(handle, seconds, enough)
# Reads until it ends, or for a moment longer once there is enough
sub health_read
{
my ($fh, $secs, $enough) = @_;
my $w = IO::Select->new($fh);
my $all = '';
my $end = Time::HiRes::time() + $secs;
delete($a{'first'});
while((my $left = $end - Time::HiRes::time()) > 0) {
	last if (!$w->can_read($left));
	last if (!sysread($fh, my $part, 32768));
	$all .= $part;
	if (!$a{'first'} && &$enough($all)) {
		$a{'first'} = Time::HiRes::time();
		$end = $a{'first'} + 1 if ($end > $a{'first'} + 1);
		}
	last if (length($all) > 262144);
	}
return $all;
}

sub health_web
{
return ( ) if (!&virtual_server::domain_has_website($d));
my $dom = $d->{'dom'};
my $has = &virtual_server::domain_has_ssl($d);
my $plain = &health_get(0, $dom);
my $r = $has ? &health_get(1, $dom) : $plain;
my @rv;
if (!ref($plain) && (!$has || !ref($r))) {
	return ( { 'state' => 'bad', 'title' => 'The web server does not answer', 'text' => 'No website on this address can be opened.',
		   'steps' => [ 'Start the web server. If it does not start, its error log says why.' ],
		   &foreign_available('apache') ? ( 'url' => '/apache/', 'button' => 'Open the web server' ) : ( ) } );
	}
if (!ref($plain)) {
	push(@rv, { 'state' => 'warn', 'title' => 'Nothing answers at http://', 'text' => 'Visitors who type the name without https can get an error.', 'steps' => [ 'Let the web server listen on port 80 too, and send visitors on to https.' ] });
	}
if ($has && !ref($r)) {
	push(@rv, { 'state' => 'bad', 'title' => 'Nothing answers at https://', 'text' => 'Browsers try https first, so many visitors get an error.', 'steps' => [ 'Restart the web server. If it still does not answer there, look in its error log.' ],
		    &foreign_available('apache') ? ( 'url' => '/apache/', 'button' => 'Open the web server' ) : ( ) });
	$r = $plain;
	}
my $s = $r->{'status'};
my $to = $r->{'to'};
$to = '' if (!defined($to));
my $secure = ref($plain) && ($plain->{'to'} || '') =~ /^https:\/\//i;
if (!$s) {
	push(@rv, { 'state' => 'bad', 'title' => 'The website gives no page', 'text' => 'The web server took the question, but nothing came within 12 seconds. Often the program behind the website, such as PHP, hangs.',
		    'steps' => [ 'Restart PHP or the program of the website.', 'If it comes back, look in the error log of the domain at the time it happened.' ] });
	}
elsif ($has && ($to =~ /^https:\/\/\Q$dom\E(:443)?\/?$/i || $to =~ /^http:\/\/\Q$dom\E(:80)?\/?$/i && $secure)) {
	push(@rv, { 'state' => 'bad', 'title' => 'The website sends visitors round in a circle', 'text' => 'The browser gives up and says that there were too many redirects.',
		    'steps' => [ 'Look at the redirects of the domain, at its .htaccess file, and at the address in the settings of the website. Two of them send visitors in opposite directions.' ],
		    &virtual_server::can_edit_redirect() ? ( 'url' => "/virtual-server/list_redirects.cgi?dom=$d->{'id'}", 'button' => 'See the redirects' ) : ( ) });
	}
elsif ($s >= 500) {
	push(@rv, { 'state' => 'bad', 'title' => "The website shows an error ($s)", 'text' => $s == 503 ? 'It says that it is not available now. The website may be in maintenance, or PHP is not running.' : 'Something in the website, or in the PHP that runs it, fails.',
		    'steps' => [ 'Open the error log of the domain. The last lines name the file with the error.', 'If it began after an update of a plugin or of PHP, undo that.' ] });
	}
elsif ($s == 404 || $s == 403) {
	push(@rv, { 'state' => 'warn', 'title' => $s == 404 ? 'The website has no first page' : 'The first page may not be opened', 'text' => $s == 404 ? 'The web server works, but there is no page at /.' : 'Usually there is no index file yet, or the web server may not read it. Some websites also refuse checks like this one: if it opens in your browser, all is well.',
		    'steps' => [ 'Put index.html or index.php in the public_html folder of the domain, or install the website.' ],
		    &foreign_available('filemin') ? ( 'help' => [ 'filemin' ] ) : ( ) });
	}
elsif ($s == 401) { push(@rv, { 'state' => 'info', 'title' => 'The website asks for a password', 'text' => 'So it was not looked at further.' }); }
elsif ($s >= 400) { push(@rv, { 'state' => 'warn', 'title' => "The website answers with an error ($s)", 'text' => 'Some websites refuse checks like this one. If it opens in your browser, all is well.' }); }
else {
	my $secs = sprintf("%.1f", $r->{'secs'} || 0);
	if (($r->{'body'} || '') =~ /<title>\s*Index of \//i) {
		push(@rv, { 'state' => 'warn', 'title' => 'Visitors see a list of your files', 'text' => 'There is no first page, so the web server shows what is in the folder. Others can look for backups and passwords that way.',
			    'steps' => [ 'Put index.html or index.php in the public_html folder of the domain.', 'Or switch off the list: Options -Indexes in the .htaccess file.' ] });
		}
	elsif ($secs >= 3) {
		push(@rv, { 'state' => 'warn', 'title' => "The website is slow: $secs seconds", 'text' => 'That is only the time until the server begins to answer. Visitors leave when they have to wait, and search engines look at it too.',
			    'steps' => [ 'Check again in a minute. The first visit after a pause can be slow.', 'If it stays slow, look at the load of the server, then at the plugins of the website.' ] });
		}
	else {
		my ($host) = $to =~ /^https?:\/\/([^\/:]+)/i;
		my $away = $host && lc($host) ne $dom && lc($host) ne "www.$dom";
		push(@rv, { 'state' => 'ok', 'title' => $away ? 'The website sends visitors to '.&attention_text($host) : 'The website answers', 'text' => $away ? undef : "In $secs seconds, asked from this server itself." });
		}
	}
if ($has && ref($plain) && ref($a{"s:$dom"})) {
	if ($secure) { push(@rv, { 'state' => 'ok', 'title' => 'Visitors at http are sent to https' }); }
	elsif (($plain->{'status'} || 0) < 400) {
		push(@rv, { 'state' => 'warn', 'title' => 'Visitors at http are not sent to https', 'text' => 'Those who follow an old link stay on the version that is not secure. The browser then says so beside the address.',
			    'steps' => [ 'Open the redirects and choose to send the whole website from http to https.' ], 'help' => [ 'virtual-server', 'list_redirects.cgi' ],
			    &virtual_server::can_edit_redirect() ? ( 'url' => "/virtual-server/list_redirects.cgi?dom=$d->{'id'}", 'button' => 'Open the redirects' ) : ( ) });
		}
	}
return @rv;
}

sub health_cert
{
return ( ) if (!&virtual_server::domain_has_website($d));
my $dom = $d->{'dom'};
my %go = ( 'help' => [ 'virtual-server', 'cert_form.cgi' ], &virtual_server::can_edit_ssl() ? ( 'url' => "/virtual-server/cert_form.cgi?dom=$d->{'id'}", 'button' => 'Open the certificate' ) : ( ) );
my @get = ( 'Open the certificate page with the button and choose the tab for Let\'s Encrypt (the SSL providers).', 'Ask for a certificate for this domain. It is free, and Virtualmin renews it by itself.' );
if (!&virtual_server::domain_has_ssl($d)) {
	return ( ) if ($d->{'alias'});
	return ( { 'state' => 'warn', 'title' => 'The website has no https', 'text' => 'Browsers mark it as not secure, and what visitors type can be read on the way.',
		   'steps' => [ 'Under Edit Virtual Server, Enabled features, switch on the website with SSL.', 'Then ask for a free certificate under Web Configuration.' ],
		   &virtual_server::can_config_domain($d) ? ( 'url' => "/virtual-server/edit_domain.cgi?dom=$d->{'id'}", 'button' => 'Edit the domain' ) : ( ) } );
	}
my $r = &health_get(1, $dom);
return ( ) if (!ref($r));
my ($pem) = $r->{'ssl'} =~ /(-----BEGIN CERTIFICATE-----.*?-----END CERTIFICATE-----)/s;
my $file = &transname();
open(my $fh, ">", $file) || die "cannot write\n";
print $fh $pem, "\n";
close($fh);
my $x = &backquote_command('openssl x509 -noout -enddate -issuer -subject -text -in '.quotemeta($file).' 2>/dev/null </dev/null');
&unlink_file($file);
my $end = &attention_openssl_time($x) || die "not understood\n";
my ($san) = $x =~ /Subject Alternative Name:[^\n]*\n([^\n]*)/;
my @names = map { lc($_) } (($san || '') =~ /DNS:([^,\s]+)/g);
if (!@names && $x =~ /^subject=.*?CN ?= ?([^,\/\n]+)/m) { @names = (lc($1)); }
my ($by) = $x =~ /^issuer=.*?\bO ?= ?"?([^,"\/\n]+)/m;
my ($code) = $r->{'ssl'} =~ /Verify return code: (\d+)/;
$code = 0 if (!defined($code));
my $fits = sub { my ($n) = @_; my $w = $n; $w =~ s/^[^.]+/*/; return scalar(grep { $_ eq $n || $_ eq $w } @names); };
my $left = $end - time();
my $own = $code == 18 || $code == 19;
my @rv;
my $cf = $a{'cf'} ? ' Visitors come through Cloudflare and see the certificate from there. This one still protects the way from Cloudflare to your server.' : '';
if (!&$fits($dom)) {
	push(@rv, { %go, 'state' => $a{'cf'} ? 'warn' : 'bad', 'title' => 'The certificate is for another name', 'text' => 'It is for '.&health_list_of(map { &attention_text($_) } @names).'. Browsers show a warning in place of the website.'.$cf, 'steps' => \@get });
	}
elsif ($own) {
	push(@rv, { %go, 'state' => $a{'cf'} ? 'warn' : 'bad', 'title' => 'The certificate was made by this server itself', 'text' => 'Browsers do not trust that, and show a warning in place of the website.'.$cf, 'steps' => \@get });
	}
elsif ($left <= 0) {
	push(@rv, { %go, 'state' => 'bad', 'title' => 'The certificate expired on '.&attention_date($end), 'text' => 'Browsers show a warning in place of the website.'.$cf, 'steps' => [ 'Open the certificate page with the button and ask for a new one.', 'If that gives an error, put right the address of the domain first: the name must point to this server.' ] });
	}
elsif ($code == 20 || $code == 21) {
	push(@rv, { %go, 'state' => 'warn', 'title' => 'Part of the certificate is missing', 'text' => 'The certificates between yours and the company behind it are not sent, or this server does not know that company. Some browsers and phones then show a warning.'.$cf,
		    'steps' => [ 'Open the certificate page with the button, and add the CA certificate that the company gave you.' ] });
	}
elsif ($left < 14*$DAY) {
	push(@rv, { %go, 'state' => $left < 5*$DAY ? 'bad' : 'warn', 'title' => 'The certificate expires in '.&attention_days($left), 'text' => $d->{'letsencrypt_renew'} ? 'Virtualmin should have renewed it by now, so something goes wrong there.' : 'After that, browsers show a warning in place of the website.',
		    'steps' => [ 'Open the certificate page with the button and ask for a new one. If it fails, the message says why.' ] });
	}
else {
	push(@rv, { 'state' => 'ok', 'title' => 'The certificate is valid until '.&attention_date($end), 'text' => $by ? 'From '.&attention_text($by).'.' : undef });
	}
my $www = "www.$dom";
if (&$fits($dom) && !$own && !$d->{'subdom'} && $dom !~ /^www\./ && !&$fits($www) && (&dns_values($www, 'A') || &dns_values($www, 'AAAA')) && !$a{'cf'}) {
	push(@rv, { %go, 'state' => 'warn', 'title' => "The certificate leaves out $www", 'text' => 'People who type www get a warning from their browser.', 'steps' => [ "Open the certificate page with the button and ask for a new one, with $www in the list of names." ] });
	}
return @rv;
}

# ---------- Email ----------

my @mailers = ( [ qr/(^|\.)(google|googlemail)\.com$/, 'Google' ], [ qr/\.outlook\.com$/, 'Microsoft 365' ], [ qr/\.(zoho\.\w+|zohomail\.\w+)$/, 'Zoho' ],
	[ qr/\.protonmail\.ch$/, 'Proton Mail' ], [ qr/\.messagingengine\.com$/, 'Fastmail' ], [ qr/\.icloud\.com$/, 'iCloud' ], [ qr/\.secureserver\.net$/, 'GoDaddy' ], [ qr/\.cloudflare\.net$/, 'Cloudflare' ] );

sub health_mx
{
return ( ) if (!$d->{'mail'});
if (!&health_works()) {
	return $a{'silent'} ? ( ) : ( { 'state' => 'info', 'title' => 'Email is checked once the name works' } );
	}
my $dom = $d->{'dom'};
my $r = &dns_ask($dom, 'MX');
if (!$r || $r->{'code'}) { return ( { 'state' => 'unknown', 'title' => 'Could not find out where email goes', 'text' => 'The name servers gave no answer to that. Try again later.' } ); }
my @mx = map { $_->{'value'} } sort { $a->{'pref'} <=> $b->{'pref'} } grep { $_->{'type'} eq 'MX' } @{$r->{'list'}};
my ($mine) = grep { $_ } &health_local($dom, 'MX');
if ($mine) { $mine .= ".$dom" if ($mine !~ /\.$/); $mine =~ s/\.$//; }
my $to = $mine && (grep { &health_mine($_) } &dns_values($mine, 'A')) ? $mine : (grep { &health_mine($_) } &dns_values("mail.$dom", 'A')) ? "mail.$dom" : $dom;
if (@mx == 1 && $mx[0] eq '') { $a{'away'} = 1; return ( { 'state' => 'warn', 'title' => 'The domain says that it takes no email', 'text' => 'Its MX record is empty on purpose. If it should get email, change that.', &health_record('change', $dom, 'MX', "10 $to.") } ); }
if (!@mx) {
	return ( { 'state' => 'warn', 'title' => 'There is no record that says where email goes', 'text' => 'Most senders then try the address of the website, and some give up.', &health_record('add', $dom, 'MX', "10 $to.") } );
	}
my (@here, @cf, @away, @dead);
foreach my $m (@mx) {
	my @ip = (&dns_values($m, 'A'), &dns_values($m, 'AAAA'));
	if (!@ip) { push(@dead, $m); }
	elsif (grep { &health_mine($_) } @ip) { push(@here, $m); }
	elsif (grep { &health_cloudflare($_) } @ip) { my ($p) = grep { $m =~ $_->[0] } @mailers; if ($p) { push(@away, $m); } else { push(@cf, $m); } }
	else { push(@away, $m); }
	}
my @rv;
if (@cf) {
	push(@rv, { 'state' => 'bad', 'title' => "Email cannot reach $cf[0]", 'text' => 'That name goes through Cloudflare, which passes on websites but not email.',
		    'steps' => [ "At Cloudflare, open the DNS records and click the orange cloud beside $cf[0], so that it turns grey (DNS only).", 'Check that its address there is '.($a{'ip'} || 'the one of this server').'.' ] });
	}
if (@dead) {
	push(@rv, { 'state' => @dead == @mx ? 'bad' : 'warn', 'title' => 'Email is sent to '.&health_list_of(@dead).', which has no address', 'text' => @dead == @mx ? 'So no email arrives.' : 'The others still work, but email can be late.',
		    $a{'ip'} && $dead[0] =~ /(^|\.)\Q$dom\E$/ ? &health_record('add', $dead[0], 'A', $a{'ip'}) : &health_record('change', $dom, 'MX', "10 $to.") });
	}
if (@here && @here + @dead + @cf == @mx) { push(@rv, { 'state' => 'ok', 'title' => 'Email comes to this server', 'text' => 'By way of '.&health_list_of(@here).'.' }); }
elsif (@here) { push(@rv, { 'state' => 'info', 'title' => 'Email goes to this server and to others', 'text' => 'The others are '.&health_list_of(@away).'. That is right if they pass it on to this one.' }); }
elsif (@away) {
	$a{'away'} = 1;
	my ($p) = map { my $m = $_; map { $_->[1] } grep { $m =~ $_->[0] } @mailers } @away;
	my $prov = eval { &virtual_server::get_domain_cloud_mail_provider($d, $d->{'cloud_mail_id'}) };
	push(@rv, $prov ? { 'state' => 'info', 'title' => 'Email goes through '.&attention_text($prov->{'name'}) } :
		    { 'state' => 'warn', 'title' => 'Email goes to '.($p || $away[0]).', not to this server', 'text' => 'Yet the mailboxes of this domain are switched on here. When a website on this server writes to an address of this domain, the message stays here, and nobody sees it.',
		      'steps' => [ 'If your mailboxes are at '.($p || 'that company').", switch off the email feature of this domain, under Edit Virtual Server, Enabled features. First check that nobody uses the mailboxes here: they are deleted with it.",
				   "If email should come here, change the MX record to 10 $to." ],
		      &virtual_server::can_config_domain($d) ? ( 'url' => "/virtual-server/edit_domain.cgi?dom=$d->{'id'}", 'button' => 'Edit the domain' ) : ( ) });
	}
return @rv;
}

sub health_listens
{
return ( ) if (!$d->{'mail'} || $a{'away'});
my $ip = $d->{'ip'} && &check_ipaddress($d->{'ip'}) ? $d->{'ip'} : $d->{'ip6'};
my $s = IO::Socket::IP->new('PeerHost' => $ip, 'PeerPort' => 25, 'Proto' => 'tcp', 'Timeout' => 5);
my $hi = '';
if ($s) {
	$hi = &health_smtp($s);
	print $s "QUIT\r\n";
	close($s);
	}
return ( { 'state' => 'ok', 'title' => 'The mail server answers', 'text' => 'Asked from this server itself. Whether a firewall in between stops others cannot be seen from here.' } ) if ($hi =~ /^220/);
return ( { 'state' => 'bad', 'title' => 'The mail server does not answer', 'text' => 'No email arrives until it does. Senders usually try again for a few days, so little is lost if you put it right soon.',
	   'steps' => [ 'Start the mail server. If it stops again, its log says why.' ], 'help' => [ 'postfix' ],
	   &foreign_available('postfix') ? ( 'url' => '/postfix/', 'button' => 'Open the mail server' ) : ( ) } );
}

sub health_smtp
{
my ($s) = @_;
my $w = IO::Select->new($s);
my $r = '';
while($r !~ /\n/ && $w->can_read(8)) { last if (!sysread($s, my $p, 1024)); $r .= $p; }
return $r;
}

# health_relay()
# The other server that all email leaves through, if there is one
sub health_relay
{
return $a{'relay'} if (exists($a{'relay'}));
my $v = '';
if (($virtual_server::config{'mail_system'} || 0) == 0 && &foreign_installed('postfix')) {
	&foreign_require('postfix');
	$v = &postfix::get_real_value('relayhost') || '';
	}
return $a{'relay'} = $v =~ /\w/ ? $v : '';
}

sub health_spf
{
return ( ) if (!$d->{'mail'} || !&health_works());
my $dom = $d->{'dom'};
my $ip = $a{'out'};
my @r = grep { /^v=spf1( |$)/i } &dns_values($dom, 'TXT');
my %same = ( 'help' => [ 'virtual-server', 'edit_spf.cgi' ] );
my $asked = &dns_ask($dom, 'TXT');
return ( { 'state' => 'unknown', 'title' => 'Could not look up SPF', 'text' => 'The name servers gave no answer to that. Try again later.' } ) if (!$asked || $asked->{'code'});
my $what = 'SPF is a list of the servers that may send email for your domain.';
if (!@r) {
	my ($mine) = grep { /^v=spf1 /i } &health_local($dom, 'TXT');
	return ( { %same, 'state' => 'warn', 'title' => 'There is no SPF record', 'text' => "$what Without it, your email lands in the spam folder more often, or is refused.",
		   &health_record('add', $dom, 'TXT', $mine || 'v=spf1 a mx '.($ip ? ($ip =~ /:/ ? "ip6:$ip " : "ip4:$ip ") : '').'~all', 'edit_spf.cgi', 'Open SPF') } );
	}
if (@r > 1) {
	return ( { %same, 'state' => 'bad', 'title' => 'There are '.scalar(@r).' SPF records', 'text' => "$what Only one is allowed. With more, receivers ignore them all.",
		   'steps' => [ 'Copy what stands between v=spf1 and all from each into one record.', 'Delete the others, then check again after an hour.' ],
		   $a{'editdns'} && &virtual_server::can_edit_records($d) ? ( 'url' => "/virtual-server/list_records.cgi?dom=$d->{'id'}", 'button' => 'Open the DNS records' ) : ( ) } );
	}
if (&health_relay()) {
	return ( { 'state' => 'info', 'title' => 'There is an SPF record', 'text' => 'Email leaves through '.&attention_text(&health_relay()).'. The company behind it tells you what must be in the record. That cannot be checked here.' } );
	}
return ( { 'state' => 'unknown', 'title' => 'There is an SPF record, but the address of this server is not known', 'text' => 'So it cannot be checked whether this server is in it.' } ) if (!$ip);
my %state = ( 'n' => 0, 'depth' => 0 );
my $s = &spf_check($dom, $ip, \%state);
return ( { %same, 'state' => 'ok', 'title' => 'SPF lets this server send your email' } ) if ($s eq 'pass');
if ($s eq 'open') {
	return ( { %same, 'state' => 'bad', 'title' => 'SPF lets everybody send email in your name', 'text' => 'The record ends with +all. Spammers can use your domain, and receivers trust it less.',
		   'steps' => [ 'Change +all (or all without a sign) at the end of the record to ~all.' ],
		   $a{'editdns'} && &virtual_server::can_edit_dns($d) ? ( 'url' => "/virtual-server/edit_spf.cgi?dom=$d->{'id'}", 'button' => 'Open SPF' ) : ( ) } );
	}
if ($s =~ /^(deep|wrong|several)$/) {
	return ( { %same, 'state' => 'bad', 'title' => 'The SPF record has an error', 'text' => $s eq 'deep' ? 'It refers to too many other names. Only 10 are allowed, and receivers then ignore the record.' : 'One of its parts, or of a record that it includes, cannot be understood. Receivers then ignore the record.',
		   'steps' => [ $s eq 'deep' ? 'Take out the include: parts of services that you no longer use.' : 'Look for a typing error, and for an include: of a service that no longer exists.', 'The record is now: '.&attention_text($r[0]) ],
		   $a{'editdns'} && &virtual_server::can_edit_records($d) ? ( 'url' => "/virtual-server/list_records.cgi?dom=$d->{'id'}", 'button' => 'Open the DNS records' ) : ( ) } );
	}
return ( { 'state' => 'info', 'title' => 'There is an SPF record', 'text' => 'It has parts that are worked out for each message, so it cannot be said here whether this server is in it.' } ) if ($state{'unsure'});
if ($a{'away'}) {
	return ( { %same, 'state' => 'info', 'title' => 'SPF does not name this server', 'text' => "Email of this domain is handled elsewhere, so that can be right. If a website here sends email itself, such as a contact form, add ".($ip =~ /:/ ? 'ip6' : 'ip4').":$ip to the record." } );
	}
my $new = $r[0];
my $add = ($ip =~ /:/ ? 'ip6:' : 'ip4:').$ip;
$new =~ s/^v=spf1\s*/v=spf1 $add /i;
return ( { %same, 'state' => $s eq 'fail' ? 'bad' : 'warn', 'title' => 'SPF does not name this server', 'text' => "$what This server ($ip) is not in it, so what it sends ".($s eq 'fail' ? 'is refused or goes to spam.' : 'easily goes to spam.'),
	   &health_record('change', $dom, 'TXT', $new, 'edit_spf.cgi', 'Open SPF') } );
}

sub health_dkim
{
return ( ) if (!$d->{'mail'} || !&health_works() || $a{'away'});
my $what = 'DKIM signs each message, so that receivers can tell it is really from you.';
my $master = &virtual_server::master_admin();
my $f = &virtual_server::get_dkim_config_file();
my $dkim = $f && -r $f ? &virtual_server::get_dkim_config() : undef;
if (!$dkim || !$dkim->{'enabled'} || !$dkim->{'sign'}) {
	return ( { 'state' => 'warn', 'title' => 'Email is not signed', 'text' => "$what Google and others put mail without it in the spam folder more often. It is off for this whole server.", 'help' => [ 'virtual-server', 'dkim.cgi' ],
		   'steps' => $master ? [ 'Open the page with the button and switch on signing. If it says that the program is missing, it offers to install it.', 'Virtualmin then makes the keys, and adds the records to the domains whose DNS is managed here.', 'Check this domain again after an hour.' ] : [ 'Ask the person who manages this server to switch on DKIM.' ],
		   $master ? ( 'url' => '/virtual-server/dkim.cgi', 'button' => 'Switch on signing' ) : ( ) } );
	}
if (!&virtual_server::has_dkim_domain($d, $dkim)) {
	my $can = &virtual_server::can_edit_mail();
	return ( { 'state' => 'warn', 'title' => 'Email of this domain is not signed', 'text' => "$what It is on for this server, but not for this domain.",
		   'steps' => [ $can ? 'Open the page with the button and switch it on for this domain.' : 'Ask the person who manages this server to switch it on.', 'If its DNS is managed elsewhere, check again: the record to add there is shown here.' ],
		   $can ? ( 'url' => "/virtual-server/edit_domdkim.cgi?dom=$d->{'id'}", 'button' => 'Open DKIM' ) : ( ) } );
	}
my $name = "$dkim->{'selector'}._domainkey.$d->{'dom'}";
my $key = &virtual_server::get_dkim_dns_pubkey($dkim, $d) || die "no key\n";
my $value = "v=DKIM1; k=rsa; t=s; p=$key";
my $r = &dns_ask($name, 'TXT');
return ( { 'state' => 'unknown', 'title' => 'Could not look up DKIM', 'text' => 'The name servers gave no answer to that. Try again later.' } ) if (!$r || $r->{'code'} != 0 && $r->{'code'} != 3);
my @t = grep { /\bp=/ } map { $_->{'value'} } grep { $_->{'type'} eq 'TXT' } @{$r->{'list'}};
my ($p) = @t ? $t[0] =~ /\bp=([^;]*)/ : ( );
if (defined($p)) { $p =~ s/[\s"\\]+//g; }
return ( { 'state' => 'ok', 'title' => 'Email is signed, and the key is in DNS' } ) if (defined($p) && $p eq $key);
my %how = &health_record(@t ? 'change' : 'add', $name, 'TXT', $value);
if ($a{'editdns'} && !@t && !&health_local($name, 'TXT') && &virtual_server::can_edit_mail()) {
	# Saving that page adds the record by itself
	@how{'url', 'button'} = ("/virtual-server/edit_domdkim.cgi?dom=$d->{'id'}", 'Open DKIM');
	$how{'steps'} = [ 'Open the page with the button and save it as it is. Virtualmin then adds the record below.', 'Check again after an hour.' ];
	}
return ( { %how, 'state' => 'bad', 'help' => [ 'virtual-server', 'edit_domdkim.cgi' ],
	   'title' => @t ? 'The key for signed email is not the right one' : 'The key for signed email is not in DNS',
	   'text' => @t ? 'Messages are signed with another key than DNS shows, so to receivers they look forged. Often the server was changed and the record was not.' : "$what Yours are signed, but receivers cannot find the key to check that." } );
}

sub health_dmarc
{
return ( ) if (!$d->{'mail'} || !&health_works());
my $dom = $d->{'dom'};
my @l = split(/\./, $dom);
my (@r, $at);
my $first = &dns_ask("_dmarc.$dom", 'TXT');
return ( { 'state' => 'unknown', 'title' => 'Could not look up DMARC', 'text' => 'The name servers gave no answer to that. Try again later.' } ) if (!$first || $first->{'code'} != 0 && $first->{'code'} != 3);
while(@l >= 2) {
	$at = join('.', @l);
	@r = grep { /^v=DMARC1\s*(;|$)/i } &dns_values("_dmarc.$at", 'TXT');
	last if (@r);
	shift(@l);
	}
my %same = ( 'help' => [ 'virtual-server', 'edit_spf.cgi' ] );
if (!@r) {
	my ($mine) = grep { /^v=DMARC1/i } &health_local("_dmarc.$dom", 'TXT');
	return ( { %same, 'state' => 'warn', 'title' => 'There is no DMARC record', 'text' => 'DMARC says what receivers should do with email that pretends to come from you. Google and Yahoo ask for it from those who send a lot.',
		   &health_record('add', "_dmarc.$dom", 'TXT', $mine || 'v=DMARC1; p=none', 'edit_spf.cgi', 'Open DMARC') } );
	}
return ( { %same, 'state' => 'bad', 'title' => 'There are '.scalar(@r).' DMARC records', 'text' => 'Only one is allowed. With more, receivers ignore them all.', 'steps' => [ "Delete all but one of the TXT records with the name _dmarc.$at." ] } ) if (@r > 1);
my ($p) = $r[0] =~ /;\s*p\s*=\s*(\w+)/i;
$p = lc($p || '');
return ( { %same, 'state' => 'warn', 'title' => 'The DMARC record has an error', 'text' => 'It has no valid p= part, so receivers ignore it.', 'steps' => [ 'Change it to: v=DMARC1; p=none' ] } ) if ($p !~ /^(none|quarantine|reject)$/);
return ( { 'state' => 'ok', 'title' => 'There is a DMARC record'.($at ne $dom ? " at $at" : ''),
	   'text' => $p eq 'none' ? 'It only watches (p=none). Once SPF and DKIM have been right for some weeks, you can make it stricter with p=quarantine.' : $p eq 'reject' ? 'Forged email in your name is refused.' : 'Forged email in your name goes to spam.' } );
}

sub health_reverse
{
my $ip = $a{'out'};
return ( ) if (!$d->{'mail'} || $a{'silent'} || $a{'away'} || !$ip || &health_relay());
my $r = &dns_ask(&dns_reverse($ip), 'PTR');
return ( { 'state' => 'unknown', 'title' => "Could not look up the name of the address $ip" } ) if (!$r || $r->{'code'} != 0 && $r->{'code'} != 3);
my @n = map { $_->{'value'} } grep { $_->{'type'} eq 'PTR' } @{$r->{'list'}};
my $host = &virtual_server::get_system_hostname();
my @steps = ( "Sign in at the company that you rent the server from, and look for reverse DNS (or PTR, or rDNS) at the address $ip.", 'Enter the name of this server: '.$host.'. It cannot be changed in Virtualmin.', 'That name must point back to the same address.' );
if (!@n) {
	return ( { 'state' => 'warn', 'title' => "The address $ip has no name", 'text' => 'Receivers look up who is behind the address that email comes from. Without a name, many refuse it. This counts for all domains on this server.', 'steps' => \@steps } );
	}
my ($good) = grep { grep { $_ eq $ip } (&dns_values($_, 'A'), &dns_values($_, 'AAAA')) } @n;
return ( { 'state' => 'ok', 'title' => 'The address of the server has a name', 'text' => "$ip is $good, and that points back to it." } ) if ($good);
return ( { 'state' => 'warn', 'title' => "The name of the address $ip does not point back to it", 'text' => "The address says that it is $n[0], but that name leads elsewhere. Some receivers refuse email for that. This counts for all domains on this server.", 'steps' => \@steps } );
}

# ---------- Backup and settings ----------

# health_last_backup(&domain)
# When the newest good backup was made, when a later one failed, and the report of the good one
sub health_last_backup
{
my ($d) = @_;
my $dir = $virtual_server::backups_log_dir;
opendir(my $dh, $dir || '') || ($dir = undef);
my @ids = $dir ? sort { ($b =~ /^(\d+)/)[0] <=> ($a =~ /^(\d+)/)[0] } grep { /^\d+-\d+(-\d+)?$/ } readdir($dh) : ( );
closedir($dh) if ($dir);
my ($last, $err, $log);
foreach my $id (@ids[0..($#ids > 799 ? 799 : $#ids)]) {
	my %l;
	&read_file("$dir/$id", \%l) || next;
	next if (!grep { $_ eq $d->{'dom'} } split(/\s+/, $l{'doms'} || ''));
	my $end = $l{'end'} || ($id =~ /^(\d+)/)[0];
	my $missed = grep { $_ eq $d->{'dom'} } split(/\s+/, $l{'errdoms'} || '');
	if ($missed || !$l{'ok'} && ($l{'errdoms'} || '') !~ /\S/) { $err ||= $end; next; }
	($last, $log) = ($end, \%l);
	last;
	}
return ($last, $err, $log);
}

sub health_backup
{
my $master = &virtual_server::master_admin();
return ( ) if ($d->{'alias'} || !$master && !&virtual_server::can_backup_domain($d));
my ($last, $err) = &health_last_backup($d);
my %go = $master || &virtual_server::can_backup_sched() ? ( 'url' => '/virtual-server/list_sched.cgi', 'button' => 'See the backups' ) : ( );
my %help = ( 'help' => [ 'virtual-server', 'list_sched.cgi' ] );
if (!$last) {
	return ( { %help, %go, 'state' => 'warn', 'title' => $err ? 'No backup of this domain has worked' : 'There is no backup of this domain', 'text' => ($err ? 'The last try, on '.&attention_date($err).', ended with an error. ' : 'Virtualmin has not made one. ').'If a disk fails or somebody deletes something, it is gone. If your hosting company makes backups, that is fine too.',
		   'steps' => [ $err ? 'Open the backup logs and read the last report.' : 'Add a scheduled backup with this domain in it, once a day.', 'Save it on another computer, not only on this one.' ] } );
	}
my $old = time() - $last;
if ($old > 8*$DAY) {
	return ( { %help, %go, 'state' => 'warn', 'title' => 'The last backup is '.&attention_days($old).' old', 'text' => 'What was changed since then would be lost.'.($err ? ' Later ones ended with an error.' : ''), 'steps' => [ 'Check that the schedule is on, and that this domain is in it.' ] } );
	}
return ( { %help, $err ? %go : ( ), 'state' => $err ? 'warn' : 'ok', 'title' => $err ? 'The newest backup of this domain failed' : 'The last backup is from '.&attention_date($last),
	   'text' => $err ? 'The last good one is from '.&attention_date($last).'.' : 'Try once a year whether you can restore it.' } );
}

sub health_space
{
my $info = &attention_vinfo();
foreach my $q (@{($info && $info->{'quota'}) || []}) {
	my ($x, $used, $limit, $db) = @$q;
	next if (!$limit || !ref($x) || ($x->{'id'} || '') ne $d->{'id'});
	my $u = $used + ($db || 0);
	my $p = int($u * 100 / $limit);
	my $of = &attention_size($u).' of '.&attention_size($limit);
	return ( { 'state' => 'ok', 'title' => 'There is space left', 'text' => "$of is used." } ) if ($p < 90);
	return ( { 'state' => $p >= 98 ? 'bad' : 'warn', 'title' => $p >= 100 ? 'All the space is used' : "$p% of the space is used", 'text' => "$of. When it is full, the website cannot save anything and the mailboxes take no more email.",
		   'steps' => [ 'See what takes the most, and delete what is no longer needed.', 'Or give the domain more space under Edit Virtual Server.' ],
		   'url' => "/virtual-server/usage.cgi?dom=$d->{'id'}", 'button' => 'See what fills it', 'help' => [ 'virtual-server', 'usage.cgi' ] } );
	}
return ( );
}

# What Virtualmin itself says about its settings, files and users
sub health_settings
{
return ( ) if (!&virtual_server::can_use_validation());
my (@bad, $n);
my @plugins = &virtual_server::list_feature_plugins();
foreach my $f (@virtual_server::validate_features, @plugins) {
	next if (!$d->{$f} || $f eq 'dns' && $a{'elsewhere'});
	my $plug = &indexof($f, @plugins) >= 0;
	next if (!$plug && !$virtual_server::config{$f});
	my $err;
	if ($plug) { $err = &virtual_server::plugin_call($f, 'feature_validate', $d); }
	else {
		my $func = "virtual_server::validate_$f";
		no strict 'refs';
		next if (!defined(&$func));
		$err = &$func($d);
		}
	$n++;
	push(@bad, &attention_text($plug ? &virtual_server::plugin_call($f, 'feature_name') : $virtual_server::text{"feature_$f"}).': '.&attention_text($err)) if ($err);
	}
return ( ) if (!$n);
return ( { 'state' => 'ok', 'title' => 'The settings in Virtualmin match the server' } ) if (!@bad);
return ( { 'state' => 'warn', 'title' => @bad == 1 ? 'Virtualmin found something that does not match' : 'Virtualmin found '.scalar(@bad).' things that do not match',
	   'text' => 'Something was changed or deleted outside Virtualmin, or a setting is missing. In its own words:', 'list' => \@bad,
	   'steps' => [ 'Some of it is put right by switching the feature off and on again. But that can delete what is in it, such as databases and mailboxes, so make a backup first.' ],
	   'url' => '/virtual-server/edit_newvalidate.cgi', 'button' => 'Open the validation', 'help' => [ 'virtual-server', 'edit_newvalidate.cgi' ] } );
}

1;
