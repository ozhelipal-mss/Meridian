# File:        awstats-lib.pl
# Created:     2026-12-30 09:14, by Mark Storey & Claude
# Modified:    2027-01-02 06:51
# Description: Reads the files that AWStats keeps its results in

#
# Meridian for Webmin (https://github.com/ozhelipal-mss/meridian)
# Licensed under MIT
#
# Reads the files that AWStats keeps its results in. Nothing is written.
#
# Everything in those files that names a page, a referrer or a browser was sent
# by a visitor. It leaves here as JSON only, and awstats.js puts it on the page
# as text, never as HTML.
#
use strict;
use warnings;
our (%config);

# How many lines of each list are sent to the browser
our $stats_rows = 250;

# Section => [ names of the numbers, the one to sort by ]
our %stats_lists = (
	'DOMAIN'      => [ [ 'pages', 'hits', 'bytes' ], 'pages' ],
	'VISITOR'     => [ [ 'pages', 'hits', 'bytes', 'last' ], 'pages' ],
	'LOGIN'       => [ [ 'pages', 'hits', 'bytes', 'last' ], 'pages' ],
	'ROBOT'       => [ [ 'hits', 'bytes', 'last', 'robotstxt' ], 'hits' ],
	'WORMS'       => [ [ 'hits', 'bytes', 'last' ], 'hits' ],
	'SESSION'     => [ [ 'visits' ], 'visits' ],
	'SIDER'       => [ [ 'pages', 'bytes', 'entry', 'exit' ], 'pages' ],
	'FILETYPES'   => [ [ 'hits', 'bytes' ], 'hits' ],
	'DOWNLOADS'   => [ [ 'hits', 'partial', 'bytes' ], 'hits' ],
	'OS'          => [ [ 'hits', 'pages' ], 'hits' ],
	'BROWSER'     => [ [ 'hits', 'pages' ], 'hits' ],
	'ORIGIN'      => [ [ 'pages', 'hits' ], 'pages' ],
	'SEREFERRALS' => [ [ 'pages', 'hits' ], 'pages' ],
	'PAGEREFS'    => [ [ 'pages', 'hits' ], 'pages' ],
	'SEARCHWORDS' => [ [ 'count' ], 'count' ],
	'ERRORS'      => [ [ 'hits', 'bytes' ], 'hits' ],
	);

# stats_valid_domain(name)
# The name becomes part of a file name, so only allow what a host name can hold
sub stats_valid_domain
{
my ($dom) = @_;
return $dom =~ /^[A-Za-z0-9_][A-Za-z0-9_.\-]*$/ && $dom !~ /\.\./;
}

# stats_reason(error)
# An error message without the place in the code
sub stats_reason
{
my ($err) = @_;
$err = '' if (!defined($err));
$err =~ s/<[^>]*>//g;
$err =~ s/\s+at\s+\S+\s+line\s+\d+.*//s;
return $err || 'The statistics could not be read';
}

# stats_as_owner(domain, code)
# The files are in the domain owner's own directory, and that user could put a
# link to any file there. Read them with the rights of the user AWStats runs as.
sub stats_as_owner
{
my ($dom, $code) = @_;
my $user = &get_run_user($dom);
if ($user ne 'root' && $< == 0 && defined(getpwnam($user))) {
	return &eval_as_unix_user($user, $code);
	}
return &$code();
}

# stats_data_dir(domain)
sub stats_data_dir
{
my ($dom) = @_;
my $dir = &find_value("DirData", &get_config($dom)) || '.';
if ($dir !~ /^\//) {
	my ($base) = $config{'awstats'} =~ /^(.*)\//;
	$dir = "$base/$dir";
	}
return $dir;
}

# stats_files(dir, domain)
# Returns a hash from YYYYMM to the file for that month
sub stats_files
{
my ($dir, $dom) = @_;
my %files;
opendir(my $dh, $dir) || return ( );
foreach my $f (readdir($dh)) {
	if ($f =~ /^awstats(0[1-9]|1[0-2])(\d{4})\.\Q$dom\E\.txt$/) {
		$files{"$2$1"} = "$dir/$f" if (-f "$dir/$f");
		}
	}
closedir($dh);
return %files;
}

