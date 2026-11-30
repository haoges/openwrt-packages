'use strict';
'require view';
'require fs';
'require poll';
'require ui';
'require dom';

var SCRIPT = '/usr/bin/luci-speedtest.sh';

function runAction(action, args) {
	return fs.exec(SCRIPT, [ action ].concat(args || []));
}

function outputOf(result) {
	return result && result.stdout ? result.stdout : '';
}

function errorOf(result) {
	return (result && result.stderr ? result.stderr : '') ||
		(result && result.stdout ? result.stdout : '') ||
		_('未知错误');
}

function parseServers(output) {
	var servers = [];
	var lines = (output || '').split(/\r?\n/);

	lines.forEach(function(line) {
		var match = line.replace(/\t/g, '    ').match(/^\s*(\d+)\s+(.+?)\s{2,}(.+?)\s{2,}(.+?)\s*$/);
		if (match) {
			servers.push({
				id: match[1],
				name: match[2].trim(),
				location: match[3].trim(),
				country: match[4].trim()
			});
		}
	});

	return servers;
}

function formatNumber(value, digits) {
	if (value == null || value === '')
		return '--';

	var number = Number(value);
	return isFinite(number) ? number.toFixed(digits == null ? 2 : digits) : '--';
}

function metric(title, value, unit) {
	return E('div', { 'class': 'cbi-value' }, [
		E('div', { 'class': 'cbi-value-title' }, title),
		E('div', { 'class': 'cbi-value-field' }, [
			E('strong', { 'style': 'font-size: 1.6em' }, value),
			unit ? E('span', { 'style': 'margin-left: 0.35em; color: var(--color-text-secondary)' }, unit) : ''
		])
	]);
}

