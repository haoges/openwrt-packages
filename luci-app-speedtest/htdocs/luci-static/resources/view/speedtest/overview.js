'use strict';
'require view';
'require rpc';
'require poll';
'require ui';
'require dom';

var callServers = rpc.declare({
	object: 'luci.speedtest',
	method: 'servers'
});

var callStatus = rpc.declare({
	object: 'luci.speedtest',
	method: 'status'
});

var callLicense = rpc.declare({
	object: 'luci.speedtest',
	method: 'license'
});

var callResult = rpc.declare({
	object: 'luci.speedtest',
	method: 'result'
});

var callStart = rpc.declare({
	object: 'luci.speedtest',
	method: 'start',
	params: [ 'server_id', 'accept_terms' ]
});

var callStop = rpc.declare({
	object: 'luci.speedtest',
	method: 'stop'
});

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
			callServers(),
			callStatus(),
			callResult(),
			callLicense()
		]);
	},

	render: function(data) {
		var servers = parseServers(data[0] ? data[0].output : '');
		var running = !!(data[1] && data[1].running);
		this.licenseAccepted = !!(data[3] && data[3].accepted);
		var selectedServer = E('select', {
			'id': 'speedtest-server',
			'class': 'cbi-input-select'
		}, [
			E('option', { 'value': '' }, _('Automatic selection (recommended)'))
		]);

		servers.forEach(function(server) {
			selectedServer.appendChild(E('option', {
				'value': server.id
			}, server.id + ' - ' + server.name + ' / ' + server.location + ' / ' + server.country));
		});

		var serverNote = servers.length ?
			_('%d nearby servers found').format(servers.length) :
			_('No server list loaded. Click Refresh to retry.');

		var viewNode = E('div', { 'class': 'cbi-map' }, [
			E('h2', {}, _('Ookla Speedtest')),
			E('div', { 'class': 'cbi-map-descr' },
				_('Official Ookla Speedtest CLI. Choose a nearby server or let Ookla select one automatically.')),

			E('div', { 'class': 'cbi-section' }, [
				E('div', { 'class': 'cbi-section-node' }, [
					E('label', { 'for': 'speedtest-server', 'class': 'cbi-value-title' }, _('Test server')),
					E('div', { 'class': 'cbi-value-field' }, [
						selectedServer,
						E('button', {
							'class': 'cbi-button cbi-button-action',
							'style': 'margin-left: 0.5em',
							'click': ui.createHandlerFn(this, 'handleRefreshServers')
						}, _('Refresh server list')),
						E('div', { 'class': 'cbi-value-description', 'id': 'speedtest-server-note' }, serverNote)
					])
				]),
				E('div', { 'class': 'cbi-section-node' }, [
					E('button', {
						'class': 'cbi-button cbi-button-action',
						'id': 'speedtest-start',
						'disabled': running,
						'click': ui.createHandlerFn(this, 'handleStart')
					}, _('Start test')),
					E('button', {
						'class': 'cbi-button cbi-button-negative',
						'id': 'speedtest-stop',
						'style': 'margin-left: 0.5em',
						'disabled': !running,
						'click': ui.createHandlerFn(this, 'handleStop')
					}, _('Stop')),
					E('span', {
						'id': 'speedtest-status',
						'style': 'margin-left: 1em'
					}, running ? _('Test running…') : _('Idle'))
				])
			]),

			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, _('Latest result')),
				E('div', { 'id': 'speedtest-metrics', 'class': 'table' },
					_('No test result yet.')),
				E('div', { 'id': 'speedtest-details', 'style': 'margin-top: 1em' })
			]),

			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, _('Raw JSON result')),
				E('pre', {
					'id': 'speedtest-json',
					'style': 'white-space: pre-wrap; overflow-wrap: anywhere'
				}, '')
			]),

			!this.licenseAccepted ? E('div', { 'class': 'alert-message warning' }, [
				E('strong', {}, _('First-use confirmation required')),
				E('p', {}, _('The first test will ask you to review and accept Ookla’s license and privacy terms. Click Start test and confirm in the dialog before the test is launched.'))
			]) : ''
		]);

		this.node = viewNode;
		this.updateStatus({ running: running });

		if (data[2] && data[2].content)
			this.updateResult(data[2].content, data[2].error);

		poll.add(L.bind(function() {
			return callStatus().then(L.bind(function(status) {
				this.updateStatus(status);

				if (!status.running)
					return callResult().then(L.bind(function(result) {
						if (result && (result.content || result.error))
							this.updateResult(result.content, result.error);
					}, this));
			}, this));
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
			label.textContent = running ? _('Test running…') : _('Idle');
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
				metrics.textContent = _('Test failed: ') + error.trim();
				if (raw)
					raw.textContent = error.trim();
			}
			return;
		}

		try {
			result = JSON.parse(content);
		}
		catch (e) {
			metrics.textContent = _('Unable to parse test result.');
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
				metric(_('Download'), formatNumber(downloadMbps), 'Mbps'),
				metric(_('Upload'), formatNumber(uploadMbps), 'Mbps'),
				metric(_('Latency'), formatNumber(ping.latency), 'ms'),
				metric(_('Jitter'), formatNumber(ping.jitter), 'ms'),
				metric(_('Packet loss'), formatNumber(result.packetLoss), '%')
			])
		]));

		var info = [
			_('ISP') + ': ' + (result.isp || '--'),
			_('External IP') + ': ' + (iface.externalIp || '--'),
			_('Server') + ': ' + (server.name || '--'),
			_('Location') + ': ' + [ server.location, server.country ].filter(Boolean).join(', '),
			_('Server ID') + ': ' + (server.id || '--'),
			_('Result URL') + ': ' + (result.result && result.result.url ? result.result.url : '--')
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
		return callServers().then(function(result) {
			var servers = parseServers(result ? result.output : '');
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
					_('%d nearby servers found').format(servers.length) :
					_('No servers found. Check network connectivity.');

			ui.addNotification(null, servers.length ?
				_('Server list refreshed.') : _('No servers were returned.'), servers.length ? 'info' : 'warning');
		}).catch(function(error) {
			ui.addNotification(null, E('p', {}, _('Failed to load server list: ') + error), 'error');
		});
	},

	handleStart: function() {
		var select = document.getElementById('speedtest-server');
		var serverId = select && select.value ? parseInt(select.value, 10) : 0;

		if (this.licenseAccepted)
			return this.startTest(serverId, false);

		var confirmButton = E('button', {
			'class': 'cbi-button cbi-button-action',
			'click': function() {
				ui.hideModal();
				this.startTest(serverId, true);
			}.bind(this)
		}, _('I have read and accept'));

		ui.showModal(_('Ookla license confirmation'), [
			E('p', {}, _('Before running the first test, please review the following documents:')),
			E('ul', {}, [
				E('li', {}, E('a', { 'href': 'https://www.speedtest.net/about/eula', 'target': '_blank', 'rel': 'noopener noreferrer' }, _('End User License Agreement (EULA)'))),
				E('li', {}, E('a', { 'href': 'https://www.speedtest.net/about/terms', 'target': '_blank', 'rel': 'noopener noreferrer' }, _('Terms of Use'))),
				E('li', {}, E('a', { 'href': 'https://www.speedtest.net/about/privacy', 'target': '_blank', 'rel': 'noopener noreferrer' }, _('Privacy Policy')))
			]),
			E('p', {}, _('By clicking “I have read and accept”, you confirm that you have read and agree to these terms, including the CLI privacy/GDPR confirmation. Ookla will receive the network and test information described in its policies.')),
		E('div', { 'class': 'right' }, [
			E('button', {
				'class': 'cbi-button',
				'click': ui.hideModal
			}, _('Cancel')),
			' ',
			confirmButton
		])
	]);
	},

	startTest: function(serverId, acceptTerms) {
		return callStart(serverId, acceptTerms).then(function(result) {
			if (!result || !result.ok) {
				ui.addNotification(null, E('p', {}, result && result.error ? result.error : _('Unable to start test.')), 'error');
				return;
			}

			if (acceptTerms)
				this.licenseAccepted = true;

			ui.addNotification(null, result.message || _('Speed test started.'), 'info');
			this.updateStatus({ running: true });
		}.bind(this)).catch(function(error) {
			ui.addNotification(null, E('p', {}, _('Failed to start test: ') + error), 'error');
		});
	},

	handleStop: function() {
		return callStop().then(function(result) {
			if (!result || !result.ok) {
				ui.addNotification(null, E('p', {}, result && result.error ? result.error : _('Unable to stop test.')), 'warning');
				return;
			}

			ui.addNotification(null, _('Stop signal sent.'), 'info');
		}).catch(function(error) {
			ui.addNotification(null, E('p', {}, _('Failed to stop test: ') + error), 'error');
		});
	}
});
