#!/bin/sh

PATH='/usr/sbin:/usr/bin:/sbin:/bin'
SCRIPT='/usr/bin/luci-speedtest.sh'
PID_FILE='/tmp/luci-speedtest.pid'
CHILD_PID_FILE='/tmp/luci-speedtest-child.pid'
LOCK_DIR='/tmp/luci-speedtest.lock'
RESULT_FILE='/tmp/luci-speedtest-result.json'
ERROR_FILE='/tmp/luci-speedtest-error.log'
LICENSE_FILE='/etc/speedtest-license-accepted'
SPEEDTEST='/usr/bin/speedtest'

log_error() {
	printf '%s\n' "$*" >&2
}

is_pid() {
	case "$1" in
		''|*[!0-9]*) return 1 ;;
		*) return 0 ;;
	esac
}

is_running() {
	[ -f "$PID_FILE" ] || return 1
	pid="$(cat "$PID_FILE" 2>/dev/null)"
	is_pid "$pid" || return 1
	kill -0 "$pid" 2>/dev/null
}

cmd_servers() {
	[ -x "$SPEEDTEST" ] || {
		log_error '未找到 Ookla Speedtest，请先安装 speedtest 软件包。'
		return 1
	}
	"$SPEEDTEST" --servers
}

cmd_status() {
	if is_running; then
		printf 'running\n'
	else
		printf 'idle\n'
	fi
}

cmd_result() {
	[ -f "$RESULT_FILE" ] && cat "$RESULT_FILE"
}

cmd_error() {
	[ -f "$ERROR_FILE" ] && cat "$ERROR_FILE"
}

cmd_license() {
	if [ -f "$LICENSE_FILE" ]; then
		printf 'accepted\n'
	else
		printf 'not_accepted\n'
	fi
}

cmd_start() {
	server_id="$1"
	accept_terms="$2"

	[ -x "$SPEEDTEST" ] || {
		log_error '未找到 Ookla Speedtest，请先安装 speedtest 软件包。'
		return 1
	}

	case "$server_id" in
		''|0) server_id=0 ;;
		*[!0-9]*)
			log_error '服务器 ID 无效。'
			return 1
			;;
		*)
			[ "$server_id" -ge 1 ] 2>/dev/null && [ "$server_id" -le 2147483647 ] 2>/dev/null || {
				log_error '服务器 ID 超出有效范围。'
				return 1
			}
			;;
	esac

	case "$accept_terms" in
		1|true) accept_terms=1 ;;
		0|false|'') accept_terms=0 ;;
		*)
			log_error '许可协议确认参数无效。'
			return 1
			;;
	esac

	if [ ! -f "$LICENSE_FILE" ] && [ "$accept_terms" -ne 1 ]; then
		log_error '首次测速前，请先阅读并接受 Ookla 许可协议及隐私条款。'
		return 1
	fi

	if is_running; then
		log_error '测速任务已经在运行。'
		return 1
	fi

	if ! mkdir "$LOCK_DIR" 2>/dev/null; then
		old_pid=''
		[ -f "$PID_FILE" ] && old_pid="$(cat "$PID_FILE" 2>/dev/null)"
		if is_pid "$old_pid" && kill -0 "$old_pid" 2>/dev/null; then
			log_error '测速任务已经在运行。'
			return 1
		fi
		rm -rf "$LOCK_DIR"
		mkdir "$LOCK_DIR" 2>/dev/null || {
			log_error '无法创建测速任务锁，请稍后重试。'
			return 1
		}
	fi

	rm -f "$RESULT_FILE" "$ERROR_FILE" "$PID_FILE" "$CHILD_PID_FILE"

	license_arg=0
	if [ ! -f "$LICENSE_FILE" ] && [ "$accept_terms" -eq 1 ]; then
		license_arg=1
	fi

	nohup "$SCRIPT" _run "$server_id" "$license_arg" >/dev/null 2>&1 </dev/null &
	pid=$!
	if ! is_pid "$pid"; then
		rm -rf "$LOCK_DIR"
		log_error '无法启动测速进程。'
		return 1
	fi

	printf '%s\n' "$pid" > "$PID_FILE"
	if [ "$accept_terms" -eq 1 ] && [ ! -f "$LICENSE_FILE" ]; then
		: > "$LICENSE_FILE"
	fi

	printf 'started\n'
	return 0
}

cleanup() {
	rm -f "$PID_FILE" "$CHILD_PID_FILE"
	rm -rf "$LOCK_DIR"
}

cmd_run() {
	server_id="$1"
	accept_terms="$2"

	trap 'child="$(cat "$CHILD_PID_FILE" 2>/dev/null)"; is_pid "$child" && kill "$child" 2>/dev/null; cleanup; exit 143' INT TERM
	trap cleanup EXIT

	if [ "$accept_terms" -eq 1 ]; then
		set -- --accept-license --accept-gdpr --format=json --progress=no
	else
		set -- --format=json --progress=no
	fi

	if [ "$server_id" -gt 0 ]; then
		set -- "$@" "--server-id=$server_id"
	fi

	"$SPEEDTEST" "$@" > "$RESULT_FILE" 2> "$ERROR_FILE" &
	child_pid=$!
	printf '%s\n' "$child_pid" > "$CHILD_PID_FILE"
	wait "$child_pid"
	rc=$?
	rm -f "$CHILD_PID_FILE"

	if [ "$rc" -ne 0 ]; then
		rm -f "$RESULT_FILE"
		[ -s "$ERROR_FILE" ] || printf 'Speedtest 运行失败，退出代码：%s\n' "$rc" > "$ERROR_FILE"
	fi

	return "$rc"
}

case "$1" in
	servers) cmd_servers ;;
	status) cmd_status ;;
	result) cmd_result ;;
	error) cmd_error ;;
	license) cmd_license ;;
	start) shift; cmd_start "$@" ;;
	stop)
		if ! is_running; then
			log_error '当前没有正在运行的测速任务。'
			exit 1
		fi
		child="$(cat "$CHILD_PID_FILE" 2>/dev/null)"
		pid="$(cat "$PID_FILE" 2>/dev/null)"
		is_pid "$child" && kill "$child" 2>/dev/null
		is_pid "$pid" && kill "$pid" 2>/dev/null
		printf 'stopping\n'
		;;
	_run) shift; cmd_run "$@" ;;
	*)
		log_error "用法：$0 {servers|status|result|error|license|start [服务器ID] [是否接受协议]|stop}"
		exit 2
		;;
esac
