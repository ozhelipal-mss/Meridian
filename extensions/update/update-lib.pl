# File:        update-lib.pl
# Created:     2026-12-30 15:04, by Mark Storey & Claude
# Modified:    2027-01-02 06:51
# Description: Updates of the theme from inside the panel. dist/release.txt in the repository says what the newest version is, and it is signed

#
# Meridian for Webmin (https://github.com/ozhelipal-mss/meridian)
# Licensed under MIT
#
# Updates of the theme from inside the panel.
#
# dist/release.txt in the repository says what the newest version is, and it is
# signed. The keys it is checked with are in the keys folder beside this file;
# the private half is not in the repository. What is not signed with one of
# them, is not newer, or does not have the size and SHA-256 that release.txt
# gives, is never installed. Webmin's own installer does the installing, after
# the version that is there has been kept so that one can go back to it.
#
use strict;
use warnings;
no warnings 'once';
our (%gconfig, $config_directory, $var_directory, $root_directory);

my $HOST = 'raw.githubusercontent.com';
my $PATH = '/ozhelipal-mss/meridian/main/dist/';
my $DAY = 24*60*60;

# update_can()
# May this person install themes at all? If so, returns undef, or else why not
sub update_can
{
return 'Only for Webmin.' if (&get_product_name() ne 'webmin');
return 'Only the person who manages this server can update the theme.' if (!&foreign_available('webmin') || &is_readonly_mode());
my %a = &get_module_acl(undef, 'webmin');
my %allow = map { $_ => 1 } split(/\s+/, $a{'allow'} || '');
my %not = map { $_ => 1 } split(/\s+/, $a{'disallow'} || '');
return 'You may not install themes on this server.' if (%allow && !$allow{'themes'} || $not{'themes'});
return undef;
}

# update_here()
# Is this copy one that can be replaced? If so, returns undef, or else why not
sub update_here
{
my $dir = $ENV{'THEME_ROOT'};
return 'This copy of Meridian is not in the usual folder, so it cannot update itself.'
	if ($dir !~ /\/meridian$/ || -l $dir || &simplify_path($dir) ne &simplify_path(&update_root().'/meridian'));
return 'This copy of Meridian is under version control (git), so it is not replaced from here.' if (-e "$dir/.git");
return 'The program openssl is missing, so the signature cannot be checked.' if (!&has_command('openssl'));
return undef;
}

sub update_root
{
return $gconfig{'install_root'} || $root_directory;
}

# ---------- What is remembered ----------

sub update_dir
{
my $d = ($var_directory || $config_directory).'/modules/meridian';
if (!-d $d) { &make_dir($d, 0700, 1); }
return $d;
}

sub update_state
{
my %s;
&read_file(&update_dir().'/update', \%s);
return \%s;
}

sub update_save
{
my ($s) = @_;
my $f = &update_dir().'/update';
&write_file("$f.new", $s);
chmod(0600, "$f.new");
rename("$f.new", $f);
}

# ---------- Versions ----------

sub update_version
{
my ($dir) = @_;
my %t;
&read_file(($dir || $ENV{'THEME_ROOT'}).'/theme.info', \%t);
return ($t{'version'} || '0').'-'.($t{'mversion'} || 0);
}

# update_newer(version, version)
# Is the first one newer than the second?
sub update_newer
{
my @a = split(/[.\-]/, $_[0]);
my @b = split(/[.\-]/, $_[1]);
foreach my $i (0..3) {
	my $c = ($a[$i] || 0) <=> ($b[$i] || 0);
	return $c > 0 if ($c);
	}
return 0;
}

# ---------- The signed description of a release ----------

