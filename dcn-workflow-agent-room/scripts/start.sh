#!/usr/bin/env bash
# Start the agent's DCN session detached (no time limit, survives the agent's turns), unless one runs for this inbox.
# Usage: start.sh <dcn-room-url>   Settings: the DCN_AGENT_* environment of agent-session.mjs. Log: <inbox>/session.log
dir=$(cd "$(dirname "$0")" && pwd)
inbox=$(realpath -m "${DCN_AGENT_INBOX:-agent-inbox}")
mkdir -p "$inbox"
# the pid file survives a reboot (inbox not under /tmp): the pid must still be an agent-session.mjs, not a reused pid
if [ -f "$inbox/session.pid" ] && grep -q agent-session.mjs "/proc/$(cat "$inbox/session.pid")/cmdline" 2> /dev/null; then
  echo "session already runs (pid $(cat "$inbox/session.pid"))"
  exit 0
fi
DCN_AGENT_INBOX="$inbox" setsid nohup node "$dir/agent-session.mjs" "$1" > "$inbox/session.log" 2>&1 < /dev/null &
echo "session started, pid $!, log $inbox/session.log"
