#!/usr/bin/env bash
# Boot check (skill dcn-platform-runtime): run after a reboot, with no terminal agent session open. Every line says ok or FAIL.
# Usage: DCN_AGENT_INBOX=<dir> check.sh [agent unit] [driver unit]   (defaults dcn-agent.service, dcn-driver.service)
agent=${1:-dcn-agent.service}
driver=${2:-dcn-driver.service}
inbox=$(realpath -m "${DCN_AGENT_INBOX:-agent-inbox}")
fails=0
say () { if [ "$1" = ok ]; then echo "ok   $2"; else echo "FAIL $2"; fails=$((fails + 1)); fi; }
for unit in "$agent" "$driver"; do
  [ "$(systemctl --user is-enabled "$unit" 2> /dev/null)" = enabled ] && say ok "$unit enabled" || say fail "$unit enabled (systemctl --user enable $unit)"
  [ "$(systemctl --user is-active "$unit" 2> /dev/null)" = active ] && say ok "$unit active" || say fail "$unit active (journalctl --user -u $unit)"
done
# user units start at boot only with lingering, or with a login that starts the user manager (e.g. desktop auto-login)
[ "$(loginctl show-user "$USER" --property=Linger --value 2> /dev/null)" = yes ] && say ok "linger on" || echo "note linger off: units start only after $USER logs in (loginctl enable-linger $USER)"
case "$inbox" in /tmp/*) say fail "inbox $inbox under /tmp (a reboot wipes it)";; *) say ok "inbox $inbox not under /tmp";; esac
[ -f "$inbox/session.pid" ] && grep -q agent-session.mjs "/proc/$(cat "$inbox/session.pid")/cmdline" 2> /dev/null && say ok "agent session runs (pid $(cat "$inbox/session.pid"))" || say fail "agent session runs ($inbox/session.log)"
if [ -f "$inbox/driver.log" ]; then
  last=$(grep -n 'driver start' "$inbox/driver.log" | tail -n 1 | cut -d: -f1)
  [ -n "$last" ] && tail -n "+$last" "$inbox/driver.log" | grep -q 'catch-up' && say ok "driver start + catch-up in driver.log" || say fail "driver start + catch-up in driver.log"
else
  say fail "driver.log in $inbox"
fi
echo "$fails failed"
[ "$fails" = 0 ]
