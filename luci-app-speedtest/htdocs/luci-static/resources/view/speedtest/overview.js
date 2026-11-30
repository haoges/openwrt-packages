'use strict';
'require view';
'require fs';
'require poll';
'require ui';
'require dom';

var SCRIPT = '/usr/bin/luci-speedtest.sh';

var STYLE = [
	'.speedtest-view .speedtest-header{margin-bottom:1.25rem}',
	'.speedtest-view .speedtest-header h2{margin-bottom:.35rem}',
	'.speedtest-view .speedtest-panel{padding:1rem;margin:1rem 0;border:1px solid var(--border-color-medium);border-radius:.65rem;background:var(--background-color-low)}',
	'.speedtest-view .speedtest-panel h3{margin:0 0 1rem;font-size:1.05rem;font-weight:700;white-space:nowrap}',
	'.speedtest-view .speedtest-toolbar{display:grid;grid-template-columns:minmax(0,1fr);gap:.75rem;align-items:start}',
	'.speedtest-view .speedtest-server-field{min-width:0}',
	'.speedtest-view .speedtest-server-label{display:block;margin-bottom:.5rem;font-size:1rem;font-weight:700;color:var(--color-text);}',
	'.speedtest-view .speedtest-server-field select{width:100%;max-width:34rem;text-overflow:ellipsis}',
	'.speedtest-view .speedtest-custom-server{display:none;margin-top:.65rem;max-width:18rem}',
	'.speedtest-view .speedtest-custom-server input{width:100%}',
	'.speedtest-view .speedtest-actions{display:flex;gap:.5rem;flex-wrap:wrap;align-items:center}',
	'.speedtest-view .speedtest-status{display:inline-flex;align-items:center;gap:.55rem;padding:.45rem .85rem;border:1px solid var(--border-color-medium);border-radius:2rem;background:var(--background-color);color:var(--color-text-secondary);font-size:.92rem;font-weight:600;line-height:1.35;}',
	'.speedtest-view .speedtest-status:before{content:"";flex:0 0 .55rem;width:.55rem;height:.55rem;border-radius:50%;background:var(--color-text-secondary)}',
	'.speedtest-view .speedtest-status.is-idle{color:var(--color-text-secondary)}',
	'.speedtest-view .speedtest-status.is-running{color:var(--success-color);border-color:var(--success-color);background:var(--success-color-background, var(--background-color));}',
	'.speedtest-view .speedtest-status.is-running:before{background:var(--success-color);box-shadow:0 0 0 .2rem color-mix(in srgb,var(--success-color) 16%,transparent)}',
	'.speedtest-view .speedtest-primary-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.8rem}',
	'.speedtest-view .speedtest-metric{min-width:0;padding:1rem;border:1px solid var(--border-color-medium);border-radius:.6rem;background:var(--background-color)}',
	'.speedtest-view .speedtest-metric-label{color:var(--color-text-secondary);font-size:.9rem}',
	'.speedtest-view .speedtest-metric-value{margin-top:.35rem;font-size:clamp(1.7rem,4vw,2.6rem);font-weight:700;line-height:1.15;overflow-wrap:anywhere}',
	'.speedtest-view .speedtest-metric-unit{margin-left:.35rem;color:var(--color-text-secondary);font-size:.9rem;font-weight:400}',
	'.speedtest-view .speedtest-secondary-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.8rem;margin-top:.8rem}',
	'.speedtest-view .speedtest-secondary-grid .speedtest-metric{padding:.8rem}',
	'.speedtest-view .speedtest-secondary-grid .speedtest-metric-value{font-size:1.35rem}',
	'.speedtest-view .speedtest-info-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.65rem}',
	'.speedtest-view .speedtest-info-item{min-width:0;padding:.7rem .8rem;border-radius:.45rem;background:var(--background-color)}',
	'.speedtest-view .speedtest-info-label{display:block;margin-bottom:.2rem;color:var(--color-text-secondary);font-size:.82rem}',
	'.speedtest-view .speedtest-info-value{overflow-wrap:anywhere}',
	'.speedtest-view .speedtest-json{margin-top:1rem;border:1px solid var(--border-color-medium);border-radius:.55rem;background:var(--background-color)}',
	'.speedtest-view .speedtest-json summary{padding:.75rem 1rem;cursor:pointer;font-weight:600}',
	'.speedtest-view .speedtest-json pre{max-height:32rem;overflow:auto;margin:0;padding:1rem;border-top:1px solid var(--border-color-medium);white-space:pre-wrap;overflow-wrap:anywhere}',
	'.speedtest-view .speedtest-empty{padding:1.2rem;text-align:center;color:var(--color-text-secondary)}',
	'@media(max-width:700px){.speedtest-view .speedtest-toolbar{grid-template-columns:minmax(0,1fr)}.speedtest-view .speedtest-actions{align-items:stretch}.speedtest-view .speedtest-actions button{flex:1}}',
	'@media(max-width:480px){.speedtest-view .speedtest-primary-grid{grid-template-columns:1fr 1fr;gap:.5rem}.speedtest-view .speedtest-secondary-grid{gap:.5rem}.speedtest-view .speedtest-metric{padding:.7rem}.speedtest-view .speedtest-secondary-grid .speedtest-metric-value{font-size:1.15rem}.speedtest-view .speedtest-info-grid{grid-template-columns:1fr}}'
].join('\n');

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