return view.extend({
	load: function() {
		return Promise.all([
			runAction('servers').catch(function() { return null; }),
			runAction('status').catch(function() { return null; }),
			runAction('result').catch(function() { return null; }),
			runAction('error').catch(function() { return null; }),
			runAction('license').catch(function() { return null; })
		]);
	},

	render: function(data) {
		var servers = parseServers(outputOf(data[0]));
		var running = outputOf(data[1]).trim() === 'running';
		this.licenseAccepted = outputOf(data[4]).trim() === 'accepted';

		var selectedServer = E('select', {
			'id': 'speedtest-server',
			'class': 'cbi-input-select'
		}, [
			E('option', { 'value': '0' }, _('自动选择服务器（推荐）'))
		]);

		servers.forEach(function(server) {
			selectedServer.appendChild(E('option', {
				'value': server.id
			}, server.id + ' - ' + server.name + ' / ' + server.location + ' / ' + server.country));
		});

		var serverNote = servers.length ?
			_('已找到 %d 个测速服务器').format(servers.length) :
			_('尚未加载服务器列表，点击“刷新服务器列表”重试。');

		var viewNode = E('div', { 'class': 'cbi-map' }, [
			E('h2', {}, _('Ookla 网络测速')),
			E('div', { 'class': 'cbi-map-descr' },
				_('使用 Ookla 官方 Speedtest 命令行工具测试路由器当前网络连接速度。')),

			E('div', { 'class': 'cbi-section' }, [
				E('div', { 'class': 'cbi-section-node' }, [
					E('label', { 'for': 'speedtest-server', 'class': 'cbi-value-title' }, _('测速服务器')),
					E('div', { 'class': 'cbi-value-field' }, [
						selectedServer,
						E('button', {
							'class': 'cbi-button cbi-button-action',
							'style': 'margin-left: 0.5em',
							'click': ui.createHandlerFn(this, 'handleRefreshServers')
						}, _('刷新服务器列表')),
						E('div', { 'class': 'cbi-value-description', 'id': 'speedtest-server-note' }, serverNote)
					])
				]),
				E('div', { 'class': 'cbi-section-node' }, [
					E('button', {
						'class': 'cbi-button cbi-button-action',
						'id': 'speedtest-start',
						'disabled': running,
						'click': ui.createHandlerFn(this, 'handleStart')
					}, _('开始测速')),
					E('button', {
						'class': 'cbi-button cbi-button-negative',
						'id': 'speedtest-stop',
						'style': 'margin-left: 0.5em',
						'disabled': !running,
						'click': ui.createHandlerFn(this, 'handleStop')
					}, _('停止测速')),
					E('span', {
						'id': 'speedtest-status',
						'style': 'margin-left: 1em'
					}, running ? _('测速进行中…') : _('空闲'))
				])
			]),

			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, _('最近一次测速结果')),
				E('div', { 'id': 'speedtest-metrics', 'class': 'table' }, _('暂无测速结果。')),
				E('div', { 'id': 'speedtest-details', 'style': 'margin-top: 1em' })
			]),

			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, _('原始 JSON 测速数据')),
				E('pre', {
					'id': 'speedtest-json',
					'style': 'white-space: pre-wrap; overflow-wrap: anywhere'
				}, '')
			]),

			!this.licenseAccepted ? E('div', { 'class': 'alert-message warning' }, [
				E('strong', {}, _('首次使用需要确认许可协议')),
				E('p', {}, _('首次测速前，请阅读 Ookla 的许可协议、使用条款及隐私政策，并在开始测速时明确确认。'))
			]) : ''
		]);

		this.node = viewNode;
		this.updateStatus({ running: running });

		if (outputOf(data[2]).trim())
			this.updateResult(outputOf(data[2]), outputOf(data[3]));

		poll.add(L.bind(function() {
			return runAction('status').then(L.bind(function(status) {
				var active = outputOf(status).trim() === 'running';
				this.updateStatus({ running: active });

				if (!active) {
					return Promise.all([
						runAction('result').catch(function() { return null; }),
						runAction('error').catch(function() { return null; })
					]).then(L.bind(function(result) {
						if (outputOf(result[0]).trim() || outputOf(result[1]).trim())
							this.updateResult(outputOf(result[0]), outputOf(result[1]));
					}, this));
				}
			}, this)).catch(function() {});
		}, this), 3);

		return viewNode;
	},

	updateStatus: function(status) {
		var running = !!(status && status.running);
		var start = document.getElementById('speedtest-start');
		var stop = document.getElementById('speedtest-stop');
		var label = document.getElementById('speedtest-status');

		if (start)
			start.disabled = running;
		if (stop)
			stop.disabled = !running;
		if (label)
			label.textContent = running ? _('测速进行中…') : _('空闲');
	},

	updateResult: function(content, error) {
		var metrics = document.getElementById('speedtest-metrics');
		var details = document.getElementById('speedtest-details');
		var raw = document.getElementById('speedtest-json');
		var result;

		if (!metrics)
			return;

		if (!content) {
			if (error && error.trim()) {
				metrics.textContent = _('测速失败：') + error.trim();
				if (raw)
					raw.textContent = error.trim();
			}
			return;
		}

		try {
			result = JSON.parse(content);
		}
		catch (e) {
			metrics.textContent = _('无法解析测速结果。');
			if (raw)
				raw.textContent = content;
			return;
		}

		var download = result.download || {};
		var upload = result.upload || {};
		var ping = result.ping || {};
		var server = result.server || {};
		var iface = result.interface || {};
		var downloadMbps = Number(download.bandwidth) * 8 / 1000000;
		var uploadMbps = Number(upload.bandwidth) * 8 / 1000000;

		dom.content(metrics, E('div', { 'class': 'cbi-section' }, [
			E('div', { 'class': 'flex-grid' }, [
				metric(_('下载速度'), formatNumber(downloadMbps), 'Mbps'),
				metric(_('上传速度'), formatNumber(uploadMbps), 'Mbps'),
				metric(_('延迟'), formatNumber(ping.latency), 'ms'),
				metric(_('抖动'), formatNumber(ping.jitter), 'ms'),
				metric(_('丢包率'), formatNumber(result.packetLoss), '%')
			])
		]));

		var info = [
			_('网络运营商') + '：' + (result.isp || '--'),
			_('公网 IP') + '：' + (iface.externalIp || '--'),
			_('测速服务器') + '：' + (server.name || '--'),
			_('服务器位置') + '：' + [ server.location, server.country ].filter(Boolean).join('，'),
			_('服务器 ID') + '：' + (server.id || '--'),
			_('测速结果链接') + '：' + (result.result && result.result.url ? result.result.url : '--')
		];

		dom.content(details, E('ul', {}, info.map(function(item) {
			return E('li', {}, item);
		})));

		if (raw)
			raw.textContent = JSON.stringify(result, null, 2);

		if (error && error.trim())
			ui.addNotification(null, E('pre', {}, error.trim()), 'warning');
	},

	handleRefreshServers: function() {
		return runAction('servers').then(function(result) {
			if (result.code !== 0)
				throw new Error(errorOf(result));

			var servers = parseServers(outputOf(result));
			var select = document.getElementById('speedtest-server');
			var note = document.getElementById('speedtest-server-note');

			if (!select)
				return;

			while (select.options.length > 1)
				select.remove(1);

			servers.forEach(function(server) {
				select.add(E('option', {
					'value': server.id
				}, server.id + ' - ' + server.name + ' / ' + server.location + ' / ' + server.country));
			});

			if (note)
				note.textContent = servers.length ?
					_('已找到 %d 个测速服务器').format(servers.length) :
					_('未找到测速服务器，请检查网络连接。');

			ui.addNotification(null, servers.length ?
				_('服务器列表已刷新。') : _('没有获取到测速服务器。'), servers.length ? 'info' : 'warning');
		}).catch(function(error) {
			ui.addNotification(null, E('p', {}, _('加载服务器列表失败：') + error), 'error');
		});
	},

	handleStart: function() {
		var select = document.getElementById('speedtest-server');
		var serverId = select && select.value ? select.value : '0';

		if (this.licenseAccepted)
			return this.startTest(serverId, false);

		var confirmButton = E('button', {
			'class': 'cbi-button cbi-button-action',
			'click': function() {
				ui.hideModal();
				this.startTest(serverId, true);
			}.bind(this)
		}, _('我已阅读并接受'));

		ui.showModal(_('Ookla 许可协议确认'), [
			E('p', {}, _('首次测速前，请阅读以下协议和政策：')),
			E('ul', {}, [
				E('li', {}, E('a', { 'href': 'https://www.speedtest.net/about/eula', 'target': '_blank', 'rel': 'noopener noreferrer' }, _('最终用户许可协议（EULA）'))),
				E('li', {}, E('a', { 'href': 'https://www.speedtest.net/about/terms', 'target': '_blank', 'rel': 'noopener noreferrer' }, _('使用条款'))),
				E('li', {}, E('a', { 'href': 'https://www.speedtest.net/about/privacy', 'target': '_blank', 'rel': 'noopener noreferrer' }, _('隐私政策')))
			]),
			E('p', {}, _('点击“我已阅读并接受”，即表示你已阅读并同意上述条款及 CLI 隐私、GDPR 相关提示。Ookla 将按照其政策收集网络和测速相关信息。')),
			E('div', { 'class': 'right' }, [
				E('button', {
					'class': 'cbi-button',
					'click': ui.hideModal
				}, _('取消')),
				' ',
				confirmButton
			])
		]);
	},

	startTest: function(serverId, acceptTerms) {
		return runAction('start', [ serverId, acceptTerms ? '1' : '0' ]).then(function(result) {
			if (result.code !== 0) {
				ui.addNotification(null, E('p', {}, errorOf(result)), 'error');
				return;
			}

			if (acceptTerms)
				this.licenseAccepted = true;

			ui.addNotification(null, _('测速任务已启动。'), 'info');
			this.updateStatus({ running: true });
		}.bind(this)).catch(function(error) {
			ui.addNotification(null, E('p', {}, _('启动测速失败：') + error), 'error');
		});
	},

	handleStop: function() {
		return runAction('stop').then(function(result) {
			if (result.code !== 0) {
				ui.addNotification(null, E('p', {}, errorOf(result)), 'warning');
				return;
			}

			ui.addNotification(null, _('已发送停止信号。'), 'info');
		}).catch(function(error) {
			ui.addNotification(null, E('p', {}, _('停止测速失败：') + error), 'error');
		});
	}
});
