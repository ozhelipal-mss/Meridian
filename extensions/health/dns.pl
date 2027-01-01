# File:        dns.pl
# Created:     2026-12-30 15:27, by Mark Storey & Claude
# Modified:    2027-01-02 06:51
# Description: Asks public name servers what the rest of the internet sees

#
# Meridian for Webmin (https://github.com/ozhelipal-mss/meridian)
# Licensed under MIT
#
# Asks public name servers what the rest of the internet sees. The server's own
# resolver will not do for that: it often answers from the zones it holds itself.
#
use strict;
use warnings;
use Socket;
use IO::Socket::IP;
use IO::Select;

my %types = ( 'A', 1, 'NS', 2, 'CNAME', 5, 'SOA', 6, 'PTR', 12, 'MX', 15, 'TXT', 16, 'AAAA', 28 );
my %names = reverse(%types);
my (@servers, %known, $silent);

# dns_forget()
# Start again, with nothing remembered
sub dns_forget { %known = ( ); $silent = 0; }

sub dns_servers { @servers = @_ if (@_); return @servers; }

# dns_silent()
# Did none of them answer at all?
sub dns_silent { return $silent; }

# dns_ask(name, type)
# undef without an answer, or else { code (0 fine, 2 failed, 3 no such name),
# list [ { name, type, value, pref } ] }. Aliases (CNAME) are in the list too.
sub dns_ask
{
my ($name, $type) = @_;
$name = lc($name);
$name =~ s/\.$//;
my $key = "$name $type";
return $known{$key} if (exists($known{$key}));
return undef if ($silent);
my $q = &dns_question($name, $type) || return undef;
my $rv;
foreach my $s (&dns_servers()) {
	my $r = &dns_send($s, $q);
	next if (!$r);
	$rv = $r;
	last if ($r->{'code'} == 0 || $r->{'code'} == 3);
	}
$silent = 1 if (!$rv && !%known);
return $known{$key} = $rv;
}

# dns_values(name, type)
# Only the values of that type
sub dns_values
{
my $r = &dns_ask(@_);
return $r ? map { $_->{'value'} } grep { $_->{'type'} eq $_[1] } @{$r->{'list'}} : ( );
}

sub dns_question
{
my ($name, $type) = @_;
my $q = '';
foreach my $l (split(/\./, $name)) {
	return undef if ($l eq '' || length($l) > 63);
	$q .= pack('C/a*', $l);
	}
return undef if (length($q) > 253);
# With room for longer answers (EDNS)
return pack('n6', int(rand(65536)), 0x0100, 1, 0, 0, 1).$q.pack('Cnn', 0, $types{$type}, 1).
       pack('CnnNn', 0, 41, 1232, 0, 0);
}

sub dns_send
{
my ($server, $q) = @_;
my $id = substr($q, 0, 2);
foreach my $proto ('udp', 'tcp') {
	my $s = IO::Socket::IP->new('PeerHost' => $server, 'PeerPort' => 53, 'Proto' => $proto,
				    'Type' => $proto eq 'udp' ? SOCK_DGRAM : SOCK_STREAM, 'Timeout' => 2) || next;
	my $w = IO::Select->new($s);
	my $a = '';
	if ($proto eq 'udp') {
		$s->send($q) || next;
		my $end = time() + 3;
		while(time() < $end && $w->can_read(2)) {
			my $got = $s->recv($a, 4096);
			last if (!defined($got));
			# Something else's answer is not ours
			last if (length($a) >= 12 && substr($a, 0, 2) eq $id);
			$a = '';
			}
		# Cut short, so ask again over a connection
		next if (length($a) < 12 || unpack('n', substr($a, 2, 2)) & 0x0200);
		}
	else {
		print $s pack('n', length($q)).$q;
		$s->flush();
		my $len;
		while($w->can_read(2)) {
			sysread($s, my $part, 65536) || last;
			$a .= $part;
			$len = unpack('n', $a) if (!defined($len) && length($a) >= 2);
			last if (defined($len) && length($a) >= $len + 2);
			}
		next if (!defined($len) || length($a) < $len + 2 || substr($a, 2, 2) ne $id);
		$a = substr($a, 2, $len);
		}
	my $r = eval { &dns_read($a) };
	return $r if ($r);
	}
return undef;
}

sub dns_name
{
my ($a, $at) = @_;
my (@l, $end);
my $n = 0;
while(1) {
	die "bad name" if ($$at >= length($$a) || $n++ > 128);
	my $c = ord(substr($$a, $$at, 1));
	if ($c >= 192) {
		$end = $$at + 2 if (!defined($end));
		$$at = unpack('n', substr($$a, $$at, 2)) & 0x3fff;
		next;
		}
	$$at++;
	last if (!$c);
	push(@l, lc(substr($$a, $$at, $c)));
	$$at += $c;
	}
$$at = $end if (defined($end));
return join('.', @l);
}

