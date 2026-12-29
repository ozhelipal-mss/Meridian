#!/usr/local/bin/perl

use strict;
use warnings;
use WebminCore;
init_config();

our ($config_directory, $root_directory);
symlink_logged("$config_directory/meridian/manifest-usermin.json",
               "$root_directory/meridian/manifest-usermin.json");