function metric(title, value, unit, primary) {
	return E('div', { 'class': 'speedtest-metric' + (primary ? ' speedtest-metric-primary' : '') }, [
		E('div', { 'class': 'speedtest-metric-label' }, title),
		E('div', { 'class': 'speedtest-metric-value' }, [
			value,
			unit ? E('span', { 'class': 'speedtest-metric-unit' }, unit) : ''
		])
	]);
}

function infoItem(title, value) {
	return E('div', { 'class': 'speedtest-info-item' }, [
		E('span', { 'class': 'speedtest-info-label' }, title),
		E('div', { 'class': 'speedtest-info-value' }, value || '--')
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
		this.lastResultContent = null;
		this.lastResultError = null;

		var selectedServer = E('select', {
			'id': 'speedtest-server',
			'class': 'cbi-input-select'
		}, [
			E('option', { 'value': '0' }, _('自动选择服务器（推荐）'))
		]);

		servers.forEach(function(server) {
			var label = '#' + server.id + ' · ' + server.name;
			selectedServer.appendChild(E('option', {
				'value': server.id,
				'title': [ server.name, server.location, server.country ].filter(Boolean).join(' / ')
			}, label));
		});

		selectedServer.appendChild(E('option', {
			'value': 'custom'
		}, _('自定义服务器 ID…')));

		var customServerField = E('div', { 'id': 'speedtest-custom-server', 'class': 'speedtest-custom-server' }, [
			E('label', { 'for': 'speedtest-custom-server-id', 'class': 'cbi-value-title' }, _('自定义服务器 ID')),
			E('input', {
				'id': 'speedtest-custom-server-id',
				'type': 'number',
				'min': '1',
				'max': '2147483647',
				'step': '1',
				'placeholder': _('输入 Ookla 服务器 ID')
			}),
			E('div', { 'class': 'cbi-value-description' }, _('输入服务器 ID 后即可指定该服务器进行测速。'))
		]);

		selectedServer.addEventListener('change', function() {
			customServerField.style.display = selectedServer.value === 'custom' ? 'block' : 'none';
		});

		var serverNote = servers.length ?
			_('已找到 %d 个测速服务器').format(servers.length) :
			_('尚未加载服务器列表，点击“刷新服务器列表”重试。');

		var viewNode = E('div', { 'class': 'cbi-map speedtest-view' }, [
			E('style', {}, STYLE),
			E('div', { 'class': 'speedtest-header' }, [
				E('h2', {}, _('Ookla 网络测速')),
				E('div', { 'class': 'cbi-map-descr' },
					_('使用 Ookla 官方 Speedtest 命令行工具测试路由器当前网络连接速度。'))
			]),

			E('section', { 'class': 'speedtest-panel' }, [
				E('h3', {}, _('测速控制')),
				E('div', { 'class': 'speedtest-toolbar' }, [
					E('div', { 'class': 'speedtest-server-field' }, [
						E('label', { 'for': 'speedtest-server', 'class': 'speedtest-server-label' }, _('测速服务器')),
						selectedServer,
						customServerField,
						E('div', { 'class': 'cbi-value-description', 'id': 'speedtest-server-note' }, serverNote)
					]),
					E('div', { 'class': 'speedtest-actions' }, [
						E('button', {
							'class': 'cbi-button cbi-button-action',
							'id': 'speedtest-start',
							'disabled': running,
							'click': ui.createHandlerFn(this, 'handleStart')
						}, _('开始测速')),
						E('button', {
							'class': 'cbi-button cbi-button-negative',
							'id': 'speedtest-stop',
							'disabled': !running,
							'click': ui.createHandlerFn(this, 'handleStop')
						}, _('停止测速')),
						E('button', {
							'class': 'cbi-button',
							'id': 'speedtest-refresh',
							'click': ui.createHandlerFn(this, 'handleRefreshServers')
						}, _('刷新服务器'))
					])
				]),
				E('div', { 'style': 'margin-top:.9rem' }, [
					E('span', { 'id': 'speedtest-status', 'class': 'speedtest-status' },
						running ? _('测速进行中…') : _('空闲'))
				])
			]),

			E('section', { 'class': 'speedtest-panel' }, [
				E('h3', {}, _('最近一次测速结果')),
				E('div', { 'id': 'speedtest-metrics' }, [
					E('div', { 'class': 'speedtest-empty' }, _('暂无测速结果，点击“开始测速”运行测试。'))
				]),
				E('div', { 'id': 'speedtest-details', 'style': 'margin-top:1rem' })
			]),

			E('div', { 'id': 'speedtest-json-wrap', 'class': 'speedtest-json' }, [
				E('details', { 'id': 'speedtest-json-details' }, [
					E('summary', {}, _('查看原始 JSON 测速数据')),
					E('pre', {
						'id': 'speedtest-json',
						'style': 'white-space:pre-wrap;overflow-wrap:anywhere'
					}, _('完成测速后，这里将显示原始 JSON 数据。'))
				])
			]),

			!this.licenseAccepted ? E('div', { 'class': 'alert-message warning', 'style': 'margin-top:1rem' }, [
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
		if (label) {
			label.textContent = running ? _('测速进行中…') : _('空闲');
			label.classList.toggle('is-running', running);
			label.classList.toggle('is-idle', !running);
		}
	},

	updateResult: function(content, error) {
		if (content === this.lastResultContent && error === this.lastResultError)
			return;

		this.lastResultContent = content;
		this.lastResultError = error;

		var metrics = document.getElementById('speedtest-metrics');
		var details = document.getElementById('speedtest-details');
		var raw = document.getElementById('speedtest-json');
		var rawDetails = document.getElementById('speedtest-json-details');
		var result;

		if (!metrics)
			return;

		if (!content) {
			if (error && error.trim()) {
				metrics.textContent = _('测速失败：') + error.trim();
				if (raw)
					raw.textContent = error.trim();
				if (rawDetails)
					rawDetails.open = false;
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
			if (rawDetails)
				rawDetails.open = false;
			return;
		}

		var download = result.download || {};
		var upload = result.upload || {};
		var ping = result.ping || {};
		var server = result.server || {};
		var iface = result.interface || {};
		var downloadMbps = Number(download.bandwidth) * 8 / 1000000;
		var uploadMbps = Number(upload.bandwidth) * 8 / 1000000;

		dom.content(metrics, E('div', {}, [
			E('div', { 'class': 'speedtest-primary-grid' }, [
				metric(_('下载速度'), formatNumber(downloadMbps), 'Mbps', true),
				metric(_('上传速度'), formatNumber(uploadMbps), 'Mbps', true)
			]),
			E('div', { 'class': 'speedtest-secondary-grid' }, [
				metric(_('延迟'), formatNumber(ping.latency), 'ms'),
				metric(_('抖动'), formatNumber(ping.jitter), 'ms'),
				metric(_('丢包率'), formatNumber(result.packetLoss), '%')
			])
		]));

		var resultUrl = result.result && result.result.url ? result.result.url : '';
		var resultLink = /^https?:\/\//i.test(resultUrl) ?
			E('a', { 'href': resultUrl, 'target': '_blank', 'rel': 'noopener noreferrer' }, resultUrl) :
			(resultUrl || '--');

		dom.content(details, E('div', { 'class': 'speedtest-info-grid' }, [
			infoItem(_('网络运营商'), result.isp),
			infoItem(_('公网 IP'), iface.externalIp),
			infoItem(_('测速服务器'), server.name),
			infoItem(_('服务器位置'), [ server.location, server.country ].filter(Boolean).join('，')),
			infoItem(_('服务器 ID'), server.id),
			infoItem(_('测速结果链接'), resultLink)
		]));

		if (raw)
			raw.textContent = JSON.stringify(result, null, 2);

		if (rawDetails)
			rawDetails.open = false;

		if (error && error.trim())
			ui.addNotification(null, E('pre', {}, error.trim()), 'warning');
	},

	handleRefreshServers: function() {
		var button = document.getElementById('speedtest-refresh');
		if (button)
			button.disabled = true;

		return runAction('servers').then(function(result) {
			if (result.code !== 0)
				throw new Error(errorOf(result));

			var servers = parseServers(outputOf(result));
			var select = document.getElementById('speedtest-server');
			var note = document.getElementById('speedtest-server-note');

			if (!select)
				return;

			var selected = select.value;
			while (select.options.length > 1)
				select.remove(1);

			servers.forEach(function(server) {
				select.add(E('option', {
					'value': server.id,
					'title': [ server.name, server.location, server.country ].filter(Boolean).join(' / ')
				}, '#' + server.id + ' · ' + server.name));
			});

			select.add(E('option', { 'value': 'custom' }, _('自定义服务器 ID…')));

			if (selected && select.querySelector('option[value="' + selected + '"]'))
				select.value = selected;

			var customField = document.getElementById('speedtest-custom-server');
			if (customField)
				customField.style.display = select.value === 'custom' ? 'block' : 'none';

			if (note)
				note.textContent = servers.length ?
					_('已找到 %d 个测速服务器').format(servers.length) :
					_('未找到测速服务器，请检查网络连接。');

			ui.addNotification(null, servers.length ?
				_('服务器列表已刷新。') : _('没有获取到测速服务器。'), servers.length ? 'info' : 'warning');
		}).catch(function(error) {
			ui.addNotification(null, E('p', {}, _('加载服务器列表失败：') + error), 'error');
		}).finally(function() {
			if (button)
				button.disabled = false;
		});
	},

	handleStart: function() {
		var select = document.getElementById('speedtest-server');
		var serverId = select && select.value ? select.value : '0';

		if (serverId === 'custom') {
			var customInput = document.getElementById('speedtest-custom-server-id');
			serverId = customInput ? customInput.value.trim() : '';
			if (!/^[1-9][0-9]*$/.test(serverId) || Number(serverId) > 2147483647) {
				ui.addNotification(null, _('请输入有效的服务器 ID（1–2147483647）。'), 'warning');
				if (customInput)
					customInput.focus();
				return;
			}
		}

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

			this.lastResultContent = null;
			this.lastResultError = null;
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