sub dns_read
{
my ($a) = @_;
my (undef, $flags, $qs, $as) = unpack('n4', $a);
return undef if (!($flags & 0x8000));
my $at = 12;
for(1..$qs) { &dns_name(\$a, \$at); $at += 4; }
my @list;
for(1..$as) {
	my $name = &dns_name(\$a, \$at);
	my ($t, undef, undef, $len) = unpack('nnNn', substr($a, $at, 10));
	$at += 10;
	die "too short" if ($at + $len > length($a));
	my $d = substr($a, $at, $len);
	my $p = $at;
	$at += $len;
	my $type = $names{$t} || next;
	my %r = ( 'name' => $name, 'type' => $type );
	if ($type eq 'A') { $r{'value'} = join('.', unpack('C4', $d)); }
	elsif ($type eq 'AAAA') { $r{'value'} = Socket::inet_ntop(Socket::AF_INET6(), $d); }
	elsif ($type eq 'MX') { $r{'pref'} = unpack('n', $d); $p += 2; $r{'value'} = &dns_name(\$a, \$p); }
	elsif ($type eq 'TXT') { $r{'value'} = join('', unpack('(C/a*)*', $d)); }
	elsif ($type eq 'SOA') { $r{'value'} = &dns_name(\$a, \$p); }
	else { $r{'value'} = &dns_name(\$a, \$p); }
	push(@list, \%r);
	}
return { 'code' => $flags & 15, 'list' => \@list };
}

# dns_reverse(address)
sub dns_reverse
{
my ($ip) = @_;
return join('.', reverse(split(/\./, $ip))).'.in-addr.arpa' if ($ip !~ /:/);
return join('.', reverse(split(//, unpack('H*', Socket::inet_pton(Socket::AF_INET6(), $ip))))).'.ip6.arpa';
}

# dns_within(address, network)
sub dns_within
{
my ($ip, $net) = @_;
my ($n, $bits) = split(/\//, $net);
my $six = $ip =~ /:/;
return 0 if ($six != ($n =~ /:/) );
my $f = $six ? Socket::AF_INET6() : Socket::AF_INET();
my ($x, $y) = map { Socket::inet_pton($f, $_) } ($ip, $n);
return 0 if (!defined($x) || !defined($y));
$bits = length($x) * 8 if (!defined($bits) || $bits !~ /^\d+$/);
return substr(unpack('B*', $x), 0, $bits) eq substr(unpack('B*', $y), 0, $bits);
}

# spf_check(domain, address)
# pass, fail, softfail, neutral, none, or an error (several, deep, wrong, open)
sub spf_check
{
my ($dom, $ip, $state) = @_;
$state ||= { 'n' => 0, 'depth' => 0 };
return 'deep' if ($state->{'depth'} > 10);
my @r = grep { /^v=spf1( |$)/i } &dns_values($dom, 'TXT');
return 'none' if (!@r);
return 'several' if (@r > 1);
my (undef, @t) = split(/\s+/, $r[0]);
my %say = ( '+' => 'pass', '-' => 'fail', '~' => 'softfail', '?' => 'neutral' );
my $redirect;
local $state->{'depth'} = $state->{'depth'} + 1;
foreach my $t (@t) {
	if ($t =~ /^redirect=(.+)$/i) { $redirect = $1; next; }
	next if ($t =~ /^[a-z][\w.\-]*=/i);
	return 'wrong' if ($t !~ /^([+\-~?]?)(all|include|a|mx|ptr|ip4|ip6|exists)(?::([^\/]*(?:\/\/)?.*?))?((?:\/\d+)?(?:\/\/\d+)?)$/i);
	my ($s, $k, $v, $m) = ($say{$1 || '+'}, lc($2), $3, $4 || '');
	my $hit;
	if ($k eq 'all') { return $s eq 'pass' && $state->{'depth'} == 1 ? 'open' : $s; }
	if ($k eq 'ip4' || $k eq 'ip6') {
		return 'wrong' if (!defined($v) || $v eq '');
		$hit = &dns_within($ip, $v.$m);
		}
	else {
		return 'deep' if (++$state->{'n'} > 10);
		$v = $dom if (!defined($v) || $v eq '');
		# Names that are made for each message cannot be worked out here
		if ($v =~ /%/ || $k eq 'ptr' || $k eq 'exists') { $state->{'unsure'} = 1; next; }
		my ($m4, $m6) = $m =~ /^(\/\d+)?(?:\/(\/\d+))?$/;
		my $net = ($ip =~ /:/ ? $m6 : $m4) || '';
		if ($k eq 'include') {
			my $r = &spf_check($v, $ip, $state);
			return $r if ($r =~ /^(several|deep|wrong)$/);
			return 'wrong' if ($r eq 'none');
			$hit = $r eq 'pass' || $r eq 'open';
			}
		else {
			my @h = $k eq 'mx' ? &dns_values($v, 'MX') : ($v);
			$hit = grep { &dns_within($ip, $_.$net) } map { &dns_values($_, $ip =~ /:/ ? 'AAAA' : 'A') } @h;
			}
		}
	return $s if ($hit);
	}
if ($redirect && $redirect !~ /%/) {
	return 'deep' if (++$state->{'n'} > 10);
	my $r = &spf_check($redirect, $ip, $state);
	return $r eq 'none' ? 'wrong' : $r;
	}
return 'neutral';
}

1;
