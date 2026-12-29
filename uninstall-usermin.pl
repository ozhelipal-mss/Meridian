#!/usr/local/bin/perl

use strict;
use warnings;
use WebminCore;
init_config();

our ($root_directory);
unlink_logged("$root_directory/meridian/manifest-usermin.json");