# stats_read(file, &wanted)
# Returns a hash from section to a list of lines, each a list of fields. Uses the
# positions at the top of the file to go straight to the sections it needs.
sub stats_read
{
my ($file, $wanted) = @_;
my (%rv, %pos);
open(my $fh, '<', $file) || die("Could not open $file : $!\n");
my %want = map { $_, 1 } @$wanted;
my $line = sub {
	my ($l) = @_;
	$l =~ s/[\r\n]+$//;
	if ($l =~ /^\s*<tr><td>(.*)<\/td><\/tr>\s*$/) {
		my @f = split(/<\/td><td>/, $1, -1);
		foreach my $f (@f) {
			$f =~ s/&lt;/</g; $f =~ s/&gt;/>/g; $f =~ s/&quot;/"/g;
			$f =~ s/&amp;/&/g; $f =~ s/\s+$//;
			}
		return @f;
		}
	return ( ) if ($l =~ /^\s*(#|$|<)/ && $l !~ /^<\/table><nu>|^\s*<nu>/ );
	return split(/\s+/, $l);
	};

# The map of positions
my $inmap = 0;
while(<$fh>) {
	if (/^BEGIN_MAP\b/) { $inmap = 1; next; }
	next if (!$inmap);
	last if (/END_MAP\b/);
	my @f = &$line($_);
	if (@f >= 2 && $f[1] =~ /^\d+$/ && $f[0] =~ /^POS_(\S+)$/) {
		$pos{$1} = $f[1];
		}
	}

my $collect = sub {
	my ($name) = @_;
	my $rows = $rv{$name} = [ ];
	while(<$fh>) {
		last if (/^(<\/table><nu>\s*)?END_\Q$name\E\b/);
		my @f = &$line($_);
		push(@$rows, \@f) if (@f && $f[0] ne '');
		# Keep memory in hand on very busy sites
		if (@$rows > 60000 && $stats_lists{$name}) {
			&stats_trim($name, $rows, 20000);
			}
		}
	};
if (%pos) {
	foreach my $name (@$wanted) {
		next if (!$pos{$name});
		seek($fh, $pos{$name}, 0);
		my $first = <$fh>;
		if ($first && $first =~ /^\s*$|^<\/comment><nu>/) { $first = <$fh>; }
		&$collect($name) if ($first && $first =~ /BEGIN_\Q$name\E\b/);
		}
	}
else {
	seek($fh, 0, 0);
	while(<$fh>) {
		&$collect($1) if (/^BEGIN_(\w+)/ && $want{$1});
		}
	}
close($fh);
return \%rv;
}

# stats_trim(section, &rows, count)
sub stats_trim
{
my ($name, $rows, $count) = @_;
my ($cols, $by) = @{$stats_lists{$name}};
my ($i) = grep { $cols->[$_] eq $by } (0 .. $#$cols);
@$rows = sort { &stats_num($b->[$i + 1]) <=> &stats_num($a->[$i + 1]) } @$rows;
splice(@$rows, $count) if (@$rows > $count);
}

sub stats_num
{
my ($n) = @_;
return defined($n) && $n =~ /^(\d+)/ ? $1 + 0 : 0;
}

# stats_general(&sections)
# The totals of one month
sub stats_general
{
my ($s) = @_;
my %g = map { $_->[0], $_ } @{$s->{'GENERAL'} || [ ]};
my %rv = ( 'visits' => &stats_num($g{'TotalVisits'}->[1]),
	   'unique' => &stats_num($g{'TotalUnique'}->[1]),
	   'pages' => 0, 'hits' => 0, 'bytes' => 0,
	   'first' => $g{'FirstTime'}->[1], 'last' => $g{'LastTime'}->[1],
	   'updated' => $g{'LastUpdate'}->[1] );
foreach my $t (@{$s->{'TIME'} || [ ]}) {
	$rv{'pages'} += &stats_num($t->[1]);
	$rv{'hits'} += &stats_num($t->[2]);
	$rv{'bytes'} += &stats_num($t->[3]);
	$rv{'nv_pages'} += &stats_num($t->[4]);
	$rv{'nv_hits'} += &stats_num($t->[5]);
	$rv{'nv_bytes'} += &stats_num($t->[6]);
	}
return \%rv;
}

# stats_days(&sections)
sub stats_days
{
my ($s) = @_;
return [ map { [ $_->[0], map { &stats_num($_) } @$_[1 .. 4] ] }
	 grep { $_->[0] =~ /^\d{8}$/ } @{$s->{'DAY'} || [ ]} ];
}

# stats_report(domain, [period])
# Everything the page shows for one month (YYYYMM) or year (YYYY)
sub stats_report
{
my ($dom, $period) = @_;
my $dir = &stats_data_dir($dom);
my @sections = ( 'GENERAL', 'TIME', 'DAY', sort keys %stats_lists,
		 'SIDER_404', 'SIDER_403', 'SIDER_400', 'SIDER_500' );
my @domains = sort grep { &stats_valid_domain($_) && &can_domain($_) } &list_configs();
@domains = splice(@domains, 0, 2000);
my $rv = &stats_as_owner($dom, sub {
	my %files = &stats_files($dir, $dom);
	my @months = sort keys %files;
	my %out = ( 'domain' => $dom, 'months' => \@months );
	return \%out if (!@months);
	$period = $months[$#months]
		if (!$period || $period !~ /^\d{4}(\d\d)?$/ ||
		    !grep { /^\Q$period\E/ } @months);
	$out{'period'} = $period;
	my ($year) = $period =~ /^(\d{4})/;

	# Totals for each month of the year, and of the year before
	my %general;
	foreach my $m (grep { /^\Q$year\E/ || /^@{[ $year - 1 ]}/ } @months) {
		$general{$m} = &stats_general(
			&stats_read($files{$m}, [ 'GENERAL', 'TIME' ]));
		}
	$out{'totals'} = \%general;

	# The month before, for comparison
	if (length($period) == 6) {
		my $before = $period =~ /01$/ ? $period - 89 : $period - 1;
		if ($files{$before}) {
			$out{'before'} = {
				'period' => "$before",
				'days' => &stats_days(&stats_read($files{$before}, [ 'DAY' ])) };
			}
		}

	# The lists, added up over the months
	my (%sum, @days, @hours, %count);
	foreach my $m (grep { /^\Q$period\E/ } @months) {
		my $s = &stats_read($files{$m}, \@sections);
		push(@days, @{&stats_days($s)});
		foreach my $t (@{$s->{'TIME'} || [ ]}) {
			next if ($t->[0] !~ /^\d+$/ || $t->[0] > 23);
			for(my $i = 1; $i <= 3; $i++) {
				$hours[$t->[0]]->[$i - 1] += &stats_num($t->[$i]);
				}
			}
		foreach my $name (keys %stats_lists) {
			my $cols = $stats_lists{$name}->[0];
			my $rows = $s->{$name} || [ ];
			if (length($period) == 4 && @$rows > 5000) {
				$out{'trimmed'} = 1 if ($name eq 'VISITOR');
				&stats_trim($name, $rows, 5000);
				}
			foreach my $r (@$rows) {
				my $to = $sum{$name}->{$r->[0]} ||= [ (0) x @$cols ];
				for(my $i = 0; $i < @$cols; $i++) {
					my $v = &stats_num($r->[$i + 1]);
					if ($cols->[$i] eq 'last') {
						$to->[$i] = $v if ($v > $to->[$i]);
						}
					else { $to->[$i] += $v; }
					}
				}
			}
		# Pages that failed, with the last page that linked to them
		foreach my $code (404, 403, 400, 500) {
			foreach my $r (@{$s->{"SIDER_$code"} || [ ]}) {
				my $to = $sum{'FAILED'}->{"$code $r->[0]"} ||= [ 0, '' ];
				$to->[0] += &stats_num($r->[1]);
				$to->[1] = $r->[2] if (defined($r->[2]) && $r->[2] ne '-');
				}
			}
		}
	$out{'days'} = \@days;
	$out{'hours'} = [ map { $_ || [ 0, 0, 0 ] } @hours[0 .. 23] ];
	foreach my $name (keys %sum) {
		my $by = 0;
		if ($stats_lists{$name}) {
			my ($cols, $key) = @{$stats_lists{$name}};
			($by) = grep { $cols->[$_] eq $key } (0 .. $#$cols);
			}
		my $h = $sum{$name};
		my @keys = sort { $h->{$b}->[$by] <=> $h->{$a}->[$by] || $a cmp $b } keys %$h;
		my %list = ( 'count' => scalar(@keys), 'cols' =>
			     $stats_lists{$name} ? $stats_lists{$name}->[0] : [ 'hits', 'from' ] );
		# What the lines left out add up to, so that shares are of the whole
		for(my $i = 0; $i < @{$list{'cols'}}; $i++) {
			next if ($list{'cols'}->[$i] =~ /^(last|from)$/);
			my $t = 0;
			$t += $h->{$_}->[$i] foreach (@keys);
			$list{'sum'}->{$list{'cols'}->[$i]} = $t;
			}
		my @send = @keys;
		if ($name eq 'SIDER') {
			# The pages people arrive on and leave from are lists too
			my %top;
			foreach my $i (0, 2, 3) {
				my @k = sort { $h->{$b}->[$i] <=> $h->{$a}->[$i] } @keys;
				$top{$_} = 1 foreach (splice(@k, 0, $stats_rows));
				}
			@send = grep { $top{$_} } @keys;
			}
		elsif (@send > $stats_rows) {
			@send = @send[0 .. $stats_rows - 1];
			}
		$list{'rows'} = [ map { [ $_, @{$h->{$_}} ] } @send ];
		$out{'lists'}->{lc($name)} = \%list;
		}
	return \%out;
	});
$rv->{'domains'} = \@domains;
$rv->{'names'} = &stats_names($rv->{'lists'});
my @tm = localtime(time());
$rv->{'now'} = sprintf("%04d%02d%02d%02d%02d%02d",
		       $tm[5] + 1900, $tm[4] + 1, @tm[3, 2, 1, 0]);
return $rv;
}

# stats_names(&lists)
# AWStats' own names for the systems and robots that are in the lists
sub stats_names
{
my ($lists) = @_;
my ($base) = $config{'awstats'} =~ /^(.*)\//;
my @dirs = grep { $_ && /^\// && -d $_ }
	   ( $config{'lib'}, $config{'lib'} ? "$config{'lib'}/lib" : undef, "$base/lib" );
my %rv;
foreach my $l ([ 'os', 'operating_systems.pm', 'OSHashLib' ],
	       [ 'robot', 'robots.pm', 'RobotsHashIDLib' ],
	       [ 'browser', 'browsers.pm', 'BrowsersHashIDLib' ],
	       [ 'sereferrals', 'search_engines.pm', 'SearchEnginesHashLib' ]) {
	my ($list, $file, $hash) = @$l;
	my $rows = $lists->{$list} ? $lists->{$list}->{'rows'} : undef;
	next if (!$rows || !@$rows);
	my ($path) = grep { -r $_ } map { "$_/$file" } @dirs;
	next if (!$path);
	my %names;
	{
		# These are Perl files that AWStats itself runs in the same way
		package MeridianAwstatsNames;
		no strict 'refs';
		no warnings;
		do $path;
		%names = %{"MeridianAwstatsNames::$hash"};
		}
	foreach my $r (@$rows) {
		my $k = $r->[0];
		my $n = $names{$k};
		($n) = map { $names{$_} } grep { exists($names{$_}) } ($k =~ /^([a-z_]+)[\d.]+$/)
			if (!defined($n));
		next if (!defined($n));
		$n =~ s/<[^>]*>//g;
		$n =~ s/&amp;/&/g;
		$n =~ s/^\s+|\s+$//g;
		$rv{$list}->{$k} = $n if ($n ne '');
		}
	}
return \%rv;
}

# stats_json(&data)
# ASCII only, with the bytes from the log read as UTF-8 where they are that
sub stats_json
{
my ($data) = @_;
require JSON::PP;
return JSON::PP->new->ascii(1)->canonical(1)->encode(&stats_text($data));
}

sub stats_text
{
my ($v) = @_;
if (ref($v) eq 'HASH') {
	return { map { &stats_text("$_") => &stats_text($v->{$_}) } keys %$v };
	}
elsif (ref($v) eq 'ARRAY') {
	return [ map { &stats_text($_) } @$v ];
	}
return $v if (!defined($v) || $v !~ /[^\x20-\x7e]/ && length($v) <= 600);
my $s = substr($v, 0, 600);
utf8::decode($s);
return $s;
}

1;
