'use strict';

let fs = require('fs');

const PID_FILE = '/tmp/luci-speedtest.pid';
const RESULT_FILE = '/tmp/luci-speedtest-result.json';
const ERROR_FILE = '/tmp/luci-speedtest-error.log';
const LICENSE_FILE = '/etc/speedtest-license-accepted';

function run_command(command) {
	let fd = fs.popen(command);

	if (!fd)
		return { code: -1, output: '' };

	let output = fd.read('all') ?? '';
	let code = fd.close();

	return {
		code: code,
		output: output
	};
}

function get_pid() {
	let result = run_command('cat ' + PID_FILE + ' 2>/dev/null');
	let pid = trim(result.output);

	if (match(pid, /^[0-9]+$/) == null)
		return null;

	return pid;
}

function is_running() {
	let pid = get_pid();

	if (pid == null)
		return false;

	let result = run_command('cat /proc/' + pid + '/comm 2>/dev/null');
	return trim(result.output) == 'speedtest';
}

function license_accepted() {
	let result = run_command('test -f ' + LICENSE_FILE);
	return result.code == 0;
}

return {
	'luci.speedtest': {
		servers: {
			call: function() {
				let result = run_command('/usr/bin/speedtest --servers 2>&1');

				return {
					code: result.code,
					output: result.output
				};
			}
		},

		license: {
			call: function() {
				return { accepted: license_accepted() };
			}
		},

		status: {
			call: function() {
				let running = is_running();

				return {
					running: running,
					pid: running ? get_pid() : ''
				};
			}
		},

		result: {
			call: function() {
				let running = is_running();

				if (running)
					return { running: true, content: '' };

				let result = run_command('cat ' + RESULT_FILE + ' 2>/dev/null');
				let error = run_command('cat ' + ERROR_FILE + ' 2>/dev/null');

				return {
					running: false,
					content: result.output,
					error: error.output
				};
			}
		},

		start: {
			args: {
				server_id: 0,
				accept_terms: false
			},
			call: function(request) {
				let stage = '读取请求参数';

				try {
					let server_id = request.args.server_id ?? 0;
					let accept_terms = request.args.accept_terms ?? false;

					stage = '校验服务器 ID';
					if (server_id != 0 && (server_id < 1 || server_id > 2147483647 || server_id != int(server_id)))
						return { ok: false, error: '服务器 ID 无效' };

					stage = '校验许可参数';
					if (type(accept_terms) != 'bool')
						return { ok: false, error: '许可协议确认值无效' };

					stage = '检查测速进程';
					if (is_running())
						return { ok: false, error: '测速任务已经在运行' };

					stage = '检查许可状态';
					let accepted = license_accepted();

					if (!accepted && !accept_terms)
						return { ok: false, error: '首次测速前，请先阅读并接受 Ookla 许可协议' };

					stage = '准备测速命令';
					let server_arg = server_id > 0 ? ' --server-id=' + server_id : '';
					let license_arg = !accepted && accept_terms ? ' --accept-license --accept-gdpr' : '';

					run_command('rm -f ' + RESULT_FILE + ' ' + ERROR_FILE);
					let command = 'nohup /usr/bin/speedtest --format=json --progress=no' + license_arg + server_arg +
						' > ' + RESULT_FILE + ' 2> ' + ERROR_FILE + ' < /dev/null & echo $! > ' + PID_FILE;

					stage = '执行测速启动命令';
					let started = run_command(command);

					if (started.code == 0 && !accepted && accept_terms)
						run_command('touch ' + LICENSE_FILE);

					return {
						ok: started.code == 0,
						server_id: server_id,
						message: server_id > 0 ? '正在使用指定服务器测速' : '正在自动选择服务器测速'
					};
				}
				catch (e) {
					return {
						ok: false,
						error: 'Speedtest 后端异常，发生阶段：' + stage
					};
				}
			}
		},
		stop: {
			call: function() {
				let pid = get_pid();

				if (pid == null || !is_running())
					return { ok: false, error: '当前没有正在运行的测速任务' };

				let result = run_command('kill ' + pid + ' 2>/dev/null');
				return {
					ok: result.code == 0,
					message: '已发送停止信号'
				};
			}
		}
	}
};
