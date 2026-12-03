#!/usr/bin/env bash
# Runs one Supabase CLI command and publishes its output as a workflow
# annotation, so the result is readable on the run's summary page without
# opening the raw log.
#
# Usage: run-cli.sh "<title>" <command> [args...]
#
# The secrets are passed to the CLI through the environment only, never as
# arguments, and GitHub masks secret values in logs and annotations.
set -u

title="$1"
shift

output="$("$@" 2>&1)"
status=$?

# Plain text only: drop colour codes and carriage returns.
clean="$(printf '%s\n' "$output" | sed -e 's/\x1b\[[0-9;]*[A-Za-z]//g' -e 's/\r//g')"
printf '%s\n' "$clean"

# Annotation messages keep line breaks only when they are percent-encoded.
encoded="$(printf '%s' "$clean" | tail -n 40 | sed -e 's/%/%25/g' | awk 'BEGIN { ORS = "%0A" } { print }')"

if [ "$status" -eq 0 ]; then
  echo "::notice title=${title}::${encoded}"
else
  echo "::error title=${title} failed (exit ${status})::${encoded}"
fi

exit "$status"
