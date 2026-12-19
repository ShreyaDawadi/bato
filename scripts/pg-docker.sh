# Used by backup-database.sh and restore-database.sh, not run by itself.
# PostgreSQL's own tools, from the image Bato uses anyway, so nothing has to be
# installed. The address goes in through the environment: as an argument, other
# programs on this computer could read the password in it.
pg_run() { # address, then a command that uses "$DB"
  local address=$1
  shift
  # Inside a container, "localhost" is the container itself.
  address=$(printf '%s' "$address" | sed -E 's#(@|//)(localhost|127\.0\.0\.1)([:/])#\1host.docker.internal\3#')
  DB=$address docker run --rm -i --platform linux/amd64 -e DB --add-host host.docker.internal:host-gateway \
    postgis/postgis:16-3.4 sh -c "$1"
}