# update_read(text)
# What a release.txt says, if one of the keys signed it. Otherwise an error.
sub update_read
{
my ($t) = @_;
return 'It is too large.' if (length($t) > 200000);
return 'It is not signed.' if ($t !~ /\A(.*?\n)-----BEGIN SIGNATURE-----\n([A-Za-z0-9+\/=\n]+)-----END SIGNATURE-----\s*\z/s);
my ($body, $sig) = ($1, $2);
require MIME::Base64;
my ($bf, $sf) = (&transname(), &transname());
&write_file_contents($bf, $body);
&write_file_contents($sf, MIME::Base64::decode_base64($sig));
my $ok = 0;
foreach my $k (sort glob(quotemeta("$ENV{'THEME_ROOT'}/extensions/update/keys").'/*.pem')) {
	my $out = &backquote_command('openssl dgst -sha256 -verify '.quotemeta($k).' -signature '.quotemeta($sf).' '.quotemeta($bf).' 2>&1 </dev/null');
	if (!$? && $out =~ /^Verified OK/m) { $ok = 1; last; }
	}
&unlink_file($bf, $sf);
return 'The signature is not right.' if (!$ok);
my %r = ( 'changes' => [ ] );
foreach my $l (split(/\n/, $body)) {
	if ($l =~ /^([a-z0-9]+)=(.*)$/) { $r{$1} = $2; }
	elsif ($l =~ /^# (\d[\d.]*-\d+) \| (.*)$/) { push(@{$r{'changes'}}, { 'version' => $1, 'date' => $2, 'lines' => [ ] }); }
	elsif ($l =~ /^\* (.*)$/ && @{$r{'changes'}}) { push(@{$r{'changes'}->[-1]->{'lines'}}, $1); }
	}
return 'It is about something else.' if (($r{'product'} || '') ne 'meridian');
return 'It is not complete.' if (($r{'version'} || '') !~ /^\d+\.\d+-\d+$/ || ($r{'sha256'} || '') !~ /^[0-9a-f]{64}$/ ||
				 ($r{'size'} || '') !~ /^\d+$/ || ($r{'file'} || '') !~ /^[\w\-]+(\.[\w\-]+)*$/);
return \%r;
}

# update_get(file, &text|path, seconds)
# Fetches a file of the newest release. Nothing about this server is sent.
sub update_get
{
my ($file, $to, $secs) = @_;
my $err;
my ($host, $port, $path, $ssl) = ($HOST, 443, $PATH, 2);
# For trying it out: a server of one's own. What it gives must be signed all the same
if (($gconfig{'meridian_update_url'} || '') =~ /^(https?):\/\/([\w.\-]+)(?::(\d+))?(\/.*)$/) {
	($host, $port, $path, $ssl) = ($2, $3 || ($1 eq 'https' ? 443 : 80), $4, $1 eq 'https' ? 2 : 0);
	}
eval {
	local $main::error_must_die = 1;
	&http_download($host, $port, $path.$file, $to, \$err, undef, $ssl, undef, undef, $secs, 0, 1);
	};
$err ||= $@ if ($@);
if ($err) { $err =~ s/<[^>]*>//g; $err =~ s/\s+/ /g; }
return $err;
}

# update_check()
# Asks which version is the newest and remembers the answer
sub update_check
{
my $s = &update_state();
my ($t, $bad) = ('');
my $err = &update_get('release.txt', \$t, 12);
if ($err) { $bad = "GitHub could not be reached: $err"; }
else {
	my $r = &update_read($t);
	$bad = 'What GitHub answered cannot be trusted, so it is not used. '.$r if (!ref($r));
	}
$s = &update_state();
$s->{'asked'} = time();
if ($bad) { $s->{'error'} = substr($bad, 0, 300); }
else {
	delete($s->{'error'});
	$s->{'checked'} = time();
	&write_file_contents(&update_dir().'/release.txt', $t);
	}
&update_save($s);
return $bad;
}

# update_due(&state)
# Once a day, and after a failure once an hour, when the dashboard is opened
sub update_due
{
my ($s) = @_;
return 0 if ($s->{'off'});
return time() - ($s->{'asked'} || 0) > ($s->{'error'} ? $DAY / 24 : $DAY);
}

# update_status()
# Everything the page needs to know
sub update_status
{
my $s = &update_state();
my $now = &update_version();
my %rv = ( 'version' => $now, 'daily' => $s->{'off'} ? 0 : 1, 'due' => &update_due($s) ? 1 : 0,
	   'checked' => int($s->{'checked'} || 0), 'error' => $s->{'error'}, 'cannot' => &update_here() );
my $f = &update_dir().'/release.txt';
my $r = -r $f ? &update_read(&read_file_contents($f)) : undef;
if (ref($r) && &update_newer($r->{'version'}, $now)) {
	$rv{'new'} = { 'version' => $r->{'version'}, 'size' => int($r->{'size'}), 'date' => $r->{'date'},
		       'changes' => [ grep { &update_newer($_->{'version'}, $now) } @{$r->{'changes'}} ] };
	$rv{'quiet'} = 1 if (($s->{'left'} || '') eq $r->{'version'});
	my $need = $r->{'webmin'};
	$rv{'needs'} = $need if ($need && &compare_version_numbers(&get_webmin_version(), '<', $need));
	}
$rv{'back'} = $s->{'previous'} if ($s->{'previous'} && -s &update_dir().'/previous.tar.gz' && $s->{'previous'} ne $now);
$rv{'usermin'} = 1 if (&update_usermin());
return \%rv;
}

# Usermin has a copy of its own, which is not touched
sub update_usermin
{
return 0 if (!&foreign_installed('usermin'));
my $on = 0;
eval {
	local $main::error_must_die = 1;
	&foreign_require('usermin');
	my %m;
	&usermin::get_usermin_miniserv_config(\%m);
	$on = 1 if ($m{'root'} && -r "$m{'root'}/meridian/theme.info" &&
		    &simplify_path($m{'root'}) ne &simplify_path($root_directory));
	};
return $on;
}

# ---------- Installing ----------

# update_alone(&code)
# Runs something that only one person can do at a time, to its end, also when
# the browser is closed meanwhile. Returns undef or an error.
sub update_alone
{
my ($code) = @_;
open(my $lock, '>>', &update_dir().'/lock') || return 'The folder for updates cannot be written to.';
return 'Somebody else is updating the theme at this moment. Wait a minute and look again.' if (!flock($lock, 6));
local $SIG{'PIPE'} = 'IGNORE';
local $SIG{'TERM'} = 'IGNORE';
local $SIG{'HUP'} = 'IGNORE';
open(my $null, '>', '/dev/null');
my $out = select($null);
my $err;
my $ok = eval { local $main::error_must_die = 1; $err = &$code(); 1; };
my $why = $@;
select($out);
close($lock);
if (!$ok) { $why =~ s/<[^>]*>//g; $why =~ s/\s+/ /g; return 'It stopped: '.substr($why, 0, 300); }
return $err;
}

# update_install(version)
# Installs the newest version, if it is still the one that was shown
sub update_install
{
my ($want) = @_;
my $bad = &update_here();
return $bad if ($bad);
$bad = &update_check();
return $bad if ($bad);
my $r = &update_read(&read_file_contents(&update_dir().'/release.txt'));
return $r if (!ref($r));
my $now = &update_version();
return "Version $now is already the newest." if (!&update_newer($r->{'version'}, $now));
return "Meanwhile there is a newer version, $r->{'version'}. Look at what changed and press Update again." if ($r->{'version'} ne $want);
return "It needs Webmin $r->{'webmin'} or later. Update Webmin first." if ($r->{'webmin'} && &compare_version_numbers(&get_webmin_version(), '<', $r->{'webmin'}));

my $file = &transname('meridian.wbt.gz');
my $err = &update_get($r->{'file'}, $file, 120);
return "The download failed: $err" if ($err);
$bad = &update_package($file, $r);
if ($bad) { &unlink_file($file); return $bad; }
$err = &update_swap($file, $r->{'version'});
&unlink_file($file);
return $err;
}

# update_package(file, &release)
# Is this the file that was signed for?
sub update_package
{
my ($file, $r) = @_;
my $again = ' Nothing was changed. If the new version came out only minutes ago, try again in ten minutes.';
return 'The file did not arrive complete.'.$again if (!-r $file || -s $file != $r->{'size'});
require Digest::SHA;
my $sum = Digest::SHA->new(256)->addfile($file, 'b')->hexdigest;
return 'The file is not the one that was signed.'.$again if ($sum ne $r->{'sha256'});
return undef;
}

# update_swap(file, version)
# Keeps what is there, installs the file, and puts the old one back if that fails
sub update_swap
{
my ($file, $version) = @_;
my $dir = &update_dir();
my $root = &update_root();
my $now = &update_version();

# First unpack it elsewhere on the same disk: that shows that it is whole and that there is room
my $try = "$root/.meridian-new-$$";
&make_dir($try, 0700);
my $out = &backquote_command('cd '.quotemeta($try).' && gunzip -c '.quotemeta($file).' | tar xf - 2>&1');
my $got = -r "$try/meridian/theme.info" ? &update_version("$try/meridian") : '';
my @odd = grep { !/\/meridian$/ } glob(quotemeta($try).'/{*,.[!.]*}');
&unlink_file($try);
return 'The new version could not be unpacked, so nothing was changed. Is the disk full?' if ($got ne $version || @odd);

# Keep the one that is there. The manifests are links, and are made anew
my $old = "$dir/previous.tar.gz";
$out = &backquote_command('cd '.quotemeta($root)." && tar cf - --exclude='meridian/manifest-*.json' meridian 2>/dev/null | gzip -c >".quotemeta("$old.new").' 2>/dev/null');
chmod(0600, "$old.new");
$out = &backquote_command('gunzip -c '.quotemeta("$old.new").' 2>/dev/null | tar tf - 2>/dev/null');
if ($out !~ /^meridian\/theme\.info$/m || $out !~ /^meridian\/unauthenticated\//m) {
	&unlink_file("$old.new");
	return 'The version that you have could not be kept, so nothing was changed. Is the disk full?';
	}

&foreign_require('webmin');
my $rv = eval { local $main::error_must_die = 1; &webmin::install_webmin_module($file, 0, 0, undef) };
my $why = ref($rv) ? undef : $rv || $@ || 'no reason was given';
$why ||= 'the new files are not all there' if (&update_version("$root/meridian") ne $version);
if ($why) {
	$why =~ s/<[^>]*>//g;
	$why =~ s/\s+/ /g;
	$why =~ s/[ .]+$//;
	&backquote_command('cd '.quotemeta($root).' && rm -rf meridian && gunzip -c '.quotemeta("$old.new").' | tar xf - 2>&1') if (&update_version("$root/meridian") ne $now);
	my $fine = &update_version("$root/meridian") eq $now;
	&update_links($root);
	return "It could not be installed: $why. ".($fine ? "Version $now is back in place." :
		'The old version could not be put back either. Install Meridian by hand under Webmin Configuration, Webmin Themes.');
	}
rename("$old.new", $old);
my $s = &update_state();
$s->{'previous'} = $now;
delete($s->{'left'});
&update_save($s);
return undef;
}

# The links that the installer makes in the theme's folder
sub update_links
{
my ($root) = @_;
foreach my $f ('cloudmin', 'webmin', 'virtualmin') {
	my $l = "$root/meridian/manifest-$f.json";
	symlink("$config_directory/meridian/manifest-$f.json", $l) if (!-e $l && !-l $l);
	}
&flush_webmin_caches();
}

# update_back()
# Goes back to the version that was there before
sub update_back
{
my $bad = &update_here();
return $bad if ($bad);
my $s = &update_state();
my $f = &update_dir().'/previous.tar.gz';
return 'No earlier version was kept.' if (!$s->{'previous'} || !-s $f);
my $now = &update_version();
my $copy = &transname('meridian.wbt.gz');
&copy_source_dest($f, $copy);
my $err = &update_swap($copy, $s->{'previous'});
&unlink_file($copy);
return $err if ($err);
# The one that was left is not offered again on the dashboard
$s = &update_state();
$s->{'left'} = $now;
&update_save($s);
return undef;
}

1;
